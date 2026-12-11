import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { AGENTS_DATA } from '../src/game/agentsData';
import { getAbilitySpec } from '../src/game/abilityCatalog';
import {
  computePhoenixCurveballVelocity,
  DUELIST_AGENT_IDS,
  DUELIST_ABILITY_CONTROLS,
  DUELIST_CONSTANTS,
  getDuelistControlConfig,
  getJettKnifeDamage,
  getNeonOverdriveDamage,
  isDuelistAgent,
  stepNeonBattery,
} from '../src/game/duelistAbilities';

describe('Patch 13.11 Duelist Roster (9 Agents)', () => {
  it('identifies all 9 Duelists accurately', () => {
    assert.equal(DUELIST_AGENT_IDS.length, 9);
    for (const id of DUELIST_AGENT_IDS) {
      assert.equal(isDuelistAgent(id), true);
      assert.equal(AGENTS_DATA[id].role, 'Duelist');
    }
    assert.equal(isDuelistAgent('sage'), false);
    assert.equal(isDuelistAgent('sova'), false);
  });

  it('defines exact Patch 13.11 costs, charges, recharges, and ult points for all 9 Duelists', () => {
    const checkAbil = (
      agentId: keyof typeof AGENTS_DATA,
      key: 'C' | 'Q' | 'E' | 'X',
      expected: {
        creditCost?: number;
        initialCharges?: number;
        maxCharges?: number;
        killsToRecharge?: number;
        ultCost?: number;
        sharedPoolKey?: 'QE';
      }
    ) => {
      const ab = AGENTS_DATA[agentId].abilities.find((a) => a.key === key);
      assert.ok(ab, `${agentId} missing ${key}`);
      if (expected.creditCost !== undefined)
        assert.equal(ab.creditCost ?? 0, expected.creditCost, `${agentId}.${key} creditCost`);
      if (expected.initialCharges !== undefined)
        assert.equal(ab.initialCharges, expected.initialCharges, `${agentId}.${key} initialCharges`);
      if (expected.maxCharges !== undefined)
        assert.equal(ab.maxCharges, expected.maxCharges, `${agentId}.${key} maxCharges`);
      if (expected.killsToRecharge !== undefined)
        assert.equal(ab.killsToRecharge, expected.killsToRecharge, `${agentId}.${key} killsToRecharge`);
      if (expected.ultCost !== undefined)
        assert.equal(ab.ultCost, expected.ultCost, `${agentId}.${key} ultCost`);
      if (expected.sharedPoolKey !== undefined)
        assert.equal(ab.sharedPoolKey, expected.sharedPoolKey, `${agentId}.${key} sharedPoolKey`);
    };

    // Phoenix
    checkAbil('phoenix', 'C', { creditCost: 150, initialCharges: 0, maxCharges: 1 });
    checkAbil('phoenix', 'Q', { creditCost: 200, initialCharges: 0, maxCharges: 1 });
    checkAbil('phoenix', 'E', { creditCost: 250, initialCharges: 1, maxCharges: 2, killsToRecharge: 2 });
    checkAbil('phoenix', 'X', { ultCost: 7 });

    // Jett
    checkAbil('jett', 'C', { creditCost: 200, initialCharges: 0, maxCharges: 2 });
    checkAbil('jett', 'Q', { creditCost: 150, initialCharges: 0, maxCharges: 1 });
    checkAbil('jett', 'E', { creditCost: 0, initialCharges: 1, maxCharges: 1, killsToRecharge: 2 });
    checkAbil('jett', 'X', { ultCost: 8 });

    // Raze
    checkAbil('raze', 'C', { creditCost: 300, initialCharges: 0, maxCharges: 1 });
    checkAbil('raze', 'Q', { creditCost: 200, initialCharges: 0, maxCharges: 2 });
    checkAbil('raze', 'E', { creditCost: 0, initialCharges: 1, maxCharges: 1, killsToRecharge: 2 });
    checkAbil('raze', 'X', { ultCost: 8 });

    // Reyna
    checkAbil('reyna', 'C', { creditCost: 250, initialCharges: 0, maxCharges: 2 });
    checkAbil('reyna', 'Q', { creditCost: 100, initialCharges: 1, maxCharges: 2, sharedPoolKey: 'QE' });
    checkAbil('reyna', 'E', { creditCost: 100, initialCharges: 1, maxCharges: 2, sharedPoolKey: 'QE' });
    checkAbil('reyna', 'X', { ultCost: 6 });

    // Yoru
    checkAbil('yoru', 'C', { creditCost: 200, initialCharges: 0, maxCharges: 1 });
    checkAbil('yoru', 'Q', { creditCost: 250, initialCharges: 0, maxCharges: 1 });
    checkAbil('yoru', 'E', { creditCost: 150, initialCharges: 1, maxCharges: 2, killsToRecharge: 2 });
    checkAbil('yoru', 'X', { ultCost: 8 });

    // Neon
    checkAbil('neon', 'C', { creditCost: 300, initialCharges: 0, maxCharges: 1 });
    checkAbil('neon', 'Q', { creditCost: 200, initialCharges: 0, maxCharges: 1 });
    checkAbil('neon', 'E', { creditCost: 0, initialCharges: 1, maxCharges: 1, killsToRecharge: 2 });
    checkAbil('neon', 'X', { ultCost: 8 });

    // Iso
    checkAbil('iso', 'C', { creditCost: 200, initialCharges: 0, maxCharges: 1 });
    checkAbil('iso', 'Q', { creditCost: 200, initialCharges: 0, maxCharges: 1 });
    checkAbil('iso', 'E', { creditCost: 0, initialCharges: 1, maxCharges: 1, killsToRecharge: 2 });
    checkAbil('iso', 'X', { ultCost: 7 });

    // Waylay
    checkAbil('waylay', 'C', { creditCost: 300, initialCharges: 0, maxCharges: 1 });
    checkAbil('waylay', 'Q', { creditCost: 300, initialCharges: 0, maxCharges: 1 });
    checkAbil('waylay', 'E', { creditCost: 0, initialCharges: 1, maxCharges: 1, killsToRecharge: 2 });
    checkAbil('waylay', 'X', { ultCost: 8 });

    // Hush
    checkAbil('hush', 'C', { creditCost: 200, initialCharges: 0, maxCharges: 1 });
    checkAbil('hush', 'Q', { creditCost: 250, initialCharges: 0, maxCharges: 1 });
    checkAbil('hush', 'E', { creditCost: 0, initialCharges: 1, maxCharges: 1, killsToRecharge: 2 });
    checkAbil('hush', 'X', { ultCost: 8 });
  });

  it('registers exact activation control modes for all 36 Duelist abilities', () => {
    const allIds = Object.keys(DUELIST_ABILITY_CONTROLS);
    assert.equal(allIds.length, 36);

    // Key instant vs equip distinctions from Patch 13.11 spec
    assert.equal(getDuelistControlConfig('phoenix_c')?.mode, 'equip');
    assert.equal(getDuelistControlConfig('phoenix_x')?.mode, 'instant');
    assert.equal(getDuelistControlConfig('jett_c')?.mode, 'instant');
    assert.equal(getDuelistControlConfig('jett_q')?.mode, 'instant');
    assert.equal(getDuelistControlConfig('jett_e')?.mode, 'two_stage_instant');
    assert.equal(getDuelistControlConfig('jett_x')?.mode, 'ult_weapon');
    assert.equal(getDuelistControlConfig('raze_q')?.mode, 'equip');
    assert.equal(getDuelistControlConfig('raze_x')?.mode, 'ult_weapon');
    assert.equal(getDuelistControlConfig('reyna_c')?.mode, 'equip');
    assert.equal(getDuelistControlConfig('reyna_q')?.mode, 'instant');
    assert.equal(getDuelistControlConfig('reyna_e')?.mode, 'instant');
    assert.equal(getDuelistControlConfig('reyna_x')?.mode, 'instant');
    assert.equal(getDuelistControlConfig('yoru_x')?.mode, 'equip_ult');
    assert.equal(getDuelistControlConfig('neon_c')?.mode, 'instant');
    assert.equal(getDuelistControlConfig('neon_q')?.mode, 'instant');
    assert.equal(getDuelistControlConfig('neon_e')?.mode, 'toggle');
    assert.equal(getDuelistControlConfig('neon_x')?.mode, 'ult_weapon');
    assert.equal(getDuelistControlConfig('iso_c')?.mode, 'instant');
    assert.equal(getDuelistControlConfig('iso_q')?.mode, 'equip');
    assert.equal(getDuelistControlConfig('waylay_e')?.mode, 'two_stage_instant');
    assert.equal(getDuelistControlConfig('hush_c')?.mode, 'instant');
    assert.equal(getDuelistControlConfig('hush_x')?.mode, 'equip_ult');
  });

  it('matches Neon battery drain/regen, Jett knife damages, and Neon Overdrive damages', () => {
    // 16s full drain, 60s full recharge
    assert.equal(stepNeonBattery(100, true, 8), 50);
    assert.equal(stepNeonBattery(100, true, 16), 0);
    assert.equal(stepNeonBattery(0, false, 30), 50);
    assert.equal(stepNeonBattery(0, false, 60), 100);

    // Jett Blade Storm: 150 head / 50 body / 42 limb
    assert.equal(getJettKnifeDamage('head'), 150);
    assert.equal(getJettKnifeDamage('body'), 50);
    assert.equal(getJettKnifeDamage('limb'), 42);

    // Neon Overdrive: 54 head / 18 body / 15 limb
    assert.equal(getNeonOverdriveDamage('head'), 54);
    assert.equal(getNeonOverdriveDamage('body'), 18);
    assert.equal(getNeonOverdriveDamage('limb'), 15);
  });

  it('aligns Duelist catalog specs & constants with Patch 13.11 mechanics', () => {
    assert.equal(DUELIST_CONSTANTS.phoenix.hotHandsDurationSec, 3.25);
    assert.equal(DUELIST_CONSTANTS.phoenix.hotHandsEnemyDps, 60);
    assert.equal(DUELIST_CONSTANTS.phoenix.curveballFuseSec, 0.6);
    assert.equal(DUELIST_CONSTANTS.phoenix.curveballBlindSec, 1.5);
    assert.equal(DUELIST_CONSTANTS.jett.cloudburstDurationSec, 4.5);
    assert.equal(DUELIST_CONSTANTS.jett.tailwindWindowSec, 12.0);
    assert.equal(DUELIST_CONSTANTS.yoru.fakeoutHp, 120);
    assert.equal(DUELIST_CONSTANTS.yoru.fakeoutFlashDelaySec, 0.5);
    assert.equal(DUELIST_CONSTANTS.yoru.fakeoutBlindSec, 1.75);
    assert.equal(DUELIST_CONSTANTS.iso.doubleTapFocusSec, 1.0);
    assert.equal(DUELIST_CONSTANTS.iso.doubleTapFlowSec, 12.0);
    assert.equal(DUELIST_CONSTANTS.iso.killContractDurationSec, 15.0);
    assert.equal(DUELIST_CONSTANTS.hush.telekinesisMaxRange, 37.0);
    assert.equal(DUELIST_CONSTANTS.hush.suspensionMaxRange, 50.0);
    assert.equal(DUELIST_CONSTANTS.hush.suspensionLevitateSec, 4.0);

    assert.equal(getAbilitySpec('phoenix_c', 'smoke').piercesWalls, true);
    assert.equal(getAbilitySpec('jett_c', 'smoke').duration, 4.5);
    assert.equal(getAbilitySpec('iso_q', 'smoke').blocksBullets, true);
    assert.equal(getAbilitySpec('iso_q', 'smoke').duration, 5.5);
    assert.equal(getAbilitySpec('hush_x', 'recon').mechanic, 'levitate_vortex');
  });

  it('curves Phoenix Curveball crisply left (LMB) and right (RMB) around corners', () => {
    const simulate = (curveSign: -1 | 1, yawRad: number) => {
      const fx = -Math.sin(yawRad);
      const fz = -Math.cos(yawRad);
      const rx = -fz;
      const rz = fx;
      let x = 0;
      let z = 0;
      const dt = 0.01;
      const steps = Math.round(DUELIST_CONSTANTS.phoenix.curveballFuseSec / dt);
      for (let i = 1; i <= steps; i++) {
        const v = computePhoenixCurveballVelocity({
          curveSign,
          elapsedSec: i * dt,
          baseForwardX: fx,
          baseForwardZ: fz,
          baseVelY: 2.5,
        });
        x += v.vx * dt;
        z += v.vz * dt;
      }
      const forwardDisp = x * fx + z * fz;
      const lateralDisp = x * rx + z * rz;
      return { forwardDisp, lateralDisp };
    };

    for (const yaw of [0, Math.PI * 0.37, -Math.PI * 0.72]) {
      const left = simulate(-1, yaw);
      const right = simulate(1, yaw);
      // Both clear a corner forward (~3.5-5.0m) and curve strongly (>4.5m) to their respective side
      assert.ok(left.forwardDisp > 3.0 && left.forwardDisp < 5.5, `left forward=${left.forwardDisp}`);
      assert.ok(left.lateralDisp < -4.5, `left lateral=${left.lateralDisp}`);
      assert.ok(right.forwardDisp > 3.0 && right.forwardDisp < 5.5, `right forward=${right.forwardDisp}`);
      assert.ok(right.lateralDisp > 4.5, `right lateral=${right.lateralDisp}`);
      assert.ok(Math.abs(left.lateralDisp + right.lateralDisp) < 1e-6);
    }
  });
});
