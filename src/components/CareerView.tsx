import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  clearLocalCareerHistory,
  computeAggregatedStats,
  fetchOnlineLeaderboard,
  fetchOnlineMatchHistory,
  LeaderboardEntry,
  loadMatchHistoryRecords,
  MatchHistoryRecord,
} from '../game/careerStore';
import { AGENTS } from '../game/constants';
import { MAP_IDS, MAPS_DATA } from '../game/mapsData';
import {
  getAgentContractTierInfo,
  getRankInfoFromRr,
  loadProgressionState,
  ProgressionState,
  RANK_TIERS,
} from '../game/progressionStore';
import { isRankedQueueType, type AgentId, type MapId, type MatchQueueType } from '../game/types';
import { OfficialAgentImg, RankBadgeIcon } from './ValorantArt';
import { CareerMatchDetailView, resolveMatchQueueType } from './CareerMatchDetailView';
import { audioEngine } from '../game/audio';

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
  <svg
    viewBox="0 0 20 20"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.9"
    strokeLinecap="square"
    className={className}
    aria-hidden="true"
  >
    <path d="M12.5 4.5H15.5V7.5M15.5 4.5L11 9" />
    <path d="M7.5 15.5H4.5V12.5M4.5 15.5L9 11" />
  </svg>
);

function resolveMvpStatus(rec: MatchHistoryRecord): 'match' | 'team' | null {
  if (rec.isMatchMvp) return 'match';
  if (rec.isTeamMvp) return 'team';
  if (Array.isArray(rec.participants) && rec.participants.length > 1) {
    const getAcs = (p: { acs?: number; kills: number; assists: number }) =>
      p.acs ?? p.kills * 220 + p.assists * 40;
    const sorted = [...rec.participants].sort(
      (a, b) => getAcs(b) - getAcs(a) || b.kills - a.kills || a.deaths - b.deaths
    );
    if (sorted[0]?.isPlayer) return 'match';
    const topAlly = sorted.find((p) => p.team === rec.playerTeam);
    if (topAlly?.isPlayer) return 'team';
  }
  return null;
}

function getShortModeLabelJa(queue: MatchQueueType): string {
  switch (queue) {
    case 'unrated':
      return 'アンレート';
    case 'swiftplay':
      return 'スイフト';
    case 'deathmatch':
      return 'デスマッチ';
    case 'custom':
      return 'カスタム';
    case 'practice':
      return '練習';
    default:
      return '';
  }
}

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
  const [selectedMatchRecord, setSelectedMatchRecord] = useState<MatchHistoryRecord | null>(null);

  // Filters
  const [modeFilter, setModeFilter] = useState<'ALL' | MatchQueueType>('ALL');
  const [mapFilter, setMapFilter] = useState<'ALL' | MapId>('ALL');

  const [prog, setProg] = useState<ProgressionState>(() => loadProgressionState());
  const rankInfo = getRankInfoFromRr(prog.totalRr, prog.isRankedPlaced);

  // Clear detail view whenever top sub-tab changes
  useEffect(() => {
    if (activeSubTab !== 'career') {
      setSelectedMatchRecord(null);
    }
  }, [activeSubTab]);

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

  const filteredRecords = useMemo(() => {
    return rawRecords.filter((rec) => {
      if (modeFilter !== 'ALL' && resolveMatchQueueType(rec) !== modeFilter) return false;
      if (mapFilter !== 'ALL' && rec.mapId !== mapFilter) return false;
      return true;
    });
  }, [rawRecords, modeFilter, mapFilter]);

  const allSummary = useMemo(() => computeAggregatedStats(rawRecords), [rawRecords]);

  const competitiveRecords = useMemo(
    () => rawRecords.filter((r) => isRankedQueueType(resolveMatchQueueType(r))),
    [rawRecords]
  );
  const compSummary = useMemo(
    () => computeAggregatedStats(competitiveRecords),
    [competitiveRecords]
  );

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
      const displayLevel = Math.max(
        1,
        tierInfo.currentTier || (st.matches > 0 ? Math.min(10, 1 + Math.floor(st.matches / 2)) : 1)
      );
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
    setSelectedMatchRecord(null);
  };

  // =========================================================================
  // MATCH DETAIL SCREEN (REFERENCE IMAGE 2) — WHEN A MATCH ROW IS CLICKED
  // =========================================================================
  if (activeSubTab === 'career' && selectedMatchRecord) {
    return (
      <CareerMatchDetailView
        record={selectedMatchRecord}
        playerName={playerName}
        progression={prog}
        onBack={() => setSelectedMatchRecord(null)}
      />
    );
  }

  return (
    <div
      className="rp-screen-enter relative flex h-full w-full flex-col overflow-hidden text-[#ece8e1]"
      style={{
        background:
          'radial-gradient(ellipse 75% 50% at 50% 6%, rgba(28, 76, 92, 0.44) 0%, rgba(16, 33, 46, 0.96) 52%, #0e1a24 100%)',
      }}
    >
      {/* Subtle architectural dark-teal overlay lines */}
      <div
        className="pointer-events-none absolute inset-0 opacity-22"
        style={{
          backgroundImage:
            'linear-gradient(125deg, transparent 48%, rgba(135, 200, 220, 0.09) 49%, transparent 50%), linear-gradient(35deg, transparent 46%, rgba(135, 200, 220, 0.06) 47%, transparent 48%)',
          backgroundSize: '460px 460px',
        }}
      />

      <div className="relative z-10 mx-auto flex min-h-0 w-full max-w-[1360px] flex-1 flex-col px-4 pb-5 pt-3 sm:px-8">
        {/* Standalone Sub-Tabs (shown only when rendered outside MenuOverlay) */}
        {!onChangeSubTab && (
          <nav className="mb-3 flex shrink-0 items-center justify-center gap-8 border-b border-white/12">
            {SUBTAB_LABELS.map((st) => {
              const isAct = activeSubTab === st.id;
              return (
                <button
                  key={st.id}
                  type="button"
                  onClick={() => setSubTab(st.id)}
                  className={`relative cursor-pointer pb-2.5 text-xs font-semibold tracking-wider transition-colors ${
                    isAct ? 'text-[#1ce7ba]' : 'text-[#9bb0c2] hover:text-white'
                  }`}
                >
                  {st.label}
                  {isAct && (
                    <span className="absolute inset-x-0 bottom-[-1px] h-[2px] bg-[#1ce7ba]" />
                  )}
                </button>
              );
            })}
          </nav>
        )}

        {error && (
          <div className="mx-auto mb-3 w-full max-w-[960px] shrink-0 border border-[#ff4655]/45 bg-[#2a1017]/90 px-4 py-2 text-xs text-rose-200">
            {error}
          </div>
        )}

        {/* =====================================================================
            SUB-TAB 1 (DEFAULT): CENTERED RANK HERO + MATCH HISTORY (IMAGE 1)
           ===================================================================== */}
        {activeSubTab === 'career' && (
          <div className="mx-auto flex min-h-0 w-full max-w-[980px] flex-1 flex-col">
            {/* CENTERED RANK HERO BLOCK */}
            <section className="relative flex shrink-0 flex-col items-center pb-5 pt-2 text-center">
              {/* Subtle Geometric Diamond Lines Behind Rank Emblem */}
              <svg
                viewBox="0 0 360 150"
                className="pointer-events-none absolute top-[-10px] h-[150px] w-[360px] opacity-30"
                fill="none"
                aria-hidden="true"
              >
                <path d="M180 4L244 68L180 132L116 68Z" stroke="rgba(165, 220, 235, 0.35)" strokeWidth="1" />
                <path d="M105 -10L255 140M255 -10L105 140" stroke="rgba(165, 220, 235, 0.22)" strokeWidth="1" />
              </svg>

              {/* Rank Emblem */}
              <div className="relative z-10 flex h-[86px] w-[86px] items-center justify-center">
                <RankBadgeIcon
                  imageUrl={rankInfo.tier.imageUrl}
                  alt={rankInfo.isUnranked ? 'ランク無し' : rankInfo.tier.nameJa}
                  className="h-[82px] w-[82px] drop-shadow-[0_8px_18px_rgba(0,0,0,0.6)]"
                />
              </div>

              {/* Bold Japanese Rank Name */}
              <h1
                className="relative z-10 mt-1.5 text-[28px] font-black leading-none tracking-[0.06em] sm:text-[34px]"
                style={{
                  color: rankInfo.isUnranked ? '#dbe6ef' : rankInfo.tier.accent,
                  textShadow: '0 2px 14px rgba(0,0,0,0.45)',
                }}
              >
                {rankInfo.isUnranked ? 'ランク無し' : rankInfo.tier.nameJa}
              </h1>

              {/* Horizontal RR Progress Bar */}
              <div className="relative z-10 mt-3 w-full max-w-[340px]">
                <div className="h-[4px] w-full overflow-hidden bg-white/20">
                  <div
                    className="h-full bg-[#1ce7ba] shadow-[0_0_8px_rgba(28,231,186,0.7)] transition-all duration-300"
                    style={{
                      width: `${
                        rankInfo.isUnranked
                          ? 0
                          : Math.max(2, Math.min(100, rankInfo.rrInTier))
                      }%`,
                    }}
                  />
                </div>
                <div className="mt-1.5 flex items-center justify-between text-[11px] tracking-wider">
                  <span className="font-medium text-white/75">ランクレーティング</span>
                  <span className="font-mono font-bold tabular-nums">
                    {rankInfo.isUnranked ? (
                      <span className="text-white/65">未認定</span>
                    ) : (
                      <>
                        <span className="text-[#1ce7ba]">{rankInfo.rrInTier}</span>
                        <span className="text-white/75">/100</span>
                      </>
                    )}
                  </span>
                </div>
              </div>
            </section>

            {/* FILTER BAR ROW (LEFT-ALIGNED MODE DROPDOWN MATCHING IMAGE 1) */}
            <div className="mb-2.5 flex shrink-0 flex-wrap items-center justify-between gap-2 pr-3">
              <div className="flex flex-wrap items-center gap-2">
                <div className="relative">
                  <select
                    value={modeFilter}
                    onChange={(e) => {
                      audioEngine.playUiClick(true);
                      setModeFilter(e.target.value as 'ALL' | MatchQueueType);
                    }}
                    aria-label="モード絞り込み"
                    className="h-[36px] min-w-[235px] cursor-pointer appearance-none border border-white/12 bg-[#2a3b47]/80 pl-4 pr-9 text-xs font-bold tracking-[0.06em] text-[#ebf1f5] transition-colors hover:border-white/25 hover:bg-[#314554]/85 focus:border-[#1ce7ba] focus:outline-none"
                  >
                    <option value="ALL" className="bg-[#15222e] text-white">
                      全モード
                    </option>
                    <option value="competitive" className="bg-[#15222e] text-white">
                      コンペティティブ
                    </option>
                    <option value="swift_competitive" className="bg-[#15222e] text-white">
                      スイフトコンペティティブ
                    </option>
                    <option value="unrated" className="bg-[#15222e] text-white">
                      アンレート
                    </option>
                    <option value="swiftplay" className="bg-[#15222e] text-white">
                      スイフトプレイ
                    </option>
                    <option value="deathmatch" className="bg-[#15222e] text-white">
                      デスマッチ
                    </option>
                    <option value="custom" className="bg-[#15222e] text-white">
                      カスタムゲーム
                    </option>
                  </select>
                  <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-[10px] text-white/80">
                    ▼
                  </span>
                </div>

                {mapFilter !== 'ALL' && (
                  <button
                    type="button"
                    onClick={() => {
                      audioEngine.playUiClick(true);
                      setMapFilter('ALL');
                    }}
                    className="flex h-[36px] cursor-pointer items-center gap-1.5 border border-[#1ce7ba]/45 bg-[#12333a]/80 px-3 text-xs font-bold text-[#67ecd0] hover:bg-[#17424a]"
                  >
                    <span>マップ: {MAPS_DATA[mapFilter]?.nameJa || mapFilter}</span>
                    <span aria-hidden="true">×</span>
                  </button>
                )}
              </div>

              {/* Subtle Right Utilities (Local/Server + Refresh + Clear) */}
              <div className="flex items-center gap-1.5">
                <div className="flex border border-white/12 bg-[#162531]/80">
                  <button
                    type="button"
                    onClick={() => {
                      audioEngine.playUiClick(true);
                      setConfirmClear(false);
                      setSourceTab('local');
                    }}
                    className={`h-[32px] cursor-pointer px-2.5 text-[11px] font-bold transition-colors ${
                      sourceTab === 'local'
                        ? 'bg-white/18 text-white'
                        : 'text-white/55 hover:text-white'
                    }`}
                  >
                    ローカル
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      audioEngine.playUiClick(true);
                      setConfirmClear(false);
                      setSourceTab('online');
                    }}
                    className={`h-[32px] cursor-pointer px-2.5 text-[11px] font-bold transition-colors ${
                      sourceTab === 'online'
                        ? 'bg-white/18 text-white'
                        : 'text-white/55 hover:text-white'
                    }`}
                  >
                    サーバー
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    audioEngine.playUiClick(true);
                    void reload({ source: sourceTab, subTab: activeSubTab });
                  }}
                  className="h-[32px] cursor-pointer border border-white/12 bg-[#162531]/80 px-2.5 text-[11px] font-bold text-white/75 transition-colors hover:border-white/30 hover:text-white"
                >
                  更新
                </button>

                {sourceTab === 'local' && localRecords.length > 0 && !confirmClear && (
                  <button
                    type="button"
                    onClick={() => setConfirmClear(true)}
                    className="h-[32px] cursor-pointer border border-[#ff4655]/30 bg-[#31141c]/70 px-2.5 text-[11px] font-bold text-[#ff8f99] hover:bg-[#491a26]"
                  >
                    履歴リセット
                  </button>
                )}

                {sourceTab === 'local' && confirmClear && (
                  <div className="flex h-[32px] items-center gap-1.5 border border-[#ff4655]/50 bg-[#2a0f16] px-2 text-[11px]">
                    <span className="text-white/90">削除しますか?</span>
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
                      className="cursor-pointer border border-white/25 px-1.5 py-0.5 text-white/80 hover:text-white"
                    >
                      取消
                    </button>
                  </div>
                )}
              </div>
            </div>

            {/* SCROLLABLE MATCH HISTORY ROWS (MATCHING REFERENCE IMAGE 1) */}
            {loading ? (
              <div className="flex flex-1 items-center justify-center border border-white/10 bg-[#101e2a]/70 text-xs text-white/65">
                対戦履歴を読み込み中...
              </div>
            ) : filteredRecords.length === 0 ? (
              <div className="flex flex-1 flex-col items-center justify-center border border-white/10 bg-[#101e2a]/70 p-10 text-center">
                <div className="text-sm font-bold text-white">対戦履歴がありません</div>
                <p className="mt-2 max-w-md text-xs leading-relaxed text-white/60">
                  コンペティティブ・スイフトコンペティティブ・アンレート・スイフトプレイ・デスマッチを完了すると、ここに対戦履歴が記録されます。
                </p>
                {(modeFilter !== 'ALL' || mapFilter !== 'ALL') && (
                  <button
                    type="button"
                    onClick={() => {
                      setModeFilter('ALL');
                      setMapFilter('ALL');
                    }}
                    className="mt-4 cursor-pointer border border-white/25 bg-white/10 px-4 py-1.5 text-xs font-bold text-white hover:bg-white/20"
                  >
                    絞り込みを解除
                  </button>
                )}
              </div>
            ) : (
              <div className="min-h-0 flex-1 space-y-[5px] overflow-y-auto pr-2.5 [&::-webkit-scrollbar-thumb]:bg-white/85 [&::-webkit-scrollbar-track]:bg-transparent [&::-webkit-scrollbar]:w-[5px]">
                {filteredRecords.map((rec, idx) => {
                  const mapInfo = MAPS_DATA[rec.mapId] || MAPS_DATA.ascent;
                  const agentInfo = AGENTS[rec.agentId] || AGENTS.jett;
                  const isWin = rec.result === 'victory';
                  const isDefeat = rec.result === 'defeat';
                  const isDeathmatch = rec.mode === 'deathmatch';

                  const totalRounds = Math.max(
                    1,
                    rec.roundResults.length || rec.attackersScore + rec.defendersScore || 1
                  );
                  const avgAcs =
                    rec.acs ??
                    Math.round((rec.kills * 185 + rec.assists * 50 + (rec.damageDealt || 0)) / totalRounds);
                  const totalMatchScore = isDeathmatch
                    ? avgAcs
                    : Math.max(avgAcs, Math.round(avgAcs * totalRounds));

                  const recQueue = resolveMatchQueueType(rec);
                  const isCompRec = isRankedQueueType(recQueue);
                  const recRankInfo = getRankInfoFromRr(
                    typeof rec.rankAfterRr === 'number' ? rec.rankAfterRr : prog.totalRr,
                    isCompRec || Boolean(prog.isRankedPlaced)
                  );
                  const compRrDelta =
                    typeof rec.rrDelta === 'number'
                      ? rec.rrDelta
                      : isWin
                        ? Math.min(40, Math.max(10, Math.round(avgAcs / 14)))
                        : isDefeat
                          ? -Math.min(30, Math.max(5, 28 - Math.round(avgAcs / 25)))
                          : 0;
                  const rrLabel = isCompRec
                    ? compRrDelta > 40
                      ? '認定'
                      : `${compRrDelta >= 0 ? '+' : ''}${compRrDelta}`
                    : getShortModeLabelJa(recQueue);

                  const mvpStatus = resolveMvpStatus(rec);

                  const myScore =
                    rec.playerTeam === 'attackers' ? rec.attackersScore : rec.defendersScore;
                  const enemyScore =
                    rec.playerTeam === 'attackers' ? rec.defendersScore : rec.attackersScore;

                  const resultTextJa = isDeathmatch
                    ? isWin
                      ? '1位'
                      : '終了'
                    : isWin
                      ? '勝利'
                      : isDefeat
                        ? '敗北'
                        : '引き分け';

                  const rowBg = isWin
                    ? 'linear-gradient(90deg, #1c4f51 0%, #163d43 46%, #112a33 100%)'
                    : isDefeat
                      ? 'linear-gradient(90deg, #54202d 0%, #401925 46%, #26121c 100%)'
                      : 'linear-gradient(90deg, #2d3947 0%, #222d38 46%, #172029 100%)';

                  const fadeEdgeColor = isWin ? '#163d43' : isDefeat ? '#401925' : '#222d38';

                  return (
                    <div
                      key={`${rec.matchId}_${rec.userId || idx}`}
                      role="button"
                      tabIndex={0}
                      onClick={() => {
                        audioEngine.playUiClick(true);
                        setSelectedMatchRecord(rec);
                      }}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          audioEngine.playUiClick(true);
                          setSelectedMatchRecord(rec);
                        }
                      }}
                      className="group relative flex h-[70px] w-full cursor-pointer items-stretch overflow-hidden border border-white/10 transition-all hover:border-white/30 hover:brightness-110 sm:h-[74px]"
                      style={{ background: rowBg }}
                    >
                      {/* 1. Square Agent Portrait */}
                      <div className="relative h-full w-[70px] shrink-0 overflow-hidden bg-[#0c1620] sm:w-[74px]">
                        <OfficialAgentImg
                          agentId={rec.agentId}
                          variant="display"
                          alt={agentInfo.nameJa}
                          className="h-full w-full object-cover object-top"
                        />
                      </div>

                      {/* 2. Rank Emblem + RR Delta */}
                      <div className="flex w-[64px] shrink-0 flex-col items-center justify-center sm:w-[74px]">
                        <RankBadgeIcon
                          imageUrl={recRankInfo.tier.imageUrl}
                          alt={recRankInfo.tier.nameJa}
                          className={`h-[30px] w-[30px] drop-shadow-[0_2px_6px_rgba(0,0,0,0.45)] ${
                            isCompRec ? '' : 'opacity-65'
                          }`}
                        />
                        <span
                          className={`mt-0.5 font-mono text-[10px] font-bold leading-none tabular-nums ${
                            isCompRec
                              ? compRrDelta > 0
                                ? 'text-[#29ebbf]'
                                : compRrDelta < 0
                                  ? 'text-[#ff5d6b]'
                                  : 'text-[#f3d26b]'
                              : 'font-sans text-[9px] text-white/65'
                          }`}
                        >
                          {rrLabel}
                        </span>
                      </div>

                      {/* 3. KDA & スコア */}
                      <div className="flex w-[155px] shrink-0 flex-col justify-center gap-0.5 tabular-nums sm:w-[178px]">
                        <div className="flex items-baseline gap-2">
                          <span className="w-[40px] shrink-0 text-[10px] font-semibold tracking-wider text-white/70">
                            KDA
                          </span>
                          <span className="font-mono text-[15px] font-bold leading-tight text-white">
                            {rec.kills}
                            <span className="mx-0.5 text-white/45">/</span>
                            {rec.deaths}
                            <span className="mx-0.5 text-white/45">/</span>
                            {rec.assists}
                          </span>
                        </div>
                        <div className="flex items-baseline gap-2">
                          <span className="w-[40px] shrink-0 text-[10px] font-semibold tracking-wider text-white/65">
                            スコア
                          </span>
                          <span className="font-mono text-[12px] font-semibold text-white/90">
                            {totalMatchScore.toLocaleString()}
                          </span>
                        </div>
                      </div>

                      {/* 4. MVP Column */}
                      <div className="hidden w-[92px] shrink-0 items-center justify-center md:flex">
                        {mvpStatus === 'match' && (
                          <span className="text-[11px] font-black tracking-wider text-[#f3d26b]">
                            マッチMVP
                          </span>
                        )}
                        {mvpStatus === 'team' && (
                          <span className="text-[11px] font-black tracking-wider text-[#e2eef5]">
                            チームMVP
                          </span>
                        )}
                      </div>

                      {/* 5. Centered Result & Score */}
                      <div className="z-10 flex flex-1 flex-col items-center justify-center px-2 text-center">
                        <span
                          className={`text-[18px] font-black leading-none tracking-[0.12em] sm:text-[21px] ${
                            isWin
                              ? 'text-[#29ebbf]'
                              : isDefeat
                                ? 'text-[#ff4d5c]'
                                : 'text-[#dbe6ef]'
                          }`}
                        >
                          {resultTextJa}
                        </span>
                        <span className="mt-1 font-mono text-[14px] font-bold leading-none text-white tabular-nums">
                          {isDeathmatch ? `${rec.kills} キル` : `${myScore} — ${enemyScore}`}
                        </span>
                      </div>

                      {/* 6. Right-Side Map Banner Art with Smooth Left Fade */}
                      <div className="relative hidden w-[200px] shrink-0 overflow-hidden sm:block md:w-[255px]">
                        <img
                          src={mapInfo.listIconUrl || mapInfo.splashUrl}
                          alt={mapInfo.nameJa}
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
                          className="h-full w-full object-cover opacity-90 transition-transform duration-300 group-hover:scale-105"
                        />
                        <div
                          className="pointer-events-none absolute inset-0"
                          style={{
                            background: `linear-gradient(90deg, ${fadeEdgeColor} 0%, ${fadeEdgeColor}cc 22%, transparent 68%)`,
                          }}
                        />
                        <div className="pointer-events-none absolute bottom-1.5 right-2.5 text-[10px] font-bold tracking-wider text-white/85 drop-shadow-[0_1px_4px_rgba(0,0,0,0.9)]">
                          {mapInfo.nameJa}
                        </div>
                      </div>

                      {/* 7. Far-Right Expand Strip */}
                      <div className="flex w-[36px] shrink-0 items-center justify-center border-l border-white/12 bg-[#162734]/75 text-white/80 transition-colors group-hover:bg-white/15 group-hover:text-white">
                        <ExpandArrowsIcon className="h-4 w-4" />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* =====================================================================
            SUB-TAB 2: RANK OVERVIEW (ランク概要)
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
                  <div className="text-[11px] font-bold tracking-wider text-[#8ea3b8]">
                    現在のコンペティティブランク
                  </div>
                  <div
                    className="mt-1 text-2xl font-black"
                    style={{ color: rankInfo.tier.accent }}
                  >
                    {rankInfo.isUnranked ? 'ランク無し' : rankInfo.tier.nameJa}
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
                  <span className="text-sm text-[#1ce7ba]">勝率 {compSummary.winRatePct}%</span>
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
              <h3 className="mb-2 text-xs font-bold tracking-wider text-[#9fb1c2]">
                ランクティア一覧（全 {RANK_TIERS.length} ティア）
              </h3>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-7">
                {RANK_TIERS.map((tier) => {
                  const isCurrent = tier.id === rankInfo.tier.id;
                  return (
                    <div
                      key={tier.id}
                      className={`flex flex-col items-center border p-3 text-center transition-colors ${
                        isCurrent
                          ? 'border-[#1ce7ba] bg-[#1ce7ba]/12'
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
            SUB-TAB 3: RANK LEGACY (ランクレガシー)
           ===================================================================== */}
        {activeSubTab === 'rank_legacy' && (
          <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto pr-1">
            <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
              <div className="border border-white/15 bg-[#101c27] p-5">
                <div className="font-mono text-[10px] tracking-[0.2em] text-[#1ce7ba]">
                  シーズン 2026 // アクト VI
                </div>
                <div className="mt-2 flex items-center gap-3">
                  <RankBadgeIcon
                    imageUrl={rankInfo.tier.imageUrl}
                    alt={rankInfo.tier.nameJa}
                    className="h-14 w-14"
                  />
                  <div>
                    <div className="text-lg font-black text-white">
                      {rankInfo.isUnranked ? 'ランク無し' : rankInfo.tier.nameJa}
                    </div>
                    <div className="font-mono text-xs text-[#8ea3b8] tabular-nums">
                      {allSummary.wins}勝 {allSummary.losses}敗 · 平均ACS {allSummary.avgAcs}
                    </div>
                  </div>
                </div>
              </div>

              <div className="border border-white/15 bg-[#101c27] p-5 font-mono tabular-nums">
                <div className="font-sans text-xs font-bold text-[#8ea3b8]">パーソナルベスト</div>
                <div className="mt-3 grid grid-cols-2 gap-3 text-xs">
                  <div>
                    <div className="font-sans text-[#8ea3b8]">最大キル数</div>
                    <div className="text-xl font-black text-white">{legacyHighlights.bestKills}</div>
                  </div>
                  <div>
                    <div className="font-sans text-[#8ea3b8]">最高ACS</div>
                    <div className="text-xl font-black text-amber-300">
                      {legacyHighlights.bestAcs}
                    </div>
                  </div>
                  <div>
                    <div className="font-sans text-[#8ea3b8]">ヘッドショット率</div>
                    <div className="text-lg font-black text-[#1ce7ba]">
                      {allSummary.headshotPct}%
                    </div>
                  </div>
                  <div>
                    <div className="font-sans text-[#8ea3b8]">通算K/D</div>
                    <div className="text-lg font-black text-white">
                      {allSummary.kdRatio.toFixed(2)}
                    </div>
                  </div>
                </div>
              </div>

              <div className="border border-white/15 bg-[#101c27] p-5">
                <div className="text-xs font-bold text-[#8ea3b8]">主力エージェント</div>
                <div className="mt-3 space-y-2">
                  {masteryAgents.map((item) => (
                    <div key={item.agentId} className="flex items-center justify-between text-xs">
                      <span className="font-bold text-white">{item.agent.nameJa}</span>
                      <span className="font-mono text-[#8ea3b8] tabular-nums">
                        {item.matches}戦 / 勝率 {item.winPct}% / KD {item.kd}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* =====================================================================
            SUB-TAB 4: MAP RATINGS (マップレーティング)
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
                className="group relative flex h-[150px] cursor-pointer flex-col justify-between overflow-hidden border border-white/15 bg-[#0f1b26] p-4 text-left transition-all hover:border-[#1ce7ba]"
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
                  <div className="font-mono text-xl font-black text-[#1ce7ba] tabular-nums">
                    {m.totalMatches > 0 ? `${m.winRatePct}%` : '—'}
                  </div>
                </div>

                <div className="relative z-10 flex items-center justify-between border-t border-white/15 pt-2 font-mono text-[11px] text-[#c9d6e2] tabular-nums">
                  <span>
                    {m.totalMatches}戦 ({m.wins}勝 - {m.losses}敗)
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
            SUB-TAB 5: LEADERBOARD (リーダーボード)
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
              <button
                type="button"
                onClick={() => void reload({ source: sourceTab, subTab: 'leaderboard' })}
                className="cursor-pointer border border-white/15 bg-[#121f2b] px-3 py-1 text-[11px] font-bold text-[#c9d6e2] transition-colors hover:border-white/35 hover:text-white"
              >
                更新
              </button>
            </div>

            {loading ? (
              <div className="flex flex-1 items-center justify-center border border-white/10 bg-[#0d1924]/70 text-xs text-white/60">
                リーダーボードを集計中...
              </div>
            ) : leaderboard.length === 0 ? (
              <div className="flex flex-1 flex-col items-center justify-center border border-white/10 bg-[#0d1924]/70 p-10 text-center">
                <div className="text-base font-bold text-white">
                  サーバー戦績がまだ登録されていません
                </div>
                <p className="mt-2 max-w-md text-xs text-white/60">
                  コンペティティブ・アンレート・スイフト・デスマッチ・オンラインカスタム戦を完了すると、実データのみがランキングに反映されます。
                </p>
              </div>
            ) : (
              <div className="min-h-0 flex-1 overflow-auto border border-white/15 bg-[#0e1923]/92">
                <table className="w-full border-collapse text-left text-xs">
                  <thead className="sticky top-0 border-b border-white/15 bg-[#09121a] text-[11px] font-bold text-[#8ea3b8]">
                    <tr>
                      <th className="px-4 py-3">順位</th>
                      <th className="px-4 py-3">プレイヤー</th>
                      <th className="px-4 py-3">主力エージェント</th>
                      <th className="px-4 py-3 text-right">勝敗</th>
                      <th className="px-4 py-3 text-right">勝率</th>
                      <th className="px-4 py-3 text-right">K / D</th>
                      <th className="px-4 py-3 text-right">K / D / A</th>
                      <th className="px-4 py-3 text-right">HS率</th>
                      <th className="px-4 py-3 text-right">平均ダメージ</th>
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
                            {row.wins}勝 / {row.losses}敗
                          </td>
                          <td className="px-4 py-2.5 text-right font-bold text-[#1ce7ba]">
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
    </div>
  );
};
