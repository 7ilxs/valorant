import React, { useEffect, useMemo, useState } from 'react';
import {
  MatchHistoryRecord,
  MatchParticipantRecord,
  RoundHistoryEntry,
} from '../game/careerStore';
import { AGENTS, WEAPONS } from '../game/constants';
import { MAPS_DATA } from '../game/mapsData';
import {
  getRankInfoFromRr,
  ProgressionState,
  RANK_TIERS,
} from '../game/progressionStore';
import {
  isRankedQueueType,
  type AbilityKey,
  type MatchQueueType,
  type WeaponId,
} from '../game/types';
import { OfficialAgentImg, RankBadgeIcon } from './ValorantArt';
import { audioEngine } from '../game/audio';

export type MatchDetailTab = 'overview' | 'scoreboard' | 'timeline' | 'performance';

type ScoreboardSortKey =
  | 'acs'
  | 'kills'
  | 'econ'
  | 'firstKills'
  | 'spikePlants'
  | 'spikeDefuses';

export interface CareerMatchDetailViewProps {
  record: MatchHistoryRecord;
  playerName: string;
  progression: ProgressionState;
  onBack: () => void;
}

export function resolveMatchQueueType(rec: MatchHistoryRecord): MatchQueueType {
  if (rec.queueType) return rec.queueType;
  if (rec.isCustom) return 'custom';
  if (rec.isCompetitive) return 'competitive';
  if (rec.mode === 'deathmatch') return 'deathmatch';
  if (rec.mode === 'practice') return 'practice';
  if (Math.max(rec.attackersScore, rec.defendersScore) >= 13) return 'unrated';
  return 'swiftplay';
}

export function getQueueLabelJa(queueType: MatchQueueType): string {
  switch (queueType) {
    case 'competitive':
      return 'コンペティティブ';
    case 'swift_competitive':
      return 'スイフトコンペティティブ';
    case 'unrated':
      return 'アンレート';
    case 'swiftplay':
      return 'スイフトプレイ';
    case 'deathmatch':
      return 'デスマッチ';
    case 'custom':
      return 'カスタムゲーム';
    case 'practice':
      return 'プラクティス';
    default:
      return 'スタンダード';
  }
}

function formatDateYmd(ts: number): string {
  const d = new Date(ts);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}/${m}/${day}`;
}

function formatDurationMmSs(sec: number): string {
  const safe = Math.max(0, Math.floor(sec || 0));
  const m = Math.floor(safe / 60);
  const s = safe % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

function computeEconRating(p: MatchParticipantRecord, totalRounds: number): number {
  const rounds = Math.max(1, totalRounds);
  const dmg = typeof p.damageDealt === 'number' && p.damageDealt > 0 ? p.damageDealt : p.kills * 142;
  const raw = Math.round(dmg / (rounds * 2.55) + p.kills * 1.15 + p.assists * 0.45 - p.deaths * 0.55);
  return Math.max(6, Math.min(180, raw));
}

function resolveParticipantRankTier(
  p: MatchParticipantRecord,
  baseRr: number,
  isPlaced: boolean,
  seedIdx: number
) {
  if (p.isPlayer) {
    return getRankInfoFromRr(baseRr, isPlaced).tier;
  }
  const placedTiers = RANK_TIERS.filter((t) => t.id !== 'unranked');
  if (placedTiers.length === 0) return getRankInfoFromRr(baseRr, isPlaced).tier;
  const baseTier = getRankInfoFromRr(baseRr, isPlaced).tier;
  const baseIdx = Math.max(
    3,
    placedTiers.findIndex((t) => t.id === baseTier.id)
  );
  // Deterministic offset (-2..+2) around lobby MMR based on player id & ACS
  let hash = seedIdx * 31;
  for (let i = 0; i < p.id.length; i++) {
    hash = (hash * 33 + p.id.charCodeAt(i)) % 997;
  }
  const offset = (hash % 5) - 2;
  const tierIdx = Math.max(0, Math.min(placedTiers.length - 1, baseIdx + offset));
  return placedTiers[tierIdx];
}

function translateRoundReasonJa(reason: string): string {
  const r = (reason || '').toLowerCase();
  if (r.includes('defus')) return 'スパイク解除';
  if (r.includes('detonat') || r.includes('explod')) return 'スパイク起爆';
  if (r.includes('time') || r.includes('expired')) return '時間切れ';
  if (r.includes('elim') || r.includes('kill') || r.includes('wiped')) return '全滅';
  return reason || 'ラウンド終了';
}

function getRoundOutcomeBadgeJa(
  entry: RoundHistoryEntry
): { label: string; colorClass: string } | null {
  if (entry.roundOutcome === 'ACE' || entry.isAce) {
    return { label: 'エース', colorClass: 'text-[#f3d26b]' };
  }
  if (entry.roundOutcome === 'TEAM_ACE' || entry.isTeamAce) {
    return { label: 'チームエース', colorClass: 'text-[#f3d26b]' };
  }
  if (entry.roundOutcome === 'CLUTCH' || entry.isClutch) {
    return { label: 'クラッチ', colorClass: 'text-[#1ce7ba]' };
  }
  if (entry.roundOutcome === 'PERFECT' || entry.isPerfect || entry.isFlawless) {
    return { label: 'パーフェクト', colorClass: 'text-[#67ecd0]' };
  }
  if (entry.roundOutcome === 'THRIFTY' || entry.isThrifty) {
    return { label: 'スリフティ', colorClass: 'text-[#7dd3fc]' };
  }
  return null;
}

const ABILITY_KEY_LABELS: Record<AbilityKey, string> = {
  C: 'アビリティ C',
  Q: 'アビリティ Q',
  E: 'シグネチャー E',
  X: 'アルティメット X',
};

export const CareerMatchDetailView: React.FC<CareerMatchDetailViewProps> = ({
  record,
  playerName,
  progression,
  onBack,
}) => {
  const [activeTab, setActiveTab] = useState<MatchDetailTab>('scoreboard');
  const [sortKey, setSortKey] = useState<ScoreboardSortKey>('acs');
  const [sortDir, setSortDir] = useState<'desc' | 'asc'>('desc');
  const [groupByTeam, setGroupByTeam] = useState(false);
  const [selectedRoundNum, setSelectedRoundNum] = useState<number | null>(null);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        audioEngine.playUiClick(false);
        onBack();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onBack]);

  const mapInfo = MAPS_DATA[record.mapId] || MAPS_DATA.ascent;
  const queueType = resolveMatchQueueType(record);
  const queueLabel = getQueueLabelJa(queueType);
  const isRanked = isRankedQueueType(queueType);
  const isWin = record.result === 'victory';
  const isDefeat = record.result === 'defeat';
  const isDeathmatch = record.mode === 'deathmatch';

  const myScore =
    record.playerTeam === 'attackers' ? record.attackersScore : record.defendersScore;
  const enemyScore =
    record.playerTeam === 'attackers' ? record.defendersScore : record.attackersScore;

  const totalRounds = Math.max(
    1,
    record.roundResults.length || record.attackersScore + record.defendersScore || 1
  );

  const matchBaseRr =
    typeof record.rankAfterRr === 'number' ? record.rankAfterRr : progression.totalRr;
  const isPlacedForMatch = isRanked || Boolean(progression.isRankedPlaced);

  const scoreboardData = useMemo(() => {
    const raw = record.participants;
    const hasFullRoster = Array.isArray(raw) && raw.length > 0;
    const baseRows: MatchParticipantRecord[] = hasFullRoster
      ? raw
      : [
          {
            id: 'local_player_fallback',
            name: record.playerName || playerName || 'AGENT-01',
            agentId: record.agentId,
            team: record.playerTeam,
            isPlayer: true,
            kills: record.kills,
            deaths: record.deaths,
            assists: record.assists,
            acs: record.acs ?? Math.round((record.kills * 185 + record.damageDealt) / totalRounds),
            damageDealt: record.damageDealt ?? record.kills * 145,
            firstKills: record.firstKills ?? 0,
            spikePlants: record.spikePlants ?? 0,
            spikeDefuses: record.spikeDefuses ?? 0,
          },
        ];

    const enriched = baseRows.map((p, idx) => {
      const acs = p.acs ?? Math.round((p.kills * 185 + p.assists * 50 + (p.damageDealt || 0)) / totalRounds);
      const econ = computeEconRating(p, totalRounds);
      const rankTier = resolveParticipantRankTier(p, matchBaseRr, isPlacedForMatch, idx);
      return {
        ...p,
        acs,
        econ,
        rankTier,
        isAlly: p.team === record.playerTeam,
      };
    });

    const getMetric = (row: (typeof enriched)[number]): number => {
      switch (sortKey) {
        case 'acs':
          return row.acs;
        case 'kills':
          return row.kills;
        case 'econ':
          return row.econ;
        case 'firstKills':
          return row.firstKills ?? 0;
        case 'spikePlants':
          return row.spikePlants ?? 0;
        case 'spikeDefuses':
          return row.spikeDefuses ?? 0;
      }
    };

    const comparator = (a: (typeof enriched)[number], b: (typeof enriched)[number]) => {
      const diff = getMetric(a) - getMetric(b);
      if (diff !== 0) return sortDir === 'desc' ? -diff : diff;
      return b.acs - a.acs || b.kills - a.kills || a.deaths - b.deaths;
    };

    const byAcsDesc = [...enriched].sort(
      (a, b) => b.acs - a.acs || b.kills - a.kills || a.deaths - b.deaths
    );
    const matchMvp = byAcsDesc[0] ?? null;
    const allyMvp = byAcsDesc.find((r) => r.isAlly) ?? null;

    let rows = [...enriched].sort(comparator);
    if (groupByTeam) {
      const allies = enriched.filter((r) => r.isAlly).sort(comparator);
      const enemies = enriched.filter((r) => !r.isAlly).sort(comparator);
      rows = [...allies, ...enemies];
    }

    return { rows, hasFullRoster, matchMvp, allyMvp };
  }, [
    record,
    playerName,
    totalRounds,
    matchBaseRr,
    isPlacedForMatch,
    sortKey,
    sortDir,
    groupByTeam,
  ]);

  const handleSortClick = (key: ScoreboardSortKey) => {
    audioEngine.playUiClick(true);
    if (sortKey === key) {
      setSortDir((prev) => (prev === 'desc' ? 'asc' : 'desc'));
    } else {
      setSortKey(key);
      setSortDir('desc');
    }
  };

  const accuracyPct =
    record.shotsFired > 0 ? Math.round((record.shotsHit / record.shotsFired) * 100) : 0;
  const hsCount = record.hitZones?.head ?? record.headshots ?? 0;
  const bodyCount = record.hitZones?.body ?? Math.max(0, record.shotsHit - hsCount);
  const legCount = record.hitZones?.leg ?? 0;
  const totalHitsForZones = Math.max(1, hsCount + bodyCount + legCount);
  const hsPct = record.shotsHit > 0 ? Math.round((hsCount / totalHitsForZones) * 100) : 0;
  const bodyPct = record.shotsHit > 0 ? Math.round((bodyCount / totalHitsForZones) * 100) : 0;
  const legPct = Math.max(0, 100 - hsPct - bodyPct);

  const sortedWeapons = useMemo(() => {
    return Object.entries(record.weaponKills || {})
      .filter(([, count]) => typeof count === 'number' && count > 0)
      .sort((a, b) => (b[1] || 0) - (a[1] || 0));
  }, [record.weaponKills]);

  const outcomeTitleJa = isDeathmatch
    ? isWin
      ? '1位'
      : '終了'
    : isWin
      ? '勝利'
      : isDefeat
        ? '敗北'
        : '引き分け';

  const activeRoundEntry = useMemo(() => {
    if (record.roundResults.length === 0) return null;
    if (selectedRoundNum !== null) {
      return record.roundResults.find((r) => r.round === selectedRoundNum) ?? record.roundResults[0];
    }
    return record.roundResults[0];
  }, [record.roundResults, selectedRoundNum]);

  const headerGlow = isWin
    ? 'radial-gradient(ellipse 68% 42% at 50% 0%, rgba(20, 138, 128, 0.34) 0%, rgba(14, 29, 41, 0.96) 52%, #0c1722 100%)'
    : isDefeat
      ? 'radial-gradient(ellipse 68% 42% at 50% 0%, rgba(145, 38, 56, 0.32) 0%, rgba(18, 24, 35, 0.96) 52%, #0c151f 100%)'
      : 'radial-gradient(ellipse 68% 42% at 50% 0%, rgba(62, 86, 108, 0.32) 0%, rgba(15, 25, 36, 0.96) 52%, #0c1620 100%)';

  const DETAIL_TABS: Array<{ id: MatchDetailTab; label: string }> = [
    { id: 'overview', label: '概要' },
    { id: 'scoreboard', label: 'スコアボード' },
    { id: 'timeline', label: 'タイムライン' },
    { id: 'performance', label: '戦績' },
  ];

  const renderSortArrow = (key: ScoreboardSortKey) => {
    if (sortKey !== key) return null;
    return (
      <span className="ml-1 text-[9px] text-[#1ce7ba]">{sortDir === 'desc' ? '▼' : '▲'}</span>
    );
  };

  return (
    <div
      className="rp-screen-enter relative flex h-full w-full flex-col overflow-hidden text-[#ece8e1]"
      style={{ background: headerGlow }}
    >
      {/* Subtle architectural diagonal grid lines */}
      <div
        className="pointer-events-none absolute inset-0 opacity-20"
        style={{
          backgroundImage:
            'linear-gradient(125deg, transparent 48%, rgba(120, 195, 215, 0.1) 49%, transparent 50%), linear-gradient(35deg, transparent 46%, rgba(120, 195, 215, 0.06) 47%, transparent 48%)',
          backgroundSize: '460px 460px',
        }}
      />

      <div className="relative z-10 mx-auto flex min-h-0 w-full max-w-[1380px] flex-1 flex-col px-4 pb-5 pt-4 sm:px-8">
        {/* TOP HEADER: Left Metadata + Center Giant Score & Sub-Tabs */}
        <div className="relative shrink-0">
          {/* Left Metadata Block matching Reference Image 2 */}
          <div className="mb-3 flex flex-wrap items-start justify-between gap-3 md:mb-0">
            <div className="flex flex-col text-left leading-snug md:absolute md:left-0 md:top-0">
              <div className="font-mono text-[11px] text-white/60 tabular-nums">
                {formatDateYmd(record.timestamp)}
              </div>
              <div className="text-[11px] font-medium text-white/75">{queueLabel}</div>
              <div className="mt-0.5 text-[11px] font-semibold text-white/95">
                マップ - {mapInfo.nameJa}{' '}
                <span className="mx-1 text-white/40">//</span>
                <span className="font-mono text-white/70 tabular-nums">
                  {formatDurationMmSs(record.durationSec)}
                </span>
              </div>

              <button
                type="button"
                onClick={() => {
                  audioEngine.playUiClick(false);
                  onBack();
                }}
                className="mt-3 inline-flex w-fit cursor-pointer items-center gap-1.5 border border-white/25 bg-[#12202d]/80 px-3 py-1.5 text-[11px] font-bold tracking-wider text-white/90 transition-colors hover:border-[#1ce7ba] hover:bg-[#16303d] hover:text-[#1ce7ba]"
              >
                <span aria-hidden="true">←</span>
                <span>対戦履歴に戻る</span>
              </button>
            </div>
          </div>

          {/* Center Giant Score + Outcome Banner */}
          <div className="flex flex-col items-center justify-center pt-1 text-center">
            {isDeathmatch ? (
              <div className="flex items-baseline justify-center gap-4 font-valorant">
                <span className="font-mono text-5xl font-black leading-none text-[#1ce7ba] tabular-nums sm:text-[54px]">
                  {record.kills}
                </span>
                <span className="text-4xl font-black leading-none tracking-[0.08em] text-white sm:text-[48px]">
                  {outcomeTitleJa}
                </span>
                <span className="font-mono text-lg font-bold text-white/65">キル</span>
              </div>
            ) : (
              <div className="flex items-baseline justify-center gap-4 sm:gap-6">
                <span className="font-mono text-5xl font-black leading-none tracking-tight text-[#1ce7ba] tabular-nums sm:text-[56px]">
                  {myScore}
                </span>
                <span className="text-4xl font-black leading-none tracking-[0.1em] text-white sm:text-[48px]">
                  {outcomeTitleJa}
                </span>
                <span className="font-mono text-5xl font-black leading-none tracking-tight text-[#ff4655] tabular-nums sm:text-[56px]">
                  {enemyScore}
                </span>
              </div>
            )}

            {/* 4 Centered Sub-Tabs directly underneath the giant score */}
            <nav
              aria-label="試合詳細タブ"
              className="mt-4 flex w-full max-w-[460px] items-center justify-center border-b border-white/15"
            >
              {DETAIL_TABS.map((t) => {
                const isActive = activeTab === t.id;
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => {
                      audioEngine.playUiClick(true);
                      setActiveTab(t.id);
                    }}
                    className={`relative flex-1 cursor-pointer pb-2.5 text-xs font-semibold tracking-wider transition-colors sm:text-[13px] ${
                      isActive ? 'text-[#1ce7ba]' : 'text-[#c2d0dc]/80 hover:text-white'
                    }`}
                  >
                    {t.label}
                    {isActive && (
                      <span className="absolute inset-x-0 bottom-[-1px] h-[2.5px] bg-[#1ce7ba] shadow-[0_0_10px_rgba(28,231,186,0.65)]" />
                    )}
                  </button>
                );
              })}
            </nav>
          </div>
        </div>

        {/* =================================================================
            TAB 1: SCOREBOARD (DEFAULT — FAITHFUL TO REFERENCE IMAGE 2)
           ================================================================= */}
        {activeTab === 'scoreboard' && (
          <div className="mx-auto mt-6 flex min-h-0 w-full max-w-[1080px] flex-1 flex-col">
            <div className="min-h-0 flex-1 overflow-auto pr-1 [&::-webkit-scrollbar-thumb]:bg-white/70 [&::-webkit-scrollbar-track]:bg-white/10 [&::-webkit-scrollbar]:w-1.5">
              <div className="min-w-[760px]">
                {/* Flat Dark Slate Table Header */}
                <div className="grid h-[38px] grid-cols-[26px_minmax(240px,2.25fr)_1.2fr_1.15fr_0.85fr_1.25fr_0.72fr_0.72fr] items-center bg-[#232b3a]/95 text-[12px] font-medium text-[#d8e1ea]">
                  <div />
                  <div className="flex items-center justify-center">
                    <button
                      type="button"
                      onClick={() => {
                        audioEngine.playUiClick(true);
                        setGroupByTeam((v) => !v);
                      }}
                      title="クリックで個人成績順 / チーム別を切替"
                      className="cursor-pointer px-2 py-1 text-[12px] font-medium text-[#dce5ee] transition-colors hover:text-[#1ce7ba]"
                    >
                      {groupByTeam ? 'チーム別 ▾' : '個人成績順'}
                    </button>
                  </div>
                  <div className="flex items-center justify-center">
                    <button
                      type="button"
                      onClick={() => handleSortClick('acs')}
                      className={`cursor-pointer px-1 py-1 transition-colors hover:text-white ${
                        sortKey === 'acs' ? 'font-bold text-white' : ''
                      }`}
                    >
                      平均バトルスコア{renderSortArrow('acs')}
                    </button>
                  </div>
                  <div className="flex items-center justify-center">
                    <button
                      type="button"
                      onClick={() => handleSortClick('kills')}
                      className={`cursor-pointer px-1 py-1 transition-colors hover:text-white ${
                        sortKey === 'kills' ? 'font-bold text-white' : ''
                      }`}
                    >
                      KDA{renderSortArrow('kills')}
                    </button>
                  </div>
                  <div className="flex items-center justify-center">
                    <button
                      type="button"
                      onClick={() => handleSortClick('econ')}
                      className={`cursor-pointer px-1 py-1 transition-colors hover:text-white ${
                        sortKey === 'econ' ? 'font-bold text-white' : ''
                      }`}
                    >
                      マネー{renderSortArrow('econ')}
                    </button>
                  </div>
                  <div className="flex items-center justify-center">
                    <button
                      type="button"
                      onClick={() => handleSortClick('firstKills')}
                      className={`cursor-pointer px-1 py-1 transition-colors hover:text-white ${
                        sortKey === 'firstKills' ? 'font-bold text-white' : ''
                      }`}
                    >
                      ファーストブラッド{renderSortArrow('firstKills')}
                    </button>
                  </div>
                  <div className="flex items-center justify-center">
                    <button
                      type="button"
                      onClick={() => handleSortClick('spikePlants')}
                      className={`cursor-pointer px-1 py-1 transition-colors hover:text-white ${
                        sortKey === 'spikePlants' ? 'font-bold text-white' : ''
                      }`}
                    >
                      設置{renderSortArrow('spikePlants')}
                    </button>
                  </div>
                  <div className="flex items-center justify-center">
                    <button
                      type="button"
                      onClick={() => handleSortClick('spikeDefuses')}
                      className={`cursor-pointer px-1 py-1 transition-colors hover:text-white ${
                        sortKey === 'spikeDefuses' ? 'font-bold text-white' : ''
                      }`}
                    >
                      解除{renderSortArrow('spikeDefuses')}
                    </button>
                  </div>
                </div>

                {/* Color-Coded 10 Player Rows matching Reference Image 2 */}
                <div className="mt-[2px] space-y-[2px]">
                  {scoreboardData.rows.map((p, idx) => {
                    const ag = AGENTS[p.agentId] || AGENTS.jett;
                    const isSelf = p.isPlayer;
                    const isAlly = p.isAlly;

                    const rowOuterBg = isSelf
                      ? 'linear-gradient(90deg, rgba(96,90,60,0.88) 0%, rgba(84,79,56,0.86) 55%, rgba(72,68,52,0.86) 100%)'
                      : isAlly
                        ? 'linear-gradient(90deg, rgba(24,116,105,0.9) 0%, rgba(22,94,90,0.88) 55%, rgba(20,78,80,0.88) 100%)'
                        : 'linear-gradient(90deg, rgba(108,45,60,0.9) 0%, rgba(92,40,54,0.88) 55%, rgba(76,36,49,0.88) 100%)';

                    const nameCellBg = isSelf
                      ? 'linear-gradient(90deg, rgba(154,140,80,0.96) 0%, rgba(132,120,70,0.94) 100%)'
                      : isAlly
                        ? 'linear-gradient(90deg, rgba(28,154,132,0.94) 0%, rgba(25,136,118,0.92) 100%)'
                        : 'linear-gradient(90deg, rgba(146,56,74,0.94) 0%, rgba(126,50,66,0.92) 100%)';

                    return (
                      <div
                        key={`${p.id}_${idx}`}
                        className="grid h-[46px] grid-cols-[26px_minmax(240px,2.25fr)_1.2fr_1.15fr_0.85fr_1.25fr_0.72fr_0.72fr] items-stretch transition-all hover:brightness-110"
                      >
                        {/* Left Dark Gutter matching Image 2 */}
                        <div className="bg-[#1b222e]/90" />

                        {/* Row Body spanning Cols 1..7 */}
                        <div
                          className="col-span-7 grid grid-cols-[minmax(240px,2.25fr)_1.2fr_1.15fr_0.85fr_1.25fr_0.72fr_0.72fr] items-center"
                          style={{ background: rowOuterBg }}
                        >
                          {/* Col 1: Portrait + Rank Emblem + Player Name / Agent Name */}
                          <div
                            className="relative flex h-full items-center pr-4"
                            style={{
                              background: nameCellBg,
                              clipPath: isSelf
                                ? 'polygon(0 0, calc(100% - 10px) 0, 100% 50%, calc(100% - 10px) 100%, 0 100%)'
                                : undefined,
                            }}
                          >
                            <div className="h-[46px] w-[46px] shrink-0 overflow-hidden bg-[#0e1720]">
                              <OfficialAgentImg
                                agentId={p.agentId}
                                variant="display"
                                alt={ag.nameJa}
                                className="h-full w-full object-cover object-top"
                              />
                            </div>

                            <div className="ml-2.5 flex h-[30px] w-[30px] shrink-0 items-center justify-center">
                              <RankBadgeIcon
                                imageUrl={p.rankTier.imageUrl}
                                alt={p.rankTier.nameJa}
                                className="h-[28px] w-[28px] drop-shadow-[0_2px_4px_rgba(0,0,0,0.45)]"
                              />
                            </div>

                            <div className="ml-2.5 min-w-0 flex-1 leading-tight">
                              <div className="truncate text-[13px] font-bold text-white">
                                {p.name}
                              </div>
                              <div className="truncate text-[11px] font-medium text-white/75">
                                {ag.nameJa}
                              </div>
                            </div>
                          </div>

                          {/* Col 2: 平均バトルスコア */}
                          <div className="text-center font-mono text-[14px] font-semibold text-white tabular-nums">
                            {p.acs}
                          </div>

                          {/* Col 3: KDA */}
                          <div className="text-center font-mono text-[14px] font-semibold text-white tabular-nums">
                            {p.kills} / {p.deaths} / {p.assists}
                          </div>

                          {/* Col 4: マネー */}
                          <div className="text-center font-mono text-[14px] font-semibold text-white tabular-nums">
                            {p.econ}
                          </div>

                          {/* Col 5: ファーストブラッド */}
                          <div className="text-center font-mono text-[14px] font-semibold text-white tabular-nums">
                            {p.firstKills ?? 0}
                          </div>

                          {/* Col 6: 設置 */}
                          <div className="text-center font-mono text-[14px] font-semibold text-white tabular-nums">
                            {p.spikePlants ?? 0}
                          </div>

                          {/* Col 7: 解除 */}
                          <div className="text-center font-mono text-[14px] font-semibold text-white tabular-nums">
                            {p.spikeDefuses ?? 0}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>

                {!scoreboardData.hasFullRoster && (
                  <p className="mt-3 text-center text-[11px] text-white/55">
                    ※ この試合は旧形式で保存されたため、本人の戦績のみ表示しています。
                  </p>
                )}
              </div>
            </div>
          </div>
        )}

        {/* =================================================================
            TAB 2: OVERVIEW (概要)
           ================================================================= */}
        {activeTab === 'overview' && (
          <div className="mx-auto mt-6 flex min-h-0 w-full max-w-[1040px] flex-1 flex-col gap-4 overflow-y-auto pr-1">
            {/* Personal Summary KPI Grid */}
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
              <div className="border border-white/12 bg-[#11202d]/85 p-4">
                <div className="text-[11px] text-[#9fb2c5]">平均バトルスコア</div>
                <div className="mt-1 font-mono text-2xl font-black text-[#f3d26b] tabular-nums">
                  {record.acs ?? Math.round((record.kills * 185 + record.damageDealt) / totalRounds)}
                </div>
              </div>
              <div className="border border-white/12 bg-[#11202d]/85 p-4">
                <div className="text-[11px] text-[#9fb2c5]">K / D / A</div>
                <div className="mt-1 font-mono text-xl font-black text-white tabular-nums">
                  {record.kills} / {record.deaths} / {record.assists}
                </div>
              </div>
              <div className="border border-white/12 bg-[#11202d]/85 p-4">
                <div className="text-[11px] text-[#9fb2c5]">K/D比</div>
                <div className="mt-1 font-mono text-2xl font-black text-[#1ce7ba] tabular-nums">
                  {(record.kills / Math.max(1, record.deaths)).toFixed(2)}
                </div>
              </div>
              <div className="border border-white/12 bg-[#11202d]/85 p-4">
                <div className="text-[11px] text-[#9fb2c5]">平均ダメージ</div>
                <div className="mt-1 font-mono text-2xl font-black text-white tabular-nums">
                  {Math.round((record.damageDealt || 0) / totalRounds)}
                </div>
              </div>
              <div className="border border-white/12 bg-[#11202d]/85 p-4">
                <div className="text-[11px] text-[#9fb2c5]">ヘッドショット率</div>
                <div className="mt-1 font-mono text-2xl font-black text-white tabular-nums">
                  {hsPct}%
                </div>
              </div>
              <div className="border border-white/12 bg-[#11202d]/85 p-4">
                <div className="text-[11px] text-[#9fb2c5]">ファーストブラッド</div>
                <div className="mt-1 font-mono text-2xl font-black text-white tabular-nums">
                  {record.firstKills ?? 0}
                </div>
              </div>
            </div>

            {/* MVP Cards & Round Ribbon */}
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
              {/* Match MVP Card */}
              <div className="border border-white/12 bg-[#101e2b]/90 p-5 lg:col-span-5">
                <div className="text-xs font-bold tracking-wider text-[#f3d26b]">マッチMVP</div>
                {scoreboardData.matchMvp ? (
                  <div className="mt-3 flex items-center gap-4">
                    <div className="h-16 w-16 shrink-0 overflow-hidden border border-[#f3d26b]/45 bg-[#0a141d]">
                      <OfficialAgentImg
                        agentId={scoreboardData.matchMvp.agentId}
                        variant="display"
                        alt={AGENTS[scoreboardData.matchMvp.agentId]?.nameJa || ''}
                        className="h-full w-full object-cover object-top"
                      />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-lg font-black text-white">
                        {scoreboardData.matchMvp.name}
                      </div>
                      <div className="text-xs text-[#9fb2c5]">
                        {AGENTS[scoreboardData.matchMvp.agentId]?.nameJa ||
                          scoreboardData.matchMvp.agentId}
                      </div>
                      <div className="mt-1.5 flex items-center gap-4 font-mono text-xs tabular-nums">
                        <span className="font-bold text-[#f3d26b]">
                          ACS {scoreboardData.matchMvp.acs}
                        </span>
                        <span className="text-white/90">
                          {scoreboardData.matchMvp.kills} / {scoreboardData.matchMvp.deaths} /{' '}
                          {scoreboardData.matchMvp.assists}
                        </span>
                      </div>
                    </div>
                  </div>
                ) : (
                  <p className="mt-2 text-xs text-white/60">MVPデータなし</p>
                )}

                {isRanked && typeof record.rrDelta === 'number' && (
                  <div className="mt-4 flex items-center justify-between border-t border-white/10 pt-3 text-xs">
                    <span className="text-[#9fb2c5]">ランクレーティング変動</span>
                    <span
                      className={`font-mono text-sm font-black tabular-nums ${
                        record.rrDelta >= 0 ? 'text-[#1ce7ba]' : 'text-[#ff4d5c]'
                      }`}
                    >
                      {record.rrDelta >= 0 ? `+${record.rrDelta}` : record.rrDelta} RR
                    </span>
                  </div>
                )}
              </div>

              {/* Round-by-Round Ribbon */}
              <div className="border border-white/12 bg-[#101e2b]/90 p-5 lg:col-span-7">
                <div className="flex items-center justify-between">
                  <div className="text-xs font-bold tracking-wider text-[#d3dfe9]">
                    ラウンド推移（クリックでタイムライン詳細）
                  </div>
                  <div className="font-mono text-xs text-[#9fb2c5] tabular-nums">
                    全 {record.roundResults.length || totalRounds} ラウンド
                  </div>
                </div>
                {record.roundResults.length > 0 ? (
                  <div className="mt-3 flex flex-wrap gap-1.5">
                    {record.roundResults.map((r) => {
                      const side = r.playerSide ?? record.playerTeam;
                      const roundWon = r.winner === side;
                      return (
                        <button
                          key={r.round}
                          type="button"
                          onClick={() => {
                            audioEngine.playUiClick(true);
                            setSelectedRoundNum(r.round);
                            setActiveTab('timeline');
                          }}
                          className={`flex h-11 w-10 cursor-pointer flex-col items-center justify-center border font-mono text-xs transition-transform hover:-translate-y-0.5 tabular-nums ${
                            roundWon
                              ? 'border-[#1ce7ba]/55 bg-[#124542]/80 text-[#1ce7ba]'
                              : 'border-[#ff4655]/50 bg-[#4c1c28]/80 text-[#ff6b78]'
                          }`}
                        >
                          <span className="text-[10px] opacity-75">R{r.round}</span>
                          <span className="font-black">{roundWon ? '勝' : '敗'}</span>
                        </button>
                      );
                    })}
                  </div>
                ) : (
                  <p className="mt-4 text-xs text-white/55">
                    この試合のラウンド履歴は記録されていません。
                  </p>
                )}
              </div>
            </div>

            {/* Top Weapons Used */}
            <div className="border border-white/12 bg-[#101e2b]/90 p-5">
              <div className="text-xs font-bold tracking-wider text-[#d3dfe9]">武器別キル数</div>
              {sortedWeapons.length > 0 ? (
                <div className="mt-3 grid grid-cols-2 gap-2.5 sm:grid-cols-4 lg:grid-cols-6">
                  {sortedWeapons.map(([wId, kills]) => {
                    const label =
                      wId === 'ability'
                        ? 'アビリティ'
                        : wId === 'spike'
                          ? 'スパイク'
                          : WEAPONS[wId as WeaponId]?.name || wId.toUpperCase();
                    return (
                      <div
                        key={wId}
                        className="flex items-center justify-between border border-white/10 bg-[#0c1620] px-3 py-2.5"
                      >
                        <span className="truncate text-xs font-bold text-white">{label}</span>
                        <span className="ml-2 font-mono text-sm font-black text-[#1ce7ba] tabular-nums">
                          {kills}
                        </span>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <p className="mt-2 text-xs text-white/55">武器キル履歴なし</p>
              )}
            </div>
          </div>
        )}

        {/* =================================================================
            TAB 3: TIMELINE (タイムライン)
           ================================================================= */}
        {activeTab === 'timeline' && (
          <div className="mx-auto mt-6 flex min-h-0 w-full max-w-[1040px] flex-1 flex-col gap-4 overflow-hidden">
            {record.roundResults.length === 0 ? (
              <div className="flex flex-1 flex-col items-center justify-center border border-white/12 bg-[#101e2b]/85 p-10 text-center">
                <div className="text-sm font-bold text-white">タイムラインデータがありません</div>
                <p className="mt-1.5 text-xs text-white/60">
                  ラウンド制マッチをプレイすると、各ラウンドの勝敗とイベントが記録されます。
                </p>
              </div>
            ) : (
              <>
                {/* Horizontal Round Selector Strip */}
                <div className="flex shrink-0 gap-1.5 overflow-x-auto pb-1">
                  {record.roundResults.map((r) => {
                    const side = r.playerSide ?? record.playerTeam;
                    const roundWon = r.winner === side;
                    const isSelected = activeRoundEntry?.round === r.round;
                    return (
                      <button
                        key={r.round}
                        type="button"
                        onClick={() => {
                          audioEngine.playUiClick(true);
                          setSelectedRoundNum(r.round);
                        }}
                        className={`flex h-14 w-14 shrink-0 cursor-pointer flex-col items-center justify-center border font-mono transition-colors tabular-nums ${
                          isSelected
                            ? 'border-[#1ce7ba] bg-[#163d42] text-white'
                            : roundWon
                              ? 'border-[#1ce7ba]/35 bg-[#102d32]/80 text-[#72eed4] hover:border-[#1ce7ba]/70'
                              : 'border-[#ff4655]/35 bg-[#341620]/80 text-[#ff8691] hover:border-[#ff4655]/70'
                        }`}
                      >
                        <span className="text-[10px] opacity-75">R{r.round}</span>
                        <span className="text-xs font-black">{roundWon ? '勝利' : '敗北'}</span>
                        {(r.playerKills ?? 0) > 0 && (
                          <span className="text-[9px] text-[#f3d26b]">{r.playerKills}K</span>
                        )}
                      </button>
                    );
                  })}
                </div>

                {/* Selected Round Details + Full Round Log */}
                <div className="grid min-h-0 flex-1 grid-cols-1 gap-4 lg:grid-cols-12">
                  {activeRoundEntry && (
                    <div className="flex min-h-0 flex-col border border-white/12 bg-[#101e2b]/90 p-5 lg:col-span-5">
                      {(() => {
                        const side = activeRoundEntry.playerSide ?? record.playerTeam;
                        const roundWon = activeRoundEntry.winner === side;
                        const badge = getRoundOutcomeBadgeJa(activeRoundEntry);
                        return (
                          <>
                            <div className="flex items-baseline justify-between border-b border-white/10 pb-3">
                              <div>
                                <div className="font-mono text-xs text-[#9fb2c5]">
                                  ラウンド {activeRoundEntry.round}
                                </div>
                                <div
                                  className={`mt-0.5 text-xl font-black ${
                                    roundWon ? 'text-[#1ce7ba]' : 'text-[#ff4d5c]'
                                  }`}
                                >
                                  {roundWon ? 'ラウンド勝利' : 'ラウンド敗北'}
                                  {badge && (
                                    <span className={`ml-2 text-xs font-extrabold ${badge.colorClass}`}>
                                      ・{badge.label}
                                    </span>
                                  )}
                                </div>
                              </div>
                              <div className="text-right text-xs text-[#c2d0dc]">
                                {translateRoundReasonJa(activeRoundEntry.reason)}
                              </div>
                            </div>

                            <div className="mt-4 grid grid-cols-3 gap-2 font-mono tabular-nums">
                              <div className="bg-[#0b1520] p-3">
                                <div className="text-[10px] text-[#8ea3b8]">キル</div>
                                <div className="mt-0.5 text-lg font-black text-white">
                                  {activeRoundEntry.playerKills ?? 0}
                                </div>
                              </div>
                              <div className="bg-[#0b1520] p-3">
                                <div className="text-[10px] text-[#8ea3b8]">デス</div>
                                <div className="mt-0.5 text-lg font-black text-white">
                                  {activeRoundEntry.playerDeaths ?? 0}
                                </div>
                              </div>
                              <div className="bg-[#0b1520] p-3">
                                <div className="text-[10px] text-[#8ea3b8]">ダメージ</div>
                                <div className="mt-0.5 text-lg font-black text-[#1ce7ba]">
                                  {activeRoundEntry.playerDamage ?? 0}
                                </div>
                              </div>
                            </div>

                            <div className="mt-4 min-h-0 flex-1 overflow-y-auto">
                              <div className="mb-2 text-[11px] font-bold text-[#9fb2c5]">
                                イベントログ
                              </div>
                              {activeRoundEntry.events && activeRoundEntry.events.length > 0 ? (
                                <div className="space-y-1.5">
                                  {activeRoundEntry.events.map((ev, eIdx) => (
                                    <div
                                      key={eIdx}
                                      className="border-l-2 border-[#1ce7ba]/55 bg-[#0c1722] px-3 py-1.5 text-xs text-white/90"
                                    >
                                      {ev.description}
                                    </div>
                                  ))}
                                </div>
                              ) : (
                                <p className="text-xs text-white/55">
                                  詳細イベントログはありません（決着: {translateRoundReasonJa(activeRoundEntry.reason)}）。
                                </p>
                              )}
                            </div>
                          </>
                        );
                      })()}
                    </div>
                  )}

                  {/* Full Round Table */}
                  <div className="min-h-0 overflow-y-auto border border-white/12 bg-[#101e2b]/90 lg:col-span-7">
                    <table className="w-full border-collapse text-left text-xs">
                      <thead className="sticky top-0 bg-[#232b3a] text-[11px] text-[#d3dce6]">
                        <tr>
                          <th className="px-3 py-2.5 text-center">R</th>
                          <th className="px-3 py-2.5">結果</th>
                          <th className="px-3 py-2.5">決着理由</th>
                          <th className="px-3 py-2.5 text-right">キル</th>
                          <th className="px-3 py-2.5 text-right">ダメージ</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-white/8 font-mono tabular-nums">
                        {record.roundResults.map((r) => {
                          const side = r.playerSide ?? record.playerTeam;
                          const roundWon = r.winner === side;
                          const badge = getRoundOutcomeBadgeJa(r);
                          const isSelected = activeRoundEntry?.round === r.round;
                          return (
                            <tr
                              key={r.round}
                              onClick={() => setSelectedRoundNum(r.round)}
                              className={`cursor-pointer transition-colors ${
                                isSelected ? 'bg-[#183e45]/80' : 'hover:bg-white/[0.04]'
                              }`}
                            >
                              <td className="px-3 py-2 text-center font-bold text-white/80">
                                {r.round}
                              </td>
                              <td className="px-3 py-2 font-sans font-bold">
                                <span className={roundWon ? 'text-[#1ce7ba]' : 'text-[#ff5766]'}>
                                  {roundWon ? '勝利' : '敗北'}
                                </span>
                                {badge && (
                                  <span className={`ml-2 text-[10px] ${badge.colorClass}`}>
                                    {badge.label}
                                  </span>
                                )}
                              </td>
                              <td className="px-3 py-2 font-sans text-white/75">
                                {translateRoundReasonJa(r.reason)}
                              </td>
                              <td className="px-3 py-2 text-right font-bold text-white">
                                {r.playerKills ?? 0}
                              </td>
                              <td className="px-3 py-2 text-right text-[#7eeed6]">
                                {r.playerDamage ?? 0}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>
              </>
            )}
          </div>
        )}

        {/* =================================================================
            TAB 4: PERFORMANCE (戦績)
           ================================================================= */}
        {activeTab === 'performance' && (
          <div className="mx-auto mt-6 grid min-h-0 w-full max-w-[1040px] flex-1 grid-cols-1 gap-4 overflow-y-auto pr-1 lg:grid-cols-12">
            {/* Left: Accuracy & Hit Zones */}
            <div className="flex flex-col gap-4 lg:col-span-5">
              <div className="border border-white/12 bg-[#101e2b]/90 p-5">
                <div className="text-xs font-bold tracking-wider text-[#d3dfe9]">射撃精度・命中部位</div>
                <div className="mt-4 grid grid-cols-2 gap-3 font-mono tabular-nums">
                  <div className="bg-[#0b1520] p-3">
                    <div className="text-[10px] text-[#8ea3b8]">命中率</div>
                    <div className="mt-0.5 text-2xl font-black text-[#1ce7ba]">{accuracyPct}%</div>
                    <div className="mt-0.5 text-[10px] text-white/55">
                      {record.shotsHit} / {record.shotsFired} 発
                    </div>
                  </div>
                  <div className="bg-[#0b1520] p-3">
                    <div className="text-[10px] text-[#8ea3b8]">総ダメージ</div>
                    <div className="mt-0.5 text-2xl font-black text-white">
                      {(record.damageDealt || 0).toLocaleString()}
                    </div>
                    <div className="mt-0.5 text-[10px] text-white/55">
                      平均 {Math.round((record.damageDealt || 0) / totalRounds)} / ラウンド
                    </div>
                  </div>
                </div>

                {/* Hit Zone Bars */}
                <div className="mt-4 space-y-2.5 text-xs">
                  <div>
                    <div className="flex justify-between font-mono tabular-nums">
                      <span className="font-sans text-[#d3dfe9]">ヘッド</span>
                      <span className="font-bold text-[#1ce7ba]">{hsPct}%</span>
                    </div>
                    <div className="mt-1 h-2 w-full bg-white/10">
                      <div className="h-full bg-[#1ce7ba]" style={{ width: `${hsPct}%` }} />
                    </div>
                  </div>
                  <div>
                    <div className="flex justify-between font-mono tabular-nums">
                      <span className="font-sans text-[#d3dfe9]">ボディ</span>
                      <span className="font-bold text-white">{bodyPct}%</span>
                    </div>
                    <div className="mt-1 h-2 w-full bg-white/10">
                      <div className="h-full bg-[#78a8c7]" style={{ width: `${bodyPct}%` }} />
                    </div>
                  </div>
                  <div>
                    <div className="flex justify-between font-mono tabular-nums">
                      <span className="font-sans text-[#d3dfe9]">レッグ</span>
                      <span className="font-bold text-white/75">{legPct}%</span>
                    </div>
                    <div className="mt-1 h-2 w-full bg-white/10">
                      <div className="h-full bg-white/40" style={{ width: `${legPct}%` }} />
                    </div>
                  </div>
                </div>
              </div>

              {/* Ability Usage */}
              <div className="border border-white/12 bg-[#101e2b]/90 p-5">
                <div className="text-xs font-bold tracking-wider text-[#d3dfe9]">アビリティ使用回数</div>
                <div className="mt-3 grid grid-cols-2 gap-2 font-mono tabular-nums">
                  {(['C', 'Q', 'E', 'X'] as AbilityKey[]).map((key) => (
                    <div
                      key={key}
                      className="flex items-center justify-between bg-[#0b1520] px-3 py-2.5"
                    >
                      <span className="font-sans text-xs text-[#9fb2c5]">
                        {ABILITY_KEY_LABELS[key]}
                      </span>
                      <span className="text-sm font-black text-white">
                        {record.abilityUsage?.[key] ?? 0}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {/* Right: Duel Report & Weapon Breakdown */}
            <div className="flex flex-col gap-4 lg:col-span-7">
              <div className="border border-white/12 bg-[#101e2b]/90 p-5">
                <div className="text-xs font-bold tracking-wider text-[#d3dfe9]">
                  対プレイヤー交戦レポート
                </div>
                {record.combatReport && record.combatReport.length > 0 ? (
                  <div className="mt-3 space-y-2">
                    {record.combatReport.map((entry, idx) => {
                      const ag = AGENTS[entry.opponentAgent] || AGENTS.jett;
                      return (
                        <div
                          key={`${entry.opponentName}_${idx}`}
                          className="flex items-center justify-between border border-white/10 bg-[#0c1722] px-3 py-2.5"
                        >
                          <div className="flex items-center gap-3">
                            <div className="h-9 w-9 overflow-hidden bg-[#0a131c]">
                              <OfficialAgentImg
                                agentId={entry.opponentAgent}
                                variant="display"
                                alt={ag.nameJa}
                                className="h-full w-full object-cover object-top"
                              />
                            </div>
                            <div>
                              <div className="text-xs font-bold text-white">
                                {entry.opponentName}
                              </div>
                              <div className="text-[10px] text-[#8ea3b8]">{ag.nameJa}</div>
                            </div>
                          </div>
                          <div className="flex items-center gap-5 font-mono text-xs tabular-nums">
                            <div className="text-right">
                              <div className="text-[10px] text-[#8ea3b8]">与ダメージ</div>
                              <div className="font-bold text-[#1ce7ba]">{entry.dmgDealt}</div>
                            </div>
                            <div className="text-right">
                              <div className="text-[10px] text-[#8ea3b8]">被ダメージ</div>
                              <div className="font-bold text-[#ff5c69]">{entry.dmgTaken}</div>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <p className="mt-3 text-xs text-white/55">
                    交戦詳細レポートは記録されていません。
                  </p>
                )}
              </div>

              <div className="border border-white/12 bg-[#101e2b]/90 p-5">
                <div className="text-xs font-bold tracking-wider text-[#d3dfe9]">武器別キル内訳</div>
                {sortedWeapons.length > 0 ? (
                  <div className="mt-3 space-y-2">
                    {sortedWeapons.map(([wId, kills]) => {
                      const maxKills = Math.max(1, sortedWeapons[0]?.[1] || 1);
                      const pct = Math.round(((kills || 0) / maxKills) * 100);
                      const label =
                        wId === 'ability'
                          ? 'アビリティ'
                          : wId === 'spike'
                            ? 'スパイク'
                            : WEAPONS[wId as WeaponId]?.name || wId.toUpperCase();
                      return (
                        <div key={wId} className="space-y-1">
                          <div className="flex items-center justify-between text-xs">
                            <span className="font-bold text-white">{label}</span>
                            <span className="font-mono font-bold text-[#1ce7ba] tabular-nums">
                              {kills} キル
                            </span>
                          </div>
                          <div className="h-1.5 w-full bg-white/10">
                            <div className="h-full bg-[#1ce7ba]" style={{ width: `${pct}%` }} />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <p className="mt-2 text-xs text-white/55">武器別キルデータはありません。</p>
                )}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
