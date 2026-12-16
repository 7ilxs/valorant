import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { buildWeaponViewModel } from '../src/game/models';

describe('VALORANT-style 1P Arms, Lowered Gun Seat, and Zero-Cutoff Knife Stance', () => {
  it('assigns distinct rifle, pistol, and knife 1P arm archetypes with both hands present on knife', () => {
    const rifleVm = buildWeaponViewModel('vandal', 'jett', undefined, undefined, undefined, 'standard', 'test_fp_arms', false);
    const pistolVm = buildWeaponViewModel('classic', 'jett', undefined, undefined, undefined, 'standard', 'test_fp_arms', false);
    const knifeVm = buildWeaponViewModel('knife', 'jett', undefined, undefined, undefined, 'standard', 'test_fp_arms', false);

    assert.equal(rifleVm.group.userData.fpArmArchetype, 'rifle');
    assert.equal(pistolVm.group.userData.fpArmArchetype, 'pistol');
    assert.equal(knifeVm.group.userData.fpArmArchetype, 'knife');

    assert.ok(rifleVm.leftArmGroup, 'Rifle must have left handguard-cradling support arm');
    assert.ok(pistolVm.leftArmGroup, 'Pistol must have left two-handed support arm');
    assert.ok(knifeVm.leftArmGroup, 'Knife must have left open guard arm matching VALORANT stance');
  });

  it('extends rear forearm sleeves far behind camera near plane so knife swings never expose arm cutoffs', () => {
    const knifeVm = buildWeaponViewModel('knife', 'sage', undefined, undefined, undefined, 'standard', 'test_fp_arms', false);
    const rifleVm = buildWeaponViewModel('phantom', 'sova', undefined, undefined, undefined, 'standard', 'test_fp_arms', false);
    const pistolVm = buildWeaponViewModel('ghost', 'reyna', undefined, undefined, undefined, 'standard', 'test_fp_arms', false);

    // At restPos.z = -0.42 and max forward knife thrust of -0.15m,
    // sleeve rear local Z >= +0.52 guarantees rearZ stays safely behind camera (worldZ >= -0.05 -> behind near=0.08)!
    for (const [label, vm] of [
      ['knife', knifeVm],
      ['rifle', rifleVm],
      ['pistol', pistolVm],
    ] as const) {
      const rightRearZ = vm.group.userData.rightSleeveRearZ as number;
      const leftRearZ = vm.group.userData.leftSleeveRearZ as number;
      assert.ok(
        rightRearZ >= 0.55,
        `${label} right sleeve rearZ (${rightRearZ.toFixed(3)}) must extend >= 0.55m behind grip`
      );
      assert.ok(
        leftRearZ >= 0.28,
        `${label} left sleeve rearZ (${leftRearZ.toFixed(3)}) must extend deep behind hand`
      );
    }

    // Specifically verify knife world rear sleeve stays behind camera even at peak heavy thrust (-0.147m Z)
    const knifeRightRearWorldZ = knifeVm.restPos[2] - 0.147 + (knifeVm.group.userData.rightSleeveRearZ as number);
    assert.ok(
      knifeRightRearWorldZ > -0.04,
      `Knife right sleeve rear must remain behind camera near plane at peak thrust (got z=${knifeRightRearWorldZ.toFixed(3)})`
    );
  });

  it('seats guns lower relative to hands so weapons sit snugly in the palms without floating', () => {
    const rifleVm = buildWeaponViewModel('vandal', 'jett', undefined, undefined, undefined, 'standard', 'test_fp_arms', false);
    const pistolVm = buildWeaponViewModel('classic', 'jett', undefined, undefined, undefined, 'standard', 'test_fp_arms', false);

    rifleVm.group.updateMatrixWorld(true);
    pistolVm.group.updateMatrixWorld(true);

    const rifleGunBox = new THREE.Box3().setFromObject(rifleVm.weaponBodyGroup);
    const rifleLeftBox = new THREE.Box3().setFromObject(rifleVm.leftArmGroup!);
    // Rifle receiver/handguard should vertically overlap or seat snugly into the left support hand
    assert.ok(
      rifleGunBox.min.y < rifleLeftBox.max.y,
      `Rifle weapon body minY (${rifleGunBox.min.y.toFixed(3)}) must seat into left hand maxY (${rifleLeftBox.max.y.toFixed(3)})`
    );

    const pistolGunBox = new THREE.Box3().setFromObject(pistolVm.weaponBodyGroup);
    const pistolRightBox = new THREE.Box3().setFromObject(pistolVm.rightArmGroup);
    assert.ok(
      pistolGunBox.min.y < pistolRightBox.max.y,
      `Pistol weapon body minY (${pistolGunBox.min.y.toFixed(3)}) must seat into right hand maxY (${pistolRightBox.max.y.toFixed(3)})`
    );
  });
});
