import React, { useCallback, useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import {
  assetManager,
  AssetPriority,
  getCachedCustomGlbAgentSync,
  isCustomGlbAgent,
} from '../game/assetManager';
import {
  buildAgentModel,
  buildWeaponViewModel,
  updateWeaponViewModelSkinAnimation,
  WeaponViewModel,
} from '../game/models';
import { AgentId, WeaponId } from '../game/types';
import { getCachedAgentVmeshSync } from '../game/vmeshLoader';
import {
  clearWeaponSkinScopeTextures,
  markWeaponSkinScopeTexturesNeedsUpdate,
} from '../game/weaponSkinsData';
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

interface ModelPreview3DProps {
  mode: 'agent' | 'weapon';
  agentId: AgentId;
  weaponId?: WeaponId;
  skinId?: string;
  inspectNonce?: number;
  title?: string;
  subtitle?: string;
  polyCountLabel?: string;
}

let previewScopeCounter = 0;

function applyWireframeToTree(root: THREE.Object3D, enabled: boolean): void {
  root.traverse((child) => {
    if ((child as THREE.Mesh).isMesh) {
      const mesh = child as THREE.Mesh;
      const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      for (const m of mats) {
        if (m && 'wireframe' in m) {
          (m as THREE.MeshStandardMaterial).wireframe = enabled;
        }
      }
    }
  });
}

const ModelPreview3DInner: React.FC<ModelPreview3DProps> = ({
  mode,
  agentId,
  weaponId = 'vandal',
  skinId = 'standard',
  inspectNonce = 0,
  title,
  subtitle,
  polyCountLabel,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const scopeIdRef = useRef<string>(`model-preview-${++previewScopeCounter}`);
  const [autoRotate, setAutoRotate] = useState<boolean>(false);
  const [wireframe, setWireframe] = useState<boolean>(false);
  const [controlsCollapsed, setControlsCollapsed] = useState<boolean>(false);
  const [driveSyncTick, setDriveSyncTick] = useState<number>(0);
  const [rendererEpoch, setRendererEpoch] = useState<number>(0);
  const [webglStatusError, setWebglStatusError] = useState<string | null>(null);
  const [modelLoading, setModelLoading] = useState<boolean>(false);
  const [modelError, setModelError] = useState<boolean>(false);
  const [retryNonce, setRetryNonce] = useState<number>(0);

  const autoRotateRef = useRef(autoRotate);
  autoRotateRef.current = autoRotate;
  const wireframeRef = useRef(wireframe);
  wireframeRef.current = wireframe;
  const modeRef = useRef(mode);
  modeRef.current = mode;

  const sceneRef = useRef<THREE.Scene | null>(null);
  const rendererRef = useRef<THREE.WebGLRenderer | null>(null);
  const subjectPivotRef = useRef<THREE.Group | null>(null);
  const stageGroupRef = useRef<THREE.Group | null>(null);
  const agentPartsRef = useRef<ReturnType<typeof buildAgentModel> | null>(null);
  const weaponViewModelRef = useRef<WeaponViewModel | null>(null);
  const isSoftwareGlRef = useRef<boolean>(false);

  const orbitStateRef = useRef({
    yaw: mode === 'weapon' ? -0.65 : 0.04,
    pitch: mode === 'weapon' ? 0.12 : 0.04,
    distance: mode === 'weapon' ? 1.05 : 2.32,
    dragging: false,
    lastX: 0,
    lastY: 0,
  });

  useEffect(() => {
    assetManager.resetPrefetchPause();
    const onDriveUpdated = () => setDriveSyncTick((t) => t + 1);
    window.addEventListener('val-drive-models-updated', onDriveUpdated);
    window.addEventListener('val-weapon-skin-changed', onDriveUpdated);
    return () => {
      window.removeEventListener('val-drive-models-updated', onDriveUpdated);
      window.removeEventListener('val-weapon-skin-changed', onDriveUpdated);
    };
  }, []);

  const inspectRemainingRef = useRef<number>(0);

  const resetOrbit = useCallback(() => {
    orbitStateRef.current.yaw = modeRef.current === 'weapon' ? -0.65 : 0.04;
    orbitStateRef.current.pitch = modeRef.current === 'weapon' ? 0.12 : 0.04;
    orbitStateRef.current.distance = modeRef.current === 'weapon' ? 1.05 : 2.32;
  }, []);

  useEffect(() => {
    resetOrbit();
  }, [mode, resetOrbit]);

  useEffect(() => {
    if (inspectNonce > 0) {
      inspectRemainingRef.current = 2.2;
    }
  }, [inspectNonce]);

  // 1. Mount ONE persistent WebGLRenderer + StudioEnvironment per preview instance (zero context churn on clicks!)
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const scopeId = `${scopeIdRef.current}-e${rendererEpoch}`;
    const width = Math.max(container.clientWidth, 320);
    const height = Math.max(container.clientHeight, 260);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x14171f);
    sceneRef.current = scene;

    const camera = new THREE.PerspectiveCamera(36, width / height, 0.05, 50);

    let renderer: THREE.WebGLRenderer;
    let isSoftwareGl = false;
    try {
      const created = createSafeWebGLRenderer({
        antialias: true,
        powerPreference: 'high-performance',
      });
      renderer = created.renderer;
      isSoftwareGl = created.isSoftwareGl;
      isSoftwareGlRef.current = isSoftwareGl;
      rendererRef.current = renderer;
      setWebglStatusError(null);
    } catch {
      setWebglStatusError('3DプレビューのWebGLコンテキストを初期化できませんでした。');
      return;
    }

    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(width, height);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = modeRef.current === 'weapon' ? 1.04 : 0.94;
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    let studioEnv: StudioEnvironmentHandle = createStudioEnvironment(renderer, 0.04);
    scene.environment = studioEnv.envMap;
    scene.environmentIntensity = modeRef.current === 'weapon' ? 0.95 : 0.46;

    const hemiLight = new THREE.HemisphereLight(0xeef4ff, 0x1e2533, 0.54);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(0xfff7ed, 1.25);
    keyLight.position.set(2.4, 3.8, 3.6);
    scene.add(keyLight);

    const fillLight = new THREE.DirectionalLight(0xdbeafe, 0.36);
    fillLight.position.set(-2.6, 1.8, 2.4);
    scene.add(fillLight);

    const rimLight = new THREE.DirectionalLight(0x93c5fd, 0.65);
    rimLight.position.set(-2.8, 2.6, -3.0);
    scene.add(rimLight);

    // Subtle dark charcoal studio shadow floor matching Sketchfab / VALORANT hero render
    const stageGroup = new THREE.Group();
    const baseGeo = new THREE.CylinderGeometry(0.86, 0.94, 0.04, 48);
    const baseMat = new THREE.MeshStandardMaterial({
      color: 0x1a1e28,
      metalness: 0.25,
      roughness: 0.78,
    });
    const baseDisk = new THREE.Mesh(baseGeo, baseMat);
    baseDisk.position.y = -0.02;
    stageGroup.add(baseDisk);

    const shadowGeo = new THREE.CircleGeometry(0.55, 36);
    shadowGeo.rotateX(-Math.PI / 2);
    const shadowMat = new THREE.MeshBasicMaterial({
      color: 0x07090d,
      transparent: true,
      opacity: 0.52,
      depthWrite: false,
    });
    const contactShadow = new THREE.Mesh(shadowGeo, shadowMat);
    contactShadow.position.y = 0.002;
    stageGroup.add(contactShadow);
    stageGroup.visible = modeRef.current === 'agent';
    scene.add(stageGroup);
    stageGroupRef.current = stageGroup;

    const subjectPivot = new THREE.Group();
    scene.add(subjectPivot);
    subjectPivotRef.current = subjectPivot;

    let rafId = 0;
    let lastFrameMs = 0;
    let contextLost = false;
    let disposed = false;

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

      const isInspecting = inspectRemainingRef.current > 0;
      const isMoving = autoRotateRef.current || orbitStateRef.current.dragging || isInspecting;
      const targetInterval = isSoftwareGl ? (isMoving ? 33 : 66) : isMoving ? 16 : 33;
      if (nowMs - lastFrameMs < targetInterval) return;
      const dt = Math.min((nowMs - lastFrameMs) / 1000, 0.1);
      lastFrameMs = nowMs;

      if (isInspecting && !orbitStateRef.current.dragging) {
        inspectRemainingRef.current = Math.max(0, inspectRemainingRef.current - dt);
        const progress = 1 - inspectRemainingRef.current / 2.2;
        orbitStateRef.current.yaw += dt * Math.PI * 1.15;
        orbitStateRef.current.pitch =
          (modeRef.current === 'weapon' ? 0.12 : 0.04) + Math.sin(progress * Math.PI * 2) * 0.18;
      } else if (autoRotateRef.current && !orbitStateRef.current.dragging) {
        orbitStateRef.current.yaw += dt * 0.55;
      }

      const agentParts = agentPartsRef.current;
      if (agentParts) {
        const inspectPulse = isInspecting
          ? Math.sin(THREE.MathUtils.clamp(inspectRemainingRef.current / 2.2, 0, 1) * Math.PI)
          : 0;
        if (agentParts.updateLocomotion) {
          agentParts.updateLocomotion({
            walkPhase: 0,
            speedRatio: 0,
            localMoveX: 0,
            localMoveZ: -1,
            idleTime: nowMs * 0.001,
            dt,
            isAirborne: false,
            velY: 0,
            isRunning: false,
            actionPulse: inspectPulse,
            actionKind: 'inspect',
            damagePulse: 0,
          });
          agentParts.root.position.y = 0;
        } else {
          const breathe = Math.sin(nowMs * 0.0026) * 0.006;
          if (agentParts.root.userData.isHighPolyVmesh) {
            agentParts.root.position.y = breathe * 0.5;
            agentParts.torsoMesh.position.y = 1.15;
            agentParts.headMesh.position.y = 1.56;
          } else {
            agentParts.torsoMesh.position.y = 1.15 + breathe;
            agentParts.headMesh.position.y = 1.56 + breathe;
          }
        }
        // Keep wireframe in sync once async .vmesh finishes mounting
        if (wireframeRef.current && !agentParts.root.userData.wireframeApplied) {
          applyWireframeToTree(agentParts.root, true);
          if (agentParts.root.userData.isHighPolyVmesh) {
            agentParts.root.userData.wireframeApplied = true;
          }
        }
      }

      const weaponVm = weaponViewModelRef.current;
      if (weaponVm) {
        const inspectPulse = isInspecting
          ? Math.sin(THREE.MathUtils.clamp(inspectRemainingRef.current / 2.2, 0, 1) * Math.PI)
          : 0;
        updateWeaponViewModelSkinAnimation(weaponVm, nowMs * 0.001, inspectPulse);
      }

      const targetY = modeRef.current === 'agent' ? 0.98 : 0.0;
      const dist = orbitStateRef.current.distance;
      const pitch = orbitStateRef.current.pitch;
      const yaw = orbitStateRef.current.yaw;

      camera.position.set(
        Math.sin(yaw) * Math.cos(pitch) * dist,
        targetY + Math.sin(pitch) * dist,
        Math.cos(yaw) * Math.cos(pitch) * dist
      );
      camera.lookAt(0, targetY, 0);

      try {
        renderer.render(scene, camera);
      } catch {
        stopLoop();
      }
    };

    const startLoop = () => {
      if (disposed || contextLost || document.hidden || rafId) return;
      lastFrameMs = 0;
      rafId = requestAnimationFrame(animate);
    };

    const domEl = renderer.domElement;

    const onContextLost = (e: Event) => {
      e.preventDefault();
      contextLost = true;
      stopLoop();
      setWebglStatusError('3DプレビューのWebGLコンテキストが失われました。復旧待機中...');
    };

    const onContextRestored = () => {
      if (disposed) return;
      contextLost = false;
      studioEnv.dispose();
      studioEnv = createStudioEnvironment(renderer, 0.04);
      scene.environment = studioEnv.envMap;
      markScopedTextureCacheNeedsUpdate(scopeId);
      markWeaponSkinScopeTexturesNeedsUpdate(scopeId);
      markSceneResourcesNeedsUpdate(scene);
      setWebglStatusError(null);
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
      orbitStateRef.current.dragging = true;
      orbitStateRef.current.lastX = e.clientX;
      orbitStateRef.current.lastY = e.clientY;
    };

    const onPointerMove = (e: PointerEvent) => {
      if (!orbitStateRef.current.dragging) return;
      const dx = e.clientX - orbitStateRef.current.lastX;
      const dy = e.clientY - orbitStateRef.current.lastY;
      orbitStateRef.current.lastX = e.clientX;
      orbitStateRef.current.lastY = e.clientY;
      orbitStateRef.current.yaw += dx * 0.011;
      orbitStateRef.current.pitch = Math.max(
        -0.55,
        Math.min(0.65, orbitStateRef.current.pitch + dy * 0.008)
      );
    };

    const onPointerUp = () => {
      orbitStateRef.current.dragging = false;
    };

    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const minD = modeRef.current === 'weapon' ? 0.55 : 1.35;
      const maxD = modeRef.current === 'weapon' ? 2.1 : 3.8;
      orbitStateRef.current.distance = Math.max(
        minD,
        Math.min(maxD, orbitStateRef.current.distance + e.deltaY * 0.0012)
      );
    };

    domEl.addEventListener('webglcontextlost', onContextLost, false);
    domEl.addEventListener('webglcontextrestored', onContextRestored, false);
    document.addEventListener('visibilitychange', onVisibilityChange);
    domEl.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
    domEl.addEventListener('wheel', onWheel, { passive: false });

    const resizeObserver = new ResizeObserver((entries) => {
      if (disposed || contextLost) return;
      for (const entry of entries) {
        const w = Math.max(entry.contentRect.width, 200);
        const h = Math.max(entry.contentRect.height, 200);
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
        renderer.setSize(w, h);
      }
    });
    resizeObserver.observe(container);

    startLoop();

    return () => {
      disposed = true;
      stopLoop();
      resizeObserver.disconnect();
      domEl.removeEventListener('webglcontextlost', onContextLost);
      domEl.removeEventListener('webglcontextrestored', onContextRestored);
      document.removeEventListener('visibilitychange', onVisibilityChange);
      domEl.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      domEl.removeEventListener('wheel', onWheel);

      disposeObject3D(subjectPivot);
      disposeObject3D(stageGroup);
      agentPartsRef.current = null;
      subjectPivotRef.current = null;
      stageGroupRef.current = null;
      sceneRef.current = null;
      rendererRef.current = null;

      studioEnv.dispose();
      clearScopedTextureCache(scopeId);
      clearWeaponSkinScopeTextures(scopeId);
      releaseWebGLRenderer(renderer);
    };
  }, [rendererEpoch]);

  // 2. Swap ONLY the displayed 3D subject inside the persistent scene (properly disposing old GPU resources & cancelling stale loads)
  useEffect(() => {
    const subjectPivot = subjectPivotRef.current;
    const stageGroup = stageGroupRef.current;
    if (!subjectPivot) return;

    const controller = new AbortController();

    // Cleanly dispose previous model before mounting the next one
    for (const child of [...subjectPivot.children]) {
      subjectPivot.remove(child);
      disposeObject3D(child);
    }
    agentPartsRef.current = null;
    weaponViewModelRef.current = null;

    if (stageGroup) {
      stageGroup.visible = mode === 'agent';
    }
    if (sceneRef.current) {
      sceneRef.current.environmentIntensity = mode === 'weapon' ? 0.95 : 0.46;
    }
    if (rendererRef.current) {
      rendererRef.current.toneMappingExposure = mode === 'weapon' ? 1.04 : 0.94;
    }

    const scopeId = `${scopeIdRef.current}-e${rendererEpoch}`;
    const aniso = isSoftwareGlRef.current ? 2 : 8;

    if (mode === 'agent') {
      const needsModelStream = isCustomGlbAgent(agentId)
        ? !getCachedCustomGlbAgentSync(agentId)
        : !getCachedAgentVmeshSync(agentId);
      setModelLoading(needsModelStream);
      setModelError(false);

      const agentParts = buildAgentModel('attackers', agentId, undefined, {
        hideWeapon: true,
        hideBadge: true,
        isShowcase: true,
        textureScope: scopeId,
        anisotropy: aniso,
        priority: AssetPriority.CRITICAL,
        signal: controller.signal,
        onModelReady: () => {
          if (!controller.signal.aborted) {
            setModelLoading(false);
            setModelError(false);
          }
        },
        onModelError: () => {
          if (!controller.signal.aborted) {
            setModelLoading(false);
            setModelError(true);
          }
        },
      });
      agentParts.root.position.set(0, 0, 0);
      // Rotate 180 deg so character (-Z forward) faces the preview camera (+Z) cleanly
      agentParts.root.rotation.y = Math.PI;
      subjectPivot.add(agentParts.root);
      agentPartsRef.current = agentParts;
    } else {
      setModelLoading(false);
      setModelError(false);
      const vm = buildWeaponViewModel(
        weaponId,
        agentId,
        undefined,
        AssetPriority.CRITICAL,
        controller.signal,
        skinId,
        scopeId
      );
      // Center the weapon mesh cleanly for 360 inspection
      vm.group.position.set(-0.22, -0.18, 0.36);
      vm.group.scale.setScalar(1.38);
      subjectPivot.add(vm.group);
      weaponViewModelRef.current = vm;
    }

    if (wireframeRef.current) {
      applyWireframeToTree(subjectPivot, true);
    }

    return () => {
      controller.abort();
    };
  }, [mode, agentId, weaponId, skinId, driveSyncTick, rendererEpoch, retryNonce]);

  // 3. Toggle wireframe live without rebuilding models or WebGL context
  useEffect(() => {
    const subjectPivot = subjectPivotRef.current;
    if (!subjectPivot) return;
    applyWireframeToTree(subjectPivot, wireframe);
    if (agentPartsRef.current) {
      agentPartsRef.current.root.userData.wireframeApplied = wireframe;
    }
  }, [wireframe]);

  return (
    <div className="relative h-full w-full overflow-hidden border border-white/15 bg-[#09111a] select-none">
      {/* WebGL Viewport Canvas */}
      <div ref={containerRef} className="h-full w-full cursor-grab active:cursor-grabbing" />

      {/* Minimal non-image loading badge while 3D mesh streams */}
      {mode === 'agent' && modelLoading && !webglStatusError && (
        <div className="pointer-events-none absolute inset-x-0 bottom-14 z-10 flex items-center justify-center">
          <div className="flex items-center gap-2 border border-[#65e8cb]/45 bg-[#09111a]/95 px-3 py-1.5">
            <span className="h-3 w-3 animate-spin rounded-full border-2 border-[#65e8cb]/30 border-t-[#65e8cb]" />
            <span className="text-[11px] font-bold tracking-wider text-[#65e8cb]">
              3Dモデル読込中...
            </span>
          </div>
        </div>
      )}

      {/* Clean retry banner if a transient network failure prevents 3D model loading */}
      {mode === 'agent' && modelError && !modelLoading && !webglStatusError && (
        <div className="absolute inset-x-0 bottom-14 z-10 flex items-center justify-center">
          <div className="flex items-center gap-2.5 border border-[#ff4655]/55 bg-[#09111a]/95 px-3 py-1.5">
            <span className="text-[11px] font-bold text-[#ff8b94]">3Dモデルの読込に失敗しました</span>
            <button
              type="button"
              onClick={() => setRetryNonce((n) => n + 1)}
              className="cursor-pointer bg-[#ff4655] px-2 py-0.5 text-[10px] font-bold text-white hover:bg-[#ff5c6a]"
            >
              再読込
            </button>
          </div>
        </div>
      )}

      {/* WebGL Error / Recovery Notice */}
      {webglStatusError && (
        <div className="absolute inset-0 z-20 flex flex-col items-center justify-center gap-2 bg-[#09111a]/92 p-4 text-center">
          <div className="text-xs font-bold text-[#ff4655]">{webglStatusError}</div>
          <button
            type="button"
            onClick={() => setRendererEpoch((n) => n + 1)}
            className="cursor-pointer bg-[#ff4655] px-3 py-1 text-[11px] font-bold text-white hover:bg-[#ff5c6a]"
          >
            プレビューを再初期化
          </button>
        </div>
      )}

      {/* Top-Left HUD Overlay */}
      <div className="pointer-events-none absolute left-3 top-3 flex flex-col gap-0.5 bg-[#09111a]/88 px-3 py-1.5 border border-white/10">
        {title && (
          <div className="font-valorant text-lg font-bold tracking-wider text-[#ece8e1] leading-none">
            {title}
          </div>
        )}
        {subtitle && (
          <div className="text-[10px] font-bold tracking-wider text-[#65e8cb]">{subtitle}</div>
        )}
        {polyCountLabel && (
          <div className="font-mono text-[10px] text-[#9fb2c5]">{polyCountLabel}</div>
        )}
      </div>

      {/* Collapsible Bottom Control Dock */}
      <div className="absolute bottom-2.5 right-2.5 flex items-center gap-1.5 bg-[#09111a]/92 border border-white/15 px-2.5 py-1 text-[11px]">
        {!controlsCollapsed && (
          <>
            <button
              type="button"
              onClick={() => setAutoRotate((v) => !v)}
              className={`cursor-pointer px-2 py-0.5 font-bold transition-colors ${
                autoRotate
                  ? 'bg-[#65e8cb] text-[#0f1923]'
                  : 'bg-white/10 text-[#ece8e1] hover:bg-white/20'
              }`}
            >
              {autoRotate ? '自動回転 ON' : '自動回転 OFF'}
            </button>
            <button
              type="button"
              onClick={() => setWireframe((v) => !v)}
              className={`cursor-pointer px-2 py-0.5 font-bold transition-colors ${
                wireframe
                  ? 'bg-[#ff4655] text-white'
                  : 'bg-white/10 text-[#ece8e1] hover:bg-white/20'
              }`}
            >
              ワイヤーフレーム
            </button>
            <button
              type="button"
              onClick={resetOrbit}
              className="cursor-pointer bg-white/10 px-2 py-0.5 font-bold text-[#ece8e1] hover:bg-white/20"
            >
              視点リセット
            </button>
          </>
        )}
        <button
          type="button"
          onClick={() => setControlsCollapsed((c) => !c)}
          className="cursor-pointer px-1.5 py-0.5 font-mono text-[10px] text-[#9fb2c5] hover:text-white"
        >
          {controlsCollapsed ? '操作表示 ▲' : '隠す ▼'}
        </button>
      </div>
    </div>
  );
};

export const ModelPreview3D = React.memo(ModelPreview3DInner);
