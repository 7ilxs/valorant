import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import {
  buildChamberSkillViewModel,
  type ChamberAdsSightHandle,
  updateChamberAdsSight,
} from '../src/game/systems/chamberWeaponModels';

function collectMeshes(root: THREE.Object3D): THREE.Mesh[] {
  const out: THREE.Mesh[] = [];
  root.traverse((obj) => {
    if (obj instanceof THREE.Mesh) out.push(obj);
  });
  return out;
}

test('Chamber Headhunter (Q) builds a sleek chamfered golden magnum with unfolding 3D ADS holographic sight', () => {
  const vm = buildChamberSkillViewModel('headhunter');
  assert.equal(vm.weaponCategory, 'sidearm');
  assert.equal(vm.skinId, 'chamber_headhunter');
  assert.ok(vm.group instanceof THREE.Group);
  assert.ok(vm.muzzleFlash instanceof THREE.Mesh);
  assert.ok(vm.leftArmGroup instanceof THREE.Group);
  assert.ok(vm.rightArmGroup instanceof THREE.Group);

  const bodyMeshes = collectMeshes(vm.weaponBodyGroup);
  assert.ok(bodyMeshes.length >= 25, `Expected sculpted composite magnum geometry, got ${bodyMeshes.length}`);

  // Confirm golden metallic parts exist in the weapon body
  const goldMeshes = bodyMeshes.filter((m) => {
    const mat = m.material as THREE.MeshStandardMaterial;
    return mat && mat.metalness >= 0.85 && mat.color && mat.color.r > 0.75 && mat.color.g > 0.55;
  });
  assert.ok(goldMeshes.length >= 10, 'Expected multiple polished golden parts on Headhunter');

  // Verify Headhunter ADS holographic sight starts folded at hip-fire and opens + illuminates on ADS
  const sight = vm.group.userData.chamberAdsSight as ChamberAdsSightHandle | undefined;
  assert.ok(sight, 'Expected Headhunter to attach chamberAdsSight handle');
  assert.equal(sight.reticleGroup.visible, false);
  assert.equal(sight.holoReticleMat.opacity, 0);

  updateChamberAdsSight(vm, 1.0, 0.5);
  assert.equal(sight.reticleGroup.visible, true);
  assert.ok(sight.holoReticleMat.opacity > 0.7, 'Expected luminous holo reticle during ADS');
  assert.ok(sight.holoGlassMat.opacity > 0.1, 'Expected translucent holo glass pane during ADS');
  assert.equal(sight.leftWing.rotation.z, 0);
  assert.equal(sight.rightWing.rotation.z, 0);

  updateChamberAdsSight(vm, 0.0, 1.0);
  assert.equal(sight.reticleGroup.visible, false);
  assert.equal(sight.holoReticleMat.opacity, 0);
});

test('Chamber Tour De Force (X) builds a sleek chamfered golden sniper rifle with an oversized thick muzzle', () => {
  const vm = buildChamberSkillViewModel('tour_de_force');
  assert.equal(vm.weaponCategory, 'sniper');
  assert.equal(vm.skinId, 'chamber_tour_de_force');
  assert.ok(vm.group instanceof THREE.Group);
  assert.ok(vm.muzzleFlash instanceof THREE.Mesh);

  const bodyMeshes = collectMeshes(vm.weaponBodyGroup);
  assert.ok(bodyMeshes.length >= 35, `Expected sculpted composite sniper geometry, got ${bodyMeshes.length}`);

  // Confirm oversized chamfered muzzle brake spans >= 0.10m in both width & height near barrel tip
  const muzzleMeshes = bodyMeshes.filter((m) => m.position.z <= -0.82);
  let maxMuzzleW = 0;
  let maxMuzzleH = 0;
  for (const m of muzzleMeshes) {
    if (m.geometry instanceof THREE.BoxGeometry) {
      maxMuzzleW = Math.max(maxMuzzleW, m.geometry.parameters.width);
      maxMuzzleH = Math.max(maxMuzzleH, m.geometry.parameters.height);
    }
  }
  assert.ok(maxMuzzleW >= 0.1 && maxMuzzleH >= 0.1, `Expected thick muzzle (>=0.10m), got ${maxMuzzleW}x${maxMuzzleH}`);
  assert.ok(vm.muzzleFlash.position.z <= -0.95, 'Expected muzzle flash positioned at tip of sniper barrel');
});
