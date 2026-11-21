import * as THREE from 'three';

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

export function getSelectedWeaponSkins(): Record<string, string> {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) return JSON.parse(raw);
  } catch {
    // ignore
  }
  return {};
}

export function getWeaponSkinId(weaponId: string): string {
  const map = getSelectedWeaponSkins();
  return map[weaponId] || map['*'] || 'standard';
}

export function getWeaponSkinTheme(weaponId: string): WeaponSkinTheme {
  const skinId = getWeaponSkinId(weaponId);
  return WEAPON_SKIN_THEMES.find(s => s.id === skinId) || WEAPON_SKIN_THEMES[0];
}

export function setWeaponSkinId(weaponId: string, skinId: string): void {
  try {
    const map = getSelectedWeaponSkins();
    map[weaponId] = skinId;
    localStorage.setItem(STORAGE_KEY, JSON.stringify(map));
    window.dispatchEvent(new CustomEvent('val-weapon-skin-changed', { detail: { weaponId, skinId } }));
  } catch {
    // ignore
  }
}

export function setAllWeaponsSkinId(skinId: string): void {
  try {
    const map: Record<string, string> = { '*': skinId };
    localStorage.setItem(STORAGE_KEY, JSON.stringify(map));
    window.dispatchEvent(new CustomEvent('val-weapon-skin-changed', { detail: { weaponId: '*', skinId } }));
  } catch {
    // ignore
  }
}

const skinTextureCache = new Map<string, THREE.CanvasTexture>();
let weaponDetailMapsCache: {
  roughnessMap: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
} | null = null;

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
    baseTop: '#333b48',
    baseMid: '#232934',
    baseBot: '#151922',
    panelLight: '#495466',
    panelDark: '#10141c',
    accent: '#c83b4a',
  },
  phantom: {
    baseTop: '#2c3646',
    baseMid: '#1d2532',
    baseBot: '#111722',
    panelLight: '#45546a',
    panelDark: '#0c1018',
    accent: '#1ea896',
  },
  operator: {
    baseTop: '#39414d',
    baseMid: '#252c36',
    baseBot: '#141820',
    panelLight: '#566274',
    panelDark: '#0f131a',
    accent: '#d97706',
  },
  sheriff: {
    baseTop: '#768294',
    baseMid: '#4c5666',
    baseBot: '#2e241f',
    panelLight: '#9ca8ba',
    panelDark: '#1c1816',
    accent: '#d4a259',
  },
  ghost: {
    baseTop: '#323a46',
    baseMid: '#1f2530',
    baseBot: '#13171f',
    panelLight: '#4b5566',
    panelDark: '#0e1218',
    accent: '#38bdf8',
  },
  classic: {
    baseTop: '#3f4857',
    baseMid: '#272e3a',
    baseBot: '#161b24',
    panelLight: '#5a667a',
    panelDark: '#11151d',
    accent: '#64748b',
  },
  spectre: {
    baseTop: '#344052',
    baseMid: '#212936',
    baseBot: '#131822',
    panelLight: '#4f5e75',
    panelDark: '#0d1119',
    accent: '#38bdf8',
  },
  odin: {
    baseTop: '#3c434f',
    baseMid: '#272d37',
    baseBot: '#161a21',
    panelLight: '#586171',
    panelDark: '#101318',
    accent: '#e11d48',
  },
  ares: {
    baseTop: '#3c464f',
    baseMid: '#273038',
    baseBot: '#151b21',
    panelLight: '#546472',
    panelDark: '#0f1419',
    accent: '#f59e0b',
  },
  knife: {
    baseTop: '#6b778a',
    baseMid: '#3a4352',
    baseBot: '#1b2029',
    panelLight: '#a6b3c7',
    panelDark: '#141820',
    accent: '#ff4655',
  },
};

function drawMachinedMetalOverlay(ctx: CanvasRenderingContext2D, accentHex: string, strong: boolean) {
  // Fine anisotropic brushed steel grain
  for (let y = 0; y < 512; y += 2) {
    const lum = ((y * 37) % 19) / 19;
    ctx.fillStyle =
      lum > 0.55
        ? `rgba(255,255,255,${strong ? 0.045 : 0.025})`
        : `rgba(0,0,0,${strong ? 0.065 : 0.035})`;
    ctx.fillRect(0, y, 512, 1);
  }

  // Machined receiver panel seams & beveled grooves across UV bands
  ctx.strokeStyle = 'rgba(0,0,0,0.42)';
  ctx.lineWidth = 2;
  const seamYs = [64, 148, 256, 356, 444];
  for (const sy of seamYs) {
    ctx.beginPath();
    ctx.moveTo(0, sy);
    ctx.lineTo(512, sy);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,0.12)';
    ctx.beginPath();
    ctx.moveTo(0, sy + 2);
    ctx.lineTo(512, sy + 2);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(0,0,0,0.42)';
  }

  // Vertical recessed vents / picatinny-style serrations
  for (let x = 24; x < 512; x += 64) {
    ctx.fillStyle = 'rgba(0,0,0,0.28)';
    ctx.fillRect(x, 70, 6, 70);
    ctx.fillStyle = 'rgba(255,255,255,0.09)';
    ctx.fillRect(x + 6, 70, 2, 70);
  }

  // Grip knurling crosshatch band in lower UV zone
  ctx.strokeStyle = 'rgba(0,0,0,0.22)';
  ctx.lineWidth = 1;
  for (let i = -128; i < 640; i += 12) {
    ctx.beginPath();
    ctx.moveTo(i, 360);
    ctx.lineTo(i + 80, 440);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(i + 80, 360);
    ctx.lineTo(i, 440);
    ctx.stroke();
  }

  // Subtle machined hex bolts & tactical accent pinstripe
  ctx.fillStyle = 'rgba(220,232,245,0.26)';
  for (let x = 32; x < 512; x += 96) {
    ctx.beginPath();
    ctx.arc(x, 168, 4.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(0,0,0,0.5)';
    ctx.beginPath();
    ctx.arc(x, 168, 2.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(220,232,245,0.26)';
  }

  ctx.fillStyle = accentHex;
  ctx.globalAlpha = strong ? 0.72 : 0.45;
  ctx.fillRect(0, 248, 512, 7);
  ctx.globalAlpha = 1;
}

export function getWeaponDetailMaps(): {
  roughnessMap: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
} {
  if (weaponDetailMapsCache) return weaponDetailMapsCache;

  // Linear Roughness Map (darker = shinier brushed metal, brighter = matte tactical polymer)
  const rCanvas = document.createElement('canvas');
  rCanvas.width = 512;
  rCanvas.height = 512;
  const rCtx = rCanvas.getContext('2d')!;
  rCtx.fillStyle = '#6e6e6e';
  rCtx.fillRect(0, 0, 512, 512);
  // Satin brushed upper receiver band
  rCtx.fillStyle = '#4e4e4e';
  rCtx.fillRect(0, 0, 512, 160);
  // Matte polymer lower grip band
  rCtx.fillStyle = '#b4b4b4';
  rCtx.fillRect(0, 356, 512, 156);
  // Brushed directional grain
  for (let y = 0; y < 512; y += 2) {
    const shade = 82 + ((y * 29) % 44);
    rCtx.fillStyle = `rgba(${shade},${shade},${shade},0.22)`;
    rCtx.fillRect(0, y, 512, 1);
  }
  // Panel grooves (rougher recessed lines)
  rCtx.fillStyle = '#d8d8d8';
  for (const sy of [64, 148, 256, 356, 444]) {
    rCtx.fillRect(0, sy, 512, 3);
  }

  const roughnessMap = new THREE.CanvasTexture(rCanvas);
  roughnessMap.wrapS = THREE.RepeatWrapping;
  roughnessMap.wrapT = THREE.RepeatWrapping;
  roughnessMap.anisotropy = 8;
  roughnessMap.userData.sharedCache = true;
  roughnessMap.needsUpdate = true;

  // Linear Bump Map (beveled seams, serrations, grip knurling)
  const bCanvas = document.createElement('canvas');
  bCanvas.width = 512;
  bCanvas.height = 512;
  const bCtx = bCanvas.getContext('2d')!;
  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, 512, 512);
  for (let y = 0; y < 512; y += 3) {
    const v = 120 + ((y * 17) % 18);
    bCtx.fillStyle = `rgb(${v},${v},${v})`;
    bCtx.fillRect(0, y, 512, 1);
  }
  bCtx.fillStyle = '#383838';
  for (const sy of [64, 148, 256, 356, 444]) {
    bCtx.fillRect(0, sy, 512, 3);
  }
  bCtx.fillStyle = '#c8c8c8';
  for (const sy of [64, 148, 256, 356, 444]) {
    bCtx.fillRect(0, sy + 3, 512, 2);
  }
  for (let x = 24; x < 512; x += 64) {
    bCtx.fillStyle = '#404040';
    bCtx.fillRect(x, 70, 6, 70);
  }
  bCtx.strokeStyle = '#505050';
  bCtx.lineWidth = 1.5;
  for (let i = -128; i < 640; i += 12) {
    bCtx.beginPath();
    bCtx.moveTo(i, 360);
    bCtx.lineTo(i + 80, 440);
    bCtx.stroke();
    bCtx.beginPath();
    bCtx.moveTo(i + 80, 360);
    bCtx.lineTo(i, 440);
    bCtx.stroke();
  }

  const bumpMap = new THREE.CanvasTexture(bCanvas);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.anisotropy = 8;
  bumpMap.userData.sharedCache = true;
  bumpMap.needsUpdate = true;

  weaponDetailMapsCache = { roughnessMap, bumpMap };
  return weaponDetailMapsCache;
}

export function getWeaponSkinTexture(
  theme: WeaponSkinTheme,
  weaponId?: string
): THREE.CanvasTexture {
  const cacheKey =
    theme.id === 'standard' && weaponId && STANDARD_WEAPON_PALETTES[weaponId]
      ? `standard:${weaponId}`
      : theme.id;
  const cached = skinTextureCache.get(cacheKey);
  if (cached) return cached;

  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  const c1 = '#' + theme.primaryColor.toString(16).padStart(6, '0');
  const c2 = '#' + theme.secondaryColor.toString(16).padStart(6, '0');
  const c3 = '#' + theme.accentColor.toString(16).padStart(6, '0');

  if (theme.pattern === 'standard') {
    const pal = (weaponId && STANDARD_WEAPON_PALETTES[weaponId]) || {
      baseTop: '#3a4352',
      baseMid: '#252c37',
      baseBot: '#151a22',
      panelLight: '#525f73',
      panelDark: '#10141c',
      accent: '#64748b',
    };
    // Multi-zone gunmetal/polymer albedo so UV islands pick up realistic 2-tone receiver vs furniture contrast
    const grad = ctx.createLinearGradient(0, 0, 0, 512);
    grad.addColorStop(0.0, pal.panelLight);
    grad.addColorStop(0.28, pal.baseTop);
    grad.addColorStop(0.56, pal.baseMid);
    grad.addColorStop(0.78, pal.baseBot);
    grad.addColorStop(1.0, pal.panelDark);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 512, 512);

    // Subtle machined steel highlight blocks across UV quadrants
    ctx.fillStyle = pal.panelLight;
    ctx.globalAlpha = 0.28;
    ctx.fillRect(0, 14, 240, 48);
    ctx.fillRect(268, 152, 230, 88);
    ctx.fillStyle = pal.panelDark;
    ctx.globalAlpha = 0.36;
    ctx.fillRect(0, 356, 512, 92);
    ctx.globalAlpha = 1;

    drawMachinedMetalOverlay(ctx, pal.accent, true);
  } else {
    // Base gradient
    const grad = ctx.createLinearGradient(0, 0, 512, 512);
    grad.addColorStop(0, c2);
    grad.addColorStop(0.55, c1);
    grad.addColorStop(1, c2);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 512, 512);

    // Pattern overlays matching UV islands
    if (theme.pattern === 'luxury_gold' || theme.pattern === 'araxys') {
      ctx.strokeStyle = c3;
      ctx.lineWidth = 6;
      for (let i = -512; i < 1024; i += 48) {
        ctx.beginPath();
        ctx.moveTo(i, 0);
        ctx.lineTo(i + 256, 512);
        ctx.stroke();
      }
      ctx.fillStyle = c3;
      ctx.fillRect(0, 210, 512, 24);
      ctx.fillRect(0, 380, 512, 14);
    } else if (theme.pattern === 'fantasy_fire' || theme.pattern === 'reaver') {
      for (let i = 0; i < 28; i++) {
        const x = (i * 73) % 512;
        const y = (i * 119) % 512;
        const r = 30 + (i % 5) * 18;
        const rg = ctx.createRadialGradient(x, y, 2, x, y, r);
        rg.addColorStop(0, c3);
        rg.addColorStop(0.5, c1);
        rg.addColorStop(1, 'transparent');
        ctx.fillStyle = rg;
        ctx.beginPath();
        ctx.arc(x, y, r, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (theme.pattern === 'iceland' || theme.pattern === 'kuronami') {
      ctx.strokeStyle = c3;
      ctx.lineWidth = 4;
      for (let i = 0; i < 36; i++) {
        const x1 = (i * 97) % 512;
        const y1 = (i * 53) % 512;
        ctx.beginPath();
        ctx.moveTo(x1, y1);
        ctx.lineTo((x1 + 80) % 512, (y1 + 45) % 512);
        ctx.lineTo((x1 + 30) % 512, (y1 + 95) % 512);
        ctx.closePath();
        ctx.stroke();
      }
    } else if (theme.pattern === 'recon_camo') {
      const colors = [c1, c2, c3, '#27272a'];
      for (let i = 0; i < 64; i++) {
        ctx.fillStyle = colors[i % colors.length];
        ctx.fillRect((i * 83) % 480, (i * 47) % 480, 64, 38);
      }
    } else if (theme.pattern === 'blastx') {
      ctx.fillStyle = c1;
      ctx.fillRect(0, 0, 512, 256);
      ctx.fillStyle = c2;
      ctx.fillRect(0, 256, 512, 256);
      ctx.fillStyle = c3;
      ctx.fillRect(0, 232, 512, 48);
    }

    drawMachinedMetalOverlay(ctx, c3, false);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 8;
  tex.userData.sharedCache = true;
  tex.needsUpdate = true;
  skinTextureCache.set(cacheKey, tex);
  return tex;
}

export function markWeaponSkinTexturesNeedsUpdate(): void {
  for (const tex of skinTextureCache.values()) {
    tex.needsUpdate = true;
  }
  if (weaponDetailMapsCache) {
    weaponDetailMapsCache.roughnessMap.needsUpdate = true;
    weaponDetailMapsCache.bumpMap.needsUpdate = true;
  }
}
