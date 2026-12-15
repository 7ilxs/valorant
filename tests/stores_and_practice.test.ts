import assert from 'node:assert/strict';
import { beforeEach, describe, it } from 'node:test';

// Install clean browser-like localStorage + window mock before importing stores
function createMemoryStorage() {
  const map = new Map<string, string>();
  let failWrite = false;
  return {
    get length() {
      return map.size;
    },
    clear() {
      map.clear();
    },
    getItem(key: string) {
      return map.has(key) ? map.get(key)! : null;
    },
    key(idx: number) {
      return Array.from(map.keys())[idx] ?? null;
    },
    removeItem(key: string) {
      map.delete(key);
    },
    setItem(key: string, value: string) {
      if (failWrite) {
        throw new Error('QuotaExceededError: simulated write failure');
      }
      map.set(key, String(value));
    },
    setFailWrite(flag: boolean) {
      failWrite = flag;
    },
  };
}

const memStorage = createMemoryStorage();
const dispatchedEvents: string[] = [];
(globalThis as unknown as Record<string, unknown>).localStorage = memStorage;
(globalThis as unknown as Record<string, unknown>).window = {
  localStorage: memStorage,
  dispatchEvent: (ev: { type?: string }) => {
    if (ev?.type) dispatchedEvents.push(ev.type);
    return true;
  },
  CustomEvent: class CustomEventPolyfill {
    public type: string;
    public detail: unknown;
    constructor(type: string, init?: { detail?: unknown }) {
      this.type = type;
      this.detail = init?.detail;
    }
  },
};
(globalThis as unknown as Record<string, unknown>).CustomEvent = (
  globalThis as unknown as { window: { CustomEvent: unknown } }
).window.CustomEvent;

const careerStore = await import('../src/game/careerStore.ts');
const progressionStore = await import('../src/game/progressionStore.ts');
const practiceRange = await import('../src/game/practiceRange.ts');
const accountSettingsStore = await import('../src/game/accountSettingsStore.ts');

describe('Career Store v2 Persistence & Aggregation', () => {
  beforeEach(async () => {
    memStorage.setFailWrite(false);
    memStorage.clear();
    await careerStore.clearAllMatchHistory();
  });

  it('prevents duplicate matchId saves and normalizes schemaVersion to 2', async () => {
    const first = await careerStore.saveMatchHistoryRecord({
      matchId: 'match_unique_001',
      timestamp: Date.now(),
      mapId: 'ascent',
      mode: 'tactical',
      agentId: 'jett',
      playerTeam: 'attackers',
      result: 'victory',
      kills: 22,
      deaths: 12,
      assists: 4,
      shotsFired: 120,
      shotsHit: 48,
      headshots: 18,
      damageDealt: 3600,
      durationSec: 1200,
      attackersScore: 13,
      defendersScore: 8,
      weaponKills: { vandal: 18, ghost: 4 },
      roundResults: [],
    });
    assert.equal(first.saved, true);

    const duplicate = await careerStore.saveMatchHistoryRecord({
      matchId: 'match_unique_001',
      timestamp: Date.now(),
      mapId: 'ascent',
      mode: 'tactical',
      agentId: 'jett',
      playerTeam: 'attackers',
      result: 'victory',
      kills: 22,
      deaths: 12,
      assists: 4,
      shotsFired: 120,
      shotsHit: 48,
      headshots: 18,
      damageDealt: 3600,
      durationSec: 1200,
      attackersScore: 13,
      defendersScore: 8,
      weaponKills: { vandal: 18, ghost: 4 },
      roundResults: [],
    });
    assert.equal(duplicate.saved, false);

    const loaded = await careerStore.loadMatchHistoryRecords();
    assert.equal(loaded.records.length, 1);
    assert.equal(loaded.records[0].schemaVersion, careerStore.CAREER_SCHEMA_VERSION);
    assert.ok((loaded.records[0].acs ?? 0) > 0);
  });

  it('recovers cleanly from corrupt localStorage JSON and computes aggregated stats accurately', async () => {
    memStorage.setItem('radiant_point_career_matches_v1', '{corrupted_json');
    const recovered = await careerStore.loadMatchHistoryRecords();
    assert.deepEqual(recovered.records, []);

    const agg = careerStore.computeAggregatedStats([
      {
        schemaVersion: 1,
        matchId: 'm1',
        timestamp: 1000,
        mapId: 'haven',
        mode: 'tactical',
        agentId: 'sova',
        playerTeam: 'defenders',
        result: 'victory',
        kills: 20,
        deaths: 10,
        assists: 6,
        shotsFired: 100,
        shotsHit: 50,
        headshots: 25,
        damageDealt: 3000,
        durationSec: 900,
        attackersScore: 6,
        defendersScore: 13,
        acs: 260,
        weaponKills: { vandal: 15, operator: 5 },
        roundResults: [],
      },
      {
        schemaVersion: 2,
        matchId: 'm2',
        timestamp: 2000,
        mapId: 'ascent',
        mode: 'tactical',
        agentId: 'sova',
        playerTeam: 'attackers',
        result: 'defeat',
        kills: 10,
        deaths: 10,
        assists: 2,
        shotsFired: 100,
        shotsHit: 30,
        headshots: 7,
        damageDealt: 1800,
        durationSec: 800,
        attackersScore: 9,
        defendersScore: 13,
        acs: 180,
        weaponKills: { vandal: 10 },
        roundResults: [],
      },
    ]);

    assert.equal(agg.totalMatches, 2);
    assert.equal(agg.wins, 1);
    assert.equal(agg.winRatePct, 50);
    assert.equal(agg.kdRatio, 1.5);
    assert.equal(agg.accuracyPct, 40);
    assert.equal(agg.headshotPct, 40);
    assert.equal(agg.avgAcs, 220);
    assert.equal(agg.favoriteAgent, 'sova');
    assert.equal(agg.favoriteWeapon, 'vandal');
  });

  it('persists Competitive queue metadata, RR fields, and dispatches rp-career-updated event', async () => {
    dispatchedEvents.length = 0;
    const saved = await careerStore.saveMatchHistoryRecord({
      matchId: 'comp_match_001',
      timestamp: Date.now(),
      mapId: 'bind',
      mode: 'tactical',
      queueType: 'competitive',
      isCompetitive: true,
      rrDelta: 25,
      rankAfterRr: 425,
      isCustom: false,
      agentId: 'reyna',
      playerTeam: 'attackers',
      result: 'victory',
      kills: 26,
      deaths: 11,
      assists: 5,
      shotsFired: 140,
      shotsHit: 62,
      headshots: 24,
      damageDealt: 4100,
      durationSec: 1850,
      attackersScore: 13,
      defendersScore: 9,
      acs: 312,
      weaponKills: { vandal: 22, ghost: 4 },
      roundResults: [{ round: 1, winner: 'attackers', reason: 'elimination' }],
    });
    assert.equal(saved.saved, true);
    assert.ok(dispatchedEvents.includes('rp-career-updated'));

    const loaded = await careerStore.loadMatchHistoryRecords();
    const rec = loaded.records.find((r) => r.matchId === 'comp_match_001');
    assert.ok(rec);
    assert.equal(rec!.queueType, 'competitive');
    assert.equal(rec!.isCompetitive, true);
    assert.equal(rec!.rrDelta, 25);
    assert.equal(rec!.rankAfterRr, 425);
  });
});

describe('Progression Store Transactions, Missions & Duplicate Match Guard', () => {
  beforeEach(() => {
    memStorage.setFailWrite(false);
    memStorage.clear();
  });

  it('deduplicates match progression rewards by matchKey and advances missions', () => {
    const before = progressionStore.loadProgressionState();
    const res1 = progressionStore.recordMatchProgression({
      matchKey: 'prog_match_001',
      result: 'victory',
      kills: 16,
      deaths: 10,
      assists: 4,
      headshots: 6,
      damageDealt: 2400,
      roundsPlayed: 18,
      agentId: 'jett',
    });
    const after1 = progressionStore.loadProgressionState();
    assert.ok(res1.xpGained > 0);
    assert.equal(after1.seasonWins, before.seasonWins + 1);
    assert.equal(after1.seasonMatches, before.seasonMatches + 1);
    assert.equal(after1.vp, before.vp + res1.vpGained);

    // Calling again with same matchKey must not double-grant VP, wins, or matches
    progressionStore.recordMatchProgression({
      matchKey: 'prog_match_001',
      result: 'victory',
      kills: 16,
      deaths: 10,
      assists: 4,
      headshots: 6,
      damageDealt: 2400,
      roundsPlayed: 18,
      agentId: 'jett',
    });
    const after2 = progressionStore.loadProgressionState();
    assert.equal(after2.seasonWins, after1.seasonWins);
    assert.equal(after2.seasonMatches, after1.seasonMatches);
    assert.equal(after2.vp, after1.vp);
  });

  it('rolls back VP/RP balance on storage failure and completes missions + battle pass claims cleanly', () => {
    const initial = progressionStore.loadProgressionState();
    memStorage.setFailWrite(true);
    const failedOffer = progressionStore.purchaseStoreOffer('daily_3', 'daily');
    assert.equal(failedOffer.ok, false);
    assert.equal(failedOffer.state.vp, initial.vp);
    memStorage.setFailWrite(false);

    const buyOk = progressionStore.purchaseStoreOffer('daily_3', 'daily');
    assert.equal(buyOk.ok, true);
    assert.equal(buyOk.state.vp, initial.vp - 1775);
    assert.ok(buyOk.state.purchaseHistory.length >= 1);

    const bpUpgrade = progressionStore.upgradeBattlePassPremium();
    assert.equal(bpUpgrade.ok, true);
    const claimTier2 = progressionStore.claimBattlePassTier(2);
    assert.equal(claimTier2.ok, true);
    assert.equal(claimTier2.state.unlockedCardIds.includes('card_horizon'), true);
  });

  it('records practice range personal best per submode accurately', () => {
    const best1 = progressionStore.recordPracticeSessionBest({
      subMode: 'flick',
      kills: 24,
      score: 3100,
      accuracyPct: 68,
      headshotPct: 54,
      avgReactionMs: 320,
    });
    assert.equal(best1.bestScore, 3100);
    assert.equal(best1.bestReactionMs, 320);
    assert.equal(best1.byMode?.flick?.bestKills, 24);

    const best2 = progressionStore.recordPracticeSessionBest({
      subMode: 'aim',
      kills: 15,
      score: 1800,
      accuracyPct: 75,
      headshotPct: 60,
      avgReactionMs: 280,
    });
    assert.equal(best2.bestScore, 3100);
    assert.equal(best2.bestAccuracyPct, 75);
    assert.equal(best2.bestReactionMs, 280);
    assert.equal(best2.totalSessions, 2);
  });

  it('updates RR only on Competitive matches and leaves totalRr unchanged on Unrated/Swiftplay/Custom', () => {
    const init = progressionStore.loadProgressionState();
    const unrated = progressionStore.recordMatchProgression({
      matchKey: 'unrated_only_01',
      result: 'victory',
      kills: 20,
      deaths: 10,
      assists: 6,
      headshots: 8,
      damageDealt: 2800,
      roundsPlayed: 18,
      agentId: 'jett',
      queueType: 'unrated',
      isCompetitive: false,
    });
    const afterUnrated = progressionStore.loadProgressionState();
    assert.equal(unrated.isCompetitive, false);
    assert.equal(unrated.rrDelta, 0);
    assert.ok(unrated.xpGained > 0);
    assert.equal(afterUnrated.totalRr, init.totalRr);
    assert.equal(afterUnrated.peakRr, init.peakRr);
    assert.equal(afterUnrated.seasonMatches, init.seasonMatches + 1);

    const custom = progressionStore.recordMatchProgression({
      matchKey: 'custom_only_01',
      result: 'defeat',
      kills: 15,
      deaths: 15,
      assists: 2,
      headshots: 5,
      damageDealt: 1900,
      roundsPlayed: 13,
      agentId: 'sova',
      queueType: 'custom',
      isCompetitive: false,
    });
    const afterCustom = progressionStore.loadProgressionState();
    assert.equal(custom.rrDelta, 0);
    assert.equal(afterCustom.totalRr, init.totalRr);

    const comp = progressionStore.recordMatchProgression({
      matchKey: 'comp_only_01',
      result: 'victory',
      kills: 24,
      deaths: 10,
      assists: 5,
      headshots: 10,
      damageDealt: 3600,
      roundsPlayed: 22,
      agentId: 'reyna',
      queueType: 'competitive',
      isCompetitive: true,
    });
    const afterComp = progressionStore.loadProgressionState();
    assert.equal(comp.isCompetitive, true);
    assert.ok(comp.rrDelta > 0);
    assert.equal(afterComp.totalRr, init.totalRr + comp.rrDelta);
    assert.ok(afterComp.recentRewardedMatchKeys?.includes('comp_only_01'));
  });

  it('defaults to VALORANT text banner, provides unlocked per-character banners for every agent, and persists custom selection', async () => {
    const { AGENT_IDS } = await import('../src/game/constants.ts');
    const init = progressionStore.loadProgressionState();
    assert.equal(init.equippedCardId, progressionStore.DEFAULT_PLAYER_CARD_ID);
    assert.equal(init.equippedCardId, 'card_valorant_default');

    const defaultCard = progressionStore.getPlayerCardById(init.equippedCardId);
    assert.equal(defaultCard.motif, 'valorant_default');

    for (const agentId of AGENT_IDS) {
      const cardId = progressionStore.getAgentBannerCardId(agentId);
      const card = progressionStore.PLAYER_CARDS.find((c) => c.id === cardId);
      assert.ok(card, `missing banner card for ${agentId}`);
      assert.equal(card!.category, 'agent');
      assert.equal(card!.agentId, agentId);
      assert.equal(card!.vpCost, 0);
    }

    const jettCardId = progressionStore.getAgentBannerCardId('jett');
    const equipped = progressionStore.equipPlayerCard(jettCardId);
    assert.equal(equipped.equippedCardId, jettCardId);
    assert.equal(equipped.bannerCustomized, true);

    const reloaded = progressionStore.loadProgressionState();
    assert.equal(reloaded.equippedCardId, jettCardId);

    // Legacy uncustomized 'card_protocol' save migrates to VALORANT default banner
    memStorage.setItem(
      'radiant_point_progression_v2',
      JSON.stringify({ ...reloaded, equippedCardId: 'card_protocol', bannerCustomized: false })
    );
    const migrated = progressionStore.loadProgressionState();
    assert.equal(migrated.equippedCardId, 'card_valorant_default');
  });
});

describe('Practice Range Controller Modes, Presets & Metrics', () => {
  it('supports all 9 submodes, 4 difficulty presets, armor/motion settings, and accurate stats tracking', () => {
    const ctrl = new practiceRange.PracticeRangeController();
    const modes = [
      'aim',
      'moving',
      'random',
      'tracking',
      'flick',
      'recoil',
      'headshot',
      'timed',
      'free',
    ] as const;
    for (const m of modes) {
      const cfg = ctrl.start({ subMode: m });
      assert.equal(cfg.subMode, m);
      assert.equal(ctrl.isActive(), true);
      if (m === 'headshot') assert.equal(cfg.headshotOnly, true);
      if (m === 'free') assert.equal(cfg.durationSec, 0);
    }

    const radiantCfg = ctrl.updateConfig({ difficulty: 'radiant', botArmor: 50, botMotion: 'strafe' });
    assert.equal(radiantCfg.difficulty, 'radiant');
    assert.equal(radiantCfg.botArmor, 50);

    ctrl.start({ subMode: 'timed', durationSec: 30, difficulty: 'hard' });
    ctrl.registerTargetSpawn('bot_1', 10, 10);
    ctrl.recordShot();
    ctrl.recordShot();
    ctrl.recordHit('bot_1', 160, true, true);

    const stats = ctrl.getStats();
    assert.equal(stats.shotsFired, 2);
    assert.equal(stats.shotsHit, 1);
    assert.equal(stats.headshots, 1);
    assert.equal(stats.kills, 1);
    assert.equal(stats.accuracyPct, 50);
    assert.equal(stats.headshotPct, 100);
    assert.ok(stats.score > 0);

    const finished = ctrl.tick(30);
    assert.equal(finished, true);
    assert.equal(ctrl.isTimerCompleted(), true);

    ctrl.resetStats();
    assert.equal(ctrl.getStats().shotsFired, 0);
    assert.equal(ctrl.getStats().kills, 0);
  });
});

describe('Per-Account Settings Store Isolation & Legacy Migration', () => {
  beforeEach(() => {
    memStorage.setFailWrite(false);
    memStorage.clear();
  });

  it('migrates legacy global settings once to the first account without leaking to secondary accounts', () => {
    memStorage.setItem(
      'rp_ui_settings_v1',
      JSON.stringify({ sensitivity: 0.72, crosshair: { color: '#FF4655', size: 8 } })
    );
    memStorage.setItem(
      'rp_graphics_settings_v2',
      JSON.stringify({ graphicsQuality: 'low', perfMonitorMode: 'simple' })
    );

    const accA = accountSettingsStore.loadInitialSettingsForAccount({
      userId: 'u_acc_alpha',
      name: 'Alpha',
      tag: 'JP1',
    });
    assert.equal(accA.sensitivity, 0.72);
    assert.equal(accA.crosshair.color, '#FF4655');
    assert.equal(accA.crosshair.size, 8);
    assert.equal(accA.graphicsQuality, 'low');

    // Second account must start cleanly from defaults rather than inheriting Alpha's legacy storage
    const accB = accountSettingsStore.loadInitialSettingsForAccount({
      userId: 'u_acc_bravo',
      name: 'Bravo',
      tag: 'JP2',
    });
    assert.equal(accB.sensitivity, 0.3);
    assert.equal(accB.crosshair.color, '#00F5D4');
    assert.equal(accB.graphicsQuality, 'auto');

    accountSettingsStore.saveLocalAccountSettings(
      { userId: 'u_acc_bravo', name: 'Bravo', tag: 'JP2' },
      { ...accB, sensitivity: 0.21, graphicsQuality: 'ultra' }
    );

    const reloadA = accountSettingsStore.loadLocalAccountSettings({ userId: 'u_acc_alpha' });
    const reloadB = accountSettingsStore.loadLocalAccountSettings({ userId: 'u_acc_bravo' });
    assert.equal(reloadA?.settings.sensitivity, 0.72);
    assert.equal(reloadA?.settings.graphicsQuality, 'low');
    assert.equal(reloadB?.settings.sensitivity, 0.21);
    assert.equal(reloadB?.settings.graphicsQuality, 'ultra');
  });
});
