import React, { lazy, Suspense, useEffect, useMemo, useState } from 'react';
import victoryBg from '../assets/images/rp_victory_arena_bg_1795661960016.jpg';
import { audioEngine } from '../game/audio';
import type { MatchHistoryRecord, RoundHistoryEntry } from '../game/careerStore';
import { AGENTS, WEAPONS } from '../game/constants';
import { MAPS_DATA } from '../game/mapsData';
import {
  BATTLE_PASS_TIERS,
  getAgentContractTierInfo,
  getRankInfoFromRr,
  loadProgressionState,
  MatchProgressionRewardSummary,
  recordMatchProgression,
} from '../game/progressionStore';
import type {
  AbilityKey,
  AgentId,
  CombatReportEntry,
  HudSnapshot,
  MapId,
  ScoreboardEntry,
  Team,
  WeaponId,
} from '../game/types';
import { OfficialAgentImg, OfficialWeaponIcon } from './ValorantArt';

const ModelPreview3D = lazy(() =>
  import('./ModelPreview3D').then((m) => ({ default: m.ModelPreview3D }))
);

export interface MatchResultOverlayProps {
  hud?: HudSnapshot;
  storedMatch?: MatchHistoryRecord;
  onReturnToLobby: () => void;
  onPlayAgain?: () => void;
  previewMode?: boolean;
  initialTab?: ResultTab;
  previewReward?: MatchProgressionRewardSummary;
  previewTrigger?: number;
}

export type ResultTab = 'mvp' | 'summary' | 'scoreboard' | 'timeline' | 'performance' | 'progression';
type ScoreboardSortKey =
  | 'acs'
  | 'kills'
  | 'deaths'
  | 'assists'
  | 'kd'
  | 'damageDealt'
  | 'firstKills'
  | 'spikePlants'
  | 'spikeDefuses';

const TAB_SEQUENCE: ResultTab[] = [
  'mvp',
  'summary',
  'scoreboard',
  'timeline',
  'performance',
  'progression',
];

function formatDuration(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = Math.max(0, Math.round(sec % 60));
  return `${m}分 ${String(s).padStart(2, '0')}秒`;
}

export const MatchResultOverlay: React.FC<MatchResultOverlayProps> = ({
  hud,
  storedMatch,
  onReturnToLobby,
  onPlayAgain,
  previewMode = false,
  initialTab,
  previewReward,
  previewTrigger = 0,
}) => {
  const isStoredReview = Boolean(storedMatch && !hud);
  const [tab, setTab] = useState<ResultTab>(() => initialTab || (isStoredReview ? 'summary' : 'mvp'));
  const [reward, setReward] = useState<MatchProgressionRewardSummary | null>(() => previewReward ?? null);
  const [sortKey, setSortKey] = useState<ScoreboardSortKey>('acs');
  const [sortDir, setSortDir] = useState<'desc' | 'asc'>('desc');
  const [selectedRoundNum, setSelectedRoundNum] = useState<number>(1);
  const [showIntroCurtain, setShowIntroCurtain] = useState<boolean>(() => {
    if (isStoredReview || (initialTab && initialTab !== 'mvp')) return false;
    if (
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    ) {
      return false;
    }
    return true;
  });

  useEffect(() => {
    if (initialTab) setTab(initialTab);
  }, [initialTab]);

  useEffect(() => {
    if (previewTrigger <= 0) return;
    setShowIntroCurtain(true);
  }, [previewTrigger]);

  useEffect(() => {
    if (!showIntroCurtain) return;
    const timer = window.setTimeout(() => setShowIntroCurtain(false), 1850);
    return () => window.clearTimeout(timer);
  }, [showIntroCurtain]);

  const mapId: MapId = hud?.mapId || storedMatch?.mapId || 'ascent';
  const mapDef = MAPS_DATA[mapId] || MAPS_DATA.ascent;
  const mode = hud?.mode || storedMatch?.mode || 'tactical';
  const playerTeam: Team = hud?.playerTeam || storedMatch?.playerTeam || 'attackers';
  const playerAgent: AgentId = hud?.playerAgent || storedMatch?.agentId || 'jett';
  const attackersScore = hud?.attackersScore ?? storedMatch?.attackersScore ?? 0;
  const defendersScore = hud?.defendersScore ?? storedMatch?.defendersScore ?? 0;
  const myScore = playerTeam === 'attackers' ? attackersScore : defendersScore;
  const enemyScore = playerTeam === 'attackers' ? defendersScore : attackersScore;
  const matchTimestamp = storedMatch?.timestamp || Date.now();
  const durationSec =
    hud?.matchSummaryTelemetry?.durationSec ||
    storedMatch?.durationSec ||
    Math.max(60, (attackersScore + defendersScore) * 90);

  const scoreboardEntries: ScoreboardEntry[] = useMemo(() => {
    if (hud?.scoreboard && hud.scoreboard.length > 0) {
      return hud.scoreboard;
    }
    if (storedMatch?.participants && storedMatch.participants.length > 0) {
      return storedMatch.participants.map((p) => ({
        id: p.id,
        name: p.name,
        team: p.team,
        agentId: p.agentId,
        alive: true,
        hp: 100,
        shield: 0,
        kills: p.kills,
        deaths: p.deaths,
        assists: p.assists,
        credits: 0,
        weaponId: 'vandal' as WeaponId,
        isPlayer: p.isPlayer,
        acs: p.acs,
        damageDealt: p.damageDealt,
        firstKills: p.firstKills ?? 0,
        firstDeaths: 0,
        spikePlants: p.spikePlants ?? 0,
        spikeDefuses: p.spikeDefuses ?? 0,
        pingMs: p.pingMs ?? null,
      }));
    }
    if (storedMatch) {
      return [
        {
          id: 'player',
          name: storedMatch.playerName || 'YOU',
          team: storedMatch.playerTeam,
          agentId: storedMatch.agentId,
          alive: true,
          hp: 100,
          shield: 0,
          kills: storedMatch.kills,
          deaths: storedMatch.deaths,
          assists: storedMatch.assists,
          credits: 0,
          weaponId: 'vandal' as WeaponId,
          isPlayer: true,
          acs: storedMatch.acs,
          damageDealt: storedMatch.damageDealt,
          firstKills: storedMatch.firstKills ?? 0,
          firstDeaths: storedMatch.firstDeaths ?? 0,
          spikePlants: storedMatch.spikePlants ?? 0,
          spikeDefuses: storedMatch.spikeDefuses ?? 0,
        },
      ];
    }
    return [];
  }, [hud?.scoreboard, storedMatch]);

  const myRow: ScoreboardEntry | undefined = useMemo(
    () =>
      scoreboardEntries.find((s) => s.isPlayer) ||
      (hud ? scoreboardEntries.find((s) => s.id === hud.myClientId) : scoreboardEntries[0]),
    [scoreboardEntries, hud]
  );

  const result: 'victory' | 'defeat' | 'draw' = useMemo(() => {
    if (storedMatch) return storedMatch.result;
    if (mode === 'deathmatch') {
      const sorted = [...scoreboardEntries].sort((a, b) => b.kills - a.kills);
      return sorted[0]?.isPlayer ? 'victory' : 'defeat';
    }
    if (myScore > enemyScore) return 'victory';
    if (myScore < enemyScore) return 'defeat';
    return 'draw';
  }, [storedMatch, mode, scoreboardEntries, myScore, enemyScore]);

  const acsRankOrdered = useMemo(() => {
    return [...scoreboardEntries].sort((a, b) => {
      const acsA = a.acs ?? a.kills * 220 + a.assists * 40;
      const acsB = b.acs ?? b.kills * 220 + b.assists * 40;
      if (acsB !== acsA) return acsB - acsA;
      return b.kills - a.kills;
    });
  }, [scoreboardEntries]);

  const matchMvp = acsRankOrdered[0] || myRow || null;
  const myTeamMvp = acsRankOrdered.find((p) => p.team === playerTeam) || myRow || null;
  const enemyTeamMvp = acsRankOrdered.find((p) => p.team !== playerTeam) || null;

  const sortedBoard = useMemo(() => {
    const getVal = (p: ScoreboardEntry, key: ScoreboardSortKey): number => {
      if (key === 'acs') return p.acs ?? p.kills * 220 + p.assists * 40;
      if (key === 'kills') return p.kills;
      if (key === 'deaths') return p.deaths;
      if (key === 'assists') return p.assists;
      if (key === 'kd') return p.kills / Math.max(1, p.deaths);
      if (key === 'damageDealt') return p.damageDealt ?? p.kills * 145;
      if (key === 'firstKills') return p.firstKills ?? 0;
      if (key === 'spikePlants') return p.spikePlants ?? 0;
      if (key === 'spikeDefuses') return p.spikeDefuses ?? 0;
      return 0;
    };
    return [...scoreboardEntries].sort((a, b) => {
      const va = getVal(a, sortKey);
      const vb = getVal(b, sortKey);
      return sortDir === 'desc' ? vb - va : va - vb;
    });
  }, [scoreboardEntries, sortKey, sortDir]);

  const roundHistory: RoundHistoryEntry[] = useMemo(
    () => (hud?.roundHistory as RoundHistoryEntry[]) || storedMatch?.roundResults || [],
    [hud?.roundHistory, storedMatch?.roundResults]
  );

  useEffect(() => {
    if (roundHistory.length > 0) {
      setSelectedRoundNum(roundHistory[roundHistory.length - 1].round);
    }
  }, [roundHistory]);

  const combatReport: CombatReportEntry[] = useMemo(
    () => hud?.combatReport || storedMatch?.combatReport || [],
    [hud?.combatReport, storedMatch?.combatReport]
  );

  // Record real match stats into ProgressionStore once per live finished match (skipped in previewMode)
  useEffect(() => {
    if (previewMode) {
      if (previewReward) setReward(previewReward);
      return;
    }
    if (!hud || isStoredReview) return;
    const matchKey =
      hud.matchSummaryTelemetry?.matchId ||
      `${hud.mapId}_${hud.mode}_${hud.attackersScore}_${hud.defendersScore}_${hud.roundNumber}_${myRow?.kills ?? 0}_${myRow?.deaths ?? 0}`;
    const totalDealt =
      hud.matchSummaryTelemetry?.damageDealt ??
      (hud.combatReport || []).reduce((acc, r) => acc + r.dmgDealt, 0);
    const totalHs =
      hud.matchSummaryTelemetry?.headshots ??
      (hud.combatReport || []).reduce((acc, r) => acc + r.hitsDealt.head, 0);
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
  }, [hud, isStoredReview, myRow, previewMode, previewReward, result]);

  const prog = useMemo(() => loadProgressionState(), [reward]);
  const rankInfo = getRankInfoFromRr(reward?.nextTotalRr ?? prog.totalRr);
  const peakRankInfo = getRankInfoFromRr(prog.peakRr || prog.totalRr);
  const contractAgentId = reward?.contractAgentId || prog.activeContractAgentId || playerAgent;
  const contractXp = prog.agentContractXp[contractAgentId] || 0;
  const contractInfo = getAgentContractTierInfo(contractXp);
  const bpTierCount = BATTLE_PASS_TIERS.filter((t) => prog.battlePassXp >= t.xpRequired).length;

  const isVictory = result === 'victory';
  const heroColor = isVictory ? '#18e6b8' : result === 'defeat' ? '#ff4655' : '#f5d16c';
  const heroTitle = isVictory ? 'VICTORY' : result === 'defeat' ? 'DEFEAT' : 'DRAW';
  const heroJa = isVictory ? 'マッチ勝利' : result === 'defeat' ? 'マッチ敗北' : '引き分け';

  // Telemetry & Hit Zones
  const shotsFired = hud?.matchSummaryTelemetry?.shotsFired ?? storedMatch?.shotsFired ?? 0;
  const shotsHit = hud?.matchSummaryTelemetry?.shotsHit ?? storedMatch?.shotsHit ?? 0;
  const headshots = hud?.matchSummaryTelemetry?.headshots ?? storedMatch?.headshots ?? 0;
  const accuracyPct = shotsFired > 0 ? Math.round((shotsHit / shotsFired) * 100) : 0;
  const headshotPct = shotsHit > 0 ? Math.round((headshots / shotsHit) * 100) : 0;
  const firstKills =
    hud?.matchSummaryTelemetry?.firstKills ?? storedMatch?.firstKills ?? myRow?.firstKills ?? 0;
  const firstDeaths =
    hud?.matchSummaryTelemetry?.firstDeaths ?? storedMatch?.firstDeaths ?? myRow?.firstDeaths ?? 0;
  const spikePlants =
    hud?.matchSummaryTelemetry?.spikePlants ?? storedMatch?.spikePlants ?? myRow?.spikePlants ?? 0;
  const spikeDefuses =
    hud?.matchSummaryTelemetry?.spikeDefuses ??
    storedMatch?.spikeDefuses ??
    myRow?.spikeDefuses ??
    0;

  const hitZones = useMemo(() => {
    const src = hud?.matchSummaryTelemetry?.hitZones || storedMatch?.hitZones;
    if (src && src.head + src.body + src.leg > 0) return src;
    let h = 0;
    let b = 0;
    let l = 0;
    for (const cr of combatReport) {
      h += cr.hitsDealt.head;
      b += cr.hitsDealt.body;
      l += cr.hitsDealt.leg;
    }
    if (h + b + l === 0 && shotsHit > 0) {
      h = headshots;
      b = Math.max(0, shotsHit - headshots);
    }
    return { head: h, body: b, leg: l };
  }, [
    hud?.matchSummaryTelemetry?.hitZones,
    storedMatch?.hitZones,
    combatReport,
    shotsHit,
    headshots,
  ]);

  const totalZoneHits = Math.max(1, hitZones.head + hitZones.body + hitZones.leg);
  const headZonePct = Math.round((hitZones.head / totalZoneHits) * 100);
  const bodyZonePct = Math.round((hitZones.body / totalZoneHits) * 100);
  const legZonePct = Math.max(0, 100 - headZonePct - bodyZonePct);

  const weaponKillsMap = useMemo(
    () => hud?.matchSummaryTelemetry?.weaponKills || storedMatch?.weaponKills || {},
    [hud?.matchSummaryTelemetry?.weaponKills, storedMatch?.weaponKills]
  );

  const abilityUsageMap: Partial<Record<AbilityKey, number>> = useMemo(
    () => hud?.matchSummaryTelemetry?.abilityUsage || storedMatch?.abilityUsage || {},
    [hud?.matchSummaryTelemetry?.abilityUsage, storedMatch?.abilityUsage]
  );

  const multiKillAndClutchCounts = useMemo(() => {
    let doubleK = 0;
    let tripleK = 0;
    let quadraK = 0;
    let aceK = 0;
    let clutches = 0;
    for (const r of roundHistory) {
      const pk = r.playerKills ?? 0;
      if (pk === 2) doubleK += 1;
      else if (pk === 3) tripleK += 1;
      else if (pk === 4) quadraK += 1;
      else if (pk >= 5 || r.isAce) aceK += 1;
      if (r.isClutch) clutches += 1;
    }
    return { doubleK, tripleK, quadraK, aceK, clutches };
  }, [roundHistory]);

  const currentStepIdx = TAB_SEQUENCE.indexOf(tab);
  const handlePrevStep = () => {
    audioEngine.playUiBack();
    if (currentStepIdx > 0) {
      setTab(TAB_SEQUENCE[currentStepIdx - 1]);
    }
  };
  const handleNextStep = () => {
    audioEngine.playUiClick(true);
    if (currentStepIdx < TAB_SEQUENCE.length - 1) {
      setTab(TAB_SEQUENCE[currentStepIdx + 1]);
    } else {
      onReturnToLobby();
    }
  };

  const toggleSort = (key: ScoreboardSortKey) => {
    audioEngine.playUiClick(false);
    if (sortKey === key) {
      setSortDir((d) => (d === 'desc' ? 'asc' : 'desc'));
    } else {
      setSortKey(key);
      setSortDir('desc');
    }
  };

  const selectedRound =
    roundHistory.find((r) => r.round === selectedRoundNum) ||
    roundHistory[roundHistory.length - 1] ||
    null;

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
              {mapDef.codename} · {mode.toUpperCase()} · FINAL SCORE
            </div>
            <div className="mt-2 border-y-2 px-16 py-4" style={{ borderColor: heroColor }}>
              <div
                className="font-valorant text-7xl font-bold leading-none tracking-[0.18em] sm:text-8xl"
                style={{ color: heroColor }}
              >
                {heroTitle}
              </div>
              <div className="mt-2 font-valorant text-4xl font-bold leading-none text-white tabular-nums">
                {mode === 'deathmatch'
                  ? `${myRow?.kills ?? 0} KILLS`
                  : `${myScore} — ${enemyScore}`}
              </div>
            </div>
            <div className="mt-4 font-mono text-[10px] tracking-[0.26em] text-white/45 uppercase">
              CLICK TO CONTINUE TO MVP SHOWCASE →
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
      <header className="relative z-10 flex flex-wrap items-center justify-between gap-4 border-b border-white/15 bg-[#0a121c]/92 px-6 py-3">
        <div className="flex items-center gap-5">
          <div>
            <div className="font-mono text-[10px] font-bold tracking-[0.26em] text-[#9fb2c5]">
              {mapDef.codename} ({mapDef.nameJa}) · {mode.toUpperCase()} ·{' '}
              {new Date(matchTimestamp).toLocaleString('ja-JP')}
            </div>
            <div className="flex items-baseline gap-3">
              <h1
                className="font-valorant text-4xl font-bold leading-none tracking-[0.14em]"
                style={{ color: heroColor }}
              >
                {heroTitle}
              </h1>
              <span className="font-valorant text-3xl font-bold leading-none text-white tabular-nums">
                {mode === 'deathmatch'
                  ? `${myRow?.kills ?? 0} KILLS`
                  : `${myScore} - ${enemyScore}`}
              </span>
              <span className="text-xs font-bold text-[#9fb2c5]">{heroJa}</span>
              <span className="font-mono text-xs text-white/50">
                ({formatDuration(durationSec)})
              </span>
            </div>
          </div>
        </div>

        {/* 6 Post-Match Sub-Tabs (MVP -> Summary -> Scoreboard -> Timeline -> Performance -> Progression) */}
        <nav className="flex flex-wrap items-center gap-1 border border-white/15 bg-[#0b131d] p-0.5">
          {(
            [
              { id: 'mvp', label: '1. MVP (3D)' },
              { id: 'summary', label: '2. サマリー' },
              { id: 'scoreboard', label: '3. スコアボード' },
              { id: 'timeline', label: '4. タイムライン' },
              { id: 'performance', label: '5. パフォーマンス' },
              { id: 'progression', label: '6. 報酬・進行' },
            ] as Array<{ id: ResultTab; label: string }>
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                audioEngine.playUiClick(false);
                setTab(item.id);
              }}
              className={`cursor-pointer px-3.5 py-1.5 text-xs font-bold tracking-wider transition-colors ${
                tab === item.id
                  ? 'bg-[#ece8e1] text-[#0b121b]'
                  : 'text-[#9fb2c5] hover:text-white'
              }`}
            >
              {item.label}
            </button>
          ))}
        </nav>

        <div className="flex items-center gap-2">
          {currentStepIdx > 0 && (
            <button
              type="button"
              onClick={handlePrevStep}
              className="cursor-pointer border border-white/20 bg-white/5 px-3 py-2 text-xs font-bold text-[#9fb2c5] hover:border-white/40 hover:text-white"
            >
              ← 前へ
            </button>
          )}
          <button
            type="button"
            onClick={handleNextStep}
            className="rp-cta-primary cursor-pointer bg-[#18e6b8] px-4 py-2 font-display text-xs font-black tracking-[0.14em] text-[#08121a] uppercase hover:bg-[#3df2c9]"
          >
            {currentStepIdx < TAB_SEQUENCE.length - 1
              ? '次へ →'
              : isStoredReview
              ? '詳細を閉じる'
              : 'ロビーへ完了 →'}
          </button>
          {onPlayAgain && !isStoredReview && (
            <button
              type="button"
              onClick={onPlayAgain}
              className="cursor-pointer bg-[#ff4655] px-4 py-2 font-display text-xs font-bold tracking-[0.14em] text-white uppercase hover:bg-[#ff5f6d]"
            >
              再戦
            </button>
          )}
          <button
            type="button"
            onClick={onReturnToLobby}
            className="cursor-pointer border border-white/25 bg-white/8 px-3.5 py-2 font-display text-xs font-bold tracking-[0.12em] text-[#ece8e1] hover:border-[#18e6b8] hover:text-[#18e6b8]"
          >
            {isStoredReview ? '戦績へ戻る' : 'ロビーへ戻る'}
          </button>
        </div>
      </header>

      {/* Main Content */}
      <main className="relative z-10 mx-auto flex min-h-0 w-full max-w-[1380px] flex-1 flex-col overflow-y-auto px-6 py-5">
        {/* === TAB 1: DEDICATED 3D MVP SHOWCASE SCREEN === */}
        {tab === 'mvp' && matchMvp && (
          <div className="grid flex-1 grid-cols-1 gap-5 lg:grid-cols-12">
            {/* Left 7 Cols: Large Interactive 3D Character Stage */}
            <div
              className="relative flex flex-col justify-between overflow-hidden border p-4 lg:col-span-7"
              style={{
                borderColor:
                  matchMvp.team === playerTeam
                    ? 'rgba(24, 230, 184, 0.5)'
                    : 'rgba(255, 70, 85, 0.5)',
                background:
                  matchMvp.team === playerTeam
                    ? 'linear-gradient(155deg, rgba(16,42,48,0.88) 0%, rgba(10,18,28,0.95) 100%)'
                    : 'linear-gradient(155deg, rgba(46,16,24,0.88) 0%, rgba(10,18,28,0.95) 100%)',
              }}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <span className="bg-amber-400 px-3 py-1 font-valorant text-sm font-black tracking-[0.2em] text-[#09111a]">
                    ★ MATCH MVP
                  </span>
                  <span className="font-mono text-xs font-bold text-amber-300">
                    全プレイヤー最高 ACS スコア選出
                  </span>
                </div>
                <span className="font-mono text-xs font-bold text-white/70">
                  FINAL SCORE: {myScore} - {enemyScore}
                </span>
              </div>

              <div className="my-2 h-80 w-full sm:h-96">
                <Suspense fallback={<div className="flex h-full items-center justify-center font-mono text-xs text-slate-400">3D MVP LOADING...</div>}>
                  <ModelPreview3D
                    mode="agent"
                    agentId={matchMvp.agentId}
                    title={`${matchMvp.name} // ${(AGENTS[matchMvp.agentId] || AGENTS.jett).codename}`}
                    subtitle="MATCH MVP 3D SHOWCASE · ドラッグで回転"
                  />
                </Suspense>
              </div>

              <div className="flex flex-wrap items-end justify-between gap-4 border-t border-white/15 pt-3">
                <div>
                  <div className="font-mono text-[10px] font-bold tracking-[0.26em] text-amber-300">
                    {(AGENTS[matchMvp.agentId] || AGENTS.jett).role.toUpperCase()} ·{' '}
                    {(AGENTS[matchMvp.agentId] || AGENTS.jett).nameJa}
                  </div>
                  <div className="font-valorant text-5xl font-bold leading-none tracking-wider text-white">
                    {matchMvp.name}
                    {matchMvp.isPlayer ? ' (YOU)' : ''}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setTab('summary')}
                  className="cursor-pointer bg-[#18e6b8] px-6 py-2.5 font-display text-xs font-black tracking-[0.16em] text-[#08121a] uppercase hover:bg-[#3bf2c9]"
                >
                  試合結果サマリーへ進む →
                </button>
              </div>
            </div>

            {/* Right 5 Cols: Match MVP Metrics + Team MVP Comparison */}
            <div className="flex flex-col justify-between gap-4 lg:col-span-5">
              <div className="border border-amber-400/45 bg-[#0e1824]/94 p-5">
                <div className="mb-3 flex items-center justify-between border-b border-white/10 pb-2.5">
                  <span className="font-valorant text-2xl font-bold tracking-wider text-amber-300">
                    MATCH MVP COMBAT RECORD
                  </span>
                  <span
                    className={`px-2.5 py-0.5 font-mono text-[10px] font-bold ${
                      matchMvp.team === playerTeam
                        ? 'bg-[#18e6b8]/20 text-[#18e6b8]'
                        : 'bg-[#ff4655]/20 text-[#ff8b94]'
                    }`}
                  >
                    {matchMvp.team === playerTeam ? 'ALLY TEAM' : 'OPPONENT TEAM'}
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-3 font-mono tabular-nums">
                  <div className="border border-white/10 bg-[#09111a] p-3.5">
                    <div className="text-[10px] text-[#9fb2c5]">AVERAGE COMBAT SCORE (ACS)</div>
                    <div className="mt-1 text-3xl font-black text-amber-300">
                      {matchMvp.acs ?? matchMvp.kills * 220 + matchMvp.assists * 40}
                    </div>
                  </div>
                  <div className="border border-white/10 bg-[#09111a] p-3.5">
                    <div className="text-[10px] text-[#9fb2c5]">K / D / A</div>
                    <div className="mt-1 text-3xl font-black text-white">
                      {matchMvp.kills} / {matchMvp.deaths} / {matchMvp.assists}
                    </div>
                  </div>
                  <div className="border border-white/10 bg-[#09111a] p-3.5">
                    <div className="text-[10px] text-[#9fb2c5]">TOTAL DAMAGE</div>
                    <div className="mt-1 text-2xl font-black text-[#18e6b8]">
                      {(matchMvp.damageDealt ?? matchMvp.kills * 145).toLocaleString()}
                    </div>
                  </div>
                  <div className="border border-white/10 bg-[#09111a] p-3.5">
                    <div className="text-[10px] text-[#9fb2c5]">HEADSHOT RATE</div>
                    <div className="mt-1 text-2xl font-black text-white">
                      {matchMvp.isPlayer ? `${headshotPct}%` : '—'}
                    </div>
                  </div>
                </div>
              </div>

              {/* Team MVP vs Opponent Team MVP Distinction Cards */}
              <div className="border border-white/15 bg-[#0e1824]/92 p-5">
                <div className="mb-3 font-valorant text-xl font-bold tracking-wider text-white">
                  TEAM MVP DISTINCTION · チーム別最優秀選手
                </div>
                <div className="space-y-3">
                  {myTeamMvp && (
                    <div className="flex items-center justify-between border border-[#18e6b8]/45 bg-[#0c2229] p-3">
                      <div className="flex items-center gap-3">
                        <OfficialAgentImg
                          agentId={myTeamMvp.agentId}
                          variant="display"
                          alt={myTeamMvp.name}
                          className="h-12 w-12 border border-[#18e6b8]/50 bg-[#09111a] object-contain object-bottom"
                        />
                        <div>
                          <div className="font-mono text-[10px] font-bold text-[#18e6b8]">
                            {myTeamMvp.id === matchMvp.id ? '★ MATCH MVP & ALLY MVP' : '★ ALLY TEAM MVP'}
                          </div>
                          <div className="font-bold text-white">
                            {myTeamMvp.name}
                            {myTeamMvp.isPlayer ? ' (YOU)' : ''}
                          </div>
                          <div className="text-[11px] text-[#9fb2c5]">
                            {(AGENTS[myTeamMvp.agentId] || AGENTS.jett).nameJa}
                          </div>
                        </div>
                      </div>
                      <div className="text-right font-mono tabular-nums">
                        <div className="text-sm font-black text-amber-300">
                          {myTeamMvp.acs ?? myTeamMvp.kills * 220 + myTeamMvp.assists * 40} ACS
                        </div>
                        <div className="text-xs text-white">
                          {myTeamMvp.kills}/{myTeamMvp.deaths}/{myTeamMvp.assists}
                        </div>
                      </div>
                    </div>
                  )}

                  {enemyTeamMvp && (
                    <div className="flex items-center justify-between border border-[#ff4655]/45 bg-[#261219] p-3">
                      <div className="flex items-center gap-3">
                        <OfficialAgentImg
                          agentId={enemyTeamMvp.agentId}
                          variant="display"
                          alt={enemyTeamMvp.name}
                          className="h-12 w-12 border border-[#ff4655]/50 bg-[#09111a] object-contain object-bottom"
                        />
                        <div>
                          <div className="font-mono text-[10px] font-bold text-[#ff8b94]">
                            {enemyTeamMvp.id === matchMvp.id
                              ? '★ MATCH MVP (OPPONENT)'
                              : '★ OPPONENT TEAM MVP'}
                          </div>
                          <div className="font-bold text-white">{enemyTeamMvp.name}</div>
                          <div className="text-[11px] text-[#9fb2c5]">
                            {(AGENTS[enemyTeamMvp.agentId] || AGENTS.jett).nameJa}
                          </div>
                        </div>
                      </div>
                      <div className="text-right font-mono tabular-nums">
                        <div className="text-sm font-black text-amber-300">
                          {enemyTeamMvp.acs ??
                            enemyTeamMvp.kills * 220 + enemyTeamMvp.assists * 40}{' '}
                          ACS
                        </div>
                        <div className="text-xs text-white">
                          {enemyTeamMvp.kills}/{enemyTeamMvp.deaths}/{enemyTeamMvp.assists}
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* === TAB 2: MATCH SUMMARY === */}
        {tab === 'summary' && (
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
            {/* Left 8 cols: Full Match KPIs & Tactical Milestones */}
            <div className="flex flex-col gap-4 lg:col-span-8">
              <div className="border border-white/15 bg-[#0e1824]/92 p-5">
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-2.5">
                  <div className="flex items-center gap-3">
                    <OfficialAgentImg
                      agentId={playerAgent}
                      variant="display"
                      alt={playerAgent}
                      className="h-12 w-12 border border-white/20 bg-[#09111a] object-contain object-bottom"
                    />
                    <div>
                      <div className="font-mono text-[10px] font-bold tracking-[0.22em] text-[#18e6b8]">
                        PLAYED AGENT · {(AGENTS[playerAgent] || AGENTS.jett).role.toUpperCase()}
                      </div>
                      <div className="font-valorant text-2xl font-bold text-white">
                        {(AGENTS[playerAgent] || AGENTS.jett).codename} (
                        {(AGENTS[playerAgent] || AGENTS.jett).nameJa})
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 font-mono text-xs">
                    {matchMvp?.isPlayer && (
                      <span className="bg-amber-400 px-2.5 py-1 font-black text-[#09111a]">
                        ★ MATCH MVP
                      </span>
                    )}
                    {myTeamMvp?.isPlayer && !matchMvp?.isPlayer && (
                      <span className="border border-[#18e6b8] bg-[#18e6b8]/20 px-2.5 py-1 font-bold text-[#18e6b8]">
                        ★ TEAM MVP
                      </span>
                    )}
                  </div>
                </div>

                {/* 12 Real Match Summary Metrics */}
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 font-mono tabular-nums">
                  <div className="bg-[#09111a] p-3">
                    <div className="text-[10px] text-[#9fb2c5]">K / D / A</div>
                    <div className="mt-1 text-2xl font-black text-white">
                      {myRow?.kills ?? 0} / {myRow?.deaths ?? 0} / {myRow?.assists ?? 0}
                    </div>
                  </div>
                  <div className="bg-[#09111a] p-3">
                    <div className="text-[10px] text-[#9fb2c5]">ACS (戦闘スコア)</div>
                    <div className="mt-1 text-2xl font-black text-amber-300">
                      {myRow?.acs ?? (myRow?.kills ?? 0) * 220 + (myRow?.assists ?? 0) * 40}
                    </div>
                  </div>
                  <div className="bg-[#09111a] p-3">
                    <div className="text-[10px] text-[#9fb2c5]">K/D 比</div>
                    <div className="mt-1 text-2xl font-black text-[#18e6b8]">
                      {((myRow?.kills ?? 0) / Math.max(1, myRow?.deaths ?? 0)).toFixed(2)}
                    </div>
                  </div>
                  <div className="bg-[#09111a] p-3">
                    <div className="text-[10px] text-[#9fb2c5]">総ダメージ</div>
                    <div className="mt-1 text-2xl font-black text-white">
                      {(myRow?.damageDealt ?? storedMatch?.damageDealt ?? 0).toLocaleString()}
                    </div>
                  </div>
                  <div className="bg-[#09111a] p-3">
                    <div className="text-[10px] text-[#9fb2c5]">ヘッドショット率</div>
                    <div className="mt-1 text-2xl font-black text-amber-300">{headshotPct}%</div>
                    <div className="text-[10px] text-white/45">{headshots} HS</div>
                  </div>
                  <div className="bg-[#09111a] p-3">
                    <div className="text-[10px] text-[#9fb2c5]">射撃命中率</div>
                    <div className="mt-1 text-2xl font-black text-white">{accuracyPct}%</div>
                    <div className="text-[10px] text-white/45">
                      {shotsHit} / {shotsFired} 発
                    </div>
                  </div>
                  <div className="bg-[#09111a] p-3">
                    <div className="text-[10px] text-[#9fb2c5]">FIRST KILL / DEATH</div>
                    <div className="mt-1 text-2xl font-black text-[#18e6b8]">
                      {firstKills} FK <span className="text-sm text-[#ff4655]">/ {firstDeaths} FD</span>
                    </div>
                  </div>
                  <div className="bg-[#09111a] p-3">
                    <div className="text-[10px] text-[#9fb2c5]">スパイク設置 / 解除</div>
                    <div className="mt-1 text-2xl font-black text-white">
                      {spikePlants} 設置 / {spikeDefuses} 解除
                    </div>
                  </div>
                </div>

                {/* Multi-Kills & Clutch Summary Strip */}
                <div className="mt-3 grid grid-cols-5 gap-2 border-t border-white/10 pt-3 text-center font-mono tabular-nums">
                  <div className="border border-white/10 bg-[#09111a] py-2">
                    <div className="text-[9px] text-[#9fb2c5]">2K (ダブル)</div>
                    <div className="text-lg font-black text-white">
                      {multiKillAndClutchCounts.doubleK}
                    </div>
                  </div>
                  <div className="border border-white/10 bg-[#09111a] py-2">
                    <div className="text-[9px] text-[#9fb2c5]">3K (トリプル)</div>
                    <div className="text-lg font-black text-white">
                      {multiKillAndClutchCounts.tripleK}
                    </div>
                  </div>
                  <div className="border border-white/10 bg-[#09111a] py-2">
                    <div className="text-[9px] text-[#9fb2c5]">4K (クアドラ)</div>
                    <div className="text-lg font-black text-[#18e6b8]">
                      {multiKillAndClutchCounts.quadraK}
                    </div>
                  </div>
                  <div className="border border-amber-400/35 bg-[#1b160c] py-2">
                    <div className="text-[9px] text-amber-300">5K (ACE)</div>
                    <div className="text-lg font-black text-amber-300">
                      {multiKillAndClutchCounts.aceK}
                    </div>
                  </div>
                  <div className="border border-[#18e6b8]/35 bg-[#0c2026] py-2">
                    <div className="text-[9px] text-[#18e6b8]">CLUTCH</div>
                    <div className="text-lg font-black text-[#18e6b8]">
                      {multiKillAndClutchCounts.clutches}
                    </div>
                  </div>
                </div>
              </div>

              {/* Compact Round Strip Preview */}
              {roundHistory.length > 0 && (
                <div className="border border-white/15 bg-[#0e1824]/90 p-4">
                  <div className="mb-2 flex items-center justify-between">
                    <span className="font-valorant text-lg font-bold tracking-wider text-white">
                      ROUND FLOW OVERVIEW ({roundHistory.length} ROUNDS)
                    </span>
                    <button
                      type="button"
                      onClick={() => setTab('timeline')}
                      className="cursor-pointer font-mono text-xs font-bold text-[#18e6b8] hover:underline"
                    >
                      詳細タイムラインを開く →
                    </button>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {roundHistory.map((r) => {
                      const won = r.winner === playerTeam;
                      return (
                        <button
                          key={r.round}
                          type="button"
                          onClick={() => {
                            setSelectedRoundNum(r.round);
                            setTab('timeline');
                          }}
                          className={`flex h-9 w-9 cursor-pointer flex-col items-center justify-center border font-mono text-[10px] font-bold ${
                            won
                              ? 'border-[#18e6b8]/60 bg-[#102a2e] text-[#18e6b8]'
                              : 'border-[#ff4655]/60 bg-[#2a1218] text-[#ff4655]'
                          }`}
                        >
                          <span>R{r.round}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>

            {/* Right 4 cols: Match Metadata & Quick Rank/Reward Preview */}
            <div className="flex flex-col gap-4 lg:col-span-4">
              <div className="border border-white/15 bg-[#0e1824]/94 p-5">
                <div className="mb-3 border-b border-white/10 pb-2 font-valorant text-xl font-bold tracking-wider text-white">
                  MATCH METADATA · 試合情報
                </div>
                <div className="space-y-2.5 font-mono text-xs tabular-nums">
                  <div className="flex justify-between">
                    <span className="text-[#9fb2c5]">結果</span>
                    <span className="font-bold" style={{ color: heroColor }}>
                      {heroTitle} ({myScore} - {enemyScore})
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[#9fb2c5]">マップ</span>
                    <span className="font-bold text-white">
                      {mapDef.codename} ({mapDef.nameJa})
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[#9fb2c5]">ゲームモード</span>
                    <span className="font-bold uppercase text-white">{mode}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[#9fb2c5]">試合日時</span>
                    <span className="text-white">
                      {new Date(matchTimestamp).toLocaleString('ja-JP')}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[#9fb2c5]">試合時間</span>
                    <span className="text-white">{formatDuration(durationSec)}</span>
                  </div>
                </div>
              </div>

              <div className="border border-white/15 bg-[#0e1824]/94 p-5">
                <div className="mb-2 font-mono text-[10px] font-bold tracking-[0.22em] text-[#18e6b8]">
                  RANK &amp; REWARDS SNAPSHOT
                </div>
                <div className="flex items-center justify-between">
                  <div>
                    <div
                      className="font-valorant text-2xl font-bold"
                      style={{ color: rankInfo.tier.accent }}
                    >
                      {rankInfo.tier.name} ({rankInfo.tier.nameJa})
                    </div>
                    <div className="font-mono text-xs text-[#9fb2c5] tabular-nums">
                      {rankInfo.rrInTier} / 100 RR
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setTab('progression')}
                    className="cursor-pointer border border-[#18e6b8]/50 bg-[#18e6b8]/15 px-3 py-1.5 text-xs font-bold text-[#18e6b8] hover:bg-[#18e6b8] hover:text-[#08121a]"
                  >
                    報酬詳細 →
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* === TAB 3: SORTABLE FINAL SCOREBOARD === */}
        {tab === 'scoreboard' && (
          <div className="overflow-x-auto border border-white/15 bg-[#0d1622]/94">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 bg-[#09111a] px-4 py-2.5">
              <span className="font-valorant text-xl font-bold tracking-wider text-white">
                FINAL SCOREBOARD · 全10名スコアボード（列ヘッダークリックでソート可能）
              </span>
              <span className="font-mono text-xs text-[#9fb2c5]">
                現在のソート: <strong className="text-[#18e6b8]">{sortKey.toUpperCase()}</strong> (
                {sortDir.toUpperCase()})
              </span>
            </div>
            <table className="w-full border-collapse text-left text-xs">
              <thead className="border-b border-white/15 bg-[#09111a] font-mono text-[10px] tracking-[0.15em] text-[#9fb2c5]">
                <tr>
                  <th className="px-4 py-3">PLAYER / AGENT</th>
                  <th className="px-3 py-3">TEAM</th>
                  {(
                    [
                      { key: 'acs', label: 'ACS' },
                      { key: 'kills', label: 'K' },
                      { key: 'deaths', label: 'D' },
                      { key: 'assists', label: 'A' },
                      { key: 'kd', label: 'K/D' },
                      { key: 'damageDealt', label: 'DAMAGE' },
                      { key: 'firstKills', label: 'FK' },
                      { key: 'spikePlants', label: 'PLANT' },
                      { key: 'spikeDefuses', label: 'DEFUSE' },
                    ] as Array<{ key: ScoreboardSortKey; label: string }>
                  ).map((col) => (
                    <th key={col.key} className="px-3 py-3 text-right">
                      <button
                        type="button"
                        onClick={() => toggleSort(col.key)}
                        className={`cursor-pointer font-bold hover:text-white ${
                          sortKey === col.key ? 'text-[#18e6b8] underline' : ''
                        }`}
                      >
                        {col.label}
                        {sortKey === col.key ? (sortDir === 'desc' ? ' ▼' : ' ▲') : ''}
                      </button>
                    </th>
                  ))}
                  <th className="px-3 py-3 text-right">PING</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/8 font-mono tabular-nums">
                {sortedBoard.map((p) => {
                  const ag = AGENTS[p.agentId] || AGENTS.jett;
                  const isAlly = p.team === playerTeam;
                  const isMatchMvp = matchMvp?.id === p.id;
                  const isTeamMvp =
                    !isMatchMvp && (myTeamMvp?.id === p.id || enemyTeamMvp?.id === p.id);
                  return (
                    <tr
                      key={p.id}
                      className={
                        p.isPlayer
                          ? 'bg-[#18e6b8]/14'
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
                            <div className="flex flex-wrap items-center gap-1.5 font-bold text-white">
                              <span>{p.name}</span>
                              {p.isPlayer && (
                                <span className="bg-[#18e6b8]/20 px-1.5 py-0.5 font-mono text-[9px] text-[#18e6b8]">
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
                      <td
                        className={`px-3 py-2.5 font-bold ${
                          p.team === 'attackers' ? 'text-[#ff4655]' : 'text-[#18e6b8]'
                        }`}
                      >
                        {p.team === 'attackers' ? 'ATK' : 'DEF'}
                      </td>
                      <td className="px-3 py-2.5 text-right font-bold text-amber-300">
                        {p.acs ?? p.kills * 220 + p.assists * 40}
                      </td>
                      <td className="px-3 py-2.5 text-right font-bold text-white">{p.kills}</td>
                      <td className="px-3 py-2.5 text-right text-white/80">{p.deaths}</td>
                      <td className="px-3 py-2.5 text-right text-white/80">{p.assists}</td>
                      <td className="px-3 py-2.5 text-right text-[#18e6b8]">
                        {(p.kills / Math.max(1, p.deaths)).toFixed(2)}
                      </td>
                      <td className="px-3 py-2.5 text-right text-white">
                        {(p.damageDealt ?? p.kills * 145).toLocaleString()}
                      </td>
                      <td className="px-3 py-2.5 text-right text-white">{p.firstKills ?? 0}</td>
                      <td className="px-3 py-2.5 text-right text-white">{p.spikePlants ?? 0}</td>
                      <td className="px-3 py-2.5 text-right text-white">{p.spikeDefuses ?? 0}</td>
                      <td className="px-3 py-2.5 text-right text-[10px] text-[#9fb2c5]">
                        {typeof p.pingMs === 'number' ? `${p.pingMs}ms` : p.isPlayer ? 'LOCAL' : 'BOT'}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {/* === TAB 4: INTERACTIVE ROUND TIMELINE === */}
        {tab === 'timeline' && (
          <div className="flex flex-col gap-4">
            <div className="border border-white/15 bg-[#0d1622]/94 p-5">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-2">
                <span className="font-valorant text-2xl font-bold tracking-[0.12em] text-white">
                  ROUND-BY-ROUND TIMELINE · ラウンド選択で詳細イベントを表示
                </span>
                <span className="font-mono text-xs text-[#9fb2c5]">
                  全 {roundHistory.length} ラウンド記録（12ラウンド攻守交代）
                </span>
              </div>

              {roundHistory.length === 0 ? (
                <div className="py-12 text-center text-sm text-[#9fb2c5]">
                  このモードではラウンドタイムラインは記録されません。
                </div>
              ) : (
                <>
                  <div className="grid grid-cols-3 gap-2 sm:grid-cols-6 md:grid-cols-8 lg:grid-cols-12">
                    {roundHistory.map((rr) => {
                      const won = rr.winner === playerTeam;
                      const isSelected = selectedRound?.round === rr.round;
                      const reasonGlyph =
                        rr.reason === 'spike' || rr.reason === 'spike_detonation'
                          ? '◆'
                          : rr.reason === 'defuse' || rr.reason === 'spike_defuse'
                          ? '✦'
                          : rr.reason === 'time' || rr.reason === 'time_expired'
                          ? '◷'
                          : '✕';
                      return (
                        <button
                          key={rr.round}
                          type="button"
                          onClick={() => {
                            audioEngine.playUiClick(false);
                            setSelectedRoundNum(rr.round);
                          }}
                          className={`flex cursor-pointer flex-col items-center justify-between border p-2.5 text-center transition-all ${
                            isSelected ? 'ring-2 ring-white' : ''
                          } ${
                            won
                              ? 'border-[#18e6b8]/60 bg-[#102a2e]/85'
                              : 'border-[#ff4655]/60 bg-[#2a1218]/85'
                          }`}
                        >
                          <div className="font-mono text-[10px] font-bold text-white/70">
                            R{rr.round}
                          </div>
                          <div
                            className={`my-1 font-valorant text-xl font-bold ${
                              won ? 'text-[#18e6b8]' : 'text-[#ff4655]'
                            }`}
                          >
                            {reasonGlyph} {won ? 'WIN' : 'LOSS'}
                          </div>
                          <div className="font-mono text-[9px] text-white/60">
                            {rr.playerKills ?? 0}K / {rr.playerDamage ?? 0}D
                          </div>
                        </button>
                      );
                    })}
                  </div>

                  {/* Selected Round Inspector Panel */}
                  {selectedRound && (
                    <div className="mt-5 grid grid-cols-1 gap-4 border-t border-white/15 pt-4 lg:grid-cols-12">
                      <div className="border border-white/12 bg-[#09111a] p-4 lg:col-span-5">
                        <div className="flex items-center justify-between">
                          <span className="font-valorant text-2xl font-bold text-white">
                            ROUND {selectedRound.round} DETAIL
                          </span>
                          <span
                            className={`px-2.5 py-0.5 font-mono text-xs font-bold ${
                              selectedRound.winner === playerTeam
                                ? 'bg-[#18e6b8]/20 text-[#18e6b8]'
                                : 'bg-[#ff4655]/20 text-[#ff4655]'
                            }`}
                          >
                            {selectedRound.winner === playerTeam ? 'ROUND WON' : 'ROUND LOST'}
                          </span>
                        </div>

                        <div className="mt-3 space-y-2 font-mono text-xs tabular-nums">
                          <div className="flex justify-between border-b border-white/8 pb-1.5">
                            <span className="text-[#9fb2c5]">決着理由</span>
                            <span className="font-bold text-white">
                              {selectedRound.reason === 'spike' ||
                              selectedRound.reason === 'spike_detonation'
                                ? 'スパイク爆発'
                                : selectedRound.reason === 'defuse' ||
                                  selectedRound.reason === 'spike_defuse'
                                ? 'スパイク解除成功'
                                : selectedRound.reason === 'time' ||
                                  selectedRound.reason === 'time_expired'
                                ? '制限時間終了（防衛成功）'
                                : '敵チーム全滅'}
                            </span>
                          </div>
                          <div className="flex justify-between border-b border-white/8 pb-1.5">
                            <span className="text-[#9fb2c5]">プレイヤー陣営</span>
                            <span className="font-bold text-white">
                              {(selectedRound.playerSide || playerTeam) === 'attackers'
                                ? 'ATTACKERS (攻撃側)'
                                : 'DEFENDERS (防衛側)'}
                            </span>
                          </div>
                          <div className="flex justify-between border-b border-white/8 pb-1.5">
                            <span className="text-[#9fb2c5]">個人成績 (R{selectedRound.round})</span>
                            <span className="font-bold text-[#18e6b8]">
                              {selectedRound.playerKills ?? 0} KILLED /{' '}
                              {selectedRound.playerDeaths ?? 0} DEATH /{' '}
                              {selectedRound.playerDamage ?? 0} DMG
                            </span>
                          </div>
                          <div className="flex justify-between">
                            <span className="text-[#9fb2c5]">スパイク状況</span>
                            <span className="text-white">
                              {selectedRound.spikeDefused
                                ? '設置 → 解除'
                                : selectedRound.spikePlanted
                                ? '設置済み'
                                : '未設置'}
                            </span>
                          </div>
                        </div>

                        <div className="mt-3 flex flex-wrap gap-1.5">
                          {selectedRound.isAce && (
                            <span className="bg-amber-400 px-2 py-0.5 font-mono text-[10px] font-black text-[#09111a]">
                              ★ ACE
                            </span>
                          )}
                          {selectedRound.isClutch && (
                            <span className="bg-[#18e6b8] px-2 py-0.5 font-mono text-[10px] font-black text-[#09111a]">
                              ★ CLUTCH
                            </span>
                          )}
                          {selectedRound.isFlawless && (
                            <span className="border border-[#18e6b8] px-2 py-0.5 font-mono text-[10px] font-bold text-[#18e6b8]">
                              FLAWLESS
                            </span>
                          )}
                        </div>
                      </div>

                      <div className="border border-white/12 bg-[#09111a] p-4 lg:col-span-7">
                        <div className="mb-2 font-mono text-xs font-bold tracking-wider text-[#18e6b8]">
                          CHRONOLOGICAL ROUND EVENTS · ラウンド内イベント履歴
                        </div>
                        {!selectedRound.events || selectedRound.events.length === 0 ? (
                          <div className="py-6 text-xs text-[#9fb2c5]">
                            このラウンドは{' '}
                            {selectedRound.winner === playerTeam ? '味方チーム' : '敵チーム'}{' '}
                            が制しました（個人 {selectedRound.playerKills ?? 0} キル /{' '}
                            {selectedRound.playerDamage ?? 0} ダメージ）。
                          </div>
                        ) : (
                          <div className="max-h-48 space-y-1.5 overflow-y-auto pr-1 font-mono text-xs">
                            {selectedRound.events.map((ev, i) => (
                              <div
                                key={`${selectedRound.round}_ev_${i}`}
                                className="flex items-center justify-between border border-white/8 bg-[#0e1722] px-3 py-1.5"
                              >
                                <span className="font-sans text-white">{ev.description}</span>
                                <span className="text-[10px] uppercase text-[#18e6b8]">
                                  {ev.kind}
                                </span>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    </div>
                  )}
                </>
              )}
            </div>
          </div>
        )}

        {/* === TAB 5: PERFORMANCE ANALYTICS (HIT ZONES, WEAPONS, ABILITIES, OPPONENTS) === */}
        {tab === 'performance' && (
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
            {/* Left 4 cols: Hit Zone Distribution Silhouette */}
            <div className="border border-white/15 bg-[#0d1622]/94 p-5 lg:col-span-4">
              <div className="mb-3 border-b border-white/10 pb-2 font-valorant text-xl font-bold tracking-[0.12em] text-white">
                HIT ZONE ACCURACY · 部位別命中率
              </div>
              <div className="my-4 flex items-center justify-around">
                {/* Tactical Target Silhouette SVG */}
                <svg viewBox="0 0 100 180" className="h-44 w-24">
                  {/* Head */}
                  <circle
                    cx="50"
                    cy="24"
                    r="15"
                    fill={hitZones.head > 0 ? '#ff4655' : '#1e293b'}
                    stroke="#ece8e1"
                    strokeWidth="1.5"
                  />
                  {/* Body / Torso */}
                  <path
                    d="M28 45 H72 L68 110 H32 Z"
                    fill={hitZones.body > 0 ? '#18e6b8' : '#1e293b'}
                    stroke="#ece8e1"
                    strokeWidth="1.5"
                  />
                  {/* Legs */}
                  <path
                    d="M33 114 H48 V170 H35 Z M52 114 H67 L65 170 H52 Z"
                    fill={hitZones.leg > 0 ? '#38bdf8' : '#1e293b'}
                    stroke="#ece8e1"
                    strokeWidth="1.5"
                  />
                </svg>

                <div className="space-y-3 font-mono text-xs tabular-nums">
                  <div>
                    <div className="text-[10px] text-[#ff4655]">HEAD (頭部)</div>
                    <div className="text-xl font-black text-white">
                      {headZonePct}%{' '}
                      <span className="text-xs text-[#9fb2c5]">({hitZones.head} hits)</span>
                    </div>
                  </div>
                  <div>
                    <div className="text-[10px] text-[#18e6b8]">BODY (胴体)</div>
                    <div className="text-xl font-black text-white">
                      {bodyZonePct}%{' '}
                      <span className="text-xs text-[#9fb2c5]">({hitZones.body} hits)</span>
                    </div>
                  </div>
                  <div>
                    <div className="text-[10px] text-sky-400">LEGS (脚部)</div>
                    <div className="text-xl font-black text-white">
                      {legZonePct}%{' '}
                      <span className="text-xs text-[#9fb2c5]">({hitZones.leg} hits)</span>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* Center 4 cols: Weapon Breakdown & Ability Usage */}
            <div className="flex flex-col gap-4 lg:col-span-4">
              <div className="border border-white/15 bg-[#0d1622]/94 p-4">
                <div className="mb-2.5 border-b border-white/10 pb-2 font-valorant text-lg font-bold tracking-wider text-white">
                  WEAPON PERFORMANCE · 武器別キル実績
                </div>
                {Object.keys(weaponKillsMap).length === 0 ? (
                  <div className="py-4 text-xs text-[#9fb2c5]">記録された武器キルはありません</div>
                ) : (
                  <div className="space-y-2 font-mono text-xs tabular-nums">
                    {Object.entries(weaponKillsMap).map(([wKey, count]) => (
                      <div
                        key={wKey}
                        className="flex items-center justify-between border border-white/10 bg-[#09111a] px-3 py-2"
                      >
                        <span className="font-bold text-white">
                          {WEAPONS[wKey as WeaponId]?.name?.toUpperCase() || wKey.toUpperCase()}
                        </span>
                        <span className="font-bold text-[#18e6b8]">{count} KILLS</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="border border-white/15 bg-[#0d1622]/94 p-4">
                <div className="mb-2.5 border-b border-white/10 pb-2 font-valorant text-lg font-bold tracking-wider text-white">
                  ABILITY USAGE · アビリティ使用回数
                </div>
                <div className="grid grid-cols-4 gap-2 text-center font-mono text-xs tabular-nums">
                  {(['C', 'Q', 'E', 'X'] as AbilityKey[]).map((k) => (
                    <div key={k} className="border border-white/10 bg-[#09111a] p-2.5">
                      <div className="text-[10px] font-bold text-[#18e6b8]">[{k}]</div>
                      <div className="mt-1 text-lg font-black text-white">
                        {abilityUsageMap[k] ?? 0}回
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {/* Right 4 cols: Opponent Combat Breakdown */}
            <div className="border border-white/15 bg-[#0d1622]/94 p-5 lg:col-span-4">
              <div className="mb-3 border-b border-white/10 pb-2 font-valorant text-xl font-bold tracking-[0.12em] text-white">
                OPPONENT DUEL BREAKDOWN · 対敵交戦内訳
              </div>
              {combatReport.length === 0 ? (
                <div className="py-8 text-center text-xs text-[#9fb2c5]">
                  交戦ダメージデータはありません。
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
                          <div className="font-sans font-bold text-white">{entry.opponentName}</div>
                          <div className="text-[10px] text-[#9fb2c5]">
                            H:{entry.hitsDealt.head} B:{entry.hitsDealt.body} L:{entry.hitsDealt.leg}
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
          </div>
        )}

        {/* === TAB 6: PROGRESSION & REWARDS (RANK, LEVEL UP, BATTLE PASS, AGENT CONTRACT, MISSIONS) === */}
        {tab === 'progression' && (
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
            {/* Left 5 cols: Competitive Rating (Local Provisional) + Peak Rank */}
            <div className="flex flex-col gap-4 lg:col-span-5">
              <div className="border border-white/15 bg-[#0e1824]/94 p-5 text-center">
                <div className="font-mono text-[10px] font-bold tracking-[0.26em] text-[#9fb2c5]">
                  COMPETITIVE RATING · ローカル暫定ランク進行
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
                    className="flex h-24 w-24 rotate-45 items-center justify-center border-2 shadow-xl"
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
                    {rankInfo.tier.name} ({rankInfo.tier.nameJa})
                  </div>
                  <div className="mt-1 font-mono text-xs text-[#9fb2c5]">
                    シーズン最高ランク:{' '}
                    <strong className="text-white">{peakRankInfo.tier.name}</strong>
                  </div>
                </div>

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
                        {reward?.rrDelta ?? 0} RR)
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
            </div>

            {/* Right 7 cols: Account Level, Battle Pass, Agent Contract & Missions */}
            <div className="flex flex-col gap-4 lg:col-span-7">
              <div className="border border-white/15 bg-[#0e1824]/94 p-5 font-mono tabular-nums">
                <div className="mb-3 flex items-center justify-between">
                  <span className="font-valorant text-2xl font-bold tracking-wider text-white">
                    REWARDS &amp; PROGRESSION · 獲得XP・レベル・契約進行
                  </span>
                  {reward && reward.levelAfter > reward.levelBefore && (
                    <span className="bg-[#18e6b8] px-3 py-1 font-mono text-xs font-black text-[#08121a]">
                      ★ LEVEL UP! LV.{reward.levelBefore} → LV.{reward.levelAfter}
                    </span>
                  )}
                </div>

                <div className="grid grid-cols-3 gap-3">
                  <div className="border border-[#18e6b8]/35 bg-[#0d2228] p-3">
                    <div className="text-[10px] text-[#18e6b8]">MATCH XP</div>
                    <div className="mt-1 text-2xl font-black text-white">
                      +{(reward?.xpGained ?? 0).toLocaleString()} XP
                    </div>
                  </div>
                  <div className="border border-amber-400/35 bg-[#221b0d] p-3">
                    <div className="text-[10px] text-amber-300">VIRTUAL VP</div>
                    <div className="mt-1 text-2xl font-black text-white">
                      +{(reward?.vpGained ?? 0).toLocaleString()} VP
                    </div>
                  </div>
                  <div className="border border-white/15 bg-[#09111a] p-3">
                    <div className="text-[10px] text-[#9fb2c5]">ACCOUNT LEVEL</div>
                    <div className="mt-1 text-2xl font-black text-white">
                      LV.{prog.level}{' '}
                      <span className="text-xs text-[#18e6b8]">({prog.xp}/1,000)</span>
                    </div>
                  </div>
                </div>

                {/* Battle Pass & Agent Contract Progress Bars */}
                <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div className="border border-white/10 bg-[#09111a] p-3">
                    <div className="flex justify-between text-xs">
                      <span className="font-bold text-white">BATTLE PASS (ACT I)</span>
                      <span className="text-[#ff4655]">
                        TIER {bpTierCount} / {BATTLE_PASS_TIERS.length}
                      </span>
                    </div>
                    <div className="mt-1 text-[10px] text-[#9fb2c5]">
                      累計 {prog.battlePassXp.toLocaleString()} XP
                    </div>
                  </div>

                  <div className="border border-white/10 bg-[#09111a] p-3">
                    <div className="flex justify-between text-xs">
                      <span className="font-bold text-white">
                        {(AGENTS[contractAgentId] || AGENTS.jett).codename} 契約
                      </span>
                      <span className="text-[#18e6b8]">
                        TIER {contractInfo.currentTier} / {contractInfo.maxTier}
                      </span>
                    </div>
                    <div className="mt-1.5 h-1.5 w-full bg-white/10">
                      <div
                        className="h-full bg-[#18e6b8]"
                        style={{ width: `${contractInfo.pctInTier}%` }}
                      />
                    </div>
                  </div>
                </div>
              </div>

              {/* Mission Progress List */}
              <div className="border border-white/15 bg-[#0e1824]/92 p-4">
                <div className="mb-2.5 font-valorant text-lg font-bold tracking-[0.12em] text-white">
                  DAILY &amp; WEEKLY MISSIONS · ミッション進捗
                </div>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {prog.missions.map((m) => {
                    const pct = Math.min(
                      100,
                      Math.round((m.progress / Math.max(1, m.target)) * 100)
                    );
                    const done = m.progress >= m.target;
                    return (
                      <div key={m.id} className="border border-white/10 bg-[#09111a] p-3">
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-bold text-white">{m.title}</span>
                          <span
                            className={`font-mono text-[10px] font-bold ${
                              done ? 'text-[#18e6b8]' : 'text-[#9fb2c5]'
                            }`}
                          >
                            {m.progress}/{m.target} {done ? '✓ 達成' : ''}
                          </span>
                        </div>
                        <div className="mt-1.5 h-1.5 w-full bg-white/10">
                          <div
                            className="h-full bg-[#18e6b8]"
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>
        )}
      </main>
    </div>
  );
};
