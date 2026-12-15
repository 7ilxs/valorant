import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import type { GraphicsQuality, ResolvedGraphicsQuality } from './types';

export interface QualityPresetConfig {
  id: ResolvedGraphicsQuality;
  level: 0 | 1 | 2 | 3 | 4;
  label: string;
  labelJa: string;
  /** Target pixel ratio multiplier (1.0 / 0.90 / 0.72 / 0.56 / 0.44) */
  pixelRatioScale: number;
  maxPixelRatio: number;
  shadowsEnabled: boolean;
  shadowMapSize: number;
  shadowType: THREE.ShadowMapType;
  /** Render shadow map every N frames (0 = shadows off, 1 = every frame, 2 = alternate frames) */
  shadowUpdateInterval: number;
  anisotropyCap: number;
  envIntensityMultiplier: number;
  /** Disable secondary fill / dynamic muzzle lights on lower tiers */
  disableFillLights: boolean;
  /** Disable PMREM environment cubemap sampling on lowest tier (with ambient compensation) */
  disableEnvironmentMap: boolean;
  /** Camera far plane cap for frustum culling */
  cameraFar: number;
  maxTracers: number;
  maxImpacts: number;
  enableDecorEffects: boolean;
  antialiasPreferred: boolean;
}

export const GRAPHICS_QUALITY_LABELS_JA: Record<ResolvedGraphicsQuality, string> = {
  ultra: '最高品質',
  high: '高品質',
  medium: '中品質',
  low: '低品質',
  very_low: '最低品質',
};

export function getQualityConfig(
  quality: GraphicsQuality | undefined,
  isSoftwareGl: boolean
): QualityPresetConfig {
  const mode: ResolvedGraphicsQuality =
    !quality || quality === 'auto' ? 'high' : quality;

  switch (mode) {
    case 'very_low':
      return {
        id: 'very_low',
        level: 0,
        label: 'VERY LOW',
        labelJa: '最低品質',
        pixelRatioScale: 0.85,
        maxPixelRatio: 0.85,
        shadowsEnabled: false,
        shadowMapSize: 256,
        shadowType: THREE.BasicShadowMap,
        shadowUpdateInterval: 0,
        anisotropyCap: 4,
        envIntensityMultiplier: 0.86,
        disableFillLights: true,
        disableEnvironmentMap: false,
        cameraFar: 280,
        maxTracers: 8,
        maxImpacts: 5,
        enableDecorEffects: false,
        antialiasPreferred: false,
      };
    case 'low':
      return {
        id: 'low',
        level: 1,
        label: 'LOW',
        labelJa: '低品質',
        pixelRatioScale: 0.9,
        maxPixelRatio: 0.9,
        shadowsEnabled: false,
        shadowMapSize: 256,
        shadowType: THREE.BasicShadowMap,
        shadowUpdateInterval: 0,
        anisotropyCap: 4,
        envIntensityMultiplier: 0.9,
        disableFillLights: true,
        disableEnvironmentMap: false,
        cameraFar: 295,
        maxTracers: 12,
        maxImpacts: 8,
        enableDecorEffects: false,
        antialiasPreferred: false,
      };
    case 'medium':
      return {
        id: 'medium',
        level: 2,
        label: 'MEDIUM',
        labelJa: '中品質',
        pixelRatioScale: 0.96,
        maxPixelRatio: 1.0,
        shadowsEnabled: false,
        shadowMapSize: 512,
        shadowType: THREE.BasicShadowMap,
        shadowUpdateInterval: 0,
        anisotropyCap: 4,
        envIntensityMultiplier: 0.94,
        disableFillLights: false,
        disableEnvironmentMap: false,
        cameraFar: 310,
        maxTracers: 18,
        maxImpacts: 12,
        enableDecorEffects: true,
        antialiasPreferred: false,
      };
    case 'ultra':
      return {
        id: 'ultra',
        level: 4,
        label: 'ULTRA',
        labelJa: '最高品質',
        pixelRatioScale: 1.0,
        maxPixelRatio: isSoftwareGl ? 1.0 : 1.5,
        shadowsEnabled: !isSoftwareGl,
        shadowMapSize: 1024,
        shadowType: THREE.PCFSoftShadowMap,
        shadowUpdateInterval: 2,
        anisotropyCap: 8,
        envIntensityMultiplier: 1.0,
        disableFillLights: false,
        disableEnvironmentMap: false,
        cameraFar: 340,
        maxTracers: 32,
        maxImpacts: 24,
        enableDecorEffects: true,
        antialiasPreferred: !isSoftwareGl,
      };
    case 'high':
    default:
      return {
        id: 'high',
        level: 3,
        label: 'HIGH',
        labelJa: '高品質',
        pixelRatioScale: 1.0,
        maxPixelRatio: isSoftwareGl ? 1.0 : 1.15,
        shadowsEnabled: false,
        shadowMapSize: 512,
        shadowType: THREE.PCFShadowMap,
        shadowUpdateInterval: 0,
        anisotropyCap: 8,
        envIntensityMultiplier: 0.98,
        disableFillLights: false,
        disableEnvironmentMap: false,
        cameraFar: 325,
        maxTracers: 24,
        maxImpacts: 16,
        enableDecorEffects: true,
        antialiasPreferred: !isSoftwareGl,
      };
  }
}

export interface SafeRendererOptions {
  antialias?: boolean;
  alpha?: boolean;
  powerPreference?: WebGLPowerPreference;
  preserveDrawingBuffer?: boolean;
  stencil?: boolean;
  depth?: boolean;
}

export interface SafeRendererResult {
  renderer: THREE.WebGLRenderer;
  isSoftwareGl: boolean;
  degradedFallback: boolean;
}

export function detectSoftwareGl(renderer: THREE.WebGLRenderer): boolean {
  try {
    const gl = renderer.getContext();
    if (!gl) return true;
    const dbg = gl.getExtension('WEBGL_debug_renderer_info');
    if (dbg) {
      const vendor = String(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) || '');
      if (/SwiftShader|llvmpipe|Software|Microsoft Basic|Mesa OffScreen/i.test(vendor)) {
        return true;
      }
    }
    const maxTexSize = Number(gl.getParameter(gl.MAX_TEXTURE_SIZE) || 4096);
    if (maxTexSize < 2048) return true;
  } catch {
    // Ignore extension read errors
  }
  return false;
}

/**
 * Safely creates a WebGLRenderer with progressive fallback so software WebGL /
 * constrained iframe environments initialize cleanly without creating extra
 * throwaway probe contexts.
 */
export function createSafeWebGLRenderer(opts: SafeRendererOptions = {}): SafeRendererResult {
  const attempts: THREE.WebGLRendererParameters[] = [
    {
      antialias: opts.antialias ?? true,
      alpha: opts.alpha ?? false,
      powerPreference: opts.powerPreference ?? 'high-performance',
      preserveDrawingBuffer: opts.preserveDrawingBuffer ?? false,
      stencil: opts.stencil ?? false,
      depth: opts.depth ?? true,
      failIfMajorPerformanceCaveat: false,
    },
    {
      antialias: false,
      alpha: opts.alpha ?? false,
      powerPreference: 'default',
      preserveDrawingBuffer: opts.preserveDrawingBuffer ?? false,
      stencil: false,
      depth: opts.depth ?? true,
      failIfMajorPerformanceCaveat: false,
    },
    {
      antialias: false,
      alpha: opts.alpha ?? false,
      powerPreference: 'low-power',
      precision: 'mediump',
      stencil: false,
      depth: opts.depth ?? true,
      failIfMajorPerformanceCaveat: false,
    },
  ];

  let lastError: unknown = null;
  for (let i = 0; i < attempts.length; i++) {
    try {
      const renderer = new THREE.WebGLRenderer(attempts[i]);
      const gl = renderer.getContext();
      if (!gl || gl.isContextLost()) {
        try {
          renderer.dispose();
        } catch {
          // ignore
        }
        throw new Error('WebGL context could not be acquired');
      }
      const isSoftwareGl = detectSoftwareGl(renderer);
      return {
        renderer,
        isSoftwareGl,
        degradedFallback: i > 0,
      };
    } catch (err) {
      lastError = err;
    }
  }
  throw lastError instanceof Error ? lastError : new Error('Failed to initialize WebGLRenderer');
}

export interface StudioEnvironmentHandle {
  envMap: THREE.Texture | null;
  dispose: () => void;
}

/**
 * Generates a RoomEnvironment PMREM texture and immediately frees both the
 * temporary RoomEnvironment scene meshes and the PMREMGenerator to prevent
 * GPU RenderTarget / Geometry / Material leaks.
 */
export function createStudioEnvironment(
  renderer: THREE.WebGLRenderer,
  sigma = 0.04
): StudioEnvironmentHandle {
  try {
    const pmrem = new THREE.PMREMGenerator(renderer);
    pmrem.compileEquirectangularShader();
    const roomEnv = new RoomEnvironment();
    const envRT = pmrem.fromScene(roomEnv, sigma);
    // Dispose temporary RoomEnvironment resources and PMREMGenerator right away
    disposeObject3D(roomEnv, { disposeShared: true });
    pmrem.dispose();
    const envMap = envRT.texture;
    return {
      envMap,
      dispose: () => {
        try {
          envRT.dispose();
        } catch {
          // ignore
        }
      },
    };
  } catch {
    return {
      envMap: null,
      dispose: () => {},
    };
  }
}

const MATERIAL_TEXTURE_SLOTS = [
  'map',
  'normalMap',
  'roughnessMap',
  'metalnessMap',
  'aoMap',
  'emissiveMap',
  'alphaMap',
  'bumpMap',
  'displacementMap',
  'envMap',
  'lightMap',
  'specularMap',
  'clearcoatMap',
  'clearcoatRoughnessMap',
  'clearcoatNormalMap',
] as const;

export interface DisposeObjectOptions {
  /** If true, also disposes geometries/materials/textures flagged as shared. Default false. */
  disposeShared?: boolean;
}

/**
 * Safely disposes Geometries, Materials, and Textures inside an Object3D subtree
 * without double-disposing or corrupting shared caches (`sharedVmesh` / `sharedCache`).
 */
export function disposeObject3D(
  root: THREE.Object3D | null | undefined,
  options: DisposeObjectOptions = {}
): void {
  if (!root) return;
  const disposeShared = options.disposeShared === true;
  root.userData.disposed = true;

  const disposedGeos = new Set<THREE.BufferGeometry>();
  const disposedMats = new Set<THREE.Material>();
  const disposedTexs = new Set<THREE.Texture>();

  root.traverse((obj) => {
    if (typeof obj.userData?.onDispose === 'function') {
      try {
        obj.userData.onDispose();
      } catch {
        // ignore
      }
      obj.userData.onDispose = undefined;
    }
    obj.userData.disposed = true;
    const mesh = obj as THREE.Mesh;

    if (mesh.geometry) {
      const geo = mesh.geometry as THREE.BufferGeometry;
      if (!disposedGeos.has(geo)) {
        const isSharedGeo = Boolean(geo.userData?.sharedVmesh || geo.userData?.sharedCache);
        if (disposeShared || !isSharedGeo) {
          disposedGeos.add(geo);
          geo.dispose();
        }
      }
    }

    const rawMat = mesh.material;
    if (!rawMat) return;
    const mats = Array.isArray(rawMat) ? rawMat : [rawMat];
    for (const mat of mats) {
      if (!mat || disposedMats.has(mat)) continue;
      const isSharedMat = Boolean(mat.userData?.sharedCache);
      if (!disposeShared && isSharedMat) continue;
      disposedMats.add(mat);

      const rec = mat as unknown as Record<string, unknown>;
      for (const slot of MATERIAL_TEXTURE_SLOTS) {
        const tex = rec[slot];
        if (tex && tex instanceof THREE.Texture && !disposedTexs.has(tex)) {
          const isSharedTex = Boolean(tex.userData?.sharedCache);
          if (disposeShared || !isSharedTex) {
            disposedTexs.add(tex);
            tex.dispose();
          }
        }
      }

      mat.dispose();
    }
  });
}

/**
 * Context-scoped GPU texture cache.
 * Each WebGLRenderer owns a scope (e.g. `'match'`, `'preview-1'`, `'agent-select-2'`)
 * so textures are shared across all actors/rounds within the same WebGL context
 * without ever leaking or being shared across separate WebGL contexts.
 */
const scopedTextureCaches = new Map<string, Map<string, THREE.Texture>>();

export function getScopedUrlTexture(
  scope: string,
  url: string,
  isSrgb: boolean,
  image: HTMLImageElement,
  anisotropy = 8,
  flipY = true
): THREE.Texture {
  let bucket = scopedTextureCaches.get(scope);
  if (!bucket) {
    bucket = new Map();
    scopedTextureCaches.set(scope, bucket);
  }
  const cacheKey = `${isSrgb ? 'srgb' : 'lin'}::${flipY ? 'fy1' : 'fy0'}::${url}`;
  const existing = bucket.get(cacheKey);
  if (existing) {
    if (existing.anisotropy !== anisotropy) {
      existing.anisotropy = anisotropy;
    }
    return existing;
  }

  const tex = new THREE.Texture(image);
  tex.flipY = flipY;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.anisotropy = anisotropy;
  tex.channel = 0;
  tex.colorSpace = isSrgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.userData.sharedCache = true;
  tex.userData.scope = scope;
  tex.needsUpdate = true;
  bucket.set(cacheKey, tex);
  return tex;
}

export function markScopedTextureCacheNeedsUpdate(scope: string): void {
  const bucket = scopedTextureCaches.get(scope);
  if (!bucket) return;
  for (const tex of bucket.values()) {
    tex.needsUpdate = true;
  }
}

export function updateScopedTextureAnisotropy(scope: string, anisotropy: number): void {
  const bucket = scopedTextureCaches.get(scope);
  if (!bucket) return;
  for (const tex of bucket.values()) {
    if (tex.anisotropy !== anisotropy) {
      tex.anisotropy = anisotropy;
      tex.needsUpdate = true;
    }
  }
}

export function clearScopedTextureCache(scope: string): void {
  const bucket = scopedTextureCaches.get(scope);
  if (!bucket) return;
  for (const tex of bucket.values()) {
    try {
      tex.dispose();
    } catch {
      // ignore
    }
  }
  bucket.clear();
  scopedTextureCaches.delete(scope);
}

/**
 * Marks every texture and material in a scene for re-upload after a
 * `webglcontextrestored` event or renderer re-initialization.
 */
export function markSceneResourcesNeedsUpdate(scene: THREE.Scene): void {
  const seenTex = new Set<THREE.Texture>();
  const seenMat = new Set<THREE.Material>();

  scene.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (mesh.geometry) {
      const attrs = mesh.geometry.attributes;
      for (const key of Object.keys(attrs)) {
        const attr = attrs[key] as THREE.BufferAttribute | undefined;
        if (attr && 'needsUpdate' in attr) {
          attr.needsUpdate = true;
        }
      }
      if (mesh.geometry.index) {
        mesh.geometry.index.needsUpdate = true;
      }
    }

    const rawMat = mesh.material;
    if (!rawMat) return;
    const mats = Array.isArray(rawMat) ? rawMat : [rawMat];
    for (const mat of mats) {
      if (!mat || seenMat.has(mat)) continue;
      seenMat.add(mat);
      mat.needsUpdate = true;
      const rec = mat as unknown as Record<string, unknown>;
      for (const slot of MATERIAL_TEXTURE_SLOTS) {
        const tex = rec[slot];
        if (tex && tex instanceof THREE.Texture && !seenTex.has(tex)) {
          seenTex.add(tex);
          tex.needsUpdate = true;
        }
      }
    }
  });
}

export function releaseWebGLRenderer(renderer: THREE.WebGLRenderer | null | undefined): void {
  if (!renderer) return;
  try {
    renderer.renderLists?.dispose?.();
  } catch {
    // ignore
  }
  try {
    renderer.dispose();
  } catch {
    // ignore
  }
  try {
    const gl = renderer.getContext();
    if (gl && !gl.isContextLost()) {
      renderer.forceContextLoss();
    }
  } catch {
    // ignore
  }
  try {
    if (renderer.domElement && renderer.domElement.parentNode) {
      renderer.domElement.parentNode.removeChild(renderer.domElement);
    }
  } catch {
    // ignore
  }
}
