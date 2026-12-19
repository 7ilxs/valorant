import test from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_KEYBINDS, normalizeKeybinds } from '../src/game/keybinds';
import {
  BotEntityView,
  BotSoundSystem,
  BotTacticalDecisionEngine,
  BotTacticalState,
  BotWorldContext,
  createInitialTeamBlackboard,
} from '../src/game/botTacticalAI';
import {
  canActorAutoPickupDroppedSpike,
  computeAttackerSpawnSpikeDropPos,
  INITIAL_SPIKE_SPAWN_OFFSET_METERS,
  isHoldingStrictSpikePlantKey,
  isKeybindActionHeld,
  isStrictSpikePlantKey,
  matchesKeybindAction,
  resolveAvailableSlots,
  resolveDropIntent,
  resolveFallbackSlot,
  resolveNextWheelSlot,
  SPIKE_AUTO_PICKUP_RADIUS_METERS,
} from '../src/game/equipmentControls';

test('default keybinds allow ONLY Digit4 (equipSpike) for spike planting', () => {
  const kb = normalizeKeybinds(DEFAULT_KEYBINDS);

  assert.equal(isStrictSpikePlantKey('Digit4', kb), true);
  assert.equal(isStrictSpikePlantKey('KeyE', kb), false);
  assert.equal(isStrictSpikePlantKey('KeyF', kb), false);
  assert.equal(isStrictSpikePlantKey('KeyG', kb), false);
  assert.equal(isStrictSpikePlantKey('Mouse0', kb), false);

  assert.equal(isHoldingStrictSpikePlantKey(kb, { Digit4: true }), true);
  assert.equal(isHoldingStrictSpikePlantKey(kb, { KeyE: true, KeyF: true }), false);
  assert.equal(isHoldingStrictSpikePlantKey(kb, { Digit4: false }, 'Digit4'), false);
});

test('remapping equipSpike strictly switches plant & equip key to remapped key (keyboard or mouse)', () => {
  const kbKeyboard = normalizeKeybinds({ ...DEFAULT_KEYBINDS, equipSpike: 'KeyT' });
  assert.equal(isStrictSpikePlantKey('KeyT', kbKeyboard), true);
  assert.equal(isStrictSpikePlantKey('Digit4', kbKeyboard), false);
  assert.equal(isStrictSpikePlantKey('KeyE', kbKeyboard), false);
  assert.equal(isStrictSpikePlantKey('KeyF', kbKeyboard), false);
  assert.equal(isHoldingStrictSpikePlantKey(kbKeyboard, { Digit4: true }), false);
  assert.equal(isHoldingStrictSpikePlantKey(kbKeyboard, { KeyT: true }), true);
  assert.equal(isHoldingStrictSpikePlantKey(kbKeyboard, { Digit4: true }, 'Digit4'), false);

  const kbMouse = normalizeKeybinds({ ...DEFAULT_KEYBINDS, equipSpike: 'Mouse3' });
  assert.equal(isStrictSpikePlantKey('Mouse3', kbMouse), true);
  assert.equal(isStrictSpikePlantKey('Digit4', kbMouse), false);
  assert.equal(isHoldingStrictSpikePlantKey(kbMouse, { Mouse3: true }), true);

  const kbUnbound = normalizeKeybinds({ ...DEFAULT_KEYBINDS, equipSpike: '' });
  assert.equal(isStrictSpikePlantKey('Digit4', kbUnbound), false);
  assert.equal(isKeybindActionHeld('equipSpike', kbUnbound, { Digit4: true }), false);
});

test('remapping dropWeapon strictly follows configured keybind', () => {
  const defaultKb = normalizeKeybinds(DEFAULT_KEYBINDS);
  assert.equal(matchesKeybindAction('KeyG', 'dropWeapon', defaultKb), true);
  assert.equal(matchesKeybindAction('KeyH', 'dropWeapon', defaultKb), false);

  const customKb = normalizeKeybinds({ ...DEFAULT_KEYBINDS, dropWeapon: 'KeyH' });
  assert.equal(matchesKeybindAction('KeyH', 'dropWeapon', customKb), true);
  assert.equal(matchesKeybindAction('KeyG', 'dropWeapon', customKb), false);
});

test('resolveDropIntent drops only the currently held weapon or equipped Spike', () => {
  // Holding Primary while carrying Spike -> drops Primary only
  assert.equal(
    resolveDropIntent({
      activeSlot: 1,
      hasPrimary: true,
      hasSecondary: true,
      isCarryingSpike: true,
    }),
    'primary'
  );

  // Holding Secondary (including Classic) while carrying Spike -> drops Secondary only
  assert.equal(
    resolveDropIntent({
      activeSlot: 2,
      hasPrimary: false,
      hasSecondary: true,
      isCarryingSpike: true,
    }),
    'secondary'
  );

  // Holding Knife while carrying Spike -> does not drop knife or Spike
  assert.equal(
    resolveDropIntent({
      activeSlot: 3,
      hasPrimary: true,
      hasSecondary: true,
      isCarryingSpike: true,
    }),
    'none'
  );

  // Holding Spike (Slot 4) while carrying Spike -> drops Spike
  assert.equal(
    resolveDropIntent({
      activeSlot: 4,
      hasPrimary: true,
      hasSecondary: true,
      isCarryingSpike: true,
    }),
    'spike'
  );

  // Slot 4 without carrying Spike -> cannot drop
  assert.equal(
    resolveDropIntent({
      activeSlot: 4,
      hasPrimary: true,
      hasSecondary: true,
      isCarryingSpike: false,
    }),
    'none'
  );
});

test('slot wheel availability excludes carried Spike while fallback slot handles dropped weapons', () => {
  assert.deepEqual(
    resolveAvailableSlots({ hasPrimary: true, hasSecondary: true, isCarryingSpike: true }),
    [1, 2, 3]
  );
  assert.deepEqual(
    resolveAvailableSlots({ hasPrimary: false, hasSecondary: false, isCarryingSpike: true }),
    [3]
  );
  assert.deepEqual(
    resolveAvailableSlots({ hasPrimary: true, hasSecondary: false, isCarryingSpike: false }),
    [1, 3]
  );

  // Scrolling down or up while holding Primary/Secondary/Knife never enters Spike (slot 4)
  const fullSlots = resolveAvailableSlots({ hasPrimary: true, hasSecondary: true, isCarryingSpike: true });
  assert.equal(resolveNextWheelSlot(3, fullSlots, 1), 1);
  assert.equal(resolveNextWheelSlot(1, fullSlots, -1), 3);
  // Scrolling while Spike (slot 4) is equipped switches cleanly to Primary (step +1) or Knife (step -1)
  assert.equal(resolveNextWheelSlot(4, fullSlots, 1), 1);
  assert.equal(resolveNextWheelSlot(4, fullSlots, -1), 3);

  assert.equal(resolveFallbackSlot({ hasPrimary: true, hasSecondary: true }), 1);
  assert.equal(resolveFallbackSlot({ hasPrimary: false, hasSecondary: true }), 2);
  assert.equal(resolveFallbackSlot({ hasPrimary: false, hasSecondary: false }), 3);
});

test('round-start Spike spawns slightly ahead of Attacker spawn outside auto-pickup radius', () => {
  const anchor = { x: 10, y: 1.5, z: 20 };
  const dropPos = computeAttackerSpawnSpikeDropPos(anchor, 0);
  assert.equal(dropPos.x, 10);
  assert.equal(dropPos.y, 1.5);
  assert.ok(Math.abs(dropPos.z - (20 - INITIAL_SPIKE_SPAWN_OFFSET_METERS)) < 1e-6);
  const dist = Math.hypot(dropPos.x - anchor.x, dropPos.z - anchor.z);
  assert.ok(dist > SPIKE_AUTO_PICKUP_RADIUS_METERS);
});

test('human attackers auto-pickup dropped Spike on touch, while bots are strictly forbidden', () => {
  // Human attacker in buy or combat phase touching dropped Spike -> picks up automatically
  assert.equal(
    canActorAutoPickupDroppedSpike({
      isBot: false,
      team: 'attackers',
      mode: 'tactical',
      phase: 'buy',
      spikeState: 'dropped',
      distanceMeters: 1.1,
      pickupBlockTimerSec: 0,
    }),
    true
  );
  assert.equal(
    canActorAutoPickupDroppedSpike({
      isBot: false,
      team: 'attackers',
      mode: 'tactical',
      phase: 'combat',
      spikeState: 'dropped',
      distanceMeters: 0.4,
      pickupBlockTimerSec: 0,
    }),
    true
  );

  // Bot attacker when team has human players (or flag omitted) -> strictly forbidden
  assert.equal(
    canActorAutoPickupDroppedSpike({
      isBot: true,
      team: 'attackers',
      mode: 'tactical',
      phase: 'buy',
      spikeState: 'dropped',
      distanceMeters: 0.0,
      pickupBlockTimerSec: 0,
    }),
    false
  );
  assert.equal(
    canActorAutoPickupDroppedSpike({
      isBot: true,
      team: 'attackers',
      mode: 'tactical',
      phase: 'combat',
      spikeState: 'dropped',
      distanceMeters: 0.0,
      pickupBlockTimerSec: 0,
      teamHasHumanPlayers: true,
    }),
    false
  );

  // Bot attacker on a bot-only team (`teamHasHumanPlayers: false`) touching dropped Spike -> picks up
  assert.equal(
    canActorAutoPickupDroppedSpike({
      isBot: true,
      team: 'attackers',
      mode: 'tactical',
      phase: 'combat',
      spikeState: 'dropped',
      distanceMeters: 0.8,
      pickupBlockTimerSec: 0,
      teamHasHumanPlayers: false,
    }),
    true
  );

  // Defender bot even with teamHasHumanPlayers: false -> never picks up
  assert.equal(
    canActorAutoPickupDroppedSpike({
      isBot: true,
      team: 'defenders',
      mode: 'tactical',
      phase: 'combat',
      spikeState: 'dropped',
      distanceMeters: 0.2,
      teamHasHumanPlayers: false,
    }),
    false
  );

  // Defender or self-drop cooldown -> cannot pick up
  assert.equal(
    canActorAutoPickupDroppedSpike({
      isBot: false,
      team: 'defenders',
      mode: 'tactical',
      phase: 'combat',
      spikeState: 'dropped',
      distanceMeters: 0.2,
    }),
    false
  );
  assert.equal(
    canActorAutoPickupDroppedSpike({
      isBot: false,
      team: 'attackers',
      mode: 'tactical',
      phase: 'buy',
      spikeState: 'dropped',
      distanceMeters: 0.5,
      pickupBlockTimerSec: 1.0,
    }),
    false
  );
});

test('bot-only attacking team retrieves dropped Spike and plants it at site, while mixed team leaves it for humans', () => {
  const makeBot = (id: string, x: number, z: number, isBot = true): BotEntityView => ({
    id,
    team: 'attackers',
    agentId: 'jett',
    alive: true,
    isBot,
    hp: 100,
    pos: { x, y: 0, z },
    botRole: 'entry',
    assignedSiteIdx: 0,
    laneBias: 0,
    utility: { smoke: 0, flash: 0, recon: 0, delay: 0 },
    utilityCooldown: 5,
    defusingProgress: 0,
    plantingProgress: 0,
  });

  const siteA = { id: 'A' as const, x: 0, y: 0, z: -20, radius: 6 };
  const baseCtx = (allies: BotEntityView[]): BotWorldContext => ({
    mapId: 'ascent',
    mode: 'tactical',
    phase: 'combat',
    nowSec: 12,
    roundNumber: 1,
    sites: [siteA],
    waypoints: [],
    mapMid: { x: 0, y: 0, z: 0 },
    spikeState: 'dropped',
    spikeCarrierId: null,
    spikePos: { x: 0, y: 0, z: 18 },
    spikeSite: null,
    spikeFuseRemaining: 45,
    spikeHalfDefused: false,
    allies,
    visibleEnemies: [],
    aliveEnemyCount: 5,
    heardEnemySounds: [],
  });

  // 1) Mixed team (one human on Attackers) -> bot must NOT retrieve dropped spike
  const human = makeBot('player', 10, 22, false);
  const botNear = makeBot('bot_1', 0, 20, true);
  const botFar = makeBot('bot_2', 8, 25, true);
  const mixedDec = BotTacticalDecisionEngine.decide(
    botNear,
    baseCtx([botNear, botFar, human]),
    createInitialTeamBlackboard(1, 10),
    new BotSoundSystem()
  );
  assert.notEqual(mixedDec.state, BotTacticalState.ATK_RETRIEVE_SPIKE);

  // 2) Bot-only Attackers team -> closest bot retrieves dropped spike; farther bot does not
  const botOnlyAllies = [botNear, botFar];
  const bb = createInitialTeamBlackboard(1, 10);
  const soundSys = new BotSoundSystem();
  const nearDec = BotTacticalDecisionEngine.decide(botNear, baseCtx(botOnlyAllies), bb, soundSys);
  assert.equal(nearDec.state, BotTacticalState.ATK_RETRIEVE_SPIKE);
  assert.deepEqual(nearDec.goalPos, { x: 0, y: 0, z: 18 });

  const farDec = BotTacticalDecisionEngine.decide(botFar, baseCtx(botOnlyAllies), bb, soundSys);
  assert.notEqual(farDec.state, BotTacticalState.ATK_RETRIEVE_SPIKE);

  // 3) Once bot_1 picks up spike and reaches site center, it plants (wantPlant: true)
  const carrierOnSite = makeBot('bot_1', 0, -19, true);
  const plantCtx: BotWorldContext = {
    ...baseCtx([carrierOnSite, botFar]),
    spikeState: 'carried',
    spikeCarrierId: 'bot_1',
    spikePos: { x: 0, y: 0, z: -19 },
  };
  const plantDec = BotTacticalDecisionEngine.decide(carrierOnSite, plantCtx, bb, soundSys);
  assert.equal(plantDec.state, BotTacticalState.ATK_PLANT_SPIKE);
  assert.equal(plantDec.wantPlant, true);
});

