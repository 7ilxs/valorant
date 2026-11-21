import type { AgentId, GameMode, MapId, Team, WeaponId } from './types';

export const CAREER_SCHEMA_VERSION = 1;
const DB_NAME = 'radiant_point_career_db';
const STORE_NAME = 'matches';
const LS_FALLBACK_KEY = 'radiant_point_career_matches_v1';
const MAX_STORED_MATCHES = 100;

export interface RoundHistoryEntry {
  round: number;
  winner: Team;
  reason: string;
}

export interface MatchHistoryRecord {
  schemaVersion: number;
  matchId: string;
  timestamp: number;
  mapId: MapId;
  mode: GameMode;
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

function openCareerDb(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') return Promise.resolve(null);
  return new Promise((resolve) => {
    try {
      const req = indexedDB.open(DB_NAME, CAREER_SCHEMA_VERSION);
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

function readLocalFallback(): MatchHistoryRecord[] {
  try {
    const raw = localStorage.getItem(LS_FALLBACK_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return (parsed as MatchHistoryRecord[]).filter(
      (r) => r && typeof r.matchId === 'string' && typeof r.timestamp === 'number'
    );
  } catch {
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

  const full: MatchHistoryRecord = {
    ...record,
    schemaVersion: CAREER_SCHEMA_VERSION,
    localOnly: true,
  };

  // Always mirror into localStorage fallback for fast resilient access
  const fallback = readLocalFallback();
  if (!fallback.some((m) => m.matchId === full.matchId)) {
    fallback.unshift(full);
    writeLocalFallback(fallback);
  }

  const db = await openCareerDb();
  if (!db) {
    return { saved: true };
  }

  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      const getReq = store.get(full.matchId);
      getReq.onsuccess = () => {
        if (!getReq.result) {
          store.put(full);
        }
      };
      tx.oncomplete = () => {
        db.close();
        window.dispatchEvent(new CustomEvent('rp-career-updated'));
        resolve({ saved: true });
      };
      tx.onerror = () => {
        db.close();
        resolve({ saved: false, error: 'ローカルDBへの保存に失敗しました' });
      };
    } catch {
      db.close();
      resolve({ saved: false, error: '戦績保存中に例外が発生しました' });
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
        for (const row of fallbackRows) merged.set(row.matchId, row);
        for (const row of dbRows) merged.set(row.matchId, row);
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
    const data = (await res.json()) as { records?: MatchHistoryRecord[] };
    return { records: Array.isArray(data.records) ? data.records : [] };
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
