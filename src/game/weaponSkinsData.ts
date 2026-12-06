import * as THREE from 'three';
import { getWeaponChromaDef } from './progressionStore';

export interface WeaponSkinTheme {
  id: string;
  name: string;
  jpName: string;
  collectionSource: string;
  sketchfabUid: string;
  driveFolder: string;
  rarity: 'STANDARD' | 'DELUXE' | 'PREMIUM' | 'ULTRA' | 'EXCLUSIVE';
  rarityColor: string;
  primaryColor: number;
  secondaryColor: number;
  accentColor: number;
  emissiveColor: number;
  emissiveIntensity: number;
  metalness: number;
  roughness: number;
  clearcoat: number;
  pattern: 'standard' | 'luxury_gold' | 'fantasy_fire' | 'kuronami' | 'reaver' | 'iceland' | 'araxys' | 'blastx' | 'recon_camo';
  /** Maps base weapon ID -> custom 3D .vmesh geometry override if this skin changes the 3D mesh shape */
  customMeshOverrides?: Record<string, string>;
}

export const WEAPON_SKIN_THEMES: WeaponSkinTheme[] = [
  {
    id: 'standard',
    name: 'Standard S0',
    jpName: 'スタンダード (S0 純正)',
    collectionSource: 'Google Drive Weapons S0 DAE Pack',
    sketchfabUid: '64753b3e223546fd9415f0a5285b83f4',
    driveFolder: '1bI-zQBSJ0KZW8W2Q4N6jrl7I2fQ270Qb',
    rarity: 'STANDARD',
    rarityColor: '#94a3b8',
    primaryColor: 0x242933,
    secondaryColor: 0x15181e,
    accentColor: 0x475569,
    emissiveColor: 0x000000,
    emissiveIntensity: 0.0,
    metalness: 0.78,
    roughness: 0.34,
    clearcoat: 0.15,
    pattern: 'standard',
  },
  {
    id: 'prime_luxury',
    name: 'Prime // Luxury Gold',
    jpName: 'プライム // ラグジュアリーゴールド',
    collectionSource: 'Undeno & Drive Luxury Gold DAE',
    sketchfabUid: '00878f40cec64a9ca6c84938fe51b87c',
    driveFolder: '11VZZjUzVj8jK3Z_whHZhCNBmSrLS7sDk',
    rarity: 'PREMIUM',
    rarityColor: '#f59e0b',
    primaryColor: 0xd4af37,
    secondaryColor: 0x16141c,
    accentColor: 0xfef08a,
    emissiveColor: 0x38bdf8,
    emissiveIntensity: 0.45,
    metalness: 0.92,
    roughness: 0.18,
    clearcoat: 0.65,
    pattern: 'luxury_gold',
    customMeshOverrides: {
      vandal: 'vandal_luxury',
      knife: 'knife_luxury',
    },
  },
  {
    id: 'elderflame_fantasy',
    name: 'Elderflame // Fantasy Fire',
    jpName: 'エルダーフレイム // ファンタジー',
    collectionSource: 'Undeno & Drive Fantasy DAE',
    sketchfabUid: '8bde3b82f48a4450b3eb3768ae1bd3fd',
    driveFolder: '1zEehdRUd1YLQu9eg5bk-UP7vqiyl_yW0',
    rarity: 'ULTRA',
    rarityColor: '#ef4444',
    primaryColor: 0x7f1d1d,
    secondaryColor: 0x1f1215,
    accentColor: 0xf97316,
    emissiveColor: 0xff4500,
    emissiveIntensity: 0.65,
    metalness: 0.62,
    roughness: 0.28,
    clearcoat: 0.45,
    pattern: 'fantasy_fire',
    customMeshOverrides: {
      vandal: 'vandal_fantasy',
      knife: 'knife_fantasy',
      operator: 'operator_fire',
      sheriff: 'sheriff_fantasy',
    },
  },
  {
    id: 'kuronami_ronin',
    name: 'Kuronami // Ronin',
    jpName: 'クロナミ // 浪人 (Ronin)',
    collectionSource: 'its__mr.raj Kuronami & Drive Ronin DAE',
    sketchfabUid: '30e131c08e484ec1896900bde1b5b5ad',
    driveFolder: '1R-Vq8FRHgvteYSVsxRn4oJPyZxa9oxFV',
    rarity: 'EXCLUSIVE',
    rarityColor: '#a855f7',
    primaryColor: 0x2e1065,
    secondaryColor: 0x0f172a,
    accentColor: 0xc084fc,
    emissiveColor: 0x9333ea,
    emissiveIntensity: 0.50,
    metalness: 0.86,
    roughness: 0.22,
    clearcoat: 0.55,
    pattern: 'kuronami',
    customMeshOverrides: {
      operator: 'operator_ronin',
    },
  },
  {
    id: 'reaver_wraith',
    name: 'Reaver // Wraith',
    jpName: 'リーヴァー // レイス',
    collectionSource: 'its__mr.raj Reaver & Drive Wraith DAE',
    sketchfabUid: 'a162b5a0e1a547bda52c87072622cfca',
    driveFolder: '14sUZv8TnrtFdtCybcWGXokdWsVqkoEq9',
    rarity: 'PREMIUM',
    rarityColor: '#ec4899',
    primaryColor: 0x3b0764,
    secondaryColor: 0x111827,
    accentColor: 0xf43f5e,
    emissiveColor: 0xd946ef,
    emissiveIntensity: 0.55,
    metalness: 0.84,
    roughness: 0.25,
    clearcoat: 0.50,
    pattern: 'reaver',
    customMeshOverrides: {
      ghost: 'ghost_wraith',
    },
  },
  {
    id: 'iceland_frost',
    name: 'Ice-Land // Avalanche',
    jpName: 'アイスランド // アヴァランチ氷結晶',
    collectionSource: 'Undeno Ice-Land & Drive Ice DAE',
    sketchfabUid: 'c599e3d2929c4422a72cf8cf44558b31',
    driveFolder: '1rXEmOz1N1YslDxghFH6d-2raih438izE',
    rarity: 'DELUXE',
    rarityColor: '#06b6d4',
    primaryColor: 0x0284c7,
    secondaryColor: 0xe0f2fe,
    accentColor: 0x38bdf8,
    emissiveColor: 0x0ea5e9,
    emissiveIntensity: 0.48,
    metalness: 0.55,
    roughness: 0.14,
    clearcoat: 0.85,
    pattern: 'iceland',
    customMeshOverrides: {
      phantom: 'phantom_ice',
    },
  },
  {
    id: 'araxys_iridescence',
    name: 'Araxys // Iridescence',
    jpName: 'アラキシス // イリデッセンス',
    collectionSource: 'its__mr.raj Araxys & Drive Iridescence DAE',
    sketchfabUid: '3d5ae8039a2f42f6a6cafe5f4f67ac1b',
    driveFolder: '1gX1X5far0Hv4STHKdNkWgSxFqV6pn7F5',
    rarity: 'EXCLUSIVE',
    rarityColor: '#eab308',
    primaryColor: 0x78350f,
    secondaryColor: 0x1c1917,
    accentColor: 0xfacc15,
    emissiveColor: 0xf59e0b,
    emissiveIntensity: 0.52,
    metalness: 0.94,
    roughness: 0.16,
    clearcoat: 0.70,
    pattern: 'araxys',
  },
  {
    id: 'blastx_polymer',
    name: 'BlastX // Kingdom Spec',
    jpName: 'ブラストX // キングダム',
    collectionSource: 'Undeno & Greco1537 BlastX Collection',
    sketchfabUid: 'd55901d663d04db4b2a17c2240027167',
    driveFolder: '18jHp-2fg-FYpQsc28VIacjd1MWZvDrDz',
    rarity: 'PREMIUM',
    rarityColor: '#f97316',
    primaryColor: 0xea580c,
    secondaryColor: 0x312e81,
    accentColor: 0xfde047,
    emissiveColor: 0xf97316,
    emissiveIntensity: 0.25,
    metalness: 0.25,
    roughness: 0.32,
    clearcoat: 0.60,
    pattern: 'blastx',
  },
  {
    id: 'recon_camo',
    name: 'Recon // Luxury Camo',
    jpName: 'リーコン // タクティカル迷彩',
    collectionSource: 'Greco1537 Recon Phantom & Drive Camo DAE',
    sketchfabUid: '85af07c2d05c4298a3a497ed091805b0',
    driveFolder: '1GKBNcPm4aQsOHDB3t32-mUd01gdEfqQO',
    rarity: 'PREMIUM',
    rarityColor: '#22c55e',
    primaryColor: 0x365314,
    secondaryColor: 0x1f2937,
    accentColor: 0x84cc16,
    emissiveColor: 0x22c55e,
    emissiveIntensity: 0.15,
    metalness: 0.68,
    roughness: 0.42,
    clearcoat: 0.20,
    pattern: 'recon_camo',
  },
];

const STORAGE_KEY = 'val_weapon_skins_v1';
const COLLECTION_META_KEY = 'val_weapon_collection_meta_v1';

interface WeaponCollectionMeta {
  unlockedSkins: string[];
  favorites: Record<string, string[]>; // weaponId -> favorite skinIds
}

const DEFAULT_UNLOCKED_SKINS = [
  'standard',
  'prime_luxury',
  'iceland_frost',
  'recon_camo',
  'blastx_polymer',
];

function readCollectionMeta(): WeaponCollectionMeta {
  try {
    const raw = localStorage.getItem(COLLECTION_META_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<WeaponCollectionMeta>;
      return {
        unlockedSkins: Array.isArray(parsed.unlockedSkins)
          ? Array.from(new Set([...DEFAULT_UNLOCKED_SKINS, ...parsed.unlockedSkins]))
          : [...DEFAULT_UNLOCKED_SKINS],
        favorites: parsed.favorites && typeof parsed.favorites === 'object' ? parsed.favorites : {},
      };
    }
  } catch {
    // ignore
  }
  return { unlockedSkins: [...DEFAULT_UNLOCKED_SKINS], favorites: {} };
}

function writeCollectionMeta(meta: WeaponCollectionMeta): void {
  try {
    localStorage.setItem(COLLECTION_META_KEY, JSON.stringify(meta));
    window.dispatchEvent(new CustomEvent('val-weapon-collection-changed'));
  } catch {
    // ignore
  }
}

export function getUnlockedSkinIds(): string[] {
  return readCollectionMeta().unlockedSkins;
}

export function isSkinUnlocked(skinId: string): boolean {
  return readCollectionMeta().unlockedSkins.includes(skinId);
}

export function unlockSkin(skinId: string): void {
  const meta = readCollectionMeta();
  if (!meta.unlockedSkins.includes(skinId)) {
    meta.unlockedSkins.push(skinId);
    writeCollectionMeta(meta);
  }
}

export function getFavoriteSkins(weaponId: string): string[] {
  return readCollectionMeta().favorites[weaponId] || [];
}

export function isSkinFavorite(weaponId: string, skinId: string): boolean {
  return getFavoriteSkins(weaponId).includes(skinId);
}

export function toggleFavoriteSkin(weaponId: string, skinId: string): boolean {
  const meta = readCollectionMeta();
  const list = meta.favorites[weaponId] || [];
  const idx = list.indexOf(skinId);
  let nowFav = false;
  if (idx >= 0) {
    list.splice(idx, 1);
  } else {
    list.push(skinId);
    nowFav = true;
  }
  meta.favorites[weaponId] = list;
  writeCollectionMeta(meta);
  return nowFav;
}

let memorySelectedWeaponSkins: Record<string, string> = {};

export function getSelectedWeaponSkins(): Record<string, string> {
  try {
    if (typeof localStorage !== 'undefined') {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object') {
          memorySelectedWeaponSkins = { ...parsed };
          return parsed;
        }
      }
    }
  } catch {
    // ignore
  }
  return { ...memorySelectedWeaponSkins };
}

export function getWeaponSkinId(weaponId: string): string {
  const map = getSelectedWeaponSkins();
  return map[weaponId] || map['*'] || 'standard';
}

export function getWeaponSkinTheme(weaponId: string, skinIdOverride?: string): WeaponSkinTheme {
  const skinId = skinIdOverride || getWeaponSkinId(weaponId);
  const base =
    WEAPON_SKIN_THEMES.find((s) => s.id === skinId || s.id.startsWith(`${skinId}_`)) ||
    WEAPON_SKIN_THEMES[0];
  const chroma = getWeaponChromaDef(weaponId);
  if (!chroma || chroma.id === 'base') {
    return base;
  }
  return {
    ...base,
    id: `${base.id}__chroma_${chroma.id}`,
    primaryColor: chroma.tintHex,
    accentColor: chroma.tintHex,
    emissiveColor: chroma.emissiveHex,
    emissiveIntensity: Math.max(base.emissiveIntensity, 0.36),
  };
}

export function setWeaponSkinId(weaponId: string, skinId: string): void {
  const map = getSelectedWeaponSkins();
  map[weaponId] = skinId;
  memorySelectedWeaponSkins = { ...map };
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(map));
    }
    if (typeof window !== 'undefined' && typeof CustomEvent !== 'undefined') {
      window.dispatchEvent(new CustomEvent('val-weapon-skin-changed', { detail: { weaponId, skinId } }));
    }
  } catch {
    // ignore
  }
}

export function setAllWeaponsSkinId(skinId: string): void {
  const map: Record<string, string> = { '*': skinId };
  memorySelectedWeaponSkins = { ...map };
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(map));
    }
    window.dispatchEvent(new CustomEvent('val-weapon-skin-changed', { detail: { weaponId: '*', skinId } }));
  } catch {
    // ignore
  }
}

const skinCanvasCache = new Map<string, HTMLCanvasElement>();
const skinTextureCache = new Map<string, THREE.CanvasTexture>();
let weaponDetailCanvases: {
  rCanvas: HTMLCanvasElement;
  bCanvas: HTMLCanvasElement;
} | null = null;
const weaponDetailMapsByScope = new Map<
  string,
  {
    roughnessMap: THREE.CanvasTexture;
    bumpMap: THREE.CanvasTexture;
  }
>();

interface StandardWeaponPalette {
  baseTop: string;
  baseMid: string;
  baseBot: string;
  panelLight: string;
  panelDark: string;
  accent: string;
}

const STANDARD_WEAPON_PALETTES: Record<string, StandardWeaponPalette> = {
  vandal: {
    baseTop: '#454f5e',
    baseMid: '#2f3744',
    baseBot: '#1f2530',
    panelLight: '#606d82',
    panelDark: '#171c24',
    accent: '#d64554',
  },
  phantom: {
    baseTop: '#3a485c',
    baseMid: '#263140',
    baseBot: '#18202c',
    panelLight: '#566982',
    panelDark: '#121822',
    accent: '#22c1ad',
  },
  operator: {
    baseTop: '#4c5563',
    baseMid: '#333b47',
    baseBot: '#1f252e',
    panelLight: '#6c7788',
    panelDark: '#171c24',
    accent: '#e08e26',
  },
  sheriff: {
    baseTop: '#909db0',
    baseMid: '#647082',
    baseBot: '#3f3530',
    panelLight: '#b8c4d6',
    panelDark: '#26211e',
    accent: '#e0b36c',
  },
  ghost: {
    baseTop: '#434d5c',
    baseMid: '#2b3340',
    baseBot: '#1b212b',
    panelLight: '#606c80',
    panelDark: '#141922',
    accent: '#38bdf8',
  },
  classic: {
    baseTop: '#525d6e',
    baseMid: '#363f4d',
    baseBot: '#212733',
    panelLight: '#707e94',
    panelDark: '#181d26',
    accent: '#94a3b8',
  },
  spectre: {
    baseTop: '#445369',
    baseMid: '#2d3848',
    baseBot: '#1c2330',
    panelLight: '#637691',
    panelDark: '#151b26',
    accent: '#38bdf8',
  },
  odin: {
    baseTop: '#4e5663',
    baseMid: '#353c47',
    baseBot: '#21262f',
    panelLight: '#6d7787',
    panelDark: '#181c24',
    accent: '#e11d48',
  },
  ares: {
    baseTop: '#4c5863',
    baseMid: '#343e47',
    baseBot: '#1f262e',
    panelLight: '#697987',
    panelDark: '#161c22',
    accent: '#f59e0b',
  },
  knife: {
    baseTop: '#8996ab',
    baseMid: '#566275',
    baseBot: '#2c3340',
    panelLight: '#c0ccde',
    panelDark: '#1e242e',
    accent: '#ff4655',
  },
};

/** Deterministic hash in [0, 1) for seamless tileable procedural details */
function seededHash(n: number): number {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453123;
  return x - Math.floor(x);
}

/**
 * Draws a fine, isotropic, 100% seamlessly tileable machined-metal & micro-weave finish
 * that looks crisp on arbitrary UV-unwrapped .vmesh islands without slicing random bars across guns.
 */
function drawSeamlessBrushedMicroGrain(
  ctx: CanvasRenderingContext2D,
  size: number,
  strength: number
): void {
  // Subtle horizontal brushed-steel sheen (periodic over size)
  for (let y = 0; y < size; y += 2) {
    const wave =
      Math.sin((y / size) * Math.PI * 2 * 18) * 0.5 +
      Math.sin((y / size) * Math.PI * 2 * 47 + 1.3) * 0.5;
    if (wave > 0.15) {
      ctx.fillStyle = `rgba(255,255,255,${(wave * 0.032 * strength).toFixed(4)})`;
    } else if (wave < -0.15) {
      ctx.fillStyle = `rgba(0,0,0,${(-wave * 0.042 * strength).toFixed(4)})`;
    } else {
      continue;
    }
    ctx.fillRect(0, y, size, 1);
  }

  // Fine seamless diagonal carbon micro-weave (period = 16px, divides 512 cleanly)
  const step = 16;
  ctx.lineWidth = 1;
  ctx.strokeStyle = `rgba(255,255,255,${(0.028 * strength).toFixed(4)})`;
  ctx.beginPath();
  for (let i = -size; i < size * 2; i += step) {
    ctx.moveTo(i, 0);
    ctx.lineTo(i + size, size);
  }
  ctx.stroke();

  ctx.strokeStyle = `rgba(0,0,0,${(0.036 * strength).toFixed(4)})`;
  ctx.beginPath();
  for (let i = -size; i < size * 2; i += step) {
    ctx.moveTo(i + step * 0.5, 0);
    ctx.lineTo(i + step * 0.5 - size, size);
  }
  ctx.stroke();
}

/**
 * Helper to draw a shape toroidally across a 512x512 canvas so tile edges wrap with ZERO seams.
 */
function drawTiled(
  ctx: CanvasRenderingContext2D,
  size: number,
  drawFn: (ox: number, oy: number) => void
): void {
  for (let ox = -size; ox <= size; ox += size) {
    for (let oy = -size; oy <= size; oy += size) {
      drawFn(ox, oy);
    }
  }
}

export function getWeaponDetailMaps(scope = 'match'): {
  roughnessMap: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
} {
  const scoped = weaponDetailMapsByScope.get(scope);
  if (scoped) return scoped;

  if (!weaponDetailCanvases) {
    const size = 512;

    // 1. Seamless Linear Roughness Map (fine brushed satin metal + micro carbon grain; no artificial UV cuts)
    const rCanvas = document.createElement('canvas');
    rCanvas.width = size;
    rCanvas.height = size;
    const rCtx = rCanvas.getContext('2d')!;
    const rImg = rCtx.createImageData(size, size);
    const rData = rImg.data;

    // 2. Seamless Linear Bump Map (micro brushed grain + subtle diagonal milled weave around neutral 128)
    const bCanvas = document.createElement('canvas');
    bCanvas.width = size;
    bCanvas.height = size;
    const bCtx = bCanvas.getContext('2d')!;
    const bImg = bCtx.createImageData(size, size);
    const bData = bImg.data;

    const twoPi = Math.PI * 2;
    for (let y = 0; y < size; y++) {
      const ny = y / size;
      // Anisotropic brushed metal bands (periodic in Y)
      const brushY =
        Math.sin(ny * twoPi * 24) * 6 +
        Math.sin(ny * twoPi * 61 + 0.7) * 4 +
        Math.sin(ny * twoPi * 128 + 2.1) * 2.5;
      for (let x = 0; x < size; x++) {
        const nx = x / size;
        // Seamless micro carbon weave (period = 16px -> 32 cycles over 512)
        const weave =
          Math.sin((nx + ny) * twoPi * 32) * Math.cos((nx - ny) * twoPi * 32);
        // Fine periodic metallic sparkle
        const fine = Math.sin(nx * twoPi * 96 + ny * twoPi * 32) * 3;

        // Roughness centered around ~122 (0.48) with gentle ±20 micro variation so skins stay crisp & metallic
        const rVal = Math.max(82, Math.min(168, Math.round(122 + brushY * 1.15 + weave * 11 + fine)));
        // Bump centered tightly around neutral 128 (±12) for clean micro-surface relief without harsh noise
        const bVal = Math.max(108, Math.min(148, Math.round(128 + brushY * 0.7 + weave * 9 + fine * 0.5)));

        const idx = (y * size + x) * 4;
        rData[idx] = rVal;
        rData[idx + 1] = rVal;
        rData[idx + 2] = rVal;
        rData[idx + 3] = 255;

        bData[idx] = bVal;
        bData[idx + 1] = bVal;
        bData[idx + 2] = bVal;
        bData[idx + 3] = 255;
      }
    }
    rCtx.putImageData(rImg, 0, 0);
    bCtx.putImageData(bImg, 0, 0);

    weaponDetailCanvases = { rCanvas, bCanvas };
  }

  const roughnessMap = new THREE.CanvasTexture(weaponDetailCanvases.rCanvas);
  roughnessMap.colorSpace = THREE.NoColorSpace;
  roughnessMap.wrapS = THREE.RepeatWrapping;
  roughnessMap.wrapT = THREE.RepeatWrapping;
  roughnessMap.generateMipmaps = true;
  roughnessMap.minFilter = THREE.LinearMipmapLinearFilter;
  roughnessMap.magFilter = THREE.LinearFilter;
  roughnessMap.anisotropy = 8;
  roughnessMap.userData.sharedCache = true;
  roughnessMap.userData.scope = scope;
  roughnessMap.needsUpdate = true;

  const bumpMap = new THREE.CanvasTexture(weaponDetailCanvases.bCanvas);
  bumpMap.colorSpace = THREE.NoColorSpace;
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.generateMipmaps = true;
  bumpMap.minFilter = THREE.LinearMipmapLinearFilter;
  bumpMap.magFilter = THREE.LinearFilter;
  bumpMap.anisotropy = 8;
  bumpMap.userData.sharedCache = true;
  bumpMap.userData.scope = scope;
  bumpMap.needsUpdate = true;

  const entry = { roughnessMap, bumpMap };
  weaponDetailMapsByScope.set(scope, entry);
  return entry;
}

function hexToRgbTuple(hex: number): [number, number, number] {
  return [(hex >> 16) & 255, (hex >> 8) & 255, hex & 255];
}

function lerpRgb(
  a: [number, number, number],
  b: [number, number, number],
  t: number
): [number, number, number] {
  const k = Math.max(0, Math.min(1, t));
  return [
    Math.round(a[0] + (b[0] - a[0]) * k),
    Math.round(a[1] + (b[1] - a[1]) * k),
    Math.round(a[2] + (b[2] - a[2]) * k),
  ];
}

export function getWeaponSkinTexture(
  theme: WeaponSkinTheme,
  weaponId?: string,
  scope = 'match'
): THREE.CanvasTexture {
  const baseKey =
    theme.id === 'standard' && weaponId && STANDARD_WEAPON_PALETTES[weaponId]
      ? `standard:${weaponId}`
      : theme.id;
  const scopedKey = `${scope}:${baseKey}`;
  const cached = skinTextureCache.get(scopedKey);
  if (cached) return cached;

  let canvas = skinCanvasCache.get(baseKey);
  if (!canvas) {
    const size = 512;
    canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d')!;

    const c1 = '#' + theme.primaryColor.toString(16).padStart(6, '0');
    const c2 = '#' + theme.secondaryColor.toString(16).padStart(6, '0');
    const c3 = '#' + theme.accentColor.toString(16).padStart(6, '0');
    const rgb1 = hexToRgbTuple(theme.primaryColor);
    const rgb2 = hexToRgbTuple(theme.secondaryColor);
    const rgb3 = hexToRgbTuple(theme.accentColor);

    if (theme.pattern === 'standard') {
      const pal = (weaponId && STANDARD_WEAPON_PALETTES[weaponId]) || {
        baseTop: '#4a5568',
        baseMid: '#313a48',
        baseBot: '#1f2632',
        panelLight: '#66758c',
        panelDark: '#171c26',
        accent: '#64748b',
      };
      // Seamless vertical-periodic gunmetal sheen so arbitrary UV islands never hit ugly hard seam jumps
      const grad = ctx.createLinearGradient(0, 0, 0, size);
      grad.addColorStop(0.0, pal.baseTop);
      grad.addColorStop(0.28, pal.panelLight);
      grad.addColorStop(0.54, pal.baseMid);
      grad.addColorStop(0.82, pal.baseBot);
      grad.addColorStop(1.0, pal.baseTop);
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, size, size);

      // Subtle tactical satin micro-sheen & carbon texture
      drawSeamlessBrushedMicroGrain(ctx, size, 1.15);

      // Delicate periodic machined pinline accent (thin & clean, never thick blocky bars)
      ctx.strokeStyle = pal.accent;
      ctx.globalAlpha = 0.28;
      ctx.lineWidth = 2;
      for (let y = 64; y < size; y += 128) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(size, y);
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
    } else if (theme.pattern === 'luxury_gold') {
      // Prime // Luxury Gold: Satin pearl-obsidian base + 24K gold Art-Deco geometric diamond filigree + cyan energy pinlines
      const grad = ctx.createLinearGradient(0, 0, size, size);
      grad.addColorStop(0.0, '#1c1d28');
      grad.addColorStop(0.35, '#2b2838');
      grad.addColorStop(0.5, '#3b332b');
      grad.addColorStop(0.75, '#242333');
      grad.addColorStop(1.0, '#1c1d28');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, size, size);

      // Seamless Art-Deco 24K Gold diamond chevron inlay (tile = 64px, divides 512 cleanly)
      const tile = 64;
      for (let ty = 0; ty < size; ty += tile) {
        for (let tx = 0; tx < size; tx += tile) {
          const cx = tx + tile * 0.5;
          const cy = ty + tile * 0.5;
          // Brushed gold diamond facet
          const g = ctx.createLinearGradient(tx, ty, tx + tile, ty + tile);
          g.addColorStop(0, '#f6d878');
          g.addColorStop(0.5, '#c99b2e');
          g.addColorStop(1, '#fff0ad');
          ctx.fillStyle = g;
          ctx.globalAlpha = 0.32;
          ctx.beginPath();
          ctx.moveTo(cx, ty + 6);
          ctx.lineTo(tx + tile - 6, cy);
          ctx.lineTo(cx, ty + tile - 6);
          ctx.lineTo(tx + 6, cy);
          ctx.closePath();
          ctx.fill();

          // Crisp gold Art-Deco frame lines
          ctx.globalAlpha = 0.92;
          ctx.strokeStyle = '#e8c45a';
          ctx.lineWidth = 2.2;
          ctx.stroke();

          // Inner sapphire-gold precision accent diamond
          ctx.strokeStyle = '#38bdf8';
          ctx.globalAlpha = 0.55;
          ctx.lineWidth = 1.2;
          ctx.beginPath();
          ctx.moveTo(cx, ty + 18);
          ctx.lineTo(tx + tile - 18, cy);
          ctx.lineTo(cx, ty + tile - 18);
          ctx.lineTo(tx + 18, cy);
          ctx.closePath();
          ctx.stroke();
        }
      }
      ctx.globalAlpha = 1;
      drawSeamlessBrushedMicroGrain(ctx, size, 0.9);
    } else if (theme.pattern === 'fantasy_fire') {
      // Elderflame // Fantasy Fire: Seamless overlapping volcanic obsidian dragon scales with molten magma glow seams
      ctx.fillStyle = '#211012';
      ctx.fillRect(0, 0, size, size);

      const cols = 8;
      const rows = 12;
      const cellW = size / cols;
      const cellH = size / rows;

      // Glowing ember under-layer
      const emberImg = ctx.createImageData(size, size);
      const ed = emberImg.data;
      const twoPi = Math.PI * 2;
      for (let y = 0; y < size; y++) {
        const ny = y / size;
        for (let x = 0; x < size; x++) {
          const nx = x / size;
          const magma =
            0.5 +
            0.28 * Math.sin(nx * twoPi * 3 + Math.sin(ny * twoPi * 2) * 1.4) +
            0.22 * Math.cos(ny * twoPi * 4 - Math.cos(nx * twoPi * 3) * 1.2);
          const col = lerpRgb([42, 14, 16], [248, 108, 28], Math.pow(Math.max(0, magma), 2.1));
          const i = (y * size + x) * 4;
          ed[i] = col[0];
          ed[i + 1] = col[1];
          ed[i + 2] = col[2];
          ed[i + 3] = 255;
        }
      }
      ctx.putImageData(emberImg, 0, 0);

      // Overlapping seamless dragon scales (drawn across periodic row/col wrap)
      for (let r = -1; r <= rows + 1; r++) {
        const xOff = (r & 1) ? cellW * 0.5 : 0;
        for (let c = -1; c <= cols + 1; c++) {
          const cx = c * cellW + xOff;
          const cy = r * cellH;
          const rad = cellW * 0.54;

          const sg = ctx.createRadialGradient(cx, cy - rad * 0.18, rad * 0.1, cx, cy, rad);
          sg.addColorStop(0.0, '#6b201c');
          sg.addColorStop(0.55, '#3b1518');
          sg.addColorStop(0.88, '#1a0c0f');
          sg.addColorStop(1.0, '#ff6a1a');

          ctx.fillStyle = sg;
          ctx.beginPath();
          ctx.arc(cx, cy, rad, 0, Math.PI * 2);
          ctx.fill();

          // Glowing volcanic scale rim
          ctx.strokeStyle = 'rgba(255, 118, 36, 0.72)';
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.arc(cx, cy, rad - 1, 0.18 * Math.PI, 0.82 * Math.PI);
          ctx.stroke();
        }
      }
      drawSeamlessBrushedMicroGrain(ctx, size, 0.55);
    } else if (theme.pattern === 'kuronami') {
      // Kuronami // Ronin: Deep midnight-indigo forged Damascus steel with flowing sumi-ink & radiant violet water-ripple waves
      const img = ctx.createImageData(size, size);
      const data = img.data;
      const twoPi = Math.PI * 2;
      const deepInk: [number, number, number] = [18, 22, 46];
      const indigo: [number, number, number] = [56, 30, 118];
      const violetGlow: [number, number, number] = [186, 132, 255];
      const silverMist: [number, number, number] = [228, 236, 255];

      for (let y = 0; y < size; y++) {
        const ny = y / size;
        for (let x = 0; x < size; x++) {
          const nx = x / size;
          // Periodic domain-warped Damascus water ripples (100% seamless at all tile edges!)
          const warpX = Math.sin(ny * twoPi * 2) * 0.18 + Math.cos((nx + ny) * twoPi * 3) * 0.08;
          const warpY = Math.cos(nx * twoPi * 2) * 0.18 + Math.sin((nx - ny) * twoPi * 3) * 0.08;
          const wave = Math.sin((nx * 4 + ny * 2 + warpX * 2.4 + warpY * 1.8) * twoPi);
          const ridge = Math.pow(Math.abs(wave), 0.65);
          const crest = Math.pow(Math.max(0, Math.sin((nx * 4 + ny * 2 + warpX * 2.4 + warpY * 1.8) * twoPi)), 7);

          let col = lerpRgb(deepInk, indigo, ridge);
          if (crest > 0.08) {
            col = lerpRgb(col, violetGlow, Math.min(1, crest * 1.25));
          }
          const foam = Math.pow(Math.max(0, Math.cos((nx * 8 - ny * 4 + warpY * 3) * twoPi)), 12);
          if (foam > 0.15) {
            col = lerpRgb(col, silverMist, foam * 0.65);
          }

          const idx = (y * size + x) * 4;
          data[idx] = col[0];
          data[idx + 1] = col[1];
          data[idx + 2] = col[2];
          data[idx + 3] = 255;
        }
      }
      ctx.putImageData(img, 0, 0);
      drawSeamlessBrushedMicroGrain(ctx, size, 0.7);
    } else if (theme.pattern === 'reaver') {
      // Reaver // Wraith: Dark gothic forged obsidian-amethyst steel with spectral magenta-crimson veins
      const img = ctx.createImageData(size, size);
      const data = img.data;
      const twoPi = Math.PI * 2;
      const obsidian: [number, number, number] = [20, 16, 32];
      const darkPlum: [number, number, number] = [74, 24, 108];
      const wraithPink: [number, number, number] = [236, 72, 153];
      const emberCore: [number, number, number] = [255, 190, 232];

      for (let y = 0; y < size; y++) {
        const ny = y / size;
        for (let x = 0; x < size; x++) {
          const nx = x / size;
          const p1 = Math.sin((nx * 3 + ny * 2) * twoPi + Math.cos(ny * twoPi * 3) * 1.5);
          const p2 = Math.cos((nx * 2 - ny * 4) * twoPi + Math.sin(nx * twoPi * 2) * 1.4);
          const smoke = 0.5 + 0.5 * Math.sin((nx * 2 + ny * 2 + p1 * 0.3) * twoPi);
          // Sharp glowing wraith rune fissure where |p1 + p2| approaches 0
          const fissure = Math.max(0, 1 - Math.abs(p1 + p2 * 0.85) * 4.2);
          const core = Math.pow(fissure, 3.0);

          let col = lerpRgb(obsidian, darkPlum, smoke * 0.85);
          col = lerpRgb(col, wraithPink, fissure * 0.78);
          col = lerpRgb(col, emberCore, core * 0.8);

          const idx = (y * size + x) * 4;
          data[idx] = col[0];
          data[idx + 1] = col[1];
          data[idx + 2] = col[2];
          data[idx + 3] = 255;
        }
      }
      ctx.putImageData(img, 0, 0);
      drawSeamlessBrushedMicroGrain(ctx, size, 0.75);
    } else if (theme.pattern === 'iceland') {
      // Ice-Land // Avalanche: Crisp faceted glacier crystal Voronoi/diamond facets (100% seamless, zero wraparound glitches!)
      const img = ctx.createImageData(size, size);
      const data = img.data;
      const numPts = 28;
      const pts: Array<{ x: number; y: number; shade: number }> = [];
      for (let i = 0; i < numPts; i++) {
        pts.push({
          x: seededHash(i * 3.1 + 1.7),
          y: seededHash(i * 5.7 + 9.2),
          shade: seededHash(i * 7.3 + 4.4),
        });
      }
      const deepIce: [number, number, number] = [12, 92, 158];
      const midIce: [number, number, number] = [56, 189, 248];
      const frostPearl: [number, number, number] = [226, 246, 255];

      for (let y = 0; y < size; y++) {
        const ny = y / size;
        for (let x = 0; x < size; x++) {
          const nx = x / size;
          let d1 = 999;
          let d2 = 999;
          let bestShade = 0.5;
          for (let i = 0; i < numPts; i++) {
            let dx = Math.abs(nx - pts[i].x);
            let dy = Math.abs(ny - pts[i].y);
            if (dx > 0.5) dx = 1 - dx;
            if (dy > 0.5) dy = 1 - dy;
            const dist = Math.sqrt(dx * dx + dy * dy);
            if (dist < d1) {
              d2 = d1;
              d1 = dist;
              bestShade = pts[i].shade;
            } else if (dist < d2) {
              d2 = dist;
            }
          }
          const edge = Math.max(0, 1 - (d2 - d1) * 38);
          const facetTone = bestShade * 0.75 + Math.min(0.25, d1 * 1.4);
          let col = lerpRgb(deepIce, midIce, facetTone);
          if (bestShade > 0.62) {
            col = lerpRgb(col, frostPearl, (bestShade - 0.62) * 1.8);
          }
          // Crisp sparkling crystal facet seam
          col = lerpRgb(col, frostPearl, edge * 0.92);

          const idx = (y * size + x) * 4;
          data[idx] = col[0];
          data[idx + 1] = col[1];
          data[idx + 2] = col[2];
          data[idx + 3] = 255;
        }
      }
      ctx.putImageData(img, 0, 0);
      drawSeamlessBrushedMicroGrain(ctx, size, 0.45);
    } else if (theme.pattern === 'araxys') {
      // Araxys // Iridescence: Alien bio-metallic bronze-obsidian hexagonal armor scales with shimmering gold bevels
      ctx.fillStyle = '#1c1816';
      ctx.fillRect(0, 0, size, size);

      const cols = 8;
      const rows = 8;
      const cellW = size / cols;
      const cellH = size / rows;

      for (let r = -1; r <= rows + 1; r++) {
        const xOff = (r & 1) ? cellW * 0.5 : 0;
        for (let c = -1; c <= cols + 1; c++) {
          const cx = c * cellW + xOff;
          const cy = r * cellH;
          const rx = cellW * 0.48;
          const ry = cellH * 0.54;

          const hg = ctx.createLinearGradient(cx - rx, cy - ry, cx + rx, cy + ry);
          hg.addColorStop(0.0, '#d99a32');
          hg.addColorStop(0.32, '#693c14');
          hg.addColorStop(0.68, '#2b221e');
          hg.addColorStop(1.0, '#facc15');

          ctx.beginPath();
          for (let k = 0; k < 6; k++) {
            const a = (Math.PI / 3) * k - Math.PI / 6;
            const px = cx + Math.cos(a) * rx;
            const py = cy + Math.sin(a) * ry;
            if (k === 0) ctx.moveTo(px, py);
            else ctx.lineTo(px, py);
          }
          ctx.closePath();
          ctx.fillStyle = hg;
          ctx.fill();

          // Glowing alien gold armor bevel
          ctx.strokeStyle = '#fde047';
          ctx.globalAlpha = 0.72;
          ctx.lineWidth = 2;
          ctx.stroke();

          // Inner recessed dark core
          ctx.globalAlpha = 0.45;
          ctx.strokeStyle = '#120e0c';
          ctx.lineWidth = 3;
          ctx.stroke();
          ctx.globalAlpha = 1;
        }
      }
      drawSeamlessBrushedMicroGrain(ctx, size, 0.85);
    } else if (theme.pattern === 'blastx') {
      // BlastX // Kingdom Spec: Vibrant tactical-polymer orange & cobalt molded hex-cell pattern with crisp yellow accents
      const grad = ctx.createLinearGradient(0, 0, size, size);
      grad.addColorStop(0.0, c1);
      grad.addColorStop(0.5, '#f97316');
      grad.addColorStop(1.0, c1);
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, size, size);

      // Seamless cobalt molded tactical grip hex cells
      const tile = 64;
      for (let ty = 0; ty < size; ty += tile) {
        for (let tx = 0; tx < size; tx += tile) {
          const isAlt = ((tx / tile + ty / tile) & 1) === 0;
          ctx.fillStyle = isAlt ? c2 : '#ea580c';
          ctx.globalAlpha = isAlt ? 0.84 : 0.35;
          ctx.beginPath();
          ctx.roundRect(tx + 5, ty + 5, tile - 10, tile - 10, 8);
          ctx.fill();

          // Crisp yellow Kingdom Spec corner pip
          ctx.strokeStyle = c3;
          ctx.globalAlpha = 0.88;
          ctx.lineWidth = 2.5;
          ctx.beginPath();
          ctx.moveTo(tx + 12, ty + tile - 12);
          ctx.lineTo(tx + tile - 12, ty + 12);
          ctx.stroke();
        }
      }
      ctx.globalAlpha = 1;
      drawSeamlessBrushedMicroGrain(ctx, size, 0.55);
    } else if (theme.pattern === 'recon_camo') {
      // Recon // Luxury Camo: Authentic multi-scale seamless splinter military camouflage (zero boxy memory artifacts!)
      ctx.fillStyle = '#252d20';
      ctx.fillRect(0, 0, size, size);

      const camoColors = ['#3d5422', '#1d2429', '#5a6e34', '#2c362c', '#748545', '#191f24'];
      for (let i = 0; i < 42; i++) {
        const cx = seededHash(i * 2.3 + 1.1) * size;
        const cy = seededHash(i * 4.7 + 3.9) * size;
        const rx = 38 + seededHash(i * 6.1 + 2.4) * 58;
        const ry = 24 + seededHash(i * 8.3 + 5.7) * 42;
        const ang = seededHash(i * 9.7 + 0.8) * Math.PI * 2;
        const col = camoColors[i % camoColors.length];
        const sides = 5 + (i % 3);

        drawTiled(ctx, size, (ox, oy) => {
          ctx.save();
          ctx.translate(cx + ox, cy + oy);
          ctx.rotate(ang);
          ctx.fillStyle = col;
          ctx.beginPath();
          for (let s = 0; s < sides; s++) {
            const a = (s / sides) * Math.PI * 2;
            const jitter = 0.72 + seededHash(i * 17 + s * 3.3) * 0.45;
            const px = Math.cos(a) * rx * jitter;
            const py = Math.sin(a) * ry * jitter;
            if (s === 0) ctx.moveTo(px, py);
            else ctx.lineTo(px, py);
          }
          ctx.closePath();
          ctx.fill();
          ctx.restore();
        });
      }
      drawSeamlessBrushedMicroGrain(ctx, size, 0.95);
    } else {
      const grad = ctx.createLinearGradient(0, 0, size, size);
      grad.addColorStop(0, c2);
      grad.addColorStop(0.5, c1);
      grad.addColorStop(1, c2);
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, size, size);
      void rgb1;
      void rgb2;
      void rgb3;
      drawSeamlessBrushedMicroGrain(ctx, size, 0.9);
    }

    skinCanvasCache.set(baseKey, canvas);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.anisotropy = 8;
  tex.userData.sharedCache = true;
  tex.userData.scope = scope;
  tex.needsUpdate = true;
  skinTextureCache.set(scopedKey, tex);
  return tex;
}

/**
 * Disposes and evicts all GPU CanvasTexture handles associated with a destroyed WebGLRenderer scope
 * (while keeping CPU HTMLCanvasElement caches warm so the next renderer uploads cleanly in <0.1ms).
 */
export function clearWeaponSkinScopeTextures(scope: string): void {
  const prefix = `${scope}:`;
  for (const [key, tex] of [...skinTextureCache.entries()]) {
    if (key.startsWith(prefix)) {
      try {
        tex.dispose();
      } catch {
        // ignore
      }
      skinTextureCache.delete(key);
    }
  }
  const detail = weaponDetailMapsByScope.get(scope);
  if (detail) {
    try {
      detail.roughnessMap.dispose();
      detail.bumpMap.dispose();
    } catch {
      // ignore
    }
    weaponDetailMapsByScope.delete(scope);
  }
}

export function markWeaponSkinScopeTexturesNeedsUpdate(scope: string): void {
  const prefix = `${scope}:`;
  for (const [key, tex] of skinTextureCache.entries()) {
    if (key.startsWith(prefix)) {
      tex.needsUpdate = true;
    }
  }
  const detail = weaponDetailMapsByScope.get(scope);
  if (detail) {
    detail.roughnessMap.needsUpdate = true;
    detail.bumpMap.needsUpdate = true;
  }
}

export function markWeaponSkinTexturesNeedsUpdate(): void {
  for (const tex of skinTextureCache.values()) {
    tex.needsUpdate = true;
  }
  for (const entry of weaponDetailMapsByScope.values()) {
    entry.roughnessMap.needsUpdate = true;
    entry.bumpMap.needsUpdate = true;
  }
}

function blendHex(baseHex: number, mixHex: number, ratio: number): number {
  const c1 = new THREE.Color(baseHex);
  const c2 = new THREE.Color(mixHex);
  c1.lerp(c2, THREE.MathUtils.clamp(ratio, 0, 1));
  return c1.getHex();
}

/**
 * Resolves skin-matched tracer color for non-standard weapon skins (including chromas).
 */
export function getWeaponSkinTracerColor(
  weaponId: string,
  skinIdOverride?: string
): { hex: number; isCustomSkin: boolean } {
  const theme = getWeaponSkinTheme(weaponId, skinIdOverride);
  if (theme.pattern === 'standard') {
    return { hex: 0xffd180, isCustomSkin: false };
  }
  const baseGlow = theme.emissiveColor !== 0 ? theme.emissiveColor : theme.accentColor;
  const blended = blendHex(baseGlow, theme.accentColor, 0.35);
  const brightHex = blendHex(blended, 0xffffff, 0.16);
  return { hex: brightHex, isCustomSkin: true };
}

/**
 * Resolves skin-matched muzzle flash & dynamic light accent colors for non-standard skins.
 */
export function getWeaponSkinMuzzleFlashColors(
  weaponId: string,
  skinIdOverride?: string
): { flashColorHex: number; lightColorHex: number; coreColorHex: number } | null {
  const theme = getWeaponSkinTheme(weaponId, skinIdOverride);
  if (theme.pattern === 'standard') {
    return null;
  }
  const primaryGlow = theme.emissiveColor !== 0 ? theme.emissiveColor : theme.accentColor;
  const flashColorHex = blendHex(theme.accentColor, primaryGlow, 0.45);
  const lightColorHex = blendHex(primaryGlow, theme.accentColor, 0.5);
  const coreColorHex = blendHex(flashColorHex, 0xffffff, 0.62);
  return {
    flashColorHex,
    lightColorHex,
    coreColorHex,
  };
}

