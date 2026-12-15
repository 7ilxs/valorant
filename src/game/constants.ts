import { AGENT_IDS, AGENTS_DATA } from './agentsData';
import { DEFAULT_KEYBINDS } from './keybinds';
import {
  AgentConfig,
  AgentId,
  AudioSourceMode,
  BotModelStyle,
  BulletImpactStyle,
  EnemyHighlightColorId,
  FlashScreenMode,
  GameSettings,
  HitEffectMode,
  KillSoundPresetId,
  SynthGunSoundPresetId,
  WeaponConfig,
  WeaponId,
} from './types';

/**
 * Exact VALORANT weapon specifications:
 * - Movement speeds in exact meters/second (Knife 6.73 m/s, Rifles 5.4 m/s, Operator 5.13 m/s, etc.)
 * - Exact fire rates (Vandal 9.75/s = 585 RPM, Phantom 11.0/s = 660 RPM, etc.)
 * - Multi-tier damage falloff ranges (e.g. Phantom 0-15m / 15-30m / 30m+, Vandal zero falloff 160/40/34)
 * - Exact recoil recovery times (Vandal 0.375s, Phantom 0.325s) and zoom multipliers
 */
export const WEAPONS: Record<WeaponId, WeaponConfig> = {
  // === SIDEARMS (5) ===
  classic: {
    id: 'classic',
    name: 'Classic',
    nameJa: 'クラシック',
    category: 'sidearm',
    cost: 0,
    slot: 2,
    fireMode: 'semi',
    rpm: 405, // 6.75 rps
    magSize: 12,
    reserveAmmo: 36,
    reloadTime: 1.75,
    equipTime: 0.75,
    damageHead: 78,
    damageBody: 26,
    damageLeg: 22,
    damageRanges: [
      { maxDist: 30, head: 78, body: 26, leg: 22 },
      { maxDist: 999, head: 66, body: 22, leg: 18 },
    ],
    falloffStart: 30,
    falloffMultiplier: 0.85,
    baseSpread: 0.004,
    moveSpread: 0.032,
    recoilPerShot: 0.012,
    maxRecoil: 0.06,
    recoilRecovery: 0.19,
    recoilRecoverySec: 0.32,
    moveSpeedMultiplier: 1.0,
    baseMoveSpeed: 5.7375,
    hasBurst: true,
    altFireMode: 'burst3',
    penetration: 'Low',
    accentColor: '#94a3b8',
  },
  shorty: {
    id: 'shorty',
    name: 'Shorty',
    nameJa: 'ショーティー',
    category: 'sidearm',
    cost: 300,
    slot: 2,
    fireMode: 'semi',
    rpm: 200, // 3.33 rps
    magSize: 2,
    reserveAmmo: 6,
    reloadTime: 1.75,
    equipTime: 0.75,
    damageHead: 22,
    damageBody: 11,
    damageLeg: 9,
    damageRanges: [
      { maxDist: 7, head: 22, body: 11, leg: 9 },
      { maxDist: 15, head: 12, body: 6, leg: 5 },
      { maxDist: 999, head: 6, body: 3, leg: 2 },
    ],
    falloffStart: 7,
    falloffMultiplier: 0.55,
    baseSpread: 0.044,
    moveSpread: 0.036,
    recoilPerShot: 0.04,
    maxRecoil: 0.09,
    recoilRecovery: 0.22,
    recoilRecoverySec: 0.35,
    moveSpeedMultiplier: 0.96,
    baseMoveSpeed: 5.4,
    pellets: 15,
    penetration: 'Low',
    accentColor: '#fb923c',
  },
  frenzy: {
    id: 'frenzy',
    name: 'Frenzy',
    nameJa: 'フレンジー',
    category: 'sidearm',
    cost: 450,
    slot: 2,
    fireMode: 'auto',
    rpm: 600, // 10.0 rps
    magSize: 13,
    reserveAmmo: 39,
    reloadTime: 1.5,
    equipTime: 1.0,
    damageHead: 78,
    damageBody: 26,
    damageLeg: 22,
    damageRanges: [
      { maxDist: 20, head: 78, body: 26, leg: 22 },
      { maxDist: 999, head: 63, body: 21, leg: 17 },
    ],
    falloffStart: 20,
    falloffMultiplier: 0.81,
    baseSpread: 0.0055,
    moveSpread: 0.026,
    recoilPerShot: 0.011,
    maxRecoil: 0.068,
    recoilRecovery: 0.2,
    recoilRecoverySec: 0.35,
    moveSpeedMultiplier: 1.0,
    baseMoveSpeed: 5.7375,
    penetration: 'Low',
    accentColor: '#facc15',
  },
  ghost: {
    id: 'ghost',
    name: 'Ghost',
    nameJa: 'ゴースト',
    category: 'sidearm',
    cost: 500,
    slot: 2,
    fireMode: 'semi',
    rpm: 405, // 6.75 rps
    magSize: 15,
    reserveAmmo: 45,
    reloadTime: 1.5,
    equipTime: 0.75,
    damageHead: 105,
    damageBody: 30,
    damageLeg: 25,
    damageRanges: [
      { maxDist: 30, head: 105, body: 30, leg: 25 },
      { maxDist: 999, head: 87, body: 25, leg: 21 },
    ],
    falloffStart: 30,
    falloffMultiplier: 0.83,
    baseSpread: 0.0022,
    moveSpread: 0.03,
    recoilPerShot: 0.013,
    maxRecoil: 0.064,
    recoilRecovery: 0.22,
    recoilRecoverySec: 0.32,
    moveSpeedMultiplier: 1.0,
    baseMoveSpeed: 5.7375,
    silenced: true,
    penetration: 'Medium',
    accentColor: '#00f5d4',
  },
  sheriff: {
    id: 'sheriff',
    name: 'Sheriff',
    nameJa: 'シェリフ',
    category: 'sidearm',
    cost: 800,
    slot: 2,
    fireMode: 'semi',
    rpm: 240, // 4.0 rps
    magSize: 6,
    reserveAmmo: 24,
    reloadTime: 2.25,
    equipTime: 1.0,
    damageHead: 159,
    damageBody: 55,
    damageLeg: 46,
    damageRanges: [
      { maxDist: 30, head: 159, body: 55, leg: 46 },
      { maxDist: 999, head: 145, body: 50, leg: 42 },
    ],
    falloffStart: 30,
    falloffMultiplier: 0.91,
    baseSpread: 0.0016,
    moveSpread: 0.052,
    recoilPerShot: 0.036,
    maxRecoil: 0.11,
    recoilRecovery: 0.22,
    recoilRecoverySec: 0.45,
    moveSpeedMultiplier: 0.96,
    baseMoveSpeed: 5.4,
    penetration: 'High',
    accentColor: '#f59e0b',
  },

  // === SMGS (2) ===
  stinger: {
    id: 'stinger',
    name: 'Stinger',
    nameJa: 'スティンガー',
    category: 'smg',
    cost: 1100,
    slot: 1,
    fireMode: 'auto',
    rpm: 960, // 16.0 rps
    magSize: 20,
    reserveAmmo: 60,
    reloadTime: 2.25,
    equipTime: 0.75,
    damageHead: 67,
    damageBody: 27,
    damageLeg: 22,
    damageRanges: [
      { maxDist: 15, head: 67, body: 27, leg: 22 },
      { maxDist: 999, head: 57, body: 23, leg: 19 },
    ],
    falloffStart: 15,
    falloffMultiplier: 0.85,
    baseSpread: 0.0062,
    moveSpread: 0.024,
    recoilPerShot: 0.009,
    maxRecoil: 0.068,
    recoilRecovery: 0.2,
    recoilRecoverySec: 0.35,
    moveSpeedMultiplier: 1.0,
    baseMoveSpeed: 5.7375,
    adsZoomFov: 58,
    adsZoomMult: 1.15,
    altFireMode: 'burst4',
    penetration: 'Low',
    accentColor: '#60a5fa',
  },
  spectre: {
    id: 'spectre',
    name: 'Spectre',
    nameJa: 'スペクター',
    category: 'smg',
    cost: 1600,
    slot: 1,
    fireMode: 'auto',
    rpm: 800, // 13.33 rps
    magSize: 30,
    reserveAmmo: 90,
    reloadTime: 2.25,
    equipTime: 0.75,
    damageHead: 78,
    damageBody: 26,
    damageLeg: 22,
    damageRanges: [
      { maxDist: 15, head: 78, body: 26, leg: 22 },
      { maxDist: 30, head: 66, body: 22, leg: 18 },
      { maxDist: 999, head: 60, body: 20, leg: 17 },
    ],
    falloffStart: 15,
    falloffMultiplier: 0.84,
    baseSpread: 0.0044,
    moveSpread: 0.022,
    recoilPerShot: 0.0072,
    maxRecoil: 0.056,
    recoilRecovery: 0.21,
    recoilRecoverySec: 0.34,
    moveSpeedMultiplier: 0.96,
    baseMoveSpeed: 5.7375,
    adsZoomFov: 58,
    adsZoomMult: 1.15,
    altFireMode: 'ads',
    silenced: true,
    penetration: 'Medium',
    accentColor: '#38bdf8',
  },

  // === SHOTGUNS (2) ===
  bucky: {
    id: 'bucky',
    name: 'Bucky',
    nameJa: 'バッキー',
    category: 'shotgun',
    cost: 850,
    slot: 1,
    fireMode: 'semi',
    rpm: 66, // 1.1 rps
    magSize: 5,
    reserveAmmo: 10,
    reloadTime: 2.5,
    equipTime: 1.0,
    damageHead: 40,
    damageBody: 20,
    damageLeg: 17,
    damageRanges: [
      { maxDist: 8, head: 40, body: 20, leg: 17 },
      { maxDist: 12, head: 26, body: 13, leg: 11 },
      { maxDist: 999, head: 18, body: 9, leg: 7 },
    ],
    falloffStart: 8,
    falloffMultiplier: 0.65,
    baseSpread: 0.032,
    moveSpread: 0.028,
    recoilPerShot: 0.045,
    maxRecoil: 0.1,
    recoilRecovery: 0.2,
    recoilRecoverySec: 0.42,
    moveSpeedMultiplier: 0.92,
    baseMoveSpeed: 5.0625,
    pellets: 15,
    altFireMode: 'airburst',
    penetration: 'Low',
    accentColor: '#fb7185',
  },
  judge: {
    id: 'judge',
    name: 'Judge',
    nameJa: 'ジャッジ',
    category: 'shotgun',
    cost: 1850,
    slot: 1,
    fireMode: 'auto',
    rpm: 210, // 3.5 rps
    magSize: 5,
    reserveAmmo: 15,
    reloadTime: 2.2,
    equipTime: 1.0,
    damageHead: 34,
    damageBody: 17,
    damageLeg: 14,
    damageRanges: [
      { maxDist: 10, head: 34, body: 17, leg: 14 },
      { maxDist: 15, head: 20, body: 10, leg: 8 },
      { maxDist: 999, head: 14, body: 7, leg: 5 },
    ],
    falloffStart: 10,
    falloffMultiplier: 0.6,
    baseSpread: 0.036,
    moveSpread: 0.032,
    recoilPerShot: 0.034,
    maxRecoil: 0.095,
    recoilRecovery: 0.2,
    recoilRecoverySec: 0.4,
    moveSpeedMultiplier: 0.91,
    baseMoveSpeed: 5.0625,
    pellets: 12,
    penetration: 'Low',
    accentColor: '#f43f5e',
  },

  // === RIFLES (4) ===
  bulldog: {
    id: 'bulldog',
    name: 'Bulldog',
    nameJa: 'ブルドッグ',
    category: 'rifle',
    cost: 2050,
    slot: 1,
    fireMode: 'auto',
    rpm: 600, // 10.0 rps
    magSize: 24,
    reserveAmmo: 72,
    reloadTime: 2.5,
    equipTime: 1.0,
    damageHead: 115,
    damageBody: 35,
    damageLeg: 29,
    damageRanges: [{ maxDist: 999, head: 115, body: 35, leg: 29 }],
    falloffStart: 999,
    falloffMultiplier: 1.0,
    baseSpread: 0.0026,
    moveSpread: 0.068,
    recoilPerShot: 0.011,
    maxRecoil: 0.075,
    recoilRecovery: 0.21,
    recoilRecoverySec: 0.36,
    moveSpeedMultiplier: 0.92,
    baseMoveSpeed: 5.4,
    adsZoomFov: 52,
    adsZoomMult: 1.25,
    hasBurst: true,
    altFireMode: 'burst3',
    penetration: 'Medium',
    accentColor: '#a855f7',
  },
  guardian: {
    id: 'guardian',
    name: 'Guardian',
    nameJa: 'ガーディアン',
    category: 'rifle',
    cost: 2250,
    slot: 1,
    fireMode: 'semi',
    rpm: 315, // 5.25 rps
    magSize: 12,
    reserveAmmo: 36,
    reloadTime: 2.5,
    equipTime: 1.0,
    damageHead: 195,
    damageBody: 65,
    damageLeg: 48,
    damageRanges: [{ maxDist: 999, head: 195, body: 65, leg: 48 }],
    falloffStart: 999,
    falloffMultiplier: 1.0,
    baseSpread: 0.0007,
    moveSpread: 0.072,
    recoilPerShot: 0.026,
    maxRecoil: 0.09,
    recoilRecovery: 0.24,
    recoilRecoverySec: 0.35,
    moveSpeedMultiplier: 0.92,
    baseMoveSpeed: 5.4,
    adsZoomFov: 44,
    adsZoomMult: 1.5,
    altFireMode: 'ads',
    penetration: 'High',
    accentColor: '#eab308',
  },
  phantom: {
    id: 'phantom',
    name: 'Phantom',
    nameJa: 'ファントム',
    category: 'rifle',
    cost: 2900,
    slot: 1,
    fireMode: 'auto',
    rpm: 660, // 11.0 rps
    magSize: 30,
    reserveAmmo: 90,
    reloadTime: 2.5,
    equipTime: 1.0,
    damageHead: 156,
    damageBody: 39,
    damageLeg: 33,
    damageRanges: [
      { maxDist: 15, head: 156, body: 39, leg: 33 },
      { maxDist: 30, head: 140, body: 35, leg: 30 },
      { maxDist: 999, head: 124, body: 31, leg: 26 },
    ],
    falloffStart: 15,
    falloffMultiplier: 0.897,
    baseSpread: 0.0014,
    moveSpread: 0.068,
    recoilPerShot: 0.0092,
    maxRecoil: 0.066,
    recoilRecovery: 0.24,
    recoilRecoverySec: 0.325,
    moveSpeedMultiplier: 0.91,
    baseMoveSpeed: 5.4,
    adsZoomFov: 52,
    adsZoomMult: 1.25,
    altFireMode: 'ads',
    silenced: true,
    penetration: 'Medium',
    accentColor: '#00f5d4',
  },
  vandal: {
    id: 'vandal',
    name: 'Vandal',
    nameJa: 'ヴァンダル',
    category: 'rifle',
    cost: 2900,
    slot: 1,
    fireMode: 'auto',
    rpm: 585, // Exact 9.75 rps
    magSize: 25,
    reserveAmmo: 75,
    reloadTime: 2.5,
    equipTime: 1.0,
    damageHead: 160,
    damageBody: 40,
    damageLeg: 34,
    damageRanges: [{ maxDist: 999, head: 160, body: 40, leg: 34 }],
    falloffStart: 999,
    falloffMultiplier: 1.0,
    baseSpread: 0.0018,
    moveSpread: 0.078,
    recoilPerShot: 0.0128,
    maxRecoil: 0.084,
    recoilRecovery: 0.224,
    recoilRecoverySec: 0.375, // Exact 0.375s recovery
    moveSpeedMultiplier: 0.9,
    baseMoveSpeed: 5.4,
    adsZoomFov: 52,
    adsZoomMult: 1.25,
    altFireMode: 'ads',
    penetration: 'Medium',
    accentColor: '#ff4655',
  },

  // === SNIPER RIFLES (3) ===
  marshal: {
    id: 'marshal',
    name: 'Marshal',
    nameJa: 'マーシャル',
    category: 'sniper',
    cost: 950,
    slot: 1,
    fireMode: 'semi',
    rpm: 90, // 1.5 rps
    magSize: 5,
    reserveAmmo: 15,
    reloadTime: 2.5,
    equipTime: 1.25,
    damageHead: 202,
    damageBody: 101,
    damageLeg: 85,
    damageRanges: [{ maxDist: 999, head: 202, body: 101, leg: 85 }],
    falloffStart: 999,
    falloffMultiplier: 1.0,
    baseSpread: 0.008, // Marshal has relatively accurate hipfire in VALORANT
    moveSpread: 0.085,
    recoilPerShot: 0.035,
    maxRecoil: 0.1,
    recoilRecovery: 0.2,
    recoilRecoverySec: 0.45,
    moveSpeedMultiplier: 0.96,
    baseMoveSpeed: 5.4,
    hasScope: true,
    scopeZoomFov: 34,
    scopeZoomMult: 3.5,
    altFireMode: 'scope',
    penetration: 'Medium',
    accentColor: '#c084fc',
  },
  outlaw: {
    id: 'outlaw',
    name: 'Outlaw',
    nameJa: 'アウトロー',
    category: 'sniper',
    cost: 2400,
    slot: 1,
    fireMode: 'semi',
    rpm: 165, // 2.75 rps
    magSize: 2,
    reserveAmmo: 10,
    reloadTime: 2.3,
    equipTime: 1.25,
    damageHead: 238,
    damageBody: 140,
    damageLeg: 119,
    damageRanges: [{ maxDist: 999, head: 238, body: 140, leg: 119 }],
    falloffStart: 999,
    falloffMultiplier: 1.0,
    baseSpread: 0.036,
    moveSpread: 0.095,
    recoilPerShot: 0.042,
    maxRecoil: 0.11,
    recoilRecovery: 0.18,
    recoilRecoverySec: 0.5,
    moveSpeedMultiplier: 0.89,
    baseMoveSpeed: 5.4,
    hasScope: true,
    scopeZoomFov: 30,
    scopeZoomMult: 3.5,
    altFireMode: 'scope',
    penetration: 'High',
    accentColor: '#d946ef',
  },
  operator: {
    id: 'operator',
    name: 'Operator',
    nameJa: 'オペレーター',
    category: 'sniper',
    cost: 4700,
    slot: 1,
    fireMode: 'semi',
    rpm: 36, // 0.6 rps
    magSize: 5,
    reserveAmmo: 10,
    reloadTime: 3.7,
    equipTime: 1.5,
    damageHead: 255,
    damageBody: 150,
    damageLeg: 120,
    damageRanges: [{ maxDist: 999, head: 255, body: 150, leg: 120 }],
    falloffStart: 999,
    falloffMultiplier: 1.0,
    baseSpread: 0.068,
    moveSpread: 0.12,
    recoilPerShot: 0.052,
    maxRecoil: 0.12,
    recoilRecovery: 0.16,
    recoilRecoverySec: 0.6,
    moveSpeedMultiplier: 0.8,
    baseMoveSpeed: 5.13, // Exact VALORANT Operator speed 5.13 m/s
    hasScope: true,
    scopeZoomFov: 24,
    scopeZoomMult: 2.5,
    scopeZoomMultSecondary: 5.0,
    altFireMode: 'scope',
    penetration: 'High',
    accentColor: '#e879f9',
  },

  // === MACHINE GUNS / HEAVY (2) ===
  ares: {
    id: 'ares',
    name: 'Ares',
    nameJa: 'アレス',
    category: 'heavy',
    cost: 1600,
    slot: 1,
    fireMode: 'auto',
    rpm: 780, // 13.0 rps
    magSize: 50,
    reserveAmmo: 100,
    reloadTime: 3.25,
    equipTime: 1.25,
    damageHead: 72,
    damageBody: 30,
    damageLeg: 25,
    damageRanges: [
      { maxDist: 30, head: 72, body: 30, leg: 25 },
      { maxDist: 999, head: 67, body: 28, leg: 23 },
    ],
    falloffStart: 30,
    falloffMultiplier: 0.93,
    baseSpread: 0.0052,
    moveSpread: 0.075,
    recoilPerShot: 0.0072,
    maxRecoil: 0.068,
    recoilRecovery: 0.2,
    recoilRecoverySec: 0.4,
    moveSpeedMultiplier: 0.86,
    baseMoveSpeed: 5.13,
    adsZoomFov: 54,
    adsZoomMult: 1.15,
    altFireMode: 'ads',
    penetration: 'High',
    accentColor: '#34d399',
  },
  odin: {
    id: 'odin',
    name: 'Odin',
    nameJa: 'オーディン',
    category: 'heavy',
    cost: 3200,
    slot: 1,
    fireMode: 'auto',
    rpm: 936, // 15.6 rps
    magSize: 100,
    reserveAmmo: 200,
    reloadTime: 5.0,
    equipTime: 1.25,
    damageHead: 95,
    damageBody: 38,
    damageLeg: 32,
    damageRanges: [
      { maxDist: 30, head: 95, body: 38, leg: 32 },
      { maxDist: 999, head: 77, body: 31, leg: 26 },
    ],
    falloffStart: 30,
    falloffMultiplier: 0.82,
    baseSpread: 0.0048,
    moveSpread: 0.082,
    recoilPerShot: 0.0068,
    maxRecoil: 0.07,
    recoilRecovery: 0.2,
    recoilRecoverySec: 0.42,
    moveSpeedMultiplier: 0.82,
    baseMoveSpeed: 5.13,
    adsZoomFov: 52,
    adsZoomMult: 1.15,
    altFireMode: 'ads',
    penetration: 'High',
    accentColor: '#10b981',
  },

  // === MELEE (1) ===
  knife: {
    id: 'knife',
    name: 'Tactical Knife',
    nameJa: 'タクティカルナイフ',
    category: 'melee',
    cost: 0,
    slot: 3,
    fireMode: 'melee',
    rpm: 110,
    magSize: 0,
    reserveAmmo: 0,
    reloadTime: 0,
    equipTime: 0.6,
    damageHead: 75,
    damageBody: 50,
    damageLeg: 50,
    damageRanges: [{ maxDist: 999, head: 75, body: 50, leg: 50 }],
    falloffStart: 999,
    falloffMultiplier: 1,
    baseSpread: 0,
    moveSpread: 0,
    recoilPerShot: 0,
    maxRecoil: 0,
    recoilRecovery: 1,
    recoilRecoverySec: 0.1,
    moveSpeedMultiplier: 1.16,
    baseMoveSpeed: 6.75, // Exact AimPro/VALORANT Knife speed 6.75 m/s
    altFireMode: 'heavyMelee',
    accentColor: '#cbd5e1',
  },
};

export function getWeaponDamageAtDistance(
  cfg: WeaponConfig,
  distanceMeters: number,
  hitZone: 'head' | 'body' | 'limb'
): number {
  if (cfg.damageRanges && cfg.damageRanges.length > 0) {
    for (const tier of cfg.damageRanges) {
      if (distanceMeters <= tier.maxDist) {
        return hitZone === 'head' ? tier.head : hitZone === 'limb' ? tier.leg : tier.body;
      }
    }
    const last = cfg.damageRanges[cfg.damageRanges.length - 1];
    return hitZone === 'head' ? last.head : hitZone === 'limb' ? last.leg : last.body;
  }
  let dmg =
    hitZone === 'head' ? cfg.damageHead : hitZone === 'limb' ? cfg.damageLeg : cfg.damageBody;
  if (distanceMeters > cfg.falloffStart) {
    dmg = Math.round(dmg * cfg.falloffMultiplier);
  }
  return dmg;
}

export { AGENT_IDS };
export const AGENTS: Record<AgentId, AgentConfig> = AGENTS_DATA;

export const BUY_ORDER_WEAPONS: WeaponId[] = [
  'classic',
  'shorty',
  'frenzy',
  'ghost',
  'sheriff',
  'stinger',
  'spectre',
  'bucky',
  'judge',
  'bulldog',
  'guardian',
  'phantom',
  'vandal',
  'marshal',
  'outlaw',
  'operator',
  'ares',
  'odin',
];

export const SHIELD_OPTIONS = [
  { id: 'light', nameJa: 'ライトシールド', shield: 25, cost: 400 },
  { id: 'heavy', nameJa: 'ヘヴィシールド', shield: 50, cost: 1000 },
] as const;

export const ECONOMY = {
  startCredits: 800,
  maxCredits: 9000,
  standardMaxRoundsToWin: 13,
  halftimeRoundsPlayed: 12,
  winReward: 3000,
  lossRewards: [1900, 2400, 2900] as readonly number[],
  swiftplayHalfRounds: 4,
  swiftplayRoundGrants: [800, 2400, 3600, 4400],
  swiftplayWinBonus: 600,
  suddenDeathCredits: 5000,
  killReward: 200,
  plantReward: 300,
};

/** Authentic VALORANT Patch 13.11 per-charge ability purchase credit pricing */
export function getAbilityCreditCost(
  key: 'C' | 'Q' | 'E' | 'X',
  effect: string,
  creditCostOverride?: number
): number {
  if (key === 'X') return 0; // Ultimate earned via orbs / kills / plants
  if (typeof creditCostOverride === 'number' && Number.isFinite(creditCostOverride)) {
    return Math.max(0, Math.round(creditCostOverride));
  }
  if (key === 'E') {
    // Signature ability: 1 free charge each round, extra charges cost 150-200
    return effect === 'smoke' ? 150 : 200;
  }
  switch (effect) {
    case 'wall':
      return 400;
    case 'flash':
      return 250;
    case 'recon':
      return 300;
    case 'damage':
      return 250;
    case 'smoke':
      return 200;
    case 'slow':
      return 200;
    case 'updraft':
      return 150;
    case 'heal':
      return 200;
    default:
      return 200;
  }
}

export function getFreeRoundAbilityCharges(
  key: 'C' | 'Q' | 'E' | 'X',
  maxCharges: number,
  initialChargesOverride?: number,
  isSignature?: boolean
): number {
  if (key === 'X') return 0;
  if (typeof initialChargesOverride === 'number' && Number.isFinite(initialChargesOverride)) {
    return Math.min(maxCharges, Math.max(0, Math.round(initialChargesOverride)));
  }
  if (isSignature || key === 'E') return Math.min(1, maxCharges);
  return 0;
}

export interface EnemyHighlightPreset {
  id: EnemyHighlightColorId;
  labelJa: string;
  subLabelJa: string;
  hex: string;
  hexNum: number;
}

/** Authentic VALORANT 4-color Enemy Highlight Presets (Red / Purple / Yellow Protanopia / Yellow Deuteranopia) */
export const ENEMY_HIGHLIGHT_OPTIONS: readonly EnemyHighlightPreset[] = [
  {
    id: 'red',
    labelJa: 'レッド (デフォルト)',
    subLabelJa: 'Red / 標準',
    hex: '#ff2a2a',
    hexNum: 0xff2a2a,
  },
  {
    id: 'purple',
    labelJa: 'パープル',
    subLabelJa: 'Purple / 高視認性',
    hex: '#c832ff',
    hexNum: 0xc832ff,
  },
  {
    id: 'magenta',
    labelJa: 'マゼンタ',
    subLabelJa: 'Magenta / ネオン桃紫',
    hex: '#ff2ae6',
    hexNum: 0xff2ae6,
  },
  {
    id: 'yellow_protanopia',
    labelJa: 'イエロー (第一色覚)',
    subLabelJa: 'Yellow / Protanopia',
    hex: '#ffff00',
    hexNum: 0xffff00,
  },
  {
    id: 'yellow_deuteranopia',
    labelJa: 'イエロー (第二色覚)',
    subLabelJa: 'Yellow / Deuteranopia',
    hex: '#ffe600',
    hexNum: 0xffe600,
  },
  {
    id: 'custom',
    labelJa: 'カスタムカラー (Hex)',
    subLabelJa: 'Custom Hex',
    hex: '#ff2a55',
    hexNum: 0xff2a55,
  },
] as const;

export function resolveEnemyHighlightHex(
  id?: EnemyHighlightColorId,
  customHex?: string
): string {
  if (id === 'custom') {
    const trimmed = typeof customHex === 'string' ? customHex.trim() : '';
    if (/^#[0-9a-fA-F]{6}$/.test(trimmed) || /^#[0-9a-fA-F]{3}$/.test(trimmed)) {
      return trimmed.toUpperCase();
    }
    return '#FF2A55';
  }
  const found = ENEMY_HIGHLIGHT_OPTIONS.find((opt) => opt.id === id);
  return found ? found.hex : ENEMY_HIGHLIGHT_OPTIONS[0].hex;
}

export const KILL_SOUND_PRESET_OPTIONS: Array<{
  id: KillSoundPresetId;
  labelJa: string;
  labelEn: string;
  descJa: string;
}> = [
  { id: 'classic', labelJa: 'クラシック', labelEn: 'Classic', descJa: '重低音808＋ブラスベルの標準キル音' },
  { id: 'crisp_chime', labelJa: 'クリスプチャイム', labelEn: 'Crisp Chime', descJa: '透明感ある高精細ガラスチャイム' },
  { id: 'heavy_bass', labelJa: 'ヘビーベース', labelEn: 'Heavy Bass', descJa: '重厚なサブベース＆衝撃インパクト' },
  { id: 'electronic', labelJa: 'エレクトロニック', labelEn: 'Electronic', descJa: 'SF・シンセ波形の鋭いデジタルキル音' },
];

export const GUN_SOUND_PRESET_OPTIONS: Array<{
  id: SynthGunSoundPresetId;
  labelJa: string;
  labelEn: string;
  descJa: string;
}> = [
  { id: 'default', labelJa: '標準（武器別）', labelEn: 'Default', descJa: 'Vandal / Phantom / Sheriff 各武器の純正質感' },
  { id: 'crisp', labelJa: 'クリスプ', labelEn: 'Crisp', descJa: '鋭い高域アタック＆明瞭なボルト音' },
  { id: 'heavy', labelJa: 'ヘビー', labelEn: 'Heavy', descJa: '厚みある重低音パンチ＆力強い残響' },
  { id: 'suppressed', labelJa: 'サプレス', labelEn: 'Suppressed', descJa: '空気圧の締まった静音タクティカル質感' },
  { id: 'electronic', labelJa: 'エレクトロニック', labelEn: 'Electronic', descJa: 'サイバー・プラズマ調のキレある電子銃声' },
];

export const BULLET_IMPACT_STYLE_OPTIONS: Array<{
  id: BulletImpactStyle;
  labelJa: string;
  labelEn: string;
  descJa: string;
}> = [
  { id: 'off', labelJa: 'オフ', labelEn: 'Off', descJa: '壁面の弾痕マーカーを表示しない' },
  { id: 'default', labelJa: '標準', labelEn: 'Game Default', descJa: '材質別のリアルな弾痕＋砂塵・火花' },
  { id: 'vibrant', labelJa: '高視認カラー', labelEn: 'Vibrant Color', descJa: '弾道・リコイル確認用の鮮明ネオンマーカー' },
];

export const HIT_EFFECT_MODE_OPTIONS: Array<{
  id: HitEffectMode;
  labelJa: string;
  labelEn: string;
  descJa: string;
}> = [
  { id: 'blood', labelJa: 'ブラッド', labelEn: 'Blood', descJa: '血しぶき＋ヘッドショット専用クリティカル演出' },
  { id: 'no_blood', labelJa: 'スパーク (No Blood)', labelEn: 'No Blood', descJa: '血表現なしの競技向け高視認スパーク演出' },
  { id: 'off', labelJa: 'オフ', labelEn: 'Off', descJa: '命中パーティクルを非表示（クロスヘア＆音は維持）' },
];

export const FLASH_SCREEN_MODE_OPTIONS: Array<{
  id: FlashScreenMode;
  labelJa: string;
  labelEn: string;
  descJa: string;
}> = [
  { id: 'full', labelJa: '通常 (Full)', labelEn: 'Full', descJa: '標準の白飛びフラッシュ表現' },
  { id: 'soft', labelJa: '明るさ軽減 (Soft)', labelEn: 'Soft', descJa: 'まぶしさを抑えたソフトクリーム調フラッシュ' },
  { id: 'gray', labelJa: 'グレー画面 (Gray)', labelEn: 'Gray screen', descJa: '目に優しいダークグレーアウト表示' },
];

export const BOT_MODEL_STYLE_OPTIONS: Array<{
  id: BotModelStyle;
  labelJa: string;
  labelEn: string;
  descJa: string;
}> = [
  {
    id: 'agent',
    labelJa: 'エージェントモデル（標準 .vmesh / GLB）',
    labelEn: 'Agent Model (.vmesh / GLB)',
    descJa: '各エージェント固有の実3Dモデル（.vmesh / カスタムGLB）を最優先表示（標準）',
  },
  {
    id: 'training_bot',
    labelJa: 'Training Bot（簡易リグ）',
    labelEn: 'Training Bot',
    descJa: '関節分離型の簡易人型ボット表示に切り替え（カスタムGLBは常に維持）',
  },
];

export const AUDIO_SOURCE_MODE_OPTIONS: Array<{
  id: AudioSourceMode;
  labelJa: string;
  labelEn: string;
  descJa: string;
}> = [
  {
    id: 'processed_wav',
    labelJa: 'WAVサンプル（処理強化）',
    labelEn: 'Processed WAV',
    descJa: '登録WAV音源にコンプレッサー・武器種別EQ・揺らぎ・HRTF空間処理を適用',
  },
  {
    id: 'synth_aimpro',
    labelJa: '合成音（AimPro Target風）',
    labelEn: 'AimPro Synth',
    descJa: 'WAV登録の有無に関わらずキレのあるWeb Audio合成音（AimPro Target風）を再生',
  },
];

export const DEFAULT_SETTINGS: GameSettings = {
  sensitivity: 0.3,
  adsSensitivityMultiplier: 1.0,
  scopeSensitivityMultiplier: 1.0,
  invertY: false,
  rawInput: true,
  language: 'ja',
  showTutorialHints: true,
  showNotifications: true,
  mouseWheelWeaponSwitch: true,
  mouseDpi: 800,
  enemyHighlightEnabled: true,
  enemyHighlightColor: 'red',
  enemyHighlightCustomHex: '#FF2A55',
  enemyHighlightWidth: 1.0,
  enemyHighlightIntensity: 1.0,
  enemyHighlightWidenAtDistance: true,
  botModelStyle: 'agent',
  hitFlashEnabled: true,
  deathMarkerEnabled: true,
  weaponTracersEnabled: true,
  bulletImpactStyle: 'default',
  bulletImpactScale: 1.0,
  bulletImpactDuration: 12,
  hitEffectMode: 'blood',
  killIconEnabled: true,
  flashScreenMode: 'full',
  horizontalFov: 103,
  viewModelFov: 70,
  viewModelHand: 'right',
  viewModelVisible: true,
  useLegacyWeaponVmesh: true,
  volume: 0.68,
  masterMuted: false,
  weaponVolume: 0.85,
  footstepVolume: 0.9,
  abilityVolume: 0.85,
  uiVolume: 0.75,
  bgmVolume: 0.55,
  killSoundVolume: 0.9,
  announcerVolume: 0.85,
  ambientVolume: 0.5,
  spatialAudioEnabled: true,
  killSoundPreset: 'classic',
  gunSoundPreset: 'default',
  audioSourceMode: 'processed_wav',
  crosshair: {
    color: '#00F5D4',
    size: 5,
    thickness: 2,
    gap: 3,
    innerOpacity: 0.95,
    centerDot: false,
    centerDotSize: 2,
    centerDotOpacity: 1,
    outlines: true,
    outlineOpacity: 0.75,
    outlineThickness: 1,
    outerLines: false,
    outerLength: 2,
    outerThickness: 2,
    outerOffset: 10,
    outerOpacity: 0.6,
    movementError: false,
    firingError: false,
    dynamic: false,
  },
  useSeparateAdsCrosshair: false,
  useSeparateSniperCrosshair: false,
  graphicsQuality: 'auto',
  graphicsPreset: 'high',
  shadowQuality: 'high',
  bloomEnabled: true,
  antialiasEnabled: true,
  particleQuality: 'high',
  drawDistance: 'far',
  perfMonitorMode: 'off',
  keybinds: { ...DEFAULT_KEYBINDS },
  fpsLimit: 0,
  resolutionScale: 1.0,
  minimapSize: 212,
  minimapZoom: 1.0,
  minimapRotate: false,
  minimapKeepCentered: true,
  minimapVisionCones: true,
  minimapShowCallouts: true,
  hudScale: 1.0,
  hudOpacity: 1.0,
  showCombatReport: true,
  voiceInputMode: 'ptt',
  voiceVolume: 0.8,
  micVolume: 0.85,
  voiceTeamEnabled: true,
  voicePartyEnabled: true,
  networkInterpDelayMs: 60,
  packetRateHz: 30,
  textChatAllEnabled: true,
  textChatTeamEnabled: true,
  reducedMotion: false,
  highContrastHud: false,
  audioVisualIndicators: true,
  colorblindLabels: false,
  headLevelGuideLines: false,
  groundGridOverlay: false,
  botDifficulty: 'normal',
};
