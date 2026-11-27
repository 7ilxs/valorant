import React, { useEffect, useMemo, useState } from 'react';
import victoryBg from '../assets/images/rp_victory_arena_bg_1795661960016.jpg';
import { AGENTS, WEAPONS } from '../game/constants';
import { MAPS_DATA } from '../game/mapsData';
import {
  getRankInfoFromRr,
  loadProgressionState,
  MatchProgressionRewardSummary,
  recordMatchProgression,
} from '../game/progressionStore';
import type { HudSnapshot, ScoreboardEntry } from '../game/types';
import { OfficialAgentImg, OfficialWeaponIcon } from './ValorantArt';

interface MatchResultOverlayProps {
  hud: HudSnapshot;
  onReturnToLobby: () => void;
  onPlayAgain: () => void;
}

type ResultTab = 'summary' | 'scoreboard' | 'timeline' | 'performance';

export const MatchResultOverlay: React.FC<MatchResultOverlayProps> = ({
  hud,
  onReturnToLobby,
  onPlayAgain,
}) => {
  const [tab, setTab] = useState<ResultTab>('summary');
  const [reward, setReward] = useState<MatchProgressionRewardSummary | null>(null);
  const [showIntroCurtain, setShowIntroCurtain] = useState<boolean>(() => {
    if (typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
      return false;
    }
    return true;
  });

  useEffect(() => {
    if (!showIntroCurtain) return;
    const timer = window.setTimeout(() => setShowIntroCurtain(false), 1850);
    return () => window.clearTimeout(timer);
  }, [showIntroCurtain]);

  const mapDef = MAPS_DATA[hud.mapId] || MAPS_DATA.ascent;
  const myScore =
    hud.playerTeam === 'attackers' ? hud.attackersScore : hud.defendersScore;
  const enemyScore =
    hud.playerTeam === 'attackers' ? hud.defendersScore : hud.attackersScore;

  const myRow: ScoreboardEntry | undefined = useMemo(
    () =>
      hud.scoreboard.find((s) => s.isPlayer) ||
      hud.scoreboard.find((s) => s.id === hud.myClientId),
    [hud.scoreboard, hud.myClientId]
  );

  const result: 'victory' | 'defeat' | 'draw' = useMemo(() => {
    if (hud.mode === 'deathmatch') {
      const sorted = [...hud.scoreboard].sort((a, b) => b.kills - a.kills);
      return sorted[0]?.isPlayer ? 'victory' : 'defeat';
    }
    if (myScore > enemyScore) return 'victory';
    if (myScore < enemyScore) return 'defeat';
    return 'draw';
  }, [hud.mode, hud.scoreboard, myScore, enemyScore]);

  const sortedBoard = useMemo(() => {
    return [...hud.scoreboard].sort((a, b) => {
      const acsA = a.acs ?? a.kills * 220 + a.assists * 40;
      const acsB = b.acs ?? b.kills * 220 + b.assists * 40;
      if (acsB !== acsA) return acsB - acsA;
      return b.kills - a.kills;
    });
  }, [hud.scoreboard]);

  const matchMvp = sortedBoard[0] || myRow || null;
  const myTeamMvp =
    sortedBoard.find((p) => p.team === hud.playerTeam) || myRow || null;

  // Record real match stats into ProgressionStore once per finished match
  useEffect(() => {
    const matchKey = `${hud.mapId}_${hud.mode}_${hud.attackersScore}_${hud.defendersScore}_${hud.roundNumber}_${myRow?.kills ?? 0}_${myRow?.deaths ?? 0}`;
    const totalDealt = (hud.combatReport || []).reduce((acc, r) => acc + r.dmgDealt, 0);
    const totalHs = (hud.combatReport || []).reduce((acc, r) => acc + r.hitsDealt.head, 0);
    const summary = recordMatchProgression({
      matchKey,
      result,
      kills: myRow?.kills ?? 0,
      deaths: myRow?.deaths ?? 0,
      assists: myRow?.assists ?? 0,
      headshots: totalHs,
      damageDealt: Math.max(myRow?.damageDealt ?? 0, totalDealt),
      roundsPlayed: Math.max(1, hud.roundNumber),
      agentId: hud.playerAgent,
    });
    setReward(summary);
  }, [
    hud.mapId,
    hud.mode,
    hud.attackersScore,
    hud.defendersScore,
    hud.roundNumber,
    hud.playerAgent,
    hud.combatReport,
    myRow?.kills,
    myRow?.deaths,
    myRow?.assists,
    result,
  ]);

  const prog = useMemo(() => loadProgressionState(), [reward]);
  const rankInfo = getRankInfoFromRr(reward?.nextTotalRr ?? prog.totalRr);

  const isVictory = result === 'victory';
  const heroColor = isVictory ? '#18e6b8' : result === 'defeat' ? '#ff4655' : '#f5d16c';
  const heroTitle = isVictory ? 'VICTORY' : result === 'defeat' ? 'DEFEAT' : 'DRAW';
  const heroJa = isVictory ? 'マッチ勝利' : result === 'defeat' ? 'マッチ敗北' : '引き分け';

  const roundHistory = hud.roundHistory || [];
  const combatReport = hud.combatReport || [];

  return (
    <div className="fixed inset-0 z-50 flex flex-col overflow-hidden bg-[#080e16] text-[#ece8e1] rp-screen-enter">
      {/* Skippable Dramatic VICTORY / DEFEAT Match-End Reveal Curtain */}
      {showIntroCurtain && (
        <button
          type="button"
          onClick={() => setShowIntroCurtain(false)}
          className="fixed inset-0 z-[60] flex cursor-pointer flex-col items-center justify-center bg-[#060a10]/94 text-center focus:outline-none"
        >
          <div className="rp-match-end-reveal flex flex-col items-center px-8">
            <div className="font-mono text-xs font-bold tracking-[0.42em] text-white/65 uppercase">
              {mapDef.codename} · {hud.mode.toUpperCase()} · FINAL SCORE
            </div>
            <div
              className="mt-2 border-y-2 px-16 py-4"
              style={{ borderColor: heroColor }}
            >
              <div
                className="font-valorant text-7xl font-bold leading-none tracking-[0.18em] sm:text-8xl"
                style={{ color: heroColor }}
              >
                {heroTitle}
              </div>
              <div className="mt-2 font-valorant text-4xl font-bold leading-none text-white tabular-nums">
                {hud.mode === 'deathmatch'
                  ? `${myRow?.kills ?? 0} KILLS`
                  : `${myScore} — ${enemyScore}`}
              </div>
            </div>
            <div className="mt-4 font-mono text-[10px] tracking-[0.26em] text-white/45 uppercase">
              CLICK TO CONTINUE
            </div>
          </div>
        </button>
      )}

      {/* Original Victory Arena Horizon Backdrop */}
      <img
        src={victoryBg}
        alt=""
        className="pointer-events-none absolute inset-0 h-full w-full object-cover opacity-32"
      />
      <div
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            'radial-gradient(ellipse at 50% 25%, rgba(16, 30, 44, 0.55) 0%, rgba(8, 14, 22, 0.94) 70%, rgba(6, 10, 16, 0.98) 100%)',
        }}
      />

      {/* Top Match Result Ribbon & Navigation */}
      <header className="relative z-10 flex flex-wrap items-center justify-between gap-4 border-b border-white/15 bg-[#0a121c]/88 px-6 py-3">
        <div className="flex items-center gap-5">
          <div>
            <div className="font-mono text-[10px] font-bold tracking-[0.26em] text-[#9fb2c5]">
              {mapDef.codename} ({mapDef.nameJa}) · {hud.mode.toUpperCase()}
            </div>
            <div className="flex items-baseline gap-3">
              <h1
                className="font-valorant text-4xl font-bold leading-none tracking-[0.14em]"
                style={{ color: heroColor }}
              >
                {heroTitle}
              </h1>
              <span className="font-valorant text-3xl font-bold leading-none text-white tabular-nums">
                {hud.mode === 'deathmatch'
                  ? `${myRow?.kills ?? 0} KILLS`
                  : `${myScore} - ${enemyScore}`}
              </span>
              <span className="text-xs font-bold text-[#9fb2c5]">{heroJa}</span>
            </div>
          </div>
        </div>

        {/* Sub-Tabs matching VALORANT Post-Match Screen */}
        <nav className="flex items-center gap-1 border border-white/15 bg-[#0b131d] p-0.5">
          {(
            [
              { id: 'summary', label: 'サマリー / MVP' },
              { id: 'scoreboard', label: 'スコアボード' },
              { id: 'timeline', label: 'タイムライン' },
              { id: 'performance', label: 'パフォーマンス' },
            ] as Array<{ id: ResultTab; label: string }>
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`cursor-pointer px-4 py-1.5 text-xs font-bold tracking-wider transition-colors ${
                tab === item.id
                  ? 'bg-[#ece8e1] text-[#0b121b]'
                  : 'text-[#9fb2c5] hover:text-white'
              }`}
            >
              {item.label}
            </button>
          ))}
        </nav>

        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={onPlayAgain}
            className="rp-cta-primary cursor-pointer bg-[#ff4655] px-5 py-2 font-display text-xs font-bold tracking-[0.16em] text-white uppercase hover:bg-[#ff5f6d]"
          >
            もう一度プレイ
          </button>
          <button
            type="button"
            onClick={onReturnToLobby}
            className="cursor-pointer border border-white/25 bg-white/8 px-4 py-2 font-display text-xs font-bold tracking-[0.14em] text-[#ece8e1] hover:border-[#18e6b8] hover:text-[#18e6b8]"
          >
            ロビーへ戻る
          </button>
        </div>
      </header>

      {/* Main Content */}
      <main className="relative z-10 mx-auto flex min-h-0 w-full max-w-[1380px] flex-1 flex-col overflow-y-auto px-6 py-5">
        {tab === 'summary' && (
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
            {/* Left 7 cols: MATCH MVP Hero Showcase + Personal Stats */}
            <div className="flex flex-col gap-4 lg:col-span-7">
              {matchMvp && (
                <div className="relative overflow-hidden border border-white/15 bg-[#0e1824]/92 p-5">
                  <div className="flex flex-wrap items-center justify-between gap-4">
                    <div className="flex items-center gap-4">
                      <div className="relative h-24 w-24 shrink-0 border border-amber-400/60 bg-[#142230]">
                        <OfficialAgentImg
                          agentId={matchMvp.agentId}
                          variant="display"
                          alt={matchMvp.name}
                          className="h-full w-full object-contain object-bottom"
                        />
                      </div>
                      <div>
                        <div className="font-mono text-[10px] font-black tracking-[0.28em] text-amber-300">
                          MATCH MVP · 最優秀プレイヤー
                        </div>
                        <div className="mt-1 font-valorant text-4xl font-bold leading-none text-white">
                          {matchMvp.name}
                          {matchMvp.isPlayer ? ' (YOU)' : ''}
                        </div>
                        <div className="mt-1 text-xs font-semibold text-[#18e6b8]">
                          {(AGENTS[matchMvp.agentId] || AGENTS.jett).nameJa} ·{' '}
                          {matchMvp.team === 'attackers' ? 'ATTACKERS' : 'DEFENDERS'}
                        </div>
                      </div>
                    </div>

                    <div className="grid grid-cols-3 gap-3 text-center font-mono tabular-nums">
                      <div className="border border-white/10 bg-[#09111a] px-3.5 py-2">
                        <div className="text-[9px] text-[#9fb2c5]">ACS</div>
                        <div className="text-xl font-black text-amber-300">
                          {matchMvp.acs ?? matchMvp.kills * 220 + matchMvp.assists * 40}
                        </div>
                      </div>
                      <div className="border border-white/10 bg-[#09111a] px-3.5 py-2">
                        <div className="text-[9px] text-[#9fb2c5]">K / D / A</div>
                        <div className="text-xl font-black text-white">
                          {matchMvp.kills}/{matchMvp.deaths}/{matchMvp.assists}
                        </div>
                      </div>
                      <div className="border border-white/10 bg-[#09111a] px-3.5 py-2">
                        <div className="text-[9px] text-[#9fb2c5]">K/D</div>
                        <div className="text-xl font-black text-[#18e6b8]">
                          {(matchMvp.kills / Math.max(1, matchMvp.deaths)).toFixed(2)}
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* Personal Match Performance KPI Row */}
              {myRow && (
                <div className="border border-white/15 bg-[#0e1824]/90 p-5">
                  <div className="mb-3 flex items-center justify-between border-b border-white/10 pb-2">
                    <span className="font-valorant text-xl font-bold tracking-[0.14em] text-white">
                      YOUR MATCH PERFORMANCE · 個人成績
                    </span>
                    {myTeamMvp?.id === myRow.id && (
                      <span className="font-mono text-[10px] font-bold tracking-widest text-[#18e6b8]">
                        ★ TEAM MVP
                      </span>
                    )}
                  </div>
                  <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 font-mono tabular-nums">
                    <div className="bg-[#09111a] p-3">
                      <div className="text-[10px] text-[#9fb2c5]">K / D / A</div>
                      <div className="mt-1 text-2xl font-black text-white">
                        {myRow.kills} / {myRow.deaths} / {myRow.assists}
                      </div>
                    </div>
                    <div className="bg-[#09111a] p-3">
                      <div className="text-[10px] text-[#9fb2c5]">K/D RATIO</div>
                      <div className="mt-1 text-2xl font-black text-[#18e6b8]">
                        {(myRow.kills / Math.max(1, myRow.deaths)).toFixed(2)}
                      </div>
                    </div>
                    <div className="bg-[#09111a] p-3">
                      <div className="text-[10px] text-[#9fb2c5]">COMBAT SCORE</div>
                      <div className="mt-1 text-2xl font-black text-amber-300">
                        {myRow.acs ?? myRow.kills * 220 + myRow.assists * 40}
                      </div>
                    </div>
                    <div className="bg-[#09111a] p-3">
                      <div className="text-[10px] text-[#9fb2c5]">ROUNDS PLAYED</div>
                      <div className="mt-1 text-2xl font-black text-white">
                        {hud.roundNumber}
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* Mission Progress Snapshot */}
              <div className="border border-white/15 bg-[#0e1824]/90 p-4">
                <div className="mb-2.5 font-valorant text-lg font-bold tracking-[0.12em] text-white">
                  ACTIVE MISSIONS PROGRESS
                </div>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                  {prog.missions.slice(0, 3).map((m) => {
                    const pct = Math.min(100, Math.round((m.progress / Math.max(1, m.target)) * 100));
                    return (
                      <div key={m.id} className="border border-white/10 bg-[#09111a] p-3">
                        <div className="truncate text-xs font-bold text-white">{m.title}</div>
                        <div className="mt-1 flex justify-between font-mono text-[10px] text-[#9fb2c5] tabular-nums">
                          <span>
                            {m.progress}/{m.target}
                          </span>
                          <span className="text-[#18e6b8]">+{m.xpReward} XP</span>
                        </div>
                        <div className="mt-1.5 h-1 w-full bg-white/10">
                          <div className="h-full bg-[#18e6b8]" style={{ width: `${pct}%` }} />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Right 5 cols: Rank Progression (RR + Rank Up/Down Animation) + XP/VP Earned */}
            <div className="flex flex-col gap-4 lg:col-span-5">
              {/* Rank Progression Card */}
              <div className="border border-white/15 bg-[#0e1824]/94 p-5 text-center">
                <div className="font-mono text-[10px] font-bold tracking-[0.26em] text-[#9fb2c5]">
                  COMPETITIVE RATING (ローカル暫定ランク)
                </div>

                {reward?.rankChange && (
                  <div
                    className={`rp-rankup-enter mt-2 border px-3 py-1.5 font-valorant text-lg font-bold tracking-[0.18em] ${
                      reward.rankChange.direction === 'up'
                        ? 'border-[#18e6b8] bg-[#18e6b8]/18 text-[#18e6b8]'
                        : 'border-[#ff4655] bg-[#ff4655]/18 text-[#ff8b94]'
                    }`}
                  >
                    {reward.rankChange.direction === 'up'
                      ? `RANK UP! ${reward.rankChange.fromTier} → ${reward.rankChange.toTier}`
                      : `RANK DOWN · ${reward.rankChange.fromTier} → ${reward.rankChange.toTier}`}
                  </div>
                )}

                <div className="my-5 flex flex-col items-center">
                  <div
                    className="flex h-24 w-24 items-center justify-center rotate-45 border-2 shadow-xl"
                    style={{
                      borderColor: rankInfo.tier.color,
                      background: `radial-gradient(circle, ${rankInfo.tier.color}33 0%, #0a121b 72%)`,
                    }}
                  >
                    <span
                      className="-rotate-45 font-valorant text-2xl font-bold tracking-wider"
                      style={{ color: rankInfo.tier.accent }}
                    >
                      {rankInfo.tier.name.split(' ')[0].slice(0, 4)}
                    </span>
                  </div>
                  <div
                    className="mt-4 font-valorant text-3xl font-bold tracking-[0.14em]"
                    style={{ color: rankInfo.tier.accent }}
                  >
                    {rankInfo.tier.name}
                  </div>
                  <div className="text-xs text-[#9fb2c5]">{rankInfo.tier.nameJa}</div>
                </div>

                {/* RR Bar */}
                <div className="font-mono tabular-nums">
                  <div className="mb-1 flex items-center justify-between text-xs">
                    <span className="text-[#9fb2c5]">RANK RATING</span>
                    <span className="font-bold text-white">
                      {rankInfo.rrInTier} / 100 RR{' '}
                      <span
                        className={
                          (reward?.rrDelta ?? 0) >= 0 ? 'text-[#18e6b8]' : 'text-[#ff4655]'
                        }
                      >
                        ({(reward?.rrDelta ?? 0) >= 0 ? '+' : ''}
                        {reward?.rrDelta ?? 0})
                      </span>
                    </span>
                  </div>
                  <div className="h-2.5 w-full overflow-hidden bg-white/10">
                    <div
                      className="h-full transition-all duration-500"
                      style={{
                        width: `${Math.min(100, rankInfo.rrInTier)}%`,
                        backgroundColor: rankInfo.tier.color,
                      }}
                    />
                  </div>
                </div>
              </div>

              {/* XP & Virtual Currency Earned */}
              <div className="border border-white/15 bg-[#0e1824]/92 p-5 font-mono tabular-nums">
                <div className="mb-3 font-valorant text-xl font-bold tracking-[0.12em] text-white">
                  REWARDS EARNED · 獲得報酬
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div className="border border-[#18e6b8]/35 bg-[#0d2228] p-3">
                    <div className="text-[10px] text-[#18e6b8]">MATCH XP</div>
                    <div className="mt-0.5 text-2xl font-black text-white">
                      +{(reward?.xpGained ?? 0).toLocaleString()}
                    </div>
                  </div>
                  <div className="border border-amber-400/35 bg-[#221b0d] p-3">
                    <div className="text-[10px] text-amber-300">VIRTUAL VP</div>
                    <div className="mt-0.5 text-2xl font-black text-white">
                      +{(reward?.vpGained ?? 0).toLocaleString()}
                    </div>
                  </div>
                </div>
                <div className="mt-3 flex items-center justify-between border-t border-white/10 pt-2.5 text-xs">
                  <span className="text-[#9fb2c5]">ACCOUNT LEVEL</span>
                  <span className="font-bold text-white">
                    LV.{prog.level} ({prog.xp}/1,000 XP)
                  </span>
                </div>
              </div>
            </div>
          </div>
        )}

        {tab === 'scoreboard' && (
          <div className="overflow-x-auto border border-white/15 bg-[#0d1622]/94">
            <table className="w-full border-collapse text-left text-xs">
              <thead className="border-b border-white/15 bg-[#09111a] font-mono text-[10px] tracking-[0.18em] text-[#9fb2c5]">
                <tr>
                  <th className="px-4 py-3">PLAYER</th>
                  <th className="px-4 py-3">TEAM</th>
                  <th className="px-4 py-3 text-right">ACS</th>
                  <th className="px-4 py-3 text-right">K / D / A</th>
                  <th className="px-4 py-3 text-right">K/D</th>
                  <th className="px-4 py-3 text-right">WEAPON</th>
                  <th className="px-4 py-3 text-right">CREDITS</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/8 font-mono tabular-nums">
                {sortedBoard.map((p, idx) => {
                  const ag = AGENTS[p.agentId] || AGENTS.jett;
                  const isAlly = p.team === hud.playerTeam;
                  return (
                    <tr
                      key={p.id}
                      className={
                        p.isPlayer
                          ? 'bg-[#18e6b8]/12'
                          : isAlly
                          ? 'bg-[#10212b]/50 hover:bg-white/5'
                          : 'bg-[#221218]/45 hover:bg-white/5'
                      }
                    >
                      <td className="px-4 py-2.5 font-sans">
                        <div className="flex items-center gap-2.5">
                          <OfficialAgentImg
                            agentId={p.agentId}
                            variant="display"
                            alt={ag.nameJa}
                            className="h-8 w-8 border border-white/15 bg-[#0a121b] object-contain object-bottom"
                          />
                          <div>
                            <div className="font-bold text-white">
                              {p.name}
                              {p.isPlayer && (
                                <span className="ml-1.5 font-mono text-[10px] text-[#18e6b8]">
                                  YOU
                                </span>
                              )}
                              {idx === 0 && (
                                <span className="ml-1.5 font-mono text-[10px] text-amber-300">
                                  MVP
                                </span>
                              )}
                            </div>
                            <div className="text-[10px] text-[#9fb2c5]">{ag.nameJa}</div>
                          </div>
                        </div>
                      </td>
                      <td
                        className={`px-4 py-2.5 font-bold ${
                          p.team === 'attackers' ? 'text-[#18e6b8]' : 'text-[#ff4655]'
                        }`}
                      >
                        {p.team === 'attackers' ? 'ATK' : 'DEF'}
                      </td>
                      <td className="px-4 py-2.5 text-right font-bold text-amber-300">
                        {p.acs ?? p.kills * 220 + p.assists * 40}
                      </td>
                      <td className="px-4 py-2.5 text-right font-bold text-white">
                        {p.kills} / {p.deaths} / {p.assists}
                      </td>
                      <td className="px-4 py-2.5 text-right text-[#cbd5e1]">
                        {(p.kills / Math.max(1, p.deaths)).toFixed(2)}
                      </td>
                      <td className="px-4 py-2.5 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          <OfficialWeaponIcon
                            weaponId={p.weaponId}
                            variant="display"
                            invertToWhite
                            className="h-4 w-auto max-w-[60px] text-white"
                          />
                          <span className="text-[10px] text-[#9fb2c5]">
                            {WEAPONS[p.weaponId]?.name}
                          </span>
                        </div>
                      </td>
                      <td className="px-4 py-2.5 text-right text-[#18e6b8]">
                        ¤{p.credits.toLocaleString()}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {tab === 'timeline' && (
          <div className="border border-white/15 bg-[#0d1622]/94 p-5">
            <div className="mb-4 flex items-center justify-between border-b border-white/10 pb-2">
              <span className="font-valorant text-2xl font-bold tracking-[0.12em] text-white">
                ROUND-BY-ROUND TIMELINE · ラウンド推移
              </span>
              <span className="font-mono text-xs text-[#9fb2c5]">
                全 {roundHistory.length} ラウンド記録
              </span>
            </div>

            {roundHistory.length === 0 ? (
              <div className="py-12 text-center text-sm text-[#9fb2c5]">
                このモードではラウンドタイムラインは記録されません。
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4 md:grid-cols-6">
                {roundHistory.map((rr) => {
                  const won = rr.winner === hud.playerTeam;
                  const reasonLabel =
                    rr.reason === 'spike'
                      ? 'スパイク爆発'
                      : rr.reason === 'defuse'
                      ? 'スパイク解除'
                      : rr.reason === 'time'
                      ? '時間切れ'
                      : '敵チーム全滅';
                  const reasonGlyph =
                    rr.reason === 'spike'
                      ? '◆'
                      : rr.reason === 'defuse'
                      ? '✦'
                      : rr.reason === 'time'
                      ? '◷'
                      : '✕';
                  return (
                    <div
                      key={rr.round}
                      className={`flex flex-col items-center justify-between border p-3 text-center ${
                        won
                          ? 'border-[#18e6b8]/55 bg-[#102a2e]/75'
                          : 'border-[#ff4655]/55 bg-[#2a1218]/75'
                      }`}
                    >
                      <div className="font-mono text-[10px] font-bold text-white/60">
                        ROUND {rr.round}
                      </div>
                      <div
                        className={`my-2 font-valorant text-2xl font-bold ${
                          won ? 'text-[#18e6b8]' : 'text-[#ff4655]'
                        }`}
                      >
                        {reasonGlyph} {won ? 'WIN' : 'LOSS'}
                      </div>
                      <div className="text-[11px] font-semibold text-[#ece8e1]">{reasonLabel}</div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {tab === 'performance' && (
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <div className="border border-white/15 bg-[#0d1622]/94 p-5">
              <div className="mb-3 border-b border-white/10 pb-2 font-valorant text-xl font-bold tracking-[0.12em] text-white">
                LAST ROUND COMBAT BREAKDOWN · ダメージ分析
              </div>
              {combatReport.length === 0 ? (
                <div className="py-8 text-center text-xs text-[#9fb2c5]">
                  最終ラウンドの交戦ダメージデータはありません。
                </div>
              ) : (
                <div className="divide-y divide-white/10 font-mono text-xs tabular-nums">
                  {combatReport.map((entry) => (
                    <div
                      key={entry.opponentName}
                      className="flex items-center justify-between py-2.5"
                    >
                      <div className="flex items-center gap-2.5">
                        <OfficialAgentImg
                          agentId={entry.opponentAgent}
                          variant="display"
                          alt={entry.opponentName}
                          className="h-8 w-8 border border-white/15 object-contain object-bottom"
                        />
                        <div>
                          <div className="font-sans font-bold text-white">
                            {entry.opponentName}
                          </div>
                          <div className="text-[10px] text-[#9fb2c5]">
                            HEAD {entry.hitsDealt.head} · BODY {entry.hitsDealt.body} · LEG{' '}
                            {entry.hitsDealt.leg}
                          </div>
                        </div>
                      </div>
                      <div className="text-right">
                        <div className="font-bold text-[#18e6b8]">与 {entry.dmgDealt} DMG</div>
                        <div className="text-[#ff4655]">被 {entry.dmgTaken} DMG</div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="border border-white/15 bg-[#0d1622]/94 p-5">
              <div className="mb-3 border-b border-white/10 pb-2 font-valorant text-xl font-bold tracking-[0.12em] text-white">
                MATCH SUMMARY METRICS
              </div>
              <div className="space-y-2.5 font-mono text-xs tabular-nums">
                <div className="flex justify-between border-b border-white/8 pb-2">
                  <span className="text-[#9fb2c5]">MAP</span>
                  <span className="font-bold text-white">{mapDef.codename} ({mapDef.nameJa})</span>
                </div>
                <div className="flex justify-between border-b border-white/8 pb-2">
                  <span className="text-[#9fb2c5]">PLAYED AGENT</span>
                  <span className="font-bold text-[#18e6b8]">
                    {(AGENTS[hud.playerAgent] || AGENTS.jett).nameJa}
                  </span>
                </div>
                <div className="flex justify-between border-b border-white/8 pb-2">
                  <span className="text-[#9fb2c5]">FINAL SCORE</span>
                  <span className="font-bold text-white">
                    {hud.attackersScore} - {hud.defendersScore}
                  </span>
                </div>
                <div className="flex justify-between border-b border-white/8 pb-2">
                  <span className="text-[#9fb2c5]">MODE</span>
                  <span className="font-bold uppercase text-white">{hud.mode}</span>
                </div>
              </div>
            </div>
          </div>
        )}
      </main>
    </div>
  );
};
