/**
 * Pure 3D flash collision, surface stand-off, anti-embedding, and wall-pierce exit helpers.
 *
 * Prevents flash abilities (Phoenix Curveball, Yoru Blindside, KAY/O FLASH/drive, Skye Guiding Light,
 * Gekko Dizzy, Breach Flashpoint, Vyse Arc Rose, Hush Q, bot flashes) from spawning inside walls,
 * tunneling through geometry, embedding into floors/walls/corners, or failing line-of-sight checks
 * due to flush contact with map colliders.
 */

export interface Vec3Like {
  x: number;
  y: number;
  z: number;
}

export interface FlashRaycastHit {
  dist: number;
  point: Vec3Like;
  normal: Vec3Like;
  isBackface?: boolean;
}

export type FlashRaycastFn = (
  origin: Vec3Like,
  dir: Vec3Like,
  maxDist: number
) => FlashRaycastHit | null;

export type FlashFloorHeightFn = (x: number, refY: number, z: number) => number | null;

export interface FlashColliderBox {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  minZ: number;
  maxZ: number;
  rotY?: number;
  cx?: number;
  cz?: number;
  halfW?: number;
  halfD?: number;
}

export const FLASH_SURFACE_CLEARANCE = 0.36;
export const FLASH_FLOOR_CLEARANCE = 0.38;
export const FLASH_SPAWN_CLEARANCE = 0.30;
export const FLASH_MAX_WALL_THICKNESS = 6.0;

function cloneV(v: Vec3Like): Vec3Like {
  return { x: v.x, y: v.y, z: v.z };
}

function distV(a: Vec3Like, b: Vec3Like): number {
  return Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z);
}

function normalizeV(v: Vec3Like): Vec3Like {
  const len = Math.hypot(v.x, v.y, v.z);
  if (len < 1e-7) return { x: 0, y: 1, z: 0 };
  return { x: v.x / len, y: v.y / len, z: v.z / len };
}

/**
 * Tests whether a 3D point lies inside a procedural collider (AABB or Y-rotated OBB)
 * expanded by `padding` meters on every face.
 */
export function isPointInsideCollider(
  p: Vec3Like,
  c: FlashColliderBox,
  padding = 0
): boolean {
  if (p.y < c.minY - padding || p.y > c.maxY + padding) return false;
  if (
    c.rotY &&
    c.cx !== undefined &&
    c.cz !== undefined &&
    c.halfW !== undefined &&
    c.halfD !== undefined
  ) {
    const cos = Math.cos(c.rotY);
    const sin = Math.sin(c.rotY);
    const vx = p.x - c.cx;
    const vz = p.z - c.cz;
    const lx = vx * cos - vz * sin;
    const lz = vx * sin + vz * cos;
    return Math.abs(lx) <= c.halfW + padding && Math.abs(lz) <= c.halfD + padding;
  }
  return (
    p.x >= c.minX - padding &&
    p.x <= c.maxX + padding &&
    p.z >= c.minZ - padding &&
    p.z <= c.maxZ + padding
  );
}

export function isPointInsideAnyCollider(
  p: Vec3Like,
  colliders: readonly FlashColliderBox[],
  padding = 0
): boolean {
  for (let i = 0; i < colliders.length; i++) {
    if (isPointInsideCollider(p, colliders[i], padding)) return true;
  }
  return false;
}

/**
 * Computes the minimal push-out vector to move a point strictly outside a collider (AABB or OBB)
 * with `clearance` meters of stand-off from the exited face. Returns null if point is already
 * beyond `detectMargin` outside the collider.
 */
function computeColliderPushOut(
  p: Vec3Like,
  c: FlashColliderBox,
  detectMargin: number,
  clearance: number
): Vec3Like | null {
  if (p.y < c.minY - detectMargin || p.y > c.maxY + detectMargin) return null;

  const isObb =
    Boolean(c.rotY) &&
    c.cx !== undefined &&
    c.cz !== undefined &&
    c.halfW !== undefined &&
    c.halfD !== undefined;

  if (isObb) {
    const cos = Math.cos(c.rotY!);
    const sin = Math.sin(c.rotY!);
    const vx = p.x - c.cx!;
    const vz = p.z - c.cz!;
    const lx = vx * cos - vz * sin;
    const lz = vx * sin + vz * cos;
    const hw = c.halfW!;
    const hd = c.halfD!;
    if (Math.abs(lx) > hw + detectMargin || Math.abs(lz) > hd + detectMargin) {
      return null;
    }

    const dxPos = hw - lx;
    const dxNeg = lx + hw;
    const dzPos = hd - lz;
    const dzNeg = lz + hd;
    const dyPos = c.maxY - p.y;
    const dyNeg = p.y - c.minY;

    // Prefer horizontal push-out or upward push-out; avoid pushing underground below minY
    const candidates: Array<{ pen: number; target: Vec3Like }> = [
      {
        pen: dxPos,
        target: {
          x: c.cx! + (hw + clearance) * cos + lz * sin,
          y: p.y,
          z: c.cz! - (hw + clearance) * sin + lz * cos,
        },
      },
      {
        pen: dxNeg,
        target: {
          x: c.cx! - (hw + clearance) * cos + lz * sin,
          y: p.y,
          z: c.cz! + (hw + clearance) * sin + lz * cos,
        },
      },
      {
        pen: dzPos,
        target: {
          x: c.cx! + lx * cos + (hd + clearance) * sin,
          y: p.y,
          z: c.cz! - lx * sin + (hd + clearance) * cos,
        },
      },
      {
        pen: dzNeg,
        target: {
          x: c.cx! + lx * cos - (hd + clearance) * sin,
          y: p.y,
          z: c.cz! - lx * sin - (hd + clearance) * cos,
        },
      },
      {
        pen: dyPos,
        target: { x: p.x, y: c.maxY + clearance, z: p.z },
      },
    ];
    if (c.minY > 0.6) {
      candidates.push({
        pen: dyNeg,
        target: { x: p.x, y: c.minY - clearance, z: p.z },
      });
    }

    candidates.sort((a, b) => a.pen - b.pen);
    return candidates[0].target;
  }

  if (
    p.x < c.minX - detectMargin ||
    p.x > c.maxX + detectMargin ||
    p.z < c.minZ - detectMargin ||
    p.z > c.maxZ + detectMargin
  ) {
    return null;
  }

  const dxPos = c.maxX - p.x;
  const dxNeg = p.x - c.minX;
  const dzPos = c.maxZ - p.z;
  const dzNeg = p.z - c.minZ;
  const dyPos = c.maxY - p.y;
  const dyNeg = p.y - c.minY;

  const candidates: Array<{ pen: number; target: Vec3Like }> = [
    { pen: dxPos, target: { x: c.maxX + clearance, y: p.y, z: p.z } },
    { pen: dxNeg, target: { x: c.minX - clearance, y: p.y, z: p.z } },
    { pen: dzPos, target: { x: p.x, y: p.y, z: c.maxZ + clearance } },
    { pen: dzNeg, target: { x: p.x, y: p.y, z: c.minZ - clearance } },
    { pen: dyPos, target: { x: p.x, y: c.maxY + clearance, z: p.z } },
  ];
  // Never push underneath a floor-level collider (minY <= 0.6)
  if (c.minY > 0.6) {
    candidates.push({ pen: dyNeg, target: { x: p.x, y: c.minY - clearance, z: p.z } });
  }

  candidates.sort((a, b) => a.pen - b.pen);
  return candidates[0].target;
}

/**
 * Pushes a 3D point cleanly outside any overlapping (or too-close) procedural static colliders.
 * Runs up to 3 relaxation passes so corner intersections resolve cleanly.
 */
export function extrudePointOutOfColliders(
  pos: Vec3Like,
  colliders: readonly FlashColliderBox[],
  clearance = FLASH_SURFACE_CLEARANCE
): Vec3Like {
  if (!colliders || colliders.length === 0) return cloneV(pos);
  const out = cloneV(pos);
  const detectMargin = Math.min(0.18, clearance * 0.5);

  for (let pass = 0; pass < 3; pass++) {
    let moved = false;
    for (let i = 0; i < colliders.length; i++) {
      const pushed = computeColliderPushOut(out, colliders[i], detectMargin, clearance);
      if (pushed) {
        out.x = pushed.x;
        out.y = pushed.y;
        out.z = pushed.z;
        moved = true;
      }
    }
    if (!moved) break;
  }
  return out;
}

/**
 * Computes a guaranteed wall/floor-safe spawn position in front of the caster's eye so
 * throwing a flash right next to a wall, crate, corner, or floor NEVER spawns it embedded
 * inside geometry.
 */
export function resolveSafeProjectileSpawnPos(opts: {
  eyePos: Vec3Like;
  dir: Vec3Like;
  desiredDist: number;
  raycast: FlashRaycastFn;
  floorHeight?: FlashFloorHeightFn;
  colliders?: readonly FlashColliderBox[];
  clearance?: number;
}): Vec3Like {
  const { eyePos, desiredDist, raycast, floorHeight, colliders } = opts;
  const clearance = opts.clearance ?? FLASH_SPAWN_CLEARANCE;
  const d = normalizeV(opts.dir);

  const probeDist = desiredDist + clearance;
  const hit = raycast(eyePos, d, probeDist);

  let pos: Vec3Like;
  if (hit && hit.dist < probeDist) {
    // Keep projectile strictly on the caster's side of the wall/floor
    const safeDist = Math.max(0.06, Math.min(desiredDist, hit.dist - clearance));
    pos = {
      x: eyePos.x + d.x * safeDist,
      y: eyePos.y + d.y * safeDist,
      z: eyePos.z + d.z * safeDist,
    };
    // If wall is ultra-close to eye, pull lightly along hit normal while staying near eye
    if (hit.dist <= clearance) {
      const along = Math.max(0.04, hit.dist * 0.45);
      pos = {
        x: eyePos.x + d.x * along,
        y: eyePos.y + d.y * along,
        z: eyePos.z + d.z * along,
      };
    }
  } else {
    pos = {
      x: eyePos.x + d.x * desiredDist,
      y: eyePos.y + d.y * desiredDist,
      z: eyePos.z + d.z * desiredDist,
    };
  }

  if (colliders && colliders.length > 0 && isPointInsideAnyCollider(pos, colliders, 0.08)) {
    // Fall back closer to eyePos if desired point clipped into an invisible collider
    const mid = {
      x: eyePos.x + d.x * 0.12,
      y: eyePos.y + d.y * 0.12,
      z: eyePos.z + d.z * 0.12,
    };
    pos = isPointInsideAnyCollider(mid, colliders, 0.04) ? cloneV(eyePos) : mid;
  }

  if (floorHeight) {
    const gy = floorHeight(pos.x, pos.y + 0.35, pos.z);
    if (gy !== null && pos.y < gy + 0.24) {
      pos.y = gy + 0.24;
    }
  }

  return pos;
}

/**
 * Swept-impact placement for a flash projectile hitting a wall, floor, or ceiling.
 * Pulls back along `hitNormal` by `clearance`, while verifying that the pull-back
 * does NOT push the flash into an adjacent corner wall or below the floor!
 */
export function resolveFlashImpactStandOff(opts: {
  prevPos: Vec3Like;
  hitPoint: Vec3Like;
  hitNormal: Vec3Like;
  raycast: FlashRaycastFn;
  floorHeight?: FlashFloorHeightFn;
  colliders?: readonly FlashColliderBox[];
  clearance?: number;
}): Vec3Like {
  const { prevPos, hitPoint, raycast, floorHeight, colliders } = opts;
  const clearance = opts.clearance ?? FLASH_SURFACE_CLEARANCE;
  const n = normalizeV(opts.hitNormal);

  let pos: Vec3Like = {
    x: hitPoint.x + n.x * clearance,
    y: hitPoint.y + n.y * clearance,
    z: hitPoint.z + n.z * clearance,
  };

  // Verify the pushed-off point wasn't pushed through a second wall in a tight corner
  const deltaDist = distV(prevPos, pos);
  if (deltaDist > 0.02) {
    const moveDir = normalizeV({
      x: pos.x - prevPos.x,
      y: pos.y - prevPos.y,
      z: pos.z - prevPos.z,
    });
    const cornerHit = raycast(prevPos, moveDir, deltaDist);
    if (cornerHit) {
      const safeDist = Math.max(0.0, cornerHit.dist - Math.min(clearance * 0.65, cornerHit.dist * 0.5));
      pos = {
        x: prevPos.x + moveDir.x * safeDist,
        y: prevPos.y + moveDir.y * safeDist,
        z: prevPos.z + moveDir.z * safeDist,
      };
    }
  }

  if (colliders && colliders.length > 0 && isPointInsideAnyCollider(pos, colliders, 0.08)) {
    pos = extrudePointOutOfColliders(pos, colliders, clearance);
  }

  if (floorHeight) {
    const gy = floorHeight(pos.x, pos.y + 0.4, pos.z);
    if (gy !== null && pos.y < gy + 0.30) {
      pos.y = gy + 0.30;
    }
  }

  return pos;
}

/**
 * Resolves velocity when a bouncing flash projectile (e.g. Yoru Blindside, KAY/O FLASH/drive)
 * touches a wall or floor AFTER exhausting its bounce count while its fuse is still active.
 * Keeps the flash alive cleanly outside the surface until `life <= 0` so it NEVER silently vanishes!
 */
export function resolveFlashPostBounceSlideVelocity(
  vel: Vec3Like,
  hitNormal: Vec3Like | null,
  isFloorHit: boolean
): Vec3Like {
  if (isFloorHit && (!hitNormal || hitNormal.y >= 0.55)) {
    const nextVy = Math.abs(vel.y) > 1.8 ? Math.abs(vel.y) * 0.28 : 0;
    return {
      x: vel.x * 0.55,
      y: nextVy,
      z: vel.z * 0.55,
    };
  }
  if (hitNormal) {
    const n = normalizeV(hitNormal);
    const dot = vel.x * n.x + vel.y * n.y + vel.z * n.z;
    let vx = vel.x;
    let vy = vel.y;
    let vz = vel.z;
    if (dot < 0) {
      const bounceFactor = 1.28; // gentle 0.28 restitution off surface
      vx -= n.x * dot * bounceFactor;
      vy -= n.y * dot * bounceFactor;
      vz -= n.z * dot * bounceFactor;
    }
    return { x: vx * 0.55, y: vy * 0.65, z: vz * 0.55 };
  }
  return { x: vel.x * 0.25, y: Math.max(0, vel.y * 0.25), z: vel.z * 0.25 };
}

const STANDOFF_PROBE_DIRS: ReadonlyArray<Vec3Like> = [
  { x: 1, y: 0, z: 0 },
  { x: -1, y: 0, z: 0 },
  { x: 0, y: 0, z: 1 },
  { x: 0, y: 0, z: -1 },
  { x: 0, y: -1, z: 0 },
  { x: 0, y: 1, z: 0 },
];

/**
 * Sanitizes ANY flash detonation coordinate right before LoS blind evaluation and visual burst.
 * Guarantees the flash center is NEVER buried inside a wall, crate, ramp, trim, or below the floor:
 * 1. If `lastSafePos` is provided and geometry lies between `lastSafePos` and `rawPos`, pulls back
 *    to the visible side of the intersected surface (`hit.point + hit.normal * clearance`).
 * 2. Extrudes strictly outside any overlapping procedural static colliders (AABB/OBB).
 * 3. Lifts flash cleanly above floor/ramp surface (`>= floorY + FLASH_FLOOR_CLEARANCE`).
 * 4. Runs 6-axis surface stand-off probes (`±X, ±Z, ±Y`) to push flush points away from walls/floors
 *    without crossing into opposite walls in narrow corners.
 */
export function resolveSafeFlashDetonationPos(
  rawPos: Vec3Like,
  opts: {
    lastSafePos?: Vec3Like | null;
    raycast: FlashRaycastFn;
    floorHeight?: FlashFloorHeightFn;
    colliders?: readonly FlashColliderBox[];
    clearance?: number;
    floorClearance?: number;
  }
): Vec3Like {
  const { lastSafePos, raycast, floorHeight, colliders } = opts;
  const clearance = opts.clearance ?? FLASH_SURFACE_CLEARANCE;
  const floorClearance = opts.floorClearance ?? FLASH_FLOOR_CLEARANCE;

  let pos = cloneV(rawPos);

  // 1. Back-trace from lastSafePos: if rawPos crossed into/through a wall or floor, pull back!
  if (lastSafePos) {
    const travelDist = distV(lastSafePos, pos);
    if (travelDist > 0.01) {
      const dir = normalizeV({
        x: pos.x - lastSafePos.x,
        y: pos.y - lastSafePos.y,
        z: pos.z - lastSafePos.z,
      });
      const hit = raycast(lastSafePos, dir, travelDist + 0.04);
      if (hit && hit.dist <= travelDist + 0.02) {
        const n = normalizeV(hit.normal);
        const candidate: Vec3Like = {
          x: hit.point.x + n.x * clearance,
          y: hit.point.y + n.y * clearance,
          z: hit.point.z + n.z * clearance,
        };
        // Ensure candidate stays on lastSafePos's side (doesn't overshoot past another wall)
        const backDist = distV(lastSafePos, candidate);
        if (backDist > 0.02) {
          const backDir = normalizeV({
            x: candidate.x - lastSafePos.x,
            y: candidate.y - lastSafePos.y,
            z: candidate.z - lastSafePos.z,
          });
          const blockCheck = raycast(lastSafePos, backDir, backDist);
          if (blockCheck) {
            const safeT = Math.max(0, blockCheck.dist * 0.5);
            pos = {
              x: lastSafePos.x + backDir.x * safeT,
              y: lastSafePos.y + backDir.y * safeT,
              z: lastSafePos.z + backDir.z * safeT,
            };
          } else {
            pos = candidate;
          }
        } else {
          pos = candidate;
        }
      }
    }
  }

  // 2. Extrude cleanly outside procedural static colliders (AABBs & rotated OBBs)
  if (colliders && colliders.length > 0) {
    pos = extrudePointOutOfColliders(pos, colliders, clearance);
  }

  // 3. Floor / ramp anti-embedding lift
  if (floorHeight) {
    // Check slightly above pos.y (+0.55m) so even a flash sunk up to 0.55m below a ramp/floor is rescued!
    const gy = floorHeight(pos.x, pos.y + 0.55, pos.z);
    if (gy !== null && pos.y < gy + floorClearance) {
      // Only lift if floor is actually at/above pos.y - 0.55 (avoid jumping through a low ceiling)
      const desiredY = gy + floorClearance;
      const ceilHit = raycast(
        { x: pos.x, y: Math.max(pos.y, gy + 0.05), z: pos.z },
        { x: 0, y: 1, z: 0 },
        floorClearance + 0.35
      );
      if (ceilHit && ceilHit.dist < floorClearance + 0.12) {
        pos.y = Math.max(gy + 0.14, Math.min(desiredY, gy + 0.05 + ceilHit.dist * 0.5));
      } else {
        pos.y = desiredY;
      }
    }
  }

  // 4. 6-direction surface stand-off relaxation (prevents flush contact on Drive 3D wall/floor meshes)
  for (let iter = 0; iter < 2; iter++) {
    let nudgeX = 0;
    let nudgeY = 0;
    let nudgeZ = 0;
    let hitAny = false;

    for (let i = 0; i < STANDOFF_PROBE_DIRS.length; i++) {
      const pDir = STANDOFF_PROBE_DIRS[i];
      const probeLen = pDir.y < 0 ? floorClearance : clearance;
      const hit = raycast(pos, pDir, probeLen);
      if (hit && hit.dist < probeLen) {
        const push = probeLen - hit.dist + 0.02;
        const n = normalizeV(hit.normal);
        // Ensure push moves away from the hit surface
        const sign = n.x * pDir.x + n.y * pDir.y + n.z * pDir.z > 0 ? -1 : 1;
        nudgeX += n.x * sign * push;
        nudgeY += n.y * sign * push;
        nudgeZ += n.z * sign * push;
        hitAny = true;
      }
    }

    if (!hitAny) break;
    const nudgeLen = Math.hypot(nudgeX, nudgeY, nudgeZ);
    if (nudgeLen < 0.01) break;

    const clampedLen = Math.min(nudgeLen, clearance * 1.25);
    const nudgeDir = {
      x: nudgeX / nudgeLen,
      y: nudgeY / nudgeLen,
      z: nudgeZ / nudgeLen,
    };

    // Never push through an opposite wall in a very narrow gap
    const oppHit = raycast(pos, nudgeDir, clampedLen + 0.06);
    const actualMove = oppHit ? Math.max(0, Math.min(clampedLen, oppHit.dist * 0.45)) : clampedLen;
    if (actualMove < 0.005) break;

    pos.x += nudgeDir.x * actualMove;
    pos.y += nudgeDir.y * actualMove;
    pos.z += nudgeDir.z * actualMove;
  }

  // Final procedural collider check after nudging
  if (colliders && colliders.length > 0 && isPointInsideAnyCollider(pos, colliders, 0.04)) {
    pos = extrudePointOutOfColliders(pos, colliders, clearance);
  }

  return pos;
}

/**
 * Resolves the true opposite-side exit point for wall-piercing abilities
 * (Breach Q Flashpoint, Breach C Aftershock, Vyse E RMB through-wall Arc Rose)
 * on BOTH hollow Drive 3D triangle meshes AND solid procedural box colliders.
 *
 * Replaces the broken 0.2m upward-ray `isPointInsideWall` check that left Breach Q
 * buried inside hollow walls on Drive 3D maps!
 */
export function resolveWallPierceExitPoint(opts: {
  hitPoint: Vec3Like;
  lookDir: Vec3Like;
  raycast: FlashRaycastFn;
  floorHeight?: FlashFloorHeightFn;
  colliders?: readonly FlashColliderBox[];
  maxThickness?: number;
  exitClearance?: number;
}): Vec3Like {
  const { hitPoint, raycast, floorHeight, colliders } = opts;
  const dir = normalizeV(opts.lookDir);
  const maxThickness = opts.maxThickness ?? FLASH_MAX_WALL_THICKNESS;
  const exitClearance = opts.exitClearance ?? 0.42;

  let exitPos: Vec3Like;

  if (colliders && colliders.length > 0) {
    // Procedural map: march forward through solid AABB/OBB colliders until cleanly outside
    let foundPos: Vec3Like | null = null;
    for (let step = 0.22; step <= maxThickness; step += 0.14) {
      const probe: Vec3Like = {
        x: hitPoint.x + dir.x * step,
        y: hitPoint.y + dir.y * step,
        z: hitPoint.z + dir.z * step,
      };
      if (!isPointInsideAnyCollider(probe, colliders, 0.12)) {
        // Advance extra clearance past the exit face without entering a second wall
        const extraCheck = raycast(probe, dir, exitClearance + 0.08);
        const advance = extraCheck ? Math.max(0, Math.min(exitClearance, extraCheck.dist * 0.45)) : exitClearance;
        foundPos = {
          x: probe.x + dir.x * advance,
          y: probe.y + dir.y * advance,
          z: probe.z + dir.z * advance,
        };
        break;
      }
    }
    exitPos =
      foundPos ?? {
        x: hitPoint.x + dir.x * Math.min(1.8, maxThickness),
        y: hitPoint.y + dir.y * Math.min(1.8, maxThickness),
        z: hitPoint.z + dir.z * Math.min(1.8, maxThickness),
      };
  } else {
    // Drive 3D hollow triangle mesh: trace forward from just past the entry face
    // to locate the wall's opposite backface (even across double-trim layers).
    let cursorT = 0.06;
    let lastBackfaceT: number | null = null;
    let blockingFrontfaceT: number | null = null;

    for (let hop = 0; hop < 4 && cursorT < maxThickness; hop++) {
      const origin: Vec3Like = {
        x: hitPoint.x + dir.x * cursorT,
        y: hitPoint.y + dir.y * cursorT,
        z: hitPoint.z + dir.z * cursorT,
      };
      const remaining = maxThickness - cursorT;
      const hit = raycast(origin, dir, remaining);
      if (!hit) break;

      const hitT = cursorT + hit.dist;
      if (hit.isBackface === true) {
        // Crossed the exit backface of the hollow wall!
        lastBackfaceT = hitT;
        cursorT = hitT + 0.06;
        // Peek just beyond (+0.45m) in case the wall has a secondary outer molding/trim backface
        const trimOrigin: Vec3Like = {
          x: hitPoint.x + dir.x * cursorT,
          y: hitPoint.y + dir.y * cursorT,
          z: hitPoint.z + dir.z * cursorT,
        };
        const trimHit = raycast(trimOrigin, dir, 0.48);
        if (trimHit && trimHit.isBackface === true) {
          lastBackfaceT = cursorT + trimHit.dist;
          cursorT = lastBackfaceT + 0.06;
          continue;
        }
        // Check if another solid front-facing wall stands immediately in front of the exit
        if (trimHit && trimHit.isBackface === false) {
          blockingFrontfaceT = cursorT + trimHit.dist;
        }
        break;
      } else if (hit.isBackface === false) {
        // Hit a front-facing surface across an open space (e.g., thin single-plane wall at t=0)
        blockingFrontfaceT = hitT;
        break;
      } else {
        // Fallback when raycaster does not expose winding (generic mock or double-sided mesh):
        // A hit within typical wall thickness (<= 2.6m) is treated as the back face of this wall.
        if (hitT <= 2.6 && lastBackfaceT === null) {
          lastBackfaceT = hitT;
          cursorT = hitT + 0.06;
        } else {
          blockingFrontfaceT = hitT;
          break;
        }
      }
    }

    if (lastBackfaceT !== null) {
      let targetT = lastBackfaceT + exitClearance;
      if (blockingFrontfaceT !== null) {
        const gap = Math.max(0.08, blockingFrontfaceT - lastBackfaceT);
        targetT = lastBackfaceT + Math.min(exitClearance, gap * 0.5);
      }
      exitPos = {
        x: hitPoint.x + dir.x * targetT,
        y: hitPoint.y + dir.y * targetT,
        z: hitPoint.z + dir.z * targetT,
      };
    } else {
      // Single-plane thin wall: step cleanly into open air past the entry face
      const targetT =
        blockingFrontfaceT !== null
          ? Math.min(exitClearance + 0.12, blockingFrontfaceT * 0.5)
          : exitClearance + 0.12;
      exitPos = {
        x: hitPoint.x + dir.x * targetT,
        y: hitPoint.y + dir.y * targetT,
        z: hitPoint.z + dir.z * targetT,
      };
    }
  }

  // Sanitize against floor & adjacent trims (without passing entry-side lastSafePos!)
  return resolveSafeFlashDetonationPos(exitPos, {
    raycast,
    floorHeight,
    colliders,
    clearance: FLASH_SURFACE_CLEARANCE,
    floorClearance: FLASH_FLOOR_CLEARANCE,
  });
}
