import type { AbilityKey, AgentId, CombatReportEntry, GameMode, MapId, MatchQueueType, Team, WeaponId } from './types';

export const CAREER_SCHEMA_VERSION = 2;
const DB_NAME = 'radiant_point_career_db';
const STORE_NAME = 'matches';
const LS_FALLBACK_KEY = 'radiant_point_career_matches_v1';
const MAX_STORED_MATCHES = 100;

export interface RoundHistoryEventEntry {
  t?: number;
  kind: 'kill' | 'plant' | 'defuse' | 'roundEnd' | 'info';
  description: string;
}

export interface RoundHistoryEntry {
  round: number;
  winner: Team;
  reason: string;
  playerSide?: Team;
  attackersScore?: number;
  defendersScore?: number;
  playerKills?: number;
  playerDeaths?: number;
  playerDamage?: number;
  spikePlanted?: boolean;
  spikeDefused?: boolean;
  isAce?: boolean;
  isTeamAce?: boolean;
  isPerfect?: boolean;
  isClutch?: boolean;
  isThrifty?: boolean;
  isFlawless?: boolean;
  roundOutcome?: 'ACE' | 'TEAM_ACE' | 'PERFECT' | 'CLUTCH' | 'THRIFTY' | 'WON' | 'LOST';
  loadoutDiffCredits?: number;
  events?: RoundHistoryEventEntry[];
}

export interface MatchParticipantRecord {
  id: string;
  name: string;
  agentId: AgentId;
  team: Team;
  isPlayer: boolean;
  isBot?: boolean;
  kills: number;
  deaths: number;
  assists: number;
  acs: number;
  damageDealt: number;
  firstKills?: number;
  spikePlants?: number;
  spikeDefuses?: number;
  pingMs?: number | null;
}

export interface MatchHistoryRecord {
  schemaVersion: number;
  matchId: string;
  timestamp: number;
  mapId: MapId;
  mode: GameMode;
  queueType?: MatchQueueType;
  isCompetitive?: boolean;
  rrDelta?: number;
  rankAfterRr?: number;
  isCustom?: boolean;
  isMultiplayer?: boolean;
  localOnly?: boolean;
  roomId?: string;
  userId?: string;
  playerName?: string;
  playerTag?: string;
  agentId: AgentId;
  playerTeam: Team;
  result: 'victory' | 'defeat' | 'draw';
  kills: number;
  deaths: number;
  assists: number;
  shotsFired: number;
  shotsHit: number;
  headshots: number;
  damageDealt: number;
  durationSec: number;
  attackersScore: number;
  defendersScore: number;
  weaponKills: Partial<Record<WeaponId | 'ability' | 'spike', number>>;
  roundResults: RoundHistoryEntry[];
  // Phase 4 v2 extended fields (all optional for full backward-compatibility with v1)
  acs?: number;
  firstKills?: number;
  firstDeaths?: number;
  spikePlants?: number;
  spikeDefuses?: number;
  isMatchMvp?: boolean;
  isTeamMvp?: boolean;
  hitZones?: { head: number; body: number; leg: number };
  abilityUsage?: Partial<Record<AbilityKey, number>>;
  participants?: MatchParticipantRecord[];
  combatReport?: CombatReportEntry[];
  syncedToServer?: boolean;
}

export interface LeaderboardEntry {
  rank: number;
  playerKey: string;
  playerName: string;
  playerTag?: string;
  matches: number;
  wins: number;
  losses: number;
  draws: number;
  winRatePct: number;
  kills: number;
  deaths: number;
  assists: number;
  kdRatio: number;
  headshotPct: number;
  avgDamage: number;
  topAgentId: AgentId;
  lastPlayedAt: number;
}

export interface CareerSummaryStats {
  totalMatches: number;
  wins: number;
  losses: number;
  draws: number;
  winRatePct: number;
  totalKills: number;
  totalDeaths: number;
  totalAssists: number;
  kdRatio: number;
  avgHeadshotPct: number;
  avgAccuracyPct: number;
  totalDamage: number;
  agentUsage: Array<{ agentId: AgentId; matches: number; wins: number; kills: number }>;
  weaponUsage: Array<{ weaponId: string; kills: number }>;
}

export interface AggregatedCareerStats {
  totalMatches: number;
  wins: number;
  losses: number;
  draws: number;
  winRatePct: number;
  totalKills: number;
  totalDeaths: number;
  totalAssists: number;
  kdRatio: number;
  kdaRatio: number;
  totalShotsFired: number;
  totalShotsHit: number;
  totalHeadshots: number;
  accuracyPct: number;
  headshotPct: number;
  totalDamageDealt: number;
  avgDamagePerMatch: number;
  avgAcs: number;
  totalFirstKills: number;
  totalFirstDeaths: number;
  totalSpikePlants: number;
  totalSpikeDefuses: number;
  totalDurationSec: number;
  favoriteAgent: AgentId | null;
  favoriteWeapon: string | null;
  agentBreakdown: Record<
    string,
    { matches: number; wins: number; kills: number; deaths: number; assists: number }
  >;
  weaponBreakdown: Record<string, number>;
}

function openCareerDb(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') return Promise.resolve(null);
  return new Promise((resolve) => {
    try {
      const req = indexedDB.open(DB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          const store = db.createObjectStore(STORE_NAME, { keyPath: 'matchId' });
          store.createIndex('timestamp', 'timestamp', { unique: false });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

function normalizeRecord(raw: MatchHistoryRecord): MatchHistoryRecord {
  const rounds = Math.max(
    1,
    Array.isArray(raw.roundResults) && raw.roundResults.length > 0
      ? raw.roundResults.length
      : (raw.attackersScore || 0) + (raw.defendersScore || 0) || 1
  );
  const computedAcs =
    typeof raw.acs === 'number' && Number.isFinite(raw.acs)
      ? raw.acs
      : Math.round(
          ((raw.kills || 0) * 185 + (raw.assists || 0) * 55 + (raw.damageDealt || 0)) / rounds
        );
  return {
    ...raw,
    schemaVersion: CAREER_SCHEMA_VERSION,
    acs: computedAcs,
    weaponKills: raw.weaponKills && typeof raw.weaponKills === 'object' ? raw.weaponKills : {},
    roundResults: Array.isArray(raw.roundResults) ? raw.roundResults : [],
  };
}

function readLocalFallback(): MatchHistoryRecord[] {
  try {
    const raw = localStorage.getItem(LS_FALLBACK_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return (parsed as MatchHistoryRecord[])
      .filter((r) => r && typeof r.matchId === 'string' && typeof r.timestamp === 'number')
      .map((r) => normalizeRecord(r));
  } catch {
    try {
      localStorage.removeItem(LS_FALLBACK_KEY);
    } catch {
      // ignore
    }
    return [];
  }
}

function writeLocalFallback(records: MatchHistoryRecord[]): void {
  try {
    const trimmed = records
      .sort((a, b) => b.timestamp - a.timestamp)
      .slice(0, MAX_STORED_MATCHES);
    localStorage.setItem(LS_FALLBACK_KEY, JSON.stringify(trimmed));
  } catch {
    // ignore quota errors
  }
}

const savedMatchIdsInSession = new Set<string>();

/**
 * Persists a completed match record into IndexedDB (with localStorage fallback).
 * Deduplicates by `matchId` so the same match can NEVER be double-saved.
 */
export async function saveMatchHistoryRecord(
  record: Omit<MatchHistoryRecord, 'schemaVersion' | 'localOnly'>
): Promise<{ saved: boolean; error?: string }> {
  if (!record.matchId || savedMatchIdsInSession.has(record.matchId)) {
    return { saved: false };
  }
  savedMatchIdsInSession.add(record.matchId);

  const full: MatchHistoryRecord = normalizeRecord({
    ...record,
    schemaVersion: CAREER_SCHEMA_VERSION,
    localOnly: true,
  });

  // Always mirror into localStorage fallback for fast resilient access
  const fallback = readLocalFallback().filter((m) => m.matchId !== full.matchId);
  fallback.unshift(full);
  writeLocalFallback(fallback);

  const emitCareerUpdated = () => {
    if (typeof window !== 'undefined' && typeof CustomEvent !== 'undefined') {
      window.dispatchEvent(new CustomEvent('rp-career-updated'));
    }
  };
  emitCareerUpdated();

  const db = await openCareerDb();
  if (!db) {
    return { saved: true };
  }

  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      store.put(full);
      tx.oncomplete = () => {
        db.close();
        emitCareerUpdated();
        resolve({ saved: true });
      };
      tx.onerror = () => {
        db.close();
        resolve({ saved: true });
      };
    } catch {
      db.close();
      resolve({ saved: true });
    }
  });
}

export async function loadMatchHistoryRecords(): Promise<{
  records: MatchHistoryRecord[];
  error?: string;
}> {
  const db = await openCareerDb();
  if (!db) {
    const ls = readLocalFallback().sort((a, b) => b.timestamp - a.timestamp);
    return { records: ls };
  }

  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const req = store.getAll();
      req.onsuccess = () => {
        const dbRows = (req.result || []) as MatchHistoryRecord[];
        const fallbackRows = readLocalFallback();
        const merged = new Map<string, MatchHistoryRecord>();
        for (const row of fallbackRows) merged.set(row.matchId, normalizeRecord(row));
        for (const row of dbRows) {
          if (row && typeof row.matchId === 'string') {
            merged.set(row.matchId, normalizeRecord(row));
          }
        }
        const sorted = Array.from(merged.values())
          .sort((a, b) => b.timestamp - a.timestamp)
          .slice(0, MAX_STORED_MATCHES);
        db.close();
        resolve({ records: sorted });
      };
      req.onerror = () => {
        db.close();
        resolve({
          records: readLocalFallback().sort((a, b) => b.timestamp - a.timestamp),
          error: 'IndexedDBからの読み込みに失敗したためバックアップを表示しています',
        });
      };
    } catch {
      db.close();
      resolve({
        records: readLocalFallback().sort((a, b) => b.timestamp - a.timestamp),
        error: '戦績データの取得に失敗しました',
      });
    }
  });
}

export async function clearAllMatchHistory(): Promise<void> {
  savedMatchIdsInSession.clear();
  try {
    localStorage.removeItem(LS_FALLBACK_KEY);
  } catch {
    // ignore
  }
  const db = await openCareerDb();
  if (!db) return;
  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).clear();
      tx.oncomplete = () => {
        db.close();
        window.dispatchEvent(new CustomEvent('rp-career-updated'));
        resolve();
      };
      tx.onerror = () => {
        db.close();
        resolve();
      };
    } catch {
      db.close();
      resolve();
    }
  });
}

export const clearLocalCareerHistory = clearAllMatchHistory;

export function computeCareerSummary(records: MatchHistoryRecord[]): CareerSummaryStats {
  let wins = 0;
  let losses = 0;
  let draws = 0;
  let totalKills = 0;
  let totalDeaths = 0;
  let totalAssists = 0;
  let totalShots = 0;
  let totalHits = 0;
  let totalHeadshots = 0;
  let totalDamage = 0;

  const agentMap = new Map<AgentId, { matches: number; wins: number; kills: number }>();
  const weaponMap = new Map<string, number>();

  for (const r of records) {
    if (r.result === 'victory') wins++;
    else if (r.result === 'defeat') losses++;
    else draws++;

    totalKills += r.kills;
    totalDeaths += r.deaths;
    totalAssists += r.assists;
    totalShots += r.shotsFired;
    totalHits += r.shotsHit;
    totalHeadshots += r.headshots;
    totalDamage += r.damageDealt;

    const ag = agentMap.get(r.agentId) || { matches: 0, wins: 0, kills: 0 };
    ag.matches++;
    if (r.result === 'victory') ag.wins++;
    ag.kills += r.kills;
    agentMap.set(r.agentId, ag);

    if (r.weaponKills) {
      for (const [wId, count] of Object.entries(r.weaponKills)) {
        if (typeof count === 'number' && count > 0) {
          weaponMap.set(wId, (weaponMap.get(wId) || 0) + count);
        }
      }
    }
  }

  const totalMatches = records.length;
  const winRatePct = totalMatches > 0 ? Math.round((wins / totalMatches) * 1000) / 10 : 0;
  const kdRatio =
    totalDeaths > 0
      ? Math.round((totalKills / totalDeaths) * 100) / 100
      : Math.round(totalKills * 100) / 100;
  const avgHeadshotPct =
    totalHits > 0 ? Math.round((totalHeadshots / totalHits) * 1000) / 10 : 0;
  const avgAccuracyPct =
    totalShots > 0 ? Math.round((totalHits / totalShots) * 1000) / 10 : 0;

  const agentUsage = Array.from(agentMap.entries())
    .map(([agentId, v]) => ({ agentId, ...v }))
    .sort((a, b) => b.matches - a.matches || b.kills - a.kills);

  const weaponUsage = Array.from(weaponMap.entries())
    .map(([weaponId, kills]) => ({ weaponId, kills }))
    .sort((a, b) => b.kills - a.kills);

  return {
    totalMatches,
    wins,
    losses,
    draws,
    winRatePct,
    totalKills,
    totalDeaths,
    totalAssists,
    kdRatio,
    avgHeadshotPct,
    avgAccuracyPct,
    totalDamage,
    agentUsage,
    weaponUsage,
  };
}

export function computeAggregatedStats(records: MatchHistoryRecord[]): AggregatedCareerStats {
  let wins = 0;
  let losses = 0;
  let draws = 0;
  let totalKills = 0;
  let totalDeaths = 0;
  let totalAssists = 0;
  let totalShotsFired = 0;
  let totalShotsHit = 0;
  let totalHeadshots = 0;
  let totalDamageDealt = 0;
  let totalAcsSum = 0;
  let totalFirstKills = 0;
  let totalFirstDeaths = 0;
  let totalSpikePlants = 0;
  let totalSpikeDefuses = 0;
  let totalDurationSec = 0;

  const agentBreakdown: AggregatedCareerStats['agentBreakdown'] = {};
  const weaponBreakdown: Record<string, number> = {};

  for (const r of records) {
    if (r.result === 'victory') wins += 1;
    else if (r.result === 'defeat') losses += 1;
    else draws += 1;

    totalKills += r.kills || 0;
    totalDeaths += r.deaths || 0;
    totalAssists += r.assists || 0;
    totalShotsFired += r.shotsFired || 0;
    totalShotsHit += r.shotsHit || 0;
    totalHeadshots += r.headshots || 0;
    totalDamageDealt += r.damageDealt || 0;
    totalAcsSum += r.acs || 0;
    totalFirstKills += r.firstKills || 0;
    totalFirstDeaths += r.firstDeaths || 0;
    totalSpikePlants += r.spikePlants || 0;
    totalSpikeDefuses += r.spikeDefuses || 0;
    totalDurationSec += r.durationSec || 0;

    const aKey = r.agentId || 'jett';
    if (!agentBreakdown[aKey]) {
      agentBreakdown[aKey] = { matches: 0, wins: 0, kills: 0, deaths: 0, assists: 0 };
    }
    agentBreakdown[aKey].matches += 1;
    if (r.result === 'victory') agentBreakdown[aKey].wins += 1;
    agentBreakdown[aKey].kills += r.kills || 0;
    agentBreakdown[aKey].deaths += r.deaths || 0;
    agentBreakdown[aKey].assists += r.assists || 0;

    if (r.weaponKills) {
      for (const [wKey, cnt] of Object.entries(r.weaponKills)) {
        if (typeof cnt === 'number' && cnt > 0) {
          weaponBreakdown[wKey] = (weaponBreakdown[wKey] || 0) + cnt;
        }
      }
    }
  }

  const totalMatches = records.length;
  const winRatePct = totalMatches > 0 ? Math.round((wins / totalMatches) * 100) : 0;
  const kdRatio = totalDeaths > 0 ? Number((totalKills / totalDeaths).toFixed(2)) : totalKills;
  const kdaRatio =
    totalDeaths > 0
      ? Number(((totalKills + totalAssists) / totalDeaths).toFixed(2))
      : totalKills + totalAssists;
  const accuracyPct =
    totalShotsFired > 0 ? Math.round((totalShotsHit / totalShotsFired) * 100) : 0;
  const headshotPct =
    totalShotsHit > 0 ? Math.round((totalHeadshots / totalShotsHit) * 100) : 0;
  const avgDamagePerMatch = totalMatches > 0 ? Math.round(totalDamageDealt / totalMatches) : 0;
  const avgAcs = totalMatches > 0 ? Math.round(totalAcsSum / totalMatches) : 0;

  let favoriteAgent: AgentId | null = null;
  let bestAgentCount = 0;
  for (const [aId, stat] of Object.entries(agentBreakdown)) {
    if (stat.matches > bestAgentCount) {
      bestAgentCount = stat.matches;
      favoriteAgent = aId as AgentId;
    }
  }

  let favoriteWeapon: string | null = null;
  let bestWeaponKills = 0;
  for (const [wId, kills] of Object.entries(weaponBreakdown)) {
    if (kills > bestWeaponKills) {
      bestWeaponKills = kills;
      favoriteWeapon = wId;
    }
  }

  return {
    totalMatches,
    wins,
    losses,
    draws,
    winRatePct,
    totalKills,
    totalDeaths,
    totalAssists,
    kdRatio,
    kdaRatio,
    totalShotsFired,
    totalShotsHit,
    totalHeadshots,
    accuracyPct,
    headshotPct,
    totalDamageDealt,
    avgDamagePerMatch,
    avgAcs,
    totalFirstKills,
    totalFirstDeaths,
    totalSpikePlants,
    totalSpikeDefuses,
    totalDurationSec,
    favoriteAgent,
    favoriteWeapon,
    agentBreakdown,
    weaponBreakdown,
  };
}

// =============================================================================
// Server-Side Online Match History & Leaderboard REST API (reuses MatchHistoryRecord DTO)
// =============================================================================

export async function uploadMatchHistoryRecord(
  record: Omit<MatchHistoryRecord, 'schemaVersion' | 'localOnly'>
): Promise<{ ok: boolean; saved?: boolean; error?: string }> {
  try {
    const dto: MatchHistoryRecord = {
      ...record,
      schemaVersion: CAREER_SCHEMA_VERSION,
      localOnly: false,
    };
    const res = await fetch('/api/career/matches', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(dto),
    });
    if (!res.ok) {
      return { ok: false, error: `HTTP ${res.status}` };
    }
    const ct = res.headers.get('content-type') || '';
    if (!ct.includes('application/json')) {
      return { ok: false, error: 'サーバーAPIが利用できません' };
    }
    const data = (await res.json()) as { ok?: boolean; saved?: boolean };
    return { ok: Boolean(data.ok), saved: Boolean(data.saved) };
  } catch {
    return { ok: false, error: 'サーバーへ戦績を送信できませんでした' };
  }
}

export async function fetchOnlineMatchHistory(params?: {
  userId?: string;
  limit?: number;
}): Promise<{ records: MatchHistoryRecord[]; error?: string }> {
  try {
    const qs = new URLSearchParams();
    if (params?.userId) qs.set('userId', params.userId);
    if (params?.limit) qs.set('limit', String(params.limit));
    const url = `/api/career/matches${qs.toString() ? `?${qs.toString()}` : ''}`;
    const res = await fetch(url);
    if (!res.ok) {
      return { records: [], error: `オンライン戦績の取得に失敗しました (HTTP ${res.status})` };
    }
    const ct = res.headers.get('content-type') || '';
    if (!ct.includes('application/json')) {
      return { records: [], error: '静的ホスティング環境のためサーバー戦績は利用できません' };
    }
    const data = (await res.json()) as { records?: MatchHistoryRecord[] };
    return {
      records: Array.isArray(data.records)
        ? data.records.map((r) => normalizeRecord(r))
        : [],
    };
  } catch {
    return { records: [], error: 'サーバーからオンライン戦績を取得できませんでした' };
  }
}

export async function fetchOnlineLeaderboard(): Promise<{
  entries: LeaderboardEntry[];
  totalMatches: number;
  error?: string;
}> {
  try {
    const res = await fetch('/api/career/leaderboard');
    if (!res.ok) {
      return {
        entries: [],
        totalMatches: 0,
        error: `リーダーボードの取得に失敗しました (HTTP ${res.status})`,
      };
    }
    const ct = res.headers.get('content-type') || '';
    if (!ct.includes('application/json')) {
      return {
        entries: [],
        totalMatches: 0,
        error: '静的ホスティング環境のためリーダーボードAPIは利用できません',
      };
    }
    const data = (await res.json()) as {
      entries?: LeaderboardEntry[];
      totalMatches?: number;
    };
    return {
      entries: Array.isArray(data.entries) ? data.entries : [],
      totalMatches: typeof data.totalMatches === 'number' ? data.totalMatches : 0,
    };
  } catch {
    return {
      entries: [],
      totalMatches: 0,
      error: 'サーバーからリーダーボードを取得できませんでした',
    };
  }
}
