import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  AGENT_IDS,
  AGENTS,
  BUY_ORDER_WEAPONS,
  DEFAULT_SETTINGS,
  WEAPONS,
  getAbilityCreditCost,
  getFreeRoundAbilityCharges,
  getWeaponDamageAtDistance,
} from '../src/game/constants.ts';
import { ABILITY_SPECS } from '../src/game/abilityCatalog.ts';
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
  clearBlindFlashState,
  computeDamageWithArmorSplit,
  computeFlashBlindDuration,
  createInitialBlindFlashState,
  createInitialStatusState,
  stepBlindFlashState,
  tickCharacterStatusState,
  triggerBlindFlashState,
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

  it('holds full 1.0 flashblind opacity for the entire specified duration and fades out only after it ends', () => {
    const flash = createInitialBlindFlashState();
    triggerBlindFlashState(flash, 1.5, 1.0, 0.5);
    assert.equal(flash.intensity, 1.0);

    // Throughout the full 1.5s duration, intensity MUST remain strictly 1.0 (no premature fadeout)
    assert.equal(stepBlindFlashState(flash, 0.5), 1.0);
    assert.equal(stepBlindFlashState(flash, 0.5), 1.0);
    assert.equal(stepBlindFlashState(flash, 0.49), 1.0);
    assert.equal(stepBlindFlashState(flash, 0.01), 1.0);

    // Only AFTER 1.5s finishes does fadeout begin over the 0.5s fade window
    const midFade = stepBlindFlashState(flash, 0.25);
    assert.ok(midFade > 0.45 && midFade < 0.55, `Expected ~0.5 mid-fade, got ${midFade}`);

    const afterFade = stepBlindFlashState(flash, 0.25);
    assert.equal(afterFade, 0);

    // Reset works cleanly
    triggerBlindFlashState(flash, 2.25, 1.0, 0.5);
    clearBlindFlashState(flash);
    assert.equal(flash.intensity, 0);
    assert.equal(flash.holdTimer, 0);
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
    assert.equal(DEFAULT_SETTINGS.crosshair.movementError, false);
    assert.equal(DEFAULT_SETTINGS.crosshair.firingError, false);
    assert.equal(DEFAULT_SETTINGS.crosshair.dynamic, false);
    assert.equal(DEFAULT_SETTINGS.crosshair.outerLines, false);
    assert.equal(DEFAULT_SETTINGS.crosshair.centerDot, false);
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

describe('Patch 13.11 Full 30 Official Agents + 3 Custom Agents Specs', () => {
  const getAb = (agentId: keyof typeof AGENTS, key: 'C' | 'Q' | 'E' | 'X') => {
    const ab = AGENTS[agentId].abilities.find((a) => a.key === key);
    assert.ok(ab, `Missing ${agentId}.${key}`);
    return ab;
  };

  it('includes all 30 official agents and preserves custom agents with complete ability catalog entries', () => {
    const official30 = [
      // 9 Duelists
      'phoenix', 'jett', 'raze', 'reyna', 'yoru', 'neon', 'iso', 'waylay', 'hush',
      // 7 Initiators
      'sova', 'breach', 'skye', 'kayo', 'fade', 'gekko', 'tejo',
      // 7 Controllers
      'brimstone', 'omen', 'viper', 'astra', 'harbor', 'clove', 'miks',
      // 7 Sentinels
      'sage', 'cypher', 'killjoy', 'chamber', 'deadlock', 'vyse', 'veto',
    ] as const;
    const custom3 = ['oishi', 'ube', 'ito'] as const;

    assert.equal(official30.length, 30);
    for (const id of [...official30, ...custom3]) {
      const ag = AGENTS[id];
      assert.ok(ag, `Missing agent ${id}`);
      assert.equal(ag.abilities.length, 4);
      for (const k of ['C', 'Q', 'E', 'X'] as const) {
        const ab = getAb(id, k);
        const specKey = `${id}_${k.toLowerCase()}`;
        assert.ok(ABILITY_SPECS[specKey], `Missing ABILITY_SPECS.${specKey}`);
        const cost = getAbilityCreditCost(ab.key, ab.effect, ab.creditCost);
        assert.ok(cost >= 0 && cost <= 500, `Invalid cost for ${id}.${k}: ${cost}`);
      }
    }
  });

  it('enforces exact Patch 13.11 Duelist specs (Phoenix Q/E swap, Yoru/Neon/Iso/Waylay/Hush)', () => {
    // Phoenix
    assert.equal(getAb('phoenix', 'C').creditCost, 150);
    assert.equal(getAb('phoenix', 'Q').name, 'Hot Hands');
    assert.equal(getAb('phoenix', 'Q').creditCost, 200);
    assert.equal(getAb('phoenix', 'E').name, 'Curveball');
    assert.equal(getAb('phoenix', 'E').isSignature, true);
    assert.equal(getAb('phoenix', 'E').creditCost, 250);
    assert.equal(getAb('phoenix', 'E').maxCharges, 2);
    assert.equal(getAb('phoenix', 'E').killsToRecharge, 2);
    assert.equal(AGENTS.phoenix.ultPoints, 7);

    // Reyna shared Q/E pool at 100 CR
    assert.equal(getAb('reyna', 'Q').creditCost, 100);
    assert.equal(getAb('reyna', 'E').creditCost, 100);
    assert.equal(getAb('reyna', 'Q').sharedPoolKey, 'QE');
    assert.equal(getAb('reyna', 'E').sharedPoolKey, 'QE');
    assert.equal(AGENTS.reyna.ultPoints, 6);

    // Yoru, Neon, Iso, Waylay
    assert.equal(getAb('yoru', 'C').creditCost, 200);
    assert.equal(getAb('yoru', 'Q').maxCharges, 1);
    assert.equal(getAb('yoru', 'E').creditCost, 150);
    assert.equal(AGENTS.yoru.ultPoints, 8);
    assert.equal(AGENTS.neon.ultPoints, 8);
    assert.ok(AGENTS.neon.passive, 'Neon must have Battery passive');
    assert.equal(getAb('iso', 'C').creditCost, 200);
    assert.equal(getAb('iso', 'E').maxCharges, 1);
    assert.equal(AGENTS.iso.ultPoints, 7);
    assert.equal(getAb('waylay', 'Q').maxCharges, 1);
    assert.equal(AGENTS.waylay.ultPoints, 8);

    // Hush (Patch 13.11)
    assert.ok(AGENTS.hush.passive, 'Hush must have Telekinesis passive');
    assert.equal(getAb('hush', 'C').creditCost, 200);
    assert.equal(getAb('hush', 'Q').creditCost, 250);
    assert.equal(getAb('hush', 'Q').maxCharges, 1);
    assert.equal(getAb('hush', 'E').isSignature, true);
    assert.equal(getAb('hush', 'E').killsToRecharge, 2);
    assert.equal(ABILITY_SPECS.hush_e.damage, 0);
    assert.equal(AGENTS.hush.ultPoints, 8);
    assert.equal(ABILITY_SPECS.hush_x.damage, 0);
    assert.equal(ABILITY_SPECS.hush_x.applyLevitate, 4.0);
  });

  it('enforces exact Patch 13.11 Initiator, Controller (Harbor Rework & Miks), and Sentinel (Deadlock/Vyse/Veto) specs', () => {
    // Initiator 50s signature cooldowns + Tejo
    assert.equal(getAb('sova', 'E').cooldown, 50);
    assert.equal(getAb('breach', 'E').cooldown, 50);
    assert.equal(AGENTS.breach.ultPoints, 9);
    assert.equal(getAb('skye', 'E').cooldown, 50);
    assert.equal(getAb('skye', 'E').maxCharges, 1);
    assert.equal(getAb('kayo', 'E').cooldown, 50);
    assert.equal(getAb('fade', 'E').cooldown, 50);
    assert.equal(getAb('tejo', 'C').creditCost, 400);
    assert.equal(getAb('tejo', 'E').creditCost, 150);
    assert.equal(getAb('tejo', 'E').rechargeType, 'none');
    assert.equal(AGENTS.tejo.ultPoints, 9);

    // Controllers: Harbor Rework + 40s CDs + Brimstone 150 + Miks
    assert.equal(getAb('brimstone', 'E').creditCost, 150);
    assert.equal(getAb('brimstone', 'E').maxCharges, 3);
    assert.equal(getAb('omen', 'E').cooldown, 40);
    assert.equal(getAb('harbor', 'C').name, 'Storm Surge');
    assert.equal(getAb('harbor', 'C').creditCost, 200);
    assert.equal(getAb('harbor', 'Q').name, 'High Tide');
    assert.equal(getAb('harbor', 'Q').creditCost, 300);
    assert.equal(getAb('harbor', 'E').name, 'Cove');
    assert.equal(getAb('harbor', 'E').isSignature, true);
    assert.equal(getAb('harbor', 'E').cooldown, 40);
    assert.equal(AGENTS.harbor.ultPoints, 7);
    assert.equal(getAb('clove', 'E').cooldown, 40);
    assert.equal(getAb('miks', 'C').creditCost, 250);
    assert.equal(getAb('miks', 'C').maxCharges, 2);
    assert.equal(getAb('miks', 'Q').creditCost, 200);
    assert.equal(getAb('miks', 'E').creditCost, 100);
    assert.equal(getAb('miks', 'E').cooldown, 40);
    assert.equal(AGENTS.miks.ultPoints, 8);
    assert.equal(ABILITY_SPECS.miks_x.applyStun, undefined);

    // Sentinels: Cypher, Chamber, Deadlock swap, Vyse, Veto
    assert.equal(AGENTS.cypher.ultPoints, 7);
    assert.equal(getAb('chamber', 'Q').creditCost, 100);
    assert.equal(getAb('chamber', 'Q').maxCharges, 8);
    assert.equal(getAb('deadlock', 'C').name, 'GravNet');
    assert.equal(getAb('deadlock', 'C').creditCost, 200);
    assert.equal(getAb('deadlock', 'E').name, 'Barrier Mesh');
    assert.equal(getAb('deadlock', 'E').isSignature, true);
    assert.equal(AGENTS.deadlock.ultPoints, 8);
    assert.equal(getAb('vyse', 'C').creditCost, 150);
    assert.equal(getAb('vyse', 'Q').creditCost, 200);
    assert.equal(ABILITY_SPECS.vyse_x.radius, 28);
    assert.equal(getAb('veto', 'E').cooldown, 20);
    assert.equal(AGENTS.veto.ultPoints, 7);
    assert.ok((ABILITY_SPECS.veto_x.abilityImmuneDuration ?? 0) >= 60);

    // Verify helper pricing & round-start charge overrides
    const phoenixE = getAb('phoenix', 'E');
    assert.equal(getAbilityCreditCost(phoenixE.key, phoenixE.effect, phoenixE.creditCost), 250);
    assert.equal(
      getFreeRoundAbilityCharges(phoenixE.key, phoenixE.maxCharges, phoenixE.initialCharges, phoenixE.isSignature),
      1
    );
    const deadlockC = getAb('deadlock', 'C');
    assert.equal(
      getFreeRoundAbilityCharges(deadlockC.key, deadlockC.maxCharges, deadlockC.initialCharges, deadlockC.isSignature),
      0
    );
    const deadlockE = getAb('deadlock', 'E');
    assert.equal(
      getFreeRoundAbilityCharges(deadlockE.key, deadlockE.maxCharges, deadlockE.initialCharges, deadlockE.isSignature),
      1
    );
  });
});
