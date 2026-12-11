import type { AbilityKey, ShieldTier, Team, WeaponConfig } from '../types';

/**
 * Task 1: Shared Combat & 7+2 Status Effect Manager (Player + All Bots)
 *
 * Implements all 7 mandatory status effects plus Deafen & Detain/Tether:
 * 1. 視界奪取 (blind / flash): Pure white screen; 2.0s when facing flash, 0.5s when looking away.
 * 2. 視界悪化 (nearsight): Darkens everything beyond 5m radius around character.
 * 3. 痺れ (concuss / stun): Move speed -50%, fire rate -50% (2.0x fire interval), camera shake.
 * 4. 弱体化 (vulnerable): Incoming damage 2.0x.
 * 5. 衰弱 (decay): Temporary HP reduction down to minimum 1 HP; gradually recovers after effect ends.
 * 6. 移動速度低下 (slow): Move speed -50%, jump height -70%, louder footsteps.
 * 7. スキル封印 (suppress): Locks C/Q/E/X abilities and forcibly cancels any equipped/active skill.
 * + 聴覚奪取 (deafen) & 拘束 (detain / tether).
 */

export type TacticalStatusType =
  | 'blind'
  | 'nearsight'
  | 'concuss'
  | 'vulnerable'
  | 'decay'
  | 'slow'
  | 'suppress'
  | 'deafen'
  | 'detain';

export interface CharacterStatusState {
  blindTimer: number;
  blindMaxDuration: number;
  nearsightTimer: number;
  nearsightMaxDistMeters: number;
  concussTimer: number;
  vulnerableTimer: number;
  decayTimer: number;
  decayAmount: number;
  decayRecoveryRatePerSec: number;
  slowTimer: number;
  slowSpeedMultiplier: number;
  slowJumpMultiplier: number;
  slowFootstepVolumeMultiplier: number;
  suppressTimer: number;
  deafenTimer: number;
  detainTimer: number;
  tetherAnchor: { x: number; y: number; z: number; radius: number } | null;
  forcedCrouchTimer: number;
  cameraShakePhase: number;
}

export interface DamageCalculationInput {
  baseDamage: number;
  hitZone: 'head' | 'body' | 'limb';
  currentHp: number;
  maxHp: number;
  currentShield: number;
  isVulnerable: boolean;
  incomingMultiplier?: number;
}

export interface DamageCalculationResult {
  finalDamage: number;
  shieldAbsorbed: number;
  hpDamage: number;
  nextHp: number;
  nextShield: number;
  lethal: boolean;
}

export const STATUS_CONSTANTS = {
  BLIND_FACING_DURATION_SEC: 2.0,
  BLIND_LOOK_AWAY_DURATION_SEC: 0.5,
  BLIND_FADEOUT_DURATION_SEC: 0.5,
  BLIND_FACING_DOT_THRESHOLD: 0.25,
  NEARSIGHT_VISIBILITY_METERS: 5.0,
  NEARSIGHT_MAX_SIGHT_METERS: 5.0,
  CONCUSS_MOVE_SPEED_MULTIPLIER: 0.5,
  CONCUSS_MOVE_SPEED_MULT: 0.5,
  CONCUSS_FIRE_INTERVAL_MULTIPLIER: 2.0, // -50% fire rate
  CONCUSS_FIRE_INTERVAL_MULT: 2.0,
  CONCUSS_SHAKE_INTENSITY_RAD: 0.028,
  VULNERABLE_DAMAGE_MULTIPLIER: 2.0,
  DECAY_MIN_HP: 1,
  DECAY_RECOVERY_PER_SEC: 25,
  SLOW_MOVE_SPEED_MULTIPLIER: 0.5,
  SLOW_MOVE_SPEED_MULT: 0.5,
  SLOW_JUMP_HEIGHT_MULTIPLIER: 0.3, // -70% jump height
  SLOW_JUMP_HEIGHT_MULT: 0.3,
  SLOW_FOOTSTEP_RADIUS_MULTIPLIER: 1.45,
  SLOW_FOOTSTEP_RADIUS_MULT: 1.45,
  SHIELD_ABSORB_RATIO: 0.66,
  HP_PASS_THROUGH_RATIO: 0.34,
  HEADSHOT_DEFAULT_MULTIPLIER: 3.75,
  BODYSHOT_DEFAULT_MULTIPLIER: 1.0,
  LEGSHOT_DEFAULT_MULTIPLIER: 0.85,
} as const;

export function createInitialStatusState(): CharacterStatusState {
  return {
    blindTimer: 0,
    blindMaxDuration: 2.0,
    nearsightTimer: 0,
    nearsightMaxDistMeters: STATUS_CONSTANTS.NEARSIGHT_VISIBILITY_METERS,
    concussTimer: 0,
    vulnerableTimer: 0,
    decayTimer: 0,
    decayAmount: 0,
    decayRecoveryRatePerSec: STATUS_CONSTANTS.DECAY_RECOVERY_PER_SEC,
    slowTimer: 0,
    slowSpeedMultiplier: STATUS_CONSTANTS.SLOW_MOVE_SPEED_MULTIPLIER,
    slowJumpMultiplier: STATUS_CONSTANTS.SLOW_JUMP_HEIGHT_MULTIPLIER,
    slowFootstepVolumeMultiplier: STATUS_CONSTANTS.SLOW_FOOTSTEP_RADIUS_MULTIPLIER,
    suppressTimer: 0,
    deafenTimer: 0,
    detainTimer: 0,
    tetherAnchor: null,
    forcedCrouchTimer: 0,
    cameraShakePhase: 0,
  };
}

export function resetCharacterStatusState(state: CharacterStatusState): void {
  state.blindTimer = 0;
  state.blindMaxDuration = 2.0;
  state.nearsightTimer = 0;
  state.nearsightMaxDistMeters = STATUS_CONSTANTS.NEARSIGHT_VISIBILITY_METERS;
  state.concussTimer = 0;
  state.vulnerableTimer = 0;
  state.decayTimer = 0;
  state.decayAmount = 0;
  state.slowTimer = 0;
  state.suppressTimer = 0;
  state.deafenTimer = 0;
  state.detainTimer = 0;
  state.tetherAnchor = null;
  state.forcedCrouchTimer = 0;
  state.cameraShakePhase = 0;
}

/**
 * 1. 視界奪取 (Flash / Blind) duration calculation based on facing angle:
 * - Facing flash (dot >= 0.25): 2.0 seconds full white blind
 * - Turned away (dot < 0.25): 0.5 seconds glance flash
 */
export function computeFlashBlindDuration(
  viewerPos: { x: number; y: number; z: number },
  viewerLookDir: { x: number; y: number; z: number },
  flashPos: { x: number; y: number; z: number },
  facingDurationSec: number = STATUS_CONSTANTS.BLIND_FACING_DURATION_SEC,
  turnedAwayDurationSec: number = STATUS_CONSTANTS.BLIND_LOOK_AWAY_DURATION_SEC
): { durationSec: number; isFacing: boolean; dot: number } {
  const dx = flashPos.x - viewerPos.x;
  const dy = flashPos.y - viewerPos.y;
  const dz = flashPos.z - viewerPos.z;
  const len = Math.hypot(dx, dy, dz);
  if (len < 1e-4) {
    return { durationSec: facingDurationSec, isFacing: true, dot: 1 };
  }
  const lookLen = Math.hypot(viewerLookDir.x, viewerLookDir.y, viewerLookDir.z) || 1;
  const dot =
    (dx * viewerLookDir.x + dy * viewerLookDir.y + dz * viewerLookDir.z) / (len * lookLen);
  const isFacing = dot >= STATUS_CONSTANTS.BLIND_FACING_DOT_THRESHOLD;
  return {
    durationSec: isFacing ? facingDurationSec : turnedAwayDurationSec,
    isFacing,
    dot,
  };
}

export function applyBlindStatus(
  state: CharacterStatusState,
  durationSec: number
): void {
  if (durationSec <= 0) return;
  state.blindTimer = Math.max(state.blindTimer, durationSec);
  state.blindMaxDuration = Math.max(0.5, durationSec);
}

/**
 * Local player fullscreen flashblind state:
 * Holds vision completely blinded (`intensity === peakIntensity`) for the ENTIRE
 * specified duration (`holdTimer`), and ONLY begins fading out over `fadeDuration`
 * AFTER `holdTimer` reaches 0.
 */
export interface PlayerBlindFlashState {
  holdTimer: number;
  fadeTimer: number;
  fadeDuration: number;
  peakIntensity: number;
  intensity: number;
}

export function createInitialBlindFlashState(): PlayerBlindFlashState {
  return {
    holdTimer: 0,
    fadeTimer: 0,
    fadeDuration: STATUS_CONSTANTS.BLIND_FADEOUT_DURATION_SEC,
    peakIntensity: 0,
    intensity: 0,
  };
}

export function clearBlindFlashState(state: PlayerBlindFlashState): void {
  state.holdTimer = 0;
  state.fadeTimer = 0;
  state.fadeDuration = STATUS_CONSTANTS.BLIND_FADEOUT_DURATION_SEC;
  state.peakIntensity = 0;
  state.intensity = 0;
}

export function triggerBlindFlashState(
  state: PlayerBlindFlashState,
  holdDurationSec: number,
  peakIntensity = 1.0,
  fadeDurationSec: number = STATUS_CONSTANTS.BLIND_FADEOUT_DURATION_SEC
): void {
  if (holdDurationSec <= 0) return;
  const clampedPeak = Math.max(0, Math.min(1, peakIntensity));
  const safeFade = Math.max(0.05, fadeDurationSec);
  if (state.intensity <= 0 || clampedPeak >= state.peakIntensity) {
    state.peakIntensity = clampedPeak;
    state.holdTimer = Math.max(state.holdTimer, holdDurationSec);
    state.fadeDuration = safeFade;
    state.fadeTimer = safeFade;
    state.intensity = state.peakIntensity;
  } else {
    // Already under a stronger full blind: extend hold time without lowering peak opacity
    state.holdTimer = Math.max(state.holdTimer, holdDurationSec);
    state.fadeTimer = Math.max(state.fadeTimer, state.fadeDuration);
    state.intensity = state.peakIntensity;
  }
}

export function stepBlindFlashState(state: PlayerBlindFlashState, dt: number): number {
  if (dt <= 0) return state.intensity;
  if (state.holdTimer > 0) {
    state.holdTimer -= dt;
    if (state.holdTimer >= 0) {
      state.intensity = state.peakIntensity;
      return state.intensity;
    }
    const overflow = -state.holdTimer;
    state.holdTimer = 0;
    state.fadeTimer = Math.max(0, state.fadeTimer - overflow);
  } else if (state.fadeTimer > 0) {
    state.fadeTimer = Math.max(0, state.fadeTimer - dt);
  }

  if (state.fadeTimer > 0 && state.fadeDuration > 0) {
    state.intensity = state.peakIntensity * Math.max(0, Math.min(1, state.fadeTimer / state.fadeDuration));
  } else {
    state.holdTimer = 0;
    state.fadeTimer = 0;
    state.peakIntensity = 0;
    state.intensity = 0;
  }
  return state.intensity;
}

/**
 * 2. 視界悪化 (Nearsight): Darkens vision beyond 5 meters.
 */
export function applyNearsightStatus(
  state: CharacterStatusState,
  durationSec: number,
  maxDistMeters = STATUS_CONSTANTS.NEARSIGHT_VISIBILITY_METERS
): void {
  if (durationSec <= 0) return;
  state.nearsightTimer = Math.max(state.nearsightTimer, durationSec);
  state.nearsightMaxDistMeters = maxDistMeters;
}

/**
 * 3. 痺れ (Concuss / Stun): Move speed -50%, fire rate -50%, camera shake.
 */
export function applyConcussStatus(
  state: CharacterStatusState,
  durationSec: number
): void {
  if (durationSec <= 0) return;
  state.concussTimer = Math.max(state.concussTimer, durationSec);
}

/**
 * 4. 弱体化 (Vulnerable): Incoming damage 2.0x.
 */
export function applyVulnerableStatus(
  state: CharacterStatusState,
  durationSec: number
): void {
  if (durationSec <= 0) return;
  state.vulnerableTimer = Math.max(state.vulnerableTimer, durationSec);
}

/**
 * 5. 衰弱 (Decay): Reduces HP temporarily down to min 1 HP; recovers gradually after timer expires.
 */
export function applyDecayStatus(
  state: CharacterStatusState,
  currentHp: number,
  requestedDecayAmount: number,
  durationSec: number
): { nextHp: number; appliedDecay: number } {
  if (requestedDecayAmount <= 0 || currentHp <= STATUS_CONSTANTS.DECAY_MIN_HP) {
    state.decayTimer = Math.max(state.decayTimer, durationSec);
    return { nextHp: currentHp, appliedDecay: 0 };
  }
  const maxReducible = Math.max(0, currentHp - STATUS_CONSTANTS.DECAY_MIN_HP);
  const additionalNeeded = Math.max(0, requestedDecayAmount - state.decayAmount);
  const applied = Math.min(maxReducible, additionalNeeded);
  state.decayAmount += applied;
  state.decayTimer = Math.max(state.decayTimer, durationSec);
  return {
    nextHp: Math.max(STATUS_CONSTANTS.DECAY_MIN_HP, currentHp - applied),
    appliedDecay: applied,
  };
}

/**
 * 6. 移動速度低下 (Slow): Move speed -50%, jump height -70%, louder footsteps.
 */
export function applySlowStatus(
  state: CharacterStatusState,
  durationSec: number,
  speedMultiplier = STATUS_CONSTANTS.SLOW_MOVE_SPEED_MULTIPLIER,
  forceCrouch = false
): void {
  if (durationSec <= 0) return;
  state.slowTimer = Math.max(state.slowTimer, durationSec);
  state.slowSpeedMultiplier = Math.min(state.slowSpeedMultiplier, speedMultiplier);
  state.slowJumpMultiplier = STATUS_CONSTANTS.SLOW_JUMP_HEIGHT_MULTIPLIER;
  state.slowFootstepVolumeMultiplier = STATUS_CONSTANTS.SLOW_FOOTSTEP_RADIUS_MULTIPLIER;
  if (forceCrouch) {
    state.forcedCrouchTimer = Math.max(state.forcedCrouchTimer, durationSec);
  }
}

/**
 * 7. スキル封印 (Suppress): Locks C/Q/E/X and forcibly cancels any active/equipped ability.
 */
export function applySuppressStatus(
  state: CharacterStatusState,
  durationSec: number,
  onForceCancelActiveAbilities?: () => void
): void {
  if (durationSec <= 0) return;
  state.suppressTimer = Math.max(state.suppressTimer, durationSec);
  onForceCancelActiveAbilities?.();
}

export function applyDeafenStatus(state: CharacterStatusState, durationSec: number): void {
  if (durationSec <= 0) return;
  state.deafenTimer = Math.max(state.deafenTimer, durationSec);
}

export function applyDetainStatus(state: CharacterStatusState, durationSec: number): void {
  if (durationSec <= 0) return;
  state.detainTimer = Math.max(state.detainTimer, durationSec);
}

/**
 * Advances all status timers for a character by `dt` seconds and gradually restores Decayed HP.
 */
export function tickCharacterStatusState(
  state: CharacterStatusState,
  currentHp: number,
  maxHp: number,
  dt: number
): {
  nextHp: number;
  moveSpeedMultiplier: number;
  jumpVelocityMultiplier: number;
  fireIntervalMultiplier: number;
  footstepRadiusMultiplier: number;
  cameraShakeOffset: { pitch: number; yaw: number; roll: number };
  abilitiesLocked: boolean;
  weaponsLocked: boolean;
  maxSightDistMeters: number;
} {
  if (state.blindTimer > 0) state.blindTimer = Math.max(0, state.blindTimer - dt);
  if (state.nearsightTimer > 0) state.nearsightTimer = Math.max(0, state.nearsightTimer - dt);
  if (state.concussTimer > 0) {
    state.concussTimer = Math.max(0, state.concussTimer - dt);
    state.cameraShakePhase += dt * 19.5;
  } else {
    state.cameraShakePhase = 0;
  }
  if (state.vulnerableTimer > 0) state.vulnerableTimer = Math.max(0, state.vulnerableTimer - dt);
  if (state.slowTimer > 0) {
    state.slowTimer = Math.max(0, state.slowTimer - dt);
    if (state.slowTimer === 0) {
      state.slowSpeedMultiplier = STATUS_CONSTANTS.SLOW_MOVE_SPEED_MULTIPLIER;
    }
  }
  if (state.suppressTimer > 0) state.suppressTimer = Math.max(0, state.suppressTimer - dt);
  if (state.deafenTimer > 0) state.deafenTimer = Math.max(0, state.deafenTimer - dt);
  if (state.detainTimer > 0) state.detainTimer = Math.max(0, state.detainTimer - dt);
  if (state.forcedCrouchTimer > 0) {
    state.forcedCrouchTimer = Math.max(0, state.forcedCrouchTimer - dt);
  }

  let nextHp = currentHp;
  if (state.decayTimer > 0) {
    state.decayTimer = Math.max(0, state.decayTimer - dt);
  } else if (state.decayAmount > 0 && nextHp > 0) {
    const recover = Math.min(state.decayAmount, state.decayRecoveryRatePerSec * dt);
    state.decayAmount = Math.max(0, state.decayAmount - recover);
    nextHp = Math.min(maxHp, nextHp + recover);
  }

  let moveSpeedMultiplier = 1.0;
  let jumpVelocityMultiplier = 1.0;
  let fireIntervalMultiplier = 1.0;
  let footstepRadiusMultiplier = 1.0;

  if (state.detainTimer > 0) {
    moveSpeedMultiplier = Math.min(moveSpeedMultiplier, 0.15);
    jumpVelocityMultiplier = Math.min(jumpVelocityMultiplier, 0.2);
  }
  if (state.concussTimer > 0) {
    moveSpeedMultiplier = Math.min(
      moveSpeedMultiplier,
      STATUS_CONSTANTS.CONCUSS_MOVE_SPEED_MULTIPLIER
    );
    fireIntervalMultiplier = Math.max(
      fireIntervalMultiplier,
      STATUS_CONSTANTS.CONCUSS_FIRE_INTERVAL_MULTIPLIER
    );
  }
  if (state.slowTimer > 0) {
    moveSpeedMultiplier = Math.min(moveSpeedMultiplier, state.slowSpeedMultiplier);
    // Jump height is proportional to v^2 -> sqrt(0.30) ≈ 0.5477 velocity multiplier yields exact -70% jump apex height
    jumpVelocityMultiplier = Math.min(
      jumpVelocityMultiplier,
      Math.sqrt(STATUS_CONSTANTS.SLOW_JUMP_HEIGHT_MULTIPLIER)
    );
    footstepRadiusMultiplier = Math.max(
      footstepRadiusMultiplier,
      state.slowFootstepVolumeMultiplier
    );
  }

  const shakeAmp =
    state.concussTimer > 0
      ? STATUS_CONSTANTS.CONCUSS_SHAKE_INTENSITY_RAD *
        Math.min(1, 0.45 + state.concussTimer * 0.25)
      : 0;
  const cameraShakeOffset = {
    pitch: shakeAmp * Math.sin(state.cameraShakePhase * 1.3),
    yaw: shakeAmp * Math.cos(state.cameraShakePhase * 0.9),
    roll: shakeAmp * 0.65 * Math.sin(state.cameraShakePhase * 1.7),
  };

  return {
    nextHp,
    moveSpeedMultiplier,
    jumpVelocityMultiplier,
    fireIntervalMultiplier,
    footstepRadiusMultiplier,
    cameraShakeOffset,
    abilitiesLocked: state.suppressTimer > 0 || state.detainTimer > 0,
    weaponsLocked: state.detainTimer > 0,
    maxSightDistMeters:
      state.nearsightTimer > 0 ? state.nearsightMaxDistMeters : 999,
  };
}

/**
 * Exact VALORANT Armor & Hitbox Damage Split Calculator:
 * - Base HP 100, Light Shield (+25 / 400 credits), Heavy Shield (+50 / 1000 credits)
 * - Shield absorbs 66% of incoming damage, remaining 34% (+ any excess over shield) reduces HP
 * - Vulnerable doubles total incoming damage (2.0x)
 */
export function computeDamageWithArmorSplit(
  input: DamageCalculationInput
): DamageCalculationResult {
  const vulnMult = input.isVulnerable ? STATUS_CONSTANTS.VULNERABLE_DAMAGE_MULTIPLIER : 1.0;
  const extraMult = input.incomingMultiplier ?? 1.0;
  const finalDamage = Math.max(0, Math.round(input.baseDamage * vulnMult * extraMult));

  let remaining = finalDamage;
  let shieldAbsorbed = 0;
  let nextShield = Math.max(0, input.currentShield);

  if (nextShield > 0 && finalDamage > 0) {
    shieldAbsorbed = Math.min(
      nextShield,
      Math.ceil(finalDamage * STATUS_CONSTANTS.SHIELD_ABSORB_RATIO)
    );
    nextShield -= shieldAbsorbed;
    remaining -= shieldAbsorbed;
  }

  const hpDamage = Math.max(0, remaining);
  const nextHp = Math.max(0, input.currentHp - hpDamage);

  return {
    finalDamage,
    shieldAbsorbed,
    hpDamage,
    nextHp,
    nextShield,
    lethal: nextHp <= 0,
  };
}

/**
 * Computes hitbox zone multiplier when raw weapon table isn't used directly:
 * Head: ~3.5x-4.0x, Body: 1.0x, Leg: 0.85x
 */
export function computeHitboxZoneDamage(
  baseBodyDamage: number,
  hitZone: 'head' | 'body' | 'limb',
  weaponCfg?: WeaponConfig
): number {
  if (weaponCfg) {
    if (hitZone === 'head') return weaponCfg.damageHead;
    if (hitZone === 'limb') return weaponCfg.damageLeg;
    return weaponCfg.damageBody;
  }
  if (hitZone === 'head') {
    return Math.round(baseBodyDamage * STATUS_CONSTANTS.HEADSHOT_DEFAULT_MULTIPLIER);
  }
  if (hitZone === 'limb') {
    return Math.round(baseBodyDamage * STATUS_CONSTANTS.LEGSHOT_DEFAULT_MULTIPLIER);
  }
  return Math.round(baseBodyDamage * STATUS_CONSTANTS.BODYSHOT_DEFAULT_MULTIPLIER);
}

export interface ActiveFlashTelegraph {
  id: string;
  pos: { x: number; y: number; z: number };
  ownerTeam: Team;
  detonateAtSec: number;
  radius: number;
}

export type ShieldOptionSpec = {
  tier: ShieldTier;
  cost: number;
  shieldPoints: number;
};

export const TACTICAL_SHIELD_SPECS: Record<'light' | 'heavy', ShieldOptionSpec> = {
  light: { tier: 'light', cost: 400, shieldPoints: 25 },
  heavy: { tier: 'heavy', cost: 1000, shieldPoints: 50 },
};

export type CancelAbilityCallback = (lockedKeys: AbilityKey[]) => void;
