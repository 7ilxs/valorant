import * as THREE from 'three';

export type TextureRole =
  | 'weapon_albedo'
  | 'weapon_data'
  | 'char_face'
  | 'char_eye'
  | 'char_body'
  | 'char_data'
  | 'char_prop'
  | 'map'
  | 'map_prop'
  | 'auto';

export const TEXTURE_RESOLUTION_CAPS: Record<Exclude<TextureRole, 'auto'>, number> = {
  weapon_albedo: 1024,
  weapon_data: 512,
  char_face: 1024,
  char_eye: 1024,
  char_body: 1024,
  char_data: 512,
  char_prop: 512,
  map: 512,
  map_prop: 512,
};

export interface TextureOptimizeOptions {
  role?: TextureRole;
  nameOrUrl?: string;
  isColorTexture?: boolean;
  maxAnisotropy?: number;
  isSoftwareGl?: boolean;
  forceCapPx?: number;
}

export interface TextureOptimizeResult {
  downscaled: boolean;
  origWidth: number;
  origHeight: number;
  newWidth: number;
  newHeight: number;
  savedVramBytes: number;
}

export interface TextureOptimizerMetrics {
  cachedUrlTextures: number;
  trackedTextures: number;
  downscaledCount: number;
  estimatedVramBeforeBytes: number;
  estimatedVramAfterBytes: number;
  estimatedVramSavedBytes: number;
  estimatedVramSavedMb: number;
}

const DATA_MAP_NAME_RE =
  /(^|[_\-./\s])(nm|nrm|norm|normal|orm|ao|occlusion|rough|roughness|metal|metallic|metalness|spec|specular|bump|height)([_\-./\s]|$)/i;
const CHAR_FACE_EYE_RE = /(head|face|eye|iris|mouth|oishi_front|oishi)/i;
const CHAR_HAIR_PROP_RE = /(hair|prop|accessory|glasses|hat|cape|belt)/i;
const WEAPON_NAME_RE = /(weapon|gun|rifle|pistol|knife|vandal|phantom|operator|sheriff|ghost|spectre|marshal|outlaw|odin|ares|bucky|judge|bulldog|guardian|stinger|frenzy|shorty|classic)/i;

interface TrackedTexRecord {
  beforeBytes: number;
  afterBytes: number;
  downscaled: boolean;
}

const trackedTextures = new Map<string, TrackedTexRecord>();
const sharedUrlTextureCache = new Map<string, THREE.Texture>();
const inFlightTextureLoads = new Map<string, Promise<THREE.Texture | null>>();

export function inferTextureRole(
  nameOrUrl = '',
  isColorTexture?: boolean,
  fallbackRole: Exclude<TextureRole, 'auto'> = 'map'
): Exclude<TextureRole, 'auto'> {
  const s = nameOrUrl.toLowerCase();
  const isData = isColorTexture === false || DATA_MAP_NAME_RE.test(s);

  if (WEAPON_NAME_RE.test(s)) {
    return isData ? 'weapon_data' : 'weapon_albedo';
  }
  if (CHAR_FACE_EYE_RE.test(s)) {
    return isData ? 'char_data' : s.includes('eye') || s.includes('iris') ? 'char_eye' : 'char_face';
  }
  if (CHAR_HAIR_PROP_RE.test(s)) {
    return isData ? 'char_data' : 'char_prop';
  }
  if (fallbackRole === 'char_body' || fallbackRole === 'char_face' || fallbackRole === 'char_data') {
    return isData ? 'char_data' : fallbackRole;
  }
  if (fallbackRole === 'weapon_albedo' || fallbackRole === 'weapon_data') {
    return isData ? 'weapon_data' : 'weapon_albedo';
  }
  return fallbackRole;
}

export function resolveTextureResolutionCap(
  role: TextureRole = 'auto',
  nameOrUrl = '',
  isColorTexture?: boolean,
  isSoftwareGl = false
): number {
  const resolved: Exclude<TextureRole, 'auto'> =
    role === 'auto' ? inferTextureRole(nameOrUrl, isColorTexture, 'map') : role;
  const baseCap = TEXTURE_RESOLUTION_CAPS[resolved];
  if (isSoftwareGl && (resolved === 'map' || resolved === 'map_prop')) {
    return Math.min(baseCap, 256);
  }
  return baseCap;
}

export function computeDownscaledDimensions(
  width: number,
  height: number,
  maxDim: number
): { width: number; height: number; downscaled: boolean } {
  if (!Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0) {
    return { width: 0, height: 0, downscaled: false };
  }
  const safeCap = Math.max(16, Math.floor(maxDim));
  if (width <= safeCap && height <= safeCap) {
    return { width: Math.round(width), height: Math.round(height), downscaled: false };
  }
  const scale = safeCap / Math.max(width, height);
  return {
    width: Math.max(1, Math.round(width * scale)),
    height: Math.max(1, Math.round(height * scale)),
    downscaled: true,
  };
}

/**
 * Estimates GPU VRAM footprint for an uncompressed RGBA8 texture (+ 33% mipmap chain).
 */
export function estimateTextureVramBytes(
  width: number,
  height: number,
  hasMipmaps = true
): number {
  if (width <= 0 || height <= 0) return 0;
  const base = width * height * 4;
  return hasMipmaps ? Math.round(base * (4 / 3)) : base;
}

function getImageDimensions(
  image: unknown
): { width: number; height: number } | null {
  if (!image || typeof image !== 'object') return null;
  const img = image as {
    naturalWidth?: number;
    naturalHeight?: number;
    videoWidth?: number;
    videoHeight?: number;
    width?: number;
    height?: number;
  };
  const width = img.naturalWidth || img.videoWidth || img.width || 0;
  const height = img.naturalHeight || img.videoHeight || img.height || 0;
  if (width <= 0 || height <= 0) return null;
  return { width, height };
}

function downscaleCanvasImageSource(
  source: CanvasImageSource,
  targetWidth: number,
  targetHeight: number
): HTMLCanvasElement | OffscreenCanvas | null {
  try {
    if (typeof OffscreenCanvas !== 'undefined') {
      const off = new OffscreenCanvas(targetWidth, targetHeight);
      const ctx = off.getContext('2d');
      if (ctx) {
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = 'high';
        ctx.clearRect(0, 0, targetWidth, targetHeight);
        ctx.drawImage(source, 0, 0, targetWidth, targetHeight);
        return off;
      }
    }
    if (typeof document !== 'undefined') {
      const canvas = document.createElement('canvas');
      canvas.width = targetWidth;
      canvas.height = targetHeight;
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = 'high';
        ctx.clearRect(0, 0, targetWidth, targetHeight);
        ctx.drawImage(source, 0, 0, targetWidth, targetHeight);
        return canvas;
      }
    }
  } catch {
    return null;
  }
  return null;
}

/**
 * Caps an already-loaded Three.js texture to its role-appropriate resolution ceiling
 * while strictly preserving colorSpace (never turning normal/ORM maps into sRGB),
 * flipY, wrapS, wrapT, mipmap filtering, and capped anisotropy (`Math.min(4, maxAnisotropy)`).
 */
export function optimizeTextureInPlace(
  tex: THREE.Texture | null | undefined,
  options: TextureOptimizeOptions = {}
): TextureOptimizeResult {
  const empty: TextureOptimizeResult = {
    downscaled: false,
    origWidth: 0,
    origHeight: 0,
    newWidth: 0,
    newHeight: 0,
    savedVramBytes: 0,
  };
  if (!tex) return empty;

  const {
    role = 'auto',
    nameOrUrl = tex.name || '',
    isColorTexture,
    maxAnisotropy = 4,
    isSoftwareGl = false,
    forceCapPx,
  } = options;

  // Preserve original color space unless caller explicitly specifies color vs data
  if (isColorTexture === true) {
    tex.colorSpace = THREE.SRGBColorSpace;
  } else if (isColorTexture === false) {
    tex.colorSpace = THREE.NoColorSpace;
  } else if (DATA_MAP_NAME_RE.test(nameOrUrl)) {
    tex.colorSpace = THREE.NoColorSpace;
  }

  // Standard high-clarity mipmap + bounded anisotropy (<= 4)
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.anisotropy = Math.min(4, Math.max(1, Math.floor(maxAnisotropy || 1)));

  const dims = getImageDimensions(tex.image);
  if (!dims) {
    tex.needsUpdate = true;
    return empty;
  }

  const capPx =
    typeof forceCapPx === 'number' && forceCapPx > 0
      ? forceCapPx
      : resolveTextureResolutionCap(role, nameOrUrl, isColorTexture, isSoftwareGl);

  const prevCapped = tex.userData?.__texOptCappedPx as number | undefined;
  if (prevCapped !== undefined && prevCapped <= capPx) {
    tex.needsUpdate = true;
    return {
      downscaled: false,
      origWidth: dims.width,
      origHeight: dims.height,
      newWidth: dims.width,
      newHeight: dims.height,
      savedVramBytes: 0,
    };
  }

  const target = computeDownscaledDimensions(dims.width, dims.height, capPx);
  const beforeBytes = estimateTextureVramBytes(dims.width, dims.height, true);
  let afterBytes = beforeBytes;
  let didDownscale = false;

  if (target.downscaled) {
    const resized = downscaleCanvasImageSource(
      tex.image as CanvasImageSource,
      target.width,
      target.height
    );
    if (resized) {
      // Preserve flipY, wrapS, wrapT, colorSpace, repeat, offset automatically since we mutate tex.image
      tex.image = resized;
      afterBytes = estimateTextureVramBytes(target.width, target.height, true);
      didDownscale = true;
    }
  }

  tex.userData.__texOptCappedPx = capPx;
  tex.needsUpdate = true;

  const existing = trackedTextures.get(tex.uuid);
  const recordedBefore = existing ? Math.max(existing.beforeBytes, beforeBytes) : beforeBytes;
  const recordedAfter = existing ? Math.min(existing.afterBytes, afterBytes) : afterBytes;
  trackedTextures.set(tex.uuid, {
    beforeBytes: recordedBefore,
    afterBytes: recordedAfter,
    downscaled: Boolean(existing?.downscaled || didDownscale),
  });

  return {
    downscaled: didDownscale,
    origWidth: dims.width,
    origHeight: dims.height,
    newWidth: didDownscale ? target.width : dims.width,
    newHeight: didDownscale ? target.height : dims.height,
    savedVramBytes: Math.max(0, beforeBytes - afterBytes),
  };
}

/**
 * Optimizes all textures referenced by materials under a loaded Object3D scene/mesh hierarchy.
 * Strictly separates color maps (map, emissiveMap) from linear data maps (normalMap, roughnessMap,
 * metalnessMap, aoMap, bumpMap) so normal maps are NEVER converted to sRGB.
 */
export function optimizeObjectTextures(
  root: THREE.Object3D,
  options: {
    defaultColorRole?: Exclude<TextureRole, 'auto'>;
    defaultDataRole?: Exclude<TextureRole, 'auto'>;
    maxAnisotropy?: number;
    isSoftwareGl?: boolean;
  } = {}
): number {
  const {
    defaultColorRole = 'map',
    defaultDataRole = 'map',
    maxAnisotropy = 4,
    isSoftwareGl = false,
  } = options;

  const seen = new Set<string>();
  let downscaledCount = 0;

  const processTex = (
    tex: THREE.Texture | null | undefined,
    isColor: boolean,
    labelHint: string
  ) => {
    if (!tex || seen.has(tex.uuid)) return;
    seen.add(tex.uuid);
    const role = inferTextureRole(
      `${tex.name || ''} ${labelHint}`,
      isColor,
      isColor ? defaultColorRole : defaultDataRole
    );
    const res = optimizeTextureInPlace(tex, {
      role,
      nameOrUrl: `${tex.name || ''} ${labelHint}`,
      isColorTexture: isColor,
      maxAnisotropy,
      isSoftwareGl,
    });
    if (res.downscaled) downscaledCount++;
  };

  root.traverse((obj) => {
    if (!(obj instanceof THREE.Mesh) || !obj.material) return;
    const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
    for (const m of mats) {
      if (!m) continue;
      const hint = `${obj.name || ''} ${m.name || ''}`;
      const std = m as THREE.MeshStandardMaterial;
      processTex(std.map, true, hint);
      processTex(std.emissiveMap, true, hint);
      processTex(std.normalMap, false, `${hint} normal`);
      processTex(std.roughnessMap, false, `${hint} roughness`);
      processTex(std.metalnessMap, false, `${hint} metalness`);
      processTex(std.aoMap, false, `${hint} ao`);
      processTex(std.bumpMap, false, `${hint} bump`);
    }
  });

  return downscaledCount;
}

export interface LoadOptimizedTextureOptions {
  role?: TextureRole;
  isColorTexture?: boolean;
  flipY?: boolean;
  wrapS?: THREE.Wrapping;
  wrapT?: THREE.Wrapping;
  maxAnisotropy?: number;
  isSoftwareGl?: boolean;
  signal?: AbortSignal;
}

/**
 * Shared URL texture loader with in-flight deduplication, role-based resolution capping,
 * preserved colorSpace/flipY/wrap settings, and VRAM savings tracking.
 */
export function loadOptimizedTexture(
  url: string,
  options: LoadOptimizedTextureOptions = {}
): Promise<THREE.Texture | null> {
  const {
    role = 'auto',
    isColorTexture = !DATA_MAP_NAME_RE.test(url),
    flipY = true,
    wrapS = THREE.RepeatWrapping,
    wrapT = THREE.RepeatWrapping,
    maxAnisotropy = 4,
    isSoftwareGl = false,
    signal,
  } = options;

  if (!url || signal?.aborted) return Promise.resolve(null);

  const capPx = resolveTextureResolutionCap(role, url, isColorTexture, isSoftwareGl);
  const cacheKey = `${url}|${isColorTexture ? 'srgb' : 'lin'}|${flipY ? 1 : 0}|${wrapS}|${wrapT}|${capPx}`;

  const cached = sharedUrlTextureCache.get(cacheKey);
  if (cached) {
    return Promise.resolve(cached);
  }

  const inflight = inFlightTextureLoads.get(cacheKey);
  if (inflight) return inflight;

  const loadPromise = new Promise<THREE.Texture | null>((resolve) => {
    if (typeof Image === 'undefined') {
      resolve(null);
      return;
    }
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.decoding = 'async';

    img.onload = () => {
      if (signal?.aborted || img.naturalWidth <= 0 || img.naturalHeight <= 0) {
        resolve(null);
        return;
      }
      const tex = new THREE.Texture(img);
      tex.name = url;
      tex.flipY = flipY;
      tex.wrapS = wrapS;
      tex.wrapT = wrapT;
      tex.colorSpace = isColorTexture ? THREE.SRGBColorSpace : THREE.NoColorSpace;
      tex.userData.sharedCache = true;
      optimizeTextureInPlace(tex, {
        role,
        nameOrUrl: url,
        isColorTexture,
        maxAnisotropy,
        isSoftwareGl,
        forceCapPx: capPx,
      });
      sharedUrlTextureCache.set(cacheKey, tex);
      resolve(tex);
    };

    img.onerror = () => resolve(null);
    img.src = url;
  }).finally(() => {
    inFlightTextureLoads.delete(cacheKey);
  });

  inFlightTextureLoads.set(cacheKey, loadPromise);
  return loadPromise;
}

export function getTextureOptimizerMetrics(): TextureOptimizerMetrics {
  let before = 0;
  let after = 0;
  let downscaledCount = 0;
  for (const rec of trackedTextures.values()) {
    before += rec.beforeBytes;
    after += rec.afterBytes;
    if (rec.downscaled) downscaledCount++;
  }
  const saved = Math.max(0, before - after);
  return {
    cachedUrlTextures: sharedUrlTextureCache.size,
    trackedTextures: trackedTextures.size,
    downscaledCount,
    estimatedVramBeforeBytes: before,
    estimatedVramAfterBytes: after,
    estimatedVramSavedBytes: saved,
    estimatedVramSavedMb: Number((saved / (1024 * 1024)).toFixed(2)),
  };
}

export function clearSharedOptimizedTextureCache(disposeTextures = false): void {
  if (disposeTextures) {
    for (const tex of sharedUrlTextureCache.values()) {
      tex.dispose();
    }
  }
  sharedUrlTextureCache.clear();
  inFlightTextureLoads.clear();
}

export function resetTextureOptimizerMetricsForTest(): void {
  trackedTextures.clear();
  sharedUrlTextureCache.clear();
  inFlightTextureLoads.clear();
}
