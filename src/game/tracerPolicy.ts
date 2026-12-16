import type { WeaponId } from './types';

/**
 * Suppressed weapons that do NOT display bullet tracers (matching VALORANT):
 * Ghost, Phantom, Spectre.
 */
export const NO_TRACER_WEAPON_IDS: ReadonlySet<WeaponId> = new Set([
  'ghost',
  'phantom',
  'spectre',
]);

export const SNIPER_TRACER_WEAPON_IDS: ReadonlySet<WeaponId> = new Set([
  'marshal',
  'outlaw',
  'operator',
]);

/** Vivid purple palette for Chamber skill & ultimate tracers */
export const CHAMBER_TRACER_COLORS = {
  primaryPurpleHex: 0xa855f7,
  brightPurpleHex: 0xc084fc,
  auraPurpleHex: 0xd8b4fe,
} as const;

export interface BulletTracerVisualProfile {
  enabled: boolean;
  colorHex: number;
  speed: number;
  maxStreakLen: number;
  widthScale: number;
  baseOpacity: number;
  minTravelTime: number;
  maxTravelTime: number;
  vaporContrail: {
    colorHex: number;
    durationSec: number;
    opacity: number;
    widthScale: number;
    minDist: number;
  } | null;
  isAbilityBeam: boolean;
}

/**
 * Returns true if the given weapon should display a bullet tracer.
 * All firearms except Ghost, Phantom, and Spectre display tracers (Knife is melee).
 */
export function shouldShowWeaponTracer(weaponId: WeaponId): boolean {
  if (weaponId === 'knife') return false;
  return !NO_TRACER_WEAPON_IDS.has(weaponId);
}

/**
 * Returns true if the weapon is one of the 3 suppressed no-tracer firearms
 * (Ghost, Phantom, Spectre).
 */
export function isSuppressedNoTracerWeapon(weaponId: WeaponId): boolean {
  return NO_TRACER_WEAPON_IDS.has(weaponId);
}

/**
 * Resolves the 3D bullet tracer profile for any standard firearm.
 */
export function resolveWeaponTracerProfile(
  weaponId: WeaponId,
  opts?: {
    customSkinHex?: number | null;
    enemy?: boolean;
  }
): BulletTracerVisualProfile {
  if (!shouldShowWeaponTracer(weaponId)) {
    return {
      enabled: false,
      colorHex: 0x000000,
      speed: 0,
      maxStreakLen: 0,
      widthScale: 0,
      baseOpacity: 0,
      minTravelTime: 0,
      maxTravelTime: 0,
      vaporContrail: null,
      isAbilityBeam: false,
    };
  }

  const isSniper = SNIPER_TRACER_WEAPON_IDS.has(weaponId);
  const isEnemy = Boolean(opts?.enemy);
  const defaultHex = isEnemy
    ? 0xff9466
    : isSniper
      ? 0xfff5db
      : 0xffd180;
  const colorHex =
    typeof opts?.customSkinHex === 'number' && !isEnemy
      ? opts.customSkinHex
      : defaultHex;

  if (isSniper) {
    return {
      enabled: true,
      colorHex,
      speed: 275,
      maxStreakLen: 16.5,
      widthScale: 1.65,
      baseOpacity: 1.0,
      minTravelTime: 0.05,
      maxTravelTime: 0.26,
      vaporContrail: {
        colorHex: 0xdbeafe,
        durationSec: 0.48,
        opacity: 0.42,
        widthScale: 1.7,
        minDist: 2.2,
      },
      isAbilityBeam: false,
    };
  }

  return {
    enabled: true,
    colorHex,
    speed: 205,
    maxStreakLen: 9.5,
    widthScale: isEnemy ? 1.24 : 1.22,
    baseOpacity: isEnemy ? 0.95 : 0.98,
    minTravelTime: 0.042,
    maxTravelTime: 0.24,
    vaporContrail: null,
    isAbilityBeam: false,
  };
}

/**
 * Resolves the signature purple 3D tracer profile for Chamber's skill weapons:
 * - Q Headhunter: crisp radiant purple tracer with short violet trail
 * - X Tour De Force (Ultimate): extra-long radiant purple sniper tracer + long lingering full-distance purple beam
 */
export function resolveChamberAbilityTracerProfile(
  kind: 'headhunter' | 'tour_de_force'
): BulletTracerVisualProfile {
  if (kind === 'tour_de_force') {
    return {
      enabled: true,
      colorHex: CHAMBER_TRACER_COLORS.primaryPurpleHex,
      speed: 230,
      maxStreakLen: 42.0,
      widthScale: 2.2,
      baseOpacity: 1.0,
      minTravelTime: 0.14,
      maxTravelTime: 0.42,
      vaporContrail: {
        colorHex: CHAMBER_TRACER_COLORS.brightPurpleHex,
        durationSec: 0.95,
        opacity: 0.8,
        widthScale: 2.25,
        minDist: 1.2,
      },
      isAbilityBeam: true,
    };
  }

  // Headhunter (Q)
  return {
    enabled: true,
    colorHex: CHAMBER_TRACER_COLORS.primaryPurpleHex,
    speed: 220,
    maxStreakLen: 12.5,
    widthScale: 1.48,
    baseOpacity: 1.0,
    minTravelTime: 0.055,
    maxTravelTime: 0.25,
    vaporContrail: {
      colorHex: CHAMBER_TRACER_COLORS.brightPurpleHex,
      durationSec: 0.24,
      opacity: 0.46,
      widthScale: 1.3,
      minDist: 1.5,
    },
    isAbilityBeam: true,
  };
}
