import * as THREE from 'three';

export type ControlledDroneKind = 'sova_c' | 'skye_q' | 'gekko_x' | 'tejo_c';

export interface DroneMapBounds {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  floorY?: number;
}

export interface DroneRaycastHit {
  dist: number;
  point: THREE.Vector3;
  normal: THREE.Vector3;
}

export interface DroneWorldAdapter {
  bounds: DroneMapBounds;
  maxCeilingY?: number;
  raycast: (origin: THREE.Vector3, dir: THREE.Vector3, maxDist: number) => DroneRaycastHit | null;
  getSupportHeight: (x: number, z: number, refY: number, radius: number) => number;
  moveAndSlide: (
    pos: THREE.Vector3,
    dx: number,
    dz: number,
    radius: number,
    capsuleHeight: number,
    isGrounded: boolean
  ) => void;
  isPointInPlayableArea?: (x: number, y: number, z: number) => boolean;
  constrainToPlayableArea?: (pos: THREE.Vector3, prevX: number, prevZ: number, radius: number) => boolean;
  buyPhaseOrigin?: { x: number; z: number } | null;
  buyPhaseMaxRadius?: number;
}

export interface DroneStepInput {
  kind: ControlledDroneKind;
  pos: THREE.Vector3;
  yaw: number;
  moveForward: number; // +1 forward, -1 backward
  moveRight: number;   // +1 right, -1 left
  climb: number;       // +1 ascend, -1 descend (sova_c only)
  speed: number;
  dt: number;
}

const _fwd = new THREE.Vector3();
const _right = new THREE.Vector3();
const _wish = new THREE.Vector3();
const _probeOrig = new THREE.Vector3();
const _probeDir = new THREE.Vector3();
const _footProbe = new THREE.Vector3();
const _upDir = new THREE.Vector3(0, 1, 0);
const _downDir = new THREE.Vector3(0, -1, 0);

function clampToBuyPhase(
  pos: THREE.Vector3,
  origin: { x: number; z: number } | null | undefined,
  maxRadius: number
): void {
  if (!origin || maxRadius <= 0) return;
  const dx = pos.x - origin.x;
  const dz = pos.z - origin.z;
  const dist = Math.hypot(dx, dz);
  if (dist > maxRadius) {
    const s = maxRadius / dist;
    pos.x = origin.x + dx * s;
    pos.z = origin.z + dz * s;
  }
}

function enforcePlayableSilhouette(
  pos: THREE.Vector3,
  prevX: number,
  prevZ: number,
  groundRefY: number,
  radius: number,
  world: DroneWorldAdapter
): void {
  const b = world.bounds;
  const pad = Math.max(0.6, radius + 0.15);
  pos.x = THREE.MathUtils.clamp(pos.x, b.minX + pad, b.maxX - pad);
  pos.z = THREE.MathUtils.clamp(pos.z, b.minZ + pad, b.maxZ - pad);

  if (world.constrainToPlayableArea) {
    world.constrainToPlayableArea(pos, prevX, prevZ, radius);
  }
  if (world.isPointInPlayableArea) {
    const checkY = world.getSupportHeight(pos.x, pos.z, groundRefY + 1.5, radius);
    if (!world.isPointInPlayableArea(pos.x, checkY, pos.z)) {
      // Try sliding along X-only or Z-only before reverting
      const candX = pos.x;
      const candZ = pos.z;
      const yX = world.getSupportHeight(candX, prevZ, groundRefY + 1.5, radius);
      const yZ = world.getSupportHeight(prevX, candZ, groundRefY + 1.5, radius);
      if (world.isPointInPlayableArea(candX, yX, prevZ)) {
        pos.z = prevZ;
      } else if (world.isPointInPlayableArea(prevX, yZ, candZ)) {
        pos.x = prevX;
      } else {
        pos.x = prevX;
        pos.z = prevZ;
      }
    }
  }
}

/**
 * Resolves a safe, wall-free, playable-area-verified spawn position for a controlled drone.
 * Prevents drones launched while facing a map boundary wall from spawning outside the map.
 */
export function resolveSafeDroneSpawn(
  playerPos: THREE.Vector3,
  playerYaw: number,
  yOff: number,
  world: DroneWorldAdapter
): THREE.Vector3 {
  const fwdX = -Math.sin(playerYaw);
  const fwdZ = -Math.cos(playerYaw);
  const desiredDist = 1.35;
  const droneRadius = 0.42;

  _probeOrig.set(playerPos.x, playerPos.y + Math.min(1.35, Math.max(0.55, yOff)), playerPos.z);
  _probeDir.set(fwdX, 0, fwdZ).normalize();
  const wallHit = world.raycast(_probeOrig, _probeDir, desiredDist + droneRadius);
  let spawnDist = desiredDist;
  if (wallHit && wallHit.dist < desiredDist + droneRadius) {
    spawnDist = Math.max(0.18, wallHit.dist - droneRadius - 0.08);
  }

  const startPos = new THREE.Vector3(
    playerPos.x + fwdX * spawnDist,
    playerPos.y + yOff,
    playerPos.z + fwdZ * spawnDist
  );

  // Pull back along ray if candidate lies outside the official playable silhouette
  if (world.isPointInPlayableArea) {
    const gy = world.getSupportHeight(startPos.x, startPos.z, playerPos.y + 1.8, 0.35);
    if (!world.isPointInPlayableArea(startPos.x, gy, startPos.z)) {
      let found = false;
      for (const frac of [0.65, 0.35, 0.15, 0.0]) {
        const cx = playerPos.x + fwdX * spawnDist * frac;
        const cz = playerPos.z + fwdZ * spawnDist * frac;
        const cgy = world.getSupportHeight(cx, cz, playerPos.y + 1.8, 0.35);
        if (world.isPointInPlayableArea(cx, cgy, cz)) {
          startPos.x = cx;
          startPos.z = cz;
          found = true;
          break;
        }
      }
      if (!found) {
        startPos.x = playerPos.x;
        startPos.z = playerPos.z;
      }
    }
  }

  clampToBuyPhase(startPos, world.buyPhaseOrigin, world.buyPhaseMaxRadius ?? 14.5);

  const groundY = world.getSupportHeight(startPos.x, startPos.z, playerPos.y + 1.5, 0.35);
  let targetY = groundY + yOff;

  // Verify overhead ceiling clearance so drone never spawns clipped inside a low roof
  _probeOrig.set(startPos.x, groundY + 0.35, startPos.z);
  const ceilHit = world.raycast(_probeOrig, _upDir, yOff + 0.5);
  if (ceilHit) {
    const maxSafeY = groundY + 0.35 + Math.max(0.25, ceilHit.dist - 0.38);
    targetY = Math.min(targetY, maxSafeY);
  }
  startPos.y = Math.max(groundY + 0.55, targetY);

  const b = world.bounds;
  startPos.x = THREE.MathUtils.clamp(startPos.x, b.minX + 0.65, b.maxX - 0.65);
  startPos.z = THREE.MathUtils.clamp(startPos.z, b.minZ + 0.65, b.maxZ - 0.65);
  return startPos;
}

/**
 * Advances a controlled drone (Sova Owl Drone, Tejo Stealth Drone, Skye Trailblazer, Gekko Thrash)
 * with full 3D wall/ceiling raycasting, official playable-area silhouette containment, and active map bounds.
 */
export function stepControlledDronePhysics(
  input: DroneStepInput,
  world: DroneWorldAdapter
): void {
  const { kind, pos, yaw, moveForward, moveRight, climb, speed } = input;
  const dt = Math.min(Math.max(input.dt, 0), 0.05);
  if (dt <= 0) return;

  const isFlying = kind === 'sova_c';
  const droneRadius = isFlying ? 0.38 : 0.36;
  const hoverOff = kind === 'tejo_c' ? 0.85 : kind === 'gekko_x' ? 0.72 : 0.65;

  _fwd.set(-Math.sin(yaw), 0, -Math.cos(yaw));
  _right.set(Math.cos(yaw), 0, -Math.sin(yaw));
  _wish.set(0, 0, 0);

  if (kind === 'skye_q') {
    if (moveForward > 0) _wish.addScaledVector(_fwd, 1);
    else if (moveForward < 0) _wish.addScaledVector(_fwd, -0.45);
    if (moveRight !== 0) _wish.addScaledVector(_right, moveRight * 0.55);
  } else {
    _wish.addScaledVector(_fwd, moveForward).addScaledVector(_right, moveRight);
  }

  const prevX = pos.x;
  const prevZ = pos.z;
  const startGroundY = world.getSupportHeight(pos.x, pos.z, pos.y + 1.0, 0.35);

  if (_wish.lengthSq() > 0.0001) {
    _wish.normalize();
    const totalDx = _wish.x * speed * dt;
    const totalDz = _wish.z * speed * dt;
    const totalDist = Math.hypot(totalDx, totalDz);
    const substeps = Math.max(1, Math.min(4, Math.ceil(totalDist / 0.32)));
    const stepDx = totalDx / substeps;
    const stepDz = totalDz / substeps;

    for (let s = 0; s < substeps; s++) {
      const subPrevX = pos.x;
      const subPrevZ = pos.z;

      if (isFlying) {
        // 1. Direct 3D horizontal raycast at drone body altitude (center + top/bottom rims)
        //    blocks flying through mid-air walls, window frames, and upper map barriers!
        let remX = stepDx;
        let remZ = stepDz;
        const stepLen = Math.hypot(remX, remZ);
        if (stepLen > 1e-4) {
          _probeDir.set(remX / stepLen, 0, remZ / stepLen);
          let nearestHit: DroneRaycastHit | null = null;
          for (const dyOff of [0, 0.18, -0.18]) {
            _probeOrig.set(pos.x, pos.y + dyOff, pos.z);
            const h = world.raycast(_probeOrig, _probeDir, stepLen + droneRadius + 0.06);
            if (h && Math.abs(h.normal.y) < 0.62 && (!nearestHit || h.dist < nearestHit.dist)) {
              nearestHit = h;
            }
          }
          if (nearestHit && nearestHit.dist <= stepLen + droneRadius + 0.04) {
            const nx = nearestHit.normal.x;
            const nz = nearestHit.normal.z;
            const nLen = Math.hypot(nx, nz);
            if (nLen > 1e-4) {
              const unx = nx / nLen;
              const unz = nz / nLen;
              const safeAdvance = Math.max(0, nearestHit.dist - droneRadius - 0.04);
              pos.x += _probeDir.x * safeAdvance;
              pos.z += _probeDir.z * safeAdvance;
              const leftover = Math.max(0, stepLen - safeAdvance);
              let slideX = _probeDir.x * leftover;
              let slideZ = _probeDir.z * leftover;
              const into = slideX * unx + slideZ * unz;
              if (into < 0) {
                slideX -= into * unx;
                slideZ -= into * unz;
              }
              remX = slideX;
              remZ = slideZ;
            } else {
              remX = 0;
              remZ = 0;
            }
          }
        }

        // 2. Capsule slide at drone body bottom against dynamic walls & terrain geometry
        _footProbe.set(pos.x, Math.max(startGroundY, pos.y - 0.28), pos.z);
        world.moveAndSlide(_footProbe, remX, remZ, droneRadius, 0.62, false);
        pos.x = _footProbe.x;
        pos.z = _footProbe.z;

        // 3. Strictly enforce official playable map silhouette even at elevated flight altitude
        enforcePlayableSilhouette(pos, subPrevX, subPrevZ, startGroundY, droneRadius + 0.06, world);
      } else {
        // Ground-hugging drone / creature (Skye Trailblazer, Gekko Thrash, Tejo Stealth Drone):
        // Slide at true ground elevation so walls, doorways, crates, and ramps collide authentically.
        const subGroundY = world.getSupportHeight(pos.x, pos.z, pos.y + 1.0, 0.35);
        _footProbe.set(pos.x, subGroundY, pos.z);
        world.moveAndSlide(_footProbe, stepDx, stepDz, droneRadius, 0.85, true);

        // Guard against clipping under low beams at hover altitude
        const movedDx = _footProbe.x - subPrevX;
        const movedDz = _footProbe.z - subPrevZ;
        const movedLen = Math.hypot(movedDx, movedDz);
        if (movedLen > 1e-4) {
          _probeOrig.set(subPrevX, subGroundY + hoverOff, subPrevZ);
          _probeDir.set(movedDx / movedLen, 0, movedDz / movedLen);
          const headHit = world.raycast(_probeOrig, _probeDir, movedLen + droneRadius);
          if (headHit && Math.abs(headHit.normal.y) < 0.55 && headHit.dist < movedLen + droneRadius) {
            const safe = Math.max(0, headHit.dist - droneRadius - 0.03);
            pos.x = subPrevX + _probeDir.x * safe;
            pos.z = subPrevZ + _probeDir.z * safe;
          } else {
            pos.x = _footProbe.x;
            pos.z = _footProbe.z;
          }
        }
        enforcePlayableSilhouette(pos, subPrevX, subPrevZ, subGroundY, droneRadius + 0.06, world);
      }
    }
  } else {
    enforcePlayableSilhouette(pos, prevX, prevZ, startGroundY, droneRadius + 0.06, world);
  }

  clampToBuyPhase(pos, world.buyPhaseOrigin, world.buyPhaseMaxRadius ?? 14.5);

  const groundY = world.getSupportHeight(pos.x, pos.z, pos.y + 1.2, 0.35);

  if (isFlying) {
    // Sova Owl Drone vertical flight with strict ceiling & floor raycast collision
    const climbDelta = climb * 6.2 * dt;
    let nextY = pos.y + climbDelta;

    // Ceiling raycast upward from current center
    const ceilProbeDist = Math.max(0.55, Math.max(0, climbDelta) + 0.52);
    _probeOrig.set(pos.x, pos.y, pos.z);
    const ceilHit = world.raycast(_probeOrig, _upDir, ceilProbeDist);
    if (ceilHit) {
      const ceilCap = pos.y + Math.max(-0.25, ceilHit.dist - 0.42);
      nextY = Math.min(nextY, ceilCap);
    }

    // Floor raycast downward from current center so drone never sinks into bridges/floors
    const downProbeDist = Math.max(0.85, Math.max(0, -climbDelta) + 0.72);
    const floorHit = world.raycast(_probeOrig, _downDir, downProbeDist);
    let minFlightY = groundY + 0.58;
    if (floorHit) {
      minFlightY = Math.max(minFlightY, floorHit.point.y + 0.55);
    }

    // Cap maximum flight altitude so drone can scout elevated balconies/heavens
    // without ever soaring above outer map walls into the skybox
    const localMaxY = groundY + 5.2;
    const globalMaxY = world.maxCeilingY !== undefined ? world.maxCeilingY : localMaxY;
    const maxFlightY = Math.max(minFlightY + 0.25, Math.min(localMaxY, globalMaxY));

    pos.y = THREE.MathUtils.clamp(nextY, minFlightY, maxFlightY);
  } else {
    let targetY = groundY + hoverOff;
    _probeOrig.set(pos.x, groundY + 0.3, pos.z);
    const ceilHit = world.raycast(_probeOrig, _upDir, hoverOff + 0.4);
    if (ceilHit) {
      targetY = Math.min(targetY, groundY + 0.3 + Math.max(0.22, ceilHit.dist - 0.32));
    }
    pos.y = Math.max(groundY + 0.48, targetY);
  }

  // Final safety clamp to active map bounds (never legacy small MAP_BOUNDS on official 3D maps!)
  const b = world.bounds;
  pos.x = THREE.MathUtils.clamp(pos.x, b.minX + 0.65, b.maxX - 0.65);
  pos.z = THREE.MathUtils.clamp(pos.z, b.minZ + 0.65, b.maxZ - 0.65);
}
