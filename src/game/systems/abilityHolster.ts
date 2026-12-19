import type { ChamberSkillWeaponKind } from './chamberWeaponModels';

export interface AbilityHolsterState {
  armedAbilityId: string | null;
  chamberWeaponEquipped: ChamberSkillWeaponKind | null;
  jettKnivesEquipped: boolean;
  jettKnivesRemaining: number;
  razeRocketEquipped: boolean;
  razeRocketTimer: number;
  neonHighGearActive: boolean;
  neonOverdriveTimer: number;
  sovaFuryTimer: number;
  initiatorChargeActive: boolean;
  skyeRegrowthActive: boolean;
  smoke3dPlacementActive: boolean;
  controllerMapActive: boolean;
  tejoMapActive: boolean;
  astraAstralForm: boolean;
  controlledDroneActive: boolean;
  cypherSpycamViewing: boolean;
  omenShadowActive: boolean;
  reynaDismissTimer: number;
  yoruDriftTimer: number;
  cloveGhostTimer: number;
}

export type FirstPersonAbilityViewMode =
  | 'normal_weapon'
  | 'chamber_weapon'
  | 'jett_knives'
  | 'ability_hands'
  | 'hidden_overlay';

const DEDICATED_WEAPON_ABILITY_IDS = new Set<string>([
  'chamber_q',
  'chamber_x',
  'jett_x',
]);

/**
 * Resolves which first-person viewmodel should be visible based on active ability state.
 * - Chamber's Headhunter (Q) and Tour de Force (X) keep their dedicated skill gun viewmodels.
 * - Jett's Blade Storm (X) keeps its dedicated kunai viewmodel.
 * - All other armed/channeled abilities holster the player's equipped firearm and either
 *   show first-person ability-casting hands or hide the viewmodel during remote/map overlays.
 */
export function resolveFirstPersonAbilityViewMode(
  state: AbilityHolsterState
): FirstPersonAbilityViewMode {
  if (
    state.controlledDroneActive ||
    state.cypherSpycamViewing ||
    state.astraAstralForm ||
    state.controllerMapActive ||
    state.tejoMapActive
  ) {
    return 'hidden_overlay';
  }

  if (state.jettKnivesEquipped && state.jettKnivesRemaining > 0) {
    return 'jett_knives';
  }

  if (state.chamberWeaponEquipped !== null) {
    return 'chamber_weapon';
  }

  const hasNonWeaponArmedAbility =
    state.armedAbilityId !== null && !DEDICATED_WEAPON_ABILITY_IDS.has(state.armedAbilityId);

  if (
    hasNonWeaponArmedAbility ||
    state.initiatorChargeActive ||
    state.skyeRegrowthActive ||
    state.smoke3dPlacementActive ||
    state.omenShadowActive ||
    state.reynaDismissTimer > 0 ||
    state.yoruDriftTimer > 0 ||
    state.cloveGhostTimer > 0 ||
    state.neonHighGearActive ||
    state.neonOverdriveTimer > 0 ||
    state.sovaFuryTimer > 0 ||
    (state.razeRocketEquipped && state.razeRocketTimer > 0)
  ) {
    return 'ability_hands';
  }

  return 'normal_weapon';
}

export function isWeaponHolsteredForAbility(state: AbilityHolsterState): boolean {
  const mode = resolveFirstPersonAbilityViewMode(state);
  return mode === 'ability_hands' || mode === 'hidden_overlay';
}
