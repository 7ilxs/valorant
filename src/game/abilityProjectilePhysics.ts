/**
 * Pure physics helpers for ability projectiles:
 * - Accurate floor / ceiling / wall classification from surface normals
 * - Ground-deploying projectile rules (Phoenix Hot Hands, molotovs, slow orbs, floor beacons)
 *   so they bounce cleanly off walls/ceilings and ALWAYS deploy flush on a real floor (never floating mid-air)
 * - Phoenix Curveball corner-graze & floor/ceiling glide rules so flashes never abort mid-curve
 */

export type SurfaceClass = 'floor' | 'ceiling' | 'wall';

/** Minimum upward normal.y to treat a surface hit as a walkable/landable floor. */
export const FLOOR_NORMAL_MIN_Y = 0.55;
/** Maximum downward normal.y to treat a surface hit as an overhead ceiling. */
export const CEILING_NORMAL_MAX_Y = -0.55;

/**
 * Classifies a raycast surface normal into floor, ceiling, or vertical wall.
 */
export function classifySurfaceHit(normalY: number): SurfaceClass {
  if (normalY >= FLOOR_NORMAL_MIN_Y) return 'floor';
  if (normalY <= CEILING_NORMAL_MAX_Y) return 'ceiling';
  return 'wall';
}

export interface ProjectileBehaviorFlags {
  kind: string;
  abilityId?: string;
  isBrimstoneMolly?: boolean;
  isViperSnakeBite?: boolean;
  isViperOrbEmitter?: boolean;
  isWaylaySaturate?: boolean;
  isKayoFrag?: boolean;
  isGekkoMosh?: boolean;
  isHarborStormSurge?: boolean;
  isMiksPulseProj?: boolean;
  isFadeSeize?: boolean;
  isFadeHaunt?: boolean;
  isCloveMeddle?: boolean;
  isBlazeWallBuilder?: boolean;
  isHighTideWallBuilder?: boolean;
}

/**
 * Returns true for projectiles that MUST land on a horizontal floor surface to deploy
 * (e.g. Phoenix Hot Hands, Brimstone Incendiary, Viper Snake Bite/Orb, Sage Slow Orb,
 * KAY/O FRAG/ment, Gekko Mosh Pit, Waylay Saturate, Fade Seize/Haunt, Harbor Storm Surge, Miks M-Pulse).
 * These projectiles bounce/slide off walls and ceilings and never detonate floating on a wall.
 */
export function isGroundDeployingProjectile(p: ProjectileBehaviorFlags): boolean {
  if (p.isCloveMeddle || p.isBlazeWallBuilder || p.isHighTideWallBuilder) {
    return false;
  }
  if (
    p.abilityId === 'phoenix_q' ||
    p.abilityId === 'sage_q' ||
    p.isBrimstoneMolly ||
    p.isViperSnakeBite ||
    p.isViperOrbEmitter ||
    p.isWaylaySaturate ||
    p.isKayoFrag ||
    p.isGekkoMosh ||
    p.isHarborStormSurge ||
    p.isMiksPulseProj ||
    p.isFadeSeize ||
    p.isFadeHaunt
  ) {
    return true;
  }
  return p.kind === 'molotov' || p.kind === 'slow_orb';
}

export interface GroundBounceInput {
  vx: number;
  vy: number;
  vz: number;
  nx: number;
  ny: number;
  nz: number;
  bouncesLeft: number;
}

export interface GroundBounceResult {
  action: 'deploy' | 'deflect';
  vx: number;
  vy: number;
  vz: number;
  consumedBounce: boolean;
}

/**
 * Resolves a map surface impact for a ground-deploying projectile (such as Phoenix Hot Hands).
 * - Floor hit -> immediately deploys on the floor surface (never bounces off floor)
 * - Ceiling hit -> deflects cleanly downward without detonating
 * - Wall hit -> reflects off the wall when bounces remain, or softly slides/drops down beside the wall
 */
export function resolveGroundProjectileHit(input: GroundBounceInput): GroundBounceResult {
  const surface = classifySurfaceHit(input.ny);
  if (surface === 'floor') {
    return {
      action: 'deploy',
      vx: 0,
      vy: 0,
      vz: 0,
      consumedBounce: false,
    };
  }

  if (surface === 'ceiling') {
    return {
      action: 'deflect',
      vx: input.vx * 0.82,
      vy: -Math.max(2.2, Math.abs(input.vy) * 0.45),
      vz: input.vz * 0.82,
      consumedBounce: false,
    };
  }

  // Vertical wall hit: reflect along wall normal and let gravity carry it to the floor
  const dot = input.vx * input.nx + input.vy * input.ny + input.vz * input.nz;
  const hasBounce = input.bouncesLeft > 0;
  const restitution = hasBounce ? 0.65 : 0.22;
  let vx = input.vx;
  let vy = input.vy;
  let vz = input.vz;
  if (dot < 0) {
    const scale = (1 + restitution) * dot;
    vx -= input.nx * scale;
    vy -= input.ny * scale;
    vz -= input.nz * scale;
  }
  if (!hasBounce) {
    // Out of horizontal bounces: kill excess horizontal speed so it drops cleanly to the floor below
    vx *= 0.35;
    vz *= 0.35;
    vy = Math.min(vy, -3.5);
  } else {
    vx *= 0.88;
    vz *= 0.88;
  }

  return {
    action: 'deflect',
    vx,
    vy,
    vz,
    consumedBounce: hasBounce,
  };
}

export type CurveballHitAction = 'detonate' | 'graze_slide' | 'glide_floor' | 'glide_ceiling';

export interface CurveballHitInput {
  stepDirX: number;
  stepDirY: number;
  stepDirZ: number;
  normalX: number;
  normalY: number;
  normalZ: number;
  curveAgeSec: number;
}

/**
 * Evaluates a surface contact during Phoenix Curveball (E) flight.
 * - Shallow corner/doorframe grazes during the curve phase slide cleanly around the edge
 * - Floor/ceiling skims during the curve phase glide parallel so uneven stairs/ramps never abort the curve
 * - Dead-on flat wall impacts (|stepDir . normal| >= 0.72) stop and detonate cleanly outside the wall
 */
export function evaluatePhoenixCurveballHit(input: CurveballHitInput): CurveballHitAction {
  const surface = classifySurfaceHit(input.normalY);
  const stillCurving = input.curveAgeSec < 0.48;

  if (surface === 'floor') {
    return stillCurving ? 'glide_floor' : 'detonate';
  }
  if (surface === 'ceiling') {
    return stillCurving ? 'glide_ceiling' : 'detonate';
  }

  const facingDot = Math.abs(
    input.stepDirX * input.normalX +
      input.stepDirY * input.normalY +
      input.stepDirZ * input.normalZ
  );
  if (stillCurving && facingDot < 0.72) {
    return 'graze_slide';
  }
  return 'detonate';
}
