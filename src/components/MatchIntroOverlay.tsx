import React, { useEffect, useMemo, useState } from 'react';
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

  const [prewarmPct, setPrewarmPct] = useState(isLoadingMap ? 20 : 65);
  const tipIndex = useMemo(
    () => Math.abs(hud.roundNumber + hud.mapId.length) % TACTICAL_TIPS.length,
    [hud.roundNumber, hud.mapId]
  );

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

  const modeHeading =
    hud.mode === 'deathmatch'
      ? 'DEATHMATCH'
      : hud.customConfig?.maxRoundsToWin === 13
      ? 'COMPETITIVE'
      : 'SWIFTPLAY';

  const displayProgress = isLoadingMap
    ? Math.max(8, Math.min(99, hud.driveMapLoadingProgress ?? 25))
    : prewarmPct;
  const statusText = isLoadingMap
    ? hud.driveMapLoadingStatus || '3Dマップ地形およびアセットを読込中...'
    : prewarmPct < 100
    ? 'エージェントモデル事前展開中...'
    : `ROUND ${hud.roundNumber} READY`;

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
        {/* Crisp stylized banner illustration using full agent artwork + tactical grid */}
        {!isEmpty && (
          <img
            src={ag.portraitUrl || ag.iconUrl}
            alt={ag.codename}
            referrerPolicy="no-referrer"
            className="pointer-events-none absolute inset-0 h-full w-full scale-125 object-cover object-[50%_18%] opacity-78 mix-blend-normal"
          />
        )}
        <div
          className="pointer-events-none absolute inset-0"
          style={{
            background:
              'linear-gradient(90deg, rgba(8,14,22,0.42) 0%, rgba(8,14,22,0.08) 50%, rgba(8,14,22,0.42) 100%)',
          }}
        />
      </div>
    );
  };

  return (
    <div className="rp-screen-enter fixed inset-0 z-[48] flex flex-col justify-between overflow-hidden bg-[#0a131f] px-4 py-3 text-[#ece8e1] sm:px-8 sm:py-4 xl:px-12 xl:py-5">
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
        <div className="w-[140px] shrink-0" />

        <div className="flex flex-col items-center text-center">
          <div className="font-mono text-[10px] tracking-[0.26em] text-white/60 tabular-nums">
            {mapDef.coordinates}
          </div>
          <h1 className="font-valorant mt-0.5 text-5xl font-bold leading-[0.88] tracking-[0.06em] text-white drop-shadow-[0_4px_20px_rgba(0,0,0,0.65)] sm:text-6xl xl:text-[72px]">
            {mapDef.codename}
          </h1>
          <div className="mt-1 text-xs font-bold tracking-[0.3em] text-[#a5b6c7] sm:text-sm">
            {modeHeading}
          </div>
        </div>

        <div className="flex w-[140px] shrink-0 justify-end">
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
              onClick={onDismiss}
              className="cursor-pointer border border-white/25 bg-[#0c1622]/75 px-3 py-1.5 text-[11px] font-bold tracking-wider text-white/90 hover:border-[#4ce8c8] hover:text-[#4ce8c8]"
            >
              スキップ →
            </button>
          )}
        </div>
      </header>

      {/* =====================================================================
          CENTER SYMMETRICAL 5v5 FACE-OFF ROSTER + HOLLOW DIAMOND VS
         ===================================================================== */}
      <div className="relative z-10 mx-auto my-auto grid w-full max-w-[1440px] grid-cols-1 items-center gap-4 lg:grid-cols-[minmax(0,1fr)_136px_minmax(0,1fr)] xl:grid-cols-[minmax(0,1fr)_184px_minmax(0,1fr)]">
        {/* LEFT COLUMN: DEFENDING (Mint Teal) */}
        <section className="flex flex-col">
          <div className="mb-2.5 border-b border-white/25 pb-1.5 text-center text-[11px] font-bold tracking-[0.34em] text-[#5ce8c9] sm:text-xs">
            DEFENDING
          </div>
          <div className="space-y-2 xl:space-y-2.5">
            {leftRows.map((p, idx) => {
              const isEmpty = p.id.startsWith('empty_');
              const ag = AGENTS[p.agentId] || AGENTS.jett;
              const titleText = p.isPlayer
                ? equippedTitle.text
                : CURATED_TITLES[idx % CURATED_TITLES.length];
              return (
                <div
                  key={p.id}
                  className={`flex h-[66px] items-stretch shadow-[0_8px_24px_rgba(0,0,0,0.45)] sm:h-[74px] xl:h-[84px] ${
                    isEmpty ? 'opacity-40' : ''
                  }`}
                >
                  {/* Outer-Left Mint Team Bar */}
                  <div className="w-[4px] shrink-0 bg-[#48e6c4]" />

                  {/* Square Agent Portrait + Condensed Nameplate */}
                  <div className="flex w-[76px] shrink-0 flex-col overflow-hidden bg-[#12303c] sm:w-[86px] xl:w-[96px]">
                    <div className="relative flex-1 overflow-hidden bg-gradient-to-b from-[#2b7a73]/55 to-[#0d1c27]">
                      {!isEmpty && (
                        <OfficialAgentImg
                          agentId={ag.id}
                          variant="display"
                          alt={ag.nameJa}
                          className="h-full w-full object-cover object-top"
                        />
                      )}
                    </div>
                    <div className="flex h-[19px] items-center justify-center bg-[#121a22] px-1">
                      <span
                        className={`truncate font-valorant text-[12px] font-bold tracking-wider uppercase ${
                          p.isPlayer ? 'text-[#f6e891]' : 'text-white'
                        }`}
                      >
                        {p.name}
                      </span>
                    </div>
                  </div>

                  {/* Wide Player Card Banner + Bottom Title Bar */}
                  <div className="flex min-w-0 flex-1 flex-col overflow-hidden border-y border-r border-white/12 bg-[#0d1621]">
                    {renderBannerArt(p.agentId, Boolean(p.isPlayer), idx, isEmpty)}
                    <div className="flex h-[19px] items-center justify-center border-t border-white/10 bg-[#151f2b]/95 px-2">
                      <span className="truncate font-mono text-[9px] font-semibold tracking-[0.2em] text-[#9eb0c2] uppercase">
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
        <div className="hidden flex-col items-center justify-center lg:flex">
          <div className="relative flex h-[116px] w-[116px] items-center justify-center xl:h-[144px] xl:w-[144px]">
            <div className="absolute inset-2 rotate-45 border border-white/30 bg-white/[0.03]" />
            <div className="absolute inset-5 rotate-45 border border-white/18" />
            <span className="font-valorant relative z-10 text-4xl font-bold tracking-[0.06em] text-[#ece8e1] drop-shadow-[0_4px_18px_rgba(0,0,0,0.7)] xl:text-5xl">
              VS
            </span>
          </div>
        </div>

        {/* RIGHT COLUMN: ATTACKING (Coral Red, Mirrored) */}
        <section className="flex flex-col">
          <div className="mb-2.5 border-b border-white/25 pb-1.5 text-center text-[11px] font-bold tracking-[0.34em] text-[#ff4655] sm:text-xs">
            ATTACKING
          </div>
          <div className="space-y-2 xl:space-y-2.5">
            {rightRows.map((p, idx) => {
              const isEmpty = p.id.startsWith('empty_');
              const ag = AGENTS[p.agentId] || AGENTS.jett;
              const titleText = p.isPlayer
                ? equippedTitle.text
                : CURATED_TITLES[idx % CURATED_TITLES.length];
              return (
                <div
                  key={p.id}
                  className={`flex h-[66px] items-stretch shadow-[0_8px_24px_rgba(0,0,0,0.45)] sm:h-[74px] xl:h-[84px] ${
                    isEmpty ? 'opacity-40' : ''
                  }`}
                >
                  {/* Wide Player Card Banner + Bottom Title Bar */}
                  <div className="flex min-w-0 flex-1 flex-col overflow-hidden border-y border-l border-white/12 bg-[#0d1621]">
                    {renderBannerArt(p.agentId, Boolean(p.isPlayer), idx, isEmpty)}
                    <div className="flex h-[19px] items-center justify-center border-t border-white/10 bg-[#151f2b]/95 px-2">
                      <span className="truncate font-mono text-[9px] font-semibold tracking-[0.2em] text-[#9eb0c2] uppercase">
                        {isEmpty ? 'STANDBY' : titleText}
                      </span>
                    </div>
                  </div>

                  {/* Square Agent Portrait + Condensed Nameplate */}
                  <div className="flex w-[76px] shrink-0 flex-col overflow-hidden bg-[#3b151f] sm:w-[86px] xl:w-[96px]">
                    <div className="relative flex-1 overflow-hidden bg-gradient-to-b from-[#a82d3e]/60 to-[#180d14]">
                      {!isEmpty && (
                        <OfficialAgentImg
                          agentId={ag.id}
                          variant="display"
                          alt={ag.nameJa}
                          className="h-full w-full object-cover object-top"
                        />
                      )}
                    </div>
                    <div className="flex h-[19px] items-center justify-center bg-[#121a22] px-1">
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
          BOTTOM COMPACT BRAND + REAL PREWARM PROGRESS STRIP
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
