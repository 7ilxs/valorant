import React, { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import {
  AssetPriority,
  getCachedCustomGlbAgentSync,
  isCustomGlbAgent,
} from '../game/assetManager';
import { audioEngine } from '../game/audio';
import { AGENT_IDS, AGENTS } from '../game/constants';
import { MAPS_DATA } from '../game/mapsData';
import { buildAgentModel } from '../game/models';
import { ChatMessage } from '../game/netTypes';
import { AgentId, HudSnapshot } from '../game/types';
import { getCachedAgentVmeshSync } from '../game/vmeshLoader';
import {
  clearScopedTextureCache,
  createSafeWebGLRenderer,
  disposeObject3D,
  markSceneResourcesNeedsUpdate,
  markScopedTextureCacheNeedsUpdate,
  releaseWebGLRenderer,
} from '../game/webglUtils';
import { RpButton, RpCharacterCard, RpErrorBanner, RpLoadingSpinner } from './ui/RpUi';
import { OfficialAgentImg } from './ValorantArt';

let agentSelectScopeCounter = 0;

interface AgentSelectOverlayProps {
  hud: HudSnapshot;
  chatMessages: ChatMessage[];
  onSelectAgent: (agentId: AgentId, lock: boolean) => void;
  onSendChat: (text: string, channel: 'all' | 'team') => void;
  onOpenMenu: () => void;
}

const ROLE_FILTERS = ['ALL', 'Initiator', 'Duelist', 'Sentinel', 'Controller'] as const;
type RoleFilterType = (typeof ROLE_FILTERS)[number];

const ROLE_LABELS_JA: Record<RoleFilterType, string> = {
  ALL: 'すべて',
  Initiator: 'イニシエーター',
  Duelist: 'デュエリスト',
  Sentinel: 'センチネル',
  Controller: 'コントローラー',
};

const RoleEmblemSvg: React.FC<{ role: RoleFilterType; className?: string }> = ({
  role,
  className = 'w-4 h-4',
}) => {
  switch (role) {
    case 'ALL':
      return (
        <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
          {[5, 12, 19].map((cx) =>
            [5, 12, 19].map((cy) => (
              <rect key={`${cx}-${cy}`} x={cx - 1.6} y={cy - 1.6} width="3.2" height="3.2" />
            ))
          )}
        </svg>
      );
    case 'Initiator':
      return (
        <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          <path d="M12 3L20 11L12 21L4 11L12 3Z" stroke="currentColor" strokeWidth="1.9" />
          <path d="M13.5 6.5L8.5 12.5H12.5L10.5 17.5L15.5 11.5H11.5L13.5 6.5Z" fill="currentColor" />
        </svg>
      );
    case 'Duelist':
      return (
        <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          <circle cx="12" cy="12" r="8.5" stroke="currentColor" strokeWidth="1.8" />
          <path d="M7 7L17 17M17 7L7 17" stroke="currentColor" strokeWidth="2.1" />
          <circle cx="12" cy="12" r="2.2" fill="#101a26" stroke="currentColor" strokeWidth="1.6" />
        </svg>
      );
    case 'Sentinel':
      return (
        <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          <path d="M12 3L20 7.5V14.5L12 21L4 14.5V7.5L12 3Z" stroke="currentColor" strokeWidth="1.9" />
          <polygon points="12,16.5 7.5,9 16.5,9" fill="currentColor" />
        </svg>
      );
    case 'Controller':
      return (
        <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          <circle cx="12" cy="12" r="8.5" stroke="currentColor" strokeWidth="1.7" strokeOpacity="0.65" />
          <path d="M7.5 14.5L12 10L16.5 14.5" stroke="currentColor" strokeWidth="2" />
          <path d="M9 17.2L12 14.2L15 17.2" stroke="currentColor" strokeWidth="2" />
          <circle cx="12" cy="7.5" r="1.5" fill="currentColor" />
        </svg>
      );
  }
};

const AgentSelectOverlayInner: React.FC<AgentSelectOverlayProps> = ({
  hud,
  chatMessages,
  onSelectAgent,
  onSendChat,
  onOpenMenu,
}) => {
  const [roleFilter, setRoleFilter] = useState<RoleFilterType>('ALL');
  const [showMobileAbilities, setShowMobileAbilities] = useState<boolean>(false);
  const [showChatPanel, setShowChatPanel] = useState<boolean>(false);
  const [chatText, setChatText] = useState('');
  const [channel, setChannel] = useState<'team' | 'all'>('team');
  const [previewAgentId, setPreviewAgentId] = useState<AgentId>(hud.playerAgent);
  const [stageModelLoading, setStageModelLoading] = useState<boolean>(false);
  const [stageModelError, setStageModelError] = useState<boolean>(false);
  const [stageRetryNonce, setStageRetryNonce] = useState<number>(0);

  useEffect(() => {
    setPreviewAgentId(hud.playerAgent);
  }, [hud.playerAgent]);

  const stageMountRef = useRef<HTMLDivElement | null>(null);
  const stageAgentGroupRef = useRef<THREE.Group | null>(null);
  const activeAgentBundleRef = useRef<ReturnType<typeof buildAgentModel> | null>(null);
  const dragYawRef = useRef<{ yaw: number; targetYaw: number; dragging: boolean; lastX: number }>({
    yaw: -0.14,
    targetYaw: -0.14,
    dragging: false,
    lastX: 0,
  });

  const mapDef = MAPS_DATA[hud.mapId] || MAPS_DATA.ascent;

  const filteredAgents = useMemo(() => {
    return AGENT_IDS.map((id) => AGENTS[id]).filter(
      (ag) => roleFilter === 'ALL' || ag.role === roleFilter
    );
  }, [roleFilter]);

  const myTeam = hud.playerTeam;
  const teammates = hud.scoreboard.filter((s) => s.team === myTeam);

  // Preserve strict same-team duplicate prevention & deferred bot pick visibility
  const takenByTeammates = new Map<AgentId, { name: string; locked: boolean; isBot: boolean }>();
  teammates.forEach((t) => {
    if (!t.isPlayer && (!t.isBot || t.agentLocked)) {
      takenByTeammates.set(t.agentId, {
        name: t.name,
        locked: Boolean(t.agentLocked),
        isBot: Boolean(t.isBot),
      });
    }
  });

  const activeAgent = AGENTS[previewAgentId] || AGENTS[hud.playerAgent] || AGENTS.jett;
  const isTakenByLockedTeammate = takenByTeammates.has(previewAgentId);

  // Order 5 team members with self pinned at top for clear scanability
  const teamSlots = useMemo(() => {
    const me = teammates.find((t) => t.isPlayer) || null;
    const others = teammates.filter((t) => t !== me);
    const ordered = [me, others[0] || null, others[1] || null, others[2] || null, others[3] || null];
    return ordered.map((member, idx) => ({
      member,
      slotIndex: idx + 1,
      displayLabel: member?.isPlayer
        ? member.name || 'あなた'
        : member?.name || `チームメンバー ${idx + 1}`,
      isSelf: Boolean(member?.isPlayer),
    }));
  }, [teammates]);

  const cycleRoleFilter = () => {
    const curIdx = ROLE_FILTERS.indexOf(roleFilter);
    const nextRole = ROLE_FILTERS[(curIdx + 1) % ROLE_FILTERS.length];
    setRoleFilter(nextRole);
  };

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = document.activeElement?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;
      if (e.code === 'KeyX') {
        cycleRoleFilter();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [roleFilter]);

  const scopeIdRef = useRef<string>(`agent-select-${++agentSelectScopeCounter}`);

  // Mount single lightweight 3D Agent Preview renderer with ResizeObserver aspect lock
  useEffect(() => {
    const container = stageMountRef.current;
    if (!container) return;

    const scopeId = scopeIdRef.current;
    const initW = Math.max(container.clientWidth, 320);
    const initH = Math.max(container.clientHeight, 240);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(34, initW / initH, 0.1, 60);
    camera.position.set(0, 1.28, 3.65);
    camera.lookAt(0, 0.96, 0);

    let renderer: THREE.WebGLRenderer;
    try {
      const created = createSafeWebGLRenderer({
        antialias: true,
        alpha: true,
        powerPreference: 'high-performance',
      });
      renderer = created.renderer;
    } catch {
      return;
    }

    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
    renderer.setSize(initW, initH, false);
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.domElement.style.display = 'block';
    renderer.setClearColor(0x000000, 0);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.02;

    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    // 3-Point Studio Lighting (Warm Key, Cool Hemisphere Fill, Crisp Rim)
    const hemiLight = new THREE.HemisphereLight(0xeef6ff, 0x1b2636, 0.78);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(0xfff5e4, 1.38);
    keyLight.position.set(2.8, 4.6, 3.8);
    scene.add(keyLight);

    const fillLight = new THREE.DirectionalLight(0xdbeafe, 0.48);
    fillLight.position.set(-2.6, 1.9, 2.4);
    scene.add(fillLight);

    const rimLight = new THREE.DirectionalLight(0x65e8cb, 0.72);
    rimLight.position.set(-2.8, 2.9, -2.6);
    scene.add(rimLight);

    // Grounded Contact Shadow & Tactical Stage Pedestal Ring
    const shadowGeo = new THREE.CircleGeometry(0.62, 32);
    shadowGeo.rotateX(-Math.PI / 2);
    const shadowMat = new THREE.MeshBasicMaterial({
      color: 0x05090f,
      transparent: true,
      opacity: 0.55,
      depthWrite: false,
    });
    const contactShadow = new THREE.Mesh(shadowGeo, shadowMat);
    contactShadow.position.set(0, 0.002, 0);
    scene.add(contactShadow);

    const ringGeo = new THREE.RingGeometry(0.68, 0.72, 48);
    ringGeo.rotateX(-Math.PI / 2);
    const ringMat = new THREE.MeshBasicMaterial({
      color: 0x18e6b8,
      transparent: true,
      opacity: 0.38,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const stageRing = new THREE.Mesh(ringGeo, ringMat);
    stageRing.position.set(0, 0.006, 0);
    scene.add(stageRing);

    const agentStageGroup = new THREE.Group();
    agentStageGroup.position.set(0, 0, 0);
    scene.add(agentStageGroup);
    stageAgentGroupRef.current = agentStageGroup;

    let rafId = 0;
    let lastMs = 0;
    let contextLost = false;
    let disposed = false;
    const minFrameMs = 28; // ~35fps lightweight preview budget

    const stopLoop = () => {
      if (rafId) {
        cancelAnimationFrame(rafId);
        rafId = 0;
      }
    };

    const animate = (nowMs: number) => {
      if (disposed || contextLost || document.hidden) {
        rafId = 0;
        return;
      }
      rafId = requestAnimationFrame(animate);
      if (nowMs - lastMs < minFrameMs) return;
      const dt = lastMs > 0 ? Math.min((nowMs - lastMs) / 1000, 0.1) : 0.016;
      lastMs = nowMs;

      dragYawRef.current.yaw = THREE.MathUtils.damp(
        dragYawRef.current.yaw,
        dragYawRef.current.targetYaw,
        10,
        dt
      );
      if (stageAgentGroupRef.current) {
        stageAgentGroupRef.current.rotation.y = dragYawRef.current.yaw;
      }

      const bundle = activeAgentBundleRef.current;
      if (bundle) {
        const flourishRemain = Math.max(0, (bundle.root.userData.selectFlourishRemain ?? 0) - dt);
        bundle.root.userData.selectFlourishRemain = flourishRemain;
        const flourishPulse =
          flourishRemain > 0
            ? Math.sin(THREE.MathUtils.clamp(flourishRemain / 0.78, 0, 1) * Math.PI)
            : 0;

        if (bundle.updateLocomotion) {
          bundle.updateLocomotion({
            walkPhase: 0,
            speedRatio: 0,
            localMoveX: 0,
            localMoveZ: -1,
            idleTime: nowMs * 0.001,
            dt,
            isAirborne: false,
            velY: 0,
            isRunning: false,
            actionPulse: flourishPulse,
            actionKind: 'inspect',
            damagePulse: 0,
          });
          bundle.root.position.y = 0;
        } else {
          const breathe = Math.sin(nowMs * 0.0028) * 0.006;
          if (bundle.root.userData.isHighPolyVmesh) {
            bundle.root.position.y = breathe * 0.5;
            bundle.torsoMesh.position.y = 1.15;
            bundle.headMesh.position.y = 1.56;
          } else {
            bundle.torsoMesh.position.y = 1.15 + breathe;
            bundle.headMesh.position.y = 1.56 + breathe;
          }
        }
      }

      try {
        renderer.render(scene, camera);
      } catch {
        stopLoop();
      }
    };

    const startLoop = () => {
      if (disposed || contextLost || document.hidden || rafId) return;
      lastMs = 0;
      rafId = requestAnimationFrame(animate);
    };

    const onContextLost = (e: Event) => {
      e.preventDefault();
      contextLost = true;
      stopLoop();
    };

    const onContextRestored = () => {
      if (disposed) return;
      contextLost = false;
      markScopedTextureCacheNeedsUpdate(scopeId);
      markSceneResourcesNeedsUpdate(scene);
      startLoop();
    };

    const onVisibilityChange = () => {
      if (document.hidden) stopLoop();
      else startLoop();
    };

    const onPointerDown = (e: PointerEvent) => {
      dragYawRef.current.dragging = true;
      dragYawRef.current.lastX = e.clientX;
    };
    const onPointerMove = (e: PointerEvent) => {
      if (!dragYawRef.current.dragging) return;
      const dx = e.clientX - dragYawRef.current.lastX;
      dragYawRef.current.lastX = e.clientX;
      dragYawRef.current.targetYaw += dx * 0.011;
    };
    const onPointerUp = () => {
      dragYawRef.current.dragging = false;
    };

    const syncViewportSize = () => {
      if (!container || disposed || contextLost) return;
      const w = Math.max(container.clientWidth, 240);
      const h = Math.max(container.clientHeight, 200);
      camera.aspect = w / h;
      // Dynamically adjust distance on very wide or narrow viewports so agent stays cleanly framed
      camera.position.z = w / h < 1.05 ? 4.15 : 3.55;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h, false);
    };

    const ro = new ResizeObserver(syncViewportSize);
    ro.observe(container);
    window.addEventListener('resize', syncViewportSize);

    const domEl = renderer.domElement;
    domEl.addEventListener('webglcontextlost', onContextLost, false);
    domEl.addEventListener('webglcontextrestored', onContextRestored, false);
    document.addEventListener('visibilitychange', onVisibilityChange);
    domEl.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);

    startLoop();

    return () => {
      disposed = true;
      stopLoop();
      ro.disconnect();
      window.removeEventListener('resize', syncViewportSize);
      domEl.removeEventListener('webglcontextlost', onContextLost);
      domEl.removeEventListener('webglcontextrestored', onContextRestored);
      document.removeEventListener('visibilitychange', onVisibilityChange);
      domEl.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      disposeObject3D(agentStageGroup);
      disposeObject3D(contactShadow);
      disposeObject3D(stageRing);
      activeAgentBundleRef.current = null;
      stageAgentGroupRef.current = null;
      clearScopedTextureCache(scopeId);
      releaseWebGLRenderer(renderer);
    };
  }, []);

  // Swap 3D agent model whenever previewAgentId changes (with switch flourish & abort safety)
  useEffect(() => {
    const group = stageAgentGroupRef.current;
    if (!group) return;

    const controller = new AbortController();

    for (const child of [...group.children]) {
      group.remove(child);
      disposeObject3D(child);
    }
    activeAgentBundleRef.current = null;

    const needsModelStream = isCustomGlbAgent(previewAgentId)
      ? !getCachedCustomGlbAgentSync(previewAgentId)
      : !getCachedAgentVmeshSync(previewAgentId);
    setStageModelLoading(needsModelStream);
    setStageModelError(false);

    // Subtle switch camera/angle accent
    dragYawRef.current.yaw = -0.34;
    dragYawRef.current.targetYaw = -0.14;

    const bundle = buildAgentModel('attackers', previewAgentId, undefined, {
      hideWeapon: true,
      hideBadge: true,
      isShowcase: true,
      textureScope: scopeIdRef.current,
      anisotropy: 2,
      priority: AssetPriority.CRITICAL,
      signal: controller.signal,
      onModelReady: () => {
        if (!controller.signal.aborted) {
          setStageModelLoading(false);
          setStageModelError(false);
        }
      },
      onModelError: () => {
        if (!controller.signal.aborted) {
          setStageModelLoading(false);
          setStageModelError(true);
        }
      },
    });
    bundle.root.rotation.y = Math.PI;
    bundle.root.scale.setScalar(1.06);
    bundle.root.userData.selectFlourishRemain = 0.78;
    group.add(bundle.root);
    activeAgentBundleRef.current = bundle;

    return () => {
      controller.abort();
    };
  }, [previewAgentId, stageRetryNonce]);

  const handleChatSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!chatText.trim()) return;
    onSendChat(chatText, channel);
    setChatText('');
  };

  const handleLockIn = () => {
    if (hud.myRole !== 'player' || hud.playerAgentLocked || isTakenByLockedTeammate) return;
    audioEngine.playAgentLockIn();
    onSelectAgent(previewAgentId, true);
  };

  const modeLabel =
    hud.mode === 'deathmatch'
      ? 'デスマッチ'
      : hud.customConfig?.maxRoundsToWin === 13
      ? 'アンレート (13勝先取)'
      : `スイフトプレイ (${hud.customConfig?.maxRoundsToWin ?? 5}勝先取)`;

  const remainingSec = Math.max(0, Math.ceil(hud.phaseTimer));
  const agentAccentColor = activeAgent.accentHex || '#18e6b8';

  const lockButtonText = (() => {
    if (hud.playerAgentLocked) {
      const humanPlayers = hud.scoreboard.filter((s) => !s.isBot);
      const allHumansLocked =
        humanPlayers.length > 0 && humanPlayers.every((s) => s.agentLocked);
      if (!hud.isMultiplayer) {
        return `${activeAgent.nameJa} ロック済 (${Math.max(1, remainingSec)}秒後に開始)`;
      }
      if (allHumansLocked) {
        return `全員確定 — ${Math.max(1, remainingSec)}秒後に開始`;
      }
      const lockedCount = humanPlayers.filter((s) => s.agentLocked).length;
      return `${activeAgent.nameJa} 確定済 (${lockedCount}/${humanPlayers.length}名確定)`;
    }
    if (isTakenByLockedTeammate) return '味方が選択済み';
    return `${activeAgent.nameJa} をロックイン`;
  })();

  return (
    <div className="fixed inset-0 z-40 flex flex-col overflow-hidden bg-[#080f18] text-[#ece8e1] select-none">
      {/* Atmospheric Agent-Themed & Map-Tinted Stage Backdrop */}
      <div className="pointer-events-none absolute inset-0">
        <img
          src={mapDef.splashUrl}
          alt=""
          referrerPolicy="no-referrer"
          className="h-full w-full object-cover opacity-22"
        />
        <div
          className="absolute inset-0 rp-tactical-grid"
          style={{
            background: `radial-gradient(ellipse 56% 58% at 48% 46%, ${agentAccentColor}26 0%, rgba(11, 20, 31, 0.86) 56%, rgba(7, 12, 20, 0.98) 100%)`,
          }}
        />
      </div>

      {/* =====================================================================
          1. TOP BAR: MAP & MODE | COUNTDOWN TIMER | UTILITY CONTROLS
         ===================================================================== */}
      <header className="relative z-20 flex shrink-0 items-center justify-between gap-4 border-b border-white/12 bg-[#0a131d]/92 px-4 py-2.5 sm:px-6">
        {/* Left: Map Info & Game Mode */}
        <div className="flex min-w-0 items-center gap-3">
          <div className="relative hidden h-11 w-20 shrink-0 overflow-hidden border border-white/20 sm:block">
            <img
              src={mapDef.splashUrl}
              alt={mapDef.codename}
              referrerPolicy="no-referrer"
              className="h-full w-full object-cover"
            />
          </div>
          <div className="min-w-0">
            <div className="flex items-baseline gap-2">
              <span className="font-valorant text-2xl font-bold leading-none tracking-wider text-white">
                {mapDef.codename}
              </span>
              <span className="truncate text-xs font-semibold text-[#9fb2c5]">
                {mapDef.nameJa}
              </span>
            </div>
            <div className="mt-0.5 text-[11px] font-medium text-[#18e6b8]">
              {modeLabel} · {myTeam === 'attackers' ? '攻撃側 (ATTACKING)' : '防衛側 (DEFENDING)'}
            </div>
          </div>
        </div>

        {/* Center: Crisp Countdown Clock */}
        <div className="flex flex-col items-center">
          <div className="text-[10px] font-bold tracking-[0.26em] text-[#9fb2c5]">
            AGENT SELECT
          </div>
          <div
            className={`font-valorant text-4xl font-bold leading-none tracking-wider tabular-nums ${
              remainingSec <= 10 ? 'text-[#ff4655]' : 'text-white'
            }`}
          >
            {remainingSec}
          </div>
        </div>

        {/* Right: Abilities (mobile), Team Chat, Return to Lobby */}
        <div className="flex items-center gap-2">
          <RpButton
            variant="secondary"
            size="sm"
            onClick={() => setShowMobileAbilities((v) => !v)}
            className="lg:hidden"
          >
            スキル詳細
          </RpButton>
          <RpButton
            variant={showChatPanel ? 'mint' : 'secondary'}
            size="sm"
            onClick={() => setShowChatPanel((v) => !v)}
          >
            チャット ({chatMessages.length})
          </RpButton>
          <RpButton variant="back" size="sm" onClick={onOpenMenu}>
            ロビーへ戻る
          </RpButton>
        </div>
      </header>

      {/* =====================================================================
          2. MAIN 3-COLUMN STAGE: LEFT (5 TEAMMATES) | CENTER (3D) | RIGHT (AGENT INFO & 4 ABILITIES)
         ===================================================================== */}
      <div className="relative z-10 grid min-h-0 flex-1 grid-cols-1 lg:grid-cols-12">
        {/* LEFT COLUMN: 5 Team Members Roster */}
        <aside className="hidden min-h-0 flex-col justify-between border-r border-white/10 bg-[#0a131d]/82 p-3 lg:col-span-3 lg:flex xl:p-4">
          <div className="space-y-2 overflow-y-auto">
            <div className="flex items-center justify-between border-b border-white/10 pb-1.5 text-[11px] font-bold tracking-wider text-[#9fb2c5]">
              <span>味方チーム (5名)</span>
              <span className="font-mono text-[#18e6b8]">
                {myTeam === 'attackers' ? 'ATTACKERS' : 'DEFENDERS'}
              </span>
            </div>

            {teamSlots.map((slot) => {
              const member = slot.member;
              const ag = member ? AGENTS[member.agentId] || AGENTS.jett : null;
              const showPortrait = Boolean(ag && member && (!member.isBot || member.agentLocked));
              const isLocked = Boolean(member?.agentLocked);

              return (
                <div
                  key={member?.id || `team-slot-${slot.slotIndex}`}
                  className={`flex items-center gap-2.5 border px-2.5 py-2 transition-colors ${
                    slot.isSelf
                      ? isLocked
                        ? 'border-[#18e6b8] bg-[#10262b]/90'
                        : 'border-amber-300/65 bg-[#15212f]/90'
                      : isLocked
                      ? 'border-[#38bdf8]/45 bg-[#101c28]/88'
                      : 'border-white/10 bg-[#0d1621]/78'
                  }`}
                >
                  {/* Agent Portrait Thumbnail */}
                  <div className="relative flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden border border-white/15 bg-[#080f17]">
                    {showPortrait && ag ? (
                      <OfficialAgentImg
                        agentId={ag.id}
                        variant="display"
                        alt={ag.nameJa}
                        className="h-full w-full object-contain object-bottom"
                      />
                    ) : (
                      <div className="flex items-center gap-1 opacity-55">
                        <span className="h-1.5 w-1.5 rotate-45 bg-white" />
                        <span className="h-1.5 w-1.5 rotate-45 bg-white" />
                      </div>
                    )}
                  </div>

                  {/* Member Name & Pick Status */}
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-1.5">
                      <span
                        className={`truncate text-xs font-bold ${
                          slot.isSelf ? 'text-amber-200' : 'text-white'
                        }`}
                      >
                        {slot.displayLabel}
                      </span>
                      {member?.isBot && (
                        <span className="shrink-0 font-mono text-[10px] font-bold text-[#8ea3b8]">
                          BOT
                        </span>
                      )}
                    </div>
                    <div className="mt-0.5 flex items-center justify-between gap-2 text-[11px]">
                      <span className="truncate font-semibold text-[#cbd5e1]">
                        {showPortrait && ag ? ag.nameJa : 'エージェント未確定'}
                      </span>
                      <span
                        className={`shrink-0 font-bold ${
                          isLocked
                            ? 'text-[#18e6b8]'
                            : member?.isBot
                            ? 'text-[#8ea3b8]'
                            : 'text-amber-300'
                        }`}
                      >
                        {isLocked ? '確定済' : member?.isBot ? '確定待ち' : '選択中'}
                      </span>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Enemy Team Selection Summary */}
          <div className="mt-3 border-t border-white/10 pt-2.5">
            <div className="flex items-center justify-between text-[11px] text-[#9fb2c5]">
              <span>敵チーム編成状況</span>
              <span className="font-bold text-white">
                {hud.playerAgentLocked ? '確定済' : '待機中'}
              </span>
            </div>
            <div className="mt-2 flex items-center gap-2">
              {[0, 1, 2, 3, 4].map((i) => (
                <span
                  key={i}
                  className={`h-2 flex-1 ${
                    hud.playerAgentLocked ? 'bg-[#ff4655]' : 'bg-white/15'
                  }`}
                />
              ))}
            </div>
          </div>
        </aside>

        {/* CENTER STAGE: Large 3D Character Preview (Aspect-Ratio Locked via ResizeObserver) */}
        <main className="relative flex min-h-0 flex-col lg:col-span-5 xl:col-span-6">
          {/* Isolated WebGL mount container */}
          <div
            ref={stageMountRef}
            title="左右ドラッグで3Dモデルを回転"
            className="h-full w-full cursor-grab active:cursor-grabbing"
          />

          {/* Subtle drag hint */}
          <div className="pointer-events-none absolute left-4 top-3 text-[11px] font-medium text-[#9fb2c5]/80">
            左右ドラッグで3Dプレビュー回転
          </div>

          {/* Clean Loading State (never shows raw black screen or flickering 2D image) */}
          {stageModelLoading && (
            <div className="pointer-events-none absolute inset-x-0 bottom-5 flex justify-center">
              <div className="border border-white/20 bg-[#0b131d]/92 px-4 py-2 shadow-xl">
                <RpLoadingSpinner label={`${activeAgent.nameJa} の3Dモデルを読込中...`} />
              </div>
            </div>
          )}

          {stageModelError && !stageModelLoading && (
            <div className="absolute inset-x-4 bottom-5 flex justify-center">
              <RpErrorBanner
                message={`${activeAgent.nameJa} の3Dモデル読込に失敗しました`}
                retryLabel="再読込"
                onRetry={() => setStageRetryNonce((n) => n + 1)}
              />
            </div>
          )}
        </main>

        {/* RIGHT PANEL: Agent Name, Role, Bio, and Real 4 Abilities */}
        <aside
          className={`${
            showMobileAbilities
              ? 'fixed inset-x-4 bottom-44 top-16 z-30 flex'
              : 'hidden lg:flex'
          } min-h-0 flex-col border-l border-white/10 bg-[#0a131d]/92 p-4 lg:static lg:col-span-4 xl:col-span-3`}
        >
          {/* Agent Header */}
          <div className="border-b border-white/12 pb-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-bold tracking-wider text-[#18e6b8]">
                <RoleEmblemSvg role={activeAgent.role as RoleFilterType} className="h-4 w-4" />
                <span>{activeAgent.roleJa}</span>
                <span aria-hidden="true" className="text-white/30">
                  ·
                </span>
                <span className="font-mono text-[11px] text-[#9fb2c5]">{activeAgent.role}</span>
              </div>
              {showMobileAbilities && (
                <RpButton
                  variant="ghost"
                  size="sm"
                  onClick={() => setShowMobileAbilities(false)}
                  className="lg:hidden"
                >
                  ✕
                </RpButton>
              )}
            </div>
            <div className="mt-1 flex items-baseline gap-2.5">
              <h2 className="font-valorant text-4xl font-bold leading-none tracking-wider text-white">
                {activeAgent.nameJa}
              </h2>
              <span className="font-mono text-xs font-bold tracking-widest text-[#9fb2c5]">
                {activeAgent.codename}
              </span>
            </div>
            <p className="mt-2 text-xs leading-relaxed text-[#b5c4d4]">
              {activeAgent.tagline}
            </p>
          </div>

          {/* Abilities List (Passive + C / Q / E / X) */}
          <div className="mt-3 flex-1 space-y-2 overflow-y-auto pr-1">
            {activeAgent.passive && (
              <div className="border border-[#18e6b8]/35 bg-[#0d1f29]/90 p-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-[#18e6b8]">
                    {activeAgent.passive.nameJa}
                  </span>
                  <span className="font-mono text-[10px] font-bold tracking-wider text-[#18e6b8]">
                    PASSIVE
                  </span>
                </div>
                <p className="mt-1 text-[11px] leading-snug text-[#cbd5e1]">
                  {activeAgent.passive.description}
                </p>
              </div>
            )}

            {activeAgent.abilities.map((ab) => (
              <div key={ab.id} className="border border-white/12 bg-[#101b28]/90 p-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex min-w-0 items-center gap-2">
                    <img
                      src={ab.iconUrl}
                      alt={ab.nameJa}
                      referrerPolicy="no-referrer"
                      className="h-6 w-6 shrink-0 object-contain"
                    />
                    <span className="truncate text-xs font-bold text-white">{ab.nameJa}</span>
                  </div>
                  <span
                    className={`shrink-0 font-mono text-[10px] font-bold tabular-nums ${
                      ab.key === 'X' ? 'text-[#ff4655]' : 'text-[#18e6b8]'
                    }`}
                  >
                    {ab.key === 'X'
                      ? `ULT ${activeAgent.ultPoints ?? ab.ultCost ?? 7}pt`
                      : `[${ab.key}] ${(ab.creditCost ?? 0) > 0 ? `${ab.creditCost} CR` : '無料'}`}
                  </span>
                </div>
                <p className="mt-1 text-[11px] leading-snug text-[#a5b6c7]">{ab.description}</p>
              </div>
            ))}
          </div>
        </aside>
      </div>

      {/* =====================================================================
          3. BOTTOM DOCK: ROLE FILTERS + AGENT ROSTER GRID + LOCK-IN CTA
         ===================================================================== */}
      <footer className="relative z-20 shrink-0 border-t border-white/12 bg-[#0a131d]/95 px-4 py-3 sm:px-6">
        <div className="mx-auto flex w-full max-w-[1520px] flex-col gap-2.5">
          {/* Role Filter Strip + Lock-In Action Row */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-1.5">
              {ROLE_FILTERS.map((role) => {
                const active = roleFilter === role;
                return (
                  <button
                    key={role}
                    type="button"
                    onMouseEnter={() => audioEngine.playUiHover()}
                    onClick={() => {
                      audioEngine.playUiClick(true);
                      setRoleFilter(role);
                    }}
                    className={`inline-flex cursor-pointer items-center gap-1.5 border px-2.5 py-1 text-[11px] font-bold whitespace-nowrap transition-colors ${
                      active
                        ? 'border-[#18e6b8] bg-[#18e6b8]/18 text-white'
                        : 'border-white/15 bg-[#101c28] text-[#9fb2c5] hover:border-white/40 hover:text-white'
                    }`}
                  >
                    <RoleEmblemSvg role={role} className="h-3.5 w-3.5" />
                    <span>{ROLE_LABELS_JA[role]}</span>
                  </button>
                );
              })}
              <span className="ml-1 hidden font-mono text-[11px] text-[#7f93a8] sm:inline tabular-nums">
                {filteredAgents.length} / {AGENT_IDS.length} エージェント
              </span>
            </div>

            {/* Lock-In CTA */}
            <div className="flex items-center gap-3">
              {hud.myRole === 'player' ? (
                <RpButton
                  variant={
                    hud.playerAgentLocked
                      ? 'secondary'
                      : isTakenByLockedTeammate
                      ? 'danger'
                      : 'mint'
                  }
                  size="lg"
                  disabled={hud.playerAgentLocked || isTakenByLockedTeammate}
                  onClick={handleLockIn}
                  silent
                  className="min-w-[230px]"
                >
                  {lockButtonText}
                </RpButton>
              ) : (
                <span className="text-xs font-bold text-amber-300">観戦モード待機中</span>
              )}
            </div>
          </div>

          {/* Agent Roster Grid (compact, responsive, single-click preview) */}
          <div className="grid max-h-[146px] grid-cols-6 gap-1.5 overflow-y-auto pr-1 sm:grid-cols-10 md:grid-cols-12 lg:grid-cols-15">
            {filteredAgents.map((ag) => {
              const isSelected = previewAgentId === ag.id;
              const takenInfo = takenByTeammates.get(ag.id);
              const taken = Boolean(takenInfo);
              const disabled = hud.myRole !== 'player' || hud.playerAgentLocked || taken;

              return (
                <RpCharacterCard
                  key={ag.id}
                  name={ag.nameJa}
                  roleLabel={ag.roleJa}
                  iconUrl={ag.iconUrl}
                  selected={isSelected}
                  taken={taken}
                  takenLabel={
                    takenInfo ? (takenInfo.locked ? '確定済' : '選択中') : undefined
                  }
                  disabled={disabled}
                  onClick={() => {
                    if (taken || hud.playerAgentLocked || hud.myRole !== 'player') return;
                    setPreviewAgentId(ag.id);
                    onSelectAgent(ag.id, false);
                  }}
                />
              );
            })}
          </div>
        </div>
      </footer>

      {/* =====================================================================
          4. OPTIONAL TEAM CHAT DRAWER
         ===================================================================== */}
      {showChatPanel && (
        <div className="rp-drawer-enter fixed bottom-48 right-5 z-30 flex w-80 flex-col border border-white/20 bg-[#0b141f]/96 shadow-2xl">
          <div className="flex items-center justify-between border-b border-white/12 px-3 py-2 text-xs font-bold text-white">
            <span>チームチャット</span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setChannel((c) => (c === 'team' ? 'all' : 'team'))}
                className="cursor-pointer border border-white/20 bg-[#132232] px-2 py-0.5 font-mono text-[10px] font-bold text-[#18e6b8]"
              >
                {channel === 'team' ? 'TEAM' : 'ALL'}
              </button>
              <button
                type="button"
                onClick={() => setShowChatPanel(false)}
                className="cursor-pointer px-1 text-[#9fb2c5] hover:text-white"
              >
                ✕
              </button>
            </div>
          </div>
          <div className="h-36 space-y-1 overflow-y-auto px-3 py-2 text-xs">
            {chatMessages.length === 0 ? (
              <div className="text-[#7f93a8]">ピックの相談ができます</div>
            ) : (
              chatMessages.slice(-24).map((m) => (
                <div key={m.id}>
                  <span className="mr-1 font-mono text-[10px] text-[#7f93a8]">
                    [{m.channel === 'team' ? 'TEAM' : 'ALL'}]
                  </span>
                  <span className="font-bold text-[#18e6b8]">{m.senderName}: </span>
                  <span className="text-[#ece8e1]">{m.text}</span>
                </div>
              ))
            )}
          </div>
          <form onSubmit={handleChatSubmit} className="flex border-t border-white/12">
            <input
              type="text"
              value={chatText}
              onChange={(e) => setChatText(e.target.value)}
              placeholder="メッセージを入力..."
              className="w-full bg-transparent px-3 py-1.5 text-xs text-white placeholder-slate-500 focus:outline-none"
            />
            <button
              type="submit"
              className="cursor-pointer bg-white/15 px-3 py-1.5 text-xs font-bold text-white hover:bg-white/25"
            >
              送信
            </button>
          </form>
        </div>
      )}
    </div>
  );
};

export const AgentSelectOverlay = React.memo(AgentSelectOverlayInner, (prev, next) => {
  if (prev.chatMessages !== next.chatMessages) return false;
  const a = prev.hud;
  const b = next.hud;
  if (
    a.mapId !== b.mapId ||
    a.mode !== b.mode ||
    a.myRole !== b.myRole ||
    a.playerTeam !== b.playerTeam ||
    a.playerAgent !== b.playerAgent ||
    a.playerAgentLocked !== b.playerAgentLocked ||
    a.isMultiplayer !== b.isMultiplayer ||
    Math.ceil(a.phaseTimer) !== Math.ceil(b.phaseTimer) ||
    a.scoreboard.length !== b.scoreboard.length
  ) {
    return false;
  }
  for (let i = 0; i < a.scoreboard.length; i++) {
    const sa = a.scoreboard[i];
    const sb = b.scoreboard[i];
    if (
      sa.id !== sb.id ||
      sa.agentId !== sb.agentId ||
      sa.agentLocked !== sb.agentLocked ||
      sa.team !== sb.team
    ) {
      return false;
    }
  }
  return true;
});
