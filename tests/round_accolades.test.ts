import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  computeParticipantLoadoutValue,
  resolveRoundBannerForViewer,
  RoundAccoladeTracker,
  THRIFTY_AVG_LOADOUT_DIFF,
} from '../src/game/roundAccolades';

const ROSTER_5V5 = [
  { id: 'a1', name: 'ATK_1', team: 'attackers' as const },
  { id: 'a2', name: 'ATK_2', team: 'attackers' as const },
  { id: 'a3', name: 'ATK_3', team: 'attackers' as const },
  { id: 'a4', name: 'ATK_4', team: 'attackers' as const },
  { id: 'a5', name: 'ATK_5', team: 'attackers' as const },
  { id: 'd1', name: 'DEF_1', team: 'defenders' as const },
  { id: 'd2', name: 'DEF_2', team: 'defenders' as const },
  { id: 'd3', name: 'DEF_3', team: 'defenders' as const },
  { id: 'd4', name: 'DEF_4', team: 'defenders' as const },
  { id: 'd5', name: 'DEF_5', team: 'defenders' as const },
];

describe('Round End Accolades (ACE, TEAM ACE, PERFECT, CLUTCH, THRIFTY, WON, LOST)', () => {
  it('ACE: triggers when a single player kills all 5 unique enemies (and rejects 5 kills on only 4 enemies after revive)', () => {
    const tracker = new RoundAccoladeTracker();
    tracker.reset(ROSTER_5V5);

    // 5 kills on only 4 unique enemies (e.g., d1 revived and killed twice) must NOT be ACE
    for (const victim of ['d1', 'd2', 'd3', 'd4', 'd1']) {
      tracker.recordKill({
        killerId: 'a1',
        killerTeam: 'attackers',
        victimId: victim,
        victimTeam: 'defenders',
        aliveIdsByTeam: { attackers: ['a1', 'a2', 'a3', 'a4', 'a5'], defenders: ['d5'] },
      });
    }
    const notAce = tracker.evaluate({
      winner: 'attackers',
      aliveIdsByTeam: { attackers: ['a1', 'a2', 'a3', 'a4', 'a5'], defenders: ['d5'] },
    });
    assert.equal(notAce.isAce, false, '5 kills without eliminating all 5 unique enemies must not count as ACE');

    // Now eliminate the 5th unique enemy d5
    tracker.recordKill({
      killerId: 'a1',
      killerTeam: 'attackers',
      victimId: 'd5',
      victimTeam: 'defenders',
      aliveIdsByTeam: { attackers: ['a1', 'a2', 'a3', 'a4', 'a5'], defenders: [] },
    });
    const aceEval = tracker.evaluate({
      winner: 'attackers',
      aliveIdsByTeam: { attackers: ['a1', 'a2', 'a3', 'a4', 'a5'], defenders: [] },
    });
    assert.equal(aceEval.isAce, true);
    assert.equal(aceEval.acePlayerId, 'a1');
    assert.equal(aceEval.isPerfect, true, 'All 5 attackers also survived with 0 deaths');
    assert.equal(aceEval.winningTeamAccolades[0], 'ACE', 'ACE must take priority over PERFECT');

    const winBanner = resolveRoundBannerForViewer(aceEval, 'attackers', 'ディフェンダー全滅');
    assert.equal(winBanner.outcome, 'ACE');
    assert.equal(winBanner.title, 'ACE');
    assert.equal(winBanner.labelJa, 'エース');

    const loseBanner = resolveRoundBannerForViewer(aceEval, 'defenders', 'ディフェンダー全滅');
    assert.equal(loseBanner.outcome, 'LOST');
    assert.equal(loseBanner.title, 'LOST');
    assert.equal(loseBanner.labelJa, 'ラウンド敗北');
  });

  it('ACE on round loss: awards ACE to viewer when an ally eliminates all 5 enemies right before round ends in defeat', () => {
    const tracker = new RoundAccoladeTracker();
    tracker.reset(ROSTER_5V5);
    for (const victim of ['a1', 'a2', 'a3', 'a4', 'a5']) {
      tracker.recordKill({
        killerId: 'd1',
        killerTeam: 'defenders',
        victimId: victim,
        victimTeam: 'attackers',
        aliveIdsByTeam: { attackers: [], defenders: ['d1'] },
      });
    }
    const evalRes = tracker.evaluate({
      winner: 'attackers', // Spike detonated right after d1 killed all 5 attackers
      aliveIdsByTeam: { attackers: [], defenders: ['d1'] },
    });
    assert.equal(evalRes.isAce, true);
    assert.equal(evalRes.aceTeam, 'defenders');
    const defBanner = resolveRoundBannerForViewer(evalRes, 'defenders', 'スパイク起爆');
    assert.equal(defBanner.outcome, 'ACE');
    assert.equal(defBanner.title, 'ACE');
    assert.equal(defBanner.labelJa, 'エース');
  });

  it('TEAM ACE: triggers when all 5 winning teammates each kill a distinct enemy', () => {
    const tracker = new RoundAccoladeTracker();
    tracker.reset(ROSTER_5V5);
    const pairs: Array<[string, string]> = [
      ['a1', 'd1'],
      ['a2', 'd2'],
      ['a3', 'd3'],
      ['a4', 'd4'],
      ['a5', 'd5'],
    ];
    for (const [k, v] of pairs) {
      tracker.recordKill({
        killerId: k,
        killerTeam: 'attackers',
        victimId: v,
        victimTeam: 'defenders',
        aliveIdsByTeam: { attackers: ['a1', 'a2', 'a3', 'a4'], defenders: [] },
      });
    }
    // Simulate a5 died earlier so PERFECT is false and TEAM ACE stands alone
    tracker.recordKill({
      killerId: 'd5',
      killerTeam: 'defenders',
      victimId: 'a5',
      victimTeam: 'attackers',
      aliveIdsByTeam: { attackers: ['a1', 'a2', 'a3', 'a4'], defenders: [] },
    });

    const evalRes = tracker.evaluate({
      winner: 'attackers',
      aliveIdsByTeam: { attackers: ['a1', 'a2', 'a3', 'a4'], defenders: [] },
    });
    assert.equal(evalRes.isTeamAce, true);
    assert.equal(evalRes.isAce, false);
    assert.equal(evalRes.isPerfect, false);

    const banner = resolveRoundBannerForViewer(evalRes, 'attackers', 'ディフェンダー全滅');
    assert.equal(banner.outcome, 'TEAM_ACE');
    assert.equal(banner.title, 'TEAM ACE');
    assert.equal(banner.labelJa, 'チームエース');
  });

  it('PERFECT: requires all 5 winning team members alive AND 0 deaths on the winning team', () => {
    const tracker = new RoundAccoladeTracker();
    tracker.reset(ROSTER_5V5);

    // 0 deaths on attackers, all 5 alive -> PERFECT
    const perfectEval = tracker.evaluate({
      winner: 'attackers',
      aliveIdsByTeam: { attackers: ['a1', 'a2', 'a3', 'a4', 'a5'], defenders: [] },
    });
    assert.equal(perfectEval.isPerfect, true);
    const banner = resolveRoundBannerForViewer(perfectEval, 'attackers', 'ディフェンダー全滅');
    assert.equal(banner.outcome, 'PERFECT');
    assert.equal(banner.title, 'PERFECT');
    assert.equal(banner.labelJa, 'パーフェクト');

    // If a teammate died and was later revived (all 5 alive at end, but deathsByTeam > 0) -> NOT PERFECT
    tracker.recordKill({
      killerId: 'd1',
      killerTeam: 'defenders',
      victimId: 'a5',
      victimTeam: 'attackers',
      aliveIdsByTeam: { attackers: ['a1', 'a2', 'a3', 'a4'], defenders: ['d1'] },
    });
    const revivedEval = tracker.evaluate({
      winner: 'attackers',
      aliveIdsByTeam: { attackers: ['a1', 'a2', 'a3', 'a4', 'a5'], defenders: [] },
    });
    assert.equal(revivedEval.isPerfect, false, 'A team with >= 1 death cannot earn PERFECT even after revive');
  });

  it('CLUTCH: triggers when winning team was reduced to 1 survivor vs >=1 enemy and came back to win', () => {
    const tracker = new RoundAccoladeTracker();
    tracker.reset(ROSTER_5V5);

    // 4 attackers fall, leaving only a1 vs 2 defenders (d1, d2)
    tracker.recordKill({
      killerId: 'd1',
      killerTeam: 'defenders',
      victimId: 'a2',
      victimTeam: 'attackers',
      aliveIdsByTeam: { attackers: ['a1', 'a3', 'a4', 'a5'], defenders: ['d1', 'd2'] },
    });
    tracker.recordKill({
      killerId: 'd1',
      killerTeam: 'defenders',
      victimId: 'a3',
      victimTeam: 'attackers',
      aliveIdsByTeam: { attackers: ['a1', 'a4', 'a5'], defenders: ['d1', 'd2'] },
    });
    tracker.recordKill({
      killerId: 'd2',
      killerTeam: 'defenders',
      victimId: 'a4',
      victimTeam: 'attackers',
      aliveIdsByTeam: { attackers: ['a1', 'a5'], defenders: ['d1', 'd2'] },
    });
    tracker.recordKill({
      killerId: 'd2',
      killerTeam: 'defenders',
      victimId: 'a5',
      victimTeam: 'attackers',
      aliveIdsByTeam: { attackers: ['a1'], defenders: ['d1', 'd2'] },
    });

    // a1 kills both remaining defenders
    tracker.recordKill({
      killerId: 'a1',
      killerTeam: 'attackers',
      victimId: 'd1',
      victimTeam: 'defenders',
      aliveIdsByTeam: { attackers: ['a1'], defenders: ['d2'] },
    });
    tracker.recordKill({
      killerId: 'a1',
      killerTeam: 'attackers',
      victimId: 'd2',
      victimTeam: 'defenders',
      aliveIdsByTeam: { attackers: ['a1'], defenders: [] },
    });

    const evalRes = tracker.evaluate({
      winner: 'attackers',
      aliveIdsByTeam: { attackers: ['a1'], defenders: [] },
    });
    assert.equal(evalRes.isClutch, true);
    assert.equal(evalRes.clutchPlayerId, 'a1');
    assert.equal(evalRes.clutchEnemyCount, 2);

    const banner = resolveRoundBannerForViewer(evalRes, 'attackers', 'ディフェンダー全滅');
    assert.equal(banner.outcome, 'CLUTCH');
    assert.equal(banner.title, 'CLUTCH');
    assert.equal(banner.labelJa, 'クラッチ');
  });

  it('THRIFTY: triggers at exact >= 2,500 avg equipment deficit and does NOT trigger at 2,499', () => {
    assert.equal(THRIFTY_AVG_LOADOUT_DIFF, 2500);

    const classicVal = computeParticipantLoadoutValue({
      primaryWeapon: null,
      secondaryWeapon: 'classic',
      shield: 0,
    });
    const vandalHeavyVal = computeParticipantLoadoutValue({
      primaryWeapon: 'vandal',
      secondaryWeapon: 'classic',
      shield: 50,
    });
    assert.equal(classicVal, 0);
    assert.equal(vandalHeavyVal, 3900);

    // Exact 2,500 deficit -> THRIFTY
    const trackerHit = new RoundAccoladeTracker();
    trackerHit.reset(ROSTER_5V5);
    trackerHit.snapshotLoadouts([
      ...['a1', 'a2', 'a3', 'a4', 'a5'].map((id) => ({ id, team: 'attackers' as const, loadoutValue: 1400 })),
      ...['d1', 'd2', 'd3', 'd4', 'd5'].map((id) => ({ id, team: 'defenders' as const, loadoutValue: 3900 })),
    ]);
    // 1 attacker dies so PERFECT does not mask THRIFTY
    trackerHit.recordKill({
      killerId: 'd1',
      killerTeam: 'defenders',
      victimId: 'a5',
      victimTeam: 'attackers',
      aliveIdsByTeam: { attackers: ['a1', 'a2', 'a3', 'a4'], defenders: ['d1'] },
    });
    const hitEval = trackerHit.evaluate({
      winner: 'attackers',
      aliveIdsByTeam: { attackers: ['a1', 'a2', 'a3', 'a4'], defenders: [] },
    });
    assert.equal(hitEval.isThrifty, true);
    assert.equal(hitEval.loadoutDiffCredits, 2500);
    const thriftyBanner = resolveRoundBannerForViewer(hitEval, 'attackers', 'ディフェンダー全滅');
    assert.equal(thriftyBanner.outcome, 'THRIFTY');
    assert.equal(thriftyBanner.title, 'THRIFTY');
    assert.equal(thriftyBanner.labelJa, 'スリフティ');

    // 2,499 deficit -> plain WON (no THRIFTY)
    const trackerMiss = new RoundAccoladeTracker();
    trackerMiss.reset(ROSTER_5V5);
    trackerMiss.snapshotLoadouts([
      ...['a1', 'a2', 'a3', 'a4', 'a5'].map((id) => ({ id, team: 'attackers' as const, loadoutValue: 1401 })),
      ...['d1', 'd2', 'd3', 'd4', 'd5'].map((id) => ({ id, team: 'defenders' as const, loadoutValue: 3900 })),
    ]);
    trackerMiss.recordKill({
      killerId: 'd1',
      killerTeam: 'defenders',
      victimId: 'a5',
      victimTeam: 'attackers',
      aliveIdsByTeam: { attackers: ['a1', 'a2', 'a3', 'a4'], defenders: ['d1'] },
    });
    const missEval = trackerMiss.evaluate({
      winner: 'attackers',
      aliveIdsByTeam: { attackers: ['a1', 'a2', 'a3', 'a4'], defenders: [] },
    });
    assert.equal(missEval.isThrifty, false);
    const wonBanner = resolveRoundBannerForViewer(missEval, 'attackers', 'ディフェンダー全滅');
    assert.equal(wonBanner.outcome, 'WON');
    assert.equal(wonBanner.title, 'WON');
    assert.equal(wonBanner.labelJa, 'ラウンド勝利');

    const lostBanner = resolveRoundBannerForViewer(missEval, 'defenders', 'ディフェンダー全滅');
    assert.equal(lostBanner.outcome, 'LOST');
    assert.equal(lostBanner.title, 'LOST');
    assert.equal(lostBanner.labelJa, 'ラウンド敗北');
  });
});
