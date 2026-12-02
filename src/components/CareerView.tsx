import React, { Suspense, lazy, useCallback, useEffect, useMemo, useState } from 'react';
import {
  clearLocalCareerHistory,
  computeAggregatedStats,
  fetchOnlineLeaderboard,
  fetchOnlineMatchHistory,
  LeaderboardEntry,
  loadMatchHistoryRecords,
  MatchHistoryRecord,
} from '../game/careerStore';
import { AGENT_IDS, AGENTS, WEAPONS } from '../game/constants';
import { MAP_IDS, MAPS_DATA } from '../game/mapsData';
import { getRankInfoFromRr, loadProgressionState, ProgressionState } from '../game/progressionStore';
import type { AgentId, MapId, MatchQueueType, WeaponId } from '../game/types';
import { OfficialAgentImg } from './ValorantArt';

const MatchResultOverlay = lazy(() =>
  import('./MatchResultOverlay').then((m) => ({ default: m.MatchResultOverlay }))
);

export interface CareerViewProps {
  playerName?: string;
}

type CareerTab = 'local' | 'online' | 'leaderboard';

const ExpandArrowsIcon: React.FC<{ className?: string }> = ({ className = 'w-4 h-4' }) => (
  <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.8" className={className} aria-hidden="true">
    <path d="M12.5 4.5H15.5V7.5M15.5 4.5L11 9" />
    <path d="M7.5 15.5H4.5V12.5M4.5 15.5L9 11" />
  </svg>
);

export const CareerView: React.FC<CareerViewProps> = () => {
  const [tab, setTab] = useState<CareerTab>('local');
  const [localRecords, setLocalRecords] = useState<MatchHistoryRecord[]>([]);
  const [onlineRecords, setOnlineRecords] = useState<MatchHistoryRecord[]>([]);
  const [leaderboard, setLeaderboard] = useState<LeaderboardEntry[]>([]);
  const [leaderboardTotalMatches, setLeaderboardTotalMatches] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [confirmClear, setConfirmClear] = useState(false);
  const [showStatsSummary, setShowStatsSummary] = useState(false);
  const [detailModalRecord, setDetailModalRecord] = useState<MatchHistoryRecord | null>(null);

  // Filters
  const [modeFilter, setModeFilter] = useState<'ALL' | MatchQueueType>('ALL');
  const [mapFilter, setMapFilter] = useState<'ALL' | MapId>('ALL');
  const [agentFilter, setAgentFilter] = useState<'ALL' | AgentId>('ALL');
  const [resultFilter, setResultFilter] = useState<'ALL' | 'victory' | 'defeat' | 'draw'>('ALL');
  const [periodFilter, setPeriodFilter] = useState<'ALL' | '7D' | '30D'>('ALL');

  const [prog, setProg] = useState<ProgressionState>(() => loadProgressionState());
  const rankInfo = getRankInfoFromRr(prog.totalRr);

  const reload = useCallback(
    async (activeTab: CareerTab = tab) => {
      setLoading(true);
      setError(null);
      try {
        setProg(loadProgressionState());
        if (activeTab === 'local') {
          const res = await loadMatchHistoryRecords();
          setLocalRecords(res.records);
          if (res.error) setError(res.error);
        } else if (activeTab === 'online') {
          const res = await fetchOnlineMatchHistory({ limit: 120 });
          setOnlineRecords(res.records);
          if (res.error) setError(res.error);
        } else {
          const res = await fetchOnlineLeaderboard();
          setLeaderboard(res.entries);
          setLeaderboardTotalMatches(res.totalMatches);
          if (res.error) setError(res.error);
        }
      } catch {
        setError('戦績データの読み込みに失敗しました。');
      } finally {
        setLoading(false);
      }
    },
    [tab]
  );

  useEffect(() => {
    void reload(tab);
  }, [tab, reload]);

  useEffect(() => {
    const onProgressionUpdated = () => {
      setProg(loadProgressionState());
    };
    const onCareerUpdated = () => {
      setProg(loadProgressionState());
      void reload(tab);
    };
    window.addEventListener('rp-progression-updated', onProgressionUpdated);
    window.addEventListener('rp-career-updated', onCareerUpdated);
    return () => {
      window.removeEventListener('rp-progression-updated', onProgressionUpdated);
      window.removeEventListener('rp-career-updated', onCareerUpdated);
    };
  }, [reload, tab]);

  const rawRecords = tab === 'online' ? onlineRecords : localRecords;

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

  const handleClearAll = async () => {
    await clearLocalCareerHistory();
    setConfirmClear(false);
    setLocalRecords([]);
  };

  return (
    <div
      className="rp-screen-enter relative flex h-full w-full flex-col overflow-hidden text-white"
      style={{
        background:
          'radial-gradient(ellipse 70% 52% at 50% 18%, rgba(25, 62, 92, 0.72) 0%, rgba(13, 30, 48, 0.96) 58%, rgba(8, 19, 32, 1) 100%)',
      }}
    >
      {/* Subtle architectural angled background lines */}
      <div
        className="pointer-events-none absolute inset-0 opacity-18"
        style={{
          backgroundImage:
            'linear-gradient(120deg, transparent 48%, rgba(120, 185, 225, 0.14) 49%, transparent 50%), linear-gradient(30deg, transparent 46%, rgba(120, 185, 225, 0.08) 47%, transparent 48%)',
          backgroundSize: '420px 420px',
        }}
      />

      <div className="relative z-10 mx-auto flex min-h-0 w-full max-w-[960px] flex-1 flex-col px-4 pb-5 pt-3 sm:px-6">
        {/* =====================================================================
            CENTERED SUB-TABS WITH MINT ACTIVE UNDERLINE
           ===================================================================== */}
        <nav className="flex shrink-0 items-center justify-center border-b border-white/15">
          {(
            [
              { id: 'local', label: '対戦履歴' },
              { id: 'online', label: 'サーバー戦績' },
              { id: 'leaderboard', label: 'リーダーボード' },
            ] as const
          ).map((item) => {
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setConfirmClear(false);
                  setTab(item.id);
                }}
                className={`relative cursor-pointer px-6 py-2.5 text-xs font-bold tracking-[0.14em] transition-colors sm:px-8 sm:text-sm ${
                  active ? 'text-white' : 'text-white/55 hover:text-white/90'
                }`}
              >
                {item.label}
                {active && (
                  <span className="absolute inset-x-0 bottom-0 h-[3px] bg-[#4be6c5]" />
                )}
              </button>
            );
          })}
        </nav>

        {error && (
          <div className="mt-3 border border-rose-500/40 bg-rose-950/50 px-4 py-2 text-xs text-rose-200">
            {error}
          </div>
        )}

        {/* =====================================================================
            LEADERBOARD TAB
           ===================================================================== */}
        {tab === 'leaderboard' ? (
          <div className="mt-5 flex min-h-0 flex-1 flex-col">
            <div className="mb-3 flex items-center justify-between">
              <div className="text-xs text-white/65">
                サーバー集計ランキング（累計 <strong className="text-white">{leaderboardTotalMatches}</strong> 戦）
              </div>
              <button
                type="button"
                onClick={() => void reload('leaderboard')}
                className="cursor-pointer border border-white/15 bg-[#162a3d]/80 px-3 py-1.5 text-xs font-bold text-white/85 hover:bg-[#1e3850]"
              >
                再読み込み
              </button>
            </div>
            {loading ? (
              <div className="flex flex-1 items-center justify-center text-sm text-white/60">
                リーダーボードを集計中...
              </div>
            ) : leaderboard.length === 0 ? (
              <div className="flex flex-1 flex-col items-center justify-center border border-white/10 bg-[#0d1c2b]/70 p-10 text-center">
                <div className="text-base font-bold">サーバー戦績がまだ登録されていません</div>
                <p className="mt-2 max-w-md text-xs text-white/60">
                  コンペティティブ・アンレート・スイフト・デスマッチ・オンラインカスタム戦を完了すると、実データのみがランキングに反映されます。
                </p>
              </div>
            ) : (
              <div className="min-h-0 flex-1 overflow-auto border border-white/12 bg-[#0d1c2b]/88">
                <table className="w-full border-collapse text-left text-xs">
                  <thead className="sticky top-0 border-b border-white/15 bg-[#091420] text-[10px] font-bold tracking-[0.18em] text-white/60">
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
                          <td className="px-4 py-2.5 text-right font-bold text-[#4be6c5]">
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
        ) : (
          /* =====================================================================
             MATCH HISTORY VIEW (Centered Rank Crest + Horizontal Match Banners)
             ===================================================================== */
          <div className="flex min-h-0 flex-1 flex-col">
            {/* Centered Rank Hero */}
            <section className="flex shrink-0 flex-col items-center pb-4 pt-4 sm:pt-5">
              <img
                src={rankInfo.tier.imageUrl}
                alt={rankInfo.tier.nameJa}
                draggable={false}
                className="h-[74px] w-[74px] shrink-0 object-contain drop-shadow-[0_6px_18px_rgba(0,0,0,0.5)]"
              />
              <h2
                className="mt-1.5 text-2xl font-black tracking-wide sm:text-3xl"
                style={{ color: rankInfo.tier.accent }}
              >
                {rankInfo.tier.nameJa}
              </h2>

              {/* Centered Horizontal RR Bar */}
              <div className="mt-2.5 w-[260px] sm:w-[300px]">
                <div className="h-[4px] w-full overflow-hidden bg-white/15">
                  <div
                    className="h-full bg-[#4be6c5] transition-all"
                    style={{ width: `${Math.max(2, Math.min(100, rankInfo.rrInTier))}%` }}
                  />
                </div>
                <div className="mt-1 flex items-center justify-between text-[10px]">
                  <span className="text-white/55">ランクレーティング</span>
                  <span className="font-mono font-semibold text-white/85 tabular-nums">
                    {rankInfo.rrInTier}/100
                  </span>
                </div>
              </div>
            </section>

            {/* Compact Filter Row Above Match List */}
            <div className="mb-2 flex shrink-0 flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1.5">
                <select
                  value={modeFilter}
                  onChange={(e) => setModeFilter(e.target.value as typeof modeFilter)}
                  aria-label="モード絞り込み"
                  className="cursor-pointer border border-white/15 bg-[#1b3146]/90 px-3 py-1.5 text-xs font-semibold text-white focus:border-[#4be6c5] focus:outline-none"
                >
                  <option value="ALL">全モード</option>
                  <option value="competitive">コンペティティブ (ランク戦)</option>
                  <option value="unrated">アンレート</option>
                  <option value="swiftplay">スイフトプレイ</option>
                  <option value="deathmatch">デスマッチ</option>
                  <option value="custom">カスタムマッチ</option>
                </select>

                <select
                  value={mapFilter}
                  onChange={(e) => setMapFilter(e.target.value as typeof mapFilter)}
                  aria-label="マップ絞り込み"
                  className="cursor-pointer border border-white/12 bg-[#142638]/80 px-2.5 py-1.5 text-xs text-white/85 focus:border-[#4be6c5] focus:outline-none"
                >
                  <option value="ALL">全マップ</option>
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
                  className="cursor-pointer border border-white/12 bg-[#142638]/80 px-2.5 py-1.5 text-xs text-white/85 focus:border-[#4be6c5] focus:outline-none"
                >
                  <option value="ALL">全エージェント</option>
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
                  className="hidden cursor-pointer border border-white/12 bg-[#142638]/80 px-2.5 py-1.5 text-xs text-white/85 focus:border-[#4be6c5] focus:outline-none sm:inline-block"
                >
                  <option value="ALL">全勝敗</option>
                  <option value="victory">VICTORY</option>
                  <option value="defeat">DEFEAT</option>
                  <option value="draw">DRAW</option>
                </select>

                <select
                  value={periodFilter}
                  onChange={(e) => setPeriodFilter(e.target.value as typeof periodFilter)}
                  aria-label="期間絞り込み"
                  className="hidden cursor-pointer border border-white/12 bg-[#142638]/80 px-2.5 py-1.5 text-xs text-white/85 focus:border-[#4be6c5] focus:outline-none md:inline-block"
                >
                  <option value="ALL">全期間</option>
                  <option value="7D">直近7日</option>
                  <option value="30D">直近30日</option>
                </select>
              </div>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setShowStatsSummary((v) => !v)}
                  className={`cursor-pointer border px-2.5 py-1.5 text-xs font-bold transition-colors ${
                    showStatsSummary
                      ? 'border-[#4be6c5] bg-[#4be6c5]/20 text-[#67ecd0]'
                      : 'border-white/15 bg-[#142638]/80 text-white/80 hover:text-white'
                  }`}
                >
                  集計サマリー
                </button>
                <button
                  type="button"
                  onClick={() => void reload(tab)}
                  className="cursor-pointer border border-white/15 bg-[#142638]/80 px-2.5 py-1.5 text-xs font-bold text-white/80 hover:text-white"
                >
                  更新
                </button>
                {tab === 'local' && localRecords.length > 0 && !confirmClear && (
                  <button
                    type="button"
                    onClick={() => setConfirmClear(true)}
                    className="cursor-pointer border border-rose-500/35 bg-rose-950/35 px-2.5 py-1.5 text-xs font-bold text-rose-300 hover:bg-rose-900/45"
                  >
                    初期化
                  </button>
                )}
                {tab === 'local' && confirmClear && (
                  <div className="flex items-center gap-1.5 border border-rose-500/50 bg-rose-950/85 px-2.5 py-1 text-xs">
                    <span>削除?</span>
                    <button
                      type="button"
                      onClick={() => void handleClearAll()}
                      className="cursor-pointer bg-rose-600 px-2 py-0.5 font-bold text-white hover:bg-rose-500"
                    >
                      実行
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmClear(false)}
                      className="cursor-pointer border border-white/20 px-2 py-0.5 text-white/80"
                    >
                      取消
                    </button>
                  </div>
                )}
              </div>
            </div>

            {/* Optional Collapsible Career KPI & Top Weapons/Agents Summary */}
            {showStatsSummary && (
              <div className="mb-2.5 shrink-0 border border-white/15 bg-[#0c1a29]/92 p-3">
                <div className="grid grid-cols-3 gap-2 font-mono text-xs tabular-nums sm:grid-cols-6">
                  <div className="bg-black/25 px-2.5 py-2">
                    <div className="text-[9px] text-white/50">MATCHES</div>
                    <div className="text-base font-black text-white">
                      {summary.totalMatches}{' '}
                      <span className="text-[10px] font-normal text-white/60">
                        ({summary.wins}W-{summary.losses}L)
                      </span>
                    </div>
                  </div>
                  <div className="bg-black/25 px-2.5 py-2">
                    <div className="text-[9px] text-white/50">WIN RATE</div>
                    <div className="text-base font-black text-[#4be6c5]">{summary.winRatePct}%</div>
                  </div>
                  <div className="bg-black/25 px-2.5 py-2">
                    <div className="text-[9px] text-white/50">AVG ACS</div>
                    <div className="text-base font-black text-amber-300">{summary.avgAcs}</div>
                  </div>
                  <div className="bg-black/25 px-2.5 py-2">
                    <div className="text-[9px] text-white/50">K / D</div>
                    <div className="text-base font-black text-white">
                      {summary.kdRatio.toFixed(2)}
                    </div>
                  </div>
                  <div className="bg-black/25 px-2.5 py-2">
                    <div className="text-[9px] text-white/50">HEADSHOT %</div>
                    <div className="text-base font-black text-white">{summary.headshotPct}%</div>
                  </div>
                  <div className="bg-black/25 px-2.5 py-2">
                    <div className="text-[9px] text-white/50">TOP WEAPON</div>
                    <div className="truncate text-sm font-black text-[#67ecd0]">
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
              </div>
            )}

            {/* =====================================================================
                FULL-WIDTH HORIZONTAL MATCH HISTORY BANNERS (Matching Reference)
               ===================================================================== */}
            {loading ? (
              <div className="flex flex-1 items-center justify-center text-sm text-white/60">
                戦績を読み込み中...
              </div>
            ) : filteredRecords.length === 0 ? (
              <div className="flex flex-1 flex-col items-center justify-center border border-white/10 bg-[#0d1c2b]/70 p-10 text-center">
                <div className="text-base font-bold">条件に一致するマッチ履歴がありません</div>
                <p className="mt-2 max-w-md text-xs text-white/60">
                  コンペティティブ、アンレート、スイフト、デスマッチ、またはカスタムマッチを完了すると、対戦履歴が自動的に記録されます。
                </p>
              </div>
            ) : (
              <div className="min-h-0 flex-1 space-y-1 overflow-y-auto pr-2 [&::-webkit-scrollbar-thumb]:bg-white/90 [&::-webkit-scrollbar-track]:bg-white/10 [&::-webkit-scrollbar]:w-1.5">
                {filteredRecords.map((rec, idx) => {
                  const mapInfo = MAPS_DATA[rec.mapId] || MAPS_DATA.ascent;
                  const isWin = rec.result === 'victory';
                  const isDefeat = rec.result === 'defeat';
                  const scoreVal = rec.acs ?? rec.kills * 220 + rec.assists * 40;
                  const recQueue = resolveRecordQueue(rec);
                  const isCompRec = recQueue === 'competitive';
                  const recRankInfo = getRankInfoFromRr(
                    typeof rec.rankAfterRr === 'number' ? rec.rankAfterRr : prog.totalRr
                  );
                  const compRrDelta =
                    typeof rec.rrDelta === 'number'
                      ? rec.rrDelta
                      : isWin
                        ? Math.min(32, Math.max(16, Math.round(scoreVal / 14)))
                        : isDefeat
                          ? -Math.min(24, Math.max(10, 26 - Math.round(scoreVal / 30)))
                          : 0;
                  const rrLabel = isCompRec
                    ? `${compRrDelta >= 0 ? '+' : ''}${compRrDelta} RR`
                    : recQueue === 'custom'
                      ? 'CUST'
                      : recQueue === 'deathmatch'
                        ? 'DM'
                        : recQueue === 'unrated'
                          ? 'UNRT'
                          : 'SWFT';

                  const rowBg = isWin
                    ? 'linear-gradient(90deg, #10454a 0%, #103b46 52%, #0d2a38 100%)'
                    : isDefeat
                    ? 'linear-gradient(90deg, #4b1d2c 0%, #3d1826 52%, #291421 100%)'
                    : 'linear-gradient(90deg, #2e3844 0%, #232c38 52%, #18202b 100%)';

                  const fadeEdgeColor = isWin ? '#103b46' : isDefeat ? '#3d1826' : '#232c38';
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
                      className="group relative flex h-[66px] w-full cursor-pointer items-stretch overflow-hidden border-y border-white/8 transition-all hover:brightness-110 sm:h-[72px]"
                      style={{ background: rowBg }}
                    >
                      {/* 1. Flush-Left Square Agent Portrait */}
                      <div className="relative h-full w-[66px] shrink-0 overflow-hidden bg-[#0b1824] sm:w-[72px]">
                        <OfficialAgentImg
                          agentId={rec.agentId}
                          variant="display"
                          alt={AGENTS[rec.agentId]?.nameJa || rec.agentId}
                          className="h-full w-full object-cover object-top"
                        />
                      </div>

                      {/* 2. Mini Rank Badge + RR Delta / Queue Tag */}
                      <div className="flex w-[58px] shrink-0 flex-col items-center justify-center sm:w-[66px]">
                        <img
                          src={recRankInfo.tier.imageUrl}
                          alt={recRankInfo.tier.nameJa}
                          draggable={false}
                          className={`h-7 w-7 shrink-0 object-contain drop-shadow-[0_2px_6px_rgba(0,0,0,0.45)] ${
                            isCompRec ? '' : 'opacity-55'
                          }`}
                        />
                        <span
                          className={`mt-0.5 font-mono text-[10px] font-bold tabular-nums ${
                            isCompRec
                              ? compRrDelta > 0
                                ? 'text-[#4be6c5]'
                                : compRrDelta < 0
                                  ? 'text-[#ff5966]'
                                  : 'text-[#f5d16c]'
                              : 'text-white/70'
                          }`}
                        >
                          {rrLabel}
                        </span>
                      </div>

                      {/* 3. Stacked KDA & SCORE */}
                      <div className="flex w-[142px] shrink-0 flex-col justify-center pl-1 font-mono tabular-nums sm:w-[164px]">
                        <div className="flex items-baseline gap-2">
                          <span className="w-10 text-[10px] font-semibold tracking-wider text-white/55">
                            KDA
                          </span>
                          <span className="text-sm font-bold text-white sm:text-[15px]">
                            {rec.kills} / {rec.deaths} / {rec.assists}
                          </span>
                        </div>
                        <div className="mt-0.5 flex items-baseline gap-2">
                          <span className="w-10 text-[10px] font-semibold tracking-wider text-white/55">
                            SCORE
                          </span>
                          <span className="text-xs font-semibold text-white/85">
                            {scoreVal.toLocaleString()}
                          </span>
                        </div>
                      </div>

                      {/* 4. MVP Distinction Label */}
                      <div className="hidden w-[80px] shrink-0 items-center justify-center sm:flex">
                        {rec.isMatchMvp ? (
                          <span className="text-[11px] font-black tracking-wide text-[#f6e47c]">
                            対戦MVP
                          </span>
                        ) : rec.isTeamMvp ? (
                          <span className="text-[11px] font-bold tracking-wide text-[#d4e1ed]">
                            チームMVP
                          </span>
                        ) : null}
                      </div>

                      {/* 5. Centered VICTORY / DEFEAT + Score */}
                      <div className="z-10 flex flex-1 flex-col items-center justify-center px-2 text-center">
                        <div
                          className={`text-sm font-black tracking-[0.08em] sm:text-base ${
                            isWin
                              ? 'text-[#4ce8c8]'
                              : isDefeat
                              ? 'text-[#ff4b5b]'
                              : 'text-amber-300'
                          }`}
                        >
                          {rec.result.toUpperCase()}
                        </div>
                        <div className="font-mono text-sm font-bold leading-tight text-white tabular-nums sm:text-[15px]">
                          {rec.mode === 'deathmatch'
                            ? `${rec.kills} KILLS`
                            : `${myScore} - ${enemyScore}`}
                        </div>
                      </div>

                      {/* 6. Right-Fading Map Splash Thumbnail */}
                      <div className="relative hidden w-[190px] shrink-0 overflow-hidden sm:block md:w-[238px]">
                        <img
                          src={mapInfo.listIconUrl || mapInfo.splashUrl}
                          alt=""
                          referrerPolicy="no-referrer"
                          onError={(e) => {
                            const img = e.currentTarget;
                            if (img.dataset.fallbackApplied !== '1' && mapInfo.splashUrl && img.src !== mapInfo.splashUrl) {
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
                            background: `linear-gradient(90deg, ${fadeEdgeColor} 0%, ${fadeEdgeColor}cc 18%, transparent 62%)`,
                          }}
                        />
                        <div className="pointer-events-none absolute bottom-1 right-2 font-mono text-[9px] font-bold tracking-widest text-white/75 drop-shadow-[0_1px_3px_rgba(0,0,0,0.85)]">
                          {mapInfo.codename}
                        </div>
                      </div>

                      {/* 7. Far-Right Expand Arrow Button */}
                      <div className="flex w-[36px] shrink-0 items-center justify-center border-l border-white/10 bg-black/25 text-white/75 transition-colors group-hover:bg-white/15 group-hover:text-white">
                        <ExpandArrowsIcon className="h-4 w-4" />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Full Stored-Match 6-Tab Detail Viewer Modal */}
      {detailModalRecord && (
        <Suspense fallback={null}>
          <MatchResultOverlay
            storedMatch={detailModalRecord}
            onReturnToLobby={() => setDetailModalRecord(null)}
          />
        </Suspense>
      )}
    </div>
  );
};
