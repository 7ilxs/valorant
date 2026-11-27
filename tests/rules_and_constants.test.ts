import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  AGENT_IDS,
  AGENTS,
  BUY_ORDER_WEAPONS,
  DEFAULT_SETTINGS,
  WEAPONS,
  getAbilityCreditCost,
  getWeaponDamageAtDistance,
} from '../src/game/constants.ts';
import {
  DEFAULT_KEYBINDS,
  findConflictingActions,
  formatKeyCode,
  getAllDuplicateKeyCodes,
  normalizeKeybinds,
} from '../src/game/keybinds.ts';
import {
  ScreenFlowInputs,
  isPreMatchOccluded,
  resolvePreMatchScreenState,
} from '../src/game/screenFlow.ts';
import {
  MATCH_RULE_CONSTANTS,
  TacticalMatchRulesEngine,
} from '../src/game/systems/matchRules.ts';
import {
  STATUS_CONSTANTS,
  applyBlindStatus,
  applyConcussStatus,
  applyDecayStatus,
  applyNearsightStatus,
  applySlowStatus,
  applySuppressStatus,
  applyVulnerableStatus,
  computeDamageWithArmorSplit,
  computeFlashBlindDuration,
  createInitialStatusState,
  tickCharacterStatusState,
} from '../src/game/systems/statusEffects.ts';

function baseFlowInputs(overrides: Partial<ScreenFlowInputs> = {}): ScreenFlowInputs {
  return {
    showBootSplash: false,
    menuOpen: false,
    menuNavTab: 'home',
    matchmakingActive: false,
    matchFoundActive: false,
    hasStarted: false,
    waitingForRoom: false,
    inCustomLobby: false,
    inAgentSelect: false,
    mapLoadingActive: false,
    matchIntroActive: false,
    isMatchEnd: false,
    ...overrides,
  };
}

describe('Pre-Match Screen Flow State Machine', () => {
  it('resolves strict priority order from BOOT through GAMEPLAY without overlapping states', () => {
    assert.equal(
      resolvePreMatchScreenState(baseFlowInputs({ showBootSplash: true, menuOpen: true })),
      'BOOT'
    );
    assert.equal(
      resolvePreMatchScreenState(
        baseFlowInputs({ matchFoundActive: true, menuOpen: true, matchmakingActive: true })
      ),
      'MATCH_FOUND'
    );
    assert.equal(
      resolvePreMatchScreenState(baseFlowInputs({ menuOpen: true, matchmakingActive: true })),
      'MATCHMAKING'
    );
    assert.equal(
      resolvePreMatchScreenState(baseFlowInputs({ menuOpen: true, menuNavTab: 'home' })),
      'HOME'
    );
    assert.equal(
      resolvePreMatchScreenState(baseFlowInputs({ menuOpen: true, menuNavTab: 'play' })),
      'LOBBY'
    );
    assert.equal(resolvePreMatchScreenState(baseFlowInputs({ inCustomLobby: true })), 'LOBBY');
    assert.equal(
      resolvePreMatchScreenState(baseFlowInputs({ waitingForRoom: true })),
      'LOADING'
    );
    assert.equal(
      resolvePreMatchScreenState(baseFlowInputs({ inAgentSelect: true })),
      'AGENT_SELECT'
    );
    assert.equal(
      resolvePreMatchScreenState(baseFlowInputs({ hasStarted: true, mapLoadingActive: true })),
      'LOADING'
    );
    assert.equal(
      resolvePreMatchScreenState(baseFlowInputs({ hasStarted: true, matchIntroActive: true })),
      'MATCH_INTRO'
    );
    assert.equal(resolvePreMatchScreenState(baseFlowInputs({ hasStarted: true })), 'GAMEPLAY');
  });

  it('occludes match render when in pre-match overlays or at match end', () => {
    assert.equal(isPreMatchOccluded('HOME', false), true);
    assert.equal(isPreMatchOccluded('AGENT_SELECT', false), true);
    assert.equal(isPreMatchOccluded('GAMEPLAY', false), false);
    assert.equal(isPreMatchOccluded('GAMEPLAY', true), true);
  });
});

describe('Tactical Match Rules & Economy Engine', () => {
  it('computes authentic VALORANT loss streak bonuses (+1900 / +2400 / +2900) and credit caps', () => {
    assert.equal(TacticalMatchRulesEngine.getLossBonusForStreak(1), 1900);
    assert.equal(TacticalMatchRulesEngine.getLossBonusForStreak(2), 2400);
    assert.equal(TacticalMatchRulesEngine.getLossBonusForStreak(3), 2900);
    assert.equal(TacticalMatchRulesEngine.getLossBonusForStreak(6), 2900);
    assert.equal(TacticalMatchRulesEngine.clampCredits(12000), MATCH_RULE_CONSTANTS.MAX_CREDITS);
    assert.equal(TacticalMatchRulesEngine.clampCredits(-50), 0);
    assert.equal(TacticalMatchRulesEngine.awardKillCredits(8900), 9000);
    assert.equal(TacticalMatchRulesEngine.awardPlantCreditsToTeam(800, 'attackers'), 1100);
    assert.equal(TacticalMatchRulesEngine.awardPlantCreditsToTeam(800, 'defenders'), 800);
  });

  it('handles halftime swap reset, overtime win-by-two, and survival gear carryover', () => {
    assert.equal(TacticalMatchRulesEngine.isHalftimeSwapRound(12), false);
    assert.equal(TacticalMatchRulesEngine.isHalftimeSwapRound(13), true);
    assert.equal(TacticalMatchRulesEngine.isOvertimeState(12, 12, 13), true);
    assert.equal(TacticalMatchRulesEngine.checkMatchWinner(13, 11, 13, false), 'attackers');
    assert.equal(TacticalMatchRulesEngine.checkMatchWinner(13, 12, 13, true), null);
    assert.equal(TacticalMatchRulesEngine.checkMatchWinner(14, 12, 13, true), 'attackers');

    const normalEnd = TacticalMatchRulesEngine.resolveRoundEndLoadouts({
      winner: 'attackers',
      enteringHalftime: false,
      enteringOvertime: false,
      attackersLossStreak: 0,
      defendersLossStreak: 2,
      participants: [
        {
          id: 'p1',
          team: 'attackers',
          alive: true,
          credits: 2000,
          primaryWeapon: 'vandal',
          secondaryWeapon: 'ghost',
          shield: 32,
          maxShield: 50,
        },
        {
          id: 'p2',
          team: 'defenders',
          alive: false,
          credits: 1000,
          primaryWeapon: 'phantom',
          secondaryWeapon: 'sheriff',
          shield: 50,
          maxShield: 50,
        },
      ],
    });
    assert.equal(normalEnd[0].nextCredits, 5000);
    assert.equal(normalEnd[0].keepPrimary, 'vandal');
    assert.equal(normalEnd[0].keepShield, 32);
    assert.equal(normalEnd[1].nextCredits, 3400);
    assert.equal(normalEnd[1].keepPrimary, null);
    assert.equal(normalEnd[1].keepSecondary, 'classic');
    assert.equal(normalEnd[1].keepShield, 0);

    const halftimeReset = TacticalMatchRulesEngine.resolveRoundEndLoadouts({
      winner: 'attackers',
      enteringHalftime: true,
      enteringOvertime: false,
      attackersLossStreak: 0,
      defendersLossStreak: 1,
      participants: [
        {
          id: 'p1',
          team: 'attackers',
          alive: true,
          credits: 9000,
          primaryWeapon: 'operator',
          secondaryWeapon: 'sheriff',
          shield: 50,
          maxShield: 50,
        },
      ],
    });
    assert.equal(halftimeReset[0].nextCredits, 800);
    assert.equal(halftimeReset[0].keepPrimary, null);
    assert.equal(halftimeReset[0].keepSecondary, 'classic');
    assert.equal(halftimeReset[0].keepShield, 0);
  });

  it('enforces 3.5s half-defuse checkpoint lock and 7.0s full defuse', () => {
    const halfStep = TacticalMatchRulesEngine.stepSpikeDefuse({
      currentProgress01: 0,
      halfDefusedLocked: false,
      holdingDefuse: true,
      dt: 3.6,
    });
    assert.equal(halfStep.halfDefusedLocked, true);
    assert.equal(halfStep.justReachedHalf, true);
    assert.equal(halfStep.completed, false);

    const released = TacticalMatchRulesEngine.stepSpikeDefuse({
      currentProgress01: halfStep.nextProgress01,
      halfDefusedLocked: true,
      holdingDefuse: false,
      dt: 0.1,
    });
    assert.equal(released.nextProgress01, 0.5);

    const completed = TacticalMatchRulesEngine.stepSpikeDefuse({
      currentProgress01: 0.5,
      halfDefusedLocked: true,
      holdingDefuse: true,
      dt: 3.6,
    });
    assert.equal(completed.completed, true);
    assert.equal(completed.nextProgress01, 1);
  });
});

describe('Combat Damage Split & 7+2 Status Effects', () => {
  it('splits damage 66% into shield and doubles total when vulnerable', () => {
    const standardHit = computeDamageWithArmorSplit({
      baseDamage: 40,
      hitZone: 'body',
      currentHp: 100,
      maxHp: 100,
      currentShield: 50,
      isVulnerable: false,
    });
    assert.equal(standardHit.finalDamage, 40);
    assert.equal(standardHit.shieldAbsorbed, 27);
    assert.equal(standardHit.hpDamage, 13);
    assert.equal(standardHit.nextShield, 23);
    assert.equal(standardHit.nextHp, 87);

    const vulnHit = computeDamageWithArmorSplit({
      baseDamage: 40,
      hitZone: 'body',
      currentHp: 100,
      maxHp: 100,
      currentShield: 50,
      isVulnerable: true,
    });
    assert.equal(vulnHit.finalDamage, 80);
  });

  it('computes flash blind facing duration (2.0s) vs turned-away duration (0.5s)', () => {
    const facing = computeFlashBlindDuration(
      { x: 0, y: 1.6, z: 0 },
      { x: 0, y: 0, z: -1 },
      { x: 0, y: 1.6, z: -8 }
    );
    assert.equal(facing.isFacing, true);
    assert.equal(facing.durationSec, STATUS_CONSTANTS.BLIND_FACING_DURATION_SEC);

    const turned = computeFlashBlindDuration(
      { x: 0, y: 1.6, z: 0 },
      { x: 0, y: 0, z: 1 },
      { x: 0, y: 1.6, z: -8 }
    );
    assert.equal(turned.isFacing, false);
    assert.equal(turned.durationSec, STATUS_CONSTANTS.BLIND_LOOK_AWAY_DURATION_SEC);
  });

  it('applies decay floor at 1 HP and restores after timer, and enforces slow/concuss/suppress', () => {
    const state = createInitialStatusState();
    const decayRes = applyDecayStatus(state, 50, 90, 1.0);
    assert.equal(decayRes.nextHp, 1);

    applyBlindStatus(state, 2.0);
    applyNearsightStatus(state, 2.5, 5.0);
    applyConcussStatus(state, 2.0);
    applySlowStatus(state, 2.0);
    applyVulnerableStatus(state, 2.0);
    let cancelled = false;
    applySuppressStatus(state, 2.0, () => {
      cancelled = true;
    });
    assert.equal(cancelled, true);

    const tick1 = tickCharacterStatusState(state, decayRes.nextHp, 100, 0.5);
    assert.equal(tick1.moveSpeedMultiplier, 0.5);
    assert.equal(tick1.fireIntervalMultiplier, 2.0);
    assert.equal(tick1.abilitiesLocked, true);
    assert.equal(tick1.maxSightDistMeters, 5.0);
    assert.ok(Math.abs(tick1.jumpVelocityMultiplier - Math.sqrt(0.3)) < 1e-6);

    // Advance past decay duration and confirm HP begins recovering on subsequent ticks
    const tick2 = tickCharacterStatusState(state, tick1.nextHp, 100, 0.5);
    const tick3 = tickCharacterStatusState(state, tick2.nextHp, 100, 0.4);
    assert.ok(tick3.nextHp > 1);
  });
});

describe('Weapons, Agents, Settings & Keybinds Integrity', () => {
  it('exposes all 19 weapons, valid damage falloff, and 30+ agents with ability costs', () => {
    assert.equal(Object.keys(WEAPONS).length, 19);
    assert.equal(BUY_ORDER_WEAPONS.length, 18);
    assert.ok(AGENT_IDS.length >= 30);

    for (const id of AGENT_IDS) {
      const ag = AGENTS[id];
      assert.equal(ag.abilities.length, 4, `${id} must define C/Q/E/X abilities`);
      for (const ab of ag.abilities) {
        const cost = getAbilityCreditCost(ab.key, ab.effect);
        assert.ok(cost >= 0 && cost <= 500);
      }
    }

    const phantomClose = getWeaponDamageAtDistance(WEAPONS.phantom, 5, 'head');
    const phantomFar = getWeaponDamageAtDistance(WEAPONS.phantom, 40, 'head');
    assert.ok(phantomClose > phantomFar);
    assert.equal(getWeaponDamageAtDistance(WEAPONS.vandal, 40, 'head'), 160);
    assert.equal(DEFAULT_SETTINGS.botDifficulty, 'normal');
  });

  it('normalizes partial keybinds and detects conflicting player/spectator bindings accurately', () => {
    const normalized = normalizeKeybinds({ fire: 'KeyJ' });
    assert.equal(normalized.fire, 'KeyJ');
    assert.equal(normalized.moveForward, DEFAULT_KEYBINDS.moveForward);

    const conflicts = findConflictingActions(
      { ...DEFAULT_KEYBINDS, reload: 'KeyW' },
      'reload',
      'KeyW'
    );
    assert.deepEqual(conflicts, ['moveForward']);

    const dupes = getAllDuplicateKeyCodes({ ...DEFAULT_KEYBINDS, reload: 'KeyW' });
    assert.equal(dupes.has('KeyW'), true);
    assert.equal(formatKeyCode('Mouse0', true), 'LMB');
    assert.equal(formatKeyCode('KeyB', true), 'B');
  });
});
