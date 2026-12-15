import assert from 'node:assert/strict';
import test from 'node:test';
import { AGENTS } from '../src/game/constants';
import type { AbilityChargeState } from '../src/game/types';
import {
  canUseAbilityCharge,
  isAbilityCooldownRechargeable,
  spendAbilityCharges,
  syncRechargeAfterChargeGain,
  tickAbilityRecharge,
} from '../src/game/systems/abilityRecharge';

function makeState(
  key: 'C' | 'Q' | 'E' | 'X',
  charges: number,
  maxCharges: number,
  cooldownRemaining = 0
): AbilityChargeState {
  return {
    key,
    charges,
    maxCharges,
    cooldownRemaining,
    active: false,
  };
}

test('Omen Dark Cover (E): can immediately cast 2nd charge while 1st recharge counts down and loops to maxCharges', () => {
  const omenE = AGENTS.omen.abilities.find((a) => a.key === 'E')!;
  assert.equal(omenE.maxCharges, 2);
  assert.equal(omenE.cooldown, 40);
  assert.equal(omenE.rechargeType, 'cooldown');

  const st = makeState('E', 2, 2, 0);
  assert.equal(canUseAbilityCharge(st, false), true);

  // Use 1st smoke: drops to 1 charge, 40s countdown starts
  assert.equal(spendAbilityCharges(st, omenE, 1, false), true);
  assert.equal(st.charges, 1);
  assert.equal(st.cooldownRemaining, 40);
  // 2nd smoke MUST be immediately usable while countdown is ticking!
  assert.equal(canUseAbilityCharge(st, false), true);

  // 10s elapse -> 30s left on recharge
  assert.equal(tickAbilityRecharge(st, omenE, 10), 0);
  assert.equal(st.charges, 1);
  assert.equal(st.cooldownRemaining, 30);

  // Use 2nd smoke immediately -> 0 charges, existing 30s countdown MUST NOT reset to 40s
  assert.equal(spendAbilityCharges(st, omenE, 1, false), true);
  assert.equal(st.charges, 0);
  assert.equal(st.cooldownRemaining, 30);
  assert.equal(canUseAbilityCharge(st, false), false);

  // Tick remaining 30s -> +1 charge (now 1/2), immediately usable AND starts next 40s cycle
  assert.equal(tickAbilityRecharge(st, omenE, 30), 1);
  assert.equal(st.charges, 1);
  assert.equal(st.cooldownRemaining, 40);
  assert.equal(canUseAbilityCharge(st, false), true);

  // Tick 40s -> +1 charge (now 2/2), countdown stops cleanly at 0
  assert.equal(tickAbilityRecharge(st, omenE, 40), 1);
  assert.equal(st.charges, 2);
  assert.equal(st.cooldownRemaining, 0);

  // Further ticking does not exceed maxCharges
  assert.equal(tickAbilityRecharge(st, omenE, 60), 0);
  assert.equal(st.charges, 2);
  assert.equal(st.cooldownRemaining, 0);
});

test('ALL agents with cooldown/fuel recharge abilities follow rolling recharge rules', () => {
  const rechargeableEntries: Array<{ agentId: string; key: 'C' | 'Q' | 'E' | 'X' }> = [];

  for (const [agentId, agent] of Object.entries(AGENTS)) {
    for (const ab of agent.abilities) {
      if (!isAbilityCooldownRechargeable(ab)) continue;
      rechargeableEntries.push({ agentId, key: ab.key });

      const st = makeState(ab.key, ab.maxCharges, ab.maxCharges, 0);
      assert.equal(canUseAbilityCharge(st, false), true, `${agentId}.${ab.key} should start usable`);

      // Spend 1st charge
      assert.equal(spendAbilityCharges(st, ab, 1, false), true);
      assert.equal(st.charges, ab.maxCharges - 1, `${agentId}.${ab.key} charges after 1st use`);
      assert.equal(st.cooldownRemaining, ab.cooldown, `${agentId}.${ab.key} starts cooldown on 1st use`);

      if (ab.maxCharges >= 2) {
        // Multi-charge rechargeable ability MUST remain usable while recharging
        assert.equal(
          canUseAbilityCharge(st, false),
          true,
          `${agentId}.${ab.key} must remain usable with remaining charges while cooldown runs`
        );

        // Advance half a cycle then spend all remaining charges without resetting timer
        const partial = ab.cooldown * 0.25;
        tickAbilityRecharge(st, ab, partial);
        const expectedRemaining = ab.cooldown - partial;
        assert.ok(Math.abs(st.cooldownRemaining - expectedRemaining) < 1e-6);

        while (st.charges > 0) {
          assert.equal(canUseAbilityCharge(st, false), true);
          assert.equal(spendAbilityCharges(st, ab, 1, false), true);
          assert.ok(
            Math.abs(st.cooldownRemaining - expectedRemaining) < 1e-6,
            `${agentId}.${ab.key} must not reset running countdown when spending remaining charges`
          );
        }
        assert.equal(canUseAbilityCharge(st, false), false);

        // Complete first cycle -> +1 charge & restarts cooldown
        const gained1 = tickAbilityRecharge(st, ab, expectedRemaining);
        assert.equal(gained1, 1);
        assert.equal(st.charges, 1);
        assert.equal(st.cooldownRemaining, ab.cooldown);
        assert.equal(canUseAbilityCharge(st, false), true);

        // Complete all remaining cycles -> reaches maxCharges & stops at 0
        const remainingChargesToFill = ab.maxCharges - st.charges;
        const gainedRest = tickAbilityRecharge(st, ab, ab.cooldown * remainingChargesToFill);
        assert.equal(gainedRest, remainingChargesToFill);
        assert.equal(st.charges, ab.maxCharges);
        assert.equal(st.cooldownRemaining, 0);
      } else {
        // Single-charge rechargeable ability: 0 charges -> blocked until full cooldown elapses
        assert.equal(canUseAbilityCharge(st, false), false);
        tickAbilityRecharge(st, ab, ab.cooldown * 0.5);
        assert.equal(st.charges, 0);
        assert.equal(canUseAbilityCharge(st, false), false);

        tickAbilityRecharge(st, ab, ab.cooldown * 0.5);
        assert.equal(st.charges, 1);
        assert.equal(st.cooldownRemaining, 0);
        assert.equal(canUseAbilityCharge(st, false), true);
      }
    }
  }

  // Sanity check that official multi-charge and custom signature agents were all covered
  const covered = new Set(rechargeableEntries.map((e) => `${e.agentId}.${e.key}`));
  for (const expected of [
    'omen.E',
    'clove.E',
    'miks.E',
    'astra.C',
    'astra.Q',
    'astra.E',
    'sova.E',
    'sage.E',
    'oishi.E',
    'ube.E',
    'ito.E',
  ]) {
    assert.ok(covered.has(expected), `Expected ${expected} to be covered as cooldown-rechargeable`);
  }
});

test('Non-rechargeable multi-charge abilities can be cast back-to-back without artificial cooldown lock', () => {
  const brimE = AGENTS.brimstone.abilities.find((a) => a.key === 'E')!;
  const st = makeState('E', 3, 3, 0);

  assert.equal(spendAbilityCharges(st, brimE, 1, false), true);
  assert.equal(st.charges, 2);
  assert.equal(st.cooldownRemaining, 0);
  assert.equal(canUseAbilityCharge(st, false), true);

  assert.equal(spendAbilityCharges(st, brimE, 2, false), true);
  assert.equal(st.charges, 0);
  assert.equal(st.cooldownRemaining, 0);
  assert.equal(canUseAbilityCharge(st, false), false);

  // Does not auto-recharge
  assert.equal(tickAbilityRecharge(st, brimE, 120), 0);
  assert.equal(st.charges, 0);
});

test('Gekko pickup orb recovery & Killjoy Alarmbot recall restore 1 charge after timer completes', () => {
  const gekkoQ = AGENTS.gekko.abilities.find((a) => a.key === 'Q')!;
  const gState = makeState('Q', 1, 1, 0);
  assert.equal(spendAbilityCharges(gState, gekkoQ, 1, false), true);
  assert.equal(gState.charges, 0);
  assert.equal(gState.cooldownRemaining, 0);

  // Orb picked up -> 10s recovery while charges stay 0
  gState.cooldownRemaining = 10;
  assert.equal(canUseAbilityCharge(gState, false), false);
  tickAbilityRecharge(gState, gekkoQ, 5);
  assert.equal(gState.charges, 0);
  assert.equal(canUseAbilityCharge(gState, false), false);
  tickAbilityRecharge(gState, gekkoQ, 5);
  assert.equal(gState.charges, 1);
  assert.equal(gState.cooldownRemaining, 0);
  assert.equal(canUseAbilityCharge(gState, false), true);

  // Killjoy Q Alarmbot recall -> 20s recovery while charges stay 0
  const kjQ = AGENTS.killjoy.abilities.find((a) => a.key === 'Q')!;
  const kState = makeState('Q', 0, 1, 20);
  assert.equal(canUseAbilityCharge(kState, false), false);
  tickAbilityRecharge(kState, kjQ, 20);
  assert.equal(kState.charges, 1);
  assert.equal(kState.cooldownRemaining, 0);
  assert.equal(canUseAbilityCharge(kState, false), true);
});

test('Buying a charge up to maxCharges clears any active recharge countdown', () => {
  const omenE = AGENTS.omen.abilities.find((a) => a.key === 'E')!;
  const st = makeState('E', 1, 2, 25);
  st.charges += 1;
  syncRechargeAfterChargeGain(st, omenE);
  assert.equal(st.charges, 2);
  assert.equal(st.cooldownRemaining, 0);
});
