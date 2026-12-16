import React, { Suspense, lazy, useCallback, useEffect, useMemo, useState } from 'react';
import {
  clearLocalCareerHistory,
  computeAggregatedStats,
  fetchOnlineLeaderboard,
  fetchOnlineMatchHistory,
  LeaderboardEntry,
  loadMatchHistoryRecords,
  MatchHistoryRecord,
  MatchParticipantRecord,
} from '../game/careerStore';
import { AGENT_IDS, AGENTS, WEAPONS } from '../game/constants';
import { MAP_IDS, MAPS_DATA } from '../game/mapsData';
import {
  getAgentContractTierInfo,
  getPlayerCardById,
  getRankInfoFromRr,
  loadProgressionState,
  ProgressionState,
  RANK_TIERS,
} from '../game/progressionStore';
import { isRankedQueueType, type AgentId, type MapId, type MatchQueueType, type WeaponId } from '../game/types';
import { OfficialAgentImg, PlayerCardBannerArt, RankBadgeIcon, ValorantMark } from './ValorantArt';
import { audioEngine } from '../game/audio';

const MatchResultOverlay = lazy(() =>
  import('./MatchResultOverlay').then((m) => ({ default: m.MatchResultOverlay }))
);

export type CareerSubTab = 'career' | 'rank_overview' | 'rank_legacy' | 'map_ratings' | 'leaderboard';

export interface CareerViewProps {
  playerName?: string;
  subTab?: CareerSubTab;
  onChangeSubTab?: (tab: CareerSubTab) => void;
}

type MatchSourceTab = 'local' | 'online';

const SUBTAB_LABELS: Array<{ id: CareerSubTab; label: string }> = [
  { id: 'career', label: 'キャリア' },
  { id: 'rank_overview', label: 'ランク概要' },
  { id: 'rank_legacy', label: 'ランクレガシー' },
  { id: 'map_ratings', label: 'マップレーティング' },
  { id: 'leaderboard', label: 'リーダーボード' },
];

const ExpandArrowsIcon: React.FC<{ className?: string }> = ({ className = 'w-4 h-4' }) => (
  <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.8" className={className} aria-hidden="true">
    <path d="M12.5 4.5H15.5V7.5M15.5 4.5L11 9" />
    <path d="M7.5 15.5H4.5V12.5M4.5 15.5L9 11" />
  </svg>
);

const CopyIcon: React.FC<{ className?: string }> = ({ className = 'w-3.5 h-3.5' }) => (
  <svg viewBox="0 0 20 20" fill="currentColor" className={className} aria-hidden="true">
    <path d="M6 2a2 2 0 00-2 2v9a2 2 0 002 2h7a2 2 0 002-2V6.414A2 2 0 0014.414 5L11.586 2.172A2 2 0 0010.172 2H6zm0 2h4v3a1 1 0 001 1h2v5H6V4z" />
    <path d="M2 7a1 1 0 011-1v9a3 3 0 003 3h6a1 1 0 01-1 1H5a3 3 0 01-3-3V7z" />
  </svg>
);

export const CareerView: React.FC<CareerViewProps> = ({
  playerName = 'AGENT-01',
  subTab: externalSubTab,
  onChangeSubTab,
}) => {
  const [internalSubTab, setInternalSubTab] = useState<CareerSubTab>('career');
  const activeSubTab = externalSubTab ?? internalSubTab;
  const setSubTab = useCallback(
    (next: CareerSubTab) => {
      audioEngine.playUiClick(true);
      setInternalSubTab(next);
      onChangeSubTab?.(next);
    },
    [onChangeSubTab]
  );

  const [sourceTab, setSourceTab] = useState<MatchSourceTab>('local');
  const [localRecords, setLocalRecords] = useState<MatchHistoryRecord[]>([]);
  const [onlineRecords, setOnlineRecords] = useState<MatchHistoryRecord[]>([]);
  const [leaderboard, setLeaderboard] = useState<LeaderboardEntry[]>([]);
  const [leaderboardTotalMatches, setLeaderboardTotalMatches] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [confirmClear, setConfirmClear] = useState(false);
  const [showStatsSummary, setShowStatsSummary] = useState(false);
  const [showExtraFilters, setShowExtraFilters] = useState(false);
  const [showRankTooltip, setShowRankTooltip] = useState(false);
  const [copiedId, setCopiedId] = useState(false);
  const [detailModalRecord, setDetailModalRecord] = useState<MatchHistoryRecord | null>(null);
  const [careerViewMode, setCareerViewMode] = useState<'scoreboard' | 'overview'>('scoreboard');
  const [selectedMatchId, setSelectedMatchId] = useState<string | null>(null);
  const [sbSortKey, setSbSortKey] = useState<
    'acs' | 'kills' | 'deaths' | 'assists' | 'kd' | 'damageDealt' | 'firstKills' | 'spikePlants' | 'spikeDefuses'
  >('acs');
  const [sbSortDir, setSbSortDir] = useState<'desc' | 'asc'>('desc');

  // Filters
  const [modeFilter, setModeFilter] = useState<'ALL' | MatchQueueType>('ALL');
  const [mapFilter, setMapFilter] = useState<'ALL' | MapId>('ALL');
  const [agentFilter, setAgentFilter] = useState<'ALL' | AgentId>('ALL');
  const [resultFilter, setResultFilter] = useState<'ALL' | 'victory' | 'defeat' | 'draw'>('ALL');
  const [periodFilter, setPeriodFilter] = useState<'ALL' | '7D' | '30D'>('ALL');

  const [prog, setProg] = useState<ProgressionState>(() => loadProgressionState());
  const rankInfo = getRankInfoFromRr(prog.totalRr, prog.isRankedPlaced);
  const equippedCard = getPlayerCardById(prog.equippedCardId);

  const reload = useCallback(
    async (opts?: { source?: MatchSourceTab; subTab?: CareerSubTab }) => {
      const targetSource = opts?.source ?? sourceTab;
      const targetSubTab = opts?.subTab ?? activeSubTab;
      setLoading(true);
      setError(null);
      try {
        setProg(loadProgressionState());
        if (targetSubTab === 'leaderboard') {
          const res = await fetchOnlineLeaderboard();
          setLeaderboard(res.entries);
          setLeaderboardTotalMatches(res.totalMatches);
          if (res.error) setError(res.error);
        } else if (targetSource === 'online') {
          const res = await fetchOnlineMatchHistory({ limit: 120 });
          setOnlineRecords(res.records);
          if (res.error) setError(res.error);
        } else {
          const res = await loadMatchHistoryRecords();
          setLocalRecords(res.records);
          if (res.error) setError(res.error);
        }
      } catch {
        setError('戦績データの読み込みに失敗しました。');
      } finally {
        setLoading(false);
      }
    },
    [sourceTab, activeSubTab]
  );

  useEffect(() => {
    void reload({ source: sourceTab, subTab: activeSubTab });
  }, [sourceTab, activeSubTab, reload]);

  useEffect(() => {
    const onProgressionUpdated = () => {
      setProg(loadProgressionState());
    };
    const onCareerUpdated = () => {
      setProg(loadProgressionState());
      void reload({ source: sourceTab, subTab: activeSubTab });
    };
    window.addEventListener('rp-progression-updated', onProgressionUpdated);
    window.addEventListener('rp-career-updated', onCareerUpdated);
    return () => {
      window.removeEventListener('rp-progression-updated', onProgressionUpdated);
      window.removeEventListener('rp-career-updated', onCareerUpdated);
    };
  }, [reload, sourceTab, activeSubTab]);

  const rawRecords = sourceTab === 'online' ? onlineRecords : localRecords;

  const resolveRecordQueue = useCallback((rec: MatchHistoryRecord): MatchQueueType => {
    if (rec.queueType) return rec.queueType;
    if (rec.isCustom) return 'custom';
    if (rec.isCompetitive) return 'competitive';
    if (rec.mode === 'deathmatch') return 'deathmatch';
    if (rec.mode === 'practice') return 'practice';
    if (Math.max(rec.attackersScore, rec.defendersScore) >= 13) return 'unrated';
    return 'swiftplay';
  }, []);

  const filteredRecords = useMemo(() => {
    const now = Date.now();
    return rawRecords.filter((rec) => {
      if (modeFilter !== 'ALL') {
        if (resolveRecordQueue(rec) !== modeFilter) return false;
      }
      if (mapFilter !== 'ALL' && rec.mapId !== mapFilter) return false;
      if (agentFilter !== 'ALL' && rec.agentId !== agentFilter) return false;
      if (resultFilter !== 'ALL' && rec.result !== resultFilter) return false;
      if (periodFilter === '7D' && now - rec.timestamp > 7 * 86400 * 1000) return false;
      if (periodFilter === '30D' && now - rec.timestamp > 30 * 86400 * 1000) return false;
      return true;
    });
  }, [rawRecords, modeFilter, mapFilter, agentFilter, resultFilter, periodFilter, resolveRecordQueue]);

  const summary = useMemo(() => computeAggregatedStats(filteredRecords), [filteredRecords]);
  const allSummary = useMemo(() => computeAggregatedStats(rawRecords), [rawRecords]);

  const competitiveRecords = useMemo(
    () => rawRecords.filter((r) => isRankedQueueType(resolveRecordQueue(r))),
    [rawRecords, resolveRecordQueue]
  );
  const compSummary = useMemo(
    () => computeAggregatedStats(competitiveRecords),
    [competitiveRecords]
  );

  // Top 3 Agent Mastery cards (real stats per agent, fallback showcase agents if < 3 played)
  const masteryAgents = useMemo(() => {
    const statsByAgent = new Map<
      AgentId,
      { matches: number; wins: number; kills: number; deaths: number }
    >();
    for (const r of rawRecords) {
      const cur = statsByAgent.get(r.agentId) || { matches: 0, wins: 0, kills: 0, deaths: 0 };
      cur.matches += 1;
      if (r.result === 'victory') cur.wins += 1;
      cur.kills += r.kills;
      cur.deaths += r.deaths;
      statsByAgent.set(r.agentId, cur);
    }

    const sorted = Array.from(statsByAgent.entries())
      .sort((a, b) => b[1].matches - a[1].matches || b[1].wins - a[1].wins)
      .map(([agentId]) => agentId);

    const defaults: AgentId[] = ['sage', 'reyna', 'jett'];
    const combined: AgentId[] = [...sorted];
    for (const defId of defaults) {
      if (combined.length >= 3) break;
      if (!combined.includes(defId)) combined.push(defId);
    }

    return combined.slice(0, 3).map((agentId) => {
      const st = statsByAgent.get(agentId) || { matches: 0, wins: 0, kills: 0, deaths: 0 };
      const contractXp = prog.agentContractXp?.[agentId] || 0;
      const tierInfo = getAgentContractTierInfo(contractXp);
      const displayLevel = Math.max(1, tierInfo.currentTier || (st.matches > 0 ? Math.min(10, 1 + Math.floor(st.matches / 2)) : 1));
      const winPct = st.matches > 0 ? Math.round((st.wins / st.matches) * 100) : 0;
      const kd = st.deaths > 0 ? (st.kills / st.deaths).toFixed(2) : st.kills.toFixed(2);
      return {
        agentId,
        agent: AGENTS[agentId] || AGENTS.jett,
        matches: st.matches,
        wins: st.wins,
        winPct,
        kd,
        level: displayLevel,
      };
    });
  }, [rawRecords, prog.agentContractXp]);

  const mapStatsList = useMemo(() => {
    return MAP_IDS.map((mId) => {
      const recs = rawRecords.filter((r) => r.mapId === mId);
      const st = computeAggregatedStats(recs);
      return {
        mapId: mId,
        map: MAPS_DATA[mId],
        ...st,
      };
    }).sort((a, b) => b.totalMatches - a.totalMatches);
  }, [rawRecords]);

  const legacyHighlights = useMemo(() => {
    let bestAcs = 0;
    let bestKills = 0;
    let highestRr = prog.totalRr;
    for (const r of rawRecords) {
      const sc = r.acs ?? r.kills * 220 + r.assists * 40;
      if (sc > bestAcs) bestAcs = sc;
      if (r.kills > bestKills) bestKills = r.kills;
      if (typeof r.rankAfterRr === 'number' && r.rankAfterRr > highestRr) {
        highestRr = r.rankAfterRr;
      }
    }
    const peakTier = getRankInfoFromRr(
      highestRr,
      Boolean(prog.isRankedPlaced || competitiveRecords.length > 0)
    ).tier;
    return { bestAcs, bestKills, peakTier, highestRr };
  }, [rawRecords, prog.totalRr, prog.isRankedPlaced, competitiveRecords.length]);

  const handleClearAll = async () => {
    await clearLocalCareerHistory();
    setConfirmClear(false);
    setLocalRecords([]);
  };

  const handleCopyPlayerName = () => {
    try {
      void navigator.clipboard?.writeText(playerName);
    } catch {
      // ignore clipboard denial in restricted iframe
    }
    setCopiedId(true);
    setTimeout(() => setCopiedId(false), 1600);
  };

  const clearAllFilters = () => {
    setModeFilter('ALL');
    setMapFilter('ALL');
    setAgentFilter('ALL');
    setResultFilter('ALL');
    setPeriodFilter('ALL');
  };

  const hasActiveFilter =
    modeFilter !== 'ALL' ||
    mapFilter !== 'ALL' ||
    agentFilter !== 'ALL' ||
    resultFilter !== 'ALL' ||
    periodFilter !== 'ALL';

  const selectedScoreboardRecord = useMemo(() => {
    if (filteredRecords.length === 0) return null;
    if (selectedMatchId) {
      const found = filteredRecords.find((r) => r.matchId === selectedMatchId);
      if (found) return found;
    }
    return filteredRecords[0];
  }, [filteredRecords, selectedMatchId]);

  const toggleScoreboardSort = useCallback(
    (
      key:
        | 'acs'
        | 'kills'
        | 'deaths'
        | 'assists'
        | 'kd'
        | 'damageDealt'
        | 'firstKills'
        | 'spikePlants'
        | 'spikeDefuses'
    ) => {
      audioEngine.playUiClick(true);
      setSbSortKey((prevKey) => {
        if (prevKey === key) {
          setSbSortDir((d) => (d === 'desc' ? 'asc' : 'desc'));
          return prevKey;
        }
        setSbSortDir(key === 'deaths' ? 'asc' : 'desc');
        return key;
      });
    },
    []
  );

  const rankedScoreboardData = useMemo(() => {
    if (!selectedScoreboardRecord) {
      return {
        rows: [] as MatchParticipantRecord[],
        hasFullRoster: false,
        matchMvpId: null as string | null,
        myTeamMvpId: null as string | null,
        enemyTeamMvpId: null as string | null,
      };
    }

    const rawParticipants = selectedScoreboardRecord.participants;
    const hasFullRoster = Array.isArray(rawParticipants) && rawParticipants.length > 0;
    const baseRows: MatchParticipantRecord[] = hasFullRoster
      ? rawParticipants
      : [
          {
            id: 'local_player_fallback',
            name: selectedScoreboardRecord.playerName || playerName || 'AGENT-01',
            agentId: selectedScoreboardRecord.agentId,
            team: selectedScoreboardRecord.playerTeam,
            isPlayer: true,
            kills: selectedScoreboardRecord.kills,
            deaths: selectedScoreboardRecord.deaths,
            assists: selectedScoreboardRecord.assists,
            acs:
              selectedScoreboardRecord.acs ??
              selectedScoreboardRecord.kills * 220 + selectedScoreboardRecord.assists * 40,
            damageDealt:
              selectedScoreboardRecord.damageDealt ?? selectedScoreboardRecord.kills * 145,
            firstKills: selectedScoreboardRecord.firstKills ?? 0,
            spikePlants: selectedScoreboardRecord.spikePlants ?? 0,
            spikeDefuses: selectedScoreboardRecord.spikeDefuses ?? 0,
          },
        ];

    const getAcs = (p: MatchParticipantRecord) => p.acs ?? p.kills * 220 + p.assists * 40;
    const byAcsDesc = [...baseRows].sort(
      (a, b) => getAcs(b) - getAcs(a) || b.kills - a.kills || a.deaths - b.deaths
    );
    const matchMvpId = byAcsDesc[0]?.id ?? null;
    const myTeamMvpId =
      byAcsDesc.find((p) => p.team === selectedScoreboardRecord.playerTeam)?.id ?? null;
    const enemyTeamMvpId =
      byAcsDesc.find((p) => p.team !== selectedScoreboardRecord.playerTeam)?.id ?? null;

    const getMetric = (p: MatchParticipantRecord): number => {
      switch (sbSortKey) {
        case 'acs':
          return getAcs(p);
        case 'kills':
          return p.kills;
        case 'deaths':
          return p.deaths;
        case 'assists':
          return p.assists;
        case 'kd':
          return p.kills / Math.max(1, p.deaths);
        case 'damageDealt':
          return p.damageDealt ?? p.kills * 145;
        case 'firstKills':
          return p.firstKills ?? 0;
        case 'spikePlants':
          return p.spikePlants ?? 0;
        case 'spikeDefuses':
          return p.spikeDefuses ?? 0;
      }
    };

    const rows = [...baseRows].sort((a, b) => {
      const diff = getMetric(a) - getMetric(b);
      if (diff !== 0) return sbSortDir === 'desc' ? -diff : diff;
      return getAcs(b) - getAcs(a) || b.kills - a.kills || a.deaths - b.deaths;
    });

    return { rows, hasFullRoster, matchMvpId, myTeamMvpId, enemyTeamMvpId };
  }, [selectedScoreboardRecord, playerName, sbSortKey, sbSortDir]);

  return (
    <div
      className="rp-screen-enter relative flex h-full w-full flex-col overflow-hidden text-[#ece8e1]"
      style={{
        background:
          'radial-gradient(ellipse 80% 55% at 50% 10%, rgba(24, 58, 72, 0.42) 0%, rgba(14, 24, 34, 0.98) 55%, #0c151e 100%)',
      }}
    >
      {/* Subtle architectural dark-teal overlay lines */}
      <div
        className="pointer-events-none absolute inset-0 opacity-20"
        style={{
          backgroundImage:
            'linear-gradient(125deg, transparent 48%, rgba(110, 175, 205, 0.09) 49%, transparent 50%), linear-gradient(35deg, transparent 46%, rgba(110, 175, 205, 0.06) 47%, transparent 48%)',
          backgroundSize: '460px 460px',
        }}
      />

      <div className="relative z-10 mx-auto flex min-h-0 w-full max-w-[1440px] flex-1 flex-col px-4 pb-4 pt-3 sm:px-7">
        {/* Standalone Sub-Tabs (shown only when rendered outside MenuOverlay) */}
        {!onChangeSubTab && (
          <nav className="mb-3 flex shrink-0 items-center gap-6 border-b border-white/12">
            {SUBTAB_LABELS.map((st) => {
              const isAct = activeSubTab === st.id;
              return (
                <button
                  key={st.id}
                  type="button"
                  onClick={() => setSubTab(st.id)}
                  className={`relative cursor-pointer pb-2.5 text-xs font-semibold tracking-wider transition-colors ${
                    isAct ? 'text-white' : 'text-[#8ea3b8] hover:text-white'
                  }`}
                >
                  {st.label}
                  {isAct && <span className="absolute inset-x-0 bottom-0 h-[2px] bg-[#ece8e1]" />}
                </button>
              );
            })}
          </nav>
        )}

        {/* Top Player Nameplate & Match Source Toolbar */}
        <div className="mb-3 flex shrink-0 flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            {/* Mini Square Player Card Badge */}
            <div
              className="relative h-9 w-9 shrink-0 overflow-hidden border border-white/25 shadow-[0_2px_10px_rgba(0,0,0,0.45)]"
              title={equippedCard.nameJa}
            >
              <PlayerCardBannerArt card={equippedCard} variant="badge" showWatermark={false} />
            </div>

            <div className="flex items-center gap-2">
              <span className="text-lg font-black tracking-tight text-white">
                {playerName || 'AGENT-01'}
              </span>
              <button
                type="button"
                onClick={handleCopyPlayerName}
                title="プレイヤー名をコピー"
                className="cursor-pointer p-1 text-[#9fb1c2] transition-colors hover:text-white"
              >
                <CopyIcon className="h-3.5 w-3.5" />
              </button>
              {copiedId && (
                <span className="border border-[#18e6b8]/40 bg-[#18e6b8]/15 px-1.5 py-0.5 text-[10px] font-bold text-[#18e6b8]">
                  コピー済み
                </span>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {activeSubTab === 'career' && (
              <div className="flex border border-[#18e6b8]/35 bg-[#0e1923]">
                <button
                  type="button"
                  onClick={() => {
                    audioEngine.playUiClick(true);
                    setCareerViewMode('scoreboard');
                  }}
                  className={`cursor-pointer px-3 py-1.5 text-[11px] font-bold tracking-wider transition-colors ${
                    careerViewMode === 'scoreboard'
                      ? 'bg-[#18e6b8] text-[#08121a]'
                      : 'text-[#8ea3b8] hover:text-white'
                  }`}
                >
                  スコアボード
                </button>
                <button
                  type="button"
                  onClick={() => {
                    audioEngine.playUiClick(true);
                    setCareerViewMode('overview');
                  }}
                  className={`cursor-pointer px-3 py-1.5 text-[11px] font-bold tracking-wider transition-colors ${
                    careerViewMode === 'overview'
                      ? 'bg-[#18e6b8] text-[#08121a]'
                      : 'text-[#8ea3b8] hover:text-white'
                  }`}
                >
                  キャリア概要
                </button>
              </div>
            )}

            {activeSubTab !== 'leaderboard' && (
              <div className="flex border border-white/15 bg-[#0e1923]">
                <button
                  type="button"
                  onClick={() => {
                    setConfirmClear(false);
                    setSourceTab('local');
                  }}
                  className={`cursor-pointer px-3 py-1.5 text-[11px] font-bold tracking-wider transition-colors ${
                    sourceTab === 'local'
                      ? 'bg-[#ece8e1] text-[#0f1923]'
                      : 'text-[#8ea3b8] hover:text-white'
                  }`}
                >
                  ローカル戦績
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setConfirmClear(false);
                    setSourceTab('online');
                  }}
                  className={`cursor-pointer px-3 py-1.5 text-[11px] font-bold tracking-wider transition-colors ${
                    sourceTab === 'online'
                      ? 'bg-[#ece8e1] text-[#0f1923]'
                      : 'text-[#8ea3b8] hover:text-white'
                  }`}
                >
                  サーバー戦績
                </button>
              </div>
            )}

            <button
              type="button"
              onClick={() => void reload({ source: sourceTab, subTab: activeSubTab })}
              className="cursor-pointer border border-white/15 bg-[#121f2b] px-3 py-1.5 text-[11px] font-bold text-[#c9d6e2] transition-colors hover:border-white/35 hover:text-white"
            >
              更新
            </button>

            {activeSubTab === 'career' && sourceTab === 'local' && localRecords.length > 0 && !confirmClear && (
              <button
                type="button"
                onClick={() => setConfirmClear(true)}
                className="cursor-pointer border border-[#ff4655]/35 bg-[#31121a]/70 px-3 py-1.5 text-[11px] font-bold text-[#ff8a94] hover:bg-[#491823]"
              >
                履歴をリセット
              </button>
            )}

            {activeSubTab === 'career' && sourceTab === 'local' && confirmClear && (
              <div className="flex items-center gap-1.5 border border-[#ff4655]/50 bg-[#2a0f16] px-2.5 py-1 text-[11px]">
                <span className="text-white/90">ローカル履歴を削除しますか?</span>
                <button
                  type="button"
                  onClick={() => void handleClearAll()}
                  className="cursor-pointer bg-[#ff4655] px-2 py-0.5 font-bold text-white hover:bg-[#e53a48]"
                >
                  実行
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmClear(false)}
                  className="cursor-pointer border border-white/25 px-2 py-0.5 text-white/80 hover:text-white"
                >
                  取消
                </button>
              </div>
            )}
          </div>
        </div>

        {error && (
          <div className="mb-3 shrink-0 border border-[#ff4655]/45 bg-[#2a1017]/90 px-4 py-2 text-xs text-rose-200">
            {error}
          </div>
        )}

        {/* =====================================================================
            SUB-TAB 1A (DEFAULT): RANKED ALLY+ENEMY SCOREBOARD VIEW
           ===================================================================== */}
        {activeSubTab === 'career' && careerViewMode === 'scoreboard' && (
          <div className="grid min-h-0 flex-1 grid-cols-1 gap-4 lg:grid-cols-12">
            {/* LEFT COLUMN: COMPACT MATCH SELECTOR */}
            <aside className="flex min-h-0 flex-col border border-white/12 bg-[#0d1722]/90 lg:col-span-3">
              <div className="flex items-center justify-between border-b border-white/10 bg-[#09111a] px-3 py-2.5">
                <div>
                  <h2 className="text-xs font-bold tracking-wider text-white">対戦履歴</h2>
                  <p className="font-mono text-[10px] text-[#8ea3b8]">
                    全 {filteredRecords.length} 試合 · 選択してスコアボード表示
                  </p>
                </div>
                <select
                  value={modeFilter}
                  onChange={(e) => setModeFilter(e.target.value as 'ALL' | MatchQueueType)}
                  className="cursor-pointer border border-white/15 bg-[#101c28] px-2 py-1 text-[10px] font-bold text-[#dce6ef] outline-none hover:border-white/35"
                >
                  <option value="ALL">全モード</option>
                  <option value="competitive">コンペ</option>
                  <option value="swift_competitive">スイフトコンペ</option>
                  <option value="unrated">アンレート</option>
                  <option value="swiftplay">スイフト</option>
                  <option value="deathmatch">デスマッチ</option>
                  <option value="custom">カスタム</option>
                </select>
              </div>

              {loading ? (
                <div className="flex flex-1 items-center justify-center p-6 text-xs text-[#8ea3b8]">
                  戦績を読み込み中...
                </div>
              ) : filteredRecords.length === 0 ? (
                <div className="flex flex-1 flex-col items-center justify-center p-6 text-center text-xs text-[#8ea3b8]">
                  <p className="font-bold text-white">対戦履歴がありません</p>
                  <p className="mt-1 text-[11px]">
                    マッチをプレイすると、ここに各試合のスコアボードが記録されます。
                  </p>
                </div>
              ) : (
                <div className="flex-1 divide-y divide-white/8 overflow-y-auto">
                  {filteredRecords.map((rec) => {
                    const isSelected = selectedScoreboardRecord?.matchId === rec.matchId;
                    const isWin = rec.result === 'victory';
                    const isDefeat = rec.result === 'defeat';
                    const myScore =
                      rec.playerTeam === 'attackers' ? rec.attackersScore : rec.defendersScore;
                    const enemyScore =
                      rec.playerTeam === 'attackers' ? rec.defendersScore : rec.attackersScore;
                    const mapInfo = MAPS_DATA[rec.mapId] || MAPS_DATA.ascent;
                    const ag = AGENTS[rec.agentId] || AGENTS.jett;
                    const dateLabel = new Date(rec.timestamp).toLocaleDateString('ja-JP', {
                      month: 'numeric',
                      day: 'numeric',
                      hour: '2-digit',
                      minute: '2-digit',
                    });

                    return (
                      <button
                        key={rec.matchId}
                        type="button"
                        onClick={() => {
                          audioEngine.playUiClick(true);
                          setSelectedMatchId(rec.matchId);
                        }}
                        className={`relative flex w-full cursor-pointer items-center gap-2.5 px-3 py-2.5 text-left transition-colors ${
                          isSelected
                            ? 'bg-[#17303d] ring-1 ring-inset ring-[#18e6b8]/65'
                            : 'hover:bg-white/[0.04]'
                        }`}
                      >
                        <span
                          className={`absolute inset-y-0 left-0 w-1 ${
                            isWin ? 'bg-[#18e6b8]' : isDefeat ? 'bg-[#ff4655]' : 'bg-amber-300'
                          }`}
                        />
                        <div className="h-10 w-10 shrink-0 overflow-hidden border border-white/15 bg-[#09111a]">
                          <OfficialAgentImg
                            agentId={rec.agentId}
                            variant="display"
                            alt={ag.nameJa}
                            className="h-full w-full object-cover object-top"
                          />
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center justify-between gap-1">
                            <span
                              className={`text-[11px] font-black tracking-wide ${
                                isWin
                                  ? 'text-[#18e6b8]'
                                  : isDefeat
                                  ? 'text-[#ff5c69]'
                                  : 'text-amber-300'
                              }`}
                            >
                              {rec.mode === 'deathmatch'
                                ? isWin
                                  ? '1位'
                                  : 'DM'
                                : isWin
                                ? 'VICTORY'
                                : isDefeat
                                ? 'DEFEAT'
                                : 'DRAW'}
                            </span>
                            <span className="font-mono text-xs font-black text-white tabular-nums">
                              {rec.mode === 'deathmatch'
                                ? `${rec.kills}K`
                                : `${myScore} - ${enemyScore}`}
                            </span>
                          </div>
                          <div className="mt-0.5 flex items-center justify-between gap-1 text-[10px] text-[#b4c5d6]">
                            <span className="truncate font-semibold">
                              {mapInfo.nameJa} · {ag.nameJa}
                            </span>
                            <span className="shrink-0 font-mono text-white/90 tabular-nums">
                              {rec.kills}/{rec.deaths}/{rec.assists}
                            </span>
                          </div>
                          <div className="mt-0.5 font-mono text-[9px] text-[#7f94a8]">
                            {dateLabel}
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </aside>

            {/* RIGHT COLUMN: FULL RANKED SCOREBOARD (ALLIES + ENEMIES) */}
            <section className="flex min-h-0 flex-col border border-white/14 bg-[#0d1622]/94 lg:col-span-9">
              {selectedScoreboardRecord ? (
                (() => {
                  const rec = selectedScoreboardRecord;
                  const mapInfo = MAPS_DATA[rec.mapId] || MAPS_DATA.ascent;
                  const isWin = rec.result === 'victory';
                  const isDefeat = rec.result === 'defeat';
                  const myScore =
                    rec.playerTeam === 'attackers' ? rec.attackersScore : rec.defendersScore;
                  const enemyScore =
                    rec.playerTeam === 'attackers' ? rec.defendersScore : rec.attackersScore;
                  const queueType = resolveRecordQueue(rec);
                  const queueLabel =
                    queueType === 'competitive'
                      ? 'コンペティティブ'
                      : queueType === 'swift_competitive'
                      ? 'スイフトコンペティティブ'
                      : queueType === 'unrated'
                      ? 'アンレート'
                      : queueType === 'swiftplay'
                      ? 'スイフトプレイ'
                      : queueType === 'deathmatch'
                      ? 'デスマッチ'
                      : queueType === 'custom'
                      ? 'カスタムマッチ'
                      : 'プラクティス';

                  return (
                    <>
                      {/* Match Header Banner */}
                      <div className="relative shrink-0 overflow-hidden border-b border-white/12 px-5 py-3.5">
                        <img
                          src={mapInfo.splashUrl}
                          alt={mapInfo.codename}
                          referrerPolicy="no-referrer"
                          className="pointer-events-none absolute inset-0 h-full w-full object-cover opacity-22"
                        />
                        <div
                          className="pointer-events-none absolute inset-0"
                          style={{
                            background:
                              'linear-gradient(95deg, rgba(9,17,26,0.96) 0%, rgba(11,20,30,0.82) 55%, rgba(9,17,26,0.92) 100%)',
                          }}
                        />
                        <div className="relative z-10 flex flex-wrap items-center justify-between gap-3">
                          <div className="flex items-center gap-4">
                            <div>
                              <div className="flex items-center gap-2">
                                <span
                                  className={`font-valorant text-2xl font-bold leading-none tracking-[0.12em] ${
                                    isWin
                                      ? 'text-[#18e6b8]'
                                      : isDefeat
                                      ? 'text-[#ff4655]'
                                      : 'text-amber-300'
                                  }`}
                                >
                                  {isWin ? 'VICTORY' : isDefeat ? 'DEFEAT' : 'DRAW'}
                                </span>
                                <span className="border border-white/18 bg-white/5 px-2 py-0.5 text-[10px] font-bold text-[#dce6ef]">
                                  {queueLabel}
                                </span>
                              </div>
                              <div className="mt-1 text-xs text-[#9fb2c5]">
                                <strong className="text-white">{mapInfo.nameJa}</strong> ({mapInfo.codename})
                                {' · '}
                                {new Date(rec.timestamp).toLocaleString('ja-JP')}
                              </div>
                            </div>

                            <div className="border-l border-white/15 pl-4 font-mono tabular-nums">
                              <div className="text-[10px] text-[#8ea3b8]">SCORE (味方 - 敵)</div>
                              <div className="text-xl font-black leading-tight text-white">
                                {rec.mode === 'deathmatch' ? (
                                  `${rec.kills} KILLS`
                                ) : (
                                  <>
                                    <span className="text-[#18e6b8]">{myScore}</span>
                                    <span className="mx-1.5 text-white/40">-</span>
                                    <span className="text-[#ff5c69]">{enemyScore}</span>
                                  </>
                                )}
                              </div>
                            </div>
                          </div>

                          <div className="flex items-center gap-2">
                            <span className="hidden font-mono text-[10px] text-[#9fb2c5] sm:inline">
                              ソート: <strong className="text-[#18e6b8]">{sbSortKey.toUpperCase()}</strong> ({sbSortDir === 'desc' ? '降順' : '昇順'})
                            </span>
                            <button
                              type="button"
                              onClick={() => {
                                audioEngine.playUiClick(true);
                                setDetailModalRecord(rec);
                              }}
                              className="cursor-pointer border border-white/25 bg-[#122230] px-3 py-1.5 text-[11px] font-bold text-white transition-colors hover:border-[#18e6b8] hover:text-[#18e6b8]"
                            >
                              詳細リザルトを開く
                            </button>
                          </div>
                        </div>
                      </div>

                      {/* Full Ranked Scoreboard Table (Allies + Enemies Sorted by Performance) */}
                      <div className="min-h-0 flex-1 overflow-auto">
                        {!rankedScoreboardData.hasFullRoster && (
                          <div className="border-b border-amber-400/25 bg-amber-400/10 px-4 py-1.5 text-[11px] text-amber-200">
                            ※ この試合は旧形式のため本人の戦績のみ表示しています。新しい試合では敵・味方全員（最大10名）の順位表が表示されます。
                          </div>
                        )}
                        <table className="w-full border-collapse text-left text-xs">
                          <thead className="sticky top-0 z-10 border-b border-white/15 bg-[#09111a] font-mono text-[10px] tracking-[0.14em] text-[#9fb2c5]">
                            <tr>
                              <th className="w-11 px-3 py-3 text-center">順位</th>
                              <th className="px-4 py-3">プレイヤー / エージェント</th>
                              <th className="px-3 py-3">味方 / 敵</th>
                              {(
                                [
                                  { key: 'acs', label: 'ACS' },
                                  { key: 'kills', label: 'K' },
                                  { key: 'deaths', label: 'D' },
                                  { key: 'assists', label: 'A' },
                                  { key: 'kd', label: 'K/D' },
                                  { key: 'damageDealt', label: 'ダメージ' },
                                  { key: 'firstKills', label: 'FK' },
                                  { key: 'spikePlants', label: '設置' },
                                  { key: 'spikeDefuses', label: '解除' },
                                ] as Array<{
                                  key:
                                    | 'acs'
                                    | 'kills'
                                    | 'deaths'
                                    | 'assists'
                                    | 'kd'
                                    | 'damageDealt'
                                    | 'firstKills'
                                    | 'spikePlants'
                                    | 'spikeDefuses';
                                  label: string;
                                }>
                              ).map((col) => (
                                <th key={col.key} className="px-3 py-3 text-right">
                                  <button
                                    type="button"
                                    onClick={() => toggleScoreboardSort(col.key)}
                                    className={`cursor-pointer font-bold hover:text-white ${
                                      sbSortKey === col.key ? 'text-[#18e6b8] underline' : ''
                                    }`}
                                  >
                                    {col.label}
                                    {sbSortKey === col.key ? (sbSortDir === 'desc' ? ' ▼' : ' ▲') : ''}
                                  </button>
                                </th>
                              ))}
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-white/8 font-mono tabular-nums">
                            {rankedScoreboardData.rows.map((p, idx) => {
                              const ag = AGENTS[p.agentId] || AGENTS.jett;
                              const isAlly = p.team === rec.playerTeam;
                              const isMatchMvp = rankedScoreboardData.matchMvpId === p.id;
                              const isTeamMvp =
                                !isMatchMvp &&
                                (rankedScoreboardData.myTeamMvpId === p.id ||
                                  rankedScoreboardData.enemyTeamMvpId === p.id);
                              const acsVal = p.acs ?? p.kills * 220 + p.assists * 40;
                              const dmgVal = p.damageDealt ?? p.kills * 145;

                              return (
                                <tr
                                  key={`${p.id}_${idx}`}
                                  className={
                                    p.isPlayer
                                      ? 'bg-[#18e6b8]/16 ring-1 ring-inset ring-[#18e6b8]/45'
                                      : isAlly
                                      ? 'bg-[#0f242e]/55 hover:bg-[#14303d]/70'
                                      : 'bg-[#261219]/50 hover:bg-[#331822]/65'
                                  }
                                >
                                  <td className="px-3 py-2.5 text-center font-black">
                                    <span
                                      className={
                                        idx === 0
                                          ? 'text-amber-300'
                                          : idx === 1
                                          ? 'text-slate-200'
                                          : idx === 2
                                          ? 'text-amber-500'
                                          : 'text-[#8ea3b8]'
                                      }
                                    >
                                      #{idx + 1}
                                    </span>
                                  </td>
                                  <td className="px-4 py-2.5 font-sans">
                                    <div className="flex items-center gap-2.5">
                                      <OfficialAgentImg
                                        agentId={p.agentId}
                                        variant="display"
                                        alt={ag.nameJa}
                                        className="h-8 w-8 shrink-0 border border-white/15 bg-[#0a121b] object-contain object-bottom"
                                      />
                                      <div className="min-w-0">
                                        <div className="flex flex-wrap items-center gap-1.5 font-bold text-white">
                                          <span className="truncate">{p.name}</span>
                                          {p.isPlayer && (
                                            <span className="bg-[#18e6b8]/20 px-1.5 py-0.5 font-mono text-[9px] font-bold text-[#18e6b8]">
                                              YOU
                                            </span>
                                          )}
                                          {isMatchMvp && (
                                            <span className="bg-amber-400 px-1.5 py-0.5 font-mono text-[9px] font-black text-[#09111a]">
                                              MATCH MVP
                                            </span>
                                          )}
                                          {isTeamMvp && (
                                            <span className="border border-white/30 px-1.5 py-0.5 font-mono text-[9px] text-white/85">
                                              TEAM MVP
                                            </span>
                                          )}
                                        </div>
                                        <div className="text-[10px] text-[#9fb2c5]">{ag.nameJa}</div>
                                      </div>
                                    </div>
                                  </td>
                                  <td className="px-3 py-2.5">
                                    <div className="flex items-center gap-1.5">
                                      <span
                                        className={`px-1.5 py-0.5 font-sans text-[10px] font-bold ${
                                          isAlly
                                            ? 'bg-[#18e6b8]/20 text-[#18e6b8]'
                                            : 'bg-[#ff4655]/20 text-[#ff6a78]'
                                        }`}
                                      >
                                        {isAlly ? '味方' : '敵'}
                                      </span>
                                      <span
                                        className={`text-[10px] font-bold ${
                                          p.team === 'attackers'
                                            ? 'text-[#ff7a85]'
                                            : 'text-[#7be6d0]'
                                        }`}
                                      >
                                        {p.team === 'attackers' ? 'ATK' : 'DEF'}
                                      </span>
                                    </div>
                                  </td>
                                  <td className="px-3 py-2.5 text-right font-black text-amber-300">
                                    {acsVal}
                                  </td>
                                  <td className="px-3 py-2.5 text-right font-bold text-white">
                                    {p.kills}
                                  </td>
                                  <td className="px-3 py-2.5 text-right text-white/80">
                                    {p.deaths}
                                  </td>
                                  <td className="px-3 py-2.5 text-right text-white/80">
                                    {p.assists}
                                  </td>
                                  <td className="px-3 py-2.5 text-right font-bold text-[#18e6b8]">
                                    {(p.kills / Math.max(1, p.deaths)).toFixed(2)}
                                  </td>
                                  <td className="px-3 py-2.5 text-right text-white">
                                    {dmgVal.toLocaleString()}
                                  </td>
                                  <td className="px-3 py-2.5 text-right text-white/90">
                                    {p.firstKills ?? 0}
                                  </td>
                                  <td className="px-3 py-2.5 text-right text-white/90">
                                    {p.spikePlants ?? 0}
                                  </td>
                                  <td className="px-3 py-2.5 text-right text-white/90">
                                    {p.spikeDefuses ?? 0}
                                  </td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>
                    </>
                  );
                })()
              ) : (
                <div className="flex flex-1 flex-col">
                  <div className="border-b border-white/12 bg-[#09111a] px-5 py-3">
                    <div className="font-valorant text-xl font-bold tracking-wider text-white">
                      MATCH SCOREBOARD · 敵・味方 戦績順位表
                    </div>
                    <div className="text-[11px] text-[#8ea3b8]">
                      K / D / A・ACS・ダメージ順のスコアボード（敵・味方全員）
                    </div>
                  </div>
                  <div className="flex flex-1 flex-col items-center justify-center p-10 text-center">
                    <ValorantMark className="h-10 w-10 text-white/20" />
                    <p className="mt-3 text-sm font-bold text-white">
                      まだ表示できる試合スコアボードがありません
                    </p>
                    <p className="mt-1.5 max-w-md text-xs leading-relaxed text-[#9fb2c5]">
                      マッチを1試合プレイすると、味方・敵を含めた全プレイヤーのKDA・ACS順位スコアボードがここに自動で表示されます。
                    </p>
                  </div>
                </div>
              )}
            </section>
          </div>
        )}

        {/* =====================================================================
            SUB-TAB 1B: CAREER 3-COLUMN OVERVIEW HUB
           ===================================================================== */}
        {activeSubTab === 'career' && careerViewMode === 'overview' && (
          <div className="grid min-h-0 flex-1 grid-cols-1 gap-5 lg:grid-cols-12">
            {/* LEFT COLUMN: AGENT MASTERY (Top 3 Agents) */}
            <section className="flex min-h-0 flex-col lg:col-span-3">
              <div className="mb-2 flex items-center justify-between">
                <h2 className="text-[13px] font-semibold tracking-wide text-[#c9d4de]">
                  エージェント マスタリー
                </h2>
                {agentFilter !== 'ALL' && (
                  <button
                    type="button"
                    onClick={() => setAgentFilter('ALL')}
                    className="cursor-pointer text-[11px] font-semibold text-[#18e6b8] hover:underline"
                  >
                    絞込解除
                  </button>
                )}
              </div>

              <div className="flex min-h-0 flex-1 flex-col gap-2.5">
                {masteryAgents.map((item) => {
                  const isSelected = agentFilter === item.agentId;
                  return (
                    <button
                      key={item.agentId}
                      type="button"
                      onClick={() =>
                        setAgentFilter((cur) => (cur === item.agentId ? 'ALL' : item.agentId))
                      }
                      className={`group relative flex min-h-[112px] flex-1 cursor-pointer flex-col justify-end overflow-hidden border text-left transition-all ${
                        isSelected
                          ? 'border-[#18e6b8] shadow-[0_0_0_1px_rgba(24,230,184,0.45)]'
                          : 'border-white/12 hover:border-white/35'
                      }`}
                      style={{
                        background: `linear-gradient(155deg, ${item.agent.accentHex}24 0%, #101d28 55%, #0c141d 100%)`,
                      }}
                    >
                      {/* Cropped Agent Portrait Background */}
                      <div className="pointer-events-none absolute inset-0 overflow-hidden">
                        <OfficialAgentImg
                          agentId={item.agentId}
                          variant="bust"
                          alt={item.agent.nameJa}
                          className="h-full w-full object-cover object-top transition-transform duration-300 group-hover:scale-105"
                        />
                        <div
                          className="absolute inset-0"
                          style={{
                            background:
                              'linear-gradient(180deg, rgba(12,20,28,0.12) 0%, rgba(12,20,28,0.45) 58%, rgba(10,18,26,0.94) 100%)',
                          }}
                        />
                      </div>

                      {/* Bottom Tinted Strip Matching Screenshot 8 */}
                      <div
                        className="relative z-10 flex items-center justify-between border-t border-white/15 px-3 py-2"
                        style={{
                          background: `linear-gradient(90deg, ${item.agent.accentHex}4d 0%, rgba(13, 22, 31, 0.88) 78%)`,
                        }}
                      >
                        <div className="flex items-center gap-2.5">
                          <span className="val-hex-badge flex h-6 w-6 shrink-0 items-center justify-center border border-[#4be6c5]/70 bg-[#0d1f26] font-mono text-[11px] font-black text-[#4be6c5] tabular-nums">
                            {item.level}
                          </span>
                          <span className="text-[15px] font-bold tracking-wide text-white">
                            {item.agent.nameJa}
                          </span>
                        </div>
                        <div className="text-right font-mono text-[10px] text-white/75 tabular-nums">
                          {item.matches > 0 ? `${item.matches}戦 · ${item.winPct}%` : '未プレイ'}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </section>

            {/* CENTER COLUMN: MATCH HISTORY LIST */}
            <section className="flex min-h-0 flex-col lg:col-span-6">
              <h2 className="mb-2 text-[13px] font-semibold tracking-wide text-[#c9d4de]">
                対戦履歴
              </h2>

              {/* Filter & Summary Switch Row matching Screenshot 8 */}
              <div className="mb-2 flex shrink-0 flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <select
                    value={modeFilter}
                    onChange={(e) => setModeFilter(e.target.value as typeof modeFilter)}
                    aria-label="モード絞り込み"
                    className="h-8 min-w-[180px] cursor-pointer border border-white/15 bg-[#1c2630] px-3 text-xs font-medium text-[#e5ebf1] focus:border-[#4be6c5] focus:outline-none"
                  >
                    <option value="ALL">すべてのモード</option>
                    <option value="competitive">コンペティティブ</option>
                    <option value="swift_competitive">スイフトコンペティティブ</option>
                    <option value="unrated">アンレート</option>
                    <option value="swiftplay">スイフトプレイ</option>
                    <option value="deathmatch">デスマッチ</option>
                    <option value="custom">カスタムゲーム</option>
                  </select>

                  <button
                    type="button"
                    onClick={() => setShowExtraFilters((v) => !v)}
                    className={`h-8 cursor-pointer border px-2.5 text-[11px] font-semibold transition-colors ${
                      showExtraFilters || hasActiveFilter
                        ? 'border-[#18e6b8]/60 bg-[#18e6b8]/15 text-[#67ecd0]'
                        : 'border-white/15 bg-[#15202b] text-[#9fb1c2] hover:text-white'
                    }`}
                  >
                    絞り込み
                    {hasActiveFilter ? ' ●' : ''}
                  </button>
                </div>

                {/* VALORANT-style Switch Toggle (Toggles Summary Analytics Bar) */}
                <button
                  type="button"
                  role="switch"
                  aria-checked={showStatsSummary}
                  onClick={() => {
                    audioEngine.playUiClick(true);
                    setShowStatsSummary((v) => !v);
                  }}
                  className="flex cursor-pointer items-center gap-2.5 text-[11px] text-[#b4c2d0] hover:text-white"
                >
                  <span
                    className={`relative flex h-4 w-8 items-center border transition-colors ${
                      showStatsSummary
                        ? 'border-[#18e6b8] bg-[#18e6b8]/25'
                        : 'border-white/35 bg-[#111922]'
                    }`}
                  >
                    <span
                      className={`h-2.5 w-2.5 rotate-45 transition-transform ${
                        showStatsSummary
                          ? 'translate-x-4 bg-[#18e6b8]'
                          : 'translate-x-1 bg-white/75'
                      }`}
                    />
                  </span>
                  <span>集計サマリーを表示</span>
                </button>
              </div>

              {/* Optional Expanded Filters (Map / Agent / Result / Period) */}
              {showExtraFilters && (
                <div className="mb-2 flex shrink-0 flex-wrap items-center gap-1.5 border border-white/12 bg-[#101c27] p-2">
                  <select
                    value={mapFilter}
                    onChange={(e) => setMapFilter(e.target.value as typeof mapFilter)}
                    aria-label="マップ絞り込み"
                    className="cursor-pointer border border-white/15 bg-[#192836] px-2 py-1 text-[11px] text-white focus:border-[#4be6c5] focus:outline-none"
                  >
                    <option value="ALL">すべてのマップ</option>
                    {MAP_IDS.map((mId) => (
                      <option key={mId} value={mId}>
                        {MAPS_DATA[mId].nameJa}
                      </option>
                    ))}
                  </select>

                  <select
                    value={agentFilter}
                    onChange={(e) => setAgentFilter(e.target.value as typeof agentFilter)}
                    aria-label="エージェント絞り込み"
                    className="cursor-pointer border border-white/15 bg-[#192836] px-2 py-1 text-[11px] text-white focus:border-[#4be6c5] focus:outline-none"
                  >
                    <option value="ALL">すべてのエージェント</option>
                    {AGENT_IDS.map((aId) => (
                      <option key={aId} value={aId}>
                        {AGENTS[aId].nameJa}
                      </option>
                    ))}
                  </select>

                  <select
                    value={resultFilter}
                    onChange={(e) => setResultFilter(e.target.value as typeof resultFilter)}
                    aria-label="勝敗絞り込み"
                    className="cursor-pointer border border-white/15 bg-[#192836] px-2 py-1 text-[11px] text-white focus:border-[#4be6c5] focus:outline-none"
                  >
                    <option value="ALL">すべての勝敗</option>
                    <option value="victory">VICTORY</option>
                    <option value="defeat">DEFEAT</option>
                    <option value="draw">DRAW</option>
                  </select>

                  <select
                    value={periodFilter}
                    onChange={(e) => setPeriodFilter(e.target.value as typeof periodFilter)}
                    aria-label="期間絞り込み"
                    className="cursor-pointer border border-white/15 bg-[#192836] px-2 py-1 text-[11px] text-white focus:border-[#4be6c5] focus:outline-none"
                  >
                    <option value="ALL">全期間</option>
                    <option value="7D">直近7日</option>
                    <option value="30D">直近30日</option>
                  </select>

                  {hasActiveFilter && (
                    <button
                      type="button"
                      onClick={clearAllFilters}
                      className="ml-auto cursor-pointer border border-white/15 px-2 py-1 text-[10px] font-bold text-[#ff8a94] hover:border-[#ff4655]/50"
                    >
                      クリア
                    </button>
                  )}
                </div>
              )}

              {/* Optional KPI Summary Strip */}
              {showStatsSummary && (
                <div className="mb-2 grid shrink-0 grid-cols-3 gap-1.5 border border-white/15 bg-[#0e1a26] p-2.5 font-mono tabular-nums sm:grid-cols-6">
                  <div className="bg-black/25 px-2 py-1.5">
                    <div className="text-[9px] text-white/50">MATCHES</div>
                    <div className="text-sm font-black text-white">
                      {summary.totalMatches}{' '}
                      <span className="text-[10px] font-normal text-white/60">
                        ({summary.wins}W-{summary.losses}L)
                      </span>
                    </div>
                  </div>
                  <div className="bg-black/25 px-2 py-1.5">
                    <div className="text-[9px] text-white/50">WIN RATE</div>
                    <div className="text-sm font-black text-[#18e6b8]">{summary.winRatePct}%</div>
                  </div>
                  <div className="bg-black/25 px-2 py-1.5">
                    <div className="text-[9px] text-white/50">AVG ACS</div>
                    <div className="text-sm font-black text-amber-300">{summary.avgAcs}</div>
                  </div>
                  <div className="bg-black/25 px-2 py-1.5">
                    <div className="text-[9px] text-white/50">K / D</div>
                    <div className="text-sm font-black text-white">{summary.kdRatio.toFixed(2)}</div>
                  </div>
                  <div className="bg-black/25 px-2 py-1.5">
                    <div className="text-[9px] text-white/50">HEADSHOT %</div>
                    <div className="text-sm font-black text-white">{summary.headshotPct}%</div>
                  </div>
                  <div className="bg-black/25 px-2 py-1.5">
                    <div className="text-[9px] text-white/50">TOP WEAPON</div>
                    <div className="truncate text-xs font-black text-[#67ecd0]">
                      {(() => {
                        const top = Object.entries(summary.weaponBreakdown).sort(
                          (a, b) => b[1] - a[1]
                        )[0];
                        return top
                          ? WEAPONS[top[0] as WeaponId]?.name || top[0].toUpperCase()
                          : '—';
                      })()}
                    </div>
                  </div>
                </div>
              )}

              {/* Scrollable Horizontal Match History Rows */}
              {loading ? (
                <div className="flex flex-1 items-center justify-center border border-white/10 bg-[#0d1924]/70 text-xs text-white/60">
                  戦績を読み込み中...
                </div>
              ) : filteredRecords.length === 0 ? (
                <div className="flex flex-1 flex-col items-center justify-center border border-white/10 bg-[#0d1924]/70 p-8 text-center">
                  <div className="text-sm font-bold text-white">条件に一致するマッチ履歴がありません</div>
                  <p className="mt-2 max-w-md text-xs text-white/60">
                    コンペティティブ・アンレート・スイフトプレイ・デスマッチ・カスタムマッチを完了すると対戦履歴が記録されます。
                  </p>
                  {hasActiveFilter && (
                    <button
                      type="button"
                      onClick={clearAllFilters}
                      className="mt-4 cursor-pointer border border-white/25 bg-white/10 px-4 py-1.5 text-xs font-bold text-white hover:bg-white/20"
                    >
                      フィルターをリセット
                    </button>
                  )}
                </div>
              ) : (
                <div className="min-h-0 flex-1 space-y-1.5 overflow-y-auto pr-1.5 [&::-webkit-scrollbar-thumb]:bg-white/75 [&::-webkit-scrollbar-track]:bg-white/10 [&::-webkit-scrollbar]:w-1.5">
                  {filteredRecords.map((rec, idx) => {
                    const mapInfo = MAPS_DATA[rec.mapId] || MAPS_DATA.ascent;
                    const isWin = rec.result === 'victory';
                    const isDefeat = rec.result === 'defeat';
                    const scoreVal = rec.acs ?? rec.kills * 220 + rec.assists * 40;
                    const recQueue = resolveRecordQueue(rec);
                    const isCompRec = isRankedQueueType(recQueue);
                    const recRankInfo = getRankInfoFromRr(
                      typeof rec.rankAfterRr === 'number' ? rec.rankAfterRr : prog.totalRr,
                      isCompRec || Boolean(prog.isRankedPlaced)
                    );
                    const compRrDelta =
                      typeof rec.rrDelta === 'number'
                        ? rec.rrDelta
                        : isWin
                          ? Math.min(40, Math.max(10, Math.round(scoreVal / 14)))
                          : isDefeat
                            ? -Math.min(30, Math.max(5, 28 - Math.round(scoreVal / 25)))
                            : 0;
                    const rrLabel = isCompRec
                      ? compRrDelta > 40
                        ? '認定'
                        : `${compRrDelta >= 0 ? '+' : ''}${compRrDelta}`
                      : recQueue === 'custom'
                        ? 'CUST'
                        : recQueue === 'deathmatch'
                          ? 'DM'
                          : recQueue === 'unrated'
                            ? 'UNRT'
                            : 'SWFT';

                    const rowBg = isWin
                      ? 'linear-gradient(90deg, #10393b 0%, #0e3036 52%, #0a1f27 100%)'
                      : isDefeat
                        ? 'linear-gradient(90deg, #4b1826 0%, #3a1420 52%, #231018 100%)'
                        : 'linear-gradient(90deg, #27313d 0%, #1e2732 52%, #141b24 100%)';

                    const fadeEdgeColor = isWin ? '#0e3036' : isDefeat ? '#3a1420' : '#1e2732';
                    const myScore =
                      rec.playerTeam === 'attackers' ? rec.attackersScore : rec.defendersScore;
                    const enemyScore =
                      rec.playerTeam === 'attackers' ? rec.defendersScore : rec.attackersScore;

                    return (
                      <div
                        key={`${rec.matchId}_${rec.userId || idx}`}
                        role="button"
                        tabIndex={0}
                        onClick={() => setDetailModalRecord(rec)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            setDetailModalRecord(rec);
                          }
                        }}
                        className="group relative flex h-[62px] w-full cursor-pointer items-stretch overflow-hidden border-y border-white/10 transition-all hover:brightness-110 sm:h-[66px]"
                        style={{ background: rowBg }}
                      >
                        {/* Accent Edge Stripe */}
                        <div
                          className={`w-[3px] shrink-0 ${
                            isWin
                              ? 'bg-[#18e6b8]'
                              : isDefeat
                                ? 'bg-[#ff4655]'
                                : 'bg-amber-300'
                          }`}
                        />

                        {/* Square Agent Portrait */}
                        <div className="relative h-full w-[58px] shrink-0 overflow-hidden bg-[#0a131c] sm:w-[64px]">
                          <OfficialAgentImg
                            agentId={rec.agentId}
                            variant="display"
                            alt={AGENTS[rec.agentId]?.nameJa || rec.agentId}
                            className="h-full w-full object-cover object-top"
                          />
                        </div>

                        {/* Queue / Rank Emblem */}
                        <div className="flex w-[54px] shrink-0 flex-col items-center justify-center sm:w-[60px]">
                          <RankBadgeIcon
                            imageUrl={recRankInfo.tier.imageUrl}
                            alt={recRankInfo.tier.nameJa}
                            className={`h-6 w-6 drop-shadow-[0_2px_6px_rgba(0,0,0,0.45)] ${
                              isCompRec ? '' : 'opacity-65'
                            }`}
                          />
                          <span
                            className={`mt-0.5 font-mono text-[9px] font-bold tabular-nums ${
                              isCompRec
                                ? compRrDelta > 0
                                  ? 'text-[#18e6b8]'
                                  : compRrDelta < 0
                                    ? 'text-[#ff5c69]'
                                    : 'text-[#f5d16c]'
                                : 'text-white/60'
                            }`}
                          >
                            {rrLabel}
                          </span>
                        </div>

                        {/* KDA & SCORE */}
                        <div className="flex w-[124px] shrink-0 flex-col justify-center font-mono tabular-nums sm:w-[144px]">
                          <div className="text-[9px] font-semibold tracking-wider text-white/50">
                            KDA
                          </div>
                          <div className="text-[13px] font-bold leading-tight text-white">
                            {rec.kills} / {rec.deaths} / {rec.assists}
                          </div>
                          <div className="text-[10px] font-medium text-white/70">
                            SCORE {scoreVal.toLocaleString()}
                          </div>
                        </div>

                        {/* Centered VICTORY / DEFEAT + Score */}
                        <div className="z-10 flex flex-1 flex-col items-center justify-center px-2 text-center">
                          <div className="flex items-center gap-1.5">
                            <span
                              className={`text-sm font-black tracking-[0.06em] ${
                                isWin
                                  ? 'text-[#2de8c0]'
                                  : isDefeat
                                    ? 'text-[#ff4655]'
                                    : 'text-amber-300'
                              }`}
                            >
                              {rec.mode === 'deathmatch'
                                ? isWin
                                  ? '1位'
                                  : `${rec.result === 'defeat' ? '敗北' : rec.result.toUpperCase()}`
                                : rec.result.toUpperCase()}
                            </span>
                            {rec.isMatchMvp && (
                              <span className="border border-amber-300/45 bg-amber-400/15 px-1 py-0.2 text-[9px] font-black text-amber-200">
                                MVP
                              </span>
                            )}
                          </div>
                          <div className="font-mono text-xs font-bold text-white/95 tabular-nums">
                            {rec.mode === 'deathmatch'
                              ? `${rec.kills} KILLS`
                              : `${myScore}-${enemyScore}`}
                          </div>
                        </div>

                        {/* Right-Fading Map Splash Thumbnail */}
                        <div className="relative hidden w-[150px] shrink-0 overflow-hidden sm:block md:w-[185px]">
                          <img
                            src={mapInfo.listIconUrl || mapInfo.splashUrl}
                            alt=""
                            referrerPolicy="no-referrer"
                            onError={(e) => {
                              const img = e.currentTarget;
                              if (
                                img.dataset.fallbackApplied !== '1' &&
                                mapInfo.splashUrl &&
                                img.src !== mapInfo.splashUrl
                              ) {
                                img.dataset.fallbackApplied = '1';
                                img.src = mapInfo.splashUrl;
                              } else {
                                img.style.opacity = '0';
                              }
                            }}
                            className="h-full w-full object-cover opacity-85 transition-transform duration-300 group-hover:scale-105"
                          />
                          <div
                            className="pointer-events-none absolute inset-0"
                            style={{
                              background: `linear-gradient(90deg, ${fadeEdgeColor} 0%, ${fadeEdgeColor}cc 18%, transparent 65%)`,
                            }}
                          />
                          <div className="pointer-events-none absolute bottom-1 right-2 font-mono text-[9px] font-bold tracking-widest text-white/70">
                            {mapInfo.codename}
                          </div>
                        </div>

                        {/* Far-Right Detail Inspect Button */}
                        <div className="flex w-[34px] shrink-0 items-center justify-center border-l border-white/10 bg-black/25 text-white/70 transition-colors group-hover:bg-white/15 group-hover:text-white">
                          <ExpandArrowsIcon className="h-3.5 w-3.5" />
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>

            {/* RIGHT COLUMN: COMPETITIVE RANK CARD */}
            <section className="flex min-h-0 flex-col lg:col-span-3">
              <div className="mb-2 flex items-center justify-between">
                <h2 className="text-[13px] font-semibold tracking-wide text-[#c9d4de]">
                  コンペティティブ
                </h2>
                <button
                  type="button"
                  onClick={() => setShowRankTooltip((v) => !v)}
                  title="ランク説明"
                  className="flex h-4 w-4 cursor-pointer items-center justify-center rounded-full border border-white/30 text-[10px] font-bold text-[#9fb1c2] hover:border-white hover:text-white"
                >
                  i
                </button>
              </div>

              <div
                className="relative flex min-h-0 flex-1 flex-col items-center justify-between overflow-hidden border border-white/15 px-5 py-6 text-center"
                style={{
                  background:
                    'radial-gradient(ellipse 90% 42% at 50% 10%, rgba(255,255,255,0.14) 0%, rgba(36, 46, 56, 0.92) 48%, #101821 100%)',
                }}
              >
                {/* Decorative vertical subtle edge frame */}
                <div className="pointer-events-none absolute inset-x-4 top-6 bottom-6 border-x border-white/8" />

                {showRankTooltip && (
                  <div className="relative z-20 mb-2 w-full border border-[#4be6c5]/35 bg-[#0a141d]/95 p-2.5 text-left text-[11px] leading-relaxed text-[#c9d6e2]">
                    最初はランク無しから開始し、コンペまたはスイフトコンペを1戦プレイすると戦績（K/D・キル数・スキル使用）に応じてアイアン〜プラチナに認定されます。以降は勝利 +10〜+40 RR、敗北 -5〜-30 RR が変動します。
                  </div>
                )}

                <div className="relative z-10 my-auto flex w-full flex-col items-center">
                  <div className="relative flex h-28 w-28 items-center justify-center rounded-full border border-white/12 bg-black/25 shadow-[0_10px_28px_rgba(0,0,0,0.45)]">
                    <RankBadgeIcon
                      imageUrl={rankInfo.tier.imageUrl}
                      alt={rankInfo.tier.nameJa}
                      className="h-24 w-24 drop-shadow-[0_6px_16px_rgba(0,0,0,0.65)]"
                    />
                  </div>

                  <div
                    className="mt-4 text-2xl font-black tracking-wide"
                    style={{ color: rankInfo.tier.accent }}
                  >
                    {rankInfo.isUnranked ? 'ランク無し' : rankInfo.tier.nameJa}
                  </div>

                  {rankInfo.isUnranked ? (
                    <p className="mt-2 max-w-[230px] text-[11px] leading-relaxed text-[#9fb1c2]">
                      コンペティティブまたはスイフトコンペティティブを1戦プレイすると、戦績に応じてアイアン〜プラチナに認定されます。
                    </p>
                  ) : (
                    <p className="mt-1 font-mono text-[11px] text-[#9fb1c2] tabular-nums">
                      TOTAL RR {prog.totalRr.toLocaleString()} · {rankInfo.tier.name}
                    </p>
                  )}

                  {/* Horizontal RR Progress Bar */}
                  <div className="mt-4 w-full max-w-[210px]">
                    <div className="h-[4px] w-full overflow-hidden bg-white/15">
                      <div
                        className="h-full bg-[#18e6b8] transition-all"
                        style={{
                          width: `${rankInfo.isUnranked ? 0 : Math.max(4, Math.min(100, rankInfo.rrInTier))}%`,
                        }}
                      />
                    </div>
                    <div className="mt-1.5 flex items-center justify-between font-mono text-[10px] text-[#8ea3b8] tabular-nums">
                      <span>RANK RATING</span>
                      <span className="font-bold text-white">
                        {rankInfo.isUnranked ? '未認定' : `${rankInfo.rrInTier} / 100`}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Compact Competitive Metrics Strip at bottom of card */}
                <div className="relative z-10 mt-4 grid w-full grid-cols-3 gap-1.5 border-t border-white/12 pt-4 font-mono tabular-nums">
                  <div className="bg-black/25 px-2 py-2">
                    <div className="text-[9px] text-[#8ea3b8]">コンペ勝利</div>
                    <div className="text-sm font-black text-white">
                      {compSummary.wins}
                      <span className="text-[10px] font-normal text-white/50">
                        /{compSummary.totalMatches}
                      </span>
                    </div>
                  </div>
                  <div className="bg-black/25 px-2 py-2">
                    <div className="text-[9px] text-[#8ea3b8]">勝率</div>
                    <div className="text-sm font-black text-[#18e6b8]">
                      {competitiveRecords.length > 0
                        ? `${compSummary.winRatePct}%`
                        : `${allSummary.winRatePct}%`}
                    </div>
                  </div>
                  <div className="bg-black/25 px-2 py-2">
                    <div className="text-[9px] text-[#8ea3b8]">K / D</div>
                    <div className="text-sm font-black text-white">
                      {(competitiveRecords.length > 0
                        ? compSummary.kdRatio
                        : allSummary.kdRatio
                      ).toFixed(2)}
                    </div>
                  </div>
                </div>
              </div>
            </section>
          </div>
        )}

        {/* =====================================================================
            SUB-TAB 2: RANK OVERVIEW
           ===================================================================== */}
        {activeSubTab === 'rank_overview' && (
          <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto pr-1">
            <div className="grid grid-cols-1 gap-4 border border-white/15 bg-[#101c27]/90 p-5 md:grid-cols-3">
              <div className="flex items-center gap-4">
                <RankBadgeIcon
                  imageUrl={rankInfo.tier.imageUrl}
                  alt={rankInfo.tier.nameJa}
                  className="h-20 w-20"
                />
                <div>
                  <div className="font-mono text-[10px] tracking-[0.2em] text-[#8ea3b8]">
                    CURRENT COMPETITIVE RANK
                  </div>
                  <div
                    className="mt-1 text-2xl font-black"
                    style={{ color: rankInfo.tier.accent }}
                  >
                    {rankInfo.tier.nameJa}
                  </div>
                  <div className="mt-1 font-mono text-xs text-white/80 tabular-nums">
                    {rankInfo.isUnranked
                      ? '1戦プレイでアイアン〜プラチナに認定'
                      : `${rankInfo.rrInTier} / 100 RR · 累計 ${prog.totalRr} RR`}
                  </div>
                </div>
              </div>

              <div className="flex flex-col justify-center border-white/10 md:border-l md:pl-5">
                <div className="text-[11px] font-bold text-[#8ea3b8]">コンペティティブ戦績</div>
                <div className="mt-1 flex items-baseline gap-4 font-mono tabular-nums">
                  <span className="text-2xl font-black text-white">{compSummary.wins}勝</span>
                  <span className="text-sm text-[#18e6b8]">勝率 {compSummary.winRatePct}%</span>
                  <span className="text-sm text-white/75">KD {compSummary.kdRatio.toFixed(2)}</span>
                </div>
              </div>

              <div className="flex flex-col justify-center border-white/10 md:border-l md:pl-5">
                <div className="text-[11px] font-bold text-[#8ea3b8]">通算ベストハイライト</div>
                <div className="mt-1 flex items-center gap-3 font-mono text-xs tabular-nums">
                  <RankBadgeIcon
                    imageUrl={legacyHighlights.peakTier.imageUrl}
                    alt={legacyHighlights.peakTier.nameJa}
                    className="h-9 w-9"
                  />
                  <div>
                    <div className="font-bold text-white">
                      最高ランク: {legacyHighlights.peakTier.nameJa}
                    </div>
                    <div className="text-[#8ea3b8]">
                      最大キル {legacyHighlights.bestKills} · 最大ACS {legacyHighlights.bestAcs}
                    </div>
                  </div>
                </div>
              </div>
            </div>

            <div>
              <h3 className="mb-2 text-xs font-bold tracking-[0.18em] text-[#9fb1c2]">
                RANK TIER LADDER (全 {RANK_TIERS.length} ティア)
              </h3>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-7">
                {RANK_TIERS.map((tier) => {
                  const isCurrent = tier.id === rankInfo.tier.id;
                  return (
                    <div
                      key={tier.id}
                      className={`flex flex-col items-center border p-3 text-center transition-colors ${
                        isCurrent
                          ? 'border-[#18e6b8] bg-[#18e6b8]/12'
                          : 'border-white/10 bg-[#0f1b26]/85'
                      }`}
                    >
                      <img
                        src={tier.imageUrl}
                        alt={tier.nameJa}
                        className="h-12 w-12 object-contain"
                      />
                      <div className="mt-2 text-xs font-bold" style={{ color: tier.accent }}>
                        {tier.nameJa}
                      </div>
                      <div className="mt-0.5 font-mono text-[10px] text-[#8ea3b8] tabular-nums">
                        {tier.minRr}+ RR
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        )}

        {/* =====================================================================
            SUB-TAB 3: RANK LEGACY
           ===================================================================== */}
        {activeSubTab === 'rank_legacy' && (
          <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto pr-1">
            <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
              <div className="border border-white/15 bg-[#101c27] p-5">
                <div className="font-mono text-[10px] tracking-[0.2em] text-[#18e6b8]">
                  SEASON 2026 // ACT VI
                </div>
                <div className="mt-2 flex items-center gap-3">
                  <RankBadgeIcon
                    imageUrl={rankInfo.tier.imageUrl}
                    alt={rankInfo.tier.nameJa}
                    className="h-14 w-14"
                  />
                  <div>
                    <div className="text-lg font-black text-white">{rankInfo.tier.nameJa}</div>
                    <div className="font-mono text-xs text-[#8ea3b8] tabular-nums">
                      {allSummary.wins}勝 {allSummary.losses}敗 · 平均ACS {allSummary.avgAcs}
                    </div>
                  </div>
                </div>
              </div>

              <div className="border border-white/15 bg-[#101c27] p-5 font-mono tabular-nums">
                <div className="text-[10px] tracking-[0.2em] text-[#8ea3b8]">PERSONAL BESTS</div>
                <div className="mt-3 grid grid-cols-2 gap-3 text-xs">
                  <div>
                    <div className="text-[#8ea3b8]">最大キル数</div>
                    <div className="text-xl font-black text-white">{legacyHighlights.bestKills}</div>
                  </div>
                  <div>
                    <div className="text-[#8ea3b8]">最高ACS</div>
                    <div className="text-xl font-black text-amber-300">
                      {legacyHighlights.bestAcs}
                    </div>
                  </div>
                  <div>
                    <div className="text-[#8ea3b8]">ヘッドショット率</div>
                    <div className="text-lg font-black text-[#18e6b8]">
                      {allSummary.headshotPct}%
                    </div>
                  </div>
                  <div>
                    <div className="text-[#8ea3b8]">通算K/D</div>
                    <div className="text-lg font-black text-white">
                      {allSummary.kdRatio.toFixed(2)}
                    </div>
                  </div>
                </div>
              </div>

              <div className="border border-white/15 bg-[#101c27] p-5">
                <div className="font-mono text-[10px] tracking-[0.2em] text-[#8ea3b8]">
                  SIGNATURE AGENTS
                </div>
                <div className="mt-3 space-y-2">
                  {masteryAgents.map((item) => (
                    <div key={item.agentId} className="flex items-center justify-between text-xs">
                      <span className="font-bold text-white">{item.agent.nameJa}</span>
                      <span className="font-mono text-[#8ea3b8] tabular-nums">
                        {item.matches}戦 / {item.winPct}% WR / KD {item.kd}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* =====================================================================
            SUB-TAB 4: MAP RATINGS
           ===================================================================== */}
        {activeSubTab === 'map_ratings' && (
          <div className="grid min-h-0 flex-1 grid-cols-1 gap-3 overflow-y-auto pr-1 sm:grid-cols-2 lg:grid-cols-3">
            {mapStatsList.map((m) => (
              <button
                key={m.mapId}
                type="button"
                onClick={() => {
                  setMapFilter(m.mapId);
                  setSubTab('career');
                }}
                className="group relative flex h-[150px] cursor-pointer flex-col justify-between overflow-hidden border border-white/15 bg-[#0f1b26] p-4 text-left transition-all hover:border-[#18e6b8]"
              >
                <img
                  src={m.map.splashUrl}
                  alt={m.map.nameJa}
                  referrerPolicy="no-referrer"
                  className="pointer-events-none absolute inset-0 h-full w-full object-cover opacity-35 transition-transform duration-300 group-hover:scale-105"
                />
                <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#0c151e] via-[#0c151e]/60 to-transparent" />

                <div className="relative z-10 flex items-center justify-between">
                  <div>
                    <div className="font-mono text-[10px] tracking-[0.2em] text-[#8ea3b8]">
                      {m.map.codename}
                    </div>
                    <div className="text-lg font-black text-white">{m.map.nameJa}</div>
                  </div>
                  <div className="font-mono text-xl font-black text-[#18e6b8] tabular-nums">
                    {m.totalMatches > 0 ? `${m.winRatePct}%` : '—'}
                  </div>
                </div>

                <div className="relative z-10 flex items-center justify-between border-t border-white/15 pt-2 font-mono text-[11px] text-[#c9d6e2] tabular-nums">
                  <span>
                    {m.totalMatches}戦 ({m.wins}W - {m.losses}L)
                  </span>
                  <span>
                    K/D {m.kdRatio.toFixed(2)} · ACS {m.avgAcs}
                  </span>
                </div>
              </button>
            ))}
          </div>
        )}

        {/* =====================================================================
            SUB-TAB 5: LEADERBOARD
           ===================================================================== */}
        {activeSubTab === 'leaderboard' && (
          <div className="flex min-h-0 flex-1 flex-col">
            <div className="mb-3 flex items-center justify-between">
              <div className="text-xs text-[#9fb1c2]">
                サーバー集計ランキング（累計{' '}
                <strong className="font-mono text-white tabular-nums">
                  {leaderboardTotalMatches}
                </strong>{' '}
                戦）
              </div>
            </div>

            {loading ? (
              <div className="flex flex-1 items-center justify-center border border-white/10 bg-[#0d1924]/70 text-xs text-white/60">
                リーダーボードを集計中...
              </div>
            ) : leaderboard.length === 0 ? (
              <div className="flex flex-1 flex-col items-center justify-center border border-white/10 bg-[#0d1924]/70 p-10 text-center">
                <div className="text-base font-bold text-white">サーバー戦績がまだ登録されていません</div>
                <p className="mt-2 max-w-md text-xs text-white/60">
                  コンペティティブ・アンレート・スイフト・デスマッチ・オンラインカスタム戦を完了すると、実データのみがランキングに反映されます。
                </p>
              </div>
            ) : (
              <div className="min-h-0 flex-1 overflow-auto border border-white/15 bg-[#0e1923]/92">
                <table className="w-full border-collapse text-left text-xs">
                  <thead className="sticky top-0 border-b border-white/15 bg-[#09121a] text-[10px] font-bold tracking-[0.18em] text-[#8ea3b8]">
                    <tr>
                      <th className="px-4 py-3">RANK</th>
                      <th className="px-4 py-3">PLAYER</th>
                      <th className="px-4 py-3">TOP AGENT</th>
                      <th className="px-4 py-3 text-right">W / L</th>
                      <th className="px-4 py-3 text-right">WIN %</th>
                      <th className="px-4 py-3 text-right">K / D</th>
                      <th className="px-4 py-3 text-right">K / D / A</th>
                      <th className="px-4 py-3 text-right">HS %</th>
                      <th className="px-4 py-3 text-right">AVG DMG</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/5 font-mono tabular-nums">
                    {leaderboard.map((row) => {
                      const ag = AGENTS[row.topAgentId];
                      const rankColor =
                        row.rank === 1
                          ? 'text-amber-300'
                          : row.rank === 2
                            ? 'text-slate-200'
                            : row.rank === 3
                              ? 'text-orange-300'
                              : 'text-white/60';
                      return (
                        <tr key={row.playerKey} className="hover:bg-white/5">
                          <td className={`px-4 py-2.5 text-sm font-black ${rankColor}`}>
                            #{row.rank}
                          </td>
                          <td className="px-4 py-2.5 font-sans">
                            <div className="font-bold text-white">{row.playerName}</div>
                            {row.playerTag && (
                              <div className="font-mono text-[10px] text-white/45">
                                {row.playerTag}
                              </div>
                            )}
                          </td>
                          <td className="px-4 py-2.5 font-sans text-[#67ecd0]">
                            {ag?.nameJa || row.topAgentId}
                          </td>
                          <td className="px-4 py-2.5 text-right text-white/85">
                            {row.wins}W / {row.losses}L
                          </td>
                          <td className="px-4 py-2.5 text-right font-bold text-[#18e6b8]">
                            {row.winRatePct}%
                          </td>
                          <td className="px-4 py-2.5 text-right font-bold text-white">
                            {row.kdRatio.toFixed(2)}
                          </td>
                          <td className="px-4 py-2.5 text-right text-white/70">
                            {row.kills} / {row.deaths} / {row.assists}
                          </td>
                          <td className="px-4 py-2.5 text-right text-amber-200">
                            {row.headshotPct}%
                          </td>
                          <td className="px-4 py-2.5 text-right text-white/80">
                            {row.avgDamage.toLocaleString()}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Full Stored-Match Detail Viewer Modal */}
      {detailModalRecord && (
        <Suspense fallback={null}>
          <MatchResultOverlay
            storedMatch={detailModalRecord}
            initialTab="scoreboard"
            onReturnToLobby={() => setDetailModalRecord(null)}
          />
        </Suspense>
      )}
    </div>
  );
};
