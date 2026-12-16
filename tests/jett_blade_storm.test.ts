import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {
  buildJettBladeStormViewModel,
  getConsumedKunaiSlotIndex,
  getVisibleKunaiSlotIndices,
  JETT_BLADE_STORM_MAX_KNIVES,
  type JettBladeStormRigData,
  updateJettBladeStormViewModel,
} from '../src/game/systems/jettBladeStormModel';
import { AbilityVfxManager } from '../src/game/systems/abilityVfxSystem';

describe('Jett Blade Storm (X) 5-kunai viewmodel & thrown kunai VFX', () => {
  it('starts with 5 floating kunai blades and dynamically matches remaining count across throws and kill refills', () => {
    const vm = buildJettBladeStormViewModel();
    const rig = vm.group.userData.jettBladeStormRig as JettBladeStormRigData;
    assert.ok(rig, 'Blade Storm rig metadata must be attached');
    assert.equal(rig.kunaiSlots.length, JETT_BLADE_STORM_MAX_KNIVES);
    assert.equal(rig.kunaiSlots.length, 5);

    const sequence = [5, 4, 3, 2, 1, 0, 5, 3, 5];
    for (const remaining of sequence) {
      updateJettBladeStormViewModel(vm, {
        knivesRemaining: remaining,
        dt: 0.016,
        timeSec: 1.0,
        throwProgress: 0,
        throwHand: 'right',
        refillPulse: remaining === 5 ? 1.0 : 0,
      });

      const visibleIndices = rig.kunaiSlots
        .map((slot, idx) => (slot.visible ? idx : -1))
        .filter((idx) => idx >= 0);

      assert.deepEqual(
        visibleIndices,
        getVisibleKunaiSlotIndices(remaining),
        `Visible kunai slots should match remaining=${remaining}`
      );
      assert.equal(
        visibleIndices.length,
        remaining,
        `Exact count of visible floating kunai must equal ${remaining}`
      );
    }
  });

  it('animates distinct hand-flick motion and launch wind-ring flash when throwing kunai', () => {
    const vm = buildJettBladeStormViewModel();
    const rig = vm.group.userData.jettBladeStormRig as JettBladeStormRigData;

    // Every step from 5 -> 1 maps to a unique consumed slot index in [0..4]
    const consumed = new Set([5, 4, 3, 2, 1].map((n) => getConsumedKunaiSlotIndex(n)));
    assert.equal(consumed.size, 5);

    // Idle pose
    updateJettBladeStormViewModel(vm, {
      knivesRemaining: 4,
      dt: 0.016,
      timeSec: 0.5,
      throwProgress: 0,
      throwHand: 'right',
      refillPulse: 0,
    });
    const idleRightZ = vm.rightArmGroup!.position.z;
    assert.equal(rig.launchFlashMesh.visible, false);

    // Mid-throw pose (right hand)
    updateJettBladeStormViewModel(vm, {
      knivesRemaining: 4,
      dt: 0.016,
      timeSec: 0.55,
      throwProgress: 0.5,
      throwHand: 'right',
      refillPulse: 0,
    });
    assert.ok(
      vm.rightArmGroup!.position.z < idleRightZ - 0.05,
      'Right hand should thrust forward during kunai throw'
    );
    assert.equal(rig.launchFlashMesh.visible, true);

    // Mid-throw pose (RMB burst uses both hands)
    updateJettBladeStormViewModel(vm, {
      knivesRemaining: 2,
      dt: 0.016,
      timeSec: 0.6,
      throwProgress: 0.5,
      throwHand: 'both',
      refillPulse: 0,
    });
    assert.ok(
      vm.leftArmGroup!.position.z < rig.leftArmRestPos.z - 0.1 &&
        vm.rightArmGroup!.position.z < rig.rightArmRestPos.z - 0.1,
      'Both hands should thrust forward on RMB all-knives burst'
    );
  });

  it('spawns, flies, impacts, and cleanly disposes 3D thrown kunai VFX in AbilityVfxManager', () => {
    const scene = new THREE.Scene();
    const vfx = new AbilityVfxManager(scene, true);

    assert.equal(vfx.getActiveCount().thrownKunais, 0);

    // Spawn 1 wall-hit kunai and 1 actor-hit kunai
    vfx.spawnThrownKunai({
      start: new THREE.Vector3(0, 1.6, 0),
      end: new THREE.Vector3(0, 1.6, -18),
      hitWall: true,
      hitActor: false,
      isBurst: false,
    });
    vfx.spawnThrownKunai({
      start: new THREE.Vector3(0.1, 1.6, 0),
      end: new THREE.Vector3(0.1, 1.6, -12),
      hitWall: false,
      hitActor: true,
      isHeadshot: true,
      isBurst: true,
    });

    assert.equal(vfx.getActiveCount().thrownKunais, 2);

    // Advance mid-flight (0.06s) — both still active
    vfx.update(0.06);
    assert.equal(vfx.getActiveCount().thrownKunais, 2);

    // Advance past actor-hit expiry (~0.8s total) — actor-hit kunai cleaned up while wall-stuck kunai stays embedded briefly
    for (let i = 0; i < 16; i++) {
      vfx.update(0.05);
    }
    assert.equal(vfx.getActiveCount().thrownKunais, 1);

    // Advance past wall-stick expiry (~1.8s total) — all disposed cleanly
    for (let i = 0; i < 24; i++) {
      vfx.update(0.05);
    }
    assert.equal(vfx.getActiveCount().thrownKunais, 0);

    vfx.dispose();
  });
});
