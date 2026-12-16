import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AssetPriority } from '../game/assetManager';
import { AGENTS } from '../game/constants';
import { MAPS_DATA } from '../game/mapsData';
import { prewarmAgentAssets } from '../game/models';
import {
  getPlayerCardById,
  loadProgressionState,
  PLAYER_TITLES,
} from '../game/progressionStore';
import { AgentId, HudSnapshot } from '../game/types';
import {
  OfficialAgentImg,
  PlayerCardBannerArt,
  shouldFlipAgentIconTowardCenter,
  ValorantMark,
} from './ValorantArt';

/** Minimum time (seconds) the match loading screen must remain visible even if all players are ready sooner */
export const MIN_MATCH_LOADING_SEC = 10;

interface MatchIntroOverlayProps {
  hud: HudSnapshot;
  isLoadingMap?: boolean;
  onLocalReady?: () => void;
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

const MatchIntroOverlayInner: React.FC<MatchIntroOverlayProps> = ({
  hud,
  isLoadingMap = false,
  onLocalReady,
  onDismiss,
}) => {
  const mapDef = MAPS_DATA[hud.mapId] || MAPS_DATA.ascent;
  const defenders = hud.scoreboard.filter((s) => s.team === 'defenders');
  const attackers = hud.scoreboard.filter((s) => s.team === 'attackers');

  const progression = useMemo(() => loadProgressionState(), []);
  const equippedCard = useMemo(
    () => getPlayerCardById(progression.equippedCardId),
    [progression.equippedCardId]
  );
  const equippedTitle = useMemo(
    () => PLAYER_TITLES.find((t) => t.id === progression.equippedTitleId) || PLAYER_TITLES[0],
    [progression.equippedTitleId]
  );

  const [prewarmPct, setPrewarmPct] = useState(isLoadingMap ? 20 : 55);
  const [elapsedSec, setElapsedSec] = useState(0);
  const dismissedRef = useRef(false);
  const reportedLocalReadyRef = useRef(false);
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

  const prewarmCompletedMapRef = useRef<string | null>(null);
  const uniqueAgentsKey = useMemo(() => {
    const ids = Array.from(
      new Set(hud.scoreboard.map((p) => p.agentId).filter(Boolean))
    ).sort();
    return ids.join(',');
  }, [hud.scoreboard]);

  // Prewarm selected match agents cleanly with strict timeouts so heavy/stalled assets can never freeze loading
  useEffect(() => {
    if (prewarmCompletedMapRef.current === hud.mapId) {
      setPrewarmPct(100);
      return;
    }
    const uniqueAgents = (uniqueAgentsKey ? uniqueAgentsKey.split(',') : []) as AgentId[];
    // Heavy external custom GLB ('oishi', ~15MB) streams on demand in background instead of blocking match start
    const blockingAgents = uniqueAgents.filter((agId) => agId !== 'oishi');
    if (blockingAgents.length === 0) {
      prewarmCompletedMapRef.current = hud.mapId;
      setPrewarmPct(100);
      return;
    }

    const ctrl = new AbortController();
    let cancelled = false;
    const hardSafetyTimer = window.setTimeout(() => {
      if (cancelled) return;
      prewarmCompletedMapRef.current = hud.mapId;
      setPrewarmPct(100);
      ctrl.abort();
    }, 8000);

    const run = async () => {
      let done = 0;
      for (const agId of blockingAgents) {
        if (cancelled || ctrl.signal.aborted) break;
        let agentTimer: number | null = null;
        try {
          await Promise.race([
            prewarmAgentAssets(agId, AssetPriority.HIGH, ctrl.signal).catch(() => {}),
            new Promise<void>((resolve) => {
              agentTimer = window.setTimeout(resolve, 2500);
            }),
          ]);
        } finally {
          if (agentTimer !== null) window.clearTimeout(agentTimer);
        }
        done += 1;
        if (!cancelled) {
          setPrewarmPct(Math.round(35 + (done / blockingAgents.length) * 65));
        }
      }
      if (!cancelled) {
        prewarmCompletedMapRef.current = hud.mapId;
        setPrewarmPct(100);
      }
    };
    void run();
    return () => {
      cancelled = true;
      window.clearTimeout(hardSafetyTimer);
      ctrl.abort();
    };
  }, [hud.mapId, uniqueAgentsKey]);

  // Track elapsed loading time to enforce minimum 10s display
  useEffect(() => {
    dismissedRef.current = false;
    reportedLocalReadyRef.current = false;
    setElapsedSec(0);
    const startMs = performance.now();
    const timer = window.setInterval(() => {
      setElapsedSec((performance.now() - startMs) / 1000);
    }, 100);
    return () => window.clearInterval(timer);
  }, [hud.mapId, hud.mode]);

  const localReady = !isLoadingMap && prewarmPct >= 100;

  // Notify multiplayer host immediately once this client finishes loading map & agent assets,
  // and periodically re-send while roomLoadingHold remains active so dropped/early ready signals never stall the lobby.
  useEffect(() => {
    if (!localReady) return;
    if (!reportedLocalReadyRef.current) {
      reportedLocalReadyRef.current = true;
      onLocalReady?.();
    }
    if (!hud.isMultiplayer || !hud.roomLoadingHold) return;
    onLocalReady?.();
    const retryTimer = window.setInterval(() => {
      onLocalReady?.();
    }, 1500);
    return () => window.clearInterval(retryTimer);
  }, [localReady, hud.isMultiplayer, hud.roomLoadingHold, onLocalReady]);

  // All players are ready when local assets are loaded AND (in multiplayer) host has released loadingHold
  const allPlayersReady = localReady && (!hud.isMultiplayer || !hud.roomLoadingHold);
  const minTimeSatisfied = elapsedSec >= MIN_MATCH_LOADING_SEC;
  const canStartMatch = allPlayersReady && minTimeSatisfied;

  // Immediately start match once every player is ready AND minimum 10s display has elapsed (no skip)
  useEffect(() => {
    if (!canStartMatch || dismissedRef.current) return;
    dismissedRef.current = true;
    onDismiss();
  }, [canStartMatch, onDismiss]);

  const totalActive = Math.max(1, activeParticipants.length);
  const elapsedMmSs = `${Math.floor(elapsedSec / 60)}:${String(
    Math.floor(elapsedSec) % 60
  ).padStart(2, '0')}`;

  const localPct = isLoadingMap
    ? Math.max(8, Math.min(99, hud.driveMapLoadingProgress ?? 25))
    : prewarmPct;
  const minTimePct = Math.min(100, Math.round((elapsedSec / MIN_MATCH_LOADING_SEC) * 100));
  const displayProgress = canStartMatch
    ? 100
    : hud.isMultiplayer && hud.roomLoadingHold
    ? Math.min(99, Math.min(localPct, Math.max(minTimePct, 85)))
    : Math.min(localPct, minTimePct);

  const statusText = isLoadingMap
    ? hud.driveMapLoadingStatus || '3Dマップデータ読込中...'
    : !localReady
    ? 'キャラクターアセット読込中...'
    : hud.isMultiplayer && hud.roomLoadingHold
    ? '全プレイヤーの準備完了を待機中...'
    : !minTimeSatisfied
    ? '全員準備完了 — まもなく試合を開始します...'
    : '試合を開始しています...';

  const renderBannerArt = (
    agentId: AgentId,
    isPlayer: boolean,
    slotIdx: number,
    isEmpty: boolean,
    side: 'left' | 'right'
  ) => {
    const ag = AGENTS[agentId] || AGENTS.jett;
    const theme = BANNER_THEMES[slotIdx % BANNER_THEMES.length];
    return (
      <div
        className="relative min-h-0 flex-1 overflow-hidden"
        style={{
          background: isPlayer
            ? `linear-gradient(125deg, ${equippedCard.accentFrom}, ${equippedCard.accentTo})`
            : theme.bg,
        }}
      >
        {isPlayer && !isEmpty ? (
          <PlayerCardBannerArt card={equippedCard} variant="wide" />
        ) : (
          <>
            <div className="pointer-events-none absolute inset-0" style={{ background: theme.glow }} />
            {!isEmpty && (
              <OfficialAgentImg
                agentId={ag.id}
                variant="display"
                alt={ag.nameJa}
                flipX={shouldFlipAgentIconTowardCenter(ag.id, side)}
                className="pointer-events-none absolute inset-0 h-full w-full object-cover object-[50%_20%] opacity-25 mix-blend-luminosity"
              />
            )}
          </>
        )}
        <div
          className="pointer-events-none absolute inset-0"
          style={{
            background:
              'linear-gradient(90deg, rgba(8,14,22,0.52) 0%, rgba(8,14,22,0.16) 50%, rgba(8,14,22,0.52) 100%)',
          }}
        />
        {!isEmpty && (
          <div
            className={`pointer-events-none relative z-10 flex h-full items-center px-3 opacity-85 sm:px-4 ${
              side === 'left' ? 'justify-end' : 'justify-start'
            }`}
          >
            <span className="truncate font-valorant text-base font-bold tracking-[0.1em] text-white/35 sm:text-xl">
              {ag.nameJa}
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
          TOP HEADER: CENTERED COORDINATES + GIANT MAP CODENAME + MODE (NO SKIP)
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

        <div className="w-[155px] shrink-0" aria-hidden="true" />
      </header>

      {/* =====================================================================
          CENTER SYMMETRICAL 5v5 FACE-OFF ROSTER (Full Agent Icons Facing Center)
         ===================================================================== */}
      <div className="relative z-10 mx-auto my-auto grid min-h-0 w-full max-w-[1440px] grid-cols-[minmax(0,1fr)_52px_minmax(0,1fr)] items-center gap-2 sm:grid-cols-[minmax(0,1fr)_76px_minmax(0,1fr)] sm:gap-3 lg:grid-cols-[minmax(0,1fr)_116px_minmax(0,1fr)] xl:grid-cols-[minmax(0,1fr)_156px_minmax(0,1fr)]">
        {/* LEFT COLUMN: DEFENDING (Mint Teal — Agent Faces Point Right Toward Center) */}
        <section className="flex min-w-0 flex-col">
          <div className="mb-1.5 border-b border-white/25 pb-1 text-center text-[11px] font-bold tracking-[0.34em] text-[#5ce8c9] sm:mb-2 sm:text-xs">
            DEFENDING
          </div>
          <div className="space-y-1.5 xl:space-y-2">
            {leftRows.map((p, idx) => {
              const isEmpty = p.id.startsWith('empty_');
              const ag = AGENTS[p.agentId] || AGENTS.jett;
              const titleText = p.isPlayer
                ? equippedTitle.text
                : CURATED_TITLES[idx % CURATED_TITLES.length];
              return (
                <div
                  key={p.id}
                  className={`relative flex h-[clamp(64px,11.2vh,104px)] items-stretch shadow-[0_8px_24px_rgba(0,0,0,0.45)] ${
                    isEmpty ? 'opacity-35' : ''
                  }`}
                >
                  {/* Outer-Left Mint Team Bar */}
                  <div className="w-[4px] shrink-0 bg-[#48e6c4]" />

                  {/* Full Uncropped Agent Icon + Nameplate */}
                  <div className="flex w-[clamp(74px,11.4vh,112px)] shrink-0 flex-col overflow-hidden bg-[#12303c]">
                    <div className="relative min-h-0 flex-1 overflow-hidden bg-gradient-to-b from-[#2b7a73]/60 to-[#0d1c27]">
                      {!isEmpty && (
                        <OfficialAgentImg
                          agentId={ag.id}
                          variant="display"
                          alt={ag.nameJa}
                          flipX={shouldFlipAgentIconTowardCenter(ag.id, 'left')}
                          className="h-full w-full object-contain object-bottom"
                        />
                      )}
                    </div>
                    <div className="flex h-[20px] shrink-0 items-center justify-center bg-[#121a22] px-1.5">
                      <span
                        className={`truncate font-valorant text-[11px] font-bold tracking-wider uppercase sm:text-[12px] ${
                          p.isPlayer ? 'text-[#f6e891]' : 'text-white'
                        }`}
                      >
                        {p.name}
                      </span>
                    </div>
                  </div>

                  {/* Wide Player Card Banner */}
                  <div className="relative flex min-w-0 flex-1 flex-col overflow-hidden border-y border-r border-white/12 bg-[#0d1621]">
                    {renderBannerArt(p.agentId, Boolean(p.isPlayer), idx, isEmpty, 'left')}
                    <div className="relative flex h-[20px] shrink-0 items-center justify-start border-t border-white/10 bg-[#151f2b]/95 px-2.5">
                      <span className="truncate font-mono text-[9px] font-semibold tracking-[0.16em] text-[#9eb0c2] uppercase">
                        {isEmpty ? 'STANDBY' : titleText}
                      </span>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        {/* CENTER HOLLOW DOUBLE-DIAMOND VS EMBLEM */}
        <div className="flex flex-col items-center justify-center">
          <div className="relative flex h-[48px] w-[48px] items-center justify-center sm:h-[72px] sm:w-[72px] lg:h-[108px] lg:w-[108px] xl:h-[136px] xl:w-[136px]">
            <div className="absolute inset-1.5 rotate-45 border border-white/30 bg-white/[0.03] sm:inset-2" />
            <div className="absolute inset-3 rotate-45 border border-white/18 sm:inset-4 lg:inset-5" />
            <span className="font-valorant relative z-10 text-xl font-bold tracking-[0.06em] text-[#ece8e1] drop-shadow-[0_4px_18px_rgba(0,0,0,0.7)] sm:text-2xl lg:text-4xl xl:text-5xl">
              VS
            </span>
          </div>
        </div>

        {/* RIGHT COLUMN: ATTACKING (Coral Red, Mirrored — Agent Faces Point Left Toward Center) */}
        <section className="flex min-w-0 flex-col">
          <div className="mb-1.5 border-b border-white/25 pb-1 text-center text-[11px] font-bold tracking-[0.34em] text-[#ff4655] sm:mb-2 sm:text-xs">
            ATTACKING
          </div>
          <div className="space-y-1.5 xl:space-y-2">
            {rightRows.map((p, idx) => {
              const isEmpty = p.id.startsWith('empty_');
              const ag = AGENTS[p.agentId] || AGENTS.jett;
              const titleText = p.isPlayer
                ? equippedTitle.text
                : CURATED_TITLES[idx % CURATED_TITLES.length];
              return (
                <div
                  key={p.id}
                  className={`relative flex h-[clamp(64px,11.2vh,104px)] items-stretch shadow-[0_8px_24px_rgba(0,0,0,0.45)] ${
                    isEmpty ? 'opacity-35' : ''
                  }`}
                >
                  {/* Wide Player Card Banner */}
                  <div className="relative flex min-w-0 flex-1 flex-col overflow-hidden border-y border-l border-white/12 bg-[#0d1621]">
                    {renderBannerArt(p.agentId, Boolean(p.isPlayer), idx, isEmpty, 'right')}
                    <div className="relative flex h-[20px] shrink-0 items-center justify-end border-t border-white/10 bg-[#151f2b]/95 px-2.5">
                      <span className="truncate font-mono text-[9px] font-semibold tracking-[0.16em] text-[#9eb0c2] uppercase">
                        {isEmpty ? 'STANDBY' : titleText}
                      </span>
                    </div>
                  </div>

                  {/* Full Uncropped Agent Icon + Nameplate */}
                  <div className="flex w-[clamp(74px,11.4vh,112px)] shrink-0 flex-col overflow-hidden bg-[#3b151f]">
                    <div className="relative min-h-0 flex-1 overflow-hidden bg-gradient-to-b from-[#a82d3e]/60 to-[#180d14]">
                      {!isEmpty && (
                        <OfficialAgentImg
                          agentId={ag.id}
                          variant="display"
                          alt={ag.nameJa}
                          flipX={shouldFlipAgentIconTowardCenter(ag.id, 'right')}
                          className="h-full w-full object-contain object-bottom"
                        />
                      )}
                    </div>
                    <div className="flex h-[20px] shrink-0 items-center justify-center bg-[#121a22] px-1.5">
                      <span
                        className={`truncate font-valorant text-[11px] font-bold tracking-wider uppercase sm:text-[12px] ${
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
          BOTTOM COMPACT BRAND + MATCH LOAD STATUS STRIP
         ===================================================================== */}
      <footer className="relative z-10 mx-auto flex w-full max-w-[1440px] shrink-0 flex-col gap-1.5 pt-2">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <ValorantMark className="h-4 w-4 text-[#ff4655]" />
            <span className="font-valorant text-sm font-bold tracking-[0.18em] text-[#ff4655]">
              ONORANT
            </span>
            <span className="hidden text-white/25 sm:inline">|</span>
            <span className="hidden max-w-xl truncate text-[11px] text-[#b4c3d3] sm:inline">
              {TACTICAL_TIPS[tipIndex]}
            </span>
          </div>
          <span className="font-mono text-[11px] font-bold tracking-wider text-[#5ce8c9] tabular-nums">
            {statusText}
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
