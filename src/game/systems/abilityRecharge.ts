import type { AbilityChargeState, AbilityRechargeType } from '../types';

export interface AbilityRechargeDef {
  id: string;
  cooldown: number;
  maxCharges: number;
  rechargeType?: AbilityRechargeType;
}

/**
 * Returns true if the ability automatically recharges charges over time
 * (signature cooldown abilities, Astra stars/skills, Viper fuel emitters, etc.).
 */
export function isAbilityCooldownRechargeable(
  def: AbilityRechargeDef | undefined | null
): boolean {
  if (!def) return false;
  return (
    (def.rechargeType === 'cooldown' || def.rechargeType === 'fuel') &&
    def.cooldown > 0
  );
}

/**
 * An ability with remaining charges (`charges > 0`) can ALWAYS be used,
 * even while a recharge countdown for a previously spent charge is running.
 * Only when `charges <= 0` (and not infinite) is the ability unavailable.
 */
export function canUseAbilityCharge(
  state: Pick<AbilityChargeState, 'charges' | 'cooldownRemaining'>,
  infiniteAbil: boolean
): boolean {
  return infiniteAbil || state.charges > 0;
}

/**
 * Consumes `count` charges from an ability.
 * For cooldown-rechargeable abilities:
 *  - Starts the recharge countdown as soon as `charges < maxCharges`
 *    ONLY if a countdown is not already running (`cooldownRemaining <= 0`).
 *  - Spending an additional charge while a countdown is already ticking
 *    preserves the remaining countdown instead of resetting it.
 * For non-rechargeable abilities (kills / none / shared_soul / pickup):
 *  - Does NOT start a cooldown timer when spending charges.
 */
export function spendAbilityCharges(
  state: AbilityChargeState,
  def: AbilityRechargeDef | undefined | null,
  count: number = 1,
  infiniteAbil: boolean = false
): boolean {
  const spendCount = Math.max(1, Math.floor(count));
  if (infiniteAbil) return true;
  if (state.charges < spendCount) return false;

  state.charges = Math.max(0, state.charges - spendCount);

  if (isAbilityCooldownRechargeable(def) && state.charges < state.maxCharges) {
    if (state.cooldownRemaining <= 0) {
      state.cooldownRemaining = def!.cooldown;
    }
  }

  return true;
}

/**
 * Advances an ability's recharge countdown by `dt` seconds.
 * When the countdown reaches 0:
 *  - For `cooldown` / `fuel` abilities: adds +1 charge, and if still below
 *    `maxCharges`, immediately starts the next countdown cycle (repeating until
 *    `charges === maxCharges`, carrying over any leftover `dt`).
 *  - For `pickup` (Gekko orb recovery) and recalled `killjoy_q` (Alarmbot):
 *    adds +1 charge once when the recovery timer completes without looping.
 *
 * Returns the number of charges restored during this tick.
 */
export function tickAbilityRecharge(
  state: AbilityChargeState,
  def: AbilityRechargeDef | undefined | null,
  dt: number
): number {
  if (dt <= 0) return 0;

  const rechargeable = isAbilityCooldownRechargeable(def);
  if (rechargeable && state.charges >= state.maxCharges) {
    if (state.cooldownRemaining > 0) {
      state.cooldownRemaining = 0;
    }
    return 0;
  }

  if (state.cooldownRemaining <= 0) return 0;

  let remainingDt = dt;
  let rechargedCount = 0;

  while (remainingDt > 0 && state.cooldownRemaining > 0) {
    if (remainingDt < state.cooldownRemaining) {
      state.cooldownRemaining -= remainingDt;
      remainingDt = 0;
      break;
    }

    remainingDt -= state.cooldownRemaining;
    state.cooldownRemaining = 0;

    if (state.charges < state.maxCharges && def) {
      if (rechargeable) {
        state.charges = Math.min(state.maxCharges, state.charges + 1);
        rechargedCount += 1;
        if (state.charges < state.maxCharges && def.cooldown > 0) {
          state.cooldownRemaining = def.cooldown;
        }
      } else if (def.rechargeType === 'pickup' || def.id === 'killjoy_q') {
        state.charges = Math.min(state.maxCharges, state.charges + 1);
        rechargedCount += 1;
        break;
      }
    }
  }

  return rechargedCount;
}

/**
 * Clears any active recharge countdown if buying a charge brings the ability
 * back to full `maxCharges`.
 */
export function syncRechargeAfterChargeGain(
  state: AbilityChargeState,
  def: AbilityRechargeDef | undefined | null
): void {
  if (isAbilityCooldownRechargeable(def) && state.charges >= state.maxCharges) {
    state.cooldownRemaining = 0;
  }
}
