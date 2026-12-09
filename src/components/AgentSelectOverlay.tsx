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
import { AbilityKey, AgentId, HudSnapshot } from '../game/types';
import { getCachedAgentVmeshSync } from '../game/vmeshLoader';
import {
  clearScopedTextureCache,
  createSafeWebGLRenderer,
  disposeObject3D,
  markSceneResourcesNeedsUpdate,
  markScopedTextureCacheNeedsUpdate,
  releaseWebGLRenderer,
} from '../game/webglUtils';
import { RpErrorBanner, RpLoadingSpinner } from './ui/RpUi';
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
type AgentInfoTab = 'INFO' | AbilityKey;

const ROLE_LABELS_JA: Record<RoleFilterType, string> = {
  ALL: 'すべて',
  Initiator: 'イニシエーター',
  Duelist: 'デュエリスト',
  Sentinel: 'センチネル',
  Controller: 'コントローラー',
};

const ROLE_DESCRIPTIONS_JA: Record<Exclude<RoleFilterType, 'ALL'>, string> = {
  Duelist:
    'アビリティーやスキルを駆使しながら、敵と素早く交戦して次々とキルを重ねていく、頼れる自己完結型アタッカー。',
  Initiator:
    'さまざまな角度から攻め込むことで、チームの戦線突破や敵の防衛網を切り崩す起点となる先駆者。',
  Sentinel:
    '攻守の両面においてエリアの防衛や裏取りの警戒に長け、チームを支える鉄壁のエキスパート。',
  Controller:
    '危険なエリアの視界を巧みに遮断し、味方が有利に戦える戦場を作り出す戦術のスペシャリスト。',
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
              <rect key={`${cx}-${cy}`} x={cx - 1.7} y={cy - 1.7} width="3.4" height="3.4" />
            ))
          )}
        </svg>
      );
    case 'Initiator':
      return (
        <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          <circle cx="12" cy="12" r="8.2" stroke="currentColor" strokeWidth="1.9" />
          <path d="M13.5 5.5L8.2 12.6H12.2L10.4 18.5L15.8 11.4H11.8L13.5 5.5Z" fill="currentColor" />
        </svg>
      );
    case 'Duelist':
      return (
        <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          <circle cx="12" cy="12" r="8.5" fill="currentColor" fillOpacity="0.16" stroke="currentColor" strokeWidth="1.9" />
          <path d="M6.8 6.8L17.2 17.2M17.2 6.8L6.8 17.2" stroke="currentColor" strokeWidth="2.4" />
          <circle cx="12" cy="12" r="2.1" fill="#1b4363" stroke="currentColor" strokeWidth="1.5" />
        </svg>
      );
    case 'Sentinel':
      return (
        <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          <path d="M12 3.2L19.8 7.5V14.4L12 20.8L4.2 14.4V7.5L12 3.2Z" stroke="currentColor" strokeWidth="1.9" />
          <polygon points="12,16.8 7.4,9.2 16.6,9.2" fill="currentColor" />
        </svg>
      );
    case 'Controller':
      return (
        <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          <circle cx="12" cy="12" r="8.5" stroke="currentColor" strokeWidth="1.7" strokeOpacity="0.72" />
          <path d="M7.4 14.4L12 9.8L16.6 14.4" stroke="currentColor" strokeWidth="2.1" />
          <path d="M9 17.4L12 14.4L15 17.4" stroke="currentColor" strokeWidth="2.1" />
          <circle cx="12" cy="7.2" r="1.5" fill="currentColor" />
        </svg>
      );
  }
};

const MapEmblemSvg: React.FC<{ className?: string }> = ({ className = 'w-8 h-8' }) => (
  <svg viewBox="0 0 40 40" fill="none" className={className} aria-hidden="true">
    <path
      d="M7 9H33L20 33L7 9Z"
      stroke="currentColor"
      strokeWidth="2.6"
      fill="currentColor"
      fillOpacity="0.14"
    />
    <circle cx="14.5" cy="14" r="2.2" fill="currentColor" />
    <circle cx="25.5" cy="14" r="2.2" fill="currentColor" />
    <circle cx="20" cy="23.5" r="2.2" fill="currentColor" />
    <path d="M14.5 14H25.5L20 23.5L14.5 14Z" stroke="currentColor" strokeWidth="1.4" />
  </svg>
);

const AgentSelectOverlayInner: React.FC<AgentSelectOverlayProps> = ({
  hud,
  chatMessages,
  onSelectAgent,
  onSendChat,
  onOpenMenu,
}) => {
  const [roleFilter, setRoleFilter] = useState<RoleFilterType>('ALL');
  const [infoTab, setInfoTab] = useState<AgentInfoTab>('INFO');
  const [chatExpanded, setChatExpanded] = useState<boolean>(false);
  const [chatText, setChatText] = useState('');
  const [channel, setChannel] = useState<'team' | 'all'>('team');
  const [previewAgentId, setPreviewAgentId] = useState<AgentId>(hud.playerAgent);
  const [mutedSlots, setMutedSlots] = useState<Record<string, boolean>>({});
  const [stageModelLoading, setStageModelLoading] = useState<boolean>(false);
  const [stageModelError, setStageModelError] = useState<boolean>(false);
  const [stageRetryNonce, setStageRetryNonce] = useState<number>(0);

  const STANDING_PORTRAIT_AGENT_IDS = useMemo(
    () => new Set<AgentId>(['oishi', 'ube', 'ito']),
    []
  );
  const [stageViewMode, setStageViewMode] = useState<'portrait' | '3d'>(
    STANDING_PORTRAIT_AGENT_IDS.has(hud.playerAgent) ? 'portrait' : '3d'
  );

  useEffect(() => {
    setPreviewAgentId(hud.playerAgent);
  }, [hud.playerAgent]);

  useEffect(() => {
    setStageViewMode(STANDING_PORTRAIT_AGENT_IDS.has(previewAgentId) ? 'portrait' : '3d');
  }, [previewAgentId, STANDING_PORTRAIT_AGENT_IDS]);

  const stageMountRef = useRef<HTMLDivElement | null>(null);
  const stageAgentGroupRef = useRef<THREE.Group | null>(null);
  const activeAgentBundleRef = useRef<ReturnType<typeof buildAgentModel> | null>(null);
  const dragYawRef = useRef<{ yaw: number; targetYaw: number; dragging: boolean; lastX: number }>({
    yaw: -0.08,
    targetYaw: -0.08,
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

  // Order visible teammates cleanly with player first / centered
  const teamSlots = useMemo(() => {
    const me = teammates.find((t) => t.isPlayer) || null;
    const others = teammates.filter((t) => t !== me);
    const list = me ? [me, ...others.slice(0, 4)] : others.slice(0, 5);
    return list.map((member, idx) => ({
      member,
      slotIndex: idx + 1,
      displayLabel: member.isPlayer ? `自分 (${member.name || 'プレイヤー 1'})` : member.name,
      isSelf: Boolean(member.isPlayer),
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

  // Mount full-stage daylight Three.js 3D Agent Preview renderer with ResizeObserver
  useEffect(() => {
    const container = stageMountRef.current;
    if (!container) return;

    const scopeId = scopeIdRef.current;
    const initW = Math.max(container.clientWidth, 320);
    const initH = Math.max(container.clientHeight, 240);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(31, initW / initH, 0.1, 60);
    camera.position.set(0, 1.36, 2.55);
    camera.lookAt(0, 1.18, 0);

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
    renderer.toneMappingExposure = 1.08;

    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    // Bright Open-Sky Daylight 3-Point Lighting (Matches sunlit blue-sky airfield stage)
    const hemiLight = new THREE.HemisphereLight(0xd9f2ff, 0x3b4450, 1.05);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(0xfff6e5, 1.48);
    keyLight.position.set(2.4, 4.8, 3.6);
    scene.add(keyLight);

    const fillLight = new THREE.DirectionalLight(0xa3dcff, 0.62);
    fillLight.position.set(-2.8, 2.2, 2.5);
    scene.add(fillLight);

    const rimLight = new THREE.DirectionalLight(0xffffff, 0.72);
    rimLight.position.set(-1.6, 3.1, -2.8);
    scene.add(rimLight);

    // Subtle grounded contact shadow beneath agent
    const shadowGeo = new THREE.CircleGeometry(0.62, 32);
    shadowGeo.rotateX(-Math.PI / 2);
    const shadowMat = new THREE.MeshBasicMaterial({
      color: 0x0b1016,
      transparent: true,
      opacity: 0.36,
      depthWrite: false,
    });
    const contactShadow = new THREE.Mesh(shadowGeo, shadowMat);
    contactShadow.position.set(0, 0.002, 0);
    scene.add(contactShadow);

    const agentStageGroup = new THREE.Group();
    agentStageGroup.position.set(0, 0, 0);
    scene.add(agentStageGroup);
    stageAgentGroupRef.current = agentStageGroup;

    let rafId = 0;
    let lastMs = 0;
    let contextLost = false;
    let disposed = false;
    const minFrameMs = 28;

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
      camera.position.z = w / h < 1.35 ? 2.95 : 2.55;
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
      activeAgentBundleRef.current = null;
      stageAgentGroupRef.current = null;
      clearScopedTextureCache(scopeId);
      releaseWebGLRenderer(renderer);
    };
  }, []);

  // Swap 3D agent model whenever previewAgentId changes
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

    dragYawRef.current.yaw = -0.26;
    dragYawRef.current.targetYaw = -0.08;

    const bundle = buildAgentModel('attackers', previewAgentId, undefined, {
      hideWeapon: false,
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
    bundle.root.scale.setScalar(1.1);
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
      ? 'スタンダード - アンレート'
      : hud.isMultiplayer
      ? 'スタンダード - カスタム'
      : 'スイフトプレイ';

  const remainingSec = Math.max(0, Math.ceil(hud.phaseTimer));

  const lockButtonText = (() => {
    if (hud.playerAgentLocked) {
      const humanPlayers = hud.scoreboard.filter((s) => !s.isBot);
      const allHumansLocked =
        humanPlayers.length > 0 && humanPlayers.every((s) => s.agentLocked);
      if (!hud.isMultiplayer || allHumansLocked) {
        return `確定済 (${Math.max(1, remainingSec)}秒)`;
      }
      const lockedCount = humanPlayers.filter((s) => s.agentLocked).length;
      return `確定済 (${lockedCount}/${humanPlayers.length})`;
    }
    if (isTakenByLockedTeammate) return '味方が選択済み';
    return '選択';
  })();

  const selectedAbility =
    infoTab === 'INFO'
      ? null
      : activeAgent.abilities.find((ab) => ab.key === infoTab) || activeAgent.abilities[0] || null;

  const roleDescJa =
    ROLE_DESCRIPTIONS_JA[activeAgent.role as Exclude<RoleFilterType, 'ALL'>] ||
    ROLE_DESCRIPTIONS_JA.Duelist;

  return (
    <div className="fixed inset-0 z-40 overflow-hidden bg-[#2b98e6] text-white select-none">
      {/* =====================================================================
          OPEN DAYTIME SKY + DISTANT MOUNTAINS + CONCRETE RAILING + TARMAC STAGE
         ===================================================================== */}
      <div className="pointer-events-none absolute inset-0 overflow-hidden">
        {/* Bright Sky Gradient */}
        <div
          className="absolute inset-x-0 top-0 h-[74%]"
          style={{
            background:
              'linear-gradient(180deg, #1b8ae0 0%, #37a7f0 38%, #77cefc 74%, #bdeaff 100%)',
          }}
        />

        {/* Stylized Soft Cloud Banks & Misty Mountain Silhouette */}
        <svg
          viewBox="0 0 1920 1080"
          preserveAspectRatio="xMidYMax slice"
          className="absolute inset-0 h-full w-full"
          aria-hidden="true"
        >
          {/* Soft horizon cloud glow */}
          <ellipse cx="320" cy="660" rx="420" ry="100" fill="#e6f7ff" fillOpacity="0.34" />
          <ellipse cx="1480" cy="685" rx="520" ry="95" fill="#dff4ff" fillOpacity="0.22" />
          <ellipse cx="890" cy="690" rx="540" ry="115" fill="#eefaff" fillOpacity="0.38" />

          {/* Distant Blue-Green Mountain Ridge */}
          <path
            d="M0 785 L0 640 L110 612 L215 655 L340 620 L485 690 L660 720 L920 738 L1220 715 L1460 662 L1560 688 L1675 636 L1790 694 L1920 676 L1920 785 Z"
            fill="#7a9eb2"
            fillOpacity="0.42"
          />
          <path
            d="M0 790 L0 708 L155 680 L280 712 L420 698 L560 742 L1340 746 L1495 704 L1665 676 L1775 724 L1920 710 L1920 790 Z"
            fill="#56727e"
            fillOpacity="0.58"
          />

          {/* Metallic/Concrete Low Runway Barrier Wall */}
          <rect x="0" y="772" width="1920" height="44" fill="#a8b6c7" />
          <rect x="0" y="772" width="1920" height="7" fill="#d7e1ec" />
          <rect x="0" y="810" width="1920" height="10" fill="#6b7788" />
          <line x1="0" y1="787" x2="1920" y2="787" stroke="#647182" strokeWidth="3" />
          <line x1="0" y1="798" x2="1920" y2="798" stroke="#7d8a9c" strokeWidth="2" />
          {Array.from({ length: 19 }).map((_, idx) => {
            const x = 60 + idx * 100;
            return (
              <g key={idx}>
                <polygon
                  points={`${x},772 ${x + 14},772 ${x + 4},816 ${x - 10},816`}
                  fill="#8795a7"
                  fillOpacity="0.72"
                />
              </g>
            );
          })}

          {/* Dark Asphalt Helipad / Airfield Tarmac Floor */}
          <polygon points="0,818 1920,818 1920,1080 0,1080" fill="url(#rpTarmacGrad)" />
          {/* Curved Golden-Yellow Runway Markings */}
          <ellipse
            cx="960"
            cy="1125"
            rx="1120"
            ry="205"
            fill="none"
            stroke="#d4a024"
            strokeWidth="5"
            strokeOpacity="0.88"
          />
          <ellipse
            cx="960"
            cy="1155"
            rx="840"
            ry="150"
            fill="none"
            stroke="#596270"
            strokeWidth="2"
            strokeOpacity="0.45"
          />
          {/* Subtle yellow dashed taxi ticks on right */}
          <polygon points="1540,836 1576,836 1605,848 1564,848" fill="#d4a024" fillOpacity="0.78" />
          <polygon points="1618,862 1658,862 1692,876 1648,876" fill="#d4a024" fillOpacity="0.72" />

          <defs>
            <linearGradient id="rpTarmacGrad" x1="0" y1="818" x2="0" y2="1080" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#3c424c" />
              <stop offset="45%" stopColor="#30353e" />
              <stop offset="100%" stopColor="#23272e" />
            </linearGradient>
          </defs>
        </svg>
      </div>

      {/* =====================================================================
          CENTER AGENT PREVIEW STAGE (Standing 2D Portrait or Interactive 3D Canvas)
         ===================================================================== */}
      <div
        ref={stageMountRef}
        title="左右ドラッグで3Dモデルを回転"
        className={`absolute inset-0 z-10 cursor-grab active:cursor-grabbing transition-opacity duration-200 ${
          stageViewMode === 'portrait' ? 'pointer-events-none opacity-0' : 'opacity-100'
        }`}
      />

      {stageViewMode === 'portrait' && (
        <div className="pointer-events-none absolute inset-x-0 top-6 bottom-[198px] z-10 flex items-end justify-center sm:bottom-[212px]">
          <img
            src={activeAgent.portraitUrl}
            alt={activeAgent.nameJa}
            referrerPolicy="no-referrer"
            draggable={false}
            className="h-full max-h-[68vh] w-auto object-contain object-bottom drop-shadow-[0_18px_36px_rgba(0,0,0,0.55)]"
          />
        </div>
      )}

      {STANDING_PORTRAIT_AGENT_IDS.has(previewAgentId) && (
        <div className="pointer-events-auto absolute left-1/2 top-4 z-30 flex -translate-x-1/2 items-center gap-1 border border-white/25 bg-[#0d1926]/82 p-1 text-[11px] font-bold backdrop-blur-xs shadow-lg">
          <button
            type="button"
            onClick={() => setStageViewMode('portrait')}
            className={`cursor-pointer px-2.5 py-1 transition-colors ${
              stageViewMode === 'portrait'
                ? 'bg-[#18e6b8] text-[#071018]'
                : 'text-white/80 hover:text-white'
            }`}
          >
            立ち絵 (2D)
          </button>
          <button
            type="button"
            onClick={() => setStageViewMode('3d')}
            className={`cursor-pointer px-2.5 py-1 transition-colors ${
              stageViewMode === '3d'
                ? 'bg-[#18e6b8] text-[#071018]'
                : 'text-white/80 hover:text-white'
            }`}
          >
            3Dモデル
          </button>
        </div>
      )}

      {/* Clean 3D Model Loading / Error Toast */}
      {stageViewMode === '3d' && stageModelLoading && (
        <div className="pointer-events-none absolute left-1/2 top-14 z-30 -translate-x-1/2">
          <div className="border border-white/25 bg-[#0d1926]/82 px-4 py-1.5 backdrop-blur-sm shadow-xl">
            <RpLoadingSpinner label={`${activeAgent.nameJa} 3Dモデル読込中...`} />
          </div>
        </div>
      )}
      {stageViewMode === '3d' && stageModelError && !stageModelLoading && (
        <div className="absolute left-1/2 top-14 z-30 -translate-x-1/2">
          <RpErrorBanner
            message={`${activeAgent.nameJa} の3Dモデル読込に失敗しました`}
            retryLabel="再読込"
            onRetry={() => setStageRetryNonce((n) => n + 1)}
          />
        </div>
      )}

      {/* =====================================================================
          TOP-RIGHT DISCREET RETURN BUTTON
         ===================================================================== */}
      <div className="absolute right-4 top-3 z-30 flex items-center gap-2 sm:right-6">
        <button
          type="button"
          onClick={onOpenMenu}
          className="cursor-pointer border border-white/30 bg-[#0d1e2e]/55 px-3 py-1.5 text-xs font-bold tracking-wider text-white/95 backdrop-blur-xs transition-colors hover:border-white/70 hover:bg-[#0d1e2e]/82"
        >
          ← ロビーへ戻る
        </button>
      </div>

      {/* =====================================================================
          LEFT FLOATING COLUMN: MAP BANNER + 5 ROLE ICONS + 4-COL AGENT GRID
         ===================================================================== */}
      <aside className="pointer-events-auto absolute left-4 top-6 z-20 flex w-[256px] flex-col sm:left-6 sm:top-10 sm:w-[292px] xl:w-[312px]">
        {/* Compact Map Banner Card */}
        <div className="relative h-[56px] w-full overflow-hidden border border-white/30 bg-[#131d29] shadow-lg sm:h-[62px]">
          <img
            src={mapDef.splashUrl}
            alt={mapDef.nameJa}
            referrerPolicy="no-referrer"
            className="absolute inset-0 h-full w-full object-cover opacity-75"
          />
          <div
            className="absolute inset-0"
            style={{
              background:
                'linear-gradient(90deg, rgba(13, 21, 31, 0.94) 0%, rgba(13, 21, 31, 0.72) 56%, rgba(13, 21, 31, 0.25) 100%)',
            }}
          />
          <div className="relative z-10 flex h-full items-center gap-2.5 px-3">
            <MapEmblemSvg className="h-8 w-8 shrink-0 text-white/95" />
            <div className="min-w-0">
              <div className="truncate text-lg font-black leading-tight tracking-wide text-white sm:text-xl">
                {mapDef.nameJa}
              </div>
              <div className="truncate text-[11px] font-medium text-white/80">{modeLabel}</div>
            </div>
          </div>
        </div>

        {/* 5 Square Role Filter Icon Buttons */}
        <div className="mt-2.5 grid grid-cols-5 gap-1.5">
          {ROLE_FILTERS.map((role) => {
            const active = roleFilter === role;
            return (
              <button
                key={role}
                type="button"
                title={ROLE_LABELS_JA[role]}
                aria-label={ROLE_LABELS_JA[role]}
                onMouseEnter={() => audioEngine.playUiHover()}
                onClick={() => {
                  audioEngine.playUiClick(true);
                  setRoleFilter(role);
                }}
                className={`flex h-[42px] cursor-pointer items-center justify-center transition-all sm:h-[46px] ${
                  active
                    ? 'border-2 border-white bg-[#2c72a8]/75 text-white shadow-[0_0_12px_rgba(255,255,255,0.28)]'
                    : 'border border-white/35 bg-[#205985]/45 text-white/85 hover:border-white/70 hover:bg-[#2a6ea3]/60 hover:text-white'
                }`}
              >
                <RoleEmblemSvg role={role} className="h-5 w-5" />
              </button>
            );
          })}
        </div>

        {/* 4-Column Vertical Scrollable Agent Portrait Grid with Slim White Scrollbar */}
        <div className="mt-2.5 grid max-h-[calc(100vh-258px)] grid-cols-4 gap-1.5 overflow-y-auto pr-2 [&::-webkit-scrollbar-thumb]:bg-white/90 [&::-webkit-scrollbar-track]:bg-white/20 [&::-webkit-scrollbar]:w-1.5">
          {filteredAgents.map((ag) => {
            const isSelected = previewAgentId === ag.id;
            const takenInfo = takenByTeammates.get(ag.id);
            const taken = Boolean(takenInfo);
            const disabled = hud.myRole !== 'player' || hud.playerAgentLocked || taken;

            return (
              <button
                key={ag.id}
                type="button"
                title={`${ag.nameJa} (${ag.roleJa})`}
                disabled={disabled}
                onMouseEnter={() => audioEngine.playUiHover()}
                onClick={() => {
                  if (taken || hud.playerAgentLocked || hud.myRole !== 'player') return;
                  audioEngine.playUiClick(false);
                  setPreviewAgentId(ag.id);
                  onSelectAgent(ag.id, false);
                }}
                className={`group relative aspect-square overflow-hidden transition-all ${
                  isSelected
                    ? 'border-2 border-[#f6e891] bg-[#2a5c80]/75 shadow-[0_0_14px_rgba(246,232,145,0.45)]'
                    : taken
                    ? 'cursor-not-allowed border border-white/25 bg-[#122434]/75 opacity-55 grayscale'
                    : 'cursor-pointer border border-white/40 bg-[#1a496d]/55 hover:border-white/90 hover:bg-[#276696]/70'
                }`}
              >
                {/* Selected top-left golden corner triangle like VALORANT */}
                {isSelected && (
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute left-0 top-0 z-10 h-0 w-0 border-r-[11px] border-t-[11px] border-r-transparent border-t-[#f6e891]"
                  />
                )}
                <OfficialAgentImg
                  agentId={ag.id}
                  variant="display"
                  alt={ag.nameJa}
                  className="h-full w-full object-cover object-top transition-transform duration-150 group-hover:scale-105"
                />
                {taken && (
                  <div className="absolute inset-x-0 bottom-0 bg-black/75 py-0.5 text-center text-[9px] font-bold text-[#ff707c]">
                    {takenInfo?.locked ? '確定済' : '選択中'}
                  </div>
                )}
              </button>
            );
          })}
        </div>
      </aside>

      {/* =====================================================================
          RIGHT FLOATING AGENT BIO & INFO/C/Q/E/X ABILITY TABS (Directly over Sky)
         ===================================================================== */}
      <aside className="pointer-events-auto absolute right-4 top-14 z-20 hidden w-[290px] flex-col sm:right-8 sm:top-16 md:flex lg:w-[332px] xl:right-12 xl:w-[356px]">
        <div className="text-xs font-bold tracking-[0.12em] text-white/90 drop-shadow-[0_1px_3px_rgba(0,0,0,0.45)] sm:text-sm">
          {activeAgent.roleJa}
        </div>
        <h2 className="mt-0.5 font-sans text-4xl font-black leading-none tracking-wide text-[#f6e891] drop-shadow-[0_2px_10px_rgba(0,0,0,0.3)] lg:text-5xl xl:text-[54px]">
          {activeAgent.nameJa}
        </h2>

        {/* 5 Horizontal Glass Tabs: INFO, C, Q, E, X */}
        <div className="mt-4 grid grid-cols-5 gap-1.5">
          {(
            [
              { id: 'INFO' as const, label: 'INFO', iconUrl: null },
              ...activeAgent.abilities.slice(0, 4).map((ab) => ({
                id: ab.key as AgentInfoTab,
                label: ab.key,
                iconUrl: ab.iconUrl,
              })),
            ]
          ).map((t) => {
            const active = infoTab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onMouseEnter={() => audioEngine.playUiHover()}
                onClick={() => {
                  audioEngine.playUiClick(false);
                  setInfoTab(t.id);
                }}
                className={`flex h-[60px] cursor-pointer flex-col items-center justify-between py-2 transition-all sm:h-[66px] ${
                  active
                    ? 'border-t-2 border-white bg-gradient-to-b from-white/65 via-white/32 to-white/12 text-white shadow-[0_6px_18px_rgba(0,0,0,0.16)]'
                    : 'border-t border-white/25 bg-[#1e5580]/30 text-white/85 hover:bg-white/22 hover:text-white'
                }`}
              >
                <div className="flex h-7 w-7 items-center justify-center">
                  {t.id === 'INFO' ? (
                    <RoleEmblemSvg
                      role={activeAgent.role as RoleFilterType}
                      className="h-6 w-6 text-white"
                    />
                  ) : (
                    <img
                      src={t.iconUrl || ''}
                      alt={t.label}
                      referrerPolicy="no-referrer"
                      className="h-6 w-6 object-contain brightness-110 drop-shadow-[0_1px_2px_rgba(0,0,0,0.35)]"
                    />
                  )}
                </div>
                <span className="font-mono text-[11px] font-bold tracking-wider">{t.label}</span>
              </button>
            );
          })}
        </div>

        {/* Clean Floating Copy directly over sky backdrop */}
        <div className="mt-5 text-[13px] leading-relaxed text-white drop-shadow-[0_1px_4px_rgba(0,0,0,0.52)]">
          {infoTab === 'INFO' ? (
            <>
              <p className="font-medium text-white/95">{activeAgent.tagline}</p>
              <div className="mt-4">
                <div className="text-sm font-black tracking-wide text-white">
                  {activeAgent.roleJa}
                </div>
                <p className="mt-1 text-xs leading-relaxed text-white/90">{roleDescJa}</p>
              </div>
              {activeAgent.passive && (
                <div className="mt-3.5 border-l-2 border-[#f6e891] bg-[#0e3454]/35 px-2.5 py-1.5 backdrop-blur-[1px]">
                  <div className="text-[11px] font-bold text-[#f6e891]">
                    パッシブ · {activeAgent.passive.nameJa}
                  </div>
                  <p className="mt-0.5 text-[11px] leading-snug text-white">
                    {activeAgent.passive.description}
                  </p>
                </div>
              )}
            </>
          ) : selectedAbility ? (
            <div>
              <div className="flex items-baseline justify-between gap-2">
                <div className="text-base font-black text-[#f6e891]">{selectedAbility.nameJa}</div>
                <span className="font-mono text-[11px] font-bold text-white/90 tabular-nums">
                  {selectedAbility.key === 'X'
                    ? `ULT ${activeAgent.ultPoints ?? selectedAbility.ultCost ?? 7}pt`
                    : (selectedAbility.creditCost ?? 0) > 0
                    ? `${selectedAbility.creditCost} CR`
                    : '無料'}
                </span>
              </div>
              <div className="mt-0.5 font-mono text-[11px] uppercase tracking-wider text-white/75">
                [{selectedAbility.key}] {selectedAbility.name}
              </div>
              <p className="mt-2.5 text-[13px] leading-relaxed text-white/95">
                {selectedAbility.description}
              </p>
            </div>
          ) : null}
        </div>
      </aside>

      {/* =====================================================================
          CENTER-BOTTOM: CHEVRON COUNTDOWN + CORAL-RED LOCK CTA + TEAMMATE CARDS
         ===================================================================== */}
      <div className="pointer-events-auto absolute bottom-3 left-1/2 z-20 flex -translate-x-1/2 flex-col items-center sm:bottom-4">
        {/* Translucent Triangle / Chevron Countdown Timer */}
        <div className="relative mb-[-4px] flex h-[54px] w-[112px] items-end justify-center pb-2">
          <svg
            viewBox="0 0 112 56"
            className="pointer-events-none absolute inset-0 h-full w-full"
            aria-hidden="true"
          >
            <polygon
              points="56,3 108,55 4,55"
              fill="rgba(255,255,255,0.22)"
              stroke="rgba(255,255,255,0.45)"
              strokeWidth="1.2"
            />
          </svg>
          <span
            className={`relative z-10 font-sans text-3xl font-black leading-none tracking-tight tabular-nums drop-shadow-[0_2px_6px_rgba(0,0,0,0.45)] ${
              remainingSec <= 10 ? 'text-[#ff4655]' : 'text-white'
            }`}
          >
            {remainingSec}
          </span>
        </div>

        {/* Coral-Red Flat Lock-In CTA Button */}
        {hud.myRole === 'player' ? (
          <button
            type="button"
            disabled={hud.playerAgentLocked || isTakenByLockedTeammate}
            onMouseEnter={() => audioEngine.playUiHover()}
            onClick={handleLockIn}
            className={`h-[44px] w-[212px] text-center text-base font-black tracking-[0.14em] shadow-[0_8px_22px_rgba(0,0,0,0.35)] transition-all sm:h-[46px] sm:w-[236px] ${
              hud.playerAgentLocked
                ? 'cursor-default border border-[#5be6c8]/70 bg-[#15353c]/92 text-[#7ef7dc]'
                : isTakenByLockedTeammate
                ? 'cursor-not-allowed bg-[#5a222b]/90 text-white/75'
                : 'cursor-pointer bg-[#ff4b57] text-white hover:bg-[#ff5e69] active:scale-[0.99]'
            }`}
          >
            {lockButtonText}
          </button>
        ) : (
          <div className="flex h-[44px] w-[220px] items-center justify-center border border-amber-300/60 bg-[#121c26]/90 text-xs font-bold text-amber-200">
            観戦モード待機中
          </div>
        )}

        {/* Horizontal Teammate Pick Cards Row */}
        <div className="mt-2.5 flex items-start justify-center gap-2">
          {teamSlots.map((slot) => {
            const member = slot.member;
            const ag = AGENTS[member.agentId] || AGENTS.jett;
            const showPortrait = Boolean(!member.isBot || member.agentLocked);
            const isLocked = Boolean(member.agentLocked);
            const isMuted = Boolean(mutedSlots[member.id]);

            return (
              <div
                key={member.id}
                className="flex w-[88px] flex-col items-center sm:w-[100px]"
              >
                {/* Portrait Tile */}
                <div
                  className={`relative h-[74px] w-full overflow-hidden border bg-[#123346]/85 shadow-lg sm:h-[82px] ${
                    slot.isSelf
                      ? isLocked
                        ? 'border-[#5be6c8]'
                        : 'border-white/70'
                      : isLocked
                      ? 'border-[#7dd3fc]/70'
                      : 'border-white/30'
                  }`}
                >
                  {showPortrait ? (
                    <>
                      <OfficialAgentImg
                        agentId={ag.id}
                        variant="display"
                        alt={ag.nameJa}
                        className={`h-full w-full object-cover object-top ${
                          !isLocked ? 'brightness-90 saturate-75' : ''
                        }`}
                      />
                      {/* Holographic scanline tint while still hovering (not locked) */}
                      {!isLocked && (
                        <div
                          className="pointer-events-none absolute inset-0"
                          style={{
                            background:
                              'repeating-linear-gradient(180deg, rgba(64,218,228,0.22) 0px, rgba(64,218,228,0.22) 2px, rgba(14,42,58,0.28) 2px, rgba(14,42,58,0.28) 4px)',
                          }}
                        />
                      )}
                    </>
                  ) : (
                    <div className="flex h-full w-full items-center justify-center bg-[#12202d]/90">
                      <span className="h-2 w-2 rotate-45 bg-white/40" />
                    </div>
                  )}
                </div>

                {/* Overlapping Diamond Role Emblem + Name/Status Caption Box */}
                <div className="relative w-full border-x border-b border-white/15 bg-[#101820]/86 px-1 pb-1.5 pt-3 text-center">
                  <div className="absolute left-1/2 top-0 flex h-[22px] w-[22px] -translate-x-1/2 -translate-y-1/2 rotate-45 items-center justify-center border border-white/55 bg-[#121c26]">
                    <div className="-rotate-45">
                      <RoleEmblemSvg
                        role={(showPortrait ? ag.role : 'ALL') as RoleFilterType}
                        className="h-3 w-3 text-white"
                      />
                    </div>
                  </div>
                  <div
                    className={`truncate text-[10px] font-bold leading-tight ${
                      slot.isSelf ? 'text-[#f6e891]' : 'text-white/95'
                    }`}
                  >
                    {slot.displayLabel}
                  </div>
                  <div
                    className={`mt-0.5 truncate text-[9px] font-medium ${
                      isLocked ? 'text-[#67ecd0]' : 'text-white/65'
                    }`}
                  >
                    {isLocked ? '確定済' : member.isBot ? '選択待機中...' : '選択中...'}
                  </div>
                </div>

                {/* Compact Voice / Mute Icon Square */}
                <button
                  type="button"
                  title={isMuted ? 'ボイスミュート解除' : 'ボイスミュート'}
                  onClick={() =>
                    setMutedSlots((prev) => ({ ...prev, [member.id]: !prev[member.id] }))
                  }
                  className="mt-0.5 flex h-[19px] w-[28px] cursor-pointer items-center justify-center border border-white/15 bg-[#101820]/78 text-white/80 hover:bg-[#1b2938] hover:text-white"
                >
                  <svg viewBox="0 0 20 20" fill="currentColor" className="h-3 w-3" aria-hidden="true">
                    {isMuted ? (
                      <path d="M9.5 4.5L5.8 7.6H3v4.8h2.8l3.7 3.1V4.5zm3.3 3.2l2.1 2.3-2.1 2.3 1.1 1 2.1-2.3 2.1 2.3 1.1-1-2.1-2.3 2.1-2.3-1.1-1-2.1 2.3-2.1-2.3-1.1 1z" />
                    ) : (
                      <path d="M9.5 4.5L5.8 7.6H3v4.8h2.8l3.7 3.1V4.5zm3.1 2.3a4.3 4.3 0 010 6.4l1.1 1.1a5.9 5.9 0 000-8.6l-1.1 1.1z" />
                    )}
                  </svg>
                </button>
              </div>
            );
          })}
        </div>
      </div>

      {/* =====================================================================
          BOTTOM-LEFT INLINE TEAM CHAT BAR (Expandable Log Popover)
         ===================================================================== */}
      <div className="pointer-events-auto absolute bottom-3 left-4 z-30 w-[264px] sm:left-6 sm:w-[300px]">
        {chatExpanded && (
          <div className="mb-1.5 border border-white/20 bg-[#0d151e]/88 backdrop-blur-sm shadow-xl">
            <div className="flex items-center justify-between border-b border-white/10 px-2.5 py-1 text-[10px] font-bold text-white/75">
              <span>{channel === 'team' ? 'チームチャット' : '全体チャット'}</span>
              <button
                type="button"
                onClick={() => setChatExpanded(false)}
                className="cursor-pointer px-1 text-white/60 hover:text-white"
              >
                ✕
              </button>
            </div>
            <div className="max-h-32 space-y-1 overflow-y-auto px-2.5 py-2 text-[11px]">
              {chatMessages.length === 0 ? (
                <div className="text-white/50">ピックの相談ができます</div>
              ) : (
                chatMessages.slice(-20).map((m) => (
                  <div key={m.id} className="leading-snug">
                    <span className="mr-1 font-mono text-[9px] text-white/50">
                      [{m.channel === 'team' ? 'TEAM' : 'ALL'}]
                    </span>
                    <span className="font-bold text-[#67ecd0]">{m.senderName}: </span>
                    <span className="text-white/90">{m.text}</span>
                  </div>
                ))
              )}
            </div>
          </div>
        )}

        <form
          onSubmit={handleChatSubmit}
          className="flex h-[28px] items-center border border-white/20 bg-[#12171e]/78 backdrop-blur-xs"
        >
          <button
            type="button"
            onClick={() => setChannel((c) => (c === 'team' ? 'all' : 'team'))}
            className="h-full shrink-0 cursor-pointer px-2 text-[11px] font-semibold text-white/85 hover:text-[#67ecd0]"
            title="クリックでチーム/全体切替"
          >
            {channel === 'team' ? 'チーム:' : '全体:'}
          </button>
          <input
            type="text"
            value={chatText}
            onFocus={() => setChatExpanded(true)}
            onChange={(e) => setChatText(e.target.value)}
            placeholder=""
            aria-label="チームチャット入力"
            className="h-full min-w-0 flex-1 bg-transparent px-1 text-[11px] text-white focus:outline-none"
          />
          <button
            type="button"
            onClick={() => setChatExpanded((v) => !v)}
            title="チャット履歴を開閉"
            className="flex h-full w-7 shrink-0 cursor-pointer items-center justify-center border-l border-white/15 text-white/75 hover:bg-white/10 hover:text-white"
          >
            <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.6" className="h-3.5 w-3.5" aria-hidden="true">
              <path d="M4 5h12v8H8l-4 3V5z" />
            </svg>
          </button>
        </form>
      </div>

      {/* =====================================================================
          BOTTOM-RIGHT ENEMY SELECTION STATUS
         ===================================================================== */}
      <div className="pointer-events-none absolute bottom-4 right-5 z-20 flex flex-col items-end gap-1.5 sm:right-8">
        <span className="text-xs font-medium tracking-wider text-white/85 drop-shadow-[0_1px_3px_rgba(0,0,0,0.55)]">
          {hud.playerAgentLocked ? '敵チーム選択完了' : '敵チーム選択中'}
        </span>
        <span
          className={`h-2.5 w-2.5 rotate-45 ${
            hud.playerAgentLocked ? 'bg-white/75' : 'bg-white/40'
          }`}
        />
      </div>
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
