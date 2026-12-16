import test from 'node:test';
import assert from 'node:assert/strict';
import {
  FLASH_FLOOR_CLEARANCE,
  FLASH_SURFACE_CLEARANCE,
  extrudePointOutOfColliders,
  isPointInsideAnyCollider,
  resolveFlashImpactStandOff,
  resolveFlashPostBounceSlideVelocity,
  resolveSafeFlashDetonationPos,
  resolveSafeProjectileSpawnPos,
  resolveWallPierceExitPoint,
  type FlashColliderBox,
  type FlashRaycastFn,
  type FlashRaycastHit,
  type Vec3Like,
} from '../src/game/systems/flashPhysics';

/** Helper: ray vs axis-aligned plane x = planeX (two-sided, reports backface when normal aligns with ray). */
function makeWallPlanesRaycast(
  planes: Array<{
    axis: 'x' | 'y' | 'z';
    coord: number;
    outwardSign: 1 | -1;
    minA?: number;
    maxA?: number;
    minB?: number;
    maxB?: number;
  }>
): FlashRaycastFn {
  return (origin: Vec3Like, dir: Vec3Like, maxDist: number): FlashRaycastHit | null => {
    const len = Math.hypot(dir.x, dir.y, dir.z);
    if (len < 1e-7) return null;
    const dx = dir.x / len;
    const dy = dir.y / len;
    const dz = dir.z / len;

    let best: FlashRaycastHit | null = null;
    for (const p of planes) {
      const oAxis = p.axis === 'x' ? origin.x : p.axis === 'y' ? origin.y : origin.z;
      const dAxis = p.axis === 'x' ? dx : p.axis === 'y' ? dy : dz;
      if (Math.abs(dAxis) < 1e-7) continue;
      const t = (p.coord - oAxis) / dAxis;
      if (t <= 0.001 || t > maxDist) continue;
      if (best && t >= best.dist) continue;

      const px = origin.x + dx * t;
      const py = origin.y + dy * t;
      const pz = origin.z + dz * t;

      const a = p.axis === 'x' ? pz : px;
      const b = p.axis === 'y' ? pz : py;
      if (p.minA !== undefined && a < p.minA) continue;
      if (p.maxA !== undefined && a > p.maxA) continue;
      if (p.minB !== undefined && b < p.minB) continue;
      if (p.maxB !== undefined && b > p.maxB) continue;

      const isBackface = dAxis * p.outwardSign > 0;
      const normalSign = isBackface ? -p.outwardSign : p.outwardSign;
      const normal: Vec3Like =
        p.axis === 'x'
          ? { x: normalSign, y: 0, z: 0 }
          : p.axis === 'y'
          ? { x: 0, y: normalSign, z: 0 }
          : { x: 0, y: 0, z: normalSign };

      best = {
        dist: t,
        point: { x: px, y: py, z: pz },
        normal,
        isBackface,
      };
    }
    return best;
  };
}

test('resolveSafeProjectileSpawnPos prevents spawning inside a wall right in front of the caster', () => {
  // Wall face at z = -0.35 (normal pointing +Z toward caster at z = 0)
  const raycast = makeWallPlanesRaycast([{ axis: 'z', coord: -0.35, outwardSign: 1 }]);
  const spawn = resolveSafeProjectileSpawnPos({
    eyePos: { x: 0, y: 1.55, z: 0 },
    dir: { x: 0, y: 0, z: -1 },
    desiredDist: 0.7,
    raycast,
  });

  // Must remain strictly in front of the wall (z > -0.35) instead of spawning at z = -0.7 inside it!
  assert.ok(spawn.z > -0.35, `Expected spawn.z (${spawn.z}) > -0.35 (caster side of wall)`);
  assert.ok(spawn.z <= 0, `Expected spawn.z (${spawn.z}) <= 0 (in front of eye)`);
});

test('resolveSafeProjectileSpawnPos clamps above floor when throwing straight down', () => {
  const raycast = makeWallPlanesRaycast([{ axis: 'y', coord: 0, outwardSign: 1 }]);
  const spawn = resolveSafeProjectileSpawnPos({
    eyePos: { x: 0, y: 0.45, z: 0 },
    dir: { x: 0, y: -1, z: 0 },
    desiredDist: 0.7,
    raycast,
    floorHeight: () => 0,
  });
  assert.ok(spawn.y >= 0.24, `Expected spawn.y (${spawn.y}) >= 0.24 above floor`);
});

test('resolveFlashImpactStandOff keeps flash outside a tight 90-degree wall corner', () => {
  // Corner: back wall at z = -5 (normal +Z) and right wall at x = 0.15 (normal -X)
  const raycast = makeWallPlanesRaycast([
    { axis: 'z', coord: -5, outwardSign: 1 },
    { axis: 'x', coord: 0.15, outwardSign: -1 },
  ]);

  // Impact hits diagonal wall normal pointing slightly into +X (would clip into x = 0.15 without corner check)
  const pos = resolveFlashImpactStandOff({
    prevPos: { x: -0.2, y: 1.5, z: -4.6 },
    hitPoint: { x: 0.05, y: 1.5, z: -5.0 },
    hitNormal: { x: 0.707, y: 0, z: 0.707 },
    raycast,
    floorHeight: () => 0,
  });

  assert.ok(pos.x < 0.15, `Expected corner-safe pos.x (${pos.x}) < 0.15 (must not penetrate right wall)`);
  assert.ok(pos.z > -5.0, `Expected corner-safe pos.z (${pos.z}) > -5.0 (must stay in front of back wall)`);
});

test('resolveSafeFlashDetonationPos recovers a flash that stepped past a wall back to lastSafePos side', () => {
  const raycast = makeWallPlanesRaycast([{ axis: 'z', coord: -5.0, outwardSign: 1 }]);
  const safe = resolveSafeFlashDetonationPos(
    { x: 0, y: 1.5, z: -5.45 }, // embedded 0.45m behind the wall
    {
      lastSafePos: { x: 0, y: 1.5, z: -4.2 },
      raycast,
      floorHeight: () => 0,
    }
  );

  assert.ok(
    safe.z >= -5.0 + FLASH_SURFACE_CLEARANCE - 0.02,
    `Expected pulled-back safe.z (${safe.z}) >= ${-5.0 + FLASH_SURFACE_CLEARANCE}`
  );
});

test('resolveSafeFlashDetonationPos extrudes flash center buried inside a procedural AABB & rotated OBB collider', () => {
  const colliders: FlashColliderBox[] = [
    { minX: -2, maxX: 2, minY: 0, maxY: 4, minZ: -6, maxZ: -4 },
    {
      minX: 4,
      maxX: 8,
      minY: 0,
      maxY: 3,
      minZ: -2,
      maxZ: 2,
      rotY: Math.PI / 4,
      cx: 6,
      cz: 0,
      halfW: 1.2,
      halfD: 1.2,
    },
  ];

  // Buried inside AABB near front face (z = -4.2)
  const safeAabb = resolveSafeFlashDetonationPos(
    { x: 0, y: 1.5, z: -4.25 },
    {
      raycast: () => null,
      floorHeight: () => 0,
      colliders,
    }
  );
  assert.equal(isPointInsideAnyCollider(safeAabb, colliders, 0.05), false);
  assert.ok(safeAabb.z >= -4 + FLASH_SURFACE_CLEARANCE - 0.02);

  // Buried inside rotated OBB
  const safeObb = extrudePointOutOfColliders({ x: 6.1, y: 1.5, z: 0.1 }, colliders, FLASH_SURFACE_CLEARANCE);
  assert.equal(isPointInsideAnyCollider(safeObb, colliders, 0.05), false);
});

test('resolveSafeFlashDetonationPos lifts flash sunk below a floor or ramp cleanly above floor clearance', () => {
  const safe = resolveSafeFlashDetonationPos(
    { x: 3, y: -0.22, z: 4 },
    {
      raycast: makeWallPlanesRaycast([{ axis: 'y', coord: 0, outwardSign: 1 }]),
      floorHeight: () => 0,
    }
  );
  assert.ok(
    safe.y >= FLASH_FLOOR_CLEARANCE - 0.02,
    `Expected safe.y (${safe.y}) >= ${FLASH_FLOOR_CLEARANCE}`
  );
});

test('resolveWallPierceExitPoint finds true opposite face of a 2.0m hollow Drive 3D wall (Breach Q / Vyse E)', () => {
  // Hollow Drive 3D wall spanning z = -5.0 (front face, normal +Z) to z = -7.0 (back face, outward normal -Z)
  const raycast = makeWallPlanesRaycast([
    { axis: 'z', coord: -5.0, outwardSign: 1 },
    { axis: 'z', coord: -7.0, outwardSign: -1 },
  ]);

  const exit = resolveWallPierceExitPoint({
    hitPoint: { x: 0, y: 1.5, z: -5.0 },
    lookDir: { x: 0, y: 0, z: -1 },
    raycast,
    floorHeight: () => 0,
  });

  // Must emerge strictly past the back face z = -7.0 (NOT stuck at z = -5.8 inside the hollow wall!)
  assert.ok(
    exit.z <= -7.35,
    `Expected Breach/Vyse exit.z (${exit.z}) <= -7.35 cleanly outside the 2m hollow wall`
  );
});

test('resolveWallPierceExitPoint handles single-plane thin Drive walls without overshooting across the next room', () => {
  // Thin single-plane wall at z = -5.0, plus an unrelated far wall across a 4m corridor at z = -9.0 (front-facing +Z!)
  const raycast = makeWallPlanesRaycast([
    { axis: 'z', coord: -5.0, outwardSign: 1 },
    { axis: 'z', coord: -9.0, outwardSign: 1 },
  ]);

  const exit = resolveWallPierceExitPoint({
    hitPoint: { x: 0, y: 1.5, z: -5.0 },
    lookDir: { x: 0, y: 0, z: -1 },
    raycast,
    floorHeight: () => 0,
  });

  // Must emerge right behind the thin wall (~z = -5.54), NOT behind the far wall at z = -9!
  assert.ok(exit.z < -5.3, `Expected exit.z (${exit.z}) < -5.3`);
  assert.ok(exit.z > -7.0, `Expected exit.z (${exit.z}) > -7.0 (should stay in room behind thin wall)`);
});

test('resolveWallPierceExitPoint pierces procedural solid box collider cleanly to far side', () => {
  const colliders: FlashColliderBox[] = [
    { minX: -5, maxX: 5, minY: 0, maxY: 4, minZ: -7.2, maxZ: -5.0 },
  ];
  const exit = resolveWallPierceExitPoint({
    hitPoint: { x: 0, y: 1.5, z: -5.0 },
    lookDir: { x: 0, y: 0, z: -1 },
    raycast: () => null,
    floorHeight: () => 0,
    colliders,
  });

  assert.equal(isPointInsideAnyCollider(exit, colliders, 0.1), false);
  assert.ok(exit.z <= -7.5, `Expected procedural pierce exit.z (${exit.z}) <= -7.5`);
});

test('resolveFlashPostBounceSlideVelocity keeps post-bounce flashes (Yoru Q / KAY/O Q) sliding gently instead of vanishing', () => {
  const floorSlide = resolveFlashPostBounceSlideVelocity({ x: 8, y: -6, z: 4 }, { x: 0, y: 1, z: 0 }, true);
  assert.ok(floorSlide.y > 0, 'Floor contact should gently lift Y');
  assert.ok(Math.abs(floorSlide.x) < 8, 'Floor contact should damp horizontal speed');

  const wallSlide = resolveFlashPostBounceSlideVelocity({ x: 0, y: -1, z: -10 }, { x: 0, y: 0, z: 1 }, false);
  assert.ok(wallSlide.z > 0, 'Wall contact should push Z velocity back off the wall normal');
});
