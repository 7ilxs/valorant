import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import * as THREE from 'three';
import {
  resolveSafeDroneSpawn,
  stepControlledDronePhysics,
  type ControlledDroneKind,
  type DroneWorldAdapter,
} from '../src/game/dronePhysics';
import {
  buildControlledDroneModel,
  buildAbilityProjectileModel,
  buildSeekerModel,
  buildCypherTripwireModel,
  buildDeployableModel,
  buildAbilityWallModel,
  buildAbilityZoneModel,
  animateAbilityObject,
  setAbilityObjectOpacity,
  orientAbilityProjectileAlongVelocity,
  type SeekerVisualKind,
  type DeployableVisualKind,
  type AbilityWallVisualKind,
} from '../src/game/abilityModels';
import { getAbilitySpec } from '../src/game/abilityCatalog';
import { OFFICIAL_MINIMAP_TRANSFORMS, worldToOfficialUV } from '../src/game/officialMinimap';

function countMeshes(root: THREE.Object3D): number {
  let count = 0;
  root.traverse((obj) => {
    if ((obj as THREE.Mesh).isMesh) count++;
  });
  return count;
}

function decodeMaskBit(
  mask: { width: number; height: number; bitsB64: string },
  u: number,
  v: number
): boolean {
  const bytes = Buffer.from(mask.bitsB64, 'base64');
  const px = Math.floor(u * mask.width);
  const py = Math.floor(v * mask.height);
  if (px < 0 || px >= mask.width || py < 0 || py >= mask.height) return false;
  const idx = py * mask.width + px;
  return (bytes[idx >> 3] & (1 << (idx & 7))) !== 0;
}

function makeSimpleWorld(overrides: Partial<DroneWorldAdapter> = {}): DroneWorldAdapter {
  return {
    bounds: { minX: -65, maxX: 65, minZ: -65, maxZ: 80, floorY: 0 },
    maxCeilingY: 12,
    raycast: () => null,
    getSupportHeight: () => 0,
    moveAndSlide: (pos, dx, dz) => {
      pos.x += dx;
      pos.z += dz;
    },
    ...overrides,
  };
}

test('resolveSafeDroneSpawn pulls spawn back from outer wall, unplayable zone, and low ceiling', () => {
  // 1. Facing an outer wall 0.5m ahead along -Z (yaw = 0)
  const wallWorld = makeSimpleWorld({
    raycast: (_origin, dir, maxDist) => {
      if (dir.z < -0.5 && maxDist >= 0.5) {
        return {
          dist: 0.5,
          point: new THREE.Vector3(0, 1.0, -0.5),
          normal: new THREE.Vector3(0, 0, 1),
        };
      }
      return null;
    },
  });
  const wallSpawn = resolveSafeDroneSpawn(new THREE.Vector3(0, 0, 0), 0, 1.15, wallWorld);
  assert.ok(wallSpawn.z > -0.5, `Expected drone to spawn before wall at z=-0.5, got z=${wallSpawn.z}`);
  assert.ok(wallSpawn.z <= 0, `Expected drone to stay in front of player, got z=${wallSpawn.z}`);

  // 2. Unplayable void ahead (z < -0.55 is unplayable)
  const voidWorld = makeSimpleWorld({
    isPointInPlayableArea: (_x, _y, z) => z >= -0.55,
  });
  const voidSpawn = resolveSafeDroneSpawn(new THREE.Vector3(0, 0, 0), 0, 1.15, voidWorld);
  assert.ok(voidSpawn.z >= -0.55, `Expected spawn inside playable area (z>=-0.55), got z=${voidSpawn.z}`);

  // 3. Low ceiling at y = 1.25 (raycast from groundY+0.35 hits at dist=0.9)
  const ceilWorld = makeSimpleWorld({
    raycast: (_origin, dir, maxDist) => {
      if (dir.y > 0.9 && maxDist >= 0.9) {
        return {
          dist: 0.9,
          point: new THREE.Vector3(0, 1.25, 0),
          normal: new THREE.Vector3(0, -1, 0),
        };
      }
      return null;
    },
  });
  const ceilSpawn = resolveSafeDroneSpawn(new THREE.Vector3(0, 0, 0), 0, 1.4, ceilWorld);
  assert.ok(ceilSpawn.y < 1.25, `Expected spawn height clamped below 1.25 ceiling, got y=${ceilSpawn.y}`);
});

test('stepControlledDronePhysics respects real Ascent official bounds & never teleports to legacy MAP_BOUNDS', () => {
  const metaPath = path.resolve(process.cwd(), 'public/models/maps/drive_ascent.meta.json');
  const meta = JSON.parse(fs.readFileSync(metaPath, 'utf8'));
  const t = OFFICIAL_MINIMAP_TRANSFORMS.ascent;
  assert.ok(t, 'Missing Ascent official minimap transform');
  const mask = meta.officialPlayableMask;
  const spawn = meta.attackerSpawns[0]; // far outside legacy MAP_BOUNDS (±32)
  assert.ok(Math.abs(spawn.z) > 35 || Math.abs(spawn.x) > 40, 'Ascent attacker spawn should lie beyond legacy MAP_BOUNDS');

  const world = makeSimpleWorld({
    bounds: {
      minX: meta.bounds.minX,
      maxX: meta.bounds.maxX,
      minZ: meta.bounds.minZ,
      maxZ: meta.bounds.maxZ,
      floorY: spawn.y ?? 0,
    },
    getSupportHeight: () => spawn.y ?? 0,
    isPointInPlayableArea: (x, _y, z) => {
      const uv = worldToOfficialUV(x, z, t);
      return decodeMaskBit(mask, uv.u, uv.v);
    },
  });

  const pos = resolveSafeDroneSpawn(new THREE.Vector3(spawn.x, spawn.y ?? 0, spawn.z), 0, 1.2, world);
  for (let i = 0; i < 40; i++) {
    stepControlledDronePhysics(
      {
        kind: 'sova_c',
        pos,
        yaw: 0,
        moveForward: 1,
        moveRight: 0,
        climb: 0.5,
        speed: 9.0,
        dt: 0.03,
      },
      world
    );
  }

  // Must remain near Ascent attacker spawn region and strictly inside Ascent official playable mask
  assert.ok(Math.abs(pos.z - spawn.z) < 25, `Drone warped unexpectedly from spawn z=${spawn.z} to z=${pos.z}`);
  const uv = worldToOfficialUV(pos.x, pos.z, t);
  assert.equal(decodeMaskBit(mask, uv.u, uv.v), true, 'Drone must remain inside Ascent official playable mask');
});

test('stepControlledDronePhysics blocks horizontal wall penetration, ceiling clipping, and playable-area escape', () => {
  // Wall plane at z = -3.0, ceiling plane at y = 3.5, playable box x in [-8, 8], z in [-8, 8]
  const world = makeSimpleWorld({
    bounds: { minX: -20, maxX: 20, minZ: -20, maxZ: 20, floorY: 0 },
    maxCeilingY: 6.0,
    raycast: (origin, dir, maxDist) => {
      // Wall at z = -3.0 (normal +Z)
      if (dir.z < -0.05 && origin.z > -3.0) {
        const dist = (origin.z - -3.0) / -dir.z;
        if (dist >= 0 && dist <= maxDist) {
          return {
            dist,
            point: origin.clone().addScaledVector(dir, dist),
            normal: new THREE.Vector3(0, 0, 1),
          };
        }
      }
      // Ceiling at y = 3.5 (normal -Y)
      if (dir.y > 0.5 && origin.y < 3.5) {
        const dist = (3.5 - origin.y) / dir.y;
        if (dist >= 0 && dist <= maxDist) {
          return {
            dist,
            point: origin.clone().addScaledVector(dir, dist),
            normal: new THREE.Vector3(0, -1, 0),
          };
        }
      }
      return null;
    },
    isPointInPlayableArea: (x, _y, z) => Math.abs(x) <= 8 && Math.abs(z) <= 8,
  });

  // Diagonal flight into z=-3 wall + climbing toward y=3.5 ceiling
  const pos = new THREE.Vector3(0, 1.5, -1.5);
  for (let i = 0; i < 60; i++) {
    stepControlledDronePhysics(
      {
        kind: 'sova_c',
        pos,
        yaw: 0,
        moveForward: 1,
        moveRight: 1,
        climb: 1,
        speed: 9.5,
        dt: 0.03,
      },
      world
    );
  }

  assert.ok(pos.z >= -3.0, `Flying drone clipped through wall at z=-3: z=${pos.z}`);
  assert.ok(pos.x > 1.0, `Flying drone should slide along wall toward +X, got x=${pos.x}`);
  assert.ok(pos.x <= 8.0, `Flying drone escaped playable silhouette x<=8: x=${pos.x}`);
  assert.ok(pos.y <= 3.5, `Flying drone clipped through ceiling at y=3.5: y=${pos.y}`);
});

test('Ground-hugging drones stay anchored near floor and respect buy-phase radius', () => {
  const world = makeSimpleWorld({
    buyPhaseOrigin: { x: 0, z: 0 },
    buyPhaseMaxRadius: 10.0,
    getSupportHeight: () => 2.0,
  });

  for (const kind of ['skye_q', 'gekko_x', 'tejo_c'] as ControlledDroneKind[]) {
    const pos = new THREE.Vector3(0, 2.7, 0);
    for (let i = 0; i < 80; i++) {
      stepControlledDronePhysics(
        {
          kind,
          pos,
          yaw: 0,
          moveForward: 1,
          moveRight: 0,
          climb: 1, // ignored for ground-hugging drones
          speed: 12.0,
          dt: 0.03,
        },
        world
      );
    }
    const dist = Math.hypot(pos.x, pos.z);
    assert.ok(dist <= 10.05, `${kind} exceeded buy-phase radius 10m: dist=${dist}`);
    assert.ok(pos.y >= 2.4 && pos.y <= 3.1, `${kind} should hug floor height (~2.7m), got y=${pos.y}`);
  }
});

test('All 4 controlled drones build multi-part PBR composite models with deployableId tags', () => {
  const kinds: ControlledDroneKind[] = ['sova_c', 'tejo_c', 'skye_q', 'gekko_x'];
  for (const kind of kinds) {
    const id = `drone_${kind}_1`;
    const model = buildControlledDroneModel(kind, id);
    assert.ok(model instanceof THREE.Group, `${kind} model must be THREE.Group`);
    const meshCount = countMeshes(model);
    assert.ok(meshCount >= 4, `${kind} should be a composite model (>=4 meshes), got ${meshCount}`);
    assert.equal(model.userData.deployableId, id);
    let taggedChildren = 0;
    model.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh && obj.userData.deployableId === id) taggedChildren++;
    });
    assert.equal(taggedChildren, meshCount, `All child meshes of ${kind} must carry deployableId`);
  }
});

test('Projectile, seeker, deployable, wall, and zone builders produce composite 3D models and animate safely', () => {
  const projectileSamples: Array<[string, string, string, 'C' | 'Q' | 'E' | 'X']> = [
    ['shock', 'sova_q', 'sova', 'Q'],
    ['recon', 'sova_e', 'sova', 'E'],
    ['suppress', 'kayo_e', 'kayo', 'E'],
    ['concuss', 'neon_q', 'neon', 'Q'],
    ['concuss', 'tejo_q', 'tejo', 'Q'],
    ['recon', 'fade_e', 'fade', 'E'],
    ['rocket', 'raze_x', 'raze', 'X'],
    ['flash', 'skye_e', 'skye', 'E'],
    ['flash', 'gekko_e', 'gekko', 'E'],
    ['flash', 'phoenix_e', 'phoenix', 'E'],
    ['flash', 'yoru_q', 'yoru', 'Q'],
    ['flash', 'hush_q', 'hush', 'Q'],
    ['wave', 'fade_x', 'fade', 'X'],
    ['vulnerable', 'iso_q', 'iso', 'Q'],
    ['blind', 'omen_q', 'omen', 'Q'],
    ['satchel', 'raze_q', 'raze', 'Q'],
    ['smoke', 'viper_q', 'viper', 'Q'],
    ['smoke', 'jett_c', 'jett', 'C'],
    ['slow', 'sage_q', 'sage', 'Q'],
    ['molly', 'gekko_c', 'gekko', 'C'],
    ['molly', 'phoenix_q', 'phoenix', 'Q'],
    ['molly', 'brimstone_q', 'brimstone', 'Q'],
  ];

  for (const [kind, abilityId] of projectileSamples) {
    const spec = getAbilitySpec(abilityId);
    const model = buildAbilityProjectileModel(kind, abilityId, spec);
    assert.ok(countMeshes(model) >= 2, `Projectile ${abilityId} should have >=2 meshes`);
    orientAbilityProjectileAlongVelocity(model, new THREE.Vector3(0, 1, 0), new THREE.Vector3(1, 0, -2));
    animateAbilityObject(model, 0.016, 1.2);
  }

  const seekerKinds: SeekerVisualKind[] = [
    'raze_boombot',
    'fade_prowler',
    'gekko_wingman',
    'skye_seeker',
    'yoru_dormant',
    'generic',
  ];
  for (const kind of seekerKinds) {
    const model = buildSeekerModel(kind, 0x38bdf8);
    assert.ok(countMeshes(model) >= 3, `Seeker ${kind} should have >=3 meshes`);
    animateAbilityObject(model, 0.016, 2.0);
  }

  const deployableKinds: DeployableVisualKind[] = [
    'cypher_spycam',
    'cypher_cage',
    'killjoy_turret',
    'killjoy_alarmbot',
    'killjoy_nanoswarm',
    'killjoy_lockdown',
    'chamber_trademark',
    'chamber_rendezvous',
    'deadlock_sonic_sensor',
    'deadlock_barrier_mesh',
    'deadlock_cocoon',
    'vyse_arc_rose',
    'vyse_shear',
    'vyse_razorvine',
    'vyse_steel_garden',
    'veto_vortex',
    'veto_chokehold',
    'veto_interceptor',
    'brimstone_stim',
    'controller_beacon',
    'astra_star',
    'viper_orb',
    'viper_wall_node',
    'phoenix_return',
    'anchor_beacon',
    'yoru_gatecrash',
    'reyna_soul_orb',
    'reyna_leer',
    'iso_orb',
    'hush_standby',
    'gekko_orb',
    'miks_pulse',
    'generic_turret',
    'generic_deployable',
    'recon_wave',
    'harbor_cove_shield',
    'custom_bug_trap',
    'custom_happy_campus',
    'custom_tailwind_cheer',
    'custom_live_broadcast',
    'custom_tpose_dome',
  ];
  for (const kind of deployableKinds) {
    const model = buildDeployableModel(kind, 0x38bdf8, 0x0ea5e9, `dep_${kind}`);
    assert.ok(countMeshes(model) >= 2, `Deployable ${kind} should have >=2 meshes`);
    animateAbilityObject(model, 0.016, 0.75);
  }

  const tripwire = buildCypherTripwireModel(new THREE.Vector3(0, 1, 0), new THREE.Vector3(3, 1, 0), 'tw_1');
  assert.ok(countMeshes(tripwire) >= 5, 'Cypher tripwire should have end anchors + wire');

  const wallKinds: AbilityWallVisualKind[] = [
    'sage_ice',
    'phoenix_blaze',
    'viper_toxic',
    'neon_lane',
    'harbor_tide',
    'astra_divide',
    'vyse_shear_wall',
    'custom_firewall',
    'custom_wide_block',
    'generic_curtain',
  ];
  for (const kind of wallKinds) {
    const wall = buildAbilityWallModel(kind, 8, 3.2, 0.6, 0x38bdf8, 0x0ea5e9);
    assert.ok(countMeshes(wall) >= 3, `Wall ${kind} should have >=3 meshes`);
    setAbilityObjectOpacity(wall, 0.5);
  }

  for (const zKind of ['slow_field', 'dot_pool', 'orbital_beam'] as const) {
    const zone = buildAbilityZoneModel(zKind, 4.0, 0xf97316);
    assert.ok(countMeshes(zone) >= 4, `Zone ${zKind} should have >=4 meshes`);
    animateAbilityObject(zone, 0.016, 1.0);
  }
});
