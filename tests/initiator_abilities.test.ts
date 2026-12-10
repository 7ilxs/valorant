import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { AGENTS_DATA } from '../src/game/agentsData';
import { getAbilitySpec } from '../src/game/abilityCatalog';
import {
  INITIATOR_AGENT_IDS,
  INITIATOR_ABILITY_CONTROLS,
  INITIATOR_CONSTANTS,
  computeBreachFaultLineRange,
  computeSovaBoltSpeed,
  computeTejoDeliveryDamage,
  getInitiatorControlConfig,
  isInitiatorAgent,
} from '../src/game/initiatorAbilities';

describe('Patch 13.11 Initiator Roster (7 Agents)', () => {
  it('identifies all 7 Initiators accurately', () => {
    assert.equal(INITIATOR_AGENT_IDS.length, 7);
    for (const id of INITIATOR_AGENT_IDS) {
      assert.equal(isInitiatorAgent(id), true);
      assert.equal(AGENTS_DATA[id].role, 'Initiator');
    }
    assert.equal(isInitiatorAgent('jett'), false);
    assert.equal(isInitiatorAgent('sage'), false);
  });

  it('defines exact Patch 13.11 costs, charges, cooldowns, and ult points for all 7 Initiators', () => {
    const checkAbil = (
      agentId: keyof typeof AGENTS_DATA,
      key: 'C' | 'Q' | 'E' | 'X',
      expected: {
        creditCost?: number;
        initialCharges?: number;
        maxCharges?: number;
        cooldownSec?: number;
        ultCost?: number;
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
      if (expected.cooldownSec !== undefined)
        assert.equal(ab.cooldown, expected.cooldownSec, `${agentId}.${key} cooldown`);
      if (expected.ultCost !== undefined)
        assert.equal(ab.ultCost, expected.ultCost, `${agentId}.${key} ultCost`);
    };

    // Sova
    checkAbil('sova', 'C', { creditCost: 400, initialCharges: 0, maxCharges: 1 });
    checkAbil('sova', 'Q', { creditCost: 150, initialCharges: 0, maxCharges: 2 });
    checkAbil('sova', 'E', { creditCost: 0, initialCharges: 1, maxCharges: 1, cooldownSec: 50 });
    checkAbil('sova', 'X', { ultCost: 8 });

    // Breach
    checkAbil('breach', 'C', { creditCost: 200, initialCharges: 0, maxCharges: 1 });
    checkAbil('breach', 'Q', { creditCost: 250, initialCharges: 0, maxCharges: 2 });
    checkAbil('breach', 'E', { creditCost: 0, initialCharges: 1, maxCharges: 1, cooldownSec: 50 });
    checkAbil('breach', 'X', { ultCost: 9 });

    // Skye
    checkAbil('skye', 'C', { creditCost: 150, initialCharges: 0, maxCharges: 1 });
    checkAbil('skye', 'Q', { creditCost: 300, initialCharges: 0, maxCharges: 1 });
    checkAbil('skye', 'E', { creditCost: 0, initialCharges: 1, maxCharges: 1, cooldownSec: 50 });
    checkAbil('skye', 'X', { ultCost: 8 });

    // KAY/O
    checkAbil('kayo', 'C', { creditCost: 200, initialCharges: 0, maxCharges: 1 });
    checkAbil('kayo', 'Q', { creditCost: 250, initialCharges: 0, maxCharges: 2 });
    checkAbil('kayo', 'E', { creditCost: 0, initialCharges: 1, maxCharges: 1, cooldownSec: 50 });
    checkAbil('kayo', 'X', { ultCost: 8 });

    // Fade
    checkAbil('fade', 'C', { creditCost: 250, initialCharges: 0, maxCharges: 2 });
    checkAbil('fade', 'Q', { creditCost: 200, initialCharges: 0, maxCharges: 1 });
    checkAbil('fade', 'E', { creditCost: 0, initialCharges: 1, maxCharges: 1, cooldownSec: 50 });
    checkAbil('fade', 'X', { ultCost: 8 });

    // Gekko
    checkAbil('gekko', 'C', { creditCost: 250, initialCharges: 0, maxCharges: 1 });
    checkAbil('gekko', 'Q', { creditCost: 300, initialCharges: 0, maxCharges: 1 });
    checkAbil('gekko', 'E', { creditCost: 0, initialCharges: 1, maxCharges: 1 });
    checkAbil('gekko', 'X', { ultCost: 8 });

    // Tejo
    checkAbil('tejo', 'C', { creditCost: 400, initialCharges: 0, maxCharges: 1 });
    checkAbil('tejo', 'Q', { creditCost: 200, initialCharges: 0, maxCharges: 1 });
    checkAbil('tejo', 'E', { creditCost: 150, initialCharges: 1, maxCharges: 2 });
    checkAbil('tejo', 'X', { ultCost: 9 });
  });

  it('registers control configs for all 28 Initiator abilities with exact activation modes', () => {
    assert.equal(Object.keys(INITIATOR_ABILITY_CONTROLS).length, 28);
    // Instant activation: KAY/O X
    assert.equal(getInitiatorControlConfig('kayo_x')?.mode, 'instant');
    // Charge-to-fire: Sova Q/E, Breach E
    assert.equal(getInitiatorControlConfig('sova_q')?.mode, 'equip_charge');
    assert.equal(getInitiatorControlConfig('sova_e')?.mode, 'equip_charge');
    assert.equal(getInitiatorControlConfig('breach_e')?.mode, 'equip_charge');
    // Controlled Drone/Creature POV: Sova C, Skye Q, Gekko X, Tejo C
    assert.equal(getInitiatorControlConfig('sova_c')?.mode, 'equip_drone');
    assert.equal(getInitiatorControlConfig('skye_q')?.mode, 'equip_drone');
    assert.equal(getInitiatorControlConfig('gekko_x')?.mode, 'equip_drone');
    assert.equal(getInitiatorControlConfig('tejo_c')?.mode, 'equip_drone');
    // Channel heal: Skye C
    assert.equal(getInitiatorControlConfig('skye_c')?.mode, 'equip_channel');
    // Multi-shot ult window: Sova X
    assert.equal(getInitiatorControlConfig('sova_x')?.mode, 'equip_ult_shots');
    // Tactical / AR Target Maps: Tejo E & X
    assert.equal(getInitiatorControlConfig('tejo_e')?.mode, 'equip_map');
    assert.equal(getInitiatorControlConfig('tejo_x')?.mode, 'equip_map');
  });

  it('computes Sova bolt speed, Breach fault line range, and Tejo Special Delivery damage accurately', () => {
    assert.equal(computeSovaBoltSpeed(0), INITIATOR_CONSTANTS.sova.shockMinSpeed);
    assert.equal(computeSovaBoltSpeed(1), INITIATOR_CONSTANTS.sova.shockMaxSpeed);
    assert.equal(computeSovaBoltSpeed(0.5), 33);

    assert.equal(computeBreachFaultLineRange(0), INITIATOR_CONSTANTS.breach.faultLineMinRange);
    assert.equal(computeBreachFaultLineRange(1), INITIATOR_CONSTANTS.breach.faultLineMaxRange);
    assert.equal(computeBreachFaultLineRange(0.5), 24);

    assert.equal(computeTejoDeliveryDamage(0), 35);
    assert.equal(computeTejoDeliveryDamage(INITIATOR_CONSTANTS.tejo.deliveryRadius), 20);
    assert.equal(computeTejoDeliveryDamage(INITIATOR_CONSTANTS.tejo.deliveryRadius + 0.5), 0);
  });

  it('matches key Initiator abilityCatalog specs & Patch 13.11 constants', () => {
    assert.equal(INITIATOR_CONSTANTS.sova.furyDamage, 80);
    assert.equal(INITIATOR_CONSTANTS.sova.furyMaxShots, 3);
    assert.equal(INITIATOR_CONSTANTS.breach.aftershockDamage, 60);
    assert.equal(INITIATOR_CONSTANTS.breach.aftershockBursts, 3);
    assert.equal(INITIATOR_CONSTANTS.breach.flashpointBlindSec, 2.25);
    assert.equal(INITIATOR_CONSTANTS.skye.regrowthMaxPool, 100);
    assert.equal(INITIATOR_CONSTANTS.kayo.zeroPointSuppressSec, 8.0);
    assert.equal(INITIATOR_CONSTANTS.kayo.nullCmdFireRateBonus, 1.1);
    assert.equal(INITIATOR_CONSTANTS.kayo.nullCmdHandlingMult, 0.9);
    assert.equal(INITIATOR_CONSTANTS.fade.hauntTrailSec, 12.0);
    assert.equal(INITIATOR_CONSTANTS.gekko.orbLifetimeSec, 15.0);
    assert.equal(INITIATOR_CONSTANTS.gekko.orbPickupHoldSec, 1.5);
    assert.equal(INITIATOR_CONSTANTS.gekko.orbRechargeCooldownSec, 10.0);
    assert.equal(INITIATOR_CONSTANTS.gekko.moshPitMaxDamage, 150);
    assert.equal(INITIATOR_CONSTANTS.gekko.thrashDetainSec, 6.0);
    assert.equal(getAbilitySpec('tejo_c', 'recon').radius, 16.0);
    assert.equal(getAbilitySpec('tejo_q', 'damage').damage, 35);
    assert.equal(getAbilitySpec('tejo_e', 'damage').range, 45.0);
    assert.equal(getAbilitySpec('tejo_x', 'damage').multiShots, 6);
  });
});
