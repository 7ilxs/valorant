import type { KeybindActionId, KeybindMap } from './keybinds';

export type EquipmentSlot = 1 | 2 | 3 | 4;

export type DropIntent = 'primary' | 'secondary' | 'spike' | 'none';

/**
 * Checks whether an input code (KeyboardEvent.code or Mouse0..Mouse4) matches
 * the configured keybind for `action`. Respects user remapping strictly (no
 * hardcoded fallback to default keys once remapped or unbound).
 */
export function matchesKeybindAction(
  code: string,
  action: KeybindActionId,
  keybinds: KeybindMap
): boolean {
  const bound = keybinds[action];
  if (!bound) return false;
  if (code === bound) return true;
  if (bound === 'ControlLeft' && code === 'ControlRight') return true;
  if (bound === 'ShiftLeft' && code === 'ShiftRight') return true;
  return false;
}

/**
 * Checks whether the configured keybind for `action` is currently held down.
 */
export function isKeybindActionHeld(
  action: KeybindActionId,
  keybinds: KeybindMap,
  keys: Record<string, boolean>
): boolean {
  const bound = keybinds[action];
  if (!bound) return false;
  if (keys[bound]) return true;
  if (bound === 'ControlLeft' && keys['ControlRight']) return true;
  if (bound === 'ShiftLeft' && keys['ShiftRight']) return true;
  return false;
}

/**
 * Planting the Spike is ONLY valid when pressing/holding the configured `equipSpike`
 * keybind (default: Digit4). Other keys such as E, F, or hardcoded Digit4 after
 * remapping are rejected.
 */
export function isStrictSpikePlantKey(code: string, keybinds: KeybindMap): boolean {
  return matchesKeybindAction(code, 'equipSpike', keybinds);
}

/**
 * Returns true only while the configured `equipSpike` keybind is held down.
 */
export function isHoldingStrictSpikePlantKey(
  keybinds: KeybindMap,
  keys: Record<string, boolean>,
  activePlantKeyCode: string | null = null
): boolean {
  if (activePlantKeyCode) {
    return (
      matchesKeybindAction(activePlantKeyCode, 'equipSpike', keybinds) &&
      Boolean(keys[activePlantKeyCode])
    );
  }
  return isKeybindActionHeld('equipSpike', keybinds, keys);
}

/**
 * Returns the currently selectable weapon slots in mouse-wheel cycle order.
 * Spike (slot 4) is intentionally excluded so mouse scroll never switches to the Spike.
 */
export function resolveAvailableSlots(opts: {
  hasPrimary: boolean;
  hasSecondary: boolean;
  isCarryingSpike?: boolean;
}): EquipmentSlot[] {
  const slots: EquipmentSlot[] = [];
  if (opts.hasPrimary) slots.push(1);
  if (opts.hasSecondary) slots.push(2);
  slots.push(3);
  return slots;
}

/**
 * Picks the next weapon slot when cycling with the mouse scroll wheel.
 * If the player is currently holding the Spike (slot 4, outside `slots`),
 * scrolling selects the first/last weapon slot cleanly without returning to slot 4.
 */
export function resolveNextWheelSlot(
  activeSlot: EquipmentSlot,
  slots: EquipmentSlot[],
  step: 1 | -1
): EquipmentSlot {
  if (slots.length === 0) return 3;
  const curIdx = slots.indexOf(activeSlot);
  if (curIdx < 0) {
    return step > 0 ? slots[0] : slots[slots.length - 1];
  }
  const nextIdx = (curIdx + step + slots.length) % slots.length;
  return slots[nextIdx];
}

/**
 * Determines what (if anything) should be dropped when the player presses the
 * `dropWeapon` keybind. Only the currently held weapon (Primary / Secondary) or
 * currently equipped Spike (Slot 4) can be dropped.
 */
export function resolveDropIntent(opts: {
  activeSlot: EquipmentSlot;
  hasPrimary: boolean;
  hasSecondary: boolean;
  isCarryingSpike: boolean;
}): DropIntent {
  if (opts.activeSlot === 4 && opts.isCarryingSpike) return 'spike';
  if (opts.activeSlot === 1 && opts.hasPrimary) return 'primary';
  if (opts.activeSlot === 2 && opts.hasSecondary) return 'secondary';
  return 'none';
}

/**
 * Picks the weapon slot to automatically equip after dropping an item or finishing a Spike plant.
 */
export function resolveFallbackSlot(opts: {
  hasPrimary: boolean;
  hasSecondary: boolean;
}): 1 | 2 | 3 {
  if (opts.hasPrimary) return 1;
  if (opts.hasSecondary) return 2;
  return 3;
}

export const INITIAL_SPIKE_SPAWN_OFFSET_METERS = 2.4;
export const SPIKE_AUTO_PICKUP_RADIUS_METERS = 1.6;

/**
 * Computes the round-start dropped Spike position slightly in front of an Attacker
 * spawn anchor along their forward yaw vector (-sin(yaw), -cos(yaw)).
 */
export function computeAttackerSpawnSpikeDropPos(
  anchor: { x: number; y: number; z: number },
  forwardYaw: number,
  distance = INITIAL_SPIKE_SPAWN_OFFSET_METERS
): { x: number; y: number; z: number } {
  return {
    x: anchor.x - Math.sin(forwardYaw) * distance,
    y: anchor.y,
    z: anchor.z - Math.cos(forwardYaw) * distance,
  };
}

/**
 * Determines whether an actor touching a dropped Spike should automatically pick it up.
 * Bots are prohibited from picking up the Spike when their team includes any human player,
 * but may pick it up when their team consists solely of bots (`teamHasHumanPlayers === false`).
 */
export function canActorAutoPickupDroppedSpike(opts: {
  isBot: boolean;
  team: 'attackers' | 'defenders';
  mode: 'tactical' | 'deathmatch' | 'practice';
  phase: string;
  spikeState: string;
  distanceMeters: number;
  pickupBlockTimerSec?: number;
  teamHasHumanPlayers?: boolean;
}): boolean {
  if (opts.isBot && opts.teamHasHumanPlayers !== false) return false;
  if (opts.mode !== 'tactical') return false;
  if (opts.phase !== 'buy' && opts.phase !== 'combat') return false;
  if (opts.team !== 'attackers') return false;
  if (opts.spikeState !== 'dropped') return false;
  if ((opts.pickupBlockTimerSec ?? 0) > 0) return false;
  return opts.distanceMeters < SPIKE_AUTO_PICKUP_RADIUS_METERS;
}

