import assert from 'node:assert/strict';
import { ChildProcess, spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { after, before, describe, it } from 'node:test';
import { RoundReplayRecorder } from '../src/game/replayRecorder.ts';

const TEST_PORT = 39421;
const BASE_URL = `http://127.0.0.1:${TEST_PORT}`;

const DATA_DIR = path.resolve(process.cwd(), '.data');
const CAREER_FILE = path.join(DATA_DIR, 'career_matches.json');
const SOCIAL_FILE = path.join(DATA_DIR, 'social.json');
const ACCOUNT_SETTINGS_FILE = path.join(DATA_DIR, 'account_settings.json');

let dataDirExistedBefore = false;
let careerBackup: string | null = null;
let socialBackup: string | null = null;
let accountSettingsBackup: string | null = null;
let serverProc: ChildProcess | null = null;

async function waitForServerReady(timeoutMs = 12000): Promise<void> {
  const startedAt = Date.now();
  while (Date.now() - startedAt < timeoutMs) {
    try {
      const res = await fetch(`${BASE_URL}/api/rooms`);
      if (res.ok) return;
    } catch {
      // retry until listening
    }
    await new Promise((r) => setTimeout(r, 150));
  }
  throw new Error(`Test server failed to start on ${BASE_URL} within ${timeoutMs}ms`);
}

describe('Round Replay Recorder Interpolation & Memory Bounds', () => {
  it('samples at 10Hz, retains max 5 rounds, and interpolates frames cleanly', () => {
    const rec = new RoundReplayRecorder();
    for (let r = 1; r <= 6; r++) {
      rec.startRound(r, [{ id: 'p1', name: 'Tester', team: 'attackers', agentId: 'jett', isBot: false }]);
      for (let step = 0; step < 6; step++) {
        rec.sampleTick(0.1, () => ({
          phase: 'combat',
          phaseTimer: 90 - step * 0.1,
          spikeState: 'carried',
          spikeX: step,
          spikeY: 0,
          spikeZ: 0,
          spikeSite: null,
          spikeFuseRemaining: 45,
          actors: [
            {
              id: 'p1',
              x: step * 2,
              y: 0,
              z: 0,
              yaw: 0,
              pitch: 0,
              hp: 100,
              shield: 50,
              alive: true,
              crouching: false,
              weaponId: 'vandal',
            },
          ],
        }));
      }
      rec.recordEvent('kill', 'Tester -> Bot', 'attackers');
    }
    rec.finalizeCurrentRoundIfValid();

    const rounds = rec.getRecordedRoundNumbers();
    assert.ok(rounds.length <= 5, `Expected bounded <= 5 rounds, got ${rounds.length}`);

    const latest = rec.getLatestPlayableRound();
    assert.ok(latest);
    const midFrame = RoundReplayRecorder.sampleInterpolatedFrame(latest!, 0.15);
    assert.ok(midFrame);
    assert.ok(midFrame!.actors[0].x >= 0 && midFrame!.actors[0].x <= 10);
  });
});

describe('Backend REST APIs (Rooms, Matchmaking, Social Profile Guard, Career & Leaderboard)', () => {
  before(async () => {
    dataDirExistedBefore = fs.existsSync(DATA_DIR);
    if (fs.existsSync(CAREER_FILE)) careerBackup = fs.readFileSync(CAREER_FILE, 'utf-8');
    if (fs.existsSync(SOCIAL_FILE)) socialBackup = fs.readFileSync(SOCIAL_FILE, 'utf-8');
    if (fs.existsSync(ACCOUNT_SETTINGS_FILE)) {
      accountSettingsBackup = fs.readFileSync(ACCOUNT_SETTINGS_FILE, 'utf-8');
    }

    serverProc = spawn(
      process.execPath,
      ['--import', 'tsx', 'server.ts'],
      {
        cwd: process.cwd(),
        env: { ...process.env, PORT: String(TEST_PORT), NODE_ENV: 'production' },
        stdio: 'ignore',
      }
    );
    await waitForServerReady();
  });

  after(async () => {
    if (serverProc && !serverProc.killed) {
      serverProc.kill('SIGTERM');
      await new Promise((r) => setTimeout(r, 250));
    }
    if (careerBackup !== null) fs.writeFileSync(CAREER_FILE, careerBackup, 'utf-8');
    else if (fs.existsSync(CAREER_FILE)) fs.unlinkSync(CAREER_FILE);

    if (socialBackup !== null) fs.writeFileSync(SOCIAL_FILE, socialBackup, 'utf-8');
    else if (fs.existsSync(SOCIAL_FILE)) fs.unlinkSync(SOCIAL_FILE);

    if (accountSettingsBackup !== null) {
      fs.writeFileSync(ACCOUNT_SETTINGS_FILE, accountSettingsBackup, 'utf-8');
    } else if (fs.existsSync(ACCOUNT_SETTINGS_FILE)) {
      fs.unlinkSync(ACCOUNT_SETTINGS_FILE);
    }

    if (!dataDirExistedBefore && fs.existsSync(DATA_DIR)) {
      try {
        if (fs.readdirSync(DATA_DIR).length === 0) fs.rmdirSync(DATA_DIR);
      } catch {
        // ignore if non-empty
      }
    }
  });

  it('creates custom rooms, supports quick matchmaking, and exposes sound/agent catalogs', async () => {
    const createRes = await fetch(`${BASE_URL}/api/rooms`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        roomId: 'TESTRM01',
        mode: 'tactical',
        fillBots: true,
        customConfig: { botDifficulty: 'radiant', maxRoundsToWin: 5 },
      }),
    });
    assert.equal(createRes.status, 200);
    const created = (await createRes.json()) as { room: { roomId: string; customConfig: { botDifficulty: string } } };
    assert.equal(created.room.roomId, 'TESTRM01');
    assert.equal(created.room.customConfig.botDifficulty, 'radiant');

    const quickRes = await fetch(`${BASE_URL}/api/matchmaking/quick`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ mode: 'tactical', fillBots: true }),
    });
    assert.equal(quickRes.status, 200);

    const listRes = await fetch(`${BASE_URL}/api/rooms`);
    assert.equal(listRes.status, 200);
    const listData = (await listRes.json()) as { rooms: Array<{ roomId: string }> };
    assert.ok(listData.rooms.some((r) => r.roomId === 'TESTRM01'));

    const skinsRes = await fetch(`${BASE_URL}/api/sketchfab-skins`);
    assert.equal(skinsRes.status, 200);
    const skinsData = (await skinsRes.json()) as { count: number };
    assert.equal(skinsData.count, 27);

    const soundsRes = await fetch(`${BASE_URL}/api/local-sounds`);
    assert.equal(soundsRes.status, 200);
    const soundsData = (await soundsRes.json()) as { files: Record<string, unknown> };
    assert.equal(typeof soundsData.files, 'object');
  });

  it('rejects duplicate UserID#Tag pairs with HTTP 409 while allowing differing tags or names', async () => {
    const uidA = `u_test_a_${Date.now()}`;
    const uidB = `u_test_b_${Date.now()}`;
    const uidC = `u_test_c_${Date.now()}`;

    const r1 = await fetch(`${BASE_URL}/api/social/profile`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ userId: uidA, name: 'TestVanguard', tag: 'QA01' }),
    });
    assert.equal(r1.status, 200);

    // Same name + SAME tag by another user -> 409 DUPLICATE_USER_TAG_PAIR
    const rDup = await fetch(`${BASE_URL}/api/social/profile`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ userId: uidB, name: 'TestVanguard', tag: 'QA01' }),
    });
    assert.equal(rDup.status, 409);

    // Same name + DIFFERENT tag -> 200 OK
    const rDiffTag = await fetch(`${BASE_URL}/api/social/profile`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ userId: uidB, name: 'TestVanguard', tag: 'QA02' }),
    });
    assert.equal(rDiffTag.status, 200);

    // Different name + SAME tag -> 200 OK
    const rDiffName = await fetch(`${BASE_URL}/api/social/profile`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ userId: uidC, name: 'OtherAgent', tag: 'QA01' }),
    });
    assert.equal(rDiffName.status, 200);
  });

  it('validates, deduplicates, and aggregates server career matches into leaderboard', async () => {
    const rejectPractice = await fetch(`${BASE_URL}/api/career/matches`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ matchId: 'p_err_1', mode: 'practice', timestamp: Date.now() }),
    });
    assert.equal(rejectPractice.status, 400);

    const uniqueId = `srv_match_${Date.now()}`;
    const payload = {
      matchId: uniqueId,
      timestamp: Date.now(),
      mapId: 'ascent',
      mode: 'tactical',
      userId: 'qa_tester_01',
      playerName: 'QATester',
      playerTag: 'QATester#0001',
      agentId: 'jett',
      playerTeam: 'attackers',
      result: 'victory',
      kills: 24,
      deaths: 10,
      assists: 5,
      shotsFired: 110,
      shotsHit: 50,
      headshots: 20,
      damageDealt: 3900,
      durationSec: 1150,
      attackersScore: 13,
      defendersScore: 7,
      weaponKills: { vandal: 20 },
      roundResults: [{ round: 1, winner: 'attackers', reason: 'elimination' }],
    };

    const save1 = await fetch(`${BASE_URL}/api/career/matches`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    assert.equal(save1.status, 200);
    const body1 = (await save1.json()) as { saved: boolean };
    assert.equal(body1.saved, true);

    const save2 = await fetch(`${BASE_URL}/api/career/matches`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    assert.equal(save2.status, 200);
    const body2 = (await save2.json()) as { saved: boolean };
    assert.equal(body2.saved, false);

    const lbRes = await fetch(`${BASE_URL}/api/career/leaderboard`);
    assert.equal(lbRes.status, 200);
    const lbData = (await lbRes.json()) as {
      entries: Array<{ playerName: string; kills: number }>;
    };
    assert.ok(lbData.entries.some((e) => e.playerName === 'QATester' && e.kills >= 24));

    // Extended Competitive career record fields must be preserved
    const compId = `srv_comp_${Date.now()}`;
    const compSave = await fetch(`${BASE_URL}/api/career/matches`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        ...payload,
        matchId: compId,
        queueType: 'competitive',
        isCompetitive: true,
        rrDelta: 24,
        rankAfterRr: 424,
        acs: 310,
        firstKills: 4,
        firstDeaths: 1,
        spikePlants: 2,
        spikeDefuses: 1,
        isMatchMvp: true,
      }),
    });
    assert.equal(compSave.status, 200);

    const historyRes = await fetch(`${BASE_URL}/api/career/matches?limit=20`);
    assert.equal(historyRes.status, 200);
    const historyData = (await historyRes.json()) as {
      records: Array<{
        matchId: string;
        queueType?: string;
        isCompetitive?: boolean;
        rrDelta?: number;
        acs?: number;
        isMatchMvp?: boolean;
      }>;
    };
    const savedComp = historyData.records.find((r) => r.matchId === compId);
    assert.ok(savedComp);
    assert.equal(savedComp!.queueType, 'competitive');
    assert.equal(savedComp!.isCompetitive, true);
    assert.equal(savedComp!.rrDelta, 24);
    assert.equal(savedComp!.acs, 310);
    assert.equal(savedComp!.isMatchMvp, true);

    // Quick matchmaking must separate Competitive and Swiftplay rooms
    const mmComp = await fetch(`${BASE_URL}/api/matchmaking/quick`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        mode: 'tactical',
        queueType: 'competitive',
        isCompetitive: true,
        fillBots: true,
      }),
    });
    assert.equal(mmComp.status, 200);
    const mmCompData = (await mmComp.json()) as {
      room: {
        roomId: string;
        queueType?: string;
        isCompetitive?: boolean;
        customConfig: { maxRoundsToWin: number; overtimeWinByTwo: boolean };
      };
    };
    assert.equal(mmCompData.room.queueType, 'competitive');
    assert.equal(mmCompData.room.isCompetitive, true);
    assert.equal(mmCompData.room.customConfig.maxRoundsToWin, 13);
    assert.equal(mmCompData.room.customConfig.overtimeWinByTwo, true);

    const mmSwift = await fetch(`${BASE_URL}/api/matchmaking/quick`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ mode: 'tactical', queueType: 'swiftplay', fillBots: true }),
    });
    assert.equal(mmSwift.status, 200);
    const mmSwiftData = (await mmSwift.json()) as {
      room: { roomId: string; queueType?: string; isCompetitive?: boolean };
    };
    assert.notEqual(mmSwiftData.room.roomId, mmCompData.room.roomId);
    assert.equal(mmSwiftData.room.queueType, 'swiftplay');
    assert.equal(mmSwiftData.room.isCompetitive, false);
  });

  it('persists, isolates, and sanitizes per-account settings (crosshair, graphics, sensitivity, keybinds) in DB', async () => {
    const uidA = `u_cfg_a_${Date.now()}`;
    const uidB = `u_cfg_b_${Date.now()}`;

    const badPut = await fetch(`${BASE_URL}/api/account/settings`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ userId: '', settings: {} }),
    });
    assert.equal(badPut.status, 400);

    const putA = await fetch(`${BASE_URL}/api/account/settings`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        userId: uidA,
        name: 'AlphaOne',
        tag: 'JP1',
        settings: {
          sensitivity: 0.48,
          graphicsQuality: 'low',
          graphicsPreset: 'competitive',
          shadowQuality: 'off',
          bloomEnabled: false,
          crosshair: { color: '#ff4655', size: 9, thickness: 3, gap: 1, centerDot: true },
          keybinds: { reload: 'KeyT' },
        },
      }),
    });
    assert.equal(putA.status, 200);

    const putB = await fetch(`${BASE_URL}/api/account/settings`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        userId: uidB,
        name: 'BravoTwo',
        tag: 'US9',
        settings: {
          sensitivity: 999,
          horizontalFov: 10,
          graphicsQuality: 'ultra',
          graphicsPreset: 'ultra',
          shadowQuality: 'high',
          bloomEnabled: true,
          crosshair: { color: 'invalid_color', size: 2, thickness: 1, gap: 4, centerDot: false },
          fpsLimit: 240,
        },
      }),
    });
    assert.equal(putB.status, 200);

    const getA = await fetch(`${BASE_URL}/api/account/settings?userId=${encodeURIComponent(uidA)}`);
    assert.equal(getA.status, 200);
    const bodyA = (await getA.json()) as {
      ok: boolean;
      found: boolean;
      record: {
        displayTag: string;
        settings: {
          sensitivity: number;
          graphicsQuality: string;
          graphicsPreset: string;
          shadowQuality: string;
          bloomEnabled: boolean;
          crosshair: { color: string; size: number; centerDot: boolean };
          keybinds: { reload: string };
        };
      };
    };
    assert.equal(bodyA.found, true);
    assert.equal(bodyA.record.displayTag, 'AlphaOne#JP1');
    assert.equal(bodyA.record.settings.sensitivity, 0.48);
    assert.equal(bodyA.record.settings.graphicsQuality, 'low');
    assert.equal(bodyA.record.settings.graphicsPreset, 'competitive');
    assert.equal(bodyA.record.settings.shadowQuality, 'off');
    assert.equal(bodyA.record.settings.bloomEnabled, false);
    assert.equal(bodyA.record.settings.crosshair.color, '#FF4655');
    assert.equal(bodyA.record.settings.crosshair.size, 9);
    assert.equal(bodyA.record.settings.crosshair.centerDot, true);
    assert.equal(bodyA.record.settings.keybinds.reload, 'KeyT');

    const getB = await fetch(`${BASE_URL}/api/account/settings?userId=${encodeURIComponent(uidB)}`);
    assert.equal(getB.status, 200);
    const bodyB = (await getB.json()) as typeof bodyA & {
      record: { settings: { horizontalFov: number; fpsLimit: number } };
    };
    assert.equal(bodyB.found, true);
    assert.equal(bodyB.record.displayTag, 'BravoTwo#US9');
    assert.equal(bodyB.record.settings.sensitivity, 5);
    assert.equal(bodyB.record.settings.horizontalFov, 70);
    assert.equal(bodyB.record.settings.graphicsQuality, 'ultra');
    assert.equal(bodyB.record.settings.bloomEnabled, true);
    assert.equal(bodyB.record.settings.crosshair.color, '#00F5D4');
    assert.equal(bodyB.record.settings.fpsLimit, 240);

    // Lookup by displayTag when switching/restoring from a fresh device userId
    const byTag = await fetch(
      `${BASE_URL}/api/account/settings?userId=u_new_device&displayTag=${encodeURIComponent('AlphaOne#JP1')}`
    );
    assert.equal(byTag.status, 200);
    const byTagData = (await byTag.json()) as typeof bodyA;
    assert.equal(byTagData.found, true);
    assert.equal(byTagData.record.settings.crosshair.color, '#FF4655');
  });
});

