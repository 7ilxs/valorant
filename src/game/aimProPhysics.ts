import type { WeaponCategory, WeaponId } from './types';

/**
 * Exact 128Hz movement & weapon ballistics physics aligned with AimPro (aimpro.world/aim).
 * Pure math module — safe for both runtime engine & Node unit tests.
 */

export const AIMPRO_MOVEMENT = {
  substepHz: 128,
  base: {
    accel: 18,
    friction: 3.3,
    frictionMin: 11,
    brakingFriction: 21.5,
    aboveMaxSpeedDecay: 13,
  },
  states: {
    walk: { accel: 0.55, brakingFriction: 0.55, maxSpeed: 0.55 },
    air: { accel: 4, maxSpeed: 1.0 },
    crouch: { accel: 0.4, friction: 0.8, frictionMin: 0.85, maxSpeed: 0.3 },
  },
  jump: {
    launchSpeed: 7.5,
    gravity: 24.456521739130434,
    accelSpeedLimit: 0.75,
    counterSteerMultiplier: 0.5,
    counterSteerStartAngleDeg: 150,
  },
  crouch: {
    transitionSeconds: 0.275,
  },
  stoppingThresholdRatio: 0.275,
  fullStopEpsilon: 0.04,
} as const;

export const AIMPRO_WEAPON_RUN_SPEEDS: Record<WeaponId, number> = {
  classic: 5.7375,
  shorty: 5.4,
  frenzy: 5.7375,
  ghost: 5.7375,
  sheriff: 5.4,
  stinger: 5.7375,
  spectre: 5.7375,
  bucky: 5.0625,
  judge: 5.0625,
  bulldog: 5.4,
  guardian: 5.4,
  phantom: 5.4,
  vandal: 5.4,
  marshal: 5.4,
  outlaw: 5.4,
  operator: 5.13,
  ares: 5.13,
  odin: 5.13,
  knife: 6.75,
};

export interface AimProCurveKey {
  t: number;
  v: number;
  interp: 'linear' | 'cubic' | 'constant';
  arrive?: number;
  leave?: number;
}

/**
 * Evaluates a piecewise Hermite / linear / constant spline curve matching AimPro's curve engine.
 */
export function evalAimProCurve(keys: readonly AimProCurveKey[], t: number): number {
  if (keys.length === 0) return 0;
  const first = keys[0];
  const last = keys[keys.length - 1];
  if (t <= first.t) return first.v;
  if (t >= last.t) return last.v;

  let idx = 0;
  while (idx + 1 < keys.length && keys[idx + 1].t <= t) {
    idx += 1;
  }
  const k0 = keys[idx];
  const k1 = keys[idx + 1];
  if (k0.interp === 'constant') return k0.v;

  const span = k1.t - k0.t;
  if (span <= 0) return k1.v;
  const s = (t - k0.t) / span;
  if (k0.interp === 'linear') {
    return k0.v + (k1.v - k0.v) * s;
  }

  const m0 = (k0.leave ?? 0) * span;
  const m1 = (k1.arrive ?? 0) * span;
  const s2 = s * s;
  const s3 = s2 * s;
  return (
    (2 * s3 - 3 * s2 + 1) * k0.v +
    (s3 - 2 * s2 + s) * m0 +
    (-2 * s3 + 3 * s2) * k1.v +
    (s3 - s2) * m1
  );
}

/**
 * Recovers bullet-count progress cleanly along a non-linear recovery spline curve.
 */
export function recoverAimProProgress(
  recoveryCurve: readonly AimProCurveKey[],
  progress: number,
  dt: number
): number {
  if (progress <= 0) return 0;
  if (!(dt > 0)) return progress;
  const recSec = evalAimProCurve(recoveryCurve, progress);
  if (recSec <= 0) return 0;
  return Math.max(0, progress * (1 - dt / recSec));
}

export interface AimProWeaponBallistics {
  firingRatePerSecond: number;
  firstShotErrorDeg: number;
  errorCurve: readonly AimProCurveKey[];
  recoveryCurve: readonly AimProCurveKey[];
  pitchCurve: readonly AimProCurveKey[];
  yawCurve: readonly AimProCurveKey[];
  yawSwitch: {
    protectedBulletCount: number;
    timeToSwitchSeconds: number;
    baseSwitchChance: number;
  };
  ads: {
    zoomMultiplier: number;
    movementRatio: number;
    fireRateMultiplier: number;
    errorMultiplier: number;
    pitchRecoilMultiplier: number;
    yawRecoilMultiplier: number;
    transitionSeconds: number;
    cameraFollowPercent: number;
    fov1PDegrees?: number;
  };
}

const VANDAL_BALLISTICS: AimProWeaponBallistics = {
  firingRatePerSecond: 9.75,
  firstShotErrorDeg: 0.25,
  errorCurve: [
    { t: 0, v: 0.25, interp: 'cubic', arrive: 0, leave: 0 },
    { t: 1, v: 0.30, interp: 'cubic', arrive: 0.181966, leave: -0.000834 },
    { t: 2, v: 0.35, interp: 'linear', arrive: 0.181869, leave: 0.181869 },
    { t: 5, v: 1.0, interp: 'linear', arrive: 0, leave: 0 },
  ],
  recoveryCurve: [
    { t: 0, v: 0.025, interp: 'linear', arrive: 0.22107, leave: 0 },
    { t: 6, v: 0.375, interp: 'linear', arrive: 0, leave: 0 },
  ],
  pitchCurve: [
    { t: 0, v: 0, interp: 'linear', arrive: 0, leave: 0 },
    { t: 1, v: 0.4, interp: 'linear', arrive: 0, leave: 0 },
    { t: 2, v: 0.9, interp: 'linear', arrive: 0, leave: 0 },
    { t: 5, v: 4.5, interp: 'cubic', arrive: 1.05, leave: 1.05 },
    { t: 7, v: 7.6, interp: 'cubic', arrive: 0.967771, leave: 0.967771 },
    { t: 10.5, v: 8.08, interp: 'cubic', arrive: 0.019691, leave: 0.019691 },
    { t: 18, v: 8.2, interp: 'linear', arrive: 0, leave: 0 },
  ],
  yawCurve: [
    { t: 0, v: 0, interp: 'linear', arrive: 0, leave: 0 },
    { t: 3, v: 0.12, interp: 'linear', arrive: 0, leave: 0 },
    { t: 6, v: 0.95, interp: 'linear', arrive: 0.25, leave: 0.25 },
    { t: 12, v: 2.15, interp: 'linear', arrive: 0.15, leave: 0.15 },
    { t: 25, v: 2.65, interp: 'linear', arrive: 0, leave: 0 },
  ],
  yawSwitch: {
    protectedBulletCount: 4,
    timeToSwitchSeconds: 0.6,
    baseSwitchChance: 0.28,
  },
  ads: {
    zoomMultiplier: 1.25,
    movementRatio: 0.76,
    fireRateMultiplier: 0.9,
    errorMultiplier: 0.78,
    pitchRecoilMultiplier: 0.85,
    yawRecoilMultiplier: 0.85,
    transitionSeconds: 0.15,
    cameraFollowPercent: 0.8,
  },
};

const PHANTOM_BALLISTICS: AimProWeaponBallistics = {
  firingRatePerSecond: 11.0,
  firstShotErrorDeg: 0.2,
  errorCurve: [
    { t: 0, v: 0.2, interp: 'cubic', arrive: 0, leave: 0 },
    { t: 1, v: 0.25, interp: 'cubic', arrive: 0.14, leave: 0.02 },
    { t: 3, v: 0.34, interp: 'linear', arrive: 0.12, leave: 0.12 },
    { t: 6, v: 0.86, interp: 'linear', arrive: 0, leave: 0 },
  ],
  recoveryCurve: [
    { t: 0, v: 0.025, interp: 'linear', arrive: 0.2, leave: 0 },
    { t: 6, v: 0.325, interp: 'linear', arrive: 0, leave: 0 },
  ],
  pitchCurve: [
    { t: 0, v: 0, interp: 'linear' },
    { t: 1, v: 0.32, interp: 'linear' },
    { t: 3, v: 1.35, interp: 'linear' },
    { t: 6, v: 4.8, interp: 'cubic', arrive: 0.72, leave: 0.72 },
    { t: 9, v: 6.45, interp: 'cubic', arrive: 0.2, leave: 0.2 },
    { t: 20, v: 6.75, interp: 'linear' },
  ],
  yawCurve: [
    { t: 0, v: 0, interp: 'linear' },
    { t: 4, v: 0.1, interp: 'linear' },
    { t: 8, v: 0.78, interp: 'linear' },
    { t: 15, v: 1.72, interp: 'linear' },
    { t: 30, v: 2.1, interp: 'linear' },
  ],
  yawSwitch: {
    protectedBulletCount: 5,
    timeToSwitchSeconds: 0.55,
    baseSwitchChance: 0.24,
  },
  ads: {
    zoomMultiplier: 1.25,
    movementRatio: 0.76,
    fireRateMultiplier: 0.9,
    errorMultiplier: 0.76,
    pitchRecoilMultiplier: 0.84,
    yawRecoilMultiplier: 0.84,
    transitionSeconds: 0.15,
    cameraFollowPercent: 0.8,
  },
};

function buildCategoryBallistics(
  category: WeaponCategory,
  rps: number,
  recSec: number,
  baseDeg: number,
  maxDeg: number,
  adsZoom = 1.25
): AimProWeaponBallistics {
  return {
    firingRatePerSecond: rps,
    firstShotErrorDeg: baseDeg,
    errorCurve: [
      { t: 0, v: baseDeg, interp: 'cubic', arrive: 0, leave: 0 },
      { t: 1, v: baseDeg * 1.25, interp: 'cubic', arrive: 0.12, leave: 0.05 },
      { t: 3, v: Math.min(maxDeg, baseDeg * 1.9), interp: 'linear' },
      { t: 6, v: maxDeg, interp: 'linear' },
    ],
    recoveryCurve: [
      { t: 0, v: 0.025, interp: 'linear' },
      { t: 5, v: recSec, interp: 'linear' },
    ],
    pitchCurve: [
      { t: 0, v: 0, interp: 'linear' },
      { t: 1, v: category === 'sniper' ? 3.2 : category === 'sidearm' ? 0.55 : 0.35, interp: 'linear' },
      { t: 5, v: category === 'sniper' ? 5.0 : category === 'heavy' ? 4.4 : 3.2, interp: 'linear' },
      { t: 12, v: category === 'heavy' ? 6.2 : 4.8, interp: 'linear' },
    ],
    yawCurve: [
      { t: 0, v: 0, interp: 'linear' },
      { t: 4, v: 0.12, interp: 'linear' },
      { t: 10, v: category === 'smg' || category === 'heavy' ? 1.8 : 0.9, interp: 'linear' },
    ],
    yawSwitch: {
      protectedBulletCount: category === 'smg' || category === 'heavy' ? 3 : 4,
      timeToSwitchSeconds: 0.6,
      baseSwitchChance: 0.25,
    },
    ads: {
      zoomMultiplier: adsZoom,
      movementRatio: 0.76,
      fireRateMultiplier: category === 'rifle' ? 0.9 : 1.0,
      errorMultiplier: 0.78,
      pitchRecoilMultiplier: 0.85,
      yawRecoilMultiplier: 0.85,
      transitionSeconds: 0.15,
      cameraFollowPercent: 0.8,
    },
  };
}

export const AIMPRO_WEAPON_BALLISTICS: Partial<Record<WeaponId, AimProWeaponBallistics>> = {
  vandal: VANDAL_BALLISTICS,
  phantom: PHANTOM_BALLISTICS,
  guardian: buildCategoryBallistics('rifle', 5.25, 0.35, 0.1, 0.95, 1.5),
  bulldog: buildCategoryBallistics('rifle', 10.0, 0.36, 0.3, 1.25, 1.25),
  sheriff: buildCategoryBallistics('sidearm', 4.0, 0.45, 0.25, 1.65, 1.0),
  ghost: buildCategoryBallistics('sidearm', 6.75, 0.32, 0.3, 1.35, 1.0),
  classic: buildCategoryBallistics('sidearm', 6.75, 0.32, 0.4, 1.5, 1.0),
  frenzy: buildCategoryBallistics('sidearm', 10.0, 0.35, 0.45, 1.55, 1.0),
  spectre: buildCategoryBallistics('smg', 13.333, 0.34, 0.4, 1.45, 1.15),
  stinger: buildCategoryBallistics('smg', 16.0, 0.35, 0.65, 1.75, 1.15),
  marshal: buildCategoryBallistics('sniper', 1.5, 0.45, 0.6, 2.2, 3.5),
  outlaw: buildCategoryBallistics('sniper', 2.75, 0.5, 1.8, 2.6, 3.5),
  operator: buildCategoryBallistics('sniper', 0.6, 0.6, 3.6, 4.2, 2.5),
  ares: buildCategoryBallistics('heavy', 13.0, 0.4, 0.55, 1.65, 1.15),
  odin: buildCategoryBallistics('heavy', 15.6, 0.42, 0.5, 1.6, 1.15),
};

export interface HorizontalMoveStepInput {
  vx: number;
  vz: number;
  wishX: number;
  wishZ: number;
  runSpeed: number;
  grounded: boolean;
  walking: boolean;
  crouching: boolean;
  extraSpeedMult?: number;
  airDashSpeedBonus?: boolean;
  dt: number;
}

export interface HorizontalMoveStepResult {
  vx: number;
  vz: number;
  speed: number;
}

function stepHorizontalOnce(
  vx: number,
  vz: number,
  wishX: number,
  wishZ: number,
  runSpeed: number,
  grounded: boolean,
  walking: boolean,
  crouching: boolean,
  extraSpeedMult: number,
  airDashSpeedBonus: boolean,
  dt: number
): { vx: number; vz: number } {
  const wishLen = Math.hypot(wishX, wishZ);
  const hasWish = wishLen > 1e-4;
  const dirX = hasWish ? wishX / wishLen : 0;
  const dirZ = hasWish ? wishZ / wishLen : 0;

  const stanceMult = crouching
    ? AIMPRO_MOVEMENT.states.crouch.maxSpeed
    : walking
      ? AIMPRO_MOVEMENT.states.walk.maxSpeed
      : 1.0;
  const maxSpeed = Math.max(0.05, runSpeed * stanceMult * extraSpeedMult);

  let nextVx = vx;
  let nextVz = vz;

  if (grounded) {
    const curSpeed = Math.hypot(nextVx, nextVz);
    if (!hasWish) {
      // AimPro crisp linear+proportional ground braking
      const walkBrake = walking ? AIMPRO_MOVEMENT.states.walk.brakingFriction : 1.0;
      const crouchMin = crouching ? AIMPRO_MOVEMENT.states.crouch.frictionMin : 1.0;
      const decel =
        AIMPRO_MOVEMENT.base.brakingFriction * walkBrake * curSpeed +
        AIMPRO_MOVEMENT.base.frictionMin * crouchMin;
      const newSpeed = Math.max(0, curSpeed - decel * dt);
      if (newSpeed <= AIMPRO_MOVEMENT.fullStopEpsilon) {
        nextVx = 0;
        nextVz = 0;
      } else {
        const s = newSpeed / Math.max(1e-9, curSpeed);
        nextVx *= s;
        nextVz *= s;
      }
    } else {
      const dotWish = nextVx * dirX + nextVz * dirZ;
      const isCounterStrafing = curSpeed > 0.12 && dotWish < -0.05;

      // Apply AimPro friction before accelerating
      if (curSpeed > 1e-5) {
        const frictionMult = crouching ? AIMPRO_MOVEMENT.states.crouch.friction : 1.0;
        const crouchMin = crouching ? AIMPRO_MOVEMENT.states.crouch.frictionMin : 1.0;
        const dropRate = isCounterStrafing
          ? AIMPRO_MOVEMENT.base.brakingFriction * curSpeed +
            AIMPRO_MOVEMENT.base.frictionMin * crouchMin
          : Math.max(
              AIMPRO_MOVEMENT.base.frictionMin * crouchMin,
              curSpeed * AIMPRO_MOVEMENT.base.friction * frictionMult
            );
        const drop = dropRate * dt;
        const afterFriction = Math.max(0, curSpeed - drop);
        const s = afterFriction / curSpeed;
        nextVx *= s;
        nextVz *= s;
      }

      // Ground acceleration along wish direction
      const accelMult = crouching
        ? AIMPRO_MOVEMENT.states.crouch.accel
        : walking
          ? AIMPRO_MOVEMENT.states.walk.accel
          : 1.0;
      const accel = AIMPRO_MOVEMENT.base.accel * accelMult;
      const projSpeed = nextVx * dirX + nextVz * dirZ;
      const addSpeed = maxSpeed - projSpeed;
      if (addSpeed > 0) {
        const accelDelta = Math.min(addSpeed, accel * maxSpeed * dt);
        nextVx += dirX * accelDelta;
        nextVz += dirZ * accelDelta;
      }

      // Smooth clamp above stance max speed (aboveMaxSpeedDecay: 13)
      const postSpeed = Math.hypot(nextVx, nextVz);
      if (postSpeed > maxSpeed) {
        const clamped = Math.max(maxSpeed, postSpeed - AIMPRO_MOVEMENT.base.aboveMaxSpeedDecay * dt);
        const s = clamped / postSpeed;
        nextVx *= s;
        nextVz *= s;
      }
    }
  } else if (hasWish) {
    // Mid-air strafe control: normal jumps NEVER accelerate beyond max(curSpeed, maxSpeed) when flicking view.
    // Exclusively during Neon E dash (airDashSpeedBonus), allow half-rate air acceleration up to a clean dash cap.
    const curSpeed = Math.hypot(nextVx, nextVz);
    const cosCounterStart = Math.cos((AIMPRO_MOVEMENT.jump.counterSteerStartAngleDeg * Math.PI) / 180);
    const dotNorm = curSpeed > 0.1 ? (nextVx * dirX + nextVz * dirZ) / curSpeed : 1;
    const isCounterSteer = curSpeed > 0.25 && dotNorm <= cosCounterStart;
    const steerMult = isCounterSteer ? AIMPRO_MOVEMENT.jump.counterSteerMultiplier : 1.0;

    const airAccelRateMult = airDashSpeedBonus ? 0.5 : 1.0;
    const airSpeedLimit = airDashSpeedBonus
      ? maxSpeed * 1.5
      : runSpeed * AIMPRO_MOVEMENT.states.air.maxSpeed * extraSpeedMult;
    const airSpeedGainStep = airDashSpeedBonus
      ? AIMPRO_MOVEMENT.jump.accelSpeedLimit * 0.5
      : AIMPRO_MOVEMENT.jump.accelSpeedLimit;
    const airWishLimit = Math.min(airSpeedLimit, airSpeedGainStep + curSpeed);

    const projSpeed = nextVx * dirX + nextVz * dirZ;
    const addSpeed = airWishLimit - projSpeed;
    if (addSpeed > 0) {
      const airAccel =
        AIMPRO_MOVEMENT.base.accel * AIMPRO_MOVEMENT.states.air.accel * steerMult * airAccelRateMult;
      const accelDelta = Math.min(addSpeed, airAccel * dt);
      nextVx += dirX * accelDelta;
      nextVz += dirZ * accelDelta;
    }

    // Hard magnitude clamp eliminates camera-flick air-strafe speed exploits completely
    const hardAirCap = Math.max(curSpeed, airDashSpeedBonus ? airSpeedLimit : maxSpeed);
    const postSpeed = Math.hypot(nextVx, nextVz);
    if (postSpeed > hardAirCap) {
      const s = hardAirCap / postSpeed;
      nextVx *= s;
      nextVz *= s;
    }
  }

  return { vx: nextVx, vz: nextVz };
}

/**
 * Steps horizontal velocity with deterministic 128Hz sub-steps matching AimPro movement feel.
 */
export function stepAimProHorizontalVelocity(
  input: HorizontalMoveStepInput
): HorizontalMoveStepResult {
  const totalDt = Math.max(0, Math.min(0.1, input.dt));
  if (totalDt <= 0) {
    return {
      vx: input.vx,
      vz: input.vz,
      speed: Math.hypot(input.vx, input.vz),
    };
  }
  const maxStep = 1 / AIMPRO_MOVEMENT.substepHz;
  const substeps = Math.max(1, Math.min(16, Math.ceil(totalDt / maxStep)));
  const subDt = totalDt / substeps;

  let vx = input.vx;
  let vz = input.vz;
  const extra = input.extraSpeedMult ?? 1.0;
  const airDashBonus = Boolean(input.airDashSpeedBonus);
  for (let i = 0; i < substeps; i++) {
    const stepped = stepHorizontalOnce(
      vx,
      vz,
      input.wishX,
      input.wishZ,
      input.runSpeed,
      input.grounded,
      input.walking,
      input.crouching,
      extra,
      airDashBonus,
      subDt
    );
    vx = stepped.vx;
    vz = stepped.vz;
  }

  return {
    vx,
    vz,
    speed: Math.hypot(vx, vz),
  };
}

/**
 * AimPro RK4-integrated 2D critically-damped spring for smooth aim-lag viewmodel sway.
 */
export class AimProSpring2D {
  public yaw = 0;
  public pitch = 0;
  private velYaw = 0;
  private velPitch = 0;
  private targetYaw = 0;
  private targetPitch = 0;
  private stiffness: number;
  private damping: number;
  private maxAngle: number;

  constructor(stiffness = 180, damping = 22, maxAngle = 14) {
    this.stiffness = stiffness;
    this.damping = damping;
    this.maxAngle = maxAngle;
  }

  public reset(): void {
    this.yaw = 0;
    this.pitch = 0;
    this.velYaw = 0;
    this.velPitch = 0;
    this.targetYaw = 0;
    this.targetPitch = 0;
  }

  public addTarget(dYaw: number, dPitch: number): void {
    this.targetYaw = Math.max(-this.maxAngle, Math.min(this.maxAngle, this.targetYaw + dYaw));
    this.targetPitch = Math.max(-this.maxAngle, Math.min(this.maxAngle, this.targetPitch + dPitch));
  }

  public step(dt: number): void {
    const safeDt = Math.max(0, Math.min(0.05, dt));
    if (safeDt <= 0) return;
    // Target gently decays toward center as mouse settles
    const returnRate = 1 - Math.exp(-safeDt * 18);
    this.targetYaw += (0 - this.targetYaw) * returnRate;
    this.targetPitch += (0 - this.targetPitch) * returnRate;

    const k = this.stiffness;
    const c = this.damping;
    const stepAxis = (x: number, v: number, target: number): [number, number] => {
      const a1 = k * (target - x) - c * v;
      const v2 = v + 0.5 * safeDt * a1;
      const x2 = x + 0.5 * safeDt * v;
      const a2 = k * (target - x2) - c * v2;
      const v3 = v + 0.5 * safeDt * a2;
      const x3 = x + 0.5 * safeDt * v2;
      const a3 = k * (target - x3) - c * v3;
      const v4 = v + safeDt * a3;
      const x4 = x + safeDt * v3;
      const a4 = k * (target - x4) - c * v4;
      const nx = x + (safeDt / 6) * (v + 2 * v2 + 2 * v3 + v4);
      const nv = v + (safeDt / 6) * (a1 + 2 * a2 + 2 * a3 + a4);
      return [nx, nv];
    };

    [this.yaw, this.velYaw] = stepAxis(this.yaw, this.velYaw, this.targetYaw);
    [this.pitch, this.velPitch] = stepAxis(this.pitch, this.velPitch, this.targetPitch);
  }
}
