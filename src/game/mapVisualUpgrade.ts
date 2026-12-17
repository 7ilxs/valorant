import * as THREE from 'three';

export interface WorldBoxInput {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  minZ: number;
  maxZ: number;
  surf: 'floor' | 'wall' | 'trim' | 'cover' | 'wood' | 'elevated';
  rotY?: number;
}

export interface BiomePbrMaterialSet {
  floor: THREE.MeshStandardMaterial;
  wall: THREE.MeshStandardMaterial;
  solid: THREE.MeshStandardMaterial;
  trim: THREE.MeshStandardMaterial;
  cover: THREE.MeshStandardMaterial;
  radianite: THREE.MeshStandardMaterial;
  wood: THREE.MeshStandardMaterial;
  elevated: THREE.MeshStandardMaterial;
  accentGlow: THREE.MeshStandardMaterial;
  metal: THREE.MeshStandardMaterial;
  glass: THREE.MeshStandardMaterial;
  roof: THREE.MeshStandardMaterial;
  dispose: () => void;
}

interface BiomeSpec {
  floorKind: 'travertine' | 'cobble' | 'slate' | 'concrete' | 'steel' | 'sandstone' | 'azulejo';
  wallKind: 'stucco' | 'ashlar' | 'monastery' | 'tokyoConcrete' | 'shipyard' | 'sandstone' | 'basalt' | 'terracotta';
  floorHex: number;
  wallHex: number;
  trimHex: number;
  roofHex: number;
  coverHex: number;
  elevatedHex: number;
  accentHex: number;
  skyTopHex: number;
  skyMidHex: number;
  skyHorizonHex: number;
  sunHex: number;
  skylineStyle: 'venetian' | 'desert' | 'monastery' | 'tokyo' | 'arctic' | 'tropical' | 'temple' | 'sunset' | 'abyss' | 'castle' | 'alpine' | 'canyon' | 'underwater';
}

const BIOME_SPECS: Record<string, BiomeSpec> = {
  ascent: {
    floorKind: 'travertine',
    wallKind: 'stucco',
    floorHex: 0xd4c7b0,
    wallHex: 0xe7d7be,
    trimHex: 0x9b453a,
    roofHex: 0xb04e38,
    coverHex: 0x26384d,
    elevatedHex: 0xc2b39b,
    accentHex: 0x14b8a6,
    skyTopHex: 0x2270d6,
    skyMidHex: 0x62b4f6,
    skyHorizonHex: 0xd4ecff,
    sunHex: 0xfff3d4,
    skylineStyle: 'venetian',
  },
  bind: {
    floorKind: 'sandstone',
    wallKind: 'sandstone',
    floorHex: 0xd9bf94,
    wallHex: 0xe2c79d,
    trimHex: 0x92400e,
    roofHex: 0xb45309,
    coverHex: 0x1f364a,
    elevatedHex: 0xc2a174,
    accentHex: 0x06b6d4,
    skyTopHex: 0x206fd4,
    skyMidHex: 0x60b3f5,
    skyHorizonHex: 0xd8eeff,
    sunHex: 0xffe9be,
    skylineStyle: 'desert',
  },
  haven: {
    floorKind: 'slate',
    wallKind: 'monastery',
    floorHex: 0x9b9284,
    wallHex: 0xe5dac6,
    trimHex: 0x7f2d24,
    roofHex: 0x8f3428,
    coverHex: 0x2b3e50,
    elevatedHex: 0x8a8278,
    accentHex: 0xf59e0b,
    skyTopHex: 0x2472d6,
    skyMidHex: 0x64b5f5,
    skyHorizonHex: 0xd8edff,
    sunHex: 0xfff1cc,
    skylineStyle: 'monastery',
  },
  split: {
    floorKind: 'concrete',
    wallKind: 'tokyoConcrete',
    floorHex: 0x9aa3ad,
    wallHex: 0xdce2e8,
    trimHex: 0x334155,
    roofHex: 0x1e293b,
    coverHex: 0x1e293b,
    elevatedHex: 0x7c8794,
    accentHex: 0x22d3ee,
    skyTopHex: 0x216ed2,
    skyMidHex: 0x62b4f4,
    skyHorizonHex: 0xd5ecff,
    sunHex: 0xfff4e0,
    skylineStyle: 'tokyo',
  },
  icebox: {
    floorKind: 'steel',
    wallKind: 'shipyard',
    floorHex: 0x8fa0b2,
    wallHex: 0xc8d4e0,
    trimHex: 0xd97706,
    roofHex: 0x334155,
    coverHex: 0xeab308,
    elevatedHex: 0x6c7d91,
    accentHex: 0x38bdf8,
    skyTopHex: 0x2669bf,
    skyMidHex: 0x69afe8,
    skyHorizonHex: 0xd4eafc,
    sunHex: 0xe8f4ff,
    skylineStyle: 'arctic',
  },
  breeze: {
    floorKind: 'sandstone',
    wallKind: 'ashlar',
    floorHex: 0xdccaa8,
    wallHex: 0xe6d9c2,
    trimHex: 0x0f766e,
    roofHex: 0x9a4b35,
    coverHex: 0x264354,
    elevatedHex: 0xc7b593,
    accentHex: 0x2dd4bf,
    skyTopHex: 0x1c76dc,
    skyMidHex: 0x5ab4f6,
    skyHorizonHex: 0xd6f1ff,
    sunHex: 0xfff7dc,
    skylineStyle: 'tropical',
  },
  fracture: {
    floorKind: 'concrete',
    wallKind: 'sandstone',
    floorHex: 0xbba489,
    wallHex: 0xd4b692,
    trimHex: 0x475569,
    roofHex: 0x334155,
    coverHex: 0x1e3a4c,
    elevatedHex: 0x8f857b,
    accentHex: 0x10b981,
    skyTopHex: 0x2471d2,
    skyMidHex: 0x67b5f0,
    skyHorizonHex: 0xddecfa,
    sunHex: 0xffebd0,
    skylineStyle: 'canyon',
  },
  pearl: {
    floorKind: 'azulejo',
    wallKind: 'terracotta',
    floorHex: 0xa69d8e,
    wallHex: 0xdcc7ae,
    trimHex: 0x0369a1,
    roofHex: 0xb4523b,
    coverHex: 0x1e3b4e,
    elevatedHex: 0x8e8679,
    accentHex: 0x38bdf8,
    skyTopHex: 0x0f4978,
    skyMidHex: 0x1b74a8,
    skyHorizonHex: 0x56b9d6,
    sunHex: 0x9ee8ff,
    skylineStyle: 'underwater',
  },
  lotus: {
    floorKind: 'sandstone',
    wallKind: 'sandstone',
    floorHex: 0xb5a080,
    wallHex: 0xd8be94,
    trimHex: 0x92622b,
    roofHex: 0x7c5328,
    coverHex: 0x26453e,
    elevatedHex: 0x9e8968,
    accentHex: 0x2dd4bf,
    skyTopHex: 0x2473d4,
    skyMidHex: 0x66b6f2,
    skyHorizonHex: 0xd9ecfb,
    sunHex: 0xfff0c8,
    skylineStyle: 'temple',
  },
  sunset: {
    floorKind: 'concrete',
    wallKind: 'terracotta',
    floorHex: 0x9e958b,
    wallHex: 0xe0b596,
    trimHex: 0x9a3412,
    roofHex: 0x7c2d12,
    coverHex: 0x283548,
    elevatedHex: 0x887f76,
    accentHex: 0xfb923c,
    skyTopHex: 0x3c4d8a,
    skyMidHex: 0xb86f7c,
    skyHorizonHex: 0xf7b277,
    sunHex: 0xffd08a,
    skylineStyle: 'sunset',
  },
  abyss: {
    floorKind: 'slate',
    wallKind: 'basalt',
    floorHex: 0x5c6674,
    wallHex: 0x6f7b8a,
    trimHex: 0xb48632,
    roofHex: 0x263140,
    coverHex: 0x1e2b3a,
    elevatedHex: 0x4b5563,
    accentHex: 0x38bdf8,
    skyTopHex: 0x1a3054,
    skyMidHex: 0x355c8e,
    skyHorizonHex: 0x83b0d9,
    sunHex: 0xdbeafe,
    skylineStyle: 'abyss',
  },
  corrode: {
    floorKind: 'cobble',
    wallKind: 'ashlar',
    floorHex: 0x8e8b84,
    wallHex: 0xbcb6aa,
    trimHex: 0x5c5346,
    roofHex: 0x4a5568,
    coverHex: 0x2a3b4c,
    elevatedHex: 0x7d7a73,
    accentHex: 0x34d399,
    skyTopHex: 0x2673d0,
    skyMidHex: 0x6bb5ee,
    skyHorizonHex: 0xd7ecfb,
    sunHex: 0xfff2d8,
    skylineStyle: 'castle',
  },
  summit: {
    floorKind: 'slate',
    wallKind: 'ashlar',
    floorHex: 0x9ba3ab,
    wallHex: 0xd2d8de,
    trimHex: 0x475569,
    roofHex: 0x334155,
    coverHex: 0x23384d,
    elevatedHex: 0x7d8791,
    accentHex: 0x38bdf8,
    skyTopHex: 0x236fd0,
    skyMidHex: 0x65b4f2,
    skyHorizonHex: 0xdcf0ff,
    sunHex: 0xfff8e8,
    skylineStyle: 'alpine',
  },
};

export function getBiomeSpec(mapId: string): BiomeSpec {
  const key = (mapId || 'ascent').toLowerCase();
  return BIOME_SPECS[key] || BIOME_SPECS.ascent;
}

export interface ValorantLightingSpec {
  skyHex: number;
  fogHex: number;
  fogDensity: number;
  hemiSkyHex: number;
  hemiGroundHex: number;
  hemiIntensity: number;
  sunHex: number;
  sunIntensity: number;
  sunPos: [number, number, number];
  fillHex: number;
  fillIntensity: number;
  exposure: number;
}

export function getValorantLightingSpec(mapId: string): ValorantLightingSpec {
  // AimPro / VALORANT Enemy-Contrast Lighting Balance:
  // Even, crush-free Hemisphere ground bounce + soft directional sun + clear blue sky & thin fog
  // so agent silhouettes and Fresnel enemy outlines pop sharply across 5m–60m sightlines.
  const key = (mapId || 'ascent').toLowerCase();
  switch (key) {
    case 'bind':
      return {
        skyHex: 0x76bdf5,
        fogHex: 0xaad4f6,
        fogDensity: 0.0020,
        hemiSkyHex: 0xe4f3ff,
        hemiGroundHex: 0xa88f73,
        hemiIntensity: 1.02,
        sunHex: 0xfff0d4,
        sunIntensity: 1.66,
        sunPos: [44, 66, 26],
        fillHex: 0x8ad8fc,
        fillIntensity: 0.54,
        exposure: 1.07,
      };
    case 'haven':
      return {
        skyHex: 0x78bff6,
        fogHex: 0xaed6f5,
        fogDensity: 0.0021,
        hemiSkyHex: 0xe6f4ff,
        hemiGroundHex: 0x8b7e6e,
        hemiIntensity: 1.00,
        sunHex: 0xfff2d8,
        sunIntensity: 1.60,
        sunPos: [34, 58, 36],
        fillHex: 0x99ccff,
        fillIntensity: 0.54,
        exposure: 1.07,
      };
    case 'split':
      return {
        skyHex: 0x74bcf5,
        fogHex: 0xa8d2f4,
        fogDensity: 0.0020,
        hemiSkyHex: 0xe4f3ff,
        hemiGroundHex: 0x7d8694,
        hemiIntensity: 0.98,
        sunHex: 0xfff5e4,
        sunIntensity: 1.62,
        sunPos: [30, 68, 24],
        fillHex: 0x70cffc,
        fillIntensity: 0.58,
        exposure: 1.08,
      };
    case 'icebox':
      return {
        skyHex: 0x76b8f0,
        fogHex: 0xa8d0f2,
        fogDensity: 0.0024,
        hemiSkyHex: 0xe4f2ff,
        hemiGroundHex: 0x738496,
        hemiIntensity: 1.02,
        sunHex: 0xedf6ff,
        sunIntensity: 1.56,
        sunPos: [-32, 54, 38],
        fillHex: 0x78b8ff,
        fillIntensity: 0.60,
        exposure: 1.06,
      };
    case 'breeze':
      return {
        skyHex: 0x6ebcf7,
        fogHex: 0xa4d7fa,
        fogDensity: 0.0018,
        hemiSkyHex: 0xdcf0ff,
        hemiGroundHex: 0xb29d7b,
        hemiIntensity: 1.02,
        sunHex: 0xfff6dc,
        sunIntensity: 1.68,
        sunPos: [42, 70, 28],
        fillHex: 0x6ecbff,
        fillIntensity: 0.54,
        exposure: 1.08,
      };
    case 'fracture':
      return {
        skyHex: 0x78bef5,
        fogHex: 0xaed4f2,
        fogDensity: 0.0022,
        hemiSkyHex: 0xe2f1ff,
        hemiGroundHex: 0x9b7c64,
        hemiIntensity: 1.00,
        sunHex: 0xfff0d8,
        sunIntensity: 1.64,
        sunPos: [40, 62, -26],
        fillHex: 0x5ee0b2,
        fillIntensity: 0.52,
        exposure: 1.07,
      };
    case 'pearl':
      return {
        skyHex: 0x2f82ab,
        fogHex: 0x4b99bd,
        fogDensity: 0.0025,
        hemiSkyHex: 0x9ae2ff,
        hemiGroundHex: 0x786d64,
        hemiIntensity: 1.02,
        sunHex: 0xe6f9ff,
        sunIntensity: 1.58,
        sunPos: [26, 64, 32],
        fillHex: 0x42dcf0,
        fillIntensity: 0.62,
        exposure: 1.09,
      };
    case 'lotus':
      return {
        skyHex: 0x7bc2f2,
        fogHex: 0xb0d9f2,
        fogDensity: 0.0021,
        hemiSkyHex: 0xe2f5ee,
        hemiGroundHex: 0x967a67,
        hemiIntensity: 1.00,
        sunHex: 0xfff0d2,
        sunIntensity: 1.64,
        sunPos: [36, 60, 28],
        fillHex: 0x5ae0ce,
        fillIntensity: 0.54,
        exposure: 1.08,
      };
    case 'sunset':
      return {
        skyHex: 0xd8967d,
        fogHex: 0xe4a98c,
        fogDensity: 0.0022,
        hemiSkyHex: 0xffcfb4,
        hemiGroundHex: 0x7e5f68,
        hemiIntensity: 0.98,
        sunHex: 0xffca84,
        sunIntensity: 1.70,
        sunPos: [56, 36, 22],
        fillHex: 0xb8a0fc,
        fillIntensity: 0.58,
        exposure: 1.07,
      };
    case 'abyss':
      return {
        skyHex: 0x3b5c85,
        fogHex: 0x4b6e98,
        fogDensity: 0.0027,
        hemiSkyHex: 0xb2d5f8,
        hemiGroundHex: 0x47556b,
        hemiIntensity: 0.98,
        sunHex: 0xe2f1ff,
        sunIntensity: 1.58,
        sunPos: [-36, 56, 30],
        fillHex: 0x62cbff,
        fillIntensity: 0.62,
        exposure: 1.10,
      };
    case 'corrode':
      return {
        skyHex: 0x78bde8,
        fogHex: 0xaed4ec,
        fogDensity: 0.0022,
        hemiSkyHex: 0xe2f0fc,
        hemiGroundHex: 0x827b70,
        hemiIntensity: 1.00,
        sunHex: 0xfff2dc,
        sunIntensity: 1.60,
        sunPos: [32, 56, 34],
        fillHex: 0x82ecc2,
        fillIntensity: 0.54,
        exposure: 1.07,
      };
    case 'summit':
      return {
        skyHex: 0x74bcf2,
        fogHex: 0xaad5f6,
        fogDensity: 0.0020,
        hemiSkyHex: 0xe6f5ff,
        hemiGroundHex: 0x7c8a9e,
        hemiIntensity: 1.02,
        sunHex: 0xfff8ea,
        sunIntensity: 1.64,
        sunPos: [38, 64, 24],
        fillHex: 0x8ad8fc,
        fillIntensity: 0.56,
        exposure: 1.07,
      };
    default: // ascent (Bright AimPro clear-sky daylight calibrated for crisp enemy silhouettes)
      return {
        skyHex: 0x72bdf7,
        fogHex: 0xa6d4f8,
        fogDensity: 0.0019,
        hemiSkyHex: 0xe4f3ff,
        hemiGroundHex: 0x9b8672,
        hemiIntensity: 1.02,
        sunHex: 0xfff3da,
        sunIntensity: 1.64,
        sunPos: [38, 62, 30],
        fillHex: 0x9ad0ff,
        fillIntensity: 0.54,
        exposure: 1.08,
      };
  }
}

export type ValorantBaseTextureKey =
  | 'venetian_stucco'
  | 'sandstone_masonry'
  | 'courtyard_stone'
  | 'kingdom_concrete'
  | 'kingdom_metal'
  | 'temple_wood';

const VALORANT_TEXTURE_FILES: Record<ValorantBaseTextureKey, string> = {
  venetian_stucco: 'textures/maps/venetian_stucco.jpg',
  sandstone_masonry: 'textures/maps/sandstone_masonry.jpg',
  courtyard_stone: 'textures/maps/courtyard_stone.jpg',
  kingdom_concrete: 'textures/maps/kingdom_concrete.jpg',
  kingdom_metal: 'textures/maps/kingdom_metal.jpg',
  temple_wood: 'textures/maps/temple_wood.jpg',
};

const valorantImageCache = new Map<ValorantBaseTextureKey, HTMLImageElement>();
let valorantPreloadPromise: Promise<Map<ValorantBaseTextureKey, HTMLImageElement>> | null = null;

function resolvePublicTextureUrl(relPath: string): string {
  const rawBase =
    (typeof import.meta !== 'undefined' &&
      (import.meta as unknown as { env?: { BASE_URL?: string } }).env?.BASE_URL) ||
    '/';
  const base = rawBase.endsWith('/') ? rawBase : `${rawBase}/`;
  return `${base}${relPath.replace(/^\/+/, '')}`;
}

/**
 * Preloads all 6 authentic hand-painted 1024x1024 VALORANT architectural base textures
 * into browser memory so every map renders with crisp AAA textures from frame 1.
 */
export function preloadValorantBaseTextures(): Promise<Map<ValorantBaseTextureKey, HTMLImageElement>> {
  if (typeof window === 'undefined' || typeof Image === 'undefined') {
    return Promise.resolve(valorantImageCache);
  }
  if (valorantPreloadPromise) return valorantPreloadPromise;

  const entries = Object.entries(VALORANT_TEXTURE_FILES) as Array<[ValorantBaseTextureKey, string]>;
  valorantPreloadPromise = Promise.all(
    entries.map(
      ([key, relPath]) =>
        new Promise<void>((resolve) => {
          if (valorantImageCache.has(key)) {
            resolve();
            return;
          }
          const img = new Image();
          img.crossOrigin = 'anonymous';
          img.decoding = 'async';
          img.onload = () => {
            if (img.naturalWidth > 0 && img.naturalHeight > 0) {
              valorantImageCache.set(key, img);
            }
            resolve();
          };
          img.onerror = () => resolve();
          img.src = resolvePublicTextureUrl(relPath);
        })
    )
  ).then(() => valorantImageCache);

  return valorantPreloadPromise;
}

export function getLoadedValorantBaseImage(key: ValorantBaseTextureKey): HTMLImageElement | null {
  return valorantImageCache.get(key) ?? null;
}

function pickValorantBaseKeyForPattern(
  pattern: BiomeSpec['floorKind'] | BiomeSpec['wallKind'] | 'trim' | 'metal' | 'roof'
): ValorantBaseTextureKey {
  switch (pattern) {
    case 'stucco':
    case 'monastery':
    case 'terracotta':
      return 'venetian_stucco';
    case 'sandstone':
    case 'ashlar':
    case 'roof':
      return 'sandstone_masonry';
    case 'travertine':
    case 'cobble':
    case 'slate':
    case 'azulejo':
    case 'basalt':
      return 'courtyard_stone';
    case 'concrete':
    case 'tokyoConcrete':
      return 'kingdom_concrete';
    case 'steel':
    case 'shipyard':
    case 'metal':
      return 'kingdom_metal';
    case 'trim':
    default:
      return 'temple_wood';
  }
}

/**
 * Builds a crisp seamless biome-graded PBR triplet (sRGB albedo + Sobel tangent-space normalMap + roughnessMap)
 * directly from one of our 6 high-resolution hand-painted VALORANT architectural images.
 * Applies map-specific color grading, subtle architectural trim/azulejo/moss/frost/terracotta accents,
 * and a 10% edge crossfade so huge walls & floors tile with zero visible seams.
 */
function buildValorantPhotoGradedTriplet(
  img: HTMLImageElement,
  pattern: BiomeSpec['floorKind'] | BiomeSpec['wallKind'] | 'trim' | 'metal' | 'roof',
  targetHex: number,
  accentHex: number,
  maxAniso: number,
  size: number,
  mapId = 'ascent'
): {
  albedo: THREE.CanvasTexture;
  normalMap: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
} {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  // Draw the high-resolution hand-painted VALORANT texture
  ctx.drawImage(img, 0, 0, size, size);

  // Subtle seamless wrap blend across borders (6% feather) to eliminate any residual seam lines on long walls
  const border = Math.max(8, Math.round(size * 0.06));
  ctx.save();
  ctx.globalAlpha = 0.35;
  ctx.drawImage(img, 0, 0, border, img.naturalHeight, size - border, 0, border, size);
  ctx.drawImage(img, 0, 0, img.naturalWidth, border, 0, size - border, size, border);
  ctx.restore();

  // Compute average luminance & color of source image so biome tinting preserves full micro-detail
  const imgData = ctx.getImageData(0, 0, size, size);
  const data = imgData.data;
  let sumR = 0;
  let sumG = 0;
  let sumB = 0;
  const pxCount = size * size;
  for (let i = 0; i < data.length; i += 4) {
    sumR += data[i];
    sumG += data[i + 1];
    sumB += data[i + 2];
  }
  const avgR = Math.max(32, sumR / pxCount);
  const avgG = Math.max(32, sumG / pxCount);
  const avgB = Math.max(32, sumB / pxCount);

  const tgt = new THREE.Color(targetHex);
  const acc = new THREE.Color(accentHex);
  const tr = tgt.r * 255;
  const tg = tgt.g * 255;
  const tb = tgt.b * 255;

  // Blend strength: keep Ascent stucco / Bind sandstone / Split concrete / Icebox metal / Haven wood super faithful
  // while shifting hue cleanly for Pearl/Lotus/Sunset/Abyss/Breeze/Fracture/Corrode/Summit
  const mapKey = (mapId || 'ascent').toLowerCase();
  const gradeMix =
    pattern === 'metal' || pattern === 'shipyard' || pattern === 'steel'
      ? 0.42
      : pattern === 'trim'
      ? 0.52
      : mapKey === 'ascent' && (pattern === 'stucco' || pattern === 'travertine')
      ? 0.28
      : mapKey === 'bind' && pattern === 'sandstone'
      ? 0.34
      : mapKey === 'split' && (pattern === 'tokyoConcrete' || pattern === 'concrete')
      ? 0.36
      : 0.56;

  const gainR = THREE.MathUtils.lerp(1, THREE.MathUtils.clamp(tr / avgR, 0.42, 1.85), gradeMix);
  const gainG = THREE.MathUtils.lerp(1, THREE.MathUtils.clamp(tg / avgG, 0.42, 1.85), gradeMix);
  const gainB = THREE.MathUtils.lerp(1, THREE.MathUtils.clamp(tb / avgB, 0.42, 1.85), gradeMix);

  const contrast = pattern === 'metal' || pattern === 'shipyard' ? 1.08 : 1.05;
  for (let i = 0; i < data.length; i += 4) {
    let r = data[i] * gainR;
    let g = data[i + 1] * gainG;
    let b = data[i + 2] * gainB;
    // Gentle micro-contrast enhancement for crisp VALORANT silhouette readability
    r = (r - 128) * contrast + 128;
    g = (g - 128) * contrast + 128;
    b = (b - 128) * contrast + 128;
    data[i] = Math.max(14, Math.min(246, Math.round(r)));
    data[i + 1] = Math.max(14, Math.min(246, Math.round(g)));
    data[i + 2] = Math.max(14, Math.min(246, Math.round(b)));
  }
  ctx.putImageData(imgData, 0, 0);

  // Authentic VALORANT map-specific architectural surface inlays (subtle, high-craft, zero clutter)
  const accCss = `rgba(${Math.round(acc.r * 255)}, ${Math.round(acc.g * 255)}, ${Math.round(acc.b * 255)}, 0.42)`;
  if (pattern === 'azulejo' || (mapKey === 'pearl' && pattern === 'terracotta')) {
    // Lisbon Pearl blue-teal ceramic azulejo decorative dado band
    const bandY = Math.round(size * 0.72);
    const bandH = Math.round(size * 0.12);
    ctx.fillStyle = 'rgba(12, 74, 110, 0.58)';
    ctx.fillRect(0, bandY, size, bandH);
    ctx.strokeStyle = 'rgba(186, 230, 253, 0.55)';
    ctx.lineWidth = Math.max(1.5, size / 256);
    const tileStep = Math.max(16, Math.round(size / 12));
    for (let x = 0; x < size; x += tileStep) {
      ctx.strokeRect(x + 2, bandY + 2, tileStep - 4, bandH - 4);
      ctx.beginPath();
      ctx.moveTo(x + tileStep * 0.5, bandY + 4);
      ctx.lineTo(x + tileStep - 4, bandY + bandH * 0.5);
      ctx.lineTo(x + tileStep * 0.5, bandY + bandH - 4);
      ctx.lineTo(x + 4, bandY + bandH * 0.5);
      ctx.closePath();
      ctx.stroke();
    }
  } else if (pattern === 'tokyoConcrete' || (mapKey === 'abyss' && pattern === 'basalt')) {
    // Split Tokyo cyan architectural trim strip / Abyss bronze-gold architectural inlay
    const yBand = Math.round(size * 0.78);
    const hBand = Math.max(6, Math.round(size * 0.032));
    ctx.fillStyle = 'rgba(15, 23, 42, 0.55)';
    ctx.fillRect(0, yBand - 3, size, hBand + 6);
    ctx.fillStyle = accCss;
    ctx.fillRect(0, yBand, size, hBand);
  } else if (mapKey === 'lotus' && pattern === 'sandstone') {
    // Subtle tropical Western Ghats emerald moss along mortar seams
    const mossGrad = ctx.createLinearGradient(0, size * 0.78, 0, size);
    mossGrad.addColorStop(0, 'rgba(34, 84, 61, 0)');
    mossGrad.addColorStop(1, 'rgba(34, 96, 66, 0.34)');
    ctx.fillStyle = mossGrad;
    ctx.fillRect(0, size * 0.78, size, size * 0.22);
  } else if (mapKey === 'icebox' && (pattern === 'steel' || pattern === 'shipyard')) {
    // Subtle Arctic frost rime near upper/lower seams
    const frostGrad = ctx.createLinearGradient(0, 0, 0, size * 0.22);
    frostGrad.addColorStop(0, 'rgba(224, 242, 254, 0.28)');
    frostGrad.addColorStop(1, 'rgba(224, 242, 254, 0)');
    ctx.fillStyle = frostGrad;
    ctx.fillRect(0, 0, size, size * 0.22);
  } else if (pattern === 'roof') {
    // Subtle roof-tile horizontal shadow overlaps for authentic terracotta/slate depth
    const stepY = Math.max(16, Math.round(size / 10));
    for (let y = 0; y < size; y += stepY) {
      const rg = ctx.createLinearGradient(0, y, 0, y + stepY);
      rg.addColorStop(0, 'rgba(20, 10, 6, 0.34)');
      rg.addColorStop(0.25, 'rgba(20, 10, 6, 0.04)');
      rg.addColorStop(1, 'rgba(255, 245, 230, 0.06)');
      ctx.fillStyle = rg;
      ctx.fillRect(0, y, size, stepY);
    }
  }

  const baseRough =
    pattern === 'metal' || pattern === 'steel' || pattern === 'shipyard'
      ? 0.48
      : pattern === 'trim'
      ? 0.68
      : pattern === 'azulejo'
      ? 0.62
      : 0.82;
  const bumpStrength =
    pattern === 'metal' || pattern === 'steel' || pattern === 'shipyard' ? 2.6 : 3.2;

  const synthSize = Math.min(256, size);
  const synth = synthesizeNormalAndRoughnessFromImage(canvas, maxAniso, bumpStrength, baseRough, synthSize);
  const albedo = configurePbrTexture(canvas, maxAniso, true, 1, 1);

  return {
    albedo,
    normalMap: synth ? synth.normalMap : albedo,
    bumpMap: synth ? synth.bumpMap : albedo,
    roughnessMap: synth ? synth.roughnessMap : albedo,
  };
}

const GLB_FALLBACK_TRIPLET_CACHE = new Map<
  string,
  { albedo: THREE.CanvasTexture; normalMap: THREE.CanvasTexture; roughnessMap: THREE.CanvasTexture }
>();

/**
 * Builds a high-resolution VALORANT photo-PBR bundle specifically for untextured materials inside
 * real 3D .glb maps (drive_ascent.glb, drive_bind.glb) so all 177/130 untextured surfaces match
 * real VALORANT hand-painted architectural quality instead of flat procedural noise.
 */
export function buildValorantGlbFallbackTriplet(
  kind: 'concrete' | 'stone' | 'metal' | 'wood' | 'terracotta',
  mapId: string,
  maxAniso: number,
  isSoftwareGl: boolean
): { albedo: THREE.CanvasTexture; normalMap: THREE.CanvasTexture; roughnessMap: THREE.CanvasTexture } | null {
  if (typeof document === 'undefined') return null;
  const cacheKey = `${mapId}:${kind}:${isSoftwareGl ? 'sw' : 'hw'}`;
  const cached = GLB_FALLBACK_TRIPLET_CACHE.get(cacheKey);
  if (cached) {
    cached.albedo.needsUpdate = true;
    cached.normalMap.needsUpdate = true;
    cached.roughnessMap.needsUpdate = true;
    return cached;
  }

  const spec = getBiomeSpec(mapId);
  const size = isSoftwareGl ? 256 : 512;
  const keyMap: Record<typeof kind, { baseKey: ValorantBaseTextureKey; pattern: BiomeSpec['wallKind'] | BiomeSpec['floorKind'] | 'trim' | 'metal' | 'roof'; hex: number }> = {
    concrete: {
      baseKey: mapId === 'bind' ? 'sandstone_masonry' : mapId === 'ascent' ? 'venetian_stucco' : 'kingdom_concrete',
      pattern: mapId === 'bind' ? 'sandstone' : mapId === 'ascent' ? 'stucco' : 'concrete',
      hex: spec.wallHex,
    },
    stone: {
      baseKey: 'courtyard_stone',
      pattern: mapId === 'bind' ? 'sandstone' : 'travertine',
      hex: spec.floorHex,
    },
    metal: {
      baseKey: 'kingdom_metal',
      pattern: 'metal',
      hex: 0x5c6978,
    },
    wood: {
      baseKey: 'temple_wood',
      pattern: 'trim',
      hex: 0x8b6244,
    },
    terracotta: {
      baseKey: 'sandstone_masonry',
      pattern: 'roof',
      hex: spec.roofHex,
    },
  };
  const cfg = keyMap[kind];
  const img = getLoadedValorantBaseImage(cfg.baseKey);
  if (!img) return null;
  const triplet = buildValorantPhotoGradedTriplet(
    img,
    cfg.pattern,
    cfg.hex,
    spec.accentHex,
    maxAniso,
    size,
    mapId
  );
  triplet.albedo.repeat.set(2, 2);
  triplet.normalMap.repeat.set(2, 2);
  triplet.roughnessMap.repeat.set(2, 2);
  triplet.albedo.userData.sharedCache = true;
  triplet.normalMap.userData.sharedCache = true;
  triplet.roughnessMap.userData.sharedCache = true;
  GLB_FALLBACK_TRIPLET_CACHE.set(cacheKey, triplet);
  return triplet;
}

function hash2D(x: number, y: number, seed: number): number {
  const h = Math.sin(x * 127.1 + y * 311.7 + seed * 74.7) * 43758.5453123;
  return h - Math.floor(h);
}

function fbm2D(x: number, y: number, seed: number): number {
  let sum = 0;
  let amp = 0.5;
  let freq = 1;
  for (let o = 0; o < 3; o++) {
    const ix = Math.floor(x * freq);
    const iy = Math.floor(y * freq);
    const fx = x * freq - ix;
    const fy = y * freq - iy;
    const ux = fx * fx * (3 - 2 * fx);
    const uy = fy * fy * (3 - 2 * fy);
    const a = hash2D(ix, iy, seed + o * 17);
    const b = hash2D(ix + 1, iy, seed + o * 17);
    const c = hash2D(ix, iy + 1, seed + o * 17);
    const d = hash2D(ix + 1, iy + 1, seed + o * 17);
    const v = a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
    sum += v * amp;
    amp *= 0.5;
    freq *= 2;
  }
  return sum;
}

function configurePbrTexture(
  canvas: HTMLCanvasElement,
  maxAniso: number,
  isColor: boolean,
  repeatX = 1,
  repeatY = 1
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = Math.min(4, Math.max(1, maxAniso));
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Generates a tileable Sobel tangent-space NormalMap from a height Float32Array (0..1).
 */
export function buildNormalCanvasFromHeight(
  height: Float32Array,
  size: number,
  strength: number
): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const img = ctx.createImageData(size, size);

  for (let y = 0; y < size; y++) {
    const ym = (y - 1 + size) % size;
    const yp = (y + 1) % size;
    for (let x = 0; x < size; x++) {
      const xm = (x - 1 + size) % size;
      const xp = (x + 1) % size;
      // 3x3 Sobel filter for crisp bevel normals with minimal aliasing
      const tl = height[ym * size + xm];
      const t = height[ym * size + x];
      const tr = height[ym * size + xp];
      const l = height[y * size + xm];
      const r = height[y * size + xp];
      const bl = height[yp * size + xm];
      const b = height[yp * size + x];
      const br = height[yp * size + xp];

      const dX = (tr + 2 * r + br - (tl + 2 * l + bl)) * 0.25 * strength;
      const dY = (bl + 2 * b + br - (tl + 2 * t + tr)) * 0.25 * strength;
      const invLen = 1 / Math.sqrt(dX * dX + dY * dY + 1);
      const p = (y * size + x) * 4;
      img.data[p] = Math.round((-dX * invLen * 0.5 + 0.5) * 255);
      img.data[p + 1] = Math.round((-dY * invLen * 0.5 + 0.5) * 255);
      img.data[p + 2] = Math.round((invLen * 0.5 + 0.5) * 255);
      img.data[p + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  return canvas;
}

/**
 * Generates a Sobel tangent-space normalMap and calibrated roughnessMap directly from
 * any CanvasImageSource (used to give ALL embedded .glb albedo textures true 3D surface relief!).
 */
export function synthesizeNormalAndRoughnessFromImage(
  img: CanvasImageSource,
  maxAniso: number,
  bumpStrength = 2.4,
  baseRoughness = 0.78,
  targetSize = 256
): { normalMap: THREE.CanvasTexture; bumpMap: THREE.CanvasTexture; roughnessMap: THREE.CanvasTexture } | null {
  if (typeof document === 'undefined') return null;
  try {
    const srcCanvas = document.createElement('canvas');
    srcCanvas.width = targetSize;
    srcCanvas.height = targetSize;
    const srcCtx = srcCanvas.getContext('2d');
    if (!srcCtx) return null;
    srcCtx.drawImage(img, 0, 0, targetSize, targetSize);
    const data = srcCtx.getImageData(0, 0, targetSize, targetSize).data;

    const total = targetSize * targetSize;
    const height = new Float32Array(total);
    const roughCanvas = document.createElement('canvas');
    roughCanvas.width = targetSize;
    roughCanvas.height = targetSize;
    const rCtx = roughCanvas.getContext('2d')!;
    const rImg = rCtx.createImageData(targetSize, targetSize);

    const bumpCanvas = document.createElement('canvas');
    bumpCanvas.width = targetSize;
    bumpCanvas.height = targetSize;
    const bCtx = bumpCanvas.getContext('2d')!;
    const bImg = bCtx.createImageData(targetSize, targetSize);

    for (let i = 0; i < total; i++) {
      const p = i * 4;
      const lum = (data[p] * 0.299 + data[p + 1] * 0.587 + data[p + 2] * 0.114) / 255;
      height[i] = lum;
      // Dark crevices/grout are matte-rough; raised sunlit edges catch subtle specular highlights
      const rVal = THREE.MathUtils.clamp(baseRoughness + (0.55 - lum) * 0.28, 0.32, 0.96);
      const rByte = Math.round(rVal * 255);
      rImg.data[p] = rByte;
      rImg.data[p + 1] = rByte;
      rImg.data[p + 2] = rByte;
      rImg.data[p + 3] = 255;

      const bByte = Math.round(THREE.MathUtils.clamp(lum, 0, 1) * 255);
      bImg.data[p] = bByte;
      bImg.data[p + 1] = bByte;
      bImg.data[p + 2] = bByte;
      bImg.data[p + 3] = 255;
    }
    rCtx.putImageData(rImg, 0, 0);
    bCtx.putImageData(bImg, 0, 0);

    const normalCanvas = buildNormalCanvasFromHeight(height, targetSize, bumpStrength);
    return {
      normalMap: configurePbrTexture(normalCanvas, maxAniso, false, 1, 1),
      bumpMap: configurePbrTexture(bumpCanvas, maxAniso, false, 1, 1),
      roughnessMap: configurePbrTexture(roughCanvas, maxAniso, false, 1, 1),
    };
  } catch {
    return null;
  }
}

/**
 * Applies true 1:1 world-meter UVs to any BoxGeometry so textures NEVER stretch on long walls,
 * large floor slabs, stairs, or tall pillars.
 */
export function applyWorldScaleBoxUVs(
  geo: THREE.BoxGeometry,
  w: number,
  h: number,
  d: number,
  tileMeters = 3.2
): void {
  const uvAttr = geo.attributes.uv;
  const normAttr = geo.attributes.normal;
  if (!uvAttr || !normAttr) return;
  const safeTile = Math.max(0.4, tileMeters);
  for (let i = 0; i < uvAttr.count; i++) {
    const nx = Math.abs(normAttr.getX(i));
    const ny = Math.abs(normAttr.getY(i));
    const u = uvAttr.getX(i);
    const v = uvAttr.getY(i);
    if (ny > 0.5) {
      uvAttr.setXY(i, u * (w / safeTile), v * (d / safeTile));
    } else if (nx > 0.5) {
      uvAttr.setXY(i, u * (d / safeTile), v * (h / safeTile));
    } else {
      uvAttr.setXY(i, u * (w / safeTile), v * (h / safeTile));
    }
  }
  uvAttr.needsUpdate = true;
}

/**
 * Builds a high-detail 512x512 (or 256x256 on software GL) PBR surface triplet
 * (albedo sRGB + Sobel tangent-space normalMap + calibrated roughnessMap) for architectural surfaces.
 */
function buildDetailedArchitecturalTriplet(
  pattern: BiomeSpec['floorKind'] | BiomeSpec['wallKind'] | 'trim' | 'metal' | 'roof',
  baseHex: number,
  accentHex: number,
  maxAniso: number,
  size: number,
  seed: number
): {
  albedo: THREE.CanvasTexture;
  normalMap: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
} {
  const baseCol = new THREE.Color(baseHex);
  const accCol = new THREE.Color(accentHex);
  const br = baseCol.r * 255;
  const bg = baseCol.g * 255;
  const bb = baseCol.b * 255;
  const ar = accCol.r * 255;
  const ag = accCol.g * 255;
  const ab = accCol.b * 255;

  const total = size * size;
  const height = new Float32Array(total);
  const rough = new Float32Array(total);
  const albedoCanvas = document.createElement('canvas');
  albedoCanvas.width = size;
  albedoCanvas.height = size;
  const aCtx = albedoCanvas.getContext('2d')!;
  const aImg = aCtx.createImageData(size, size);

  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = size;
  roughCanvas.height = size;
  const rCtx = roughCanvas.getContext('2d')!;
  const rImg = rCtx.createImageData(size, size);

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = size;
  bumpCanvas.height = size;
  const bCtx = bumpCanvas.getContext('2d')!;
  const bImg = bCtx.createImageData(size, size);

  const scale = size / 512;

  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const idx = y * size + x;
      const p = idx * 4;

      const nMacro = fbm2D(u * 6, v * 6, seed);
      const nMed = fbm2D(u * 20, v * 20, seed + 5);
      const nFine = hash2D(x, y, seed + 11);

      let h = 0.56 + (nMacro - 0.5) * 0.16 + (nMed - 0.5) * 0.14 + (nFine - 0.5) * 0.06;
      let rVal = 0.82;
      let cr = br;
      let cg = bg;
      let cb = bb;
      let ao = 1.0;

      if (pattern === 'travertine' || pattern === 'sandstone') {
        // High-detail staggered limestone / sandstone flagstones with beveled mortar joints, micro pitting & wear
        const tileH = Math.max(16, Math.round(128 * scale));
        const tileW = Math.max(32, Math.round(256 * scale));
        const row = Math.floor(y / tileH);
        const ox = (row % 2) * (tileW >> 1);
        const lx = (x + ox) % tileW;
        const ly = y % tileH;
        const blockHash = hash2D(Math.floor((x + ox) / tileW), row, seed + 29);
        const tone = 0.89 + blockHash * 0.21;
        cr *= tone;
        cg *= tone * 0.99;
        cb *= tone * 0.96;
        const border = Math.max(2, Math.round(5 * scale));
        const bevel = Math.max(5, Math.round(12 * scale));
        const edgeDist = Math.min(lx, ly, tileW - 1 - lx, tileH - 1 - ly);
        if (edgeDist < border) {
          h = 0.09 + (nFine - 0.5) * 0.04;
          ao = 0.46;
          rVal = 0.97;
        } else if (edgeDist < bevel) {
          const t = (edgeDist - border) / Math.max(1, bevel - border);
          h = 0.42 + t * 0.26 + (nMed - 0.5) * 0.08;
          ao = 0.82 + t * 0.22;
          rVal = 0.72 + (1 - t) * 0.14;
        } else {
          // Travertine pores / sandstone mineral strata
          const strata = Math.sin(v * Math.PI * 18 + nMacro * 4.5) * 0.05;
          h = 0.64 + strata + (nMed - 0.5) * 0.14 + (nFine - 0.5) * 0.06;
          rVal = 0.74 + blockHash * 0.14 + (nMed - 0.5) * 0.1;
        }
      } else if (pattern === 'cobble' || pattern === 'ashlar') {
        // High-detail European cobblestone / chiseled ashlar masonry with rounded stone crowns & deep mortar troughs
        const tileH = Math.max(14, Math.round(64 * scale));
        const tileW = Math.max(24, Math.round(112 * scale));
        const row = Math.floor(y / tileH);
        const ox = (row % 2) * (tileW >> 1) + Math.round(hash2D(0, row, seed + 37) * tileW * 0.18);
        const lx = (x + ox) % tileW;
        const ly = y % tileH;
        const colIdx = Math.floor((x + ox) / tileW);
        const blockHash = hash2D(colIdx, row, seed + 41);
        const warmShift = (hash2D(colIdx, row, seed + 47) - 0.5) * 16;
        const tone = 0.82 + blockHash * 0.30;
        cr = cr * tone + warmShift;
        cg = cg * tone + warmShift * 0.65;
        cb = cb * tone * 0.97 - warmShift * 0.2;
        const fx = lx / tileW;
        const fy = ly / tileH;
        const dx = Math.min(fx, 1 - fx) * 2;
        const dy = Math.min(fy, 1 - fy) * 2;
        const mortarW = pattern === 'cobble' ? 0.14 : 0.09;
        const dome = Math.sin(Math.min(1, dx / 0.55) * Math.PI * 0.5) * Math.sin(Math.min(1, dy / 0.55) * Math.PI * 0.5);
        if (dx < mortarW || dy < mortarW) {
          h = 0.08 + nFine * 0.05;
          ao = 0.42;
          rVal = 0.98;
        } else {
          h = 0.36 + dome * 0.42 + (blockHash - 0.5) * 0.14 + (nMed - 0.5) * 0.18 + (nFine - 0.5) * 0.06;
          ao = 0.78 + dome * 0.26;
          rVal = 0.66 + (1 - dome) * 0.24 + (0.5 - nMed) * 0.12;
        }
      } else if (pattern === 'slate' || pattern === 'basalt') {
        // Dark honed slate / architectural volcanic tiles with gold/bronze inlay accents
        const step = Math.max(16, Math.round(128 * scale));
        const lx = x % step;
        const ly = y % step;
        const bHash = hash2D(Math.floor(x / step), Math.floor(y / step), seed + 51);
        const tone = 0.88 + bHash * 0.22;
        cr *= tone;
        cg *= tone;
        cb *= tone;
        const seam = Math.max(2, Math.round(4 * scale));
        if (lx < seam || ly < seam) {
          h = 0.14;
          ao = 0.52;
          rVal = 0.92;
        } else {
          h = 0.58 + (nMed - 0.5) * 0.16 + (nFine - 0.5) * 0.05;
          rVal = 0.62 + bHash * 0.16;
        }
        // Subtle architectural trim line near bottom on basalt walls
        if (pattern === 'basalt' && v > 0.78 && v < 0.82) {
          cr = ar * 0.75 + cr * 0.25;
          cg = ag * 0.75 + cg * 0.25;
          cb = ab * 0.75 + cb * 0.25;
          h += 0.16;
          rVal = 0.36;
        }
      } else if (pattern === 'azulejo') {
        // Portuguese Lisbon stone pavers with decorative azulejo ceramic accents
        const step = Math.max(16, Math.round(128 * scale));
        const lx = x % step;
        const ly = y % step;
        const fx = lx / step - 0.5;
        const fy = ly / step - 0.5;
        const diamond = Math.abs(fx) + Math.abs(fy);
        if (diamond < 0.22) {
          cr = cr * 0.45 + ar * 0.55;
          cg = cg * 0.45 + ag * 0.55;
          cb = cb * 0.45 + ab * 0.55;
          rVal = 0.38;
          h += 0.08;
        } else {
          rVal = 0.78;
        }
        if (lx < 3 || ly < 3) {
          h = 0.12;
          ao = 0.5;
          rVal = 0.95;
        }
      } else if (pattern === 'concrete' || pattern === 'tokyoConcrete') {
        // Architectural poured concrete panels with formwork tie holes & clean reveal channels
        const pw = Math.max(32, Math.round(256 * scale));
        const ph = Math.max(32, Math.round(170 * scale));
        const lx = x % pw;
        const ly = y % ph;
        const pHash = hash2D(Math.floor(x / pw), Math.floor(y / ph), seed + 67);
        const tone = 0.93 + pHash * 0.14;
        cr *= tone;
        cg *= tone;
        cb *= tone;
        if (lx < 3 || ly < 3) {
          h = 0.12;
          ao = 0.52;
          rVal = 0.94;
        } else {
          // Formwork tie-rod indents
          const dx1 = Math.min(Math.abs(lx - pw * 0.16), Math.abs(lx - pw * 0.84));
          const dy1 = Math.min(Math.abs(ly - ph * 0.22), Math.abs(ly - ph * 0.78));
          const tieDist = Math.hypot(dx1, dy1);
          if (tieDist < 4.5 * scale) {
            h = 0.1;
            ao = 0.42;
          }
          rVal = 0.72 + (nMed - 0.5) * 0.14;
        }
        if (pattern === 'tokyoConcrete' && v > 0.74 && v < 0.79) {
          cr = cr * 0.4 + ar * 0.6;
          cg = cg * 0.4 + ag * 0.6;
          cb = cb * 0.4 + ab * 0.6;
          h += 0.12;
          rVal = 0.42;
        }
      } else if (pattern === 'steel' || pattern === 'shipyard' || pattern === 'metal') {
        // Brushed industrial alloy panels with structural ribs, bolt seams & brushed grain
        const brush = hash2D(Math.floor(x / 10), y, seed + 83);
        h = 0.56 + (brush - 0.5) * 0.12;
        rVal = 0.42 + (brush - 0.5) * 0.12;
        const pw = Math.max(32, Math.round(128 * scale));
        const ph = Math.max(32, Math.round(128 * scale));
        const lx = x % pw;
        const ly = y % ph;
        if (lx < 3 || ly < 3) {
          h = 0.14;
          ao = 0.46;
          rVal = 0.78;
        } else if (pattern === 'shipyard' && (lx % Math.max(8, Math.round(24 * scale))) < Math.max(3, Math.round(7 * scale))) {
          h += 0.18;
          ao = 1.06;
          rVal = 0.36;
        }
      } else if (pattern === 'stucco' || pattern === 'monastery' || pattern === 'terracotta') {
        // High-detail Venetian stucco + exposed running-bond brick patches + dado molding + stone base plinth
        if (v < 0.72) {
          // Hand-troweled Mediterranean stucco with organic plaster sweeps & weathered exposed brick patches
          const patch = nMacro > 0.65 ? 1 : 0;
          if (patch) {
            const brickH = Math.max(8, Math.round(24 * scale));
            const brickW = Math.max(16, Math.round(54 * scale));
            const bRow = Math.floor(y / brickH);
            const bOx = (bRow % 2) * (brickW >> 1);
            const bLx = (x + bOx) % brickW;
            const bLy = y % brickH;
            const bCol = Math.floor((x + bOx) / brickW);
            const brickTone = 0.76 + hash2D(bCol, bRow, seed + 91) * 0.30;
            const mortar = Math.max(2, Math.round(3.5 * scale));
            if (bLx < mortar || bLy < mortar) {
              cr = cr * 0.55 + 64 * 0.45;
              cg = cg * 0.55 + 58 * 0.45;
              cb = cb * 0.55 + 52 * 0.45;
              h = 0.22;
              ao = 0.58;
              rVal = 0.96;
            } else {
              cr = (cr * 0.54 + 158 * 0.46) * brickTone;
              cg = (cg * 0.52 + 92 * 0.48) * brickTone;
              cb = (cb * 0.50 + 72 * 0.50) * brickTone;
              h = 0.44 + (nMed - 0.5) * 0.14 + (nFine - 0.5) * 0.05;
              ao = 0.88;
              rVal = 0.88 + (nFine - 0.5) * 0.08;
            }
          } else {
            const trowel = Math.sin(u * Math.PI * 10 + v * Math.PI * 6 + nMacro * 5.0) * 0.05;
            h = 0.66 + trowel + (nMacro - 0.5) * 0.14 + (nMed - 0.5) * 0.11 + (nFine - 0.5) * 0.05;
            rVal = 0.80 + (nMed - 0.5) * 0.12;
          }
          // Vertical architectural plaster panel groove
          if (Math.abs(u - 0.5) < 0.008 || u < 0.008 || u > 0.992) {
            h -= 0.22;
            ao = 0.70;
          }
        } else if (v < 0.77) {
          // Decorative accent wainscoting cornice strip with crisp underside shadow
          cr = ar * 0.62 + cr * 0.38;
          cg = ag * 0.62 + cg * 0.38;
          cb = ab * 0.62 + cb * 0.38;
          h = 0.86;
          ao = v > 0.755 ? 0.72 : 1.08;
          rVal = 0.56;
        } else {
          // Grounded stone masonry plinth at lower wall with subtle dampness & contact darkening
          const bh = Math.max(10, Math.round(36 * scale));
          const bw = Math.max(20, Math.round(80 * scale));
          const row = Math.floor(y / bh);
          const ox = (row % 2) * (bw >> 1);
          const lx = (x + ox) % bw;
          const ly = y % bh;
          const footDarken = 1.0 - Math.max(0, (v - 0.88) / 0.12) * 0.22;
          cr *= 0.62 * footDarken;
          cg *= 0.61 * footDarken;
          cb *= 0.60 * footDarken;
          if (lx < 3 || ly < 3) {
            h = 0.10;
            ao = 0.46;
            rVal = 0.97;
          } else {
            h = 0.54 + (nMed - 0.5) * 0.22;
            rVal = 0.88;
          }
        }
      } else if (pattern === 'roof') {
        // Overlapping terracotta / slate roof tiles
        const th = Math.max(12, Math.round(32 * scale));
        const tw = Math.max(12, Math.round(42 * scale));
        const row = Math.floor(y / th);
        const ox = (row % 2) * (tw >> 1);
        const lx = (x + ox) % tw;
        const ly = y % th;
        const arch = Math.sin((lx / tw) * Math.PI);
        const slope = ly / th;
        h = 0.35 + arch * 0.38 + slope * 0.2;
        ao = 0.78 + arch * 0.24 - (ly < 3 ? 0.3 : 0);
        rVal = 0.74 + (1 - arch) * 0.16;
      } else {
        // Carved architectural trim / timber beam
        const grain = Math.sin(v * Math.PI * 24 + nMacro * 3) * 0.1;
        h = 0.55 + grain + (nMed - 0.5) * 0.12;
        if (y % Math.max(16, Math.round(64 * scale)) < 3) {
          h = 0.16;
          ao = 0.58;
        }
        rVal = 0.62;
      }

      height[idx] = THREE.MathUtils.clamp(h, 0, 1);
      rough[idx] = THREE.MathUtils.clamp(rVal, 0.22, 0.98);

      const shade = ao * (0.86 + height[idx] * 0.24);
      aImg.data[p] = Math.min(248, Math.max(16, Math.round(cr * shade)));
      aImg.data[p + 1] = Math.min(248, Math.max(16, Math.round(cg * shade)));
      aImg.data[p + 2] = Math.min(248, Math.max(16, Math.round(cb * shade)));
      aImg.data[p + 3] = 255;

      const rByte = Math.round(rough[idx] * 255);
      rImg.data[p] = rByte;
      rImg.data[p + 1] = rByte;
      rImg.data[p + 2] = rByte;
      rImg.data[p + 3] = 255;

      const bByte = Math.round(height[idx] * 255);
      bImg.data[p] = bByte;
      bImg.data[p + 1] = bByte;
      bImg.data[p + 2] = bByte;
      bImg.data[p + 3] = 255;
    }
  }

  aCtx.putImageData(aImg, 0, 0);
  rCtx.putImageData(rImg, 0, 0);
  bCtx.putImageData(bImg, 0, 0);
  const bumpStrength = pattern === 'steel' || pattern === 'metal' ? 2.4 : 3.8;
  const normalCanvas = buildNormalCanvasFromHeight(height, size, bumpStrength);

  return {
    albedo: configurePbrTexture(albedoCanvas, maxAniso, true, 1, 1),
    normalMap: configurePbrTexture(normalCanvas, maxAniso, false, 1, 1),
    bumpMap: configurePbrTexture(bumpCanvas, maxAniso, false, 1, 1),
    roughnessMap: configurePbrTexture(roughCanvas, maxAniso, false, 1, 1),
  };
}

/**
 * Builds crisp 512px Kingdom Industries cargo crate & Radianite container PBR maps
 * (albedo + Sobel tangent-space normalMap + roughnessMap).
 */
function buildCratePbrTriplet(
  baseHex: number,
  accentHex: number,
  isRadianite: boolean,
  maxAniso: number,
  size: number
): { albedo: THREE.CanvasTexture; normalMap: THREE.CanvasTexture; roughnessMap: THREE.CanvasTexture } {
  const albedoCanvas = document.createElement('canvas');
  albedoCanvas.width = size;
  albedoCanvas.height = size;
  const ctx = albedoCanvas.getContext('2d')!;
  const s = size / 512;

  const base = new THREE.Color(isRadianite ? 0x0e4f48 : baseHex);
  const accent = new THREE.Color(isRadianite ? 0x2dd4bf : accentHex);
  const darkHex = `#${base.clone().multiplyScalar(0.55).getHexString()}`;
  const midHex = `#${base.getHexString()}`;
  const lightHex = `#${base.clone().lerp(new THREE.Color(0xffffff), 0.16).getHexString()}`;
  const accHex = `#${accent.getHexString()}`;

  ctx.fillStyle = darkHex;
  ctx.fillRect(0, 0, size, size);
  ctx.fillStyle = midHex;
  ctx.fillRect(28 * s, 28 * s, 456 * s, 456 * s);

  // Corrugated steel vertical ribs
  for (let rx = 44; rx <= 452; rx += 32) {
    ctx.fillStyle = lightHex;
    ctx.fillRect(rx * s, 38 * s, 14 * s, 436 * s);
    ctx.fillStyle = darkHex;
    ctx.fillRect((rx + 14) * s, 38 * s, 8 * s, 436 * s);
  }

  // Heavy diagonal structural reinforcement
  ctx.strokeStyle = darkHex;
  ctx.lineWidth = 22 * s;
  ctx.beginPath();
  ctx.moveTo(36 * s, 36 * s);
  ctx.lineTo(476 * s, 476 * s);
  ctx.moveTo(476 * s, 36 * s);
  ctx.lineTo(36 * s, 476 * s);
  ctx.stroke();

  ctx.strokeStyle = lightHex;
  ctx.lineWidth = 10 * s;
  ctx.beginPath();
  ctx.moveTo(36 * s, 36 * s);
  ctx.lineTo(476 * s, 476 * s);
  ctx.moveTo(476 * s, 36 * s);
  ctx.lineTo(36 * s, 476 * s);
  ctx.stroke();

  if (isRadianite) {
    // Glowing emerald Radianite core viewport & protective steel bars
    ctx.fillStyle = '#061a18';
    ctx.fillRect(178 * s, 68 * s, 156 * s, 376 * s);
    const g = ctx.createLinearGradient(196 * s, 0, 316 * s, 0);
    g.addColorStop(0, '#0d9488');
    g.addColorStop(0.5, '#99f6e4');
    g.addColorStop(1, '#0d9488');
    ctx.fillStyle = g;
    ctx.fillRect(202 * s, 86 * s, 108 * s, 340 * s);

    ctx.fillStyle = '#1e293b';
    for (let y = 114; y <= 394; y += 68) {
      ctx.fillRect(168 * s, y * s, 176 * s, 18 * s);
    }
  } else {
    // Center locking latch beam + glowing Kingdom accent stripe
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(32 * s, 214 * s, 448 * s, 84 * s);
    ctx.fillStyle = accHex;
    ctx.fillRect(58 * s, 244 * s, 396 * s, 22 * s);
  }

  // Heavy outer steel frame & industrial rivets
  ctx.strokeStyle = '#334155';
  ctx.lineWidth = 28 * s;
  ctx.strokeRect(14 * s, 14 * s, 484 * s, 484 * s);

  // Corner hazard chevrons
  ctx.fillStyle = '#f59e0b';
  ctx.fillRect(32 * s, 32 * s, 54 * s, 14 * s);
  ctx.fillRect(426 * s, 32 * s, 54 * s, 14 * s);
  ctx.fillRect(32 * s, 466 * s, 54 * s, 14 * s);
  ctx.fillRect(426 * s, 466 * s, 54 * s, 14 * s);

  for (let b = 52; b <= 460; b += 68) {
    for (const [bx, by] of [
      [b, 16],
      [b, 496],
      [16, b],
      [496, b],
    ]) {
      ctx.fillStyle = '#94a3b8';
      ctx.beginPath();
      ctx.arc(bx * s, by * s, 5 * s, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  const synth = synthesizeNormalAndRoughnessFromImage(albedoCanvas, maxAniso, 3.0, isRadianite ? 0.44 : 0.52, size);
  const albedo = configurePbrTexture(albedoCanvas, maxAniso, true, 1, 1);
  return {
    albedo,
    normalMap: synth ? synth.normalMap : albedo,
    roughnessMap: synth ? synth.roughnessMap : albedo,
  };
}

/**
 * Builds crisp 512px hardwood timber crate PBR maps (albedo + normalMap + roughnessMap).
 */
function buildWoodCratePbrTriplet(
  maxAniso: number,
  size: number
): { albedo: THREE.CanvasTexture; normalMap: THREE.CanvasTexture; roughnessMap: THREE.CanvasTexture } {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const s = size / 512;

  ctx.fillStyle = '#8b6140';
  ctx.fillRect(0, 0, size, size);

  for (let i = 0; i < 8; i++) {
    const py = i * 64 * s;
    ctx.fillStyle = i % 2 === 0 ? '#7c5335' : '#946846';
    ctx.fillRect(0, py, size, 61 * s);
    for (let g = 0; g < 16; g++) {
      const gy = py + (4 + ((g * 3.5) % 54)) * s;
      ctx.strokeStyle = g % 2 === 0 ? 'rgba(42,22,10,0.22)' : 'rgba(186,142,98,0.16)';
      ctx.lineWidth = (1.2 + (g % 3) * 0.7) * s;
      ctx.beginPath();
      ctx.moveTo(0, gy);
      ctx.bezierCurveTo(
        170 * s,
        gy + ((g % 5) - 2) * 3 * s,
        340 * s,
        gy - ((g % 4) - 1.5) * 3 * s,
        size,
        gy
      );
      ctx.stroke();
    }
    ctx.fillStyle = '#3b2212';
    ctx.fillRect(0, py + 60 * s, size, 4 * s);
  }

  // Timber frame & diagonal cross-brace
  ctx.strokeStyle = '#5c3a21';
  ctx.lineWidth = 34 * s;
  ctx.strokeRect(17 * s, 17 * s, 478 * s, 478 * s);
  ctx.strokeStyle = '#6b4528';
  ctx.lineWidth = 26 * s;
  ctx.beginPath();
  ctx.moveTo(34 * s, 34 * s);
  ctx.lineTo(478 * s, 478 * s);
  ctx.stroke();

  // Iron corner brackets
  ctx.fillStyle = '#27313d';
  for (const [cx, cy] of [
    [0, 0],
    [452, 0],
    [0, 452],
    [452, 452],
  ]) {
    ctx.fillRect(cx * s, cy * s, 60 * s, 18 * s);
    ctx.fillRect(cx * s, cy * s, 18 * s, 60 * s);
  }

  const synth = synthesizeNormalAndRoughnessFromImage(canvas, maxAniso, 3.2, 0.8, size);
  const albedo = configurePbrTexture(canvas, maxAniso, true, 1, 1);
  return {
    albedo,
    normalMap: synth ? synth.normalMap : albedo,
    roughnessMap: synth ? synth.roughnessMap : albedo,
  };
}

/**
 * Generates a full biome-tailored multi-channel PBR Material Set for ANY of the 13 VALORANT maps.
 */
export function buildBiomePbrMaterialSet(
  mapId: string,
  maxAniso: number,
  isSoftwareGl: boolean,
  paletteOverride?: Partial<{
    floorHex: number;
    wallHex: number;
    trimHex: number;
    coverHex: number;
    elevatedHex: number;
  }>
): BiomePbrMaterialSet {
  const spec = getBiomeSpec(mapId);
  const texSize = isSoftwareGl ? 256 : 512;
  const floorHex = paletteOverride?.floorHex ?? spec.floorHex;
  const wallHex = paletteOverride?.wallHex ?? spec.wallHex;
  const trimHex = paletteOverride?.trimHex ?? spec.trimHex;
  const coverHex = paletteOverride?.coverHex ?? spec.coverHex;
  const elevatedHex = paletteOverride?.elevatedHex ?? spec.elevatedHex;

  const textures: THREE.Texture[] = [];
  const materials: THREE.Material[] = [];
  let disposed = false;

  const track = <
    T extends {
      albedo: THREE.Texture;
      normalMap: THREE.Texture;
      bumpMap?: THREE.Texture;
      roughnessMap: THREE.Texture;
    },
  >(
    bundle: T
  ): T => {
    textures.push(bundle.albedo, bundle.normalMap, bundle.roughnessMap);
    if (bundle.bumpMap && bundle.bumpMap !== bundle.albedo) {
      textures.push(bundle.bumpMap);
    }
    return bundle;
  };

  // Use real high-resolution hand-painted VALORANT textures immediately if already preloaded;
  // otherwise initialize with procedural PBR and seamlessly hot-upgrade as soon as images decode!
  const buildOrPhotoTriplet = (
    pattern: BiomeSpec['floorKind'] | BiomeSpec['wallKind'] | 'trim' | 'metal' | 'roof',
    hex: number,
    accHex: number,
    size: number,
    seed: number
  ) => {
    const baseKey = pickValorantBaseKeyForPattern(pattern);
    const loadedImg = getLoadedValorantBaseImage(baseKey);
    if (loadedImg) {
      return track(
        buildValorantPhotoGradedTriplet(loadedImg, pattern, hex, accHex, maxAniso, size, mapId)
      );
    }
    return track(buildDetailedArchitecturalTriplet(pattern, hex, accHex, maxAniso, size, seed));
  };

  const elevPattern: BiomeSpec['floorKind'] =
    spec.floorKind === 'steel' ? 'steel' : 'slate';
  const floorMaps = buildOrPhotoTriplet(spec.floorKind, floorHex, spec.accentHex, texSize, 101);
  const wallMaps = buildOrPhotoTriplet(spec.wallKind, wallHex, trimHex, texSize, 207);
  const elevMaps = buildOrPhotoTriplet(elevPattern, elevatedHex, spec.accentHex, texSize, 313);
  const trimMaps = buildOrPhotoTriplet('trim', trimHex, spec.accentHex, Math.min(384, texSize), 419);
  const metalMaps = buildOrPhotoTriplet('metal', 0x4b5869, spec.accentHex, Math.min(384, texSize), 521);
  const roofMaps = buildOrPhotoTriplet('roof', spec.roofHex, trimHex, Math.min(384, texSize), 631);
  const crateMaps = track(buildCratePbrTriplet(coverHex, spec.accentHex, false, maxAniso, texSize));
  const radMaps = track(buildCratePbrTriplet(0x0f514b, 0x2dd4bf, true, maxAniso, texSize));
  const loadedWoodImg = getLoadedValorantBaseImage('temple_wood');
  const woodMaps = loadedWoodImg
    ? track(buildValorantPhotoGradedTriplet(loadedWoodImg, 'trim', 0x8e6340, spec.accentHex, maxAniso, texSize, mapId))
    : track(buildWoodCratePbrTriplet(maxAniso, texSize));

  const reg = (m: THREE.MeshStandardMaterial) => {
    materials.push(m);
    return m;
  };

  const floor = reg(
    new THREE.MeshStandardMaterial({
      map: floorMaps.albedo,
      normalMap: floorMaps.normalMap,
      normalScale: new THREE.Vector2(0.88, 0.88),
      bumpMap: floorMaps.bumpMap,
      bumpScale: 0.04,
      roughnessMap: floorMaps.roughnessMap,
      roughness: 0.92,
      metalness: spec.floorKind === 'steel' ? 0.28 : 0.04,
      envMapIntensity: 0.64,
    })
  );

  const wall = reg(
    new THREE.MeshStandardMaterial({
      map: wallMaps.albedo,
      normalMap: wallMaps.normalMap,
      normalScale: new THREE.Vector2(0.95, 0.95),
      bumpMap: wallMaps.bumpMap,
      bumpScale: 0.048,
      roughnessMap: wallMaps.roughnessMap,
      roughness: 0.9,
      metalness: spec.wallKind === 'shipyard' ? 0.28 : 0.04,
      envMapIntensity: 0.62,
    })
  );

  const solid = reg(
    new THREE.MeshStandardMaterial({
      color: 0xe8e4dc,
      map: wallMaps.albedo,
      normalMap: wallMaps.normalMap,
      normalScale: new THREE.Vector2(1.0, 1.0),
      bumpMap: wallMaps.bumpMap,
      bumpScale: 0.052,
      roughnessMap: wallMaps.roughnessMap,
      roughness: 0.92,
      metalness: spec.wallKind === 'shipyard' ? 0.3 : 0.06,
      envMapIntensity: 0.6,
    })
  );

  const trim = reg(
    new THREE.MeshStandardMaterial({
      map: trimMaps.albedo,
      normalMap: trimMaps.normalMap,
      normalScale: new THREE.Vector2(0.78, 0.78),
      bumpMap: trimMaps.bumpMap,
      bumpScale: 0.036,
      roughnessMap: trimMaps.roughnessMap,
      roughness: 0.76,
      metalness: 0.14,
      envMapIntensity: 0.72,
    })
  );

  const cover = reg(
    new THREE.MeshStandardMaterial({
      map: crateMaps.albedo,
      normalMap: crateMaps.normalMap,
      normalScale: new THREE.Vector2(1.05, 1.05),
      roughnessMap: crateMaps.roughnessMap,
      roughness: 0.56,
      metalness: 0.48,
      envMapIntensity: 0.84,
    })
  );

  const radianite = reg(
    new THREE.MeshStandardMaterial({
      map: radMaps.albedo,
      normalMap: radMaps.normalMap,
      normalScale: new THREE.Vector2(0.95, 0.95),
      roughnessMap: radMaps.roughnessMap,
      emissive: 0x065f46,
      emissiveIntensity: 0.35,
      roughness: 0.46,
      metalness: 0.46,
      envMapIntensity: 0.88,
    })
  );

  const wood = reg(
    new THREE.MeshStandardMaterial({
      map: woodMaps.albedo,
      normalMap: woodMaps.normalMap,
      normalScale: new THREE.Vector2(0.95, 0.95),
      roughnessMap: woodMaps.roughnessMap,
      roughness: 0.86,
      metalness: 0.04,
      envMapIntensity: 0.62,
    })
  );

  const elevated = reg(
    new THREE.MeshStandardMaterial({
      map: elevMaps.albedo,
      normalMap: elevMaps.normalMap,
      normalScale: new THREE.Vector2(0.88, 0.88),
      roughnessMap: elevMaps.roughnessMap,
      roughness: 0.86,
      metalness: spec.floorKind === 'steel' ? 0.28 : 0.1,
      envMapIntensity: 0.7,
    })
  );

  const accentGlow = reg(
    new THREE.MeshStandardMaterial({
      color: spec.accentHex,
      emissive: spec.accentHex,
      emissiveIntensity: 0.95,
      roughness: 0.24,
      metalness: 0.3,
    })
  );

  const metal = reg(
    new THREE.MeshStandardMaterial({
      map: metalMaps.albedo,
      normalMap: metalMaps.normalMap,
      normalScale: new THREE.Vector2(0.76, 0.76),
      roughnessMap: metalMaps.roughnessMap,
      roughness: 0.44,
      metalness: 0.68,
      envMapIntensity: 0.92,
    })
  );

  const glass = reg(
    new THREE.MeshStandardMaterial({
      color: 0x1e3a52,
      emissive: 0x0f273d,
      emissiveIntensity: 0.35,
      roughness: 0.18,
      metalness: 0.82,
      envMapIntensity: 1.15,
    })
  );

  const roof = reg(
    new THREE.MeshStandardMaterial({
      map: roofMaps.albedo,
      normalMap: roofMaps.normalMap,
      normalScale: new THREE.Vector2(1.05, 1.05),
      roughnessMap: roofMaps.roughnessMap,
      roughness: 0.8,
      metalness: 0.1,
      envMapIntensity: 0.68,
    })
  );

  if (!isSoftwareGl) {
    attachAimProSurfaceShader(floor, {
      pattern: 'tile',
      tileMeters: 1.35,
      patternBlend: 0.34,
      seamDarken: 0.16,
      rampStrength: 0.72,
    });
    attachAimProSurfaceShader(elevated, {
      pattern: 'tile',
      tileMeters: 1.2,
      patternBlend: 0.34,
      seamDarken: 0.16,
      rampStrength: 0.72,
    });
    attachAimProSurfaceShader(wall, {
      pattern: 'stone',
      tileMeters: 1.55,
      patternBlend: 0.32,
      seamDarken: 0.18,
      rampStrength: 0.76,
    });
    attachAimProSurfaceShader(solid, {
      pattern: 'stone',
      tileMeters: 1.55,
      patternBlend: 0.32,
      seamDarken: 0.18,
      rampStrength: 0.76,
    });
    attachAimProSurfaceShader(trim, {
      pattern: 'tile',
      tileMeters: 1.0,
      patternBlend: 0.2,
      seamDarken: 0.12,
      rampStrength: 0.68,
    });
    attachAimProSurfaceShader(cover, {
      pattern: 'tile',
      tileMeters: 0.9,
      patternBlend: 0.18,
      seamDarken: 0.12,
      rampStrength: 0.7,
    });
  }

  // If real high-res VALORANT textures weren't preloaded yet, fetch & hot-upgrade all materials seamlessly!
  const needsAsyncPhotoUpgrade =
    !getLoadedValorantBaseImage(pickValorantBaseKeyForPattern(spec.wallKind)) ||
    !getLoadedValorantBaseImage(pickValorantBaseKeyForPattern(spec.floorKind)) ||
    !getLoadedValorantBaseImage('temple_wood');

  if (needsAsyncPhotoUpgrade && typeof document !== 'undefined') {
    void preloadValorantBaseTextures().then(() => {
      if (disposed) return;
      const swapMat = (
        targetMats: THREE.MeshStandardMaterial[],
        pattern: BiomeSpec['floorKind'] | BiomeSpec['wallKind'] | 'trim' | 'metal' | 'roof',
        hex: number,
        accHex: number,
        size: number
      ) => {
        const img = getLoadedValorantBaseImage(pickValorantBaseKeyForPattern(pattern));
        if (!img) return;
        const upgraded = track(
          buildValorantPhotoGradedTriplet(img, pattern, hex, accHex, maxAniso, size, mapId)
        );
        for (const m of targetMats) {
          m.map = upgraded.albedo;
          m.normalMap = upgraded.normalMap;
          if ('bumpMap' in m) {
            m.bumpMap = upgraded.bumpMap;
          }
          m.roughnessMap = upgraded.roughnessMap;
          m.needsUpdate = true;
        }
      };
      swapMat([floor], spec.floorKind, floorHex, spec.accentHex, texSize);
      swapMat([wall, solid], spec.wallKind, wallHex, trimHex, texSize);
      swapMat([elevated], elevPattern, elevatedHex, spec.accentHex, texSize);
      swapMat([trim], 'trim', trimHex, spec.accentHex, Math.min(384, texSize));
      swapMat([metal], 'metal', 0x4b5869, spec.accentHex, Math.min(384, texSize));
      swapMat([roof], 'roof', spec.roofHex, trimHex, Math.min(384, texSize));
      swapMat([wood], 'trim', 0x8e6340, spec.accentHex, texSize);
    });
  }

  return {
    floor,
    wall,
    solid,
    trim,
    cover,
    radianite,
    wood,
    elevated,
    accentGlow,
    metal,
    glass,
    roof,
    dispose: () => {
      disposed = true;
      materials.forEach((m) => m.dispose());
      textures.forEach((t) => t.dispose());
    },
  };
}

/**
 * Builds a vivid 3D Atmospheric Sky Dome (gradient zenith -> horizon haze + glowing sun + stylized clouds)
 * that replaces flat monochrome backgrounds on EVERY map (Ascent, Bind, ValTrainer, Fracture, Pearl).
 * Strictly marked __isCollidable = false so it never affects collision or raycasting.
 */
export function createAtmosphericSkyDome(mapId: string, radius = 235): THREE.Mesh | null {
  if (typeof document === 'undefined') return null;
  const spec = getBiomeSpec(mapId);

  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 512;
  const ctx = c.getContext('2d')!;

  const topCol = `#${new THREE.Color(spec.skyTopHex).getHexString()}`;
  const midCol = `#${new THREE.Color(spec.skyMidHex).getHexString()}`;
  const horCol = `#${new THREE.Color(spec.skyHorizonHex).getHexString()}`;
  const sunCol = `#${new THREE.Color(spec.sunHex).getHexString()}`;

  const grad = ctx.createLinearGradient(0, 0, 0, 512);
  grad.addColorStop(0.0, topCol);
  grad.addColorStop(0.34, midCol);
  grad.addColorStop(0.54, horCol);
  grad.addColorStop(0.66, horCol);
  grad.addColorStop(1.0, midCol);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 1024, 512);

  // Soft glowing sun disc & crisp atmospheric corona (no murky overcast wash)
  const sunX = 280;
  const sunY = 162;
  const sunGlow = ctx.createRadialGradient(sunX, sunY, 5, sunX, sunY, 132);
  sunGlow.addColorStop(0, '#ffffff');
  sunGlow.addColorStop(0.16, sunCol);
  sunGlow.addColorStop(0.45, 'rgba(255, 248, 228, 0.22)');
  sunGlow.addColorStop(1, 'rgba(255, 248, 228, 0)');
  ctx.fillStyle = sunGlow;
  ctx.beginPath();
  ctx.arc(sunX, sunY, 132, 0, Math.PI * 2);
  ctx.fill();

  // Light wispy high-altitude AimPro clouds (keeps sky vivid blue and luminous)
  const cloudCount = spec.skylineStyle === 'underwater' ? 10 : 18;
  for (let i = 0; i < cloudCount; i++) {
    const cx = (i * 197 + 72) % 1024;
    const cy = 104 + ((i * 59) % 118);
    const rw = 48 + (i % 4) * 26;
    const rh = 11 + (i % 3) * 5;
    const cg = ctx.createRadialGradient(cx, cy, 4, cx, cy, rw);
    if (spec.skylineStyle === 'sunset') {
      cg.addColorStop(0, 'rgba(255, 222, 185, 0.42)');
      cg.addColorStop(0.55, 'rgba(240, 165, 145, 0.18)');
      cg.addColorStop(1, 'rgba(240, 165, 145, 0)');
    } else if (spec.skylineStyle === 'underwater') {
      cg.addColorStop(0, 'rgba(135, 228, 255, 0.22)');
      cg.addColorStop(1, 'rgba(135, 228, 255, 0)');
    } else {
      cg.addColorStop(0, 'rgba(255, 255, 255, 0.36)');
      cg.addColorStop(0.6, 'rgba(240, 249, 255, 0.14)');
      cg.addColorStop(1, 'rgba(240, 249, 255, 0)');
    }
    ctx.fillStyle = cg;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(1, rh / rw);
    ctx.beginPath();
    ctx.arc(0, 0, rw, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;

  const geo = new THREE.SphereGeometry(radius, 32, 20);
  const mat = new THREE.MeshBasicMaterial({
    map: tex,
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    toneMapped: false,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.name = 'SkyDome_Atmospheric';
  mesh.userData.__isCollidable = false;
  mesh.frustumCulled = false;
  mesh.renderOrder = -10;
  mesh.matrixAutoUpdate = false;
  mesh.updateMatrix();
  return mesh;
}

/**
 * Transforms plain architectural boxes into rich, multi-layered 3D architectural models
 * (base plinths, crown cornices, pilasters/columns, recessed windows, biome roofs, 3D Radianite/Kingdom crate frames,
 * platform edge coping, overhead beams, AND 360° distant architectural skyline buildings)
 * batched into InstancedMeshes for 60 FPS performance.
 * ALL decorative geometry is flagged __isCollidable = false so collision remains 100% clean.
 */
export function buildArchitectural3DDressing(
  boxes: WorldBoxInput[],
  mapId: string,
  mats: BiomePbrMaterialSet,
  isSoftwareGl: boolean,
  arenaBounds?: { minX: number; maxX: number; minZ: number; maxZ: number; floorY: number }
): THREE.Group {
  const spec = getBiomeSpec(mapId);
  const dressing = new THREE.Group();
  dressing.name = `Architectural3DDressing_${mapId}`;
  dressing.userData.__isCollidable = false;

  const trimMatrices: THREE.Matrix4[] = [];
  const metalMatrices: THREE.Matrix4[] = [];
  const wallDetailMatrices: THREE.Matrix4[] = [];
  const glassMatrices: THREE.Matrix4[] = [];
  const glowMatrices: THREE.Matrix4[] = [];
  const roofMatrices: THREE.Matrix4[] = [];
  const groundAoSkirtMatrices: THREE.Matrix4[] = [];
  const wallFootAoMatrices: THREE.Matrix4[] = [];

  const m4 = new THREE.Matrix4();
  const pos = new THREE.Vector3();
  const quat = new THREE.Quaternion();
  const scl = new THREE.Vector3();
  const yAxis = new THREE.Vector3(0, 1, 0);

  const pushBox = (
    list: THREE.Matrix4[],
    cx: number,
    cy: number,
    cz: number,
    sx: number,
    sy: number,
    sz: number,
    rotY = 0
  ) => {
    if (sx <= 0.02 || sy <= 0.02 || sz <= 0.02) return;
    pos.set(cx, cy, cz);
    quat.setFromAxisAngle(yAxis, rotY);
    scl.set(sx, sy, sz);
    m4.compose(pos, quat, scl);
    list.push(m4.clone());
  };

  for (let bi = 0; bi < boxes.length; bi++) {
    const b = boxes[bi];
    const w = Math.max(0.05, b.maxX - b.minX);
    const h = Math.max(0.05, b.maxY - b.minY);
    const d = Math.max(0.05, b.maxZ - b.minZ);
    const cx = (b.minX + b.maxX) * 0.5;
    const cz = (b.minZ + b.maxZ) * 0.5;
    const rotY = b.rotY ?? 0;

    // Ground-contact Ambient Occlusion dark skirt on floor-seated structures (eliminates floating box feel!)
    if (b.minY <= 0.08 && h >= 0.45 && (w >= 0.35 || d >= 0.35)) {
      pushBox(groundAoSkirtMatrices, cx, b.minY + 0.012, cz, w + 0.56, 0.018, d + 0.56, rotY);
      pushBox(wallFootAoMatrices, cx, b.minY + 0.14, cz, w + 0.19, 0.28, d + 0.19, rotY);
    }

    if (b.surf === 'wall') {
      // 1. Molded lower baseboard plinth + dark scuff kick-strip + projecting upper crown cornice ledge
      if (h >= 1.4) {
        pushBox(trimMatrices, cx, b.minY + 0.16, cz, w + 0.14, 0.32, d + 0.14, rotY);
        pushBox(metalMatrices, cx, b.minY + 0.045, cz, w + 0.17, 0.09, d + 0.17, rotY);
        pushBox(trimMatrices, cx, b.maxY + 0.11, cz, w + 0.24, 0.22, d + 0.24, rotY);
        // Secondary stepped fascia molding under crown cornice
        if (h >= 2.6) {
          pushBox(wallDetailMatrices, cx, b.maxY - 0.18, cz, w + 0.13, 0.18, d + 0.13, rotY);
        }
      }

      // 2. Corner pilasters/columns on EVERY wall (breaks box corners!) + intermediate bays on long facades
      const longAlongX = w >= d;
      const majorLen = longAlongX ? w : d;
      const minorLen = longAlongX ? d : w;

      if (h >= 1.8 && majorLen >= 1.6) {
        const bayCount =
          majorLen >= 3.8 ? Math.min(8, Math.max(2, Math.floor(majorLen / 4.2))) : 1;
        const cosR = Math.cos(rotY);
        const sinR = Math.sin(rotY);

        for (let k = 0; k <= bayCount; k++) {
          const offset = -majorLen * 0.5 + (k / bayCount) * majorLen;
          const lx = longAlongX ? offset : 0;
          const lz = longAlongX ? 0 : offset;
          const wx = cx + lx * cosR + lz * sinR;
          const wz = cz - lx * sinR + lz * cosR;
          const isCorner = k === 0 || k === bayCount;
          const colThick = isCorner ? 0.42 : 0.34;
          const pw = longAlongX ? colThick : minorLen + (isCorner ? 0.26 : 0.20);
          const pd = longAlongX ? minorLen + (isCorner ? 0.26 : 0.20) : colThick;
          // Pilaster shaft
          pushBox(wallDetailMatrices, wx, b.minY + h * 0.5, wz, pw, h, pd, rotY);
          // Pilaster capital & pedestal
          pushBox(trimMatrices, wx, b.maxY - 0.14, wz, pw + 0.12, 0.26, pd + 0.12, rotY);
          pushBox(trimMatrices, wx, b.minY + 0.2, wz, pw + 0.12, 0.4, pd + 0.12, rotY);
        }

        // Architectural framed upper windows & subtle glowing sconces between pilasters on tall buildings
        if (h >= 4.0 && minorLen >= 0.45 && majorLen >= 5.5) {
          for (let k = 0; k < bayCount; k++) {
            if ((k + bi) % 2 !== 0) continue;
            const offset = -majorLen * 0.5 + ((k + 0.5) / bayCount) * majorLen;
            const lx = longAlongX ? offset : 0;
            const lz = longAlongX ? 0 : offset;
            const wx = cx + lx * cosR + lz * sinR;
            const wz = cz - lx * sinR + lz * cosR;
            const winY = b.minY + Math.min(h - 1.15, Math.max(2.6, h * 0.62));

            // Window surround frame + recessed dark architectural glass pane
            const fw = longAlongX ? 1.45 : minorLen + 0.14;
            const fd = longAlongX ? minorLen + 0.14 : 1.45;
            pushBox(trimMatrices, wx, winY, wz, fw, 1.55, fd, rotY);

            const gw = longAlongX ? 1.12 : minorLen + 0.17;
            const gd = longAlongX ? minorLen + 0.17 : 1.12;
            pushBox(glassMatrices, wx, winY, wz, gw, 1.22, gd, rotY);

            // Subtle biome light fixture / neon accent bar beneath window or cornice
            if (k === 0 && bi % 3 === 0) {
              const sw = longAlongX ? 0.9 : minorLen + 0.2;
              const sd = longAlongX ? minorLen + 0.2 : 0.9;
              pushBox(glowMatrices, wx, winY - 0.92, wz, sw, 0.12, sd, rotY);
            }
          }
        }

        // Stepped architectural parapet / pitched roof cap on thick tall structures
        if (h >= 4.4 && minorLen >= 1.2) {
          pushBox(roofMatrices, cx, b.maxY + 0.45, cz, w - 0.18, 0.55, d - 0.18, rotY);
          if (minorLen >= 2.6) {
            pushBox(roofMatrices, cx, b.maxY + 0.92, cz, w * 0.78, 0.48, d * 0.78, rotY);
          }
        }
      }
    } else if (b.surf === 'cover') {
      // Full 3D Kingdom / Radianite Cargo Crate Frame Assembly (corner posts, top/bottom steel collars, glowing core strip)
      const cosR = Math.cos(rotY);
      const sinR = Math.sin(rotY);
      // Top & bottom structural collars
      pushBox(metalMatrices, cx, b.maxY - 0.08, cz, w + 0.08, 0.16, d + 0.08, rotY);
      pushBox(metalMatrices, cx, b.minY + 0.07, cz, w + 0.08, 0.14, d + 0.08, rotY);
      // 4 vertical steel corner angle-posts
      const hx = Math.max(0.05, w * 0.5 - 0.03);
      const hz = Math.max(0.05, d * 0.5 - 0.03);
      for (const [sx, sz] of [
        [-hx, -hz],
        [hx, -hz],
        [-hx, hz],
        [hx, hz],
      ]) {
        const wx = cx + sx * cosR + sz * sinR;
        const wz = cz - sx * sinR + sz * cosR;
        pushBox(metalMatrices, wx, b.minY + h * 0.5, wz, 0.14, h + 0.02, 0.14, rotY);
      }
      // Mid glowing Kingdom / Radianite indicator band
      pushBox(glowMatrices, cx, b.minY + h * 0.5, cz, w + 0.04, Math.min(0.14, h * 0.08), d + 0.04, rotY);
    } else if (b.surf === 'wood') {
      // Heavy timber corner posts & iron corner strap bands
      const cosR = Math.cos(rotY);
      const sinR = Math.sin(rotY);
      pushBox(trimMatrices, cx, b.maxY - 0.07, cz, w + 0.06, 0.14, d + 0.06, rotY);
      pushBox(trimMatrices, cx, b.minY + 0.07, cz, w + 0.06, 0.14, d + 0.06, rotY);
      pushBox(metalMatrices, cx, b.minY + h * 0.5, cz, w + 0.04, 0.08, d + 0.04, rotY);
      const hx = Math.max(0.05, w * 0.5 - 0.02);
      const hz = Math.max(0.05, d * 0.5 - 0.02);
      for (const [sx, sz] of [
        [-hx, -hz],
        [hx, -hz],
        [-hx, hz],
        [hx, hz],
      ]) {
        const wx = cx + sx * cosR + sz * sinR;
        const wz = cz - sx * sinR + sz * cosR;
        pushBox(trimMatrices, wx, b.minY + h * 0.5, wz, 0.11, h + 0.01, 0.11, rotY);
      }
    } else if (b.surf === 'elevated') {
      // Beveled steel/stone edge coping lip around elevated walkways & Heaven decks
      pushBox(metalMatrices, cx, b.maxY - 0.06, cz, w + 0.12, 0.13, d + 0.12, rotY);
      if (h >= 1.2) {
        pushBox(trimMatrices, cx, b.minY + 0.16, cz, w + 0.14, 0.32, d + 0.14, rotY);
      }
    }
  }

  // 360° Surrounding Architectural Skyline Towers & Biome Landmarks (non-collidable vista)
  const minX = arenaBounds?.minX ?? -38;
  const maxX = arenaBounds?.maxX ?? 38;
  const minZ = arenaBounds?.minZ ?? -32;
  const maxZ = arenaBounds?.maxZ ?? 32;
  const floorY = arenaBounds?.floorY ?? 0;
  const centerX = (minX + maxX) * 0.5;
  const centerZ = (minZ + maxZ) * 0.5;
  const radX = Math.max(36, (maxX - minX) * 0.5 + 18);
  const radZ = Math.max(36, (maxZ - minZ) * 0.5 + 18);

  const towerCount = 22;
  for (let i = 0; i < towerCount; i++) {
    const ang = (i / towerCount) * Math.PI * 2 + 0.14;
    const distMult = 1.08 + (i % 3) * 0.24;
    const tx = centerX + Math.cos(ang) * radX * distMult;
    const tz = centerZ + Math.sin(ang) * radZ * distMult;
    const tw = 9 + (i % 4) * 3.5;
    const td = 8 + ((i + 2) % 3) * 3.5;
    const th =
      spec.skylineStyle === 'tokyo' || spec.skylineStyle === 'sunset'
        ? 22 + (i % 5) * 9
        : spec.skylineStyle === 'abyss'
        ? 18 + (i % 4) * 10
        : 13 + (i % 4) * 6.5;
    const rot = -ang + Math.PI * 0.5;
    const baseY = spec.skylineStyle === 'abyss' ? floorY - 14 : floorY - 2;

    // Main tiered building mass
    pushBox(wallDetailMatrices, tx, baseY + th * 0.5, tz, tw, th, td, rot);
    // Upper recessed setback tier
    pushBox(wallDetailMatrices, tx, baseY + th + th * 0.16, tz, tw * 0.72, th * 0.32, td * 0.72, rot);
    // Cornice collar & sloped/stepped roof crown
    pushBox(trimMatrices, tx, baseY + th, tz, tw + 0.8, 0.75, td + 0.8, rot);
    pushBox(roofMatrices, tx, baseY + th + th * 0.34, tz, tw * 0.78, 1.3, td * 0.78, rot);

    // Architectural window bands on skyline towers
    const bandCount = Math.min(4, Math.max(2, Math.floor(th / 7)));
    for (let b = 0; b < bandCount; b++) {
      const by = baseY + 5 + b * 6.2;
      if (by > baseY + th - 2) break;
      pushBox(glassMatrices, tx, by, tz, tw + 0.16, 1.4, td + 0.16, rot);
    }

    // Glowing architectural strips for futuristic/dusk/underwater/abyss biomes
    if (
      spec.skylineStyle === 'tokyo' ||
      spec.skylineStyle === 'sunset' ||
      spec.skylineStyle === 'underwater' ||
      spec.skylineStyle === 'abyss' ||
      i % 4 === 0
    ) {
      pushBox(glowMatrices, tx, baseY + th * 0.78, tz, tw + 0.36, 0.45, td + 0.36, rot);
    }
  }

  // Build compact InstancedMesh batches (~8 draw calls for hundreds of 3D architectural details + AO skirts!)
  const unitBoxGeo = new THREE.BoxGeometry(1, 1, 1);

  const emitBatch = (
    name: string,
    matrices: THREE.Matrix4[],
    mat: THREE.Material,
    castShadow: boolean,
    receiveShadow = true
  ) => {
    if (matrices.length === 0) return;
    const im = new THREE.InstancedMesh(unitBoxGeo, mat, matrices.length);
    im.name = name;
    for (let i = 0; i < matrices.length; i++) {
      im.setMatrixAt(i, matrices[i]);
    }
    im.instanceMatrix.needsUpdate = true;
    im.computeBoundingSphere();
    im.userData.__isCollidable = false;
    im.castShadow = !isSoftwareGl && castShadow;
    im.receiveShadow = !isSoftwareGl && receiveShadow;
    im.matrixAutoUpdate = false;
    im.updateMatrix();
    dressing.add(im);
  };

  const groundAoSkirtMat = new THREE.MeshBasicMaterial({
    color: 0x060910,
    transparent: true,
    opacity: 0.32,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });
  const wallFootAoMat = new THREE.MeshBasicMaterial({
    color: 0x080c14,
    transparent: true,
    opacity: 0.22,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });

  emitBatch('ArchTrimBatch', trimMatrices, mats.trim, true);
  emitBatch('ArchMetalBatch', metalMatrices, mats.metal, true);
  emitBatch('ArchFacadeDetailBatch', wallDetailMatrices, mats.solid, true);
  emitBatch('ArchWindowGlassBatch', glassMatrices, mats.glass, false);
  emitBatch('ArchGlowBatch', glowMatrices, mats.accentGlow, false);
  emitBatch('ArchRoofBatch', roofMatrices, mats.roof, true);
  emitBatch('ArchGroundAoSkirtBatch', groundAoSkirtMatrices, groundAoSkirtMat, false, false);
  emitBatch('ArchWallFootAoBatch', wallFootAoMatrices, wallFootAoMat, false, false);

  // Add biome-specific iconic overhead & perimeter 3D structures (non-collidable)
  if (spec.skylineStyle === 'underwater') {
    const domeRibGeo = new THREE.TorusGeometry(Math.max(radX, radZ) * 0.92, 0.65, 10, 40, Math.PI);
    for (const rz of [-18, 0, 18]) {
      const rib = new THREE.Mesh(domeRibGeo, mats.accentGlow);
      rib.position.set(centerX, floorY, centerZ + rz);
      rib.userData.__isCollidable = false;
      rib.matrixAutoUpdate = false;
      rib.updateMatrix();
      dressing.add(rib);
    }
  } else if (spec.skylineStyle === 'alpine' || spec.skylineStyle === 'arctic' || spec.skylineStyle === 'canyon') {
    const peakGeo = new THREE.ConeGeometry(24, 52, 6);
    const peakMat = spec.skylineStyle === 'canyon' ? mats.roof : mats.solid;
    for (let i = 0; i < 10; i++) {
      const ang = (i / 10) * Math.PI * 2 + 0.3;
      const peak = new THREE.Mesh(peakGeo, peakMat);
      const dist = Math.max(radX, radZ) * 1.85;
      peak.position.set(centerX + Math.cos(ang) * dist, floorY + 18 + (i % 3) * 8, centerZ + Math.sin(ang) * dist);
      peak.scale.set(1 + (i % 3) * 0.35, 0.8 + (i % 4) * 0.25, 1 + ((i + 1) % 3) * 0.3);
      peak.rotation.y = i * 1.1;
      peak.userData.__isCollidable = false;
      peak.matrixAutoUpdate = false;
      peak.updateMatrix();
      dressing.add(peak);
    }
  } else if (spec.skylineStyle === 'tropical' || spec.skylineStyle === 'sunset' || spec.skylineStyle === 'temple') {
    // Stylized 3D Palm / Temple Canopy Trees surrounding Breeze, Sunset & Lotus
    const trunkGeo = new THREE.CylinderGeometry(0.28, 0.46, 9.5, 7);
    const frondGeo = new THREE.ConeGeometry(3.4, 2.2, 7);
    const foliageMat = new THREE.MeshStandardMaterial({
      color: spec.skylineStyle === 'temple' ? 0x2d6a4f : 0x3b7a57,
      roughness: 0.88,
      metalness: 0.04,
    });
    for (let i = 0; i < 12; i++) {
      const ang = (i / 12) * Math.PI * 2 + 0.25;
      const dist = Math.max(radX, radZ) * (1.06 + (i % 2) * 0.14);
      const px = centerX + Math.cos(ang) * dist;
      const pz = centerZ + Math.sin(ang) * dist;
      const trunk = new THREE.Mesh(trunkGeo, mats.wood);
      trunk.position.set(px, floorY + 4.6, pz);
      trunk.rotation.z = Math.sin(i * 1.7) * 0.12;
      trunk.userData.__isCollidable = false;
      trunk.matrixAutoUpdate = false;
      trunk.updateMatrix();
      const crown = new THREE.Mesh(frondGeo, foliageMat);
      crown.position.set(px, floorY + 9.4, pz);
      crown.rotation.y = i * 0.8;
      crown.userData.__isCollidable = false;
      crown.matrixAutoUpdate = false;
      crown.updateMatrix();
      dressing.add(trunk, crown);
    }
  } else if (spec.skylineStyle === 'monastery' || spec.skylineStyle === 'venetian') {
    // Ornate pitched roof eaves & distant bell/pagoda spire silhouettes (Haven / Ascent)
    const spireGeo = new THREE.ConeGeometry(4.5, 14, 4);
    for (let i = 0; i < 6; i++) {
      const ang = (i / 6) * Math.PI * 2 + 0.45;
      const dist = Math.max(radX, radZ) * 1.32;
      const spire = new THREE.Mesh(spireGeo, mats.roof);
      spire.position.set(centerX + Math.cos(ang) * dist, floorY + 24 + (i % 3) * 4, centerZ + Math.sin(ang) * dist);
      spire.rotation.y = Math.PI * 0.25;
      spire.userData.__isCollidable = false;
      spire.matrixAutoUpdate = false;
      spire.updateMatrix();
      dressing.add(spire);
    }
  } else if (spec.skylineStyle === 'tokyo') {
    // Split Tokyo cherry-blossom accent canopies & corporate skyscraper spires
    const blossomGeo = new THREE.DodecahedronGeometry(3.1, 1);
    const blossomMat = new THREE.MeshStandardMaterial({
      color: 0xf4a8c4,
      emissive: 0x701a4a,
      emissiveIntensity: 0.14,
      roughness: 0.85,
    });
    for (let i = 0; i < 8; i++) {
      const ang = (i / 8) * Math.PI * 2 + 0.2;
      const dist = Math.max(radX, radZ) * 1.04;
      const crown = new THREE.Mesh(blossomGeo, blossomMat);
      crown.position.set(centerX + Math.cos(ang) * dist, floorY + 6.5 + (i % 3) * 1.8, centerZ + Math.sin(ang) * dist);
      crown.userData.__isCollidable = false;
      crown.matrixAutoUpdate = false;
      crown.updateMatrix();
      dressing.add(crown);
    }
  }

  dressing.updateMatrixWorld(true);
  return dressing;
}

/**
 * AimPro AL_GAME_RAMP (32-step stylized contrast ramp from https://aimpro.world/aim)
 * Produces crisp readable light/shadow separation across architectural blocks & characters.
 */
export const AIMPRO_GAME_RAMP_GLSL = `
float alGameRamp(float x) {
  float k = clamp(x, 0.0, 1.0) * 31.0;
  int idx = int(floor(k));
  float f = fract(k);
  const float r[32] = float[32](
    0.302, 0.314, 0.329, 0.349, 0.373, 0.400, 0.427, 0.459,
    0.494, 0.529, 0.569, 0.608, 0.647, 0.686, 0.725, 0.765,
    0.800, 0.835, 0.867, 0.894, 0.922, 0.945, 0.965, 0.980,
    0.988, 0.992, 0.996, 1.000, 1.000, 1.000, 1.000, 1.000
  );
  int i0 = clamp(idx, 0, 31);
  int i1 = clamp(idx + 1, 0, 31);
  return mix(r[i0], r[i1], f);
}
`;

/** Standing VALORANT/AimPro head-center elevation above floor in meters */
export const AIMPRO_HEAD_LEVEL_HEIGHT_M = 1.58;

/**
 * Shared reactive shader uniforms for AimPro's world-space visual training guides:
 * - Cyan horizontal head-level wall guide line (at floorY + 1.58m on vertical walls)
 * - Tactical 1m/4m ground grid projected onto horizontal floors & elevated platforms
 */
export const AIMPRO_VISUAL_GUIDE_UNIFORMS = {
  uRpHeadLineEnabled: { value: 0.0 },
  uRpGroundGridEnabled: { value: 0.0 },
  uRpFloorY: { value: 0.0 },
  uRpHeadLineOffset: { value: AIMPRO_HEAD_LEVEL_HEIGHT_M },
};

export function setAimProVisualGuides(opts: {
  headLevelGuideLines?: boolean;
  groundGridOverlay?: boolean;
  floorY?: number;
}): void {
  if (typeof opts.headLevelGuideLines === 'boolean') {
    AIMPRO_VISUAL_GUIDE_UNIFORMS.uRpHeadLineEnabled.value = opts.headLevelGuideLines ? 1.0 : 0.0;
  }
  if (typeof opts.groundGridOverlay === 'boolean') {
    AIMPRO_VISUAL_GUIDE_UNIFORMS.uRpGroundGridEnabled.value = opts.groundGridOverlay ? 1.0 : 0.0;
  }
  if (typeof opts.floorY === 'number' && Number.isFinite(opts.floorY)) {
    AIMPRO_VISUAL_GUIDE_UNIFORMS.uRpFloorY.value = opts.floorY;
  }
}

const AIMPRO_WORLD_GUIDES_GLSL = `
uniform float uRpHeadLineEnabled;
uniform float uRpGroundGridEnabled;
uniform float uRpFloorY;
uniform float uRpHeadLineOffset;
`;

const AIMPRO_WORLD_GUIDES_EMISSIVE_GLSL = `
{
  // 1) World-space Cyan Head-Level Horizontal Guide Line on vertical walls (floorY + 1.58m)
  if (uRpHeadLineEnabled > 0.5) {
    float alVertWall = smoothstep(0.42, 0.16, abs(vAlWorldNormal.y));
    if (alVertWall > 0.01) {
      float alRelY = vAlSurfacePos.y - (uRpFloorY + uRpHeadLineOffset);
      float alFwY = max(fwidth(vAlSurfacePos.y), 0.008);
      float alCore = 1.0 - smoothstep(0.016, 0.016 + alFwY * 1.4, abs(alRelY));
      float alHalo = 1.0 - smoothstep(0.025, 0.075 + alFwY * 1.6, abs(alRelY));
      // Subtle 2m horizontal tick hash along the head-level line
      float alHorizCoord = abs(vAlWorldNormal.x) > abs(vAlWorldNormal.z) ? vAlSurfacePos.z : vAlSurfacePos.x;
      float alTickDist = abs(fract(alHorizCoord * 0.5 + 0.5) - 0.5) * 2.0;
      float alTick = (1.0 - smoothstep(0.014, 0.028, alTickDist)) * (1.0 - smoothstep(0.065, 0.085, abs(alRelY)));
      float alGuideAlpha = clamp(alCore * 0.96 + alHalo * 0.28 + alTick * 0.45, 0.0, 1.0) * alVertWall;
      totalEmissiveRadiance += vec3(0.08, 0.94, 1.0) * alGuideAlpha * 1.35;
    }
  }
  // 2) World-space Tactical Floor Grid (1m minor + 4m cyan-tinted major lines)
  if (uRpGroundGridEnabled > 0.5) {
    float alHorizFloor = smoothstep(0.68, 0.88, vAlWorldNormal.y);
    if (alHorizFloor > 0.01) {
      vec2 alGp = vAlSurfacePos.xz;
      vec2 alFw = max(fwidth(alGp), vec2(0.012));
      vec2 alG1 = abs(fract(alGp - 0.5) - 0.5) / alFw;
      float alMinor = 1.0 - min(min(alG1.x, alG1.y), 1.0);
      vec2 alG4 = abs(fract(alGp * 0.25 - 0.5) - 0.5) / (alFw * 0.25);
      float alMajor = 1.0 - min(min(alG4.x, alG4.y), 1.0);
      float alDistFade = 1.0 - smoothstep(32.0, 68.0, length(vViewPosition));
      vec3 alGridCol = mix(vec3(0.62, 0.78, 0.88) * 0.34, vec3(0.12, 0.90, 0.98) * 0.85, alMajor);
      float alGridMask = max(alMinor * 0.42, alMajor * 0.88) * alHorizFloor * alDistFade;
      totalEmissiveRadiance += alGridCol * alGridMask;
    }
  }
}
`;

export interface AimProSurfaceShaderOptions {
  pattern: 'tile' | 'stone';
  tileMeters?: number;
  patternBlend?: number;
  seamDarken?: number;
  rampStrength?: number;
}

/**
 * Attaches AimPro's anti-aliased screen-derivative world-space triplanar architectural shader
 * (`tile` tactical concrete slab seams or `stone` Voronoi ashlar masonry) + stylized contrast ramp
 * + ground-contact ambient occlusion band + live toggleable cyan head-level guide & ground grid
 * onto a MeshStandardMaterial while preserving base albedo/normal maps and InstancedMesh matrices.
 */
export function attachAimProSurfaceShader(
  mat: THREE.MeshStandardMaterial,
  opts: AimProSurfaceShaderOptions
): THREE.MeshStandardMaterial {
  const pattern = opts.pattern;
  const tileMeters = Math.max(0.4, opts.tileMeters ?? (pattern === 'stone' ? 1.55 : 1.35));
  const patternBlend = THREE.MathUtils.clamp(opts.patternBlend ?? 0.32, 0.0, 1.0);
  const seamDarken = THREE.MathUtils.clamp(opts.seamDarken ?? 0.16, 0.0, 0.45);
  const rampStrength = THREE.MathUtils.clamp(opts.rampStrength ?? 0.72, 0.0, 1.0);

  mat.polygonOffset = true;
  mat.polygonOffsetFactor = 1;
  mat.polygonOffsetUnits = 1;
  (mat as unknown as { extensions?: Record<string, boolean> }).extensions = {
    ...((mat as unknown as { extensions?: Record<string, boolean> }).extensions ?? {}),
    derivatives: true,
  };
  mat.customProgramCacheKey = () =>
    `aimpro_surf_v2_${pattern}_${tileMeters.toFixed(2)}_${patternBlend.toFixed(2)}_${rampStrength.toFixed(2)}`;

  const prevCompile = mat.onBeforeCompile;
  mat.onBeforeCompile = (shader, renderer) => {
    if (prevCompile) prevCompile(shader, renderer);

    shader.uniforms.uRpHeadLineEnabled = AIMPRO_VISUAL_GUIDE_UNIFORMS.uRpHeadLineEnabled;
    shader.uniforms.uRpGroundGridEnabled = AIMPRO_VISUAL_GUIDE_UNIFORMS.uRpGroundGridEnabled;
    shader.uniforms.uRpFloorY = AIMPRO_VISUAL_GUIDE_UNIFORMS.uRpFloorY;
    shader.uniforms.uRpHeadLineOffset = AIMPRO_VISUAL_GUIDE_UNIFORMS.uRpHeadLineOffset;

    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
varying vec3 vAlSurfacePos;
varying vec3 vAlWorldNormal;`
      )
      .replace(
        '#include <project_vertex>',
        `#include <project_vertex>
vec4 alWp = vec4(transformed, 1.0);
#ifdef USE_INSTANCING
  alWp = instanceMatrix * alWp;
#endif
alWp = modelMatrix * alWp;
vAlSurfacePos = alWp.xyz;
vec3 alWn = objectNormal;
#ifdef USE_INSTANCING
  alWn = mat3(instanceMatrix) * alWn;
#endif
vAlWorldNormal = normalize(mat3(modelMatrix) * alWn);`
      );

    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
varying vec3 vAlSurfacePos;
varying vec3 vAlWorldNormal;
${AIMPRO_WORLD_GUIDES_GLSL}
${AIMPRO_GAME_RAMP_GLSL}
float alHash1(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}
vec2 alProject(vec3 wp, vec3 wn) {
  vec3 an = abs(wn);
  if (an.y >= an.x && an.y >= an.z) return wp.xz;
  if (an.x >= an.z) return wp.zy;
  return wp.xy;
}
float alTileMask(vec2 p, float px, float scale, out float cellShade) {
  vec2 uv = p / scale;
  vec2 cell = floor(uv);
  vec2 f = fract(uv);
  cellShade = 0.90 + 0.20 * alHash1(cell);
  float grout = scale * 0.03;
  vec2 d = min(f, 1.0 - f) * scale;
  float edge = min(d.x, d.y);
  float aa = max(px * 1.15, grout * 0.4);
  float seam = 1.0 - smoothstep(grout, grout + aa, edge);
  float farFade = 1.0 - smoothstep(scale * 0.12, scale * 0.5, px);
  return mix(0.11, seam, farFade);
}
float alStoneMask(vec2 p, float px, float scale, out float cellShade) {
  vec2 uv = p / scale;
  float row = floor(uv.y);
  float shift = mod(row, 2.0) * 0.5;
  vec2 buv = vec2(uv.x + shift, uv.y * 1.5);
  vec2 cell = floor(buv);
  vec2 f = fract(buv);
  cellShade = 0.86 + 0.28 * alHash1(cell);
  float mortar = scale * 0.08;
  float dx = min(f.x, 1.0 - f.x) * scale;
  float dy = min(f.y, 1.0 - f.y) * (scale / 1.5);
  float edge = min(dx, dy);
  float aa = max(px * 1.2, mortar * 0.42);
  float seam = 1.0 - smoothstep(mortar * 0.5, mortar * 0.5 + aa, edge);
  float farFade = 1.0 - smoothstep(scale * 0.12, scale * 0.5, px);
  return mix(0.18, seam, farFade);
}`
      )
      .replace(
        '#include <map_fragment>',
        `#include <map_fragment>
{
  vec2 alUv = alProject(vAlSurfacePos, vAlWorldNormal);
  float alPx = max(length(dFdx(alUv)), length(dFdy(alUv))) + 1e-6;
  float alShade = 1.0;
  float alSeam = ${pattern === 'stone' ? `alStoneMask(alUv, alPx, ${tileMeters.toFixed(3)}, alShade)` : `alTileMask(alUv, alPx, ${tileMeters.toFixed(3)}, alShade)`};
  vec3 alPatCol = diffuseColor.rgb * alShade * (1.0 - alSeam * ${seamDarken.toFixed(3)});
  diffuseColor.rgb = mix(diffuseColor.rgb, alPatCol, ${patternBlend.toFixed(3)});
  // Ground-contact Ambient Occlusion dark band along bottom 0.58m of vertical walls/covers
  float alWallFactor = smoothstep(0.25, 0.72, 1.0 - abs(vAlWorldNormal.y));
  float alGroundAo = mix(0.70, 1.0, smoothstep(0.0, 0.58, max(0.0, vAlSurfacePos.y - uRpFloorY)));
  diffuseColor.rgb *= mix(1.0, alGroundAo, alWallFactor);
}`
      )
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
${AIMPRO_WORLD_GUIDES_EMISSIVE_GLSL}`
      )
      .replace(
        '#include <lights_fragment_end>',
        `#include <lights_fragment_end>
{
  float alLitLuma = max(dot(reflectedLight.directDiffuse, vec3(0.299, 0.587, 0.114)), 1e-4);
  float alRamped = alGameRamp(clamp(alLitLuma * 0.68 + 0.22, 0.0, 1.0));
  float alRatio = mix(1.0, alRamped / max(alLitLuma, 0.18), ${(rampStrength * 0.42).toFixed(3)});
  reflectedLight.directDiffuse *= clamp(alRatio, 0.72, 1.28);
  reflectedLight.indirectDiffuse *= 0.94;
}`
      );
  };
  mat.needsUpdate = true;
  return mat;
}

/**
 * Adds crisp AimPro architectural dark block edges (`0x0d1116`, opacity `0.55`) around
 * geometric box faces so peek corners, head-glitch covers, and elevation steps pop clearly.
 * Shares cached EdgesGeometry per source geometry UUID and sets __isCollidable = false.
 */
export function buildAimProBlockEdges(
  root: THREE.Object3D,
  opts: {
    colorHex?: number;
    opacity?: number;
    thresholdAngle?: number;
    maxMeshes?: number;
  } = {}
): { group: THREE.Group; dispose: () => void } {
  const colorHex = opts.colorHex ?? 0x0d1116;
  const opacity = opts.opacity ?? 0.55;
  const thresholdAngle = opts.thresholdAngle ?? 22;
  const maxMeshes = opts.maxMeshes ?? 650;

  const edgeGroup = new THREE.Group();
  edgeGroup.name = 'AimProBlockEdges';
  edgeGroup.userData.__isCollidable = false;

  const edgeMat = new THREE.LineBasicMaterial({
    color: colorHex,
    transparent: true,
    opacity,
    depthWrite: false,
  });
  const cachedEdgeGeos = new Map<string, THREE.EdgesGeometry>();
  const worldPos = new THREE.Vector3();
  const worldQuat = new THREE.Quaternion();
  const worldScale = new THREE.Vector3();

  root.updateMatrixWorld(true);
  let count = 0;

  root.traverse((obj) => {
    if (count >= maxMeshes) return;
    if (!(obj instanceof THREE.Mesh) || obj instanceof THREE.InstancedMesh) return;
    if (!obj.geometry || obj.userData.__isCollidable === false) return;
    if (obj.userData.surf === 'floor') return;

    const posAttr = obj.geometry.getAttribute('position');
    if (!posAttr || posAttr.count > 2400) return;

    let eGeo = cachedEdgeGeos.get(obj.geometry.uuid);
    if (!eGeo) {
      eGeo = new THREE.EdgesGeometry(obj.geometry, thresholdAngle);
      cachedEdgeGeos.set(obj.geometry.uuid, eGeo);
    }

    const lines = new THREE.LineSegments(eGeo, edgeMat);
    obj.matrixWorld.decompose(worldPos, worldQuat, worldScale);
    lines.position.copy(worldPos);
    lines.quaternion.copy(worldQuat);
    lines.scale.copy(worldScale).multiplyScalar(1.0015);
    lines.userData.__isCollidable = false;
    lines.matrixAutoUpdate = false;
    lines.updateMatrix();
    edgeGroup.add(lines);
    count++;
  });

  return {
    group: edgeGroup,
    dispose: () => {
      cachedEdgeGeos.forEach((g) => g.dispose());
      cachedEdgeGeos.clear();
      edgeMat.dispose();
    },
  };
}

/**
 * Applies AimPro's crisp 32-step AL_GAME_RAMP diffuse contrast separation to opaque
 * materials (e.g. .glb map geometry & 1P viewmodels). When `enableWorldGuides` is true
 * (map architecture only), also projects live-toggleable cyan head-level wall guide lines,
 * ground tactical grid, and subtle floor-contact AO directly onto .glb meshes!
 */
export function attachAimProGameContrastShader(
  mat: THREE.MeshStandardMaterial,
  rampStrength = 0.62,
  opts?: { enableWorldGuides?: boolean }
): THREE.MeshStandardMaterial {
  if (mat.userData.__alAimProRampAttached) return mat;
  mat.userData.__alAimProRampAttached = true;
  const s = THREE.MathUtils.clamp(rampStrength, 0.0, 1.0);
  const enableWorldGuides = Boolean(opts?.enableWorldGuides);
  const hasOwnCacheKey = Object.prototype.hasOwnProperty.call(mat, 'customProgramCacheKey');
  const prevCacheKey = hasOwnCacheKey ? mat.customProgramCacheKey.bind(mat) : null;
  const hasOwnCompile = Object.prototype.hasOwnProperty.call(mat, 'onBeforeCompile');
  const prevCompile = hasOwnCompile ? mat.onBeforeCompile : null;

  if (enableWorldGuides) {
    (mat as unknown as { extensions?: Record<string, boolean> }).extensions = {
      ...((mat as unknown as { extensions?: Record<string, boolean> }).extensions ?? {}),
      derivatives: true,
    };
  }

  mat.customProgramCacheKey = () => {
    const base = prevCacheKey ? prevCacheKey() : '';
    const tag = `aimpro_ramp_${s.toFixed(2)}${enableWorldGuides ? '_wg1' : ''}`;
    return base ? `${base}_${tag}` : tag;
  };
  mat.onBeforeCompile = (shader, renderer) => {
    if (prevCompile) prevCompile.call(mat, shader, renderer);
    if (!shader.fragmentShader.includes('#include <lights_fragment_end>')) return;
    if (!shader.fragmentShader.includes('alGameRamp(')) {
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <common>',
        `#include <common>\n${AIMPRO_GAME_RAMP_GLSL}`
      );
    }

    if (enableWorldGuides && shader.fragmentShader.includes('#include <emissivemap_fragment>')) {
      shader.uniforms.uRpHeadLineEnabled = AIMPRO_VISUAL_GUIDE_UNIFORMS.uRpHeadLineEnabled;
      shader.uniforms.uRpGroundGridEnabled = AIMPRO_VISUAL_GUIDE_UNIFORMS.uRpGroundGridEnabled;
      shader.uniforms.uRpFloorY = AIMPRO_VISUAL_GUIDE_UNIFORMS.uRpFloorY;
      shader.uniforms.uRpHeadLineOffset = AIMPRO_VISUAL_GUIDE_UNIFORMS.uRpHeadLineOffset;

      if (!shader.vertexShader.includes('vAlSurfacePos')) {
        shader.vertexShader = shader.vertexShader
          .replace(
            '#include <common>',
            `#include <common>
varying vec3 vAlSurfacePos;
varying vec3 vAlWorldNormal;`
          )
          .replace(
            '#include <project_vertex>',
            `#include <project_vertex>
vec4 alWp = vec4(transformed, 1.0);
#ifdef USE_INSTANCING
  alWp = instanceMatrix * alWp;
#endif
alWp = modelMatrix * alWp;
vAlSurfacePos = alWp.xyz;
vec3 alWn = objectNormal;
#ifdef USE_INSTANCING
  alWn = mat3(instanceMatrix) * alWn;
#endif
vAlWorldNormal = normalize(mat3(modelMatrix) * alWn);`
          );
      }

      shader.fragmentShader = shader.fragmentShader
        .replace(
          '#include <common>',
          `#include <common>
varying vec3 vAlSurfacePos;
varying vec3 vAlWorldNormal;
${AIMPRO_WORLD_GUIDES_GLSL}`
        )
        .replace(
          '#include <emissivemap_fragment>',
          `#include <emissivemap_fragment>
${AIMPRO_WORLD_GUIDES_EMISSIVE_GLSL}`
        );
    }

    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <lights_fragment_end>',
      `#include <lights_fragment_end>
{
  float alLitLuma = max(dot(reflectedLight.directDiffuse, vec3(0.299, 0.587, 0.114)), 1e-4);
  float alRamped = alGameRamp(clamp(alLitLuma * 0.68 + 0.22, 0.0, 1.0));
  float alRatio = mix(1.0, alRamped / max(alLitLuma, 0.18), ${(s * 0.38).toFixed(3)});
  reflectedLight.directDiffuse *= clamp(alRatio, 0.74, 1.24);
  reflectedLight.indirectDiffuse *= 0.94;
}`
    );
  };
  mat.needsUpdate = true;
  return mat;
}

export interface TacticalVisualGuides3D {
  group: THREE.Group;
  headLineGroup: THREE.Group;
  groundGridGroup: THREE.Group;
  setVisibility: (showHeadLine: boolean, showGroundGrid: boolean) => void;
  dispose: () => void;
}

/**
 * Builds crisp pure-Three.js 3D tactical reference overlays (non-collidable):
 * 1) Cyan horizontal head-level guide bands on walls & tall covers (y = floorY + 1.58m)
 * 2) Tactical 1m minor / 4m major cyan-accented ground grid across arena bounds
 * Guarantees full support on both procedural maps and software WebGL fallback!
 */
export function buildTacticalVisualGuides3D(
  boxes: WorldBoxInput[],
  bounds: { minX: number; maxX: number; minZ: number; maxZ: number; floorY: number }
): TacticalVisualGuides3D {
  const root = new THREE.Group();
  root.name = 'AimProTacticalVisualGuides3D';
  root.userData.__isCollidable = false;

  const headLineGroup = new THREE.Group();
  headLineGroup.name = 'AimProHeadLevelGuide3D';
  headLineGroup.userData.__isCollidable = false;
  headLineGroup.visible = false;

  const groundGridGroup = new THREE.Group();
  groundGridGroup.name = 'AimProGroundGrid3D';
  groundGridGroup.userData.__isCollidable = false;
  groundGridGroup.visible = false;

  const disposables: Array<{ dispose: () => void }> = [];

  // 1) 3D Cyan Head-Level Horizontal Wall Ribbons (y = floorY + 1.58m)
  const headY = bounds.floorY + AIMPRO_HEAD_LEVEL_HEIGHT_M;
  const bandMatrices: THREE.Matrix4[] = [];
  const m4 = new THREE.Matrix4();
  const pos = new THREE.Vector3();
  const quat = new THREE.Quaternion();
  const scl = new THREE.Vector3();
  const yAxis = new THREE.Vector3(0, 1, 0);

  for (let i = 0; i < boxes.length; i++) {
    const b = boxes[i];
    if (b.surf !== 'wall' && b.surf !== 'cover') continue;
    if (b.minY > headY - 0.1 || b.maxY < headY + 0.1) continue;
    const w = Math.max(0.1, b.maxX - b.minX);
    const d = Math.max(0.1, b.maxZ - b.minZ);
    const cx = (b.minX + b.maxX) * 0.5;
    const cz = (b.minZ + b.maxZ) * 0.5;
    pos.set(cx, headY, cz);
    quat.setFromAxisAngle(yAxis, b.rotY ?? 0);
    scl.set(w + 0.045, 0.032, d + 0.045);
    m4.compose(pos, quat, scl);
    bandMatrices.push(m4.clone());
  }

  if (bandMatrices.length > 0) {
    const unitBoxGeo = new THREE.BoxGeometry(1, 1, 1);
    const cyanBandMat = new THREE.MeshBasicMaterial({
      color: 0x22e8ff,
      transparent: true,
      opacity: 0.88,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    });
    const inst = new THREE.InstancedMesh(unitBoxGeo, cyanBandMat, bandMatrices.length);
    for (let i = 0; i < bandMatrices.length; i++) {
      inst.setMatrixAt(i, bandMatrices[i]);
    }
    inst.instanceMatrix.needsUpdate = true;
    inst.computeBoundingSphere();
    inst.userData.__isCollidable = false;
    inst.matrixAutoUpdate = false;
    inst.updateMatrix();
    headLineGroup.add(inst);
    disposables.push(unitBoxGeo, cyanBandMat);
  }

  // 2) 3D Tactical Ground Grid (1m minor + 4m cyan major lines at floorY + 0.022m)
  const minX = Math.floor(bounds.minX);
  const maxX = Math.ceil(bounds.maxX);
  const minZ = Math.floor(bounds.minZ);
  const maxZ = Math.ceil(bounds.maxZ);
  const gy = bounds.floorY + 0.022;

  const minorVerts: number[] = [];
  const majorVerts: number[] = [];

  for (let x = minX; x <= maxX; x += 1) {
    const target = x % 4 === 0 ? majorVerts : minorVerts;
    target.push(x, gy, minZ, x, gy, maxZ);
  }
  for (let z = minZ; z <= maxZ; z += 1) {
    const target = z % 4 === 0 ? majorVerts : minorVerts;
    target.push(minX, gy, z, maxX, gy, z);
  }

  if (minorVerts.length > 0) {
    const minorGeo = new THREE.BufferGeometry();
    minorGeo.setAttribute('position', new THREE.Float32BufferAttribute(minorVerts, 3));
    const minorMat = new THREE.LineBasicMaterial({
      color: 0x94b8cc,
      transparent: true,
      opacity: 0.28,
      depthWrite: false,
    });
    const minorLines = new THREE.LineSegments(minorGeo, minorMat);
    minorLines.userData.__isCollidable = false;
    minorLines.matrixAutoUpdate = false;
    minorLines.updateMatrix();
    groundGridGroup.add(minorLines);
    disposables.push(minorGeo, minorMat);
  }

  if (majorVerts.length > 0) {
    const majorGeo = new THREE.BufferGeometry();
    majorGeo.setAttribute('position', new THREE.Float32BufferAttribute(majorVerts, 3));
    const majorMat = new THREE.LineBasicMaterial({
      color: 0x22e8ff,
      transparent: true,
      opacity: 0.56,
      depthWrite: false,
    });
    const majorLines = new THREE.LineSegments(majorGeo, majorMat);
    majorLines.userData.__isCollidable = false;
    majorLines.matrixAutoUpdate = false;
    majorLines.updateMatrix();
    groundGridGroup.add(majorLines);
    disposables.push(majorGeo, majorMat);
  }

  root.add(headLineGroup, groundGridGroup);

  return {
    group: root,
    headLineGroup,
    groundGridGroup,
    setVisibility: (showHeadLine: boolean, showGroundGrid: boolean) => {
      headLineGroup.visible = showHeadLine;
      groundGridGroup.visible = showGroundGrid;
    },
    dispose: () => {
      disposables.forEach((d) => d.dispose());
    },
  };
}



