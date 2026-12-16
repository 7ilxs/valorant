import assert from 'node:assert/strict';
import test from 'node:test';
import {
  clearRewardedMatchKeysCache,
  computeMatchPerformanceScore,
  computePlacementRr,
  computeRankedRrDelta,
  getPlayerRankInfo,
  getRankInfoFromRr,
  loadProgressionState,
  recordMatchProgression,
  UNRANKED_TIER,
} from '../src/game/progressionStore';
import { isRankedQueueType, isSwiftLengthQueueType } from '../src/game/types';

function installMemoryLocalStorage() {
  const store = new Map<string, string>();
  const mockStorage = {
    getItem: (key: string) => (store.has(key) ? store.get(key)! : null),
    setItem: (key: string, value: string) => {
      store.set(key, String(value));
    },
    removeItem: (key: string) => {
      store.delete(key);
    },
    clear: () => {
      store.clear();
    },
    get length() {
      return store.size;
    },
    key: (index: number) => Array.from(store.keys())[index] ?? null,
  };
  Object.defineProperty(globalThis, 'localStorage', {
    value: mockStorage,
    configurable: true,
    writable: true,
  });
  return mockStorage;
}

test('queue helpers classify swift_competitive as both ranked and Swiftplay length', () => {
  assert.equal(isRankedQueueType('competitive'), true);
  assert.equal(isRankedQueueType('swift_competitive'), true);
  assert.equal(isRankedQueueType('swiftplay'), false);
  assert.equal(isRankedQueueType('unrated'), false);
  assert.equal(isRankedQueueType('custom'), false);
  assert.equal(isRankedQueueType('deathmatch'), false);

  assert.equal(isSwiftLengthQueueType('swift_competitive'), true);
  assert.equal(isSwiftLengthQueueType('swiftplay'), true);
  assert.equal(isSwiftLengthQueueType('competitive'), false);
  assert.equal(isSwiftLengthQueueType('unrated'), false);
});

test('fresh progression state starts Unranked before playing any ranked match', () => {
  installMemoryLocalStorage();
  clearRewardedMatchKeysCache();
  const prog = loadProgressionState();
  assert.equal(prog.isRankedPlaced, false);
  assert.equal(prog.totalRr, 0);
  const rankInfo = getPlayerRankInfo(prog);
  assert.equal(rankInfo.isUnranked, true);
  assert.equal(rankInfo.tier.id, UNRANKED_TIER.id);
  assert.equal(rankInfo.tier.nameJa, 'ランク無し');
});

test('1st ranked match places player strictly between Iron I (0) and Platinum III (1499)', () => {
  const weakPlacementRr = computePlacementRr({
    kills: 0,
    deaths: 8,
    assists: 0,
    abilitiesUsed: 0,
    roundsPlayed: 6,
    result: 'defeat',
  });
  const averagePlacementRr = computePlacementRr({
    kills: 7,
    deaths: 6,
    assists: 3,
    abilitiesUsed: 8,
    roundsPlayed: 7,
    result: 'victory',
  });
  const carryPlacementRr = computePlacementRr({
    kills: 20,
    deaths: 2,
    assists: 6,
    abilitiesUsed: 20,
    roundsPlayed: 7,
    result: 'victory',
  });

  assert.ok(weakPlacementRr >= 0 && weakPlacementRr <= 1499);
  assert.ok(averagePlacementRr >= 0 && averagePlacementRr <= 1499);
  assert.ok(carryPlacementRr >= 0 && carryPlacementRr <= 1499);

  assert.equal(getRankInfoFromRr(weakPlacementRr).tier.id, 'iron_1');
  assert.equal(getRankInfoFromRr(carryPlacementRr).tier.id, 'platinum_3');
  assert.ok(weakPlacementRr < averagePlacementRr && averagePlacementRr < carryPlacementRr);
});

test('post-placement RR delta stays within [+10, +40] on win and [-30, -5] on defeat', () => {
  const winLow = computeRankedRrDelta({
    kills: 0,
    deaths: 8,
    abilitiesUsed: 0,
    roundsPlayed: 7,
    result: 'victory',
  });
  const winHigh = computeRankedRrDelta({
    kills: 18,
    deaths: 2,
    abilitiesUsed: 18,
    roundsPlayed: 7,
    result: 'victory',
  });
  const lossLow = computeRankedRrDelta({
    kills: 0,
    deaths: 8,
    abilitiesUsed: 0,
    roundsPlayed: 7,
    result: 'defeat',
  });
  const lossHigh = computeRankedRrDelta({
    kills: 18,
    deaths: 2,
    abilitiesUsed: 18,
    roundsPlayed: 7,
    result: 'defeat',
  });

  assert.ok(winLow >= 10 && winLow <= 40);
  assert.ok(winHigh >= 10 && winHigh <= 40);
  assert.equal(winLow, 10);
  assert.equal(winHigh, 40);
  assert.ok(winHigh > winLow);

  assert.ok(lossLow >= -30 && lossLow <= -5);
  assert.ok(lossHigh >= -30 && lossHigh <= -5);
  assert.equal(lossLow, -30);
  assert.equal(lossHigh, -5);
  assert.ok(lossHigh > lossLow, 'higher performance loses fewer RR points');
});

test('performance score increases with K/D ratio, kill count, and skill usage', () => {
  const base = computeMatchPerformanceScore({
    kills: 6,
    deaths: 6,
    abilitiesUsed: 4,
    roundsPlayed: 8,
    result: 'victory',
  });
  const betterKd = computeMatchPerformanceScore({
    kills: 6,
    deaths: 3,
    abilitiesUsed: 4,
    roundsPlayed: 8,
    result: 'victory',
  });
  const moreKills = computeMatchPerformanceScore({
    kills: 12,
    deaths: 12, // same 1.0 K/D as base, double kills
    abilitiesUsed: 4,
    roundsPlayed: 8,
    result: 'victory',
  });
  const moreSkills = computeMatchPerformanceScore({
    kills: 6,
    deaths: 6,
    abilitiesUsed: 16,
    roundsPlayed: 8,
    result: 'victory',
  });

  assert.ok(betterKd > base, 'higher K/D should raise performance score');
  assert.ok(moreKills > base, 'more kills at same K/D should raise performance score');
  assert.ok(moreSkills > base, 'higher ability/skill usage should raise performance score');
});

test('recordMatchProgression places on 1st Swift Competitive match, ignores Swiftplay, and updates RR on subsequent matches', () => {
  installMemoryLocalStorage();
  clearRewardedMatchKeysCache();

  // 1. Non-ranked Swiftplay should keep player Unranked
  const swiftSummary = recordMatchProgression({
    matchKey: 'm_swift_1',
    result: 'victory',
    kills: 14,
    deaths: 3,
    assists: 2,
    headshots: 6,
    damageDealt: 1800,
    roundsPlayed: 6,
    abilitiesUsed: 10,
    agentId: 'jett',
    queueType: 'swiftplay',
  });
  assert.equal(swiftSummary.isCompetitive, false);
  assert.equal(swiftSummary.rrDelta, 0);
  assert.equal(loadProgressionState().isRankedPlaced, false);

  // 2. First Swift Competitive match performs 1-match placement in Iron I..Platinum III
  const placementSummary = recordMatchProgression({
    matchKey: 'm_scomp_1',
    result: 'victory',
    kills: 11,
    deaths: 4,
    assists: 3,
    headshots: 5,
    damageDealt: 1650,
    roundsPlayed: 7,
    abilitiesUsed: 12,
    agentId: 'jett',
    queueType: 'swift_competitive',
  });
  assert.equal(placementSummary.isCompetitive, true);
  assert.equal(placementSummary.isPlacementMatch, true);
  assert.equal(placementSummary.rankChange?.fromTier, 'UNRANKED');
  assert.ok(placementSummary.nextTotalRr >= 0 && placementSummary.nextTotalRr <= 1499);
  const afterPlacement = loadProgressionState();
  assert.equal(afterPlacement.isRankedPlaced, true);
  assert.equal(afterPlacement.rankedMatchesPlayed, 1);

  // 3. Subsequent Swift Competitive win grants +10..+40 RR
  const winSummary = recordMatchProgression({
    matchKey: 'm_scomp_2',
    result: 'victory',
    kills: 15,
    deaths: 3,
    assists: 4,
    headshots: 7,
    damageDealt: 2200,
    roundsPlayed: 7,
    abilitiesUsed: 15,
    agentId: 'jett',
    queueType: 'swift_competitive',
  });
  assert.equal(winSummary.isPlacementMatch, false);
  assert.ok(winSummary.rrDelta >= 10 && winSummary.rrDelta <= 40);
  assert.equal(winSummary.nextTotalRr, placementSummary.nextTotalRr + winSummary.rrDelta);

  // 4. Subsequent Swift Competitive loss deducts -5..-30 RR
  const lossSummary = recordMatchProgression({
    matchKey: 'm_scomp_3',
    result: 'defeat',
    kills: 2,
    deaths: 7,
    assists: 1,
    headshots: 0,
    damageDealt: 420,
    roundsPlayed: 7,
    abilitiesUsed: 2,
    agentId: 'jett',
    queueType: 'swift_competitive',
  });
  assert.equal(lossSummary.isPlacementMatch, false);
  assert.ok(lossSummary.rrDelta <= -5 && lossSummary.rrDelta >= -30);
  assert.equal(lossSummary.nextTotalRr, Math.max(0, winSummary.nextTotalRr + lossSummary.rrDelta));
});
