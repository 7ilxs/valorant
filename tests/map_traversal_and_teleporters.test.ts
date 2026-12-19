import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {
  findNearestGrabbableRope,
  getDriveMapRopes,
  getDriveMapTeleporters,
  getProceduralMapRopes,
  isBindExitDoorTriggered,
  resolveBindExitDoorCollision,
  stepRopeTraversal,
} from '../src/game/mapTraversal';
import { MapId } from '../src/game/types';

test('all 6 VALORANT rope-bearing maps define valid yellow ropes/ziplines', () => {
  const ropeMaps: MapId[] = ['split', 'icebox', 'breeze', 'fracture', 'lotus', 'abyss'];
  for (const mapId of ropeMaps) {
    const driveRopes = getDriveMapRopes(mapId);
    const procRopes = getProceduralMapRopes(mapId);
    assert.ok(driveRopes.length >= 1, `${mapId} should have at least 1 drive rope/zipline`);
    assert.ok(procRopes.length >= 1, `${mapId} should have at least 1 procedural rope/zipline`);
    for (const r of driveRopes) {
      const span = Math.hypot(r.end.x - r.start.x, r.end.y - r.start.y, r.end.z - r.start.z);
      assert.ok(span >= 2.0, `${r.id} span should be >= 2.0m (got ${span.toFixed(2)})`);
      assert.ok(r.grabRadius >= 1.8, `${r.id} grabRadius should be >= 1.8m`);
      assert.ok(r.labelJa.length > 0, `${r.id} must have a Japanese label`);
    }
  }
});

test('vertical rope grab, climb up/down, and clean top/bottom dismount work', () => {
  const lotusRopes = getDriveMapRopes('lotus');
  assert.equal(lotusRopes.length, 1);
  const rope = lotusRopes[0];

  // Player standing near base of Lotus A Top yellow rope can grab it
  const cand = findNearestGrabbableRope({ x: rope.start.x + 0.5, y: rope.start.y, z: rope.start.z }, lotusRopes);
  assert.ok(cand, 'player near base of yellow rope should find grab candidate');
  assert.equal(cand.rope.id, rope.id);

  // Climb upward with W until reaching the top ledge
  let t = cand.t;
  let dismountedTop = false;
  let finalPos = { ...rope.start };
  for (let step = 0; step < 60; step++) {
    const res = stepRopeTraversal(
      rope,
      t,
      { forward: true, back: false, shift: false, lookYaw: 0, lookPitch: 0 },
      0.05
    );
    t = res.t;
    finalPos = res.pos;
    if (res.dismounted) {
      dismountedTop = res.dismountEnd === 'end';
      break;
    }
  }
  assert.ok(dismountedTop, 'holding W on vertical rope should climb to top and dismount cleanly');
  assert.ok(finalPos.y >= rope.end.y - 0.05, 'top dismount Y should reach upper floor');

  // Climb downward with S from top to bottom
  t = 0.95;
  let dismountedBottom = false;
  for (let step = 0; step < 60; step++) {
    const res = stepRopeTraversal(
      rope,
      t,
      { forward: false, back: true, shift: false, lookYaw: 0, lookPitch: 0 },
      0.05
    );
    t = res.t;
    finalPos = res.pos;
    if (res.dismounted) {
      dismountedBottom = res.dismountEnd === 'start';
      break;
    }
  }
  assert.ok(dismountedBottom, 'holding S on vertical rope should descend and dismount at bottom');
  assert.ok(finalPos.y <= rope.start.y + 0.1, 'bottom dismount Y should reach lower floor');
});

test('Fracture central chasm has 2 parallel ziplines crossing back and forth across the chasm', () => {
  const fractureRopes = getDriveMapRopes('fracture');
  const zips = fractureRopes.filter((r) => r.kind === 'zipline');
  assert.equal(zips.length, 2, 'Fracture must have 2 parallel central chasm ziplines');

  for (const zip of zips) {
    assert.ok(zip.start.x < -30, `${zip.id} starts on South platform`);
    assert.ok(zip.end.x > 35, `${zip.id} ends on North platform across chasm`);

    // Ride from South (-34.5) to North (+40.5) looking toward +X (yaw = -PI/2 -> fwd = (+1, 0))
    let t = 0.02;
    let reachedNorth = false;
    let pos = { ...zip.start };
    for (let i = 0; i < 200; i++) {
      const res = stepRopeTraversal(
        zip,
        t,
        { forward: true, back: false, shift: false, lookYaw: -Math.PI / 2, lookPitch: 0 },
        0.05
      );
      t = res.t;
      pos = res.pos;
      if (res.dismounted && res.dismountEnd === 'end') {
        reachedNorth = true;
        break;
      }
    }
    assert.ok(reachedNorth, `${zip.id} must carry player across central chasm to North side`);
    assert.ok(pos.x > 40, 'North dismount should land on North ramp');

    // Ride BACK from North (+40.5) to South (-34.5) looking toward -X (yaw = +PI/2 -> fwd = (-1, 0))
    t = 0.98;
    let reachedSouth = false;
    for (let i = 0; i < 200; i++) {
      const res = stepRopeTraversal(
        zip,
        t,
        { forward: true, back: false, shift: false, lookYaw: Math.PI / 2, lookPitch: 0 },
        0.05
      );
      t = res.t;
      pos = res.pos;
      if (res.dismounted && res.dismountEnd === 'start') {
        reachedSouth = true;
        break;
      }
    }
    assert.ok(reachedSouth, `${zip.id} must carry player back across central chasm to South side`);
    assert.ok(pos.x < -34, 'South dismount should land on South ramp');
  }
});

test('Bind defines both official one-way teleporters (A Short->B Short, B Long->A Showers) with one-way exit doors', () => {
  const bindTps = getDriveMapTeleporters('bind');
  assert.equal(bindTps.length, 2, 'Bind must have exactly 2 official one-way teleporters');

  const tpAtoB = bindTps.find((t) => t.id === 'bind_tp_a_to_b');
  const tpBtoA = bindTps.find((t) => t.id === 'bind_tp_b_to_a');
  assert.ok(tpAtoB, 'A Short -> B Short teleporter must exist');
  assert.ok(tpBtoA, 'B Long -> A Showers teleporter must exist');

  // Verify A->B lands elevated at B Short exit room (~y=4.0) with a one-way exit door
  assert.ok((tpAtoB.toY ?? 0) > 3.5, 'A->B exit room is on elevated B Short level (y ~ 4.0)');
  assert.ok(tpAtoB.exitDoor, 'A->B must define a one-way exit door');
  assert.ok(tpBtoA.exitDoor, 'B->A must define a one-way exit door');

  // One-way exit door opens ONLY from inside (z > door.z), NOT from outside (z < door.z)
  const door = tpAtoB.exitDoor!;
  const outsidePos = new THREE.Vector3(door.x, door.y, door.z - 1.2);
  const insidePos = new THREE.Vector3(door.x, door.y, door.z + 1.5);
  assert.equal(isBindExitDoorTriggered(door, [outsidePos]), false, 'door must stay closed from outside');
  assert.equal(isBindExitDoorTriggered(door, [insidePos]), true, 'door must open automatically from inside');

  // Solid collision blocks walking into exit room from outside when door is closed
  const probe = new THREE.Vector3(door.x, door.y, door.z - 0.15);
  const blocked = resolveBindExitDoorCollision(probe, 0.35, 1.8, door, 0);
  assert.equal(blocked, true, 'closed exit door must block entry from outside');
  assert.ok(probe.z <= door.z - 0.35, 'blocked player should remain outside the door');

  // Open door lets player walk out smoothly
  const exitProbe = new THREE.Vector3(door.x, door.y, door.z - 0.1);
  const blockedWhenOpen = resolveBindExitDoorCollision(exitProbe, 0.35, 1.8, door, 0.85);
  assert.equal(blockedWhenOpen, false, 'open exit door must allow smooth exit');
});

test('Abyss GLB physics allows falling into chasms/voids without invisible floors and aligns all 3 ropes to open shafts', async () => {
  const fs = await import('node:fs');
  const path = await import('node:path');
  const g = globalThis as unknown as Record<string, unknown>;
  if (!g.self) g.self = globalThis;
  if (!g.createImageBitmap) {
    g.createImageBitmap = async () => ({ width: 1, height: 1, close() {} });
  }
  const { GLTFLoader } = await import('three/examples/jsm/loaders/GLTFLoader.js');
  const { MeshoptDecoder } = await import('three/examples/jsm/libs/meshopt_decoder.module.js');
  const { DriveMapPhysics } = await import('../src/game/driveMapArena');

  await MeshoptDecoder.ready;
  const glbPath = path.resolve(process.cwd(), 'public/models/maps/drive_abyss.glb');
  const metaPath = path.resolve(process.cwd(), 'public/models/maps/drive_abyss.meta.json');
  const buf = fs.readFileSync(glbPath);
  const meta = JSON.parse(fs.readFileSync(metaPath, 'utf8'));

  const loader = new GLTFLoader();
  loader.setMeshoptDecoder(MeshoptDecoder);
  const ab = buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength);
  const gltf = await loader.parseAsync(ab, '');
  gltf.scene.updateMatrixWorld(true);

  const physics = new DriveMapPhysics(gltf.scene, meta.bounds, 'abyss', meta.officialPlayableMask ?? null);

  // 1. All Abyss void/chasm pits must have NO walkable floor collision
  const abyssVoids: Array<[string, number, number, number]> = [
    ['A Site pit', 52, 0.2, -4],
    ['A East outer cliff', 60.5, 0.2, -10],
    ['B Danger pit', -55, -2.0, 6],
    ['B Danger mask edge pit', -55, -2.0, 11],
    ['B West outer cliff', -61.5, -2.0, -10],
    ['Mid chasm', 1, 0.2, 0],
  ];
  for (const [label, x, refY, z] of abyssVoids) {
    const gy = physics.getGroundHeight(x, z, refY, 0.66, refY - 12);
    assert.equal(gy, null, `${label} (${x},${z}) must have NO floor support (got ${gy})`);
  }

  // 2. Walking off an Abyss cliff ledge must NOT be blocked by an invisible playable-mask wall
  const ledgePos = new THREE.Vector3(57.2, 0.0, -4.0);
  physics.resolveCapsuleSlide(ledgePos, 2.2, 0, 0.35, 1.75, 0.64, true);
  assert.ok(ledgePos.x > 58.6, `Player should walk freely off A outer ledge into void (got x=${ledgePos.x.toFixed(2)})`);
  assert.equal(
    physics.getGroundHeight(ledgePos.x, ledgePos.z, 0.0, 0.66, -12.0),
    null,
    'After stepping off A outer ledge, ground height must be null so player falls to death'
  );

  // 3. Falling past an Abyss cliff must NOT be yanked back up onto the ledge by recoverSunkSurfaceY
  const recovered = physics.recoverSunkSurfaceY(58.0, -4.0, -0.35, 1.75);
  assert.equal(recovered, null, 'Falling past cliff edge must not snap back up onto the ledge');

  // 4. All 3 Abyss ascender ropes must sit on valid playable floors with open shafts and clear exits
  const abyssRopes = getDriveMapRopes('abyss');
  assert.equal(abyssRopes.length, 3, 'Abyss should define 3 ascender ropes');
  const upDir = new THREE.Vector3(0, 1, 0);
  for (const r of abyssRopes) {
    const fStart = physics.getGroundHeight(r.start.x, r.start.z, r.start.y + 0.5, 0.8);
    assert.ok(fStart !== null && Math.abs(fStart - r.start.y) < 0.35, `${r.id} start must sit on real floor (got ${fStart})`);
    const sExit = r.startExit!;
    const eExit = r.endExit!;
    const fStartExit = physics.getGroundHeight(sExit.x, sExit.z, sExit.y + 0.5, 0.8);
    const fEndExit = physics.getGroundHeight(eExit.x, eExit.z, eExit.y + 0.6, 0.8);
    assert.ok(fStartExit !== null && Math.abs(fStartExit - sExit.y) < 0.35, `${r.id} startExit must land on real floor (got ${fStartExit})`);
    assert.ok(fEndExit !== null && Math.abs(fEndExit - eExit.y) < 0.35, `${r.id} endExit must land on real floor (got ${fEndExit})`);

    // Shaft must be completely open vertically from start to end + 1.6m headroom
    const spanY = r.end.y - r.start.y;
    const ceilHit = physics.raycast(new THREE.Vector3(r.start.x, r.start.y + 0.3, r.start.z), upDir, spanY + 1.5);
    assert.equal(ceilHit, null, `${r.id} vertical shaft must not be blocked by a ceiling`);

    // Top exit path must be clear of walls
    const dx = eExit.x - r.end.x;
    const dz = eExit.z - r.end.z;
    const dist = Math.hypot(dx, dz);
    const topWall = physics.raycast(
      new THREE.Vector3(r.end.x, r.end.y + 0.9, r.end.z),
      new THREE.Vector3(dx / dist, 0, dz / dist),
      dist
    );
    assert.equal(topWall, null, `${r.id} top dismount path must be clear of walls`);
  }
});

