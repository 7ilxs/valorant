import React, { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import {
  assetManager,
  AssetPriority,
  getCachedCustomGlbAgentSync,
  isCustomGlbAgent,
} from '../game/assetManager';
import { AGENT_IDS, AGENTS } from '../game/constants';
import { MAPS_DATA } from '../game/mapsData';
import { buildAgentModel, prewarmAgentAssets } from '../game/models';
import { ChatMessage } from '../game/netTypes';
import { AgentId, HudSnapshot } from '../game/types';
import { getCachedAgentVmeshSync } from '../game/vmeshLoader';
import {
  clearScopedTextureCache,
  createSafeWebGLRenderer,
  createStudioEnvironment,
  disposeObject3D,
  markSceneResourcesNeedsUpdate,
  markScopedTextureCacheNeedsUpdate,
  releaseWebGLRenderer,
  StudioEnvironmentHandle,
} from '../game/webglUtils';

let agentSelectScopeCounter = 0;

interface AgentSelectOverlayProps {
  hud: HudSnapshot;
  chatMessages: ChatMessage[];
  onSelectAgent: (agentId: AgentId, lock: boolean) => void;
  onSendChat: (text: string, channel: 'all' | 'team') => void;
  onOpenMenu: () => void;
}

// Exact role filter order from VALORANT console/PC screenshot:
// [All (9-dot grid)] [Initiator] [Duelist] [Sentinel] [Controller]
const ROLE_FILTERS = ['ALL', 'Initiator', 'Duelist', 'Sentinel', 'Controller'] as const;
type RoleFilterType = (typeof ROLE_FILTERS)[number];

const ROLE_LABELS_JA: Record<RoleFilterType, string> = {
  ALL: 'すべて',
  Initiator: 'イニシエーター',
  Duelist: 'デュエリスト',
  Sentinel: 'センチネル',
  Controller: 'コントローラー',
};

const PAGE_SIZE = 24; // 4 columns x 6 rows per page, matching screenshot (Page 1/2)

const RoleEmblemSvg: React.FC<{ role: RoleFilterType; className?: string }> = ({
  role,
  className = 'w-5 h-5',
}) => {
  switch (role) {
    case 'ALL':
      return (
        <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
          {[5, 12, 19].map((cx) =>
            [5, 12, 19].map((cy) => <rect key={`${cx}-${cy}`} x={cx - 1.6} y={cy - 1.6} width="3.2" height="3.2" />)
          )}
        </svg>
      );
    case 'Initiator':
      return (
        <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          <path
            d="M12 3L20 11L12 21L4 11L12 3Z"
            stroke="currentColor"
            strokeWidth="1.9"
          />
          <path
            d="M13.5 6.5L8.5 12.5H12.5L10.5 17.5L15.5 11.5H11.5L13.5 6.5Z"
            fill="currentColor"
          />
        </svg>
      );
    case 'Duelist':
      return (
        <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          <circle cx="12" cy="12" r="8.5" stroke="currentColor" strokeWidth="1.8" />
          <path
            d="M7 7L17 17M17 7L7 17"
            stroke="currentColor"
            strokeWidth="2.1"
          />
          <circle cx="12" cy="12" r="2.2" fill="#1b2634" stroke="currentColor" strokeWidth="1.6" />
        </svg>
      );
    case 'Sentinel':
      return (
        <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          <path
            d="M12 3L20 7.5V14.5L12 21L4 14.5V7.5L12 3Z"
            stroke="currentColor"
            strokeWidth="1.9"
          />
          <polygon points="12,16.5 7.5,9 16.5,9" fill="currentColor" />
        </svg>
      );
    case 'Controller':
      return (
        <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          <circle cx="12" cy="12" r="8.5" stroke="currentColor" strokeWidth="1.7" strokeOpacity="0.65" />
          <path
            d="M7.5 14.5L12 10L16.5 14.5"
            stroke="currentColor"
            strokeWidth="2"
          />
          <path
            d="M9 17.2L12 14.2L15 17.2"
            stroke="currentColor"
            strokeWidth="2"
          />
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
  const [page, setPage] = useState<number>(1);
  const [showAbilitiesPanel, setShowAbilitiesPanel] = useState<boolean>(false);
  const [showChatPanel, setShowChatPanel] = useState<boolean>(false);
  const [chatText, setChatText] = useState('');
  const [channel, setChannel] = useState<'team' | 'all'>('team');
  const [hasInteractedWithAgent, setHasInteractedWithAgent] = useState<boolean>(true);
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
  const hoverWarmupRef = useRef<{ timer: number; controller: AbortController | null; agentId: AgentId | null }>({
    timer: 0,
    controller: null,
    agentId: null,
  });

  const scheduleHoverWarmup = (agentId: AgentId) => {
    const state = hoverWarmupRef.current;
    if (state.agentId === agentId) return;
    if (state.timer) {
      window.clearTimeout(state.timer);
      state.timer = 0;
    }
    state.controller?.abort();
    state.controller = null;
    state.agentId = agentId;
    state.timer = window.setTimeout(() => {
      state.timer = 0;
      const ctrl = new AbortController();
      state.controller = ctrl;
      void prewarmAgentAssets(agentId, AssetPriority.HIGH, ctrl.signal);
    }, 65);
  };

  useEffect(() => {
    return () => {
      const state = hoverWarmupRef.current;
      if (state.timer) window.clearTimeout(state.timer);
      state.controller?.abort();
    };
  }, []);
  const dragYawRef = useRef<{ yaw: number; dragging: boolean; lastX: number }>({
    yaw: -0.18,
    dragging: false,
    lastX: 0,
  });

  const mapDef = MAPS_DATA[hud.mapId] || MAPS_DATA.ascent;

  const filteredAgents = useMemo(() => {
    return AGENT_IDS.map((id) => AGENTS[id]).filter(
      (ag) => roleFilter === 'ALL' || ag.role === roleFilter
    );
  }, [roleFilter]);

  const totalPages = Math.max(1, Math.ceil(filteredAgents.length / PAGE_SIZE));
  const currentPage = Math.min(page, totalPages);
  const pagedAgents = useMemo(() => {
    const start = (currentPage - 1) * PAGE_SIZE;
    return filteredAgents.slice(start, start + PAGE_SIZE);
  }, [filteredAgents, currentPage]);

  const myTeam = hud.playerTeam;
  const teammates = hud.scoreboard.filter((s) => s.team === myTeam);
  const takenByTeammates = new Map<AgentId, { name: string; locked: boolean; isBot: boolean }>();
  teammates.forEach((t) => {
    if (!t.isPlayer) {
      takenByTeammates.set(t.agentId, {
        name: t.name,
        locked: Boolean(t.agentLocked),
        isBot: Boolean(t.isBot),
      });
    }
  });

  const activeAgent = AGENTS[previewAgentId] || AGENTS[hud.playerAgent] || AGENTS.jett;
  const isTakenByLockedTeammate = takenByTeammates.has(previewAgentId);

  // Arrange 5 horizontal player slots in authentic VALORANT bottom-bar order (Player 2 / Self in center-left slot)
  const fiveSlots = useMemo(() => {
    const me = teammates.find((t) => t.isPlayer) || teammates[0];
    const others = teammates.filter((t) => t !== me);
    const ordered = [
      others[2] || null, // Slot 1: プレイヤー 4
      others[0] || null, // Slot 2: プレイヤー 1
      me || null,        // Slot 3: 自分 (プレイヤー 2)
      others[1] || null, // Slot 4: プレイヤー 3
      others[3] || null, // Slot 5: プレイヤー 5
    ];
    const fallbackLabels = ['プレイヤー 4', 'プレイヤー 1', '自分 (プレイヤー 2)', 'プレイヤー 3', 'プレイヤー 5'];
    return ordered.map((member, idx) => ({
      member,
      displayLabel: member?.isPlayer
        ? `自分 (${member.name || 'プレイヤー 2'})`
        : member?.name || fallbackLabels[idx],
      isSelf: Boolean(member?.isPlayer || idx === 2),
    }));
  }, [teammates]);

  const cycleRoleFilter = () => {
    const curIdx = ROLE_FILTERS.indexOf(roleFilter);
    const nextRole = ROLE_FILTERS[(curIdx + 1) % ROLE_FILTERS.length];
    setRoleFilter(nextRole);
    setPage(1);
  };

  // Keyboard shortcuts for L2/R2 page switch & X role filter (no accidental Space lock-in)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = document.activeElement?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;
      if (e.code === 'KeyQ' || e.code === 'ArrowLeft') {
        setPage((p) => (p > 1 ? p - 1 : totalPages));
      } else if (e.code === 'KeyE' || e.code === 'ArrowRight') {
        setPage((p) => (p < totalPages ? p + 1 : 1));
      } else if (e.code === 'KeyX') {
        cycleRoleFilter();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [totalPages, roleFilter]);

  const scopeIdRef = useRef<string>(`agent-select-${++agentSelectScopeCounter}`);
  const isSoftwareGlRef = useRef<boolean>(false);

  // Mount transparent 3D Agent Stage renderer over the VALORANT tarmac & sky backdrop
  useEffect(() => {
    const container = stageMountRef.current;
    if (!container) return;

    const scopeId = scopeIdRef.current;
    const width = Math.max(container.clientWidth, 640);
    const height = Math.max(container.clientHeight, 480);

    const scene = new THREE.Scene();
    // Camera framed so the tarmac horizon aligns at ~58% height and the 3D agent stands center-right on the tarmac
    const camera = new THREE.PerspectiveCamera(34, width / height, 0.1, 60);
    camera.position.set(0, 1.24, 3.55);
    camera.lookAt(-0.18, 0.96, 0);

    let renderer: THREE.WebGLRenderer;
    let isSoftwareGl = false;
    try {
      const created = createSafeWebGLRenderer({
        antialias: true,
        alpha: true,
        powerPreference: 'high-performance',
      });
      renderer = created.renderer;
      isSoftwareGl = created.isSoftwareGl;
      isSoftwareGlRef.current = isSoftwareGl;
    } catch {
      return;
    }

    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(width, height);
    renderer.setClearColor(0x000000, 0);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 0.92;

    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    let studioEnv: StudioEnvironmentHandle = createStudioEnvironment(renderer, 0.04);
    scene.environment = studioEnv.envMap;
    scene.environmentIntensity = 0.45;

    const hemiLight = new THREE.HemisphereLight(0xeef6ff, 0x2c3645, 0.56);
    scene.add(hemiLight);

    const sunLight = new THREE.DirectionalLight(0xfff9ee, 1.25);
    sunLight.position.set(2.8, 4.8, 3.8);
    scene.add(sunLight);

    const fillLight = new THREE.DirectionalLight(0xdbeafe, 0.36);
    fillLight.position.set(-2.6, 1.8, 2.4);
    scene.add(fillLight);

    const rimLight = new THREE.DirectionalLight(0x93c5fd, 0.65);
    rimLight.position.set(-3.2, 2.8, -2.5);
    scene.add(rimLight);

    // Subtle ground contact shadow disc on the tarmac under the agent's boots
    const shadowGeo = new THREE.CircleGeometry(0.58, 32);
    shadowGeo.rotateX(-Math.PI / 2);
    const shadowMat = new THREE.MeshBasicMaterial({
      color: 0x090d14,
      transparent: true,
      opacity: 0.44,
    });
    const contactShadow = new THREE.Mesh(shadowGeo, shadowMat);
    contactShadow.position.set(0.12, 0.002, 0);
    scene.add(contactShadow);

    const agentStageGroup = new THREE.Group();
    agentStageGroup.position.set(0.12, 0, 0);
    scene.add(agentStageGroup);
    stageAgentGroupRef.current = agentStageGroup;

    let rafId = 0;
    let lastMs = 0;
    let contextLost = false;
    let disposed = false;
    const interval = isSoftwareGl ? 33 : 16;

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
      if (nowMs - lastMs < interval) return;
      const dt = lastMs > 0 ? Math.min((nowMs - lastMs) / 1000, 0.1) : 0.016;
      lastMs = nowMs;

      if (stageAgentGroupRef.current) {
        stageAgentGroupRef.current.rotation.y = dragYawRef.current.yaw;
      }
      const bundle = activeAgentBundleRef.current;
      if (bundle) {
        const flourishRemain = Math.max(0, (bundle.root.userData.selectFlourishRemain ?? 0) - dt);
        bundle.root.userData.selectFlourishRemain = flourishRemain;
        const flourishPulse =
          flourishRemain > 0 ? Math.sin(THREE.MathUtils.clamp(flourishRemain / 0.75, 0, 1) * Math.PI) : 0;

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
      studioEnv.dispose();
      studioEnv = createStudioEnvironment(renderer, 0.04);
      scene.environment = studioEnv.envMap;
      markScopedTextureCacheNeedsUpdate(scopeId);
      markSceneResourcesNeedsUpdate(scene);
      startLoop();
    };

    const onVisibilityChange = () => {
      if (document.hidden) {
        stopLoop();
      } else {
        startLoop();
      }
    };

    const onPointerDown = (e: PointerEvent) => {
      dragYawRef.current.dragging = true;
      dragYawRef.current.lastX = e.clientX;
    };
    const onPointerMove = (e: PointerEvent) => {
      if (!dragYawRef.current.dragging) return;
      const dx = e.clientX - dragYawRef.current.lastX;
      dragYawRef.current.lastX = e.clientX;
      dragYawRef.current.yaw += dx * 0.01;
    };
    const onPointerUp = () => {
      dragYawRef.current.dragging = false;
    };

    const domEl = renderer.domElement;
    domEl.addEventListener('webglcontextlost', onContextLost, false);
    domEl.addEventListener('webglcontextrestored', onContextRestored, false);
    document.addEventListener('visibilitychange', onVisibilityChange);
    domEl.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);

    const onResize = () => {
      if (!container || disposed || contextLost) return;
      const w = Math.max(container.clientWidth, 320);
      const h = Math.max(container.clientHeight, 240);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    window.addEventListener('resize', onResize);

    startLoop();

    return () => {
      disposed = true;
      stopLoop();
      window.removeEventListener('resize', onResize);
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
      studioEnv.dispose();
      clearScopedTextureCache(scopeId);
      releaseWebGLRenderer(renderer);
    };
  }, []);

  // Gently pre-warm visible page agents 1-at-a-time at LOW priority (never clogging connections with 15MB oishi.glb)
  useEffect(() => {
    assetManager.resetPrefetchPause();
    const controller = new AbortController();
    let cancelled = false;

    const runWarmup = async () => {
      // Wait briefly so the initial selected agent finishes first at CRITICAL priority
      await new Promise((r) => window.setTimeout(r, 220));
      for (const ag of pagedAgents) {
        if (cancelled || controller.signal.aborted) break;
        if (ag.id === previewAgentId) continue;
        // Yield while the user is actively loading a newly clicked or hovered agent
        while (!cancelled && !controller.signal.aborted && assetManager.hasForegroundTraffic()) {
          await new Promise((r) => window.setTimeout(r, 120));
        }
        if (cancelled || controller.signal.aborted) break;
        await prewarmAgentAssets(ag.id, AssetPriority.LOW, controller.signal);
        await new Promise((r) => window.setTimeout(r, 45));
      }
    };

    void runWarmup();
    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [pagedAgents, previewAgentId]);

  // Swap the 3D Agent standing on the tarmac immediately whenever previewAgentId changes (aborting stale downloads immediately)
  useEffect(() => {
    const group = stageAgentGroupRef.current;
    if (!group) return;

    const controller = new AbortController();

    for (const child of [...group.children]) {
      group.remove(child);
      disposeObject3D(child);
    }
    activeAgentBundleRef.current = null;

    if (!hasInteractedWithAgent) {
      setStageModelLoading(false);
      setStageModelError(false);
      return;
    }

    const needsModelStream = isCustomGlbAgent(previewAgentId)
      ? !getCachedCustomGlbAgentSync(previewAgentId)
      : !getCachedAgentVmeshSync(previewAgentId);
    setStageModelLoading(needsModelStream);
    setStageModelError(false);

    const bundle = buildAgentModel('attackers', previewAgentId, undefined, {
      hideWeapon: true,
      hideBadge: true,
      isShowcase: true,
      textureScope: scopeIdRef.current,
      anisotropy: isSoftwareGlRef.current ? 2 : 8,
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
    // Face the camera (+Z) cleanly on the VALORANT tarmac stage & trigger smooth ready-pose flourish
    bundle.root.rotation.y = Math.PI;
    bundle.root.scale.setScalar(1.08);
    bundle.root.userData.selectFlourishRemain = 0.75;
    group.add(bundle.root);
    activeAgentBundleRef.current = bundle;

    return () => {
      controller.abort();
    };
  }, [previewAgentId, hasInteractedWithAgent, stageRetryNonce]);

  const handleChatSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!chatText.trim()) return;
    onSendChat(chatText, channel);
    setChatText('');
  };

  return (
    <div className="fixed inset-0 z-40 overflow-hidden select-none text-[#ece8e1]">
      {/* =====================================================================
          1. AUTHENTIC VALORANT OUTDOOR SKY + MOUNTAIN + TARMAC STAGE BACKDROP
         ===================================================================== */}
      <div className="pointer-events-none absolute inset-0">
        <svg
          viewBox="0 0 1920 1080"
          preserveAspectRatio="none"
          className="h-full w-full"
          aria-hidden="true"
        >
          <defs>
            <linearGradient id="valSkyGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#1b80d4" />
              <stop offset="36%" stopColor="#49a3e6" />
              <stop offset="58%" stopColor="#94cef2" />
              <stop offset="62%" stopColor="#b8ddf4" />
            </linearGradient>
            <linearGradient id="valCloudGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#e5f4fd" stopOpacity="0.72" />
              <stop offset="100%" stopColor="#9ecdf0" stopOpacity="0.18" />
            </linearGradient>
            <linearGradient id="valFarMountain" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#6a859c" />
              <stop offset="100%" stopColor="#58748a" />
            </linearGradient>
            <linearGradient id="valMidMountain" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#5c7868" />
              <stop offset="100%" stopColor="#465e54" />
            </linearGradient>
            <linearGradient id="valNearHill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#687f5a" />
              <stop offset="100%" stopColor="#4b5f46" />
            </linearGradient>
            <linearGradient id="valTarmacGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#565960" />
              <stop offset="35%" stopColor="#484a50" />
              <stop offset="100%" stopColor="#35373c" />
            </linearGradient>
          </defs>

          {/* Sky Dome */}
          <rect x="0" y="0" width="1920" height="655" fill="url(#valSkyGrad)" />

          {/* Billowing Cumulus Cloud Bank on Left/Center Horizon */}
          <path
            d="M 180 580 Q 220 430 330 430 Q 380 310 520 330 Q 640 245 770 335 Q 890 365 935 485 Q 1020 490 1070 580 Z"
            fill="url(#valCloudGrad)"
          />
          <path
            d="M 0 600 Q 95 450 230 470 Q 340 390 460 465 Q 590 450 670 600 Z"
            fill="url(#valCloudGrad)"
          />

          {/* Distant Bird Flock on Right Sky */}
          <g stroke="#e0f2fe" strokeWidth="2.2" fill="none" opacity="0.85">
            <path d="M 1495 366 Q 1500 361 1504 366 Q 1508 361 1513 366" />
            <path d="M 1528 380 Q 1532 376 1536 380 Q 1540 376 1544 380" />
            <path d="M 1605 338 Q 1610 333 1614 338 Q 1618 333 1623 338" />
            <path d="M 1648 398 Q 1652 394 1656 398 Q 1660 394 1664 398" />
            <path d="M 1712 422 Q 1716 418 1720 422 Q 1724 418 1728 422" />
          </g>

          {/* Far Mountain Range */}
          <polygon
            points="0,630 140,515 290,545 470,485 680,555 830,490 980,555 1190,545 1380,450 1510,515 1740,375 1920,315 1920,645 0,645"
            fill="url(#valFarMountain)"
          />

          {/* Mid-Distance Rocky & Forested Mountains */}
          <polygon
            points="0,640 85,555 240,575 455,508 615,545 795,535 965,575 1060,520 1125,522 1155,570 1345,560 1525,495 1690,415 1840,340 1920,335 1920,648 0,648"
            fill="url(#valMidMountain)"
          />

          {/* Near Lush Ridge Cliffs */}
          <polygon
            points="430,645 530,575 680,570 810,585 950,610 1055,538 1130,540 1175,610 1390,595 1560,510 1755,410 1920,350 1920,650 430,650"
            fill="url(#valNearHill)"
          />

          {/* Metallic Tarmac Perimeter Guardrail Barrier (Y = 602..652) */}
          <rect x="0" y="602" width="1920" height="50" fill="#7c8798" />
          <rect x="0" y="602" width="1920" height="10" fill="#9aa7ba" />
          <rect x="0" y="642" width="1920" height="12" fill="#525a66" />
          {/* Guardrail Horizontal Recessed Channels */}
          <rect x="0" y="616" width="1920" height="8" fill="#5a6473" />
          <rect x="0" y="629" width="1920" height="8" fill="#5a6473" />
          {/* Angled Guardrail Stanchion Struts */}
          {[90, 415, 775, 1145, 1525, 1890].map((sx) => (
            <g key={sx}>
              <polygon
                points={`${sx},602 ${sx + 28},602 ${sx + 44},652 ${sx + 14},652`}
                fill="#b8c3d4"
                stroke="#4b5360"
                strokeWidth="2"
              />
            </g>
          ))}

          {/* Asphalt / Tarmac Landing Pad Floor (Y = 652..1080) */}
          <rect x="0" y="652" width="1920" height="428" fill="url(#valTarmacGrad)" />

          {/* Perspective Yellow Airfield Markings & White Tarmac Chevron */}
          <ellipse
            cx="960"
            cy="835"
            rx="890"
            ry="132"
            fill="none"
            stroke="#c59b46"
            strokeWidth="7"
            strokeOpacity="0.68"
          />
          <line
            x1="1455"
            y1="660"
            x2="1920"
            y2="785"
            stroke="#c59b46"
            strokeWidth="8"
            strokeOpacity="0.65"
          />
          <line
            x1="1475"
            y1="660"
            x2="1920"
            y2="776"
            stroke="#c59b46"
            strokeWidth="4"
            strokeOpacity="0.45"
          />
          {/* Subtle White Tarmac Monument Chevron Decal in Lower Foreground */}
          <polygon
            points="915,1080 1245,860 1530,860 1650,1080 1445,1080 1355,935 1135,1080"
            fill="#ffffff"
            fillOpacity="0.11"
          />
        </svg>
      </div>

      {/* =====================================================================
          2. INTERACTIVE 3D AGENT STAGE VIEWPORT (CENTER OF TARMAC)
         ===================================================================== */}
      <div
        ref={stageMountRef}
        title="ドラッグで3Dエージェントを回転"
        className="  absolute inset-0 z-10 cursor-grab active:cursor-grabbing"
      />

      {/* Minimal non-image 3D loading indicator (never flashes 2D selection image over the 3D stage) */}
      {stageModelLoading && (
        <div className="pointer-events-none absolute inset-x-0 bottom-44 z-15 flex items-center justify-center">
          <div className="flex items-center gap-2.5 border border-white/25 bg-[#0b131c]/75 px-3.5 py-1.5 backdrop-blur-sm">
            <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-[#65e8cb]/30 border-t-[#65e8cb]" />
            <span className="text-xs font-bold tracking-wider text-[#ece8e1]">
              {activeAgent.nameJa} 3Dモデル読込中...
            </span>
          </div>
        </div>
      )}

      {stageModelError && !stageModelLoading && (
        <div className="pointer-events-auto absolute inset-x-0 bottom-44 z-20 flex items-center justify-center">
          <div className="flex items-center gap-3 border border-[#ff4655]/60 bg-[#0b131c]/90 px-4 py-2 backdrop-blur-sm">
            <span className="text-xs font-bold text-[#ff8b94]">
              {activeAgent.nameJa} の3Dモデル読込に失敗しました
            </span>
            <button
              type="button"
              onClick={() => setStageRetryNonce((n) => n + 1)}
              className="cursor-pointer bg-[#ff4655] px-2.5 py-1 text-[11px] font-bold text-white hover:bg-[#ff5c6a]"
            >
              再読込
            </button>
          </div>
        </div>
      )}

      {/* =====================================================================
          3. TOP-LEFT MAP BANNER (MATCHING SCREENSHOT: MAP ICON + NAME + MODE)
         ===================================================================== */}
      <div className="pointer-events-auto absolute left-7 top-7 z-20 flex h-[64px] w-[262px] items-center overflow-hidden border border-white/25 bg-[#122636] shadow-xl">
        <img
          src={mapDef.splashUrl}
          alt={mapDef.nameJa}
          referrerPolicy="no-referrer"
          className="absolute inset-0 h-full w-full object-cover object-right opacity-75"
        />
        <div
          className="absolute inset-0"
          style={{
            background:
              'linear-gradient(90deg, rgba(13,31,45,0.96) 0%, rgba(15,38,54,0.82) 52%, rgba(15,38,54,0.15) 100%)',
          }}
        />
        <div className="relative z-10 flex items-center gap-3 px-3.5">
          {/* VALORANT 3-Node Map Emblem Icon */}
          <svg viewBox="0 0 36 36" fill="none" className="h-9 w-9 shrink-0 text-white" aria-hidden="true">
            <circle cx="11" cy="11" r="3.2" stroke="currentColor" strokeWidth="2.2" />
            <circle cx="25" cy="11" r="3.2" stroke="currentColor" strokeWidth="2.2" />
            <circle cx="18" cy="25" r="3.2" stroke="currentColor" strokeWidth="2.2" />
            <path d="M14 11H22M12.5 14L16 22M23.5 14L20 22" stroke="currentColor" strokeWidth="2" />
            <circle cx="18" cy="16" r="2.2" fill="currentColor" />
          </svg>
          <div>
            <div className="text-xl font-black leading-tight tracking-wide text-white drop-shadow">
              {mapDef.nameJa}
            </div>
            <div className="text-[11px] font-bold tracking-wider text-[#d1e4f3]">
              {hud.mode === 'tactical' ? 'スイフトプレイ' : 'デスマッチ'}
            </div>
          </div>
        </div>
      </div>

      {/* =====================================================================
          4. TOP-RIGHT COMPACT UTILITY BAR (SELECTED AGENT INFO / SKILL / CHAT / MENU)
         ===================================================================== */}
      <div className="pointer-events-auto absolute right-7 top-7 z-20 flex items-center gap-2">
        <div className="hidden items-center gap-2.5 border border-white/20 bg-[#0d1824]/88 px-3.5 py-1.5 sm:flex">
          <RoleEmblemSvg role={activeAgent.role as RoleFilterType} className="h-4 w-4 text-[#7dd3fc]" />
          <span className="font-valorant text-lg font-bold tracking-wider text-white">
            {activeAgent.nameJa}
          </span>
          <span className="text-[11px] font-semibold text-[#9fb2c5]">({activeAgent.roleJa})</span>
        </div>

        <button
          type="button"
          onClick={() => setShowAbilitiesPanel((v) => !v)}
          className={`cursor-pointer border px-3 py-1.5 text-xs font-bold tracking-wider transition-colors ${
            showAbilitiesPanel
              ? 'border-[#7dd3fc] bg-[#1b3548] text-white'
              : 'border-white/25 bg-[#0d1824]/88 text-[#ece8e1] hover:border-white/60'
          }`}
        >
          スキル詳細
        </button>

        <button
          type="button"
          onClick={() => setShowChatPanel((v) => !v)}
          className={`cursor-pointer border px-3 py-1.5 text-xs font-bold tracking-wider transition-colors ${
            showChatPanel
              ? 'border-[#7dd3fc] bg-[#1b3548] text-white'
              : 'border-white/25 bg-[#0d1824]/88 text-[#ece8e1] hover:border-white/60'
          }`}
        >
          チャット ({chatMessages.length})
        </button>

        <button
          type="button"
          onClick={onOpenMenu}
          className="cursor-pointer border border-white/25 bg-[#0d1824]/88 px-3.5 py-1.5 text-xs font-bold tracking-wider text-[#ece8e1] hover:border-white/60"
        >
          メニュー
        </button>
      </div>

      {/* =====================================================================
          5. LEFT VERTICAL PANEL: 5 ROLE FILTER TABS + 4x6 AGENT PORTRAIT GRID + L2/R2 PAGINATION
         ===================================================================== */}
      <div className="pointer-events-auto absolute left-7 top-[112px] z-20 flex w-[262px] flex-col">
        {/* 5 Square Role Filter Icon Buttons */}
        <div className="mb-3 grid grid-cols-5 gap-2">
          {ROLE_FILTERS.map((role) => {
            const active = roleFilter === role;
            return (
              <button
                key={role}
                type="button"
                title={ROLE_LABELS_JA[role]}
                onClick={() => {
                  setRoleFilter(role);
                  setPage(1);
                }}
                className={`flex aspect-square cursor-pointer items-center justify-center border transition-all ${
                  active
                    ? 'border-white bg-[#538cc6]/65 text-white shadow-[0_0_10px_rgba(255,255,255,0.35)]'
                    : 'border-white/30 bg-[#2b4c6f]/45 text-white/80 hover:border-white/70 hover:text-white'
                }`}
              >
                <RoleEmblemSvg role={role} className="h-5 w-5" />
              </button>
            );
          })}
        </div>

        {/* 4-Column x 6-Row Agent Portrait Grid */}
        <div className="grid grid-cols-4 gap-1.5">
          {pagedAgents.map((ag) => {
            const isSelected = previewAgentId === ag.id;
            const takenInfo = takenByTeammates.get(ag.id);
            const taken = Boolean(takenInfo);
            const disabled = hud.myRole !== 'player' || hud.playerAgentLocked || taken;

            return (
              <button
                key={ag.id}
                type="button"
                disabled={disabled}
                title={
                  takenInfo
                    ? `${ag.nameJa} (${takenInfo.name} が${takenInfo.locked ? 'ロック済' : '選択中'})`
                    : `${ag.nameJa} (${ag.roleJa})`
                }
                onMouseEnter={() => {
                  if (!disabled) {
                    scheduleHoverWarmup(ag.id);
                  }
                }}
                onFocus={() => {
                  if (!disabled) {
                    scheduleHoverWarmup(ag.id);
                  }
                }}
                onClick={() => {
                  if (taken) return;
                  setHasInteractedWithAgent(true);
                  setPreviewAgentId(ag.id);
                  onSelectAgent(ag.id, false);
                }}
                className={`group relative aspect-square overflow-hidden border transition-all ${
                  taken
                    ? 'cursor-not-allowed border-white/15 bg-[#090d14]/65 opacity-35 grayscale'
                    : isSelected
                    ? 'cursor-pointer border-[#a5f3fc] bg-[#2c5270]/35 ring-2 ring-[#a5f3fc]/80 backdrop-blur-[2px]'
                    : hud.playerAgentLocked || hud.myRole !== 'player'
                    ? 'cursor-not-allowed border-white/25 bg-transparent opacity-80'
                    : 'cursor-pointer border-white/35 bg-white/[0.06] backdrop-blur-[2px] hover:border-white hover:bg-white/[0.16]'
                }`}
              >
                <img
                  src={ag.iconUrl}
                  alt={ag.nameJa}
                  referrerPolicy="no-referrer"
                  className="h-full w-full object-contain object-bottom drop-shadow-[0_2px_6px_rgba(0,0,0,0.55)] transition-transform duration-150 group-hover:scale-105"
                />
                {taken && (
                  <span className="absolute inset-x-0 bottom-0 bg-[#090d14]/90 py-0.5 text-center text-[9px] font-bold text-[#ff4655]">
                    {takenInfo?.locked ? '味方ロック済' : '味方選択中'}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {/* Pagination Footer: [L2]  ページ 1 / 2  [R2] */}
        <div className="mt-2.5 flex items-center justify-between px-0.5">
          <button
            type="button"
            onClick={() => setPage((p) => (p > 1 ? p - 1 : totalPages))}
            className="cursor-pointer rounded-sm bg-[#0b0f14] px-2 py-0.5 font-mono text-[11px] font-extrabold tracking-tight text-white shadow hover:bg-[#1e293b]"
          >
            L2
          </button>
          <span className="text-xs font-bold tracking-wider text-white drop-shadow">
            ページ {currentPage} / {totalPages}
          </span>
          <button
            type="button"
            onClick={() => setPage((p) => (p < totalPages ? p + 1 : 1))}
            className="cursor-pointer rounded-sm bg-[#0b0f14] px-2 py-0.5 font-mono text-[11px] font-extrabold tracking-tight text-white shadow hover:bg-[#1e293b]"
          >
            R2
          </button>
        </div>
      </div>

      {/* =====================================================================
          6. LOWER-CENTER TRANSLUCENT COUNTDOWN TRIANGLE & LOCK-IN PROMPT
         ===================================================================== */}
      <div className="pointer-events-auto absolute bottom-[198px] left-1/2 z-20 flex -translate-x-1/2 flex-col items-center">
        {/* Translucent Triangle with Countdown Number */}
        <div className="relative flex h-[92px] w-[148px] items-center justify-center">
          <svg viewBox="0 0 160 100" className="absolute inset-0 h-full w-full" aria-hidden="true">
            <polygon
              points="80,6 152,92 8,92"
              fill="rgba(225, 232, 240, 0.14)"
              stroke="rgba(255, 255, 255, 0.35)"
              strokeWidth="1.5"
            />
            <polygon
              points="80,15 140,86 20,86"
              fill="rgba(15, 23, 34, 0.18)"
              stroke="rgba(255, 255, 255, 0.22)"
              strokeWidth="1"
            />
          </svg>
          <span
            className={`relative z-10 mt-5 font-valorant text-4xl font-bold tracking-wider drop-shadow ${
              hud.phaseTimer <= 10 ? 'text-[#ff4655]' : 'text-white'
            }`}
          >
            {Math.ceil(hud.phaseTimer)}
          </span>
        </div>

        {/* Explicit Lock-In Button directly under countdown triangle */}
        {hud.myRole === 'player' ? (
          <button
            type="button"
            disabled={hud.playerAgentLocked || isTakenByLockedTeammate}
            onClick={() => onSelectAgent(previewAgentId, true)}
            className={`group mt-1.5 flex flex-col items-center transition-transform active:scale-95 ${
              hud.playerAgentLocked || isTakenByLockedTeammate
                ? 'cursor-default'
                : 'cursor-pointer'
            }`}
          >
            <div
              className={`flex items-center gap-2 border px-7 py-2 shadow-xl transition-colors ${
                hud.playerAgentLocked
                  ? 'border-[#65e8cb] bg-[#0f262e]/95 text-[#65e8cb]'
                  : isTakenByLockedTeammate
                  ? 'border-[#ff4655] bg-[#2a1218]/95 text-[#ff4655]'
                  : 'border-[#65e8cb] bg-[#65e8cb] text-[#0c1622] hover:bg-[#8bf3dc]'
              }`}
            >
              <span className="font-valorant text-xl font-bold tracking-[0.12em]">
                {hud.playerAgentLocked
                  ? (() => {
                      const humanPlayers = hud.scoreboard.filter((s) => !s.isBot);
                      const allHumansLocked =
                        humanPlayers.length > 0 && humanPlayers.every((s) => s.agentLocked);
                      if (!hud.isMultiplayer) {
                        return `${activeAgent.nameJa} 確定済 — ${Math.max(1, Math.ceil(hud.phaseTimer))}秒後に開始`;
                      }
                      if (allHumansLocked) {
                        return `全員確定 — ${Math.max(1, Math.ceil(hud.phaseTimer))}秒後に試合開始`;
                      }
                      const lockedCount = humanPlayers.filter((s) => s.agentLocked).length;
                      return `${activeAgent.nameJa} 確定済 — 他プレイヤー待機中 (${lockedCount}/${humanPlayers.length})`;
                    })()
                  : isTakenByLockedTeammate
                  ? '味方がすでに選択中'
                  : `${activeAgent.nameJa} をロックイン（確定）`}
              </span>
            </div>
            {!hud.playerAgentLocked && !isTakenByLockedTeammate && (
              <span className="mt-1 bg-[#0b131c]/80 px-2.5 py-0.5 text-[11px] font-semibold text-white/85">
                確定するまで、または残り時間 0 秒まで画面は閉じません
              </span>
            )}
          </button>
        ) : (
          <div className="mt-1 text-xs font-bold text-amber-300">観戦モード待機中...</div>
        )}
      </div>

      {/* =====================================================================
          7. BOTTOM-CENTER 5-PLAYER HORIZONTAL TEAM ROSTER CARDS
         ===================================================================== */}
      <div className="pointer-events-auto absolute bottom-5 left-1/2 z-20 flex -translate-x-1/2 items-end gap-2.5">
        {fiveSlots.map((slot, idx) => {
          const member = slot.member;
          const ag = member ? AGENTS[member.agentId] || AGENTS.jett : null;
          const showPortrait = Boolean(ag && member);

          return (
            <div key={member?.id || `slot-${idx}`} className="flex w-[112px] flex-col items-center">
              {/* Main Vertical Card */}
              <div
                className={`relative flex w-full flex-col overflow-hidden border ${
                  slot.isSelf && hud.playerAgentLocked
                    ? 'border-[#65e8cb]/80'
                    : showPortrait
                    ? 'border-[#7dd3fc]/55'
                    : 'border-white/10'
                } bg-[#18202a]/88 shadow-lg`}
              >
                {/* Upper Square Portrait or 3-Diamond Waiting Area */}
                <div className="relative flex h-[96px] w-full items-center justify-center overflow-hidden bg-transparent">
                  {showPortrait && ag ? (
                    <>
                      <img
                        src={ag.iconUrl}
                        alt={ag.nameJa}
                        referrerPolicy="no-referrer"
                        className="h-full w-full object-contain object-bottom drop-shadow-[0_3px_8px_rgba(0,0,0,0.65)]"
                      />
                      {/* Subtle cyan vignette on top/sides like Player 1 card in screenshot */}
                      <div
                        className="pointer-events-none absolute inset-0"
                        style={{
                          boxShadow: 'inset 0 0 16px rgba(101, 232, 203, 0.35)',
                        }}
                      />
                    </>
                  ) : (
                    /* Three small white diamonds (◆ ◆ ◆) for unpicked teammates */
                    <div className="flex items-center gap-2.5 text-white/90">
                      <span className="h-2 w-2 rotate-45 bg-white" />
                      <span className="h-2 w-2 rotate-45 bg-white" />
                      <span className="h-2 w-2 rotate-45 bg-white" />
                    </div>
                  )}
                </div>

                {/* Role Icon Cutout Badge sitting on the divider line when portrait is visible */}
                {showPortrait && ag && (
                  <div className="relative z-10 -mt-3.5 mb-[-10px] flex justify-center">
                    <div className="flex h-7 w-11 items-center justify-center rounded-t-full border-t border-white/40 bg-[#121820] text-white">
                      <RoleEmblemSvg role={ag.role as RoleFilterType} className="h-4 w-4" />
                    </div>
                  </div>
                )}

                {/* Lower Player Name & Status Area */}
                <div className="flex h-[48px] w-full flex-col items-center justify-center border-t border-white/10 bg-[#131922]/95 px-1.5 pt-1 text-center">
                  <div
                    className={`w-full truncate text-[11px] font-bold leading-tight ${
                      slot.isSelf ? 'text-[#e7c460]' : 'text-white'
                    }`}
                  >
                    {slot.displayLabel}
                  </div>
                  <div className="mt-0.5 text-[10px] font-semibold text-white/45">
                    {member?.agentLocked ? 'ロックイン' : '選択中...'}
                  </div>
                </div>
              </div>

              {/* Bottom Speaker Icon Bar beneath each card */}
              <div className="mt-1.5 flex h-[22px] w-full items-center justify-center bg-[#131922]/88 text-white/90">
                <svg viewBox="0 0 20 20" fill="currentColor" className="h-3.5 w-3.5" aria-hidden="true">
                  <path d="M9.5 4.5L5.5 7.5H2.5V12.5H5.5L9.5 15.5V4.5Z" />
                  <path
                    d="M12.5 7.2C13.4 8 13.4 12 12.5 12.8M14.8 5.2C16.5 7 16.5 13 14.8 14.8"
                    stroke="currentColor"
                    strokeWidth="1.5"
                    fill="none"
                  />
                </svg>
              </div>
            </div>
          );
        })}
      </div>

      {/* =====================================================================
          8. BOTTOM-RIGHT ENEMY TEAM STATUS (敵チーム選択完了 + 5 DIAMONDS) & FILTER HINT
         ===================================================================== */}
      <div className="pointer-events-none absolute bottom-16 right-12 z-20 flex flex-col items-center">
        <div className="mb-2 text-xs font-bold tracking-widest text-white/60">
          敵チーム選択完了
        </div>
        <div className="flex items-center gap-3.5">
          {[0, 1, 2, 3, 4].map((i) => (
            <span
              key={i}
              className="h-2.5 w-2.5 rotate-45 bg-white shadow-[0_0_6px_rgba(255,255,255,0.8)]"
            />
          ))}
        </div>
      </div>

      {/* Bottom-most right filter switch button: (X) フィルター切替 */}
      <button
        type="button"
        onClick={cycleRoleFilter}
        className="pointer-events-auto absolute bottom-5 right-7 z-20 flex cursor-pointer items-center gap-1.5 px-2.5 py-1 text-xs font-bold text-white/90 hover:text-white"
      >
        <span className="flex h-5 w-5 items-center justify-center rounded-full bg-[#0b0f14] font-mono text-[10px] font-extrabold text-white">
          ✕
        </span>
        <span className="tracking-wider drop-shadow">フィルター切替</span>
      </button>

      {/* =====================================================================
          9. OPTIONAL TOGGLEABLE ABILITIES DRAWER (RIGHT SIDE)
         ===================================================================== */}
      {showAbilitiesPanel && (
        <div className="pointer-events-auto absolute right-7 top-20 z-30 w-[340px] border border-white/25 bg-[#0c1520]/95 p-4 shadow-2xl">
          <div className="mb-3 flex items-center justify-between border-b border-white/15 pb-2">
            <div>
              <div className="text-[10px] font-bold uppercase tracking-widest text-[#7dd3fc]">
                {activeAgent.role} · {activeAgent.roleJa}
              </div>
              <div className="font-valorant text-2xl font-bold text-white">
                {activeAgent.nameJa} ({activeAgent.codename})
              </div>
            </div>
            <button
              type="button"
              onClick={() => setShowAbilitiesPanel(false)}
              className="cursor-pointer px-2 py-0.5 text-xs font-bold text-[#9fb2c5] hover:text-white"
            >
              ✕
            </button>
          </div>
          <div className="space-y-2">
            {activeAgent.passive && (
              <div className="border border-[#00F5D4]/35 bg-[#0e202c] p-2.5">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-xs text-[#00F5D4]">
                    {activeAgent.passive.nameJa}
                  </span>
                  <span className="border border-[#00F5D4]/40 bg-[#00F5D4]/15 px-1.5 py-0.5 font-mono text-[10px] font-bold text-[#00F5D4]">
                    PASSIVE
                  </span>
                </div>
                <p className="mt-1 text-[11px] leading-snug text-[#b4c4d4]">
                  {activeAgent.passive.description}
                </p>
              </div>
            )}
            {activeAgent.abilities.map((ab) => (
              <div key={ab.id} className="border border-white/15 bg-[#111e2d] p-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <img
                      src={ab.iconUrl}
                      alt={ab.nameJa}
                      referrerPolicy="no-referrer"
                      className="h-6 w-6 object-contain"
                    />
                    <span className="font-bold text-xs text-white">{ab.nameJa}</span>
                  </div>
                  <span
                    className={`border px-1.5 py-0.5 font-mono text-[10px] font-bold ${
                      ab.key === 'X'
                        ? 'border-[#ff4655]/50 bg-[#ff4655]/20 text-[#ff4655]'
                        : 'border-white/20 bg-white/10 text-[#65e8cb]'
                    }`}
                  >
                    {ab.key === 'X'
                      ? `ULT ${activeAgent.ultPoints ?? ab.ultCost ?? 7}pt`
                      : `[${ab.key}]`}
                  </span>
                </div>
                <p className="mt-1 text-[11px] leading-snug text-[#9fb2c5]">{ab.description}</p>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* =====================================================================
          10. OPTIONAL TOGGLEABLE TEAM CHAT DRAWER (RIGHT SIDE)
         ===================================================================== */}
      {showChatPanel && (
        <div className="pointer-events-auto absolute bottom-28 right-7 z-30 flex w-[320px] flex-col border border-white/25 bg-[#0c1520]/95 shadow-2xl">
          <div className="flex items-center justify-between border-b border-white/15 px-3 py-2 text-xs font-bold text-white">
            <span>チームチャット</span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setChannel((c) => (c === 'team' ? 'all' : 'team'))}
                className="cursor-pointer border border-white/20 bg-[#132232] px-2 py-0.5 text-[10px] font-bold text-[#65e8cb]"
              >
                {channel === 'team' ? 'TEAM' : 'ALL'}
              </button>
              <button
                type="button"
                onClick={() => setShowChatPanel(false)}
                className="cursor-pointer text-[#9fb2c5] hover:text-white"
              >
                ✕
              </button>
            </div>
          </div>
          <div className="h-36 space-y-1 overflow-y-auto px-3 py-2 text-xs">
            {chatMessages.length === 0 ? (
              <div className="text-[#7f93a8]">チームチャットで相談できます</div>
            ) : (
              chatMessages.slice(-20).map((m) => (
                <div key={m.id}>
                  <span className="mr-1 text-[10px] text-[#7f93a8]">
                    [{m.channel === 'team' ? 'TEAM' : 'ALL'}]
                  </span>
                  <span className="font-bold text-[#65e8cb]">{m.senderName}: </span>
                  <span className="text-[#ece8e1]">{m.text}</span>
                </div>
              ))
            )}
          </div>
          <form onSubmit={handleChatSubmit} className="flex border-t border-white/15">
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

export const AgentSelectOverlay = React.memo(AgentSelectOverlayInner);
