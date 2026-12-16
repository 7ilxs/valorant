import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {
  ABILITY_VFX_PRESETS,
  AbilityVfxManager,
} from '../src/game/systems/abilityVfxSystem';
import { buildAbilityZoneModel } from '../src/game/abilityModels';

describe('AbilityVfxManager — Flashy Skill & Massive Ultimate Spectacle VFX', () => {
  it('configures dramatic, long-duration presets for skills and towering spectacles for ultimates', () => {
    const ult = ABILITY_VFX_PRESETS.ultimate;
    assert.ok(ult.defaultDurationSec >= 4.5, 'Ultimate VFX must persist >= 4.5s');
    assert.ok(ult.pillarHeight >= 28, 'Ultimate pillar must tower >= 28m');
    assert.ok(ult.defaultRadius >= 8.5, 'Ultimate radius must be large and readable');
    assert.ok(ult.sparkCount >= 20, 'Ultimate must erupt plenty of visible shards');

    assert.ok(ABILITY_VFX_PRESETS.shock.defaultDurationSec >= 1.3);
    assert.ok(ABILITY_VFX_PRESETS.recon.defaultDurationSec >= 1.5);
    assert.ok(ABILITY_VFX_PRESETS.flash.defaultDurationSec >= 1.2);
  });

  it('spawns multi-layered skill bursts and disposes cleanly after expiry', () => {
    const scene = new THREE.Scene();
    const mgr = new AbilityVfxManager(scene, false);

    mgr.spawnSkillBurst({
      pos: new THREE.Vector3(4, 1, -6),
      colorHex: 0x38bdf8,
      secondaryHex: 0xe0f2fe,
      category: 'shock',
      radius: 5.5,
      durationSec: 1.5,
    });

    assert.equal(mgr.getActiveCount().bursts, 1);
    for (let i = 0; i < 8; i++) {
      mgr.update(0.1);
    }
    assert.equal(mgr.getActiveCount().bursts, 1, 'Skill burst should still be alive mid-duration');

    // Step past full 1.5s duration using realistic frame deltas
    for (let i = 0; i < 10; i++) {
      mgr.update(0.1);
    }
    assert.equal(mgr.getActiveCount().bursts, 0, 'Skill burst should expire and clean up');
    mgr.dispose();
  });

  it('spawns massive long-duration ultimate spectacle and tracks caster followPos', () => {
    const scene = new THREE.Scene();
    const mgr = new AbilityVfxManager(scene, true);
    const casterPos = new THREE.Vector3(2, 0, 3);

    mgr.spawnUltimateSpectacle({
      pos: casterPos,
      colorHex: 0xf97316,
      secondaryHex: 0xfef08a,
      radius: 10.5,
      durationSec: 4.8,
      pillarHeight: 34.0,
      isAlly: true,
      followPos: () => casterPos,
    });

    assert.equal(mgr.getActiveCount().bursts, 1);

    // Move caster and step 2.4s into the 4.8s spectacle
    casterPos.set(12, 0.5, -8);
    for (let i = 0; i < 24; i++) {
      mgr.update(0.1);
    }
    assert.equal(mgr.getActiveCount().bursts, 1, 'Ultimate spectacle must still be vivid at 2.4s');

    // Verify root followed caster position
    const vfxContainer = scene.children.find((c) => c.name === 'ability_vfx_container');
    assert.ok(vfxContainer && vfxContainer.children.length >= 1);
    const ultRoot = vfxContainer.children[0];
    assert.ok(Math.abs(ultRoot.position.x - 12) < 0.01);
    assert.ok(Math.abs(ultRoot.position.z - -8) < 0.01);

    // Finish remaining duration
    for (let i = 0; i < 30; i++) {
      mgr.update(0.1);
    }
    assert.equal(mgr.getActiveCount().bursts, 0, 'Ultimate spectacle cleans up cleanly after 4.8s');
    mgr.dispose();
  });

  it('spawns persistent 3D ultimate energy beams and respects visibility toggling and clear()', () => {
    const scene = new THREE.Scene();
    const mgr = new AbilityVfxManager(scene, false);

    mgr.spawnEnergyBeam({
      start: new THREE.Vector3(0, 1.5, 0),
      end: new THREE.Vector3(0, 1.5, -45),
      colorHex: 0x38bdf8,
      secondaryHex: 0xffffff,
      isUltimate: true,
      durationSec: 2.8,
    });

    assert.equal(mgr.getActiveCount().beams, 1);
    mgr.setVisible(false);
    const vfxContainer = scene.children.find((c) => c.name === 'ability_vfx_container');
    assert.equal(vfxContainer?.visible, false);
    mgr.setVisible(true);
    assert.equal(vfxContainer?.visible, true);

    mgr.update(1.5);
    assert.equal(mgr.getActiveCount().beams, 1, 'Ultimate beam must still be visible at 1.5s');

    mgr.clear();
    assert.equal(mgr.getActiveCount().beams, 0);
    assert.equal(mgr.getActiveCount().bursts, 0);
    mgr.dispose();
  });

  it('caps active bursts under heavy spam without throwing', () => {
    const scene = new THREE.Scene();
    const mgr = new AbilityVfxManager(scene, false);

    for (let i = 0; i < 50; i++) {
      mgr.spawnSkillBurst({
        pos: new THREE.Vector3(i, 1, 0),
        colorHex: 0xa855f7,
        category: 'shock',
      });
    }
    assert.ok(mgr.getActiveCount().bursts <= 24, 'Active bursts must stay bounded');
    mgr.update(0.05);
    mgr.dispose();
  });

  it('upgrades orbital_beam, slow_field, and dot_pool zone models for high readability', () => {
    const orbital = buildAbilityZoneModel('orbital_beam', 5.0, 0xf97316);
    const orbitalBox = new THREE.Box3().setFromObject(orbital);
    assert.ok(
      orbitalBox.max.y - orbitalBox.min.y >= 30,
      'Orbital strike beam must tower >= 30m'
    );
    assert.ok(orbital.children.length >= 7, 'Orbital beam should include multi-layer sheaths & halos');

    const slow = buildAbilityZoneModel('slow_field', 4.5, 0x38bdf8);
    assert.ok(slow.children.length >= 10, 'Slow field should include vertical perimeter aura & crystals');

    const dot = buildAbilityZoneModel('dot_pool', 4.5, 0xf97316);
    assert.ok(dot.children.length >= 10, 'DoT pool should include vertical aura & animated embers');
  });
});
