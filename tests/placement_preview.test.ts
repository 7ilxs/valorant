import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import {
  getPlacementPreviewSpec,
  listPlacementPreviewAbilityIds,
  PLACEMENT_PREVIEW_BLUE,
  PlacementPreviewController,
} from '../src/game/systems/placementPreview';

test('registers preview specs for all wall- and floor-deployable abilities', () => {
  const expectedWall = ['cypher_c', 'cypher_e', 'deadlock_q', 'vyse_e', 'breach_c', 'breach_q'];
  const expectedFloor = [
    'sage_c',
    'cypher_q',
    'killjoy_c',
    'killjoy_q',
    'killjoy_e',
    'killjoy_x',
    'chamber_c',
    'chamber_e',
    'deadlock_c',
    'deadlock_e',
    'vyse_c',
    'vyse_q',
    'veto_c',
    'veto_q',
    'veto_e',
    'brimstone_c',
    'omen_c',
    'viper_e',
    'viper_x',
  ];

  for (const id of expectedWall) {
    const spec = getPlacementPreviewSpec(id);
    assert.ok(spec, `Expected wall preview spec for ${id}`);
    assert.ok(spec.surface === 'wall' || spec.surface === 'wall_or_floor');
  }
  for (const id of expectedFloor) {
    const spec = getPlacementPreviewSpec(id);
    assert.ok(spec, `Expected floor preview spec for ${id}`);
    assert.equal(spec.surface, 'floor');
  }

  assert.equal(getPlacementPreviewSpec('jett_e'), null);
  assert.equal(getPlacementPreviewSpec(null), null);
  assert.ok(listPlacementPreviewAbilityIds().length >= expectedWall.length + expectedFloor.length);
});

test('PlacementPreviewController builds translucent blue hologram meshes and reuses active root', () => {
  const scene = new THREE.Scene();
  const ctrl = new PlacementPreviewController();

  const updated1 = ctrl.update(scene, {
    abilityId: 'killjoy_e',
    position: new THREE.Vector3(3, 0, -4),
    yaw: Math.PI / 2,
    elapsedSec: 0.5,
  });
  assert.equal(updated1, true);
  const root1 = ctrl.getActiveRoot();
  assert.ok(root1, 'Expected active preview root in scene');
  assert.equal(scene.children.includes(root1), true);

  let meshCount = 0;
  root1.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (mesh.isMesh) {
      meshCount++;
      const mat = mesh.material as THREE.MeshStandardMaterial | THREE.MeshBasicMaterial;
      assert.equal(mat.transparent, true, 'Preview material must be translucent');
      assert.equal(mat.depthWrite, false, 'Preview material must not write depth');
      // Blue channel must be dominant (translucent cyan-blue guide)
      assert.ok(mat.color.b >= mat.color.r, 'Preview color must be blue-dominant');
    }
  });
  assert.ok(meshCount >= 5, `Expected multi-part turret hologram, got ${meshCount} meshes`);
  assert.equal(PLACEMENT_PREVIEW_BLUE, 0x38bdf8);

  // Updating the same abilityId must reuse the exact same root instance (zero per-frame rebuild)
  ctrl.update(scene, {
    abilityId: 'killjoy_e',
    position: new THREE.Vector3(5, 0, -6),
    yaw: Math.PI,
    elapsedSec: 1.0,
  });
  assert.equal(ctrl.getActiveRoot(), root1);
  assert.equal(root1.position.x, 5);
  assert.equal(root1.rotation.y, Math.PI);

  // Switching to a wall ability cleanly replaces the previous root
  ctrl.update(scene, {
    abilityId: 'cypher_e',
    position: new THREE.Vector3(1, 2.4, -3),
    yaw: 0,
    surfaceNormal: new THREE.Vector3(0, 0, 1),
    elapsedSec: 1.2,
  });
  const root2 = ctrl.getActiveRoot();
  assert.ok(root2 && root2 !== root1);
  assert.equal(scene.children.includes(root1), false);
  assert.equal(scene.children.includes(root2), true);

  // Tripwire spans dynamic pA -> pB endpoints
  ctrl.update(scene, {
    abilityId: 'cypher_c',
    position: new THREE.Vector3(0, 1.0, 0),
    secondaryPosition: new THREE.Vector3(4, 1.0, 0),
    yaw: 0,
    elapsedSec: 1.5,
  });
  assert.equal(ctrl.getActiveAbilityId(), 'cypher_c');

  // Clear removes preview cleanly
  ctrl.clear(scene);
  assert.equal(ctrl.getActiveRoot(), null);
  assert.equal(scene.children.length, 0);
});
