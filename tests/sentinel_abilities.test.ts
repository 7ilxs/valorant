import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { AGENTS_DATA } from '../src/game/agentsData';
import {
  SENTINEL_ABILITY_CONTROLS,
  SENTINEL_AGENT_IDS,
  SENTINEL_CONSTANTS,
  computeChamberHeadhunterDamage,
  computeSageBarrierMaxHp,
  getSentinelControlConfig,
  isSentinelAgent,
} from '../src/game/sentinelAbilities';

describe('Patch 13.11 Sentinel Abilities & Exact Controls', () => {
  it('identifies all 7 Sentinel agents and excludes non-sentinels', () => {
    assert.equal(SENTINEL_AGENT_IDS.length, 7);
    for (const id of SENTINEL_AGENT_IDS) {
      assert.equal(isSentinelAgent(id), true, `Expected ${id} to be a Sentinel`);
      assert.equal(AGENTS_DATA[id].role, 'Sentinel');
    }
    assert.equal(isSentinelAgent('jett'), false);
    assert.equal(isSentinelAgent('sova'), false);
    assert.equal(isSentinelAgent('brimstone'), false);
  });

  it('matches Patch 13.11 costs, initial/max charges, cooldowns, and ult points for all 7 Sentinels', () => {
    const checkAbil = (
      agentId: keyof typeof AGENTS_DATA,
      key: 'C' | 'Q' | 'E' | 'X',
      expected: {
        creditCost?: number;
        initialCharges?: number;
        maxCharges?: number;
        cooldown?: number;
        ultCost?: number;
      }
    ) => {
      const ab = AGENTS_DATA[agentId].abilities.find((a) => a.key === key);
      assert.ok(ab, `${agentId} missing ${key}`);
      if (expected.creditCost !== undefined) {
        assert.equal(ab.creditCost ?? 0, expected.creditCost, `${agentId}.${key} creditCost`);
      }
      if (expected.initialCharges !== undefined) {
        assert.equal(ab.initialCharges, expected.initialCharges, `${agentId}.${key} initialCharges`);
      }
      if (expected.maxCharges !== undefined) {
        assert.equal(ab.maxCharges, expected.maxCharges, `${agentId}.${key} maxCharges`);
      }
      if (expected.cooldown !== undefined) {
        assert.equal(ab.cooldown, expected.cooldown, `${agentId}.${key} cooldown`);
      }
      if (expected.ultCost !== undefined) {
        assert.equal(ab.ultCost, expected.ultCost, `${agentId}.${key} ultCost`);
      }
    };

    // 1. Sage
    checkAbil('sage', 'C', { creditCost: 400, initialCharges: 0, maxCharges: 1 });
    checkAbil('sage', 'Q', { creditCost: 200, initialCharges: 0, maxCharges: 2 });
    checkAbil('sage', 'E', { creditCost: 0, initialCharges: 1, maxCharges: 1, cooldown: 45 });
    checkAbil('sage', 'X', { ultCost: 8 });

    // 2. Cypher
    checkAbil('cypher', 'C', { creditCost: 200, initialCharges: 0, maxCharges: 2 });
    checkAbil('cypher', 'Q', { creditCost: 100, initialCharges: 0, maxCharges: 2 });
    checkAbil('cypher', 'E', { creditCost: 0, initialCharges: 1, maxCharges: 1, cooldown: 15 });
    checkAbil('cypher', 'X', { ultCost: 7 });

    // 3. Killjoy
    checkAbil('killjoy', 'C', { creditCost: 200, initialCharges: 0, maxCharges: 2 });
    checkAbil('killjoy', 'Q', { creditCost: 200, initialCharges: 0, maxCharges: 1 });
    checkAbil('killjoy', 'E', { creditCost: 0, initialCharges: 1, maxCharges: 1, cooldown: 20 });
    checkAbil('killjoy', 'X', { ultCost: 9 });

    // 4. Chamber
    checkAbil('chamber', 'C', { creditCost: 200, initialCharges: 0, maxCharges: 1 });
    checkAbil('chamber', 'Q', { creditCost: 100, initialCharges: 0, maxCharges: 8 });
    checkAbil('chamber', 'E', { creditCost: 0, initialCharges: 1, maxCharges: 1, cooldown: 30 });
    checkAbil('chamber', 'X', { ultCost: 8 });

    // 5. Deadlock
    checkAbil('deadlock', 'C', { creditCost: 200, initialCharges: 0, maxCharges: 1 });
    checkAbil('deadlock', 'Q', { creditCost: 200, initialCharges: 0, maxCharges: 2 });
    checkAbil('deadlock', 'E', { creditCost: 0, initialCharges: 1, maxCharges: 1 });
    checkAbil('deadlock', 'X', { ultCost: 8 });

    // 6. Vyse
    checkAbil('vyse', 'C', { creditCost: 150, initialCharges: 0, maxCharges: 2 });
    checkAbil('vyse', 'Q', { creditCost: 200, initialCharges: 0, maxCharges: 1 });
    checkAbil('vyse', 'E', { creditCost: 0, initialCharges: 1, maxCharges: 1, cooldown: 20 });
    checkAbil('vyse', 'X', { ultCost: 8 });

    // 7. Veto
    checkAbil('veto', 'C', { creditCost: 200, initialCharges: 0, maxCharges: 2 });
    checkAbil('veto', 'Q', { creditCost: 200, initialCharges: 0, maxCharges: 1 });
    checkAbil('veto', 'E', { creditCost: 0, initialCharges: 1, maxCharges: 1, cooldown: 20 });
    checkAbil('veto', 'X', { ultCost: 7 });
  });

  it('defines control configs for all 28 Sentinel abilities', () => {
    assert.equal(Object.keys(SENTINEL_ABILITY_CONTROLS).length, 28);
    assert.equal(getSentinelControlConfig('sage_c')?.mode, 'equip_wall_preview');
    assert.equal(getSentinelControlConfig('sage_e')?.mode, 'equip_heal_target');
    assert.equal(getSentinelControlConfig('cypher_e')?.mode, 'equip_cam_or_turret');
    assert.equal(getSentinelControlConfig('killjoy_c')?.mode, 'equip_remote_trap');
    assert.equal(getSentinelControlConfig('chamber_q')?.mode, 'equip_weapon');
    assert.equal(getSentinelControlConfig('chamber_x')?.mode, 'equip_weapon');
    assert.equal(getSentinelControlConfig('deadlock_c')?.mode, 'equip');
    assert.equal(getSentinelControlConfig('vyse_e')?.mode, 'equip_remote_trap');
    assert.equal(getSentinelControlConfig('veto_c')?.mode, 'equip_tp_anchor');
    assert.equal(getSentinelControlConfig('veto_x')?.mode, 'instant');
  });

  it('computes Sage Barrier Orb hardening HP and Chamber Headhunter zero-falloff damage', () => {
    assert.equal(computeSageBarrierMaxHp(0), 400);
    assert.equal(computeSageBarrierMaxHp(3.2), 400);
    assert.equal(computeSageBarrierMaxHp(3.3), 800);
    assert.equal(computeSageBarrierMaxHp(20.0), 800);

    assert.equal(computeChamberHeadhunterDamage('head'), 159);
    assert.equal(computeChamberHeadhunterDamage('body'), 55);
    assert.equal(computeChamberHeadhunterDamage('leg'), 46);
    assert.equal(SENTINEL_CONSTANTS.chamber.tourDeForceDamage, 150);
  });
});
