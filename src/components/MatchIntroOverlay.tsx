import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AssetPriority } from '../game/assetManager';
import { AGENTS } from '../game/constants';
import { MAPS_DATA } from '../game/mapsData';
import { prewarmAgentAssets } from '../game/models';
import {
  loadProgressionState,
  PLAYER_CARDS,
  PLAYER_TITLES,
} from '../game/progressionStore';
import { AgentId, HudSnapshot } from '../game/types';
import { OfficialAgentImg, ValorantMark } from './ValorantArt';

interface MatchIntroOverlayProps {
  hud: HudSnapshot;
  isLoadingMap?: boolean;
  onDismiss: () => void;
  onCancelToLobby?: () => void;
}

const TACTICAL_TIPS = [
  '射撃の直前に移動を止める（ストッピング）ことで初弾精度が最大になります。',
  '購入フェーズでは [B] で武器・シールド・スキルを購入し、味方へリクエストできます。',
  'ミニマップと戦術マップ [N] で味方のカバー範囲を確認してからサイトへ進入しましょう。',
];

const CURATED_TITLES = [
  'VCT MASTERS WINNER',
  'CHAMPION',
  'RADIANT TACTICIAN',
  'SHARPSHOOTER',
  'VANGUARD',
];

const BANNER_THEMES = [
  {
    bg: 'linear-gradient(125deg, #4b1429 0%, #8e2458 45%, #d64e6f 82%, #3d1228 100%)',
    glow: 'radial-gradient(circle at 62% 35%, rgba(255, 168, 224, 0.45), transparent 60%)',
  },
  {
    bg: 'linear-gradient(125deg, #071b48 0%, #0d4ca6 48%, #1fb6ff 85%, #071936 100%)',
    glow: 'radial-gradient(circle at 52% 45%, rgba(82, 224, 255, 0.48), transparent 62%)',
  },
  {
    bg: 'linear-gradient(125deg, #d7d4be 0%, #b7b59c 46%, #888a76 88%, #525547 100%)',
    glow: 'radial-gradient(circle at 30% 45%, rgba(255, 255, 255, 0.45), transparent 65%)',
  },
  {
    bg: 'linear-gradient(125deg, #b84214 0%, #e57e22 48%, #3688d8 85%, #163055 100%)',
    glow: 'radial-gradient(circle at 58% 32%, rgba(255, 214, 102, 0.46), transparent 60%)',
  },
  {
    bg: 'linear-gradient(125deg, #1b2842 0%, #374b75 45%, #5e729e 82%, #1d2638 100%)',
    glow: 'radial-gradient(circle at 46% 36%, rgba(164, 198, 255, 0.4), transparent 62%)',
  },
];

type StorageTier = 'NVMe SSD' | 'SATA SSD' | 'HDD';

interface ParticipantLoadPlan {
  id: string;
  tier: StorageTier;
  durationSec: number;
  stutterPhase: number;
}

function hashSeed(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function seededUnit(seed: number): number {
  let x = (seed ^ 0x9e3779b9) >>> 0;
  x = Math.imul(x ^ (x >>> 16), 0x85ebca6b) >>> 0;
  x = Math.imul(x ^ (x >>> 13), 0xc2b2ae35) >>> 0;
  return ((x ^ (x >>> 16)) >>> 0) / 4294967296;
}

const MatchIntroOverlayInner: React.FC<MatchIntroOverlayProps> = ({
  hud,
  isLoadingMap = false,
  onDismiss,
  onCancelToLobby,
}) => {
  const mapDef = MAPS_DATA[hud.mapId] || MAPS_DATA.ascent;
  const defenders = hud.scoreboard.filter((s) => s.team === 'defenders');
  const attackers = hud.scoreboard.filter((s) => s.team === 'attackers');

  const progression = useMemo(() => loadProgressionState(), []);
  const equippedCard = useMemo(
    () => PLAYER_CARDS.find((c) => c.id === progression.equippedCardId) || PLAYER_CARDS[0],
    [progression.equippedCardId]
  );
  const equippedTitle = useMemo(
    () => PLAYER_TITLES.find((t) => t.id === progression.equippedTitleId) || PLAYER_TITLES[0],
    [progression.equippedTitleId]
  );

  const [prewarmPct, setPrewarmPct] = useState(isLoadingMap ? 20 : 55);
  const [elapsedSec, setElapsedSec] = useState(0);
  const dismissedRef = useRef(false);
  const mountTimestampRef = useRef<number>(Date.now());
  const tipIndex = useMemo(
    () => Math.abs(hud.roundNumber + hud.mapId.length) % TACTICAL_TIPS.length,
    [hud.roundNumber, hud.mapId]
  );

  const slotCount = 5;

  const padSlots = (list: typeof defenders, team: 'defenders' | 'attackers') => {
    const out = [...list].slice(0, slotCount);
    while (out.length < slotCount) {
      out.push({
        id: `empty_${team}_${out.length}`,
        name: 'STANDBY',
        team,
        agentId: 'jett',
        isPlayer: false,
        isBot: true,
        alive: true,
        hp: 100,
        shield: 0,
        kills: 0,
        deaths: 0,
        assists: 0,
        credits: 800,
        weaponId: 'classic',
      });
    }
    return out;
  };

  const leftRows = padSlots(defenders, 'defenders');
  const rightRows = padSlots(attackers, 'attackers');

  const activeParticipants = useMemo(
    () => [...leftRows, ...rightRows].filter((p) => !p.id.startsWith('empty_')),
    [leftRows, rightRows]
  );

  const modeHeading =
    hud.mode === 'deathmatch'
      ? 'DEATHMATCH'
      : hud.customConfig?.maxRoundsToWin === 13
      ? 'COMPETITIVE'
      : hud.isMultiplayer
      ? 'STANDARD'
      : 'SWIFTPLAY';

  // Mode & map complexity multiplier: 10-player Standard/Competitive takes slightly longer than smaller modes
  const modeMultiplier = useMemo(() => {
    const activeCount = Math.max(2, activeParticipants.length);
    const playerRatio = 0.72 + (activeCount / 10) * 0.28;
    const modeFactor =
      hud.mode === 'deathmatch'
        ? 0.92
        : hud.customConfig?.maxRoundsToWin === 13
        ? 1.06
        : 0.95;
    return playerRatio * modeFactor;
  }, [activeParticipants.length, hud.mode, hud.customConfig?.maxRoundsToWin]);

  // Deterministic per-match hardware & storage load plan for every participating slot
  const participantPlans = useMemo(() => {
    const sessionSeed = `${hud.mapId}_${hud.mode}_${activeParticipants.length}_${mountTimestampRef.current}`;
    const hasMixedHdd =
      !hud.isMultiplayer &&
      activeParticipants.length >= 6 &&
      seededUnit(hashSeed(sessionSeed + '_hdd_lobby')) < 0.22;
    const hddSlotSeedIdx = hasMixedHdd
      ? 1 +
        Math.floor(
          seededUnit(hashSeed(sessionSeed + '_hdd_pick')) *
            Math.max(1, activeParticipants.length - 1)
        )
      : -1;

    const plans = new Map<string, ParticipantLoadPlan>();
    activeParticipants.forEach((p, idx) => {
      const r1 = seededUnit(hashSeed(`${sessionSeed}_${p.id}_${idx}_tier`));
      const r2 = seededUnit(hashSeed(`${sessionSeed}_${p.id}_${idx}_dur`));
      let tier: StorageTier = 'NVMe SSD';
      let baseSec = 4.2 + r2 * 2.6; // 4.2s .. 6.8s

      if (hud.isMultiplayer) {
        // Keep multiplayer intro responsive so client stays in sync with host buy timer
        tier = r1 < 0.7 ? 'NVMe SSD' : 'SATA SSD';
        baseSec = 3.6 + r2 * 2.4;
      } else if (p.isPlayer) {
        tier = 'NVMe SSD';
        baseSec = 4.0 + r2 * 1.8;
      } else if (hasMixedHdd && idx === hddSlotSeedIdx) {
        // Rare HDD / low-spec PC participant (can take 32s .. 66s -> 1+ minute bottleneck)
        tier = 'HDD';
        baseSec = 32 + r2 * 34;
      } else if (r1 < 0.68) {
        tier = 'NVMe SSD';
        baseSec = 4.4 + r2 * 3.1; // 4.4s .. 7.5s
      } else {
        tier = 'SATA SSD';
        baseSec = 6.2 + r2 * 2.6; // 6.2s .. 8.8s (still < 10s in all-SSD matches)
      }

      plans.set(p.id, {
        id: p.id,
        tier,
        durationSec: Number((baseSec * modeMultiplier).toFixed(2)),
        stutterPhase: r1 * Math.PI * 2,
      });
    });
    return plans;
  }, [hud.mapId, hud.mode, hud.isMultiplayer, activeParticipants, modeMultiplier]);

  // Prewarm selected match agents cleanly to cut initial round stutter
  useEffect(() => {
    const uniqueAgents = Array.from(
      new Set(hud.scoreboard.map((p) => p.agentId).filter(Boolean))
    ) as AgentId[];
    if (uniqueAgents.length === 0) {
      setPrewarmPct(100);
      return;
    }
    const ctrl = new AbortController();
    let cancelled = false;
    const run = async () => {
      let done = 0;
      for (const agId of uniqueAgents) {
        if (cancelled || ctrl.signal.aborted) break;
        await prewarmAgentAssets(agId, AssetPriority.HIGH, ctrl.signal).catch(() => {});
        done += 1;
        if (!cancelled) {
          setPrewarmPct(Math.round(35 + (done / uniqueAgents.length) * 65));
        }
      }
      if (!cancelled) setPrewarmPct(100);
    };
    void run();
    return () => {
      cancelled = true;
      ctrl.abort();
    };
  }, [hud.mapId, hud.scoreboard.length]);

  // Tick loading clock at 10Hz for smooth per-player load bars
  useEffect(() => {
    dismissedRef.current = false;
    const startMs = performance.now();
    const timer = window.setInterval(() => {
      setElapsedSec((performance.now() - startMs) / 1000);
    }, 100);
    return () => window.clearInterval(timer);
  }, [hud.mapId, hud.mode]);

  const participantProgressMap = useMemo(() => {
    const map = new Map<string, { pct: number; tier: StorageTier; ready: boolean }>();
    const realLocalMax = isLoadingMap
      ? Math.max(8, Math.min(99, hud.driveMapLoadingProgress ?? 25))
      : prewarmPct;

    activeParticipants.forEach((p) => {
      const plan = participantPlans.get(p.id) || {
        id: p.id,
        tier: 'NVMe SSD' as StorageTier,
        durationSec: 5.5,
        stutterPhase: 0,
      };
      const rawRatio = Math.min(1, elapsedSec / Math.max(1, plan.durationSec));
      // Subtle realistic non-linear curve (faster initial shader read, steady streaming, final handshake)
      const shapedRatio = Math.min(
        1,
        rawRatio < 1
          ? rawRatio * (0.94 + 0.06 * Math.sin(rawRatio * Math.PI * 3 + plan.stutterPhase))
          : 1
      );
      let pct = Math.min(100, Math.max(4, Math.round(shapedRatio * 100)));
      if (p.isPlayer) {
        pct = Math.min(pct, realLocalMax);
        if (!isLoadingMap && prewarmPct >= 100 && elapsedSec >= plan.durationSec) {
          pct = 100;
        }
      }
      map.set(p.id, {
        pct,
        tier: plan.tier,
        ready: pct >= 100,
      });
    });
    return map;
  }, [
    activeParticipants,
    participantPlans,
    elapsedSec,
    isLoadingMap,
    hud.driveMapLoadingProgress,
    prewarmPct,
  ]);

  const readyCount = useMemo(() => {
    let count = 0;
    participantProgressMap.forEach((v) => {
      if (v.ready) count += 1;
    });
    return count;
  }, [participantProgressMap]);

  const totalActive = Math.max(1, activeParticipants.length);
  const allParticipantsReady = readyCount >= totalActive && !isLoadingMap && prewarmPct >= 100;

  const slowestParticipant = useMemo(() => {
    let minPct = 100;
    let tier: StorageTier = 'NVMe SSD';
    participantProgressMap.forEach((v) => {
      if (v.pct < minPct) {
        minPct = v.pct;
        tier = v.tier;
      }
    });
    return { pct: minPct, tier };
  }, [participantProgressMap]);

  // Auto-transition to Round 1 Buy Phase once EVERY participant has completed loading
  useEffect(() => {
    if (!allParticipantsReady || dismissedRef.current) return;
    const t = window.setTimeout(() => {
      if (dismissedRef.current) return;
      dismissedRef.current = true;
      onDismiss();
    }, 650);
    return () => window.clearTimeout(t);
  }, [allParticipantsReady, onDismiss]);

  const displayProgress = isLoadingMap
    ? Math.min(slowestParticipant.pct, Math.max(8, Math.min(99, hud.driveMapLoadingProgress ?? 25)))
    : slowestParticipant.pct;

  const elapsedMmSs = `${Math.floor(elapsedSec / 60)}:${String(
    Math.floor(elapsedSec) % 60
  ).padStart(2, '0')}`;

  const hasSlowHddParticipant = useMemo(() => {
    let found = false;
    participantPlans.forEach((p) => {
      if (p.tier === 'HDD') found = true;
    });
    return found;
  }, [participantPlans]);

  const statusText = isLoadingMap
    ? hud.driveMapLoadingStatus || '3Dマップ地形データ読込中...'
    : allParticipantsReady
    ? '全員読み込み完了 — 第1ラウンド購入フェーズへ移行中'
    : `全員の読み込み完了待ち (${readyCount}/${totalActive}人) · ${
        hasSlowHddParticipant ? '一部低速ストレージ待機中' : '全環境SSD高速ロード中'
      }`;

  const renderBannerArt = (
    agentId: AgentId,
    isPlayer: boolean,
    slotIdx: number,
    isEmpty: boolean
  ) => {
    const ag = AGENTS[agentId] || AGENTS.jett;
    const theme = BANNER_THEMES[slotIdx % BANNER_THEMES.length];
    return (
      <div
        className="relative flex-1 overflow-hidden"
        style={{
          background: isPlayer
            ? `linear-gradient(125deg, ${equippedCard.accentFrom}, ${equippedCard.accentTo})`
            : theme.bg,
        }}
      >
        <div className="pointer-events-none absolute inset-0" style={{ background: theme.glow }} />
        {!isEmpty && (
          <img
            src={ag.portraitUrl || ag.iconUrl}
            alt={ag.codename}
            referrerPolicy="no-referrer"
            className="pointer-events-none absolute inset-0 h-full w-full scale-110 object-cover object-[50%_20%] opacity-30 mix-blend-luminosity"
          />
        )}
        <div
          className="pointer-events-none absolute inset-0"
          style={{
            background:
              'linear-gradient(90deg, rgba(8,14,22,0.52) 0%, rgba(8,14,22,0.16) 50%, rgba(8,14,22,0.52) 100%)',
          }}
        />
        {!isEmpty && (
          <div className="pointer-events-none relative z-10 flex h-full items-center justify-end px-4 opacity-85">
            <span className="font-valorant text-lg font-bold tracking-[0.14em] text-white/35 uppercase sm:text-xl">
              {ag.codename}
            </span>
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="rp-screen-enter fixed inset-0 z-[48] flex flex-col justify-between overflow-hidden bg-[#0a131f] px-4 py-2.5 text-[#ece8e1] sm:px-8 sm:py-3.5 xl:px-12 xl:py-4">
      {/* Full-Bleed Map Splash Backdrop with Centered Atmospheric Framing */}
      <img
        src={mapDef.splashUrl}
        alt={mapDef.codename}
        referrerPolicy="no-referrer"
        className="pointer-events-none fixed inset-0 h-full w-full object-cover opacity-55"
      />
      <div
        className="pointer-events-none fixed inset-0"
        style={{
          background:
            'radial-gradient(ellipse 60% 62% at 50% 48%, rgba(16, 29, 46, 0.34) 0%, rgba(10, 19, 32, 0.78) 64%, rgba(6, 12, 22, 0.94) 100%)',
        }}
      />

      {/* =====================================================================
          TOP HEADER: CENTERED COORDINATES + GIANT MAP CODENAME + MODE
         ===================================================================== */}
      <header className="relative z-10 flex shrink-0 items-start justify-between">
        <div className="w-[155px] shrink-0 font-mono text-[10px] text-white/65 tabular-nums">
          <div>PARTICIPANTS: {totalActive}</div>
          <div>ELAPSED: {elapsedMmSs}</div>
        </div>

        <div className="flex flex-col items-center text-center">
          <div className="font-mono text-[10px] tracking-[0.26em] text-white/60 tabular-nums">
            {mapDef.coordinates}
          </div>
          <h1 className="font-valorant mt-0.5 text-4xl font-bold leading-[0.88] tracking-[0.06em] text-white drop-shadow-[0_4px_20px_rgba(0,0,0,0.65)] sm:text-5xl xl:text-[66px]">
            {mapDef.codename}
          </h1>
          <div className="mt-1 text-xs font-bold tracking-[0.3em] text-[#a5b6c7] sm:text-sm">
            {modeHeading} · {mapDef.nameJa}
          </div>
        </div>

        <div className="flex w-[155px] shrink-0 justify-end">
          {isLoadingMap && onCancelToLobby ? (
            <button
              type="button"
              onClick={onCancelToLobby}
              className="cursor-pointer border border-white/25 bg-[#0c1622]/75 px-3 py-1.5 text-[11px] font-bold tracking-wider text-white/90 hover:border-white/60 hover:bg-[#142334]"
            >
              ロビーへ戻る
            </button>
          ) : (
            <button
              type="button"
              onClick={() => {
                if (dismissedRef.current) return;
                dismissedRef.current = true;
                onDismiss();
              }}
              className="cursor-pointer border border-white/25 bg-[#0c1622]/75 px-3 py-1.5 text-[11px] font-bold tracking-wider text-white/90 hover:border-[#4ce8c8] hover:text-[#4ce8c8]"
            >
              スキップ →
            </button>
          )}
        </div>
      </header>

      {/* =====================================================================
          CENTER SYMMETRICAL 5v5 FACE-OFF ROSTER (Larger Agent Portraits + Per-Player Load State)
         ===================================================================== */}
      <div className="relative z-10 mx-auto my-auto grid w-full max-w-[1440px] grid-cols-1 items-center gap-3 lg:grid-cols-[minmax(0,1fr)_124px_minmax(0,1fr)] xl:grid-cols-[minmax(0,1fr)_164px_minmax(0,1fr)]">
        {/* LEFT COLUMN: DEFENDING (Mint Teal) */}
        <section className="flex flex-col">
          <div className="mb-2 border-b border-white/25 pb-1 text-center text-[11px] font-bold tracking-[0.34em] text-[#5ce8c9] sm:text-xs">
            DEFENDING
          </div>
          <div className="space-y-1.5 xl:space-y-2">
            {leftRows.map((p, idx) => {
              const isEmpty = p.id.startsWith('empty_');
              const ag = AGENTS[p.agentId] || AGENTS.jett;
              const loadInfo = participantProgressMap.get(p.id);
              const titleText = p.isPlayer
                ? equippedTitle.text
                : CURATED_TITLES[idx % CURATED_TITLES.length];
              return (
                <div
                  key={p.id}
                  className={`relative flex h-[80px] items-stretch shadow-[0_8px_24px_rgba(0,0,0,0.45)] sm:h-[92px] xl:h-[106px] ${
                    isEmpty ? 'opacity-35' : ''
                  }`}
                >
                  {/* Outer-Left Mint Team Bar */}
                  <div className="w-[4px] shrink-0 bg-[#48e6c4]" />

                  {/* Enlarged Agent Bust Portrait + Nameplate */}
                  <div className="flex w-[112px] shrink-0 flex-col overflow-hidden bg-[#12303c] sm:w-[132px] xl:w-[152px]">
                    <div className="relative flex-1 overflow-hidden bg-gradient-to-b from-[#2b7a73]/60 to-[#0d1c27]">
                      {!isEmpty && (
                        <OfficialAgentImg
                          agentId={ag.id}
                          variant="bust"
                          alt={ag.nameJa}
                          className="h-full w-full scale-[1.08] object-cover object-[50%_12%]"
                        />
                      )}
                    </div>
                    <div className="flex h-[21px] items-center justify-center bg-[#121a22] px-1.5">
                      <span
                        className={`truncate font-valorant text-[12px] font-bold tracking-wider uppercase ${
                          p.isPlayer ? 'text-[#f6e891]' : 'text-white'
                        }`}
                      >
                        {p.name}
                      </span>
                    </div>
                  </div>

                  {/* Wide Player Card Banner + Per-Player Load Status */}
                  <div className="relative flex min-w-0 flex-1 flex-col overflow-hidden border-y border-r border-white/12 bg-[#0d1621]">
                    {renderBannerArt(p.agentId, Boolean(p.isPlayer), idx, isEmpty)}
                    <div className="relative flex h-[21px] items-center justify-between border-t border-white/10 bg-[#151f2b]/95 px-2.5">
                      <span className="truncate font-mono text-[9px] font-semibold tracking-[0.16em] text-[#9eb0c2] uppercase">
                        {isEmpty ? 'STANDBY' : titleText}
                      </span>
                      {!isEmpty && loadInfo && (
                        <span
                          className={`ml-2 shrink-0 font-mono text-[9px] font-bold tabular-nums ${
                            loadInfo.ready
                              ? 'text-[#48e6c4]'
                              : loadInfo.tier === 'HDD'
                              ? 'text-amber-300'
                              : 'text-white/75'
                          }`}
                        >
                          {loadInfo.ready
                            ? `READY · ${loadInfo.tier}`
                            : `${loadInfo.pct}% · ${loadInfo.tier}`}
                        </span>
                      )}
                    </div>
                    {!isEmpty && loadInfo && (
                      <div className="h-[2.5px] w-full bg-white/10">
                        <div
                          className={`h-full transition-[width] duration-150 ${
                            loadInfo.ready ? 'bg-[#48e6c4]' : 'bg-amber-300'
                          }`}
                          style={{ width: `${loadInfo.pct}%` }}
                        />
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        {/* CENTER HOLLOW DOUBLE-DIAMOND VS EMBLEM */}
        <div className="hidden flex-col items-center justify-center lg:flex">
          <div className="relative flex h-[112px] w-[112px] items-center justify-center xl:h-[138px] xl:w-[138px]">
            <div className="absolute inset-2 rotate-45 border border-white/30 bg-white/[0.03]" />
            <div className="absolute inset-5 rotate-45 border border-white/18" />
            <span className="font-valorant relative z-10 text-4xl font-bold tracking-[0.06em] text-[#ece8e1] drop-shadow-[0_4px_18px_rgba(0,0,0,0.7)] xl:text-5xl">
              VS
            </span>
          </div>
        </div>

        {/* RIGHT COLUMN: ATTACKING (Coral Red, Mirrored) */}
        <section className="flex flex-col">
          <div className="mb-2 border-b border-white/25 pb-1 text-center text-[11px] font-bold tracking-[0.34em] text-[#ff4655] sm:text-xs">
            ATTACKING
          </div>
          <div className="space-y-1.5 xl:space-y-2">
            {rightRows.map((p, idx) => {
              const isEmpty = p.id.startsWith('empty_');
              const ag = AGENTS[p.agentId] || AGENTS.jett;
              const loadInfo = participantProgressMap.get(p.id);
              const titleText = p.isPlayer
                ? equippedTitle.text
                : CURATED_TITLES[idx % CURATED_TITLES.length];
              return (
                <div
                  key={p.id}
                  className={`relative flex h-[80px] items-stretch shadow-[0_8px_24px_rgba(0,0,0,0.45)] sm:h-[92px] xl:h-[106px] ${
                    isEmpty ? 'opacity-35' : ''
                  }`}
                >
                  {/* Wide Player Card Banner + Per-Player Load Status */}
                  <div className="relative flex min-w-0 flex-1 flex-col overflow-hidden border-y border-l border-white/12 bg-[#0d1621]">
                    {renderBannerArt(p.agentId, Boolean(p.isPlayer), idx, isEmpty)}
                    <div className="relative flex h-[21px] items-center justify-between border-t border-white/10 bg-[#151f2b]/95 px-2.5">
                      {!isEmpty && loadInfo ? (
                        <span
                          className={`mr-2 shrink-0 font-mono text-[9px] font-bold tabular-nums ${
                            loadInfo.ready
                              ? 'text-[#48e6c4]'
                              : loadInfo.tier === 'HDD'
                              ? 'text-amber-300'
                              : 'text-white/75'
                          }`}
                        >
                          {loadInfo.ready
                            ? `READY · ${loadInfo.tier}`
                            : `${loadInfo.pct}% · ${loadInfo.tier}`}
                        </span>
                      ) : (
                        <span />
                      )}
                      <span className="truncate font-mono text-[9px] font-semibold tracking-[0.16em] text-[#9eb0c2] uppercase">
                        {isEmpty ? 'STANDBY' : titleText}
                      </span>
                    </div>
                    {!isEmpty && loadInfo && (
                      <div className="h-[2.5px] w-full bg-white/10">
                        <div
                          className={`h-full transition-[width] duration-150 ${
                            loadInfo.ready ? 'bg-[#48e6c4]' : 'bg-[#ff4655]'
                          }`}
                          style={{ width: `${loadInfo.pct}%` }}
                        />
                      </div>
                    )}
                  </div>

                  {/* Enlarged Agent Bust Portrait + Nameplate */}
                  <div className="flex w-[112px] shrink-0 flex-col overflow-hidden bg-[#3b151f] sm:w-[132px] xl:w-[152px]">
                    <div className="relative flex-1 overflow-hidden bg-gradient-to-b from-[#a82d3e]/60 to-[#180d14]">
                      {!isEmpty && (
                        <OfficialAgentImg
                          agentId={ag.id}
                          variant="bust"
                          alt={ag.nameJa}
                          className="h-full w-full scale-[1.08] object-cover object-[50%_12%]"
                        />
                      )}
                    </div>
                    <div className="flex h-[21px] items-center justify-center bg-[#121a22] px-1.5">
                      <span
                        className={`truncate font-valorant text-[12px] font-bold tracking-wider uppercase ${
                          p.isPlayer ? 'text-[#f6e891]' : 'text-white'
                        }`}
                      >
                        {p.name}
                      </span>
                    </div>
                  </div>

                  {/* Outer-Right Coral-Red Team Bar */}
                  <div className="w-[4px] shrink-0 bg-[#ff4655]" />
                </div>
              );
            })}
          </div>
        </section>
      </div>

      {/* =====================================================================
          BOTTOM COMPACT BRAND + ALL-PARTICIPANTS LOAD PROGRESS STRIP
         ===================================================================== */}
      <footer className="relative z-10 mx-auto flex w-full max-w-[1440px] shrink-0 flex-col gap-1.5 pt-2">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <ValorantMark className="h-4 w-4 text-[#ff4655]" />
            <span className="font-valorant text-sm font-bold tracking-[0.18em] text-[#ff4655]">
              RADIANT POINT
            </span>
            <span className="hidden text-white/25 sm:inline">|</span>
            <span className="hidden max-w-xl truncate text-[11px] text-[#b4c3d3] sm:inline">
              {TACTICAL_TIPS[tipIndex]}
            </span>
          </div>
          <span className="font-mono text-[11px] font-bold tracking-wider text-[#5ce8c9] tabular-nums">
            {statusText} · {displayProgress}%
          </span>
        </div>
        <div className="h-[3px] w-full overflow-hidden bg-white/12">
          <div
            className="h-full bg-gradient-to-r from-[#48e6c4] to-[#ff4655] transition-all duration-300"
            style={{ width: `${Math.max(4, Math.min(100, displayProgress))}%` }}
          />
        </div>
      </footer>
    </div>
  );
};

export const MatchIntroOverlay = React.memo(MatchIntroOverlayInner);
