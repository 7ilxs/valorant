import React, { useCallback, useEffect, useState } from 'react';
import { AGENTS, WEAPONS } from '../game/constants';
import {
  clearAllMatchHistory,
  computeCareerSummary,
  fetchOnlineLeaderboard,
  fetchOnlineMatchHistory,
  LeaderboardEntry,
  loadMatchHistoryRecords,
  MatchHistoryRecord,
} from '../game/careerStore';
import { MAPS_DATA } from '../game/mapsData';
import {
  getRankInfoFromRr,
  loadProgressionState,
  PLAYER_CARDS,
  PLAYER_TITLES,
} from '../game/progressionStore';
import type { WeaponId } from '../game/types';

type CareerTab = 'local' | 'online' | 'leaderboard';

export const CareerView: React.FC = () => {
  const [tab, setTab] = useState<CareerTab>('local');
  const [localRecords, setLocalRecords] = useState<MatchHistoryRecord[]>([]);
  const [onlineRecords, setOnlineRecords] = useState<MatchHistoryRecord[]>([]);
  const [leaderboard, setLeaderboard] = useState<LeaderboardEntry[]>([]);
  const [leaderboardTotalMatches, setLeaderboardTotalMatches] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [confirmClear, setConfirmClear] = useState(false);

  const prog = loadProgressionState();
  const rankInfo = getRankInfoFromRr(prog.totalRr);
  const equippedCard =
    PLAYER_CARDS.find((c) => c.id === prog.equippedCardId) || PLAYER_CARDS[0];
  const equippedTitle =
    PLAYER_TITLES.find((t) => t.id === prog.equippedTitleId) || PLAYER_TITLES[0];

  const reload = useCallback(async (activeTab: CareerTab = tab) => {
    setLoading(true);
    setError(null);
    try {
      if (activeTab === 'local') {
        const res = await loadMatchHistoryRecords();
        setLocalRecords(res.records);
        if (res.error) setError(res.error);
        if (res.records.length > 0) {
          setSelectedId((prev) =>
            res.records.some((r) => r.matchId === prev) ? prev : res.records[0].matchId
          );
        } else {
          setSelectedId(null);
        }
      } else if (activeTab === 'online') {
        const res = await fetchOnlineMatchHistory({ limit: 120 });
        setOnlineRecords(res.records);
        if (res.error) setError(res.error);
        if (res.records.length > 0) {
          setSelectedId((prev) =>
            res.records.some((r) => r.matchId === prev) ? prev : res.records[0].matchId
          );
        } else {
          setSelectedId(null);
        }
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
  }, [tab]);

  useEffect(() => {
    void reload(tab);
  }, [tab, reload]);

  const activeRecords = tab === 'online' ? onlineRecords : localRecords;
  const summary = computeCareerSummary(activeRecords);
  const selected =
    activeRecords.find((r) => r.matchId === selectedId) ?? activeRecords[0] ?? null;

  const handleClearAll = async () => {
    await clearAllMatchHistory();
    setConfirmClear(false);
    setSelectedId(null);
    setLocalRecords([]);
  };

  return (
    <div className="mx-auto flex h-full w-full max-w-[1380px] flex-col gap-4 overflow-y-auto px-6 py-5 text-white rp-screen-enter">
      {/* Player Profile & Local Provisional Rank Card */}
      <div className="grid grid-cols-1 gap-3 border border-white/15 bg-[#0e1723]/92 p-4 lg:grid-cols-12">
        <div className="flex items-center gap-4 lg:col-span-5">
          <div
            className="flex h-16 w-16 shrink-0 items-center justify-center border border-white/25 font-valorant text-lg font-bold"
            style={{
              background: `linear-gradient(145deg, ${equippedCard.accentFrom}, ${equippedCard.accentTo})`,
            }}
          >
            LV.{prog.level}
          </div>
          <div className="min-w-0">
            <div className="font-mono text-[10px] font-bold tracking-[0.22em] text-[#18e6b8]">
              PLAYER PROFILE · {equippedTitle.text}
            </div>
            <div className="truncate font-valorant text-2xl font-bold tracking-wider text-white">
              {equippedCard.name}
            </div>
            <div className="mt-1 flex items-center gap-2 font-mono text-[11px] text-[#9fb2c5] tabular-nums">
              <span>XP {prog.xp}/1,000</span>
              <span>·</span>
              <span>VP {prog.vp.toLocaleString()}</span>
              <span>·</span>
              <span>RP {prog.rp.toLocaleString()}</span>
            </div>
          </div>
        </div>

        <div className="flex items-center justify-between gap-4 border-t border-white/10 pt-3 lg:col-span-7 lg:border-l lg:border-t-0 lg:pl-5 lg:pt-0">
          <div className="flex items-center gap-3.5">
            <div
              className="flex h-12 w-12 shrink-0 rotate-45 items-center justify-center border-2"
              style={{
                borderColor: rankInfo.tier.color,
                backgroundColor: `${rankInfo.tier.color}22`,
              }}
            >
              <span
                className="-rotate-45 font-valorant text-sm font-bold"
                style={{ color: rankInfo.tier.accent }}
              >
                {rankInfo.tier.name.split(' ')[0].slice(0, 4)}
              </span>
            </div>
            <div>
              <div className="font-mono text-[9px] font-bold tracking-[0.22em] text-white/55">
                COMPETITIVE RATING (ローカル暫定)
              </div>
              <div
                className="font-valorant text-2xl font-bold leading-none tracking-wider"
                style={{ color: rankInfo.tier.accent }}
              >
                {rankInfo.tier.name}{' '}
                <span className="text-sm text-white/70">({rankInfo.tier.nameJa})</span>
              </div>
            </div>
          </div>

          <div className="w-48 font-mono tabular-nums">
            <div className="mb-1 flex justify-between text-[10px]">
              <span className="text-[#9fb2c5]">RR PROGRESS</span>
              <span className="font-bold text-white">{rankInfo.rrInTier} / 100 RR</span>
            </div>
            <div className="h-2 w-full bg-white/10">
              <div
                className="h-full"
                style={{
                  width: `${Math.min(100, rankInfo.rrInTier)}%`,
                  backgroundColor: rankInfo.tier.color,
                }}
              />
            </div>
          </div>
        </div>
      </div>

      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-white/10 pb-3.5">
        <div>
          <div className="text-[11px] font-bold tracking-[0.28em] text-[#ff4655]">
            CAREER / MATCH HISTORY &amp; LEADERBOARD
          </div>
          <h2 className="mt-1 text-3xl font-black tracking-tight">戦績・リーダーボード</h2>
          <p className="mt-1 text-xs text-white/60">
            {tab === 'local' &&
              'このブラウザ内に保存されたローカル戦績（IndexedDB / localStorage）を表示します。'}
            {tab === 'online' &&
              'サーバーに永続化された全プレイヤーの公式・カスタム戦績ログを表示します。'}
            {tab === 'leaderboard' &&
              `集計ランキング（累計 ${leaderboardTotalMatches} 戦の実績・サーバー未接続時はローカル暫定）。`}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Sub-Tab Switcher */}
          <div className="inline-flex border border-white/15 bg-[#0a1119] p-0.5 text-xs font-bold">
            {(
              [
                { id: 'local', label: 'ローカル戦績' },
                { id: 'online', label: 'サーバー戦績' },
                { id: 'leaderboard', label: 'リーダーボード' },
              ] as const
            ).map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setConfirmClear(false);
                  setTab(item.id);
                }}
                className={`cursor-pointer px-3 py-1.5 transition-colors ${
                  tab === item.id
                    ? 'bg-[#65e8cb] text-[#0f1923]'
                    : 'text-[#9fb2c5] hover:text-white'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => void reload(tab)}
            className="cursor-pointer border border-white/15 bg-white/5 px-3 py-1.5 text-xs font-bold tracking-wider hover:bg-white/10"
          >
            再読み込み
          </button>

          {tab === 'local' && localRecords.length > 0 && !confirmClear && (
            <button
              type="button"
              onClick={() => setConfirmClear(true)}
              className="cursor-pointer border border-rose-500/40 bg-rose-500/10 px-3 py-1.5 text-xs font-bold tracking-wider text-rose-300 hover:bg-rose-500/20"
            >
              ローカル初期化
            </button>
          )}
          {tab === 'local' && confirmClear && (
            <div className="flex items-center gap-2 border border-rose-500/50 bg-rose-950/70 px-3 py-1.5 text-xs">
              <span>全削除しますか？</span>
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
                className="cursor-pointer border border-white/20 px-2 py-0.5 text-white/80 hover:bg-white/10"
              >
                取消
              </button>
            </div>
          )}
        </div>
      </div>

      {error && (
        <div className="border border-rose-500/40 bg-rose-950/40 px-4 py-3 text-sm text-rose-200">
          {error}
        </div>
      )}

      {/* LEADERBOARD VIEW */}
      {tab === 'leaderboard' ? (
        loading ? (
          <div className="flex flex-1 items-center justify-center text-sm text-white/60">
            リーダーボードを集計中...
          </div>
        ) : leaderboard.length === 0 ? (
          <div className="flex flex-1 flex-col items-center justify-center border border-white/10 bg-[#0d1622]/60 p-10 text-center">
            <div className="text-lg font-bold">サーバー戦績がまだ登録されていません</div>
            <p className="mt-2 max-w-md text-xs text-white/60">
              アンレート・デスマッチ・オンラインカスタム戦を完了すると、自動的にサーバーへ戦績が送信されランキングに反映されます。
            </p>
          </div>
        ) : (
          <div className="min-h-0 flex-1 overflow-auto border border-white/10 bg-[#0d1622]/90">
            <table className="w-full border-collapse text-left text-xs">
              <thead className="sticky top-0 border-b border-white/15 bg-[#091019] text-[10px] font-bold tracking-[0.18em] text-white/60">
                <tr>
                  <th className="px-4 py-3">RANK</th>
                  <th className="px-4 py-3">PLAYER</th>
                  <th className="px-4 py-3">TOP AGENT</th>
                  <th className="px-4 py-3 text-right">W / L (MATCHES)</th>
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
                      <td className={`px-4 py-3 text-sm font-black ${rankColor}`}>
                        #{row.rank}
                      </td>
                      <td className="px-4 py-3 font-sans">
                        <div className="font-bold text-white">{row.playerName}</div>
                        {row.playerTag && (
                          <div className="font-mono text-[10px] text-white/45">
                            {row.playerTag}
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3 font-sans text-cyan-300">
                        {ag?.nameJa || row.topAgentId}
                      </td>
                      <td className="px-4 py-3 text-right text-white/85">
                        {row.wins}W / {row.losses}L ({row.matches})
                      </td>
                      <td className="px-4 py-3 text-right font-bold text-emerald-300">
                        {row.winRatePct}%
                      </td>
                      <td className="px-4 py-3 text-right font-bold text-white">
                        {row.kdRatio.toFixed(2)}
                      </td>
                      <td className="px-4 py-3 text-right text-white/70">
                        {row.kills} / {row.deaths} / {row.assists}
                      </td>
                      <td className="px-4 py-3 text-right text-amber-200">
                        {row.headshotPct}%
                      </td>
                      <td className="px-4 py-3 text-right text-white/80">
                        {row.avgDamage.toLocaleString()}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )
      ) : (
        <>
          {/* KPI Summary Bar */}
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-7">
            {[
              {
                label: 'MATCHES',
                value: String(summary.totalMatches),
                sub: `${summary.wins}W / ${summary.losses}L`,
              },
              { label: 'WIN RATE', value: `${summary.winRatePct}%`, sub: '勝率' },
              {
                label: 'K / D',
                value: summary.kdRatio.toFixed(2),
                sub: `${summary.totalKills} / ${summary.totalDeaths}`,
              },
              { label: 'ASSISTS', value: String(summary.totalAssists), sub: '合計アシスト' },
              { label: 'HEADSHOT %', value: `${summary.avgHeadshotPct}%`, sub: 'HS率' },
              { label: 'ACCURACY', value: `${summary.avgAccuracyPct}%`, sub: '命中率' },
              {
                label: 'DAMAGE',
                value: summary.totalDamage.toLocaleString(),
                sub: '累計ダメージ',
              },
            ].map((kpi) => (
              <div key={kpi.label} className="border border-white/10 bg-[#0d1622]/90 p-3.5">
                <div className="text-[10px] font-bold tracking-[0.2em] text-white/50">
                  {kpi.label}
                </div>
                <div className="mt-1 font-mono text-2xl font-black tabular-nums text-white">
                  {kpi.value}
                </div>
                <div className="mt-0.5 text-[11px] text-white/50">{kpi.sub}</div>
              </div>
            ))}
          </div>

          {loading ? (
            <div className="flex flex-1 items-center justify-center text-sm text-white/60">
              戦績を読み込み中...
            </div>
          ) : activeRecords.length === 0 ? (
            <div className="flex flex-1 flex-col items-center justify-center border border-white/10 bg-[#0d1622]/60 p-10 text-center">
              <div className="text-lg font-bold">まだ記録されたマッチがありません</div>
              <p className="mt-2 max-w-md text-xs text-white/60">
                アンレート、デスマッチ、またはカスタムマッチを完了すると、勝敗・K/D/A・命中率・使用武器・ラウンド推移がローカルおよびサーバーへ自動保存されます。
              </p>
            </div>
          ) : (
            <div className="grid min-h-0 flex-1 grid-cols-1 gap-4 lg:grid-cols-12">
              {/* Left: Match History List */}
              <div className="flex min-h-0 flex-col border border-white/10 bg-[#0d1622]/85 lg:col-span-5">
                <div className="border-b border-white/10 px-4 py-2.5 text-[11px] font-bold tracking-[0.2em] text-white/60">
                  {tab === 'online' ? 'SERVER MATCHES' : 'RECENT MATCHES'} ({activeRecords.length})
                </div>
                <div className="flex-1 divide-y divide-white/5 overflow-y-auto">
                  {activeRecords.map((rec, idx) => {
                    const ag = AGENTS[rec.agentId];
                    const mapInfo = MAPS_DATA[rec.mapId];
                    const active = selected?.matchId === rec.matchId;
                    const resultColor =
                      rec.result === 'victory'
                        ? 'border-l-emerald-400 text-emerald-300'
                        : rec.result === 'defeat'
                        ? 'border-l-rose-500 text-rose-400'
                        : 'border-l-amber-400 text-amber-300';
                    return (
                      <button
                        key={`${rec.matchId}_${rec.userId || idx}`}
                        type="button"
                        onClick={() => setSelectedId(rec.matchId)}
                        className={`flex w-full cursor-pointer items-center justify-between border-l-4 px-4 py-3 text-left transition ${resultColor} ${
                          active ? 'bg-white/10' : 'hover:bg-white/5'
                        }`}
                      >
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-xs font-black tracking-wider">
                              {rec.result.toUpperCase()}
                            </span>
                            <span className="text-xs text-white/80">
                              {mapInfo?.nameJa || rec.mapId}
                            </span>
                            <span className="text-[10px] uppercase text-white/45">
                              {rec.isMultiplayer
                                ? rec.isCustom
                                  ? 'ONLINE CUSTOM'
                                  : 'ONLINE 5v5'
                                : rec.isCustom
                                ? 'CUSTOM'
                                : rec.mode}
                            </span>
                          </div>
                          <div className="mt-0.5 text-[11px] text-white/55">
                            {tab === 'online' && rec.playerName ? `${rec.playerName} ・ ` : ''}
                            {ag?.nameJa || rec.agentId} ・{' '}
                            {new Date(rec.timestamp).toLocaleString('ja-JP', {
                              month: '2-digit',
                              day: '2-digit',
                              hour: '2-digit',
                              minute: '2-digit',
                            })}
                          </div>
                        </div>
                        <div className="text-right font-mono tabular-nums">
                          <div className="text-sm font-black text-white">
                            {rec.mode === 'deathmatch'
                              ? `${rec.kills} KILLS`
                              : `${rec.attackersScore} - ${rec.defendersScore}`}
                          </div>
                          <div className="text-[11px] text-white/60">
                            {rec.kills}/{rec.deaths}/{rec.assists}
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Right: Selected Match Detail + Top Usage */}
              <div className="flex min-h-0 flex-col gap-4 overflow-y-auto lg:col-span-7">
                {selected && (
                  <div className="border border-white/10 bg-[#0d1622]/90 p-5">
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-3">
                      <div>
                        <div className="text-[10px] font-bold tracking-[0.22em] text-cyan-300">
                          MATCH DETAIL
                          {selected.roomId ? ` · ROOM ${selected.roomId}` : ''}
                          {selected.playerName ? ` · ${selected.playerName}` : ''}
                        </div>
                        <div className="mt-0.5 text-xl font-black">
                          {MAPS_DATA[selected.mapId]?.nameJa || selected.mapId} —{' '}
                          {selected.result.toUpperCase()}
                        </div>
                      </div>
                      <div className="font-mono text-sm tabular-nums text-white/75">
                        {Math.floor(selected.durationSec / 60)}m {selected.durationSec % 60}s
                      </div>
                    </div>

                    <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
                      <div className="bg-black/30 p-3">
                        <div className="text-[10px] text-white/50">K / D / A</div>
                        <div className="mt-0.5 font-mono text-lg font-bold tabular-nums">
                          {selected.kills} / {selected.deaths} / {selected.assists}
                        </div>
                      </div>
                      <div className="bg-black/30 p-3">
                        <div className="text-[10px] text-white/50">ACCURACY</div>
                        <div className="mt-0.5 font-mono text-lg font-bold tabular-nums">
                          {selected.shotsFired > 0
                            ? `${Math.round((selected.shotsHit / selected.shotsFired) * 100)}%`
                            : '0%'}
                        </div>
                      </div>
                      <div className="bg-black/30 p-3">
                        <div className="text-[10px] text-white/50">HEADSHOT</div>
                        <div className="mt-0.5 font-mono text-lg font-bold tabular-nums">
                          {selected.shotsHit > 0
                            ? `${Math.round((selected.headshots / selected.shotsHit) * 100)}%`
                            : '0%'}
                        </div>
                      </div>
                      <div className="bg-black/30 p-3">
                        <div className="text-[10px] text-white/50">DAMAGE</div>
                        <div className="mt-0.5 font-mono text-lg font-bold tabular-nums">
                          {selected.damageDealt.toLocaleString()}
                        </div>
                      </div>
                    </div>

                    {/* Weapon kills breakdown */}
                    <div className="mt-4">
                      <div className="text-[10px] font-bold tracking-[0.2em] text-white/50">
                        WEAPON KILLS
                      </div>
                      <div className="mt-2 flex flex-wrap gap-2">
                        {Object.entries(selected.weaponKills || {}).length === 0 ? (
                          <span className="text-xs text-white/45">記録なし</span>
                        ) : (
                          Object.entries(selected.weaponKills || {}).map(([wKey, count]) => (
                            <div
                              key={wKey}
                              className="border border-white/10 bg-white/5 px-3 py-1 font-mono text-xs tabular-nums"
                            >
                              <span className="text-white/75">
                                {WEAPONS[wKey as WeaponId]?.name || wKey.toUpperCase()}
                              </span>{' '}
                              <strong className="text-cyan-300">{count}</strong>
                            </div>
                          ))
                        )}
                      </div>
                    </div>

                    {/* Round-by-round */}
                    {selected.roundResults && selected.roundResults.length > 0 && (
                      <div className="mt-4">
                        <div className="text-[10px] font-bold tracking-[0.2em] text-white/50">
                          ROUND TIMELINE
                        </div>
                        <div className="mt-2 grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                          {selected.roundResults.map((rr) => {
                            const wonRound = rr.winner === selected.playerTeam;
                            return (
                              <div
                                key={rr.round}
                                className={`flex items-center justify-between border px-3 py-1.5 text-xs ${
                                  wonRound
                                    ? 'border-emerald-500/30 bg-emerald-500/10'
                                    : 'border-rose-500/30 bg-rose-500/10'
                                }`}
                              >
                                <span className="font-mono font-bold">R{rr.round}</span>
                                <span className="truncate px-2 text-white/75">{rr.reason}</span>
                                <span
                                  className={
                                    wonRound
                                      ? 'font-bold text-emerald-300'
                                      : 'font-bold text-rose-300'
                                  }
                                >
                                  {wonRound ? 'WIN' : 'LOSS'}
                                </span>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {/* Agent & Weapon Usage Aggregates */}
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div className="border border-white/10 bg-[#0d1622]/90 p-4">
                    <div className="text-[10px] font-bold tracking-[0.2em] text-white/55">
                      TOP AGENTS
                    </div>
                    <div className="mt-2 space-y-2">
                      {summary.agentUsage.slice(0, 5).map((item) => (
                        <div
                          key={item.agentId}
                          className="flex items-center justify-between font-mono text-xs tabular-nums"
                        >
                          <span className="font-sans font-bold text-white/90">
                            {AGENTS[item.agentId]?.nameJa || item.agentId}
                          </span>
                          <span className="text-white/65">
                            {item.matches}戦 / {item.wins}勝 / {item.kills}K
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>

                  <div className="border border-white/10 bg-[#0d1622]/90 p-4">
                    <div className="text-[10px] font-bold tracking-[0.2em] text-white/55">
                      TOP WEAPONS
                    </div>
                    <div className="mt-2 space-y-2">
                      {summary.weaponUsage.length === 0 ? (
                        <div className="text-xs text-white/45">データなし</div>
                      ) : (
                        summary.weaponUsage.slice(0, 5).map((item) => (
                          <div
                            key={item.weaponId}
                            className="flex items-center justify-between font-mono text-xs tabular-nums"
                          >
                            <span className="font-sans font-bold text-white/90">
                              {WEAPONS[item.weaponId as WeaponId]?.name ||
                                item.weaponId.toUpperCase()}
                            </span>
                            <span className="text-cyan-300">{item.kills} KILLS</span>
                          </div>
                        ))
                      )}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
};
