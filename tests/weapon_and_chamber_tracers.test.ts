import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { describe, it } from 'node:test';
import { WEAPONS } from '../src/game/constants.ts';
import {
  CHAMBER_TRACER_COLORS,
  NO_TRACER_WEAPON_IDS,
  isSuppressedNoTracerWeapon,
  resolveChamberAbilityTracerProfile,
  resolveWeaponTracerProfile,
  shouldShowWeaponTracer,
} from '../src/game/tracerPolicy.ts';
import type { WeaponId } from '../src/game/types.ts';

describe('Weapon & Chamber bullet tracer policy', () => {
  it('disables tracers ONLY for Ghost, Phantom, Spectre (and melee knife), and enables tracers for all other firearms', () => {
    assert.deepEqual(
      Array.from(NO_TRACER_WEAPON_IDS).sort(),
      ['ghost', 'phantom', 'spectre']
    );

    const allWeaponIds = Object.keys(WEAPONS) as WeaponId[];
    assert.ok(allWeaponIds.length >= 18, 'Expected full weapon catalog');

    for (const weaponId of allWeaponIds) {
      const suppressed =
        weaponId === 'ghost' || weaponId === 'phantom' || weaponId === 'spectre';
      assert.equal(
        isSuppressedNoTracerWeapon(weaponId),
        suppressed,
        `isSuppressedNoTracerWeapon mismatch for ${weaponId}`
      );

      const expectedEnabled = !suppressed && weaponId !== 'knife';
      assert.equal(
        shouldShowWeaponTracer(weaponId),
        expectedEnabled,
        `shouldShowWeaponTracer mismatch for ${weaponId}`
      );

      const profile = resolveWeaponTracerProfile(weaponId);
      assert.equal(
        profile.enabled,
        expectedEnabled,
        `resolveWeaponTracerProfile.enabled mismatch for ${weaponId}`
      );
      if (expectedEnabled) {
        assert.ok(profile.maxStreakLen > 0, `${weaponId} must have positive streak length`);
        assert.ok(profile.widthScale > 0, `${weaponId} must have positive width`);
        assert.ok(profile.baseOpacity > 0.8, `${weaponId} must have clear visible opacity`);
      }
    }
  });

  it('uses vivid purple tracers for Chamber Headhunter (Q) and a long lingering purple beam for Tour De Force (X)', () => {
    const qProfile = resolveChamberAbilityTracerProfile('headhunter');
    const xProfile = resolveChamberAbilityTracerProfile('tour_de_force');
    const opProfile = resolveWeaponTracerProfile('operator');

    // Both Chamber skills are enabled purple ability beams
    assert.equal(qProfile.enabled, true);
    assert.equal(xProfile.enabled, true);
    assert.equal(qProfile.isAbilityBeam, true);
    assert.equal(xProfile.isAbilityBeam, true);
    assert.equal(qProfile.colorHex, CHAMBER_TRACER_COLORS.primaryPurpleHex);
    assert.equal(xProfile.colorHex, CHAMBER_TRACER_COLORS.primaryPurpleHex);
    assert.ok(qProfile.vaporContrail, 'Chamber Q should have a crisp purple trail');
    assert.equal(qProfile.vaporContrail.colorHex, CHAMBER_TRACER_COLORS.brightPurpleHex);

    // Chamber X Ultimate must have a significantly longer, wider, longer-lingering purple beam
    assert.ok(
      xProfile.maxStreakLen >= 35,
      `Chamber X ultimate streak should be long (got ${xProfile.maxStreakLen})`
    );
    assert.ok(
      xProfile.maxStreakLen > qProfile.maxStreakLen * 2,
      'Chamber X ultimate streak must be much longer than Headhunter Q'
    );
    assert.ok(
      xProfile.maxStreakLen > opProfile.maxStreakLen * 2,
      'Chamber X ultimate streak must be longer than standard Operator'
    );
    assert.ok(xProfile.vaporContrail, 'Chamber X ultimate must spawn a long lingering purple contrail');
    assert.equal(xProfile.vaporContrail.colorHex, CHAMBER_TRACER_COLORS.brightPurpleHex);
    assert.ok(
      xProfile.vaporContrail.durationSec >= 0.8,
      'Chamber X ultimate purple beam should linger visibly'
    );
    assert.ok(
      xProfile.vaporContrail.durationSec > qProfile.vaporContrail.durationSec * 2,
      'Chamber X beam should linger significantly longer than Headhunter Q'
    );
    assert.ok(xProfile.widthScale > qProfile.widthScale);
  });

  it('wires tracerPolicy and pure-white tintable streak texture cleanly in engine.ts', () => {
    const engineSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/game/engine.ts'), 'utf8');
    assert.ok(engineSrc.includes("from './tracerPolicy'"));
    assert.ok(engineSrc.includes('if (opts?.silenced && !isAbilityBeam) return;'));
    assert.ok(engineSrc.includes("resolveChamberAbilityTracerProfile('headhunter')"));
    assert.ok(engineSrc.includes("resolveChamberAbilityTracerProfile('tour_de_force')"));
    assert.ok(engineSrc.includes('CHAMBER_TRACER_COLORS.primaryPurpleHex'));
    assert.ok(
      engineSrc.includes("grad.addColorStop(0.52, 'rgba(255, 255, 255, 0.64)')"),
      'Bullet streak texture should use neutral white so purple/gold color tinting stays vivid'
    );
  });
});
