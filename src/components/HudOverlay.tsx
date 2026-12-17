import React, { useEffect, useRef, useState } from 'react';
import { AGENTS, WEAPONS } from '../game/constants';
import {
  DEFAULT_KEYBINDS,
  KeybindMap,
  formatKeyCode,
  normalizeKeybinds,
} from '../game/keybinds';
import { MAPS_DATA } from '../game/mapsData';
import { ChatMessage } from '../game/netTypes';
import { officialUVToWorld } from '../game/officialMinimap';
import {
  CrosshairSettings,
  GameSettings,
  HudSnapshot,
  PingType,
  PracticeConfig,
  ScoreboardEntry,
  WeaponId,
} from '../game/types';
import { Minimap } from './Minimap';
import { MapMarkerEditor } from './MapMarkerEditor';
import { PracticeHud } from './PracticeHud';
import {
  getValorantKillTierTheme,
  HitZoneBodySilhouetteSvg,
  OfficialAgentImg,
  OfficialWeaponIcon,
  ShieldCrestSvg,
  shouldFlipAgentIconTowardCenter,
  SpikeIconSvg,
  ValorantFlashScreenOverlay,
  ValorantKillMedallionSvg,
  ValorantMarkSvg,
} from './ValorantArt';
import { ValorantCrosshairRenderer, ValorantSniperReticle } from './ValorantCrosshair';

interface HudOverlayProps {
  hud: HudSnapshot;
  crosshair: CrosshairSettings;
  keybinds?: KeybindMap;
  showScoreboard: boolean;
  chatMessages: ChatMessage[];
  chatOpen: boolean;
  onOpenChat: () => void;
  onCloseChat: () => void;
  onSendChat: (text: string, channel: 'all' | 'team') => void;
  onRequestLock: () => void;
  showPointerLockPrompt?: boolean;
  onOpenBuyMenu: () => void;
  onOpenMenu: () => void;
  onOpenSettings?: () => void;
  practiceDrawerOpen?: boolean;
  onTogglePracticeDrawer?: () => void;
  onUpdatePracticeConfig?: (partial: Partial<PracticeConfig>) => void;
  onResetPractice?: () => void;
  onSelectPracticeWeapon?: (wId: WeaponId) => void;
  onClearPracticeDecals?: () => void;
  tacticalMapOpen?: boolean;
  onToggleTacticalMap?: () => void;
  pingWheelOpen?: boolean;
  onClosePingWheel?: () => void;
  onPlacePing?: (type: PingType, worldPos?: { x: number; z: number }) => void;
  onClearPings?: () => void;
  settings?: GameSettings;
  onUpdateSettings?: (partial: Partial<GameSettings>) => void;
  activeSpray?: { glyph: string; nameJa: string; color: string } | null;
}

const PING_OPTIONS: Array<{ type: PingType; label: string; color: string; short: string }> = [
  { type: 'enemy', label: '敵発見', color: '#ff4655', short: '!' },
  { type: 'move', label: '移動', color: '#38bdf8', short: '→' },
  { type: 'attack', label: '攻撃', color: '#f97316', short: 'A' },
  { type: 'defend', label: '防衛', color: '#22c55e', short: 'D' },
  { type: 'caution', label: '警戒', color: '#facc15', short: '▲' },
  { type: 'regroup', label: '集合', color: '#a855f7', short: '◎' },
];

const HudOverlayInner: React.FC<HudOverlayProps> = ({
  hud,
  crosshair,
  keybinds,
  showScoreboard,
  chatMessages,
  chatOpen,
  onOpenChat,
  onCloseChat,
  onSendChat,
  onRequestLock,
  showPointerLockPrompt = false,
  onOpenBuyMenu,
  onOpenMenu,
  onOpenSettings,
  practiceDrawerOpen = false,
  onTogglePracticeDrawer,
  onUpdatePracticeConfig,
  onResetPractice,
  onSelectPracticeWeapon,
  onClearPracticeDecals,
  tacticalMapOpen = false,
  onToggleTacticalMap,
  pingWheelOpen = false,
  onClosePingWheel,
  onPlacePing,
  onClearPings,
  settings,
  onUpdateSettings,
  activeSpray = null,
}) => {
  const [chatText, setChatText] = useState('');
  const [chatChannel, setChatChannel] = useState<'team' | 'all'>('team');
  const [mapPingType, setMapPingType] = useState<PingType>('enemy');
  const [reportHiddenByKey, setReportHiddenByKey] = useState(false);
  const chatInputRef = useRef<HTMLInputElement | null>(null);
  const kb = normalizeKeybinds(keybinds ?? DEFAULT_KEYBINDS);
  const abilityKeyLabel = (slotKey: 'C' | 'Q' | 'E' | 'X') => {
    if (slotKey === 'C') return formatKeyCode(kb.ability1, true);
    if (slotKey === 'Q') return formatKeyCode(kb.ability2, true);
    if (slotKey === 'E') return formatKeyCode(kb.signatureAbility, true);
    return formatKeyCode(kb.ultimate, true);
  };

  useEffect(() => {
    if (chatOpen) {
      setTimeout(() => chatInputRef.current?.focus(), 10);
    }
  }, [chatOpen]);

  useEffect(() => {
    setReportHiddenByKey(false);
  }, [hud.roundNumber, hud.playerAlive]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (chatOpen) return;
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (e.code === 'KeyN' && !e.repeat) {
        setReportHiddenByKey((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [chatOpen]);

  const mapDef = MAPS_DATA[hud.mapId] || MAPS_DATA.ascent;
  const agent = AGENTS[hud.playerAgent] || AGENTS.jett;
  const weapon = WEAPONS[hud.currentWeapon];
  const resolvedQueue =
    hud.queueType ||
    (hud.customConfig
      ? 'custom'
      : hud.isCompetitive
        ? 'competitive'
        : hud.mode === 'deathmatch'
          ? 'deathmatch'
          : 'swiftplay');
  const queueLabel =
    resolvedQueue === 'competitive'
      ? 'COMPETITIVE'
      : resolvedQueue === 'swift_competitive'
        ? 'SWIFT COMPETITIVE'
        : resolvedQueue === 'unrated'
          ? 'UNRATED'
          : resolvedQueue === 'custom'
            ? 'CUSTOM'
            : resolvedQueue === 'deathmatch'
              ? 'DEATHMATCH'
              : 'SWIFTPLAY';
  const isLongTactical =
    resolvedQueue === 'competitive' ||
    resolvedQueue === 'unrated' ||
    (hud.customConfig?.maxRoundsToWin ?? 5) >= 13;
  const halftimeSplitRound = isLongTactical ? 13 : 5;
  const timelineSlotCount = Math.max(isLongTactical ? 24 : 9, hud.roundNumber);

  const myTeam = hud.myRole === 'spectator' ? 'attackers' : hud.playerTeam;
  const enemyTeam = myTeam === 'attackers' ? 'defenders' : 'attackers';
  const leftRoster = hud.scoreboard.filter((s) => s.team === myTeam);
  const rightRoster = hud.scoreboard.filter((s) => s.team === enemyTeam);
  const leftScore = myTeam === 'attackers' ? hud.attackersScore : hud.defendersScore;
  const rightScore = enemyTeam === 'attackers' ? hud.attackersScore : hud.defendersScore;

  const formatTimer = (sec: number, showCentiseconds = false) => {
    const clamped = Math.max(0, sec);
    if (showCentiseconds && clamped < 15) {
      const whole = Math.floor(clamped);
      const centis = Math.floor((clamped - whole) * 100);
      return `${whole.toString().padStart(2, '0')}.${centis.toString().padStart(2, '0')}`;
    }
    const s = Math.ceil(clamped);
    const m = Math.floor(s / 60);
    const r = s % 60;
    return `${m}:${r.toString().padStart(2, '0')}`;
  };

  const showPlayerHud = !hud.spectating && hud.myRole === 'player';
  const isCarryingSpike =
    (hud.spikeCarrierId === 'player' ||
      (hud.myClientId && hud.spikeCarrierId === hud.myClientId)) &&
    hud.spikeState === 'carried';

  const basicAbilities = agent.abilities.filter((a) => a.key !== 'X');
  const ultAbility = agent.abilities.find((a) => a.key === 'X');

  // Helper to resolve agent portrait for Kill Feed banners
  const findAgentByName = (name: string) => {
    const entry = hud.scoreboard.find((s) => s.name === name);
    return entry?.agentId || 'jett';
  };

  const renderPortraitTile = (p: ScoreboardEntry, isAllySide: boolean) => {
    const ag = AGENTS[p.agentId] || AGENTS.jett;
    const isCarrier = hud.spikeState === 'carried' && hud.spikeCarrierId === p.id && isAllySide;
    const ultCur = p.ultPoints ?? (p.isPlayer ? hud.ultPoints ?? 0 : 0);
    const ultMax = p.ultMaxPoints ?? (p.isPlayer ? hud.ultMaxPoints ?? 7 : 7);
    const ultReady = ultCur >= ultMax;
    const hpPct = !p.alive
      ? 0
      : isAllySide || hud.myRole === 'spectator'
      ? Math.max(6, Math.min(100, p.hp))
      : 100;

    return (
      <div key={p.id} className="relative flex flex-col items-center">
        <div
          className={`relative h-[34px] w-[34px] overflow-hidden transition-opacity ${
            p.alive ? 'opacity-100' : 'opacity-28'
          }`}
          style={{
            background: p.alive
              ? 'rgba(12, 18, 24, 0.28)'
              : 'rgba(10, 14, 20, 0.25)',
            boxShadow:
              p.alive && ultReady
                ? 'inset 0 -2px 0 rgba(236, 232, 161, 0.92)'
                : undefined,
          }}
        >
          <OfficialAgentImg
            agentId={p.agentId}
            variant="display"
            alt={ag.nameJa}
            flipX={shouldFlipAgentIconTowardCenter(p.agentId, isAllySide ? 'left' : 'right')}
            className={`h-full w-full object-contain object-bottom val-icon-shadow ${
              p.alive ? '' : 'grayscale brightness-50'
            }`}
          />
          {!p.alive && (
            <div className="absolute inset-0 flex items-center justify-center font-valorant text-lg font-bold text-white/60 val-text-shadow">
              ×
            </div>
          )}
          {/* Subtle Thin HP Line Along Bottom Edge */}
          {p.alive && (
            <div className="absolute bottom-0 left-0 right-0 h-[2px] bg-black/45">
              <div
                className={isAllySide ? 'h-full bg-[#65E8CB]' : 'h-full bg-[#FF6B74]'}
                style={{ width: `${hpPct}%` }}
              />
            </div>
          )}
        </div>
        {isCarrier && (
          <div className="mt-0.5 flex items-center justify-center text-[#ECE8A1] val-icon-shadow">
            <SpikeIconSvg className="h-3.5 w-3.5" />
          </div>
        )}
      </div>
    );
  };

  const hudOpacity = settings?.hudOpacity ?? 1;
  const hudScale = settings?.hudScale ?? 1;
  const showCombatReport = settings?.showCombatReport !== false;

  return (
    <>
      {showPointerLockPrompt && !hud.pointerLocked && (
        <div
          className="fixed inset-0 z-[19] flex cursor-crosshair items-center justify-center"
          onMouseDown={(e) => {
            e.preventDefault();
            onRequestLock();
          }}
        >
          <div className="pointer-events-none mt-28 flex items-center gap-2.5 border border-[#ff4655]/75 bg-[#0b121c]/88 px-4 py-2 text-xs font-bold tracking-wider text-[#ece8e1] shadow-[0_8px_28px_rgba(0,0,0,0.65)]">
            <span className="h-2 w-2 bg-[#ff4655]" />
            <span>画面をクリック または WASD キーで視点操作を開始</span>
          </div>
        </div>
      )}
      {showPlayerHud && hud.blindFlash > 0 && (
        <div className="pointer-events-none fixed inset-0 z-[21] overflow-hidden">
          <ValorantFlashScreenOverlay
            blindFlash={hud.blindFlash}
            agentId={hud.blindFlashAgentId}
            mode={settings?.flashScreenMode ?? 'full'}
          />
        </div>
      )}
      <div
        className="pointer-events-none fixed inset-0 z-20 overflow-hidden"
        style={{ opacity: Math.max(0.7, Math.min(1, hudOpacity)) }}
      >
        {/* Screen Flashes & Ability Fullscreen VFX */}
        {showPlayerHud && hud.damageFlash > 0 && (
          <div
            className="fixed inset-0"
            style={{
              background: `radial-gradient(circle, transparent 46%, rgba(255, 50, 68, ${
                hud.damageFlash * 0.56
              }) 100%)`,
            }}
          />
        )}
      {/* Task 1: 視界悪化 (Nearsight) — darkens everything beyond a 5m radius around the player */}
      {showPlayerHud && hud.nearsightActive && (
        <div
          className="fixed inset-0 transition-opacity duration-150"
          style={{
            background:
              'radial-gradient(circle at 50% 50%, transparent 14%, rgba(6, 8, 16, 0.88) 28%, rgba(2, 3, 8, 0.98) 48%)',
          }}
        />
      )}
      {showPlayerHud && hud.lowHpWarning && hud.playerAlive && (
        <div
          className="rp-low-hp-pulse fixed inset-0 pointer-events-none"
          style={{
            background:
              'radial-gradient(circle at 50% 50%, transparent 56%, rgba(255, 50, 68, 0.32) 100%)',
          }}
        />
      )}
      {showPlayerHud &&
        hud.playerAlive &&
        hud.damageIndicators &&
        hud.damageIndicators.length > 0 && (
          <div className="pointer-events-none fixed left-1/2 top-1/2 h-56 w-56 -translate-x-1/2 -translate-y-1/2">
            {hud.damageIndicators.map((ind) => (
              <div
                key={ind.id}
                className="rp-damage-arc absolute inset-0"
                style={{ transform: `rotate(${Math.round(ind.angleDeg)}deg)` }}
              >
                <svg viewBox="0 0 220 220" className="h-full w-full">
                  <path
                    d="M 86 18 Q 110 8 134 18 L 128 32 Q 110 24 92 32 Z"
                    fill="#FF4655"
                    opacity={Math.min(0.95, 0.45 + Math.min(1, ind.amount / 60) * 0.5)}
                  />
                </svg>
              </div>
            ))}
          </div>
        )}
      {showPlayerHud && hud.concussActive && (
        <div
          className="fixed inset-0 pointer-events-none"
          style={{
            background:
              'radial-gradient(circle at 50% 50%, transparent 45%, rgba(250, 204, 21, 0.24) 100%)',
          }}
        />
      )}
      {showPlayerHud && (hud.inSmokeIntensity ?? 0) > 0.04 && (
        <div
          className="fixed inset-0 transition-opacity duration-150"
          style={{
            opacity: Math.min(
              hud.inSmokeDense ? 0.86 : 0.34,
              hud.inSmokeIntensity ?? 0
            ),
            background: hud.inSmokeColorHex
              ? `radial-gradient(circle at 50% 50%, ${hud.inSmokeColorHex}66 0%, ${hud.inSmokeColorHex}aa 74%, ${hud.inSmokeColorHex}dd 100%)`
              : 'radial-gradient(circle at 50% 50%, rgba(56, 72, 88, 0.42) 0%, rgba(30, 42, 54, 0.65) 78%, rgba(20, 30, 40, 0.8) 100%)',
          }}
        />
      )}
      {showPlayerHud && (hud.dashSpeedEffect ?? 0) > 0.04 && (
        <div
          className="fixed inset-0 val-speedlines-anim"
          style={{
            opacity: Math.min(0.85, (hud.dashSpeedEffect ?? 0) * 0.9),
            background:
              'repeating-conic-gradient(from 0deg at 50% 50%, rgba(24,230,184,0.22) 0deg 1.2deg, transparent 1.2deg 9deg), radial-gradient(circle at 50% 50%, transparent 56%, rgba(24,230,184,0.28) 100%)',
            maskImage: 'radial-gradient(circle at 50% 50%, transparent 46%, black 85%)',
            WebkitMaskImage: 'radial-gradient(circle at 50% 50%, transparent 46%, black 85%)',
          }}
        />
      )}
      {showPlayerHud && hud.healFlash > 0 && (
        <div
          className="fixed inset-0"
          style={{
            background: `radial-gradient(circle, transparent 58%, rgba(24, 230, 184, ${
              hud.healFlash * 0.34
            }) 100%)`,
          }}
        />
      )}
      {showPlayerHud && hud.ultimateBanner && (() => {
        const ult = hud.ultimateBanner;
        const progress = Math.max(
          0,
          Math.min(1, ult.remainingSec / Math.max(0.1, ult.maxDurationSec))
        );
        const elapsed = ult.maxDurationSec - ult.remainingSec;
        const fadeIn = Math.min(1, elapsed / 0.18);
        const fadeOut = Math.min(1, ult.remainingSec / 0.55);
        const alpha = Math.max(0, Math.min(1, fadeIn * fadeOut));
        const edgeAlpha = Math.min(0.32, alpha * (0.14 + progress * 0.2));
        const accent = ult.isAlly ? ult.accentHex || '#18E6B8' : '#FF4655';
        const secondary = ult.accentHex || '#F59E0B';
        return (
          <>
            {/* Screen-edge radiant ultimate surge (center 70%+ stays crystal clear for aiming) */}
            <div
              key={`ult-edge-${ult.id}`}
              className="pointer-events-none fixed inset-0"
              style={{
                opacity: edgeAlpha,
                background: `radial-gradient(ellipse at 50% 50%, transparent 68%, ${accent}33 88%, ${secondary}66 100%)`,
                boxShadow: `inset 0 0 56px ${accent}55`,
              }}
            />
            {/* Upper-center tactical cut-in banner */}
            <div
              key={`ult-banner-${ult.id}`}
              className="pointer-events-none fixed left-1/2 top-[84px] z-30 -translate-x-1/2"
              style={{
                opacity: alpha,
                transform: `translate(-50%, ${Math.round((1 - fadeIn) * -14)}px) scale(${
                  0.96 + fadeIn * 0.04
                })`,
              }}
            >
              <div
                className="relative flex min-w-[360px] max-w-[520px] items-center gap-3.5 overflow-hidden px-5 py-2.5 shadow-2xl"
                style={{
                  background: `linear-gradient(105deg, rgba(10, 15, 25, 0.96) 0%, rgba(15, 23, 38, 0.94) 68%, ${accent}38 100%)`,
                  borderTop: `2px solid ${accent}`,
                  borderBottom: `1px solid ${accent}88`,
                  clipPath: 'polygon(14px 0, 100% 0, calc(100% - 14px) 100%, 0 100%)',
                }}
              >
                {/* Left high-contrast accent bar */}
                <div
                  className="h-11 w-1.5 shrink-0"
                  style={{
                    background: `linear-gradient(180deg, #FFFFFF 0%, ${accent} 55%, ${secondary} 100%)`,
                  }}
                />
                {/* Agent icon */}
                <div
                  className="relative h-12 w-12 shrink-0 overflow-hidden border bg-[#0b1019]"
                  style={{ borderColor: `${accent}cc` }}
                >
                  <OfficialAgentImg
                    agentId={ult.agentId}
                    alt={ult.agentNameJa}
                    className="h-full w-full object-cover object-top"
                  />
                </div>
                {/* Text callout */}
                <div className="min-w-0 flex-1 pr-2">
                  <div className="flex items-center gap-2 text-[10px] font-black tracking-[0.22em]">
                    <span style={{ color: accent }}>
                      {ult.isLocal
                        ? 'ULTIMATE // 必殺技発動'
                        : ult.isAlly
                        ? 'ALLY ULTIMATE // 味方必殺技'
                        : 'ENEMY ULTIMATE // 敵必殺技警戒'}
                    </span>
                    <span className="truncate font-mono text-[10px] text-[#ECE8E1]/70">
                      {ult.agentNameJa} ({ult.casterName})
                    </span>
                  </div>
                  <div className="truncate text-[22px] font-black leading-tight tracking-[0.06em] text-[#FFFFFF] val-text-shadow">
                    {ult.abilityNameJa}
                  </div>
                  <div className="truncate font-mono text-[10px] font-semibold tracking-[0.24em] text-[#ECE8E1]/65">
                    {ult.abilityNameEn}
                  </div>
                </div>
                {/* Duration progress gauge along bottom edge */}
                <div className="absolute bottom-0 left-0 right-0 h-[3px] bg-white/10">
                  <div
                    className="h-full"
                    style={{
                      width: `${Math.round(progress * 100)}%`,
                      background: `linear-gradient(90deg, ${secondary} 0%, ${accent} 70%, #FFFFFF 100%)`,
                    }}
                  />
                </div>
              </div>
            </div>
          </>
        );
      })()}

      {/* Operator / Marshal / Outlaw / Tour De Force Sniper Scope Overlay */}
      {showPlayerHud && hud.isScoped && hud.playerAlive && (
        <div className="fixed inset-0 flex items-center justify-center">
          <div
            className="h-full w-full"
            style={{
              background:
                'radial-gradient(circle at center, transparent 34%, rgba(5, 8, 15, 0.96) 36%)',
            }}
          />
          <ValorantSniperReticle
            crosshair={
              settings?.useSeparateSniperCrosshair && settings?.sniperCrosshair
                ? settings.sniperCrosshair
                : {
                    ...crosshair,
                    color: crosshair.color || '#FF4655',
                    centerDot: true,
                    centerDotSize: Math.max(2, crosshair.centerDotSize ?? 2),
                    centerDotOpacity: crosshair.centerDotOpacity ?? 1,
                  }
            }
          />
          <div className="fixed left-1/2 top-[60%] -translate-x-1/2 font-mono-tabular text-[11px] font-bold tracking-[0.22em] text-[#ECE8E1]/75 val-text-shadow">
            {(hud.scopeZoomLevel || 2.5).toFixed(1)}X
          </div>
        </div>
      )}

      {/* Chamber Headhunter (Q) 1.5x Golden Holographic Reflex Sight (ADS) */}
      {showPlayerHud &&
        hud.playerAlive &&
        hud.isAds &&
        !hud.isScoped &&
        hud.sentinelHudState?.chamberWeaponEquipped === 'headhunter' && (
          <div className="pointer-events-none fixed inset-0 flex items-center justify-center">
            {/* Subtle peripheral optical focus vignette */}
            <div
              className="fixed inset-0"
              style={{
                background:
                  'radial-gradient(circle at center, rgba(250, 204, 21, 0.035) 0%, transparent 24%, rgba(8, 10, 16, 0.24) 72%, rgba(5, 7, 12, 0.42) 100%)',
              }}
            />
            <svg
              viewBox="0 0 280 280"
              className="h-[252px] w-[252px] drop-shadow-[0_0_10px_rgba(250,204,21,0.45)]"
              aria-hidden="true"
            >
              {/* Outer faceted octagonal gold reflex frame */}
              <polygon
                points="82,22 198,22 258,82 258,198 198,258 82,258 22,198 22,82"
                fill="rgba(254, 243, 199, 0.035)"
                stroke="rgba(255, 224, 130, 0.42)"
                strokeWidth="1.25"
              />
              {/* Four sculpted beveled champagne-gold corner brackets */}
              <path
                d="M 52 94 L 52 68 L 68 52 L 94 52"
                fill="none"
                stroke="#FFE48A"
                strokeWidth="2.2"
                strokeLinecap="square"
              />
              <path
                d="M 186 52 L 212 52 L 228 68 L 228 94"
                fill="none"
                stroke="#FFE48A"
                strokeWidth="2.2"
                strokeLinecap="square"
              />
              <path
                d="M 228 186 L 228 212 L 212 228 L 186 228"
                fill="none"
                stroke="#FFE48A"
                strokeWidth="2.2"
                strokeLinecap="square"
              />
              <path
                d="M 94 228 L 68 228 L 52 212 L 52 186"
                fill="none"
                stroke="#FFE48A"
                strokeWidth="2.2"
                strokeLinecap="square"
              />
              {/* Precision inner holographic diamond-octagonal aperture */}
              <polygon
                points="126,112 154,112 168,126 168,154 154,168 126,168 112,154 112,126"
                fill="none"
                stroke="rgba(253, 224, 71, 0.58)"
                strokeWidth="1.1"
              />
              {/* Fine horizontal & vertical gold stadia ticks */}
              <line x1="76" y1="140" x2="104" y2="140" stroke="#FDE047" strokeWidth="1.35" opacity="0.82" />
              <line x1="176" y1="140" x2="204" y2="140" stroke="#FDE047" strokeWidth="1.35" opacity="0.82" />
              <line x1="140" y1="78" x2="140" y2="102" stroke="#FDE047" strokeWidth="1.2" opacity="0.65" />
              <line x1="140" y1="178" x2="140" y2="204" stroke="#FDE047" strokeWidth="1.35" opacity="0.82" />
              {/* Center glowing holographic precision dot */}
              <circle cx="140" cy="140" r="2.2" fill="#FEF08A" />
            </svg>
            <div className="fixed left-1/2 top-[calc(50%+144px)] -translate-x-1/2 font-mono-tabular text-[10px] font-bold tracking-[0.26em] text-[#FFE48A]/85 val-text-shadow">
              HEADHUNTER · 1.5X
            </div>
          </div>
        )}

      {/* Top-Left: Frameless Circular Tactical Radar + Subtle Ping Callouts */}
      <div className="fixed left-4 top-3 flex flex-col gap-1.5">
        <Minimap
          hud={hud}
          pings={hud.pings}
          jammed={hud.minimapJammed}
          sizePx={
            hud.mode === 'practice'
              ? Math.min(168, settings?.minimapSize ?? 168)
              : (settings?.minimapSize ?? 212)
          }
          zoom={settings?.minimapZoom ?? 1}
          rotate={Boolean(settings?.minimapRotate)}
          keepCentered={settings?.minimapKeepCentered !== false}
          showVisionCones={settings?.minimapVisionCones !== false}
          showCallouts={settings?.minimapShowCallouts !== false}
          scale={hudScale}
        />
        {hud.pings && hud.pings.length > 0 && (
          <div className="flex max-w-[220px] flex-col gap-0.5 pl-1">
            {hud.pings.slice(-2).map((p) => {
              const meta = PING_OPTIONS.find((o) => o.type === p.type) || PING_OPTIONS[1];
              return (
                <div
                  key={p.id}
                  className="flex items-center justify-between px-1.5 py-0.5 text-[10px] val-text-shadow"
                  style={{
                    background: 'linear-gradient(90deg, rgba(12,20,28,0.45) 0%, transparent 100%)',
                    borderLeft: `2px solid ${meta.color}`,
                  }}
                >
                  <span className="truncate font-bold" style={{ color: meta.color }}>
                    {meta.short} {meta.label}
                  </span>
                  <span className="ml-2 shrink-0 text-[9px] text-white/70">{p.senderName}</span>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Practice Range Live HUD + F2 Drawer */}
      {hud.mode === 'practice' && hud.practiceStats && hud.practiceConfig && (
        <PracticeHud
          stats={hud.practiceStats}
          config={hud.practiceConfig}
          currentWeapon={hud.currentWeapon}
          movementErrorDeg={hud.movementErrorDeg ?? 0}
          speedRatio={hud.speedRatio ?? 0}
          counterStrafeState={hud.counterStrafeState ?? 'ok'}
          drawerOpen={practiceDrawerOpen}
          onToggleDrawer={() => onTogglePracticeDrawer?.()}
          onUpdateConfig={(p) => onUpdatePracticeConfig?.(p)}
          onResetSession={() => onResetPractice?.()}
          onSelectWeapon={(w) => onSelectPracticeWeapon?.(w)}
          onClearDecals={() => onClearPracticeDecals?.()}
          headLevelGuideLines={Boolean(settings?.headLevelGuideLines)}
          groundGridOverlay={Boolean(settings?.groundGridOverlay)}
          hitFlashEnabled={settings?.hitFlashEnabled !== false}
          deathMarkerEnabled={settings?.deathMarkerEnabled !== false}
          weaponTracersEnabled={settings?.weaponTracersEnabled !== false}
          bulletImpactStyle={settings?.bulletImpactStyle ?? 'default'}
          bulletImpactScale={settings?.bulletImpactScale ?? 1.0}
          bulletImpactDuration={settings?.bulletImpactDuration ?? 12}
          hitEffectMode={settings?.hitEffectMode ?? 'blood'}
          onToggleHeadLevelGuideLines={(next) =>
            onUpdateSettings?.({ headLevelGuideLines: next })
          }
          onToggleGroundGridOverlay={(next) =>
            onUpdateSettings?.({ groundGridOverlay: next })
          }
          onToggleHitFlash={(next) =>
            onUpdateSettings?.({ hitFlashEnabled: next })
          }
          onToggleDeathMarker={(next) =>
            onUpdateSettings?.({ deathMarkerEnabled: next })
          }
          onToggleWeaponTracers={(next) =>
            onUpdateSettings?.({ weaponTracersEnabled: next })
          }
          onChangeBulletImpactStyle={(next) =>
            onUpdateSettings?.({ bulletImpactStyle: next })
          }
          onChangeBulletImpactScale={(next) =>
            onUpdateSettings?.({ bulletImpactScale: next })
          }
          onChangeBulletImpactDuration={(next) =>
            onUpdateSettings?.({ bulletImpactDuration: next })
          }
          onChangeHitEffectMode={(next) =>
            onUpdateSettings?.({ hitEffectMode: next })
          }
        />
      )}

      {/* Top-Center: Reference-Matched Tapered Translucent Teal/Coral Wings + Crisp White Scores + Crimson Spike Diamond / Timer */}
      {hud.mode !== 'practice' && (
      <div className="fixed left-1/2 top-2 -translate-x-1/2">
        {hud.mode === 'deathmatch' ? (
          <div
            className="flex items-center gap-6 px-6 py-1.5 val-text-shadow"
            style={{
              background: 'linear-gradient(90deg, transparent, rgba(16,28,38,0.52), transparent)',
            }}
          >
            <div className="font-valorant text-xs font-bold tracking-[0.2em] text-white/80">
              DEATHMATCH · {mapDef.codename}
            </div>
            <div className="font-valorant text-3xl font-bold leading-none text-[#18E6B8] tabular-nums">
              {hud.myRole === 'spectator'
                ? '観戦中'
                : `${hud.deathmatchKills} / ${hud.deathmatchTarget}`}
            </div>
          </div>
        ) : (
          <div className="relative flex flex-col items-center">
            <div className="flex items-start gap-2">
              {/* Left Tapered Wing: Ally Portraits + Crisp White Score */}
              <div
                className="flex h-[38px] items-center justify-end gap-3 pl-6 pr-3.5"
                style={{
                  minWidth: '238px',
                  background:
                    'linear-gradient(270deg, rgba(18, 28, 36, 0.56) 0%, rgba(28, 66, 60, 0.36) 58%, rgba(44, 112, 96, 0.24) 100%)',
                  clipPath: 'polygon(14px 0, 100% 0, 100% 100%, 14px 100%, 0 50%)',
                  borderTop: '1px solid rgba(128, 232, 206, 0.24)',
                  borderBottom: '1px solid rgba(255, 255, 255, 0.12)',
                }}
              >
                <div className="hidden items-center gap-1 sm:flex">
                  {leftRoster.slice(0, 5).map((p) => renderPortraitTile(p, true))}
                </div>
                <span className="min-w-[24px] text-center font-valorant text-[26px] font-bold leading-none text-white tabular-nums val-text-shadow">
                  {leftScore}
                </span>
              </div>

              {/* Center Emblem: Crimson Double-Triangle Planted Spike Shield OR Clean Round Timer + Delicate Geometric V-Chevron */}
              <div className="relative flex flex-col items-center -mt-0.5">
                {hud.spikeState === 'planted' ? (
                  <div
                    className="relative flex h-[48px] w-[54px] flex-col items-center justify-center"
                    title={`Spike Fuse: ${hud.spikeFuseRemaining.toFixed(1)}s`}
                  >
                    <svg
                      viewBox="0 0 64 58"
                      className="h-full w-full drop-shadow-[0_0_10px_rgba(255,58,72,0.68)]"
                    >
                      <polygon
                        points="32,55 4,7 60,7"
                        fill="rgba(225, 42, 54, 0.88)"
                        stroke="#ff5c6a"
                        strokeWidth="2"
                      />
                      <polygon
                        points="32,48 11,11 53,11"
                        fill="none"
                        stroke="rgba(255,255,255,0.85)"
                        strokeWidth="1.6"
                      />
                      {/* Inner White Spike Core Emblem */}
                      <circle
                        cx="32"
                        cy="25"
                        r="8.5"
                        fill="none"
                        stroke="#ffffff"
                        strokeWidth="2.2"
                      />
                      <circle cx="32" cy="25" r="3.4" fill="#ffffff" className="animate-pulse" />
                      <line x1="32" y1="13" x2="32" y2="17" stroke="#ffffff" strokeWidth="2" />
                      <line x1="21" y1="31" x2="25" y2="28" stroke="#ffffff" strokeWidth="2" />
                      <line x1="43" y1="31" x2="39" y2="28" stroke="#ffffff" strokeWidth="2" />
                    </svg>
                  </div>
                ) : (
                  <div
                    className="val-trapezoid-timer flex h-[38px] min-w-[78px] items-center justify-center px-4 val-text-shadow"
                    style={{
                      backgroundColor: 'rgba(14, 22, 30, 0.68)',
                      borderTop: '1px solid rgba(255, 255, 255, 0.22)',
                    }}
                  >
                    <span
                      className={`font-valorant text-[24px] font-bold leading-none tracking-[0.04em] tabular-nums ${
                        hud.phaseTimer < 15 && hud.phase === 'combat'
                          ? 'text-[#FF4655]'
                          : 'text-white'
                      }`}
                    >
                      {formatTimer(hud.phaseTimer, hud.phase === 'combat')}
                    </span>
                  </div>
                )}

                {/* Delicate White Geometric V-Chevron Frame Directly Below Center Emblem */}
                <svg
                  width="86"
                  height="16"
                  viewBox="0 0 86 16"
                  className="-mt-1 pointer-events-none opacity-65"
                >
                  <polyline
                    points="6,2 43,14 80,2"
                    fill="none"
                    stroke="rgba(255,255,255,0.72)"
                    strokeWidth="1.1"
                  />
                  <polygon points="43,7 45.5,9.5 43,12 40.5,9.5" fill="rgba(255,255,255,0.85)" />
                </svg>
                {hud.phase === 'buy' && (
                  <span className="-mt-0.5 font-mono text-[9px] font-bold tracking-[0.22em] text-[#ECE8A1] val-text-shadow">
                    {resolvedQueue === 'competitive' ? 'COMPETITIVE · BUY' : 'BUY PHASE'}
                  </span>
                )}
              </div>

              {/* Right Tapered Wing: Crisp White Score + Enemy Portraits */}
              <div
                className="flex h-[38px] items-center justify-start gap-3 pl-3.5 pr-6"
                style={{
                  minWidth: '238px',
                  background:
                    'linear-gradient(90deg, rgba(24, 22, 30, 0.56) 0%, rgba(112, 42, 50, 0.36) 58%, rgba(176, 58, 66, 0.26) 100%)',
                  clipPath: 'polygon(0 0, calc(100% - 14px) 0, 100% 50%, calc(100% - 14px) 100%, 0 100%)',
                  borderTop: '1px solid rgba(255, 118, 128, 0.24)',
                  borderBottom: '1px solid rgba(255, 255, 255, 0.12)',
                }}
              >
                <span className="min-w-[24px] text-center font-valorant text-[26px] font-bold leading-none text-white tabular-nums val-text-shadow">
                  {rightScore}
                </span>
                <div className="hidden items-center gap-1 sm:flex">
                  {rightRoster.slice(0, 5).map((p) => renderPortraitTile(p, false))}
                </div>
              </div>
            </div>
            {settings?.colorblindLabels && (
              <div className="mt-0.5 flex items-center gap-6 font-mono text-[9px] font-black tracking-[0.2em] val-text-shadow">
                <span className="text-[#18E6B8]">
                  ALLY · {myTeam === 'attackers' ? 'ATK' : 'DEF'}
                </span>
                <span className="text-[#FF4655]">
                  ENEMY · {enemyTeam === 'attackers' ? 'ATK' : 'DEF'}
                </span>
              </div>
            )}
          </div>
        )}
      </div>
      )}

      {/* Top-Right: Reference-Matched Diagonal-Split Translucent Teal/Coral Kill Feed Banners */}
      <div className="fixed right-3 top-12 flex flex-col items-end gap-1">
        {hud.killFeed
          .filter((entry) => Date.now() - entry.timestamp < 4500)
          .map((entry) => {
          const killerIsAlly =
            hud.myRole === 'spectator'
              ? entry.killerTeam === 'attackers'
              : entry.killerTeam === hud.playerTeam;
          const victimIsAlly =
            hud.myRole === 'spectator'
              ? entry.victimTeam === 'attackers'
              : entry.victimTeam === hud.playerTeam;
          const leftBg = killerIsAlly ? 'rgba(66, 154, 134, 0.84)' : 'rgba(205, 74, 72, 0.84)';
          const rightBg = victimIsAlly ? 'rgba(66, 154, 134, 0.84)' : 'rgba(205, 74, 72, 0.84)';
          const isSelfKill = entry.killerName === 'YOU';
          const killerAgent = findAgentByName(entry.killerName);
          const victimAgent = findAgentByName(entry.victimName);

          return (
            <div
              key={entry.id}
              className="val-killfeed-enter flex h-[26px] items-center gap-1.5 pr-1 pl-0.5 text-[11px] val-text-shadow"
              style={{
                background: `linear-gradient(112deg, ${leftBg} 0%, ${leftBg} 51%, ${rightBg} 53%, ${rightBg} 100%)`,
                border: isSelfKill ? '1px solid rgba(231, 236, 119, 0.88)' : '1px solid rgba(255,255,255,0.14)',
              }}
            >
              <OfficialAgentImg
                agentId={killerAgent}
                variant="display"
                alt={entry.killerName}
                flipX={shouldFlipAgentIconTowardCenter(killerAgent, 'left')}
                className="h-6 w-6 bg-black/25 object-contain object-bottom val-icon-shadow"
              />
              <span className="font-sans text-[11px] font-semibold tracking-wide text-white">
                {entry.killerName}
              </span>
              {entry.assisterName && (
                <span className="font-mono text-[9px] font-bold text-[#ECE8A1]">
                  +{entry.assisterName}
                </span>
              )}
              {entry.isFirstBlood && (
                <span className="bg-[#ECE8A1]/20 px-1 py-0.5 font-mono text-[8px] font-black tracking-wider text-[#ECE8A1]">
                  FB
                </span>
              )}

              <span className="flex items-center gap-1 px-2">
                {entry.weaponId === 'ability' ? (
                  <span className="bg-black/35 px-1.5 py-0.5 font-mono text-[9px] font-bold text-[#65E8CB]">
                    {entry.abilityName || 'ABILITY'}
                  </span>
                ) : entry.weaponId === 'spike' ? (
                  <SpikeIconSvg className="h-3.5 w-3.5 text-[#ECE8A1]" />
                ) : (
                  <OfficialWeaponIcon
                    weaponId={entry.weaponId}
                    variant="killStream"
                    invertToWhite
                    className="h-3.5 w-auto max-w-[50px] text-white val-icon-shadow"
                  />
                )}
                {entry.headshot && (
                  <svg
                    width="12"
                    height="12"
                    viewBox="0 0 16 16"
                    className="text-white val-icon-shadow"
                  >
                    <circle cx="8" cy="8" r="4.5" fill="none" stroke="currentColor" strokeWidth="1.4" />
                    <line x1="8" y1="1" x2="8" y2="4.5" stroke="currentColor" strokeWidth="1.4" />
                    <line x1="8" y1="11.5" x2="8" y2="15" stroke="currentColor" strokeWidth="1.4" />
                    <line x1="1" y1="8" x2="4.5" y2="8" stroke="currentColor" strokeWidth="1.4" />
                    <line x1="11.5" y1="8" x2="15" y2="8" stroke="currentColor" strokeWidth="1.4" />
                  </svg>
                )}
              </span>

              <span className="font-sans text-[11px] font-semibold tracking-wide text-white">
                {entry.victimName}
              </span>
              <OfficialAgentImg
                agentId={victimAgent}
                variant="display"
                alt={entry.victimName}
                flipX={shouldFlipAgentIconTowardCenter(victimAgent, 'right')}
                className="h-6 w-6 bg-black/25 object-contain object-bottom val-icon-shadow"
              />
            </div>
          );
        })}
      </div>

      {/* Center Authentic VALORANT Crosshair + AimPro Counter-Strafe Precision Ticks (or Cypher Trapwire Placement Indicator) */}
      {showPlayerHud && hud.playerAlive && !hud.isScoped && hud.armedAbility?.abilityId === 'cypher_c' ? (
        (() => {
          const canPlace = Boolean(hud.sentinelHudState?.cypherTrapwirePlacementValid);
          const stroke = canPlace ? '#38bdf8' : '#ef4444';
          const glow = canPlace ? 'rgba(56, 189, 248, 0.55)' : 'rgba(239, 68, 68, 0.55)';
          return (
            <div className="pointer-events-none fixed left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 flex flex-col items-center">
              <svg
                width="68"
                height="34"
                viewBox="0 0 68 34"
                style={{ filter: `drop-shadow(0 0 6px ${glow})` }}
                aria-hidden="true"
              >
                {/* Left wall anchor node */}
                <circle cx="10" cy="17" r="4.2" fill="none" stroke={stroke} strokeWidth="2" />
                <circle cx="10" cy="17" r="1.6" fill={stroke} />
                {/* Wire line indicator */}
                <line
                  x1="15"
                  y1="17"
                  x2="53"
                  y2="17"
                  stroke={stroke}
                  strokeWidth="1.8"
                  strokeDasharray={canPlace ? undefined : '4 3'}
                />
                {/* Center reticle diamond */}
                <polygon
                  points="34,11 39,17 34,23 29,17"
                  fill="none"
                  stroke={stroke}
                  strokeWidth="1.6"
                />
                <circle cx="34" cy="17" r="1.5" fill={stroke} />
                {/* Right wall anchor node */}
                <circle cx="58" cy="17" r="4.2" fill="none" stroke={stroke} strokeWidth="2" />
                <circle cx="58" cy="17" r="1.6" fill={stroke} />
              </svg>
              <div
                className="mt-1 font-mono-tabular text-[10px] font-bold tracking-[0.18em] val-text-shadow"
                style={{ color: stroke }}
              >
                {canPlace ? '設置可能 [左クリック]' : '設置不可'}
              </div>
            </div>
          );
        })()
      ) : ((showPlayerHud && hud.playerAlive && !hud.isScoped) ||
        (hud.spectating && hud.spectateCameraMode === 'pov' && hud.spectateTargetId)) && (
        <div className="fixed left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2">
          {(() => {
            const activeCrosshair =
              hud.isAds && settings?.useSeparateAdsCrosshair && settings?.adsCrosshair
                ? settings.adsCrosshair
                : crosshair;
            const showMoveErrorTicks = Boolean(
              activeCrosshair.movementError ?? activeCrosshair.dynamic
            );
            return (
              <>
                <ValorantCrosshairRenderer
                  crosshair={activeCrosshair}
                  movementErrorPx={showPlayerHud ? (hud.movementErrorPx ?? 0) : 0}
                  firingErrorPx={showPlayerHud ? (hud.firingErrorPx ?? 0) : 0}
                />

                {showPlayerHud && hud.currentWeapon !== 'knife' && showMoveErrorTicks && (() => {
                  const moveErr = hud.movementErrorDeg ?? 0;
                  const csState = hud.counterStrafeState ?? 'ok';
                  const isOk = csState === 'ok' && moveErr <= 0.08;
                  const offsetPx = 15 + Math.min(34, moveErr * 6.5);
                  const tickTone = isOk ? 'is-ok' : 'is-off';
                  return (
                    <div className="al-preaim-overlay" aria-hidden="true">
                      <div className="al-preaim-ticks">
                        <span
                          className={`al-preaim-tick is-left ${tickTone}`}
                          style={{ transform: `translateX(${-offsetPx.toFixed(1)}px)` }}
                        />
                        <span
                          className={`al-preaim-tick is-right ${tickTone}`}
                          style={{ transform: `translateX(${offsetPx.toFixed(1)}px)` }}
                        />
                      </div>
                      {hud.mode === 'practice' && !isOk && (
                        <span
                          className="al-preaim-label"
                          style={{ color: 'var(--al-preaim-amber)' }}
                        >
                          {csState === 'air' ? 'AIR' : csState === 'decel' ? 'COUNTER' : 'MOVE'}{' '}
                          {moveErr.toFixed(1)}°
                        </span>
                      )}
                    </div>
                  );
                })()}
              </>
            );
          })()}

          {showPlayerHud && hud.hitmarker !== 'none' && (
            <svg
              width="36"
              height="36"
              viewBox="0 0 36 36"
              className="fixed left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2"
            >
              <g
                stroke={
                  hud.hitmarker === 'kill' || hud.hitmarker === 'head' ? '#FF4655' : '#ECE8E1'
                }
                strokeWidth={hud.hitmarker === 'kill' ? '3' : '2'}
              >
                <line x1="6" y1="6" x2="13" y2="13" />
                <line x1="30" y1="6" x2="23" y2="13" />
                <line x1="6" y1="30" x2="13" y2="23" />
                <line x1="30" y1="30" x2="23" y2="23" />
              </g>
            </svg>
          )}
        </div>
      )}

      {/* Action Prompts (Plant / Defuse / Reload / Recon / Overclock) */}
      {showPlayerHud && (
        <div className="fixed bottom-32 left-1/2 flex -translate-x-1/2 flex-col items-center gap-2">
          {hud.actionLabel && (
            <div
              className="w-64 border border-white/25 p-2.5 text-center"
              style={{ backgroundColor: 'rgba(13, 21, 31, 0.92)' }}
            >
              <div className="text-xs font-bold text-[#ece8e1]">{hud.actionLabel}</div>
              <div className="relative mt-1.5 h-2 w-full bg-white/10">
                <div
                  className="h-full bg-[#ff4655]"
                  style={{ width: `${Math.round(hud.actionProgress * 100)}%` }}
                />
                {hud.actionLabel.includes('解除') && (
                  <div className="absolute bottom-0 left-1/2 top-0 w-[2px] -translate-x-1/2 bg-white" />
                )}
              </div>
            </div>
          )}

          {!hud.actionLabel && hud.canPlant && (
            <div
              className="border border-[#ff4655] px-4 py-1.5 text-xs font-bold text-[#ece8e1]"
              style={{ backgroundColor: 'rgba(13, 21, 31, 0.9)' }}
            >
              [{formatKeyCode(kb.equipSpike, true)}] 長押しでスパイクを設置
            </div>
          )}

          {!hud.actionLabel && hud.canDefuse && (
            <div
              className="border border-[#4fd1c5] px-4 py-1.5 text-xs font-bold text-[#ece8e1]"
              style={{ backgroundColor: 'rgba(13, 21, 31, 0.9)' }}
            >
              [{formatKeyCode(kb.equipSpike, true)}] 長押しでスパイクを解除 {hud.spikeHalfDefused ? '(ハーフ済 · 残り3.5s)' : ''}
            </div>
          )}

          {hud.isReloading && (
            <div
              className="w-44 border border-white/20 px-3 py-1.5 text-center"
              style={{ backgroundColor: 'rgba(13, 21, 31, 0.9)' }}
            >
              <div className="text-[11px] font-semibold text-[#cbd5e1]">リロード中...</div>
              <div className="mt-1 h-1 w-full bg-white/15">
                <div
                  className="h-full bg-[#65e8cb]"
                  style={{ width: `${Math.round(hud.reloadProgress * 100)}%` }}
                />
              </div>
            </div>
          )}

          {!hud.isReloading && hud.emptyMagWarning && hud.playerAlive && (
            <div
              className="border border-[#ff4655]/85 px-4 py-1 text-xs font-bold tracking-wider text-[#ff8a94]"
              style={{ backgroundColor: 'rgba(38, 10, 16, 0.9)' }}
            >
              [{formatKeyCode(kb.reload, true)}] 弾薬切れ — リロード
            </div>
          )}

          {!hud.actionLabel && hud.interactPrompt && hud.playerAlive && (
            <div
              className="flex items-center gap-2 border border-[#facc15]/85 px-4 py-1.5 text-xs font-bold text-[#fef08a]"
              style={{ backgroundColor: 'rgba(13, 21, 31, 0.92)' }}
            >
              <span className="border border-[#facc15] bg-[#facc15]/20 px-1.5 py-0.5 font-mono text-[10px] font-black text-[#fde047]">
                {formatKeyCode(kb.interact, true)}
              </span>
              <span>{hud.interactPrompt}</span>
            </div>
          )}

          {!hud.actionLabel && hud.nearbyDroppedWeapon && hud.playerAlive && (
            <div
              key={hud.nearbyDroppedWeapon.id}
              className="rp-pickup-enter flex items-center gap-2.5 border border-[#18e6b8]/70 px-4 py-1.5 text-xs font-bold text-[#ece8e1]"
              style={{ backgroundColor: 'rgba(10, 20, 30, 0.92)' }}
            >
              <span className="border border-[#18e6b8] bg-[#18e6b8]/20 px-1.5 py-0.5 font-mono text-[10px] font-black text-[#18e6b8]">
                F
              </span>
              <OfficialWeaponIcon
                weaponId={hud.nearbyDroppedWeapon.weaponId}
                variant="display"
                invertToWhite
                className="h-4 w-auto max-w-[68px] text-white"
              />
              <span>
                {WEAPONS[hud.nearbyDroppedWeapon.weaponId]?.name || hud.nearbyDroppedWeapon.weaponId} を拾う
              </span>
              <span className="font-mono text-[10px] text-[#9fb2c5] tabular-nums">
                ({hud.nearbyDroppedWeapon.ammoInMag}/{hud.nearbyDroppedWeapon.ammoReserve})
              </span>
            </div>
          )}

          {hud.reconActive && (
            <div
              className="border border-amber-400/80 px-3 py-1 text-xs font-bold text-amber-300"
              style={{ backgroundColor: 'rgba(13, 21, 31, 0.88)' }}
            >
              ソナー探知中 — 敵シルエット可視化
            </div>
          )}

          {hud.overclockActive && (
            <div
              className="border border-rose-400/80 px-3 py-1 text-xs font-bold text-rose-300"
              style={{ backgroundColor: 'rgba(13, 21, 31, 0.88)' }}
            >
              ULTIMATE OVERCLOCK — 連射・機動・リロード強化中
            </div>
          )}

          {hud.supportBuffActive && (
            <div
              className="border border-emerald-400/80 px-3 py-1 text-xs font-bold text-emerald-300"
              style={{ backgroundColor: 'rgba(13, 21, 31, 0.9)' }}
            >
              HAPPY CAMPUS — 連射・リロード・移動速度強化 + デバフ無効
            </div>
          )}

          {hud.disarmedToMelee && (
            <div
              className="border border-[#ff4655] px-3 py-1 text-xs font-bold text-[#ff9aa2]"
              style={{ backgroundColor: 'rgba(42, 12, 18, 0.92)' }}
            >
              T-POSE 強制武装解除 — 近接武器のみ使用可能
            </div>
          )}

          {hud.vulnerableActive && (
            <div
              className="border border-amber-400 px-3 py-1 text-xs font-bold text-amber-300"
              style={{ backgroundColor: 'rgba(30, 20, 10, 0.9)' }}
            >
              弱体化 (VULNERABLE) — 受けるダメージ2倍
            </div>
          )}

          {hud.nearsightActive && (
            <div
              className="border border-indigo-400 px-3 py-1 text-xs font-bold text-indigo-200"
              style={{ backgroundColor: 'rgba(15, 12, 32, 0.92)' }}
            >
              視界悪化 (NEARSIGHT) — 周囲5m以外の視界遮断
            </div>
          )}

          {hud.concussActive && (
            <div
              className="border border-yellow-400 px-3 py-1 text-xs font-bold text-yellow-200"
              style={{ backgroundColor: 'rgba(32, 26, 10, 0.92)' }}
            >
              痺れ (CONCUSS) — 移動・連射速度50%低下 / 視界揺れ
            </div>
          )}

          {hud.slowActive && (
            <div
              className="border border-teal-400 px-3 py-1 text-xs font-bold text-teal-200"
              style={{ backgroundColor: 'rgba(10, 28, 30, 0.92)' }}
            >
              移動速度低下 (SLOW) — 移動-50% / ジャンプ高-70%
            </div>
          )}

          {hud.suppressActive && (
            <div
              className="border border-fuchsia-400 px-3 py-1 text-xs font-bold text-fuchsia-200"
              style={{ backgroundColor: 'rgba(30, 10, 34, 0.92)' }}
            >
              スキル封印 (SUPPRESSED) — 全スキル使用不可
            </div>
          )}

          {hud.levitateActive && (
            <div
              className="border border-pink-400 px-3 py-1 text-xs font-bold text-pink-200"
              style={{ backgroundColor: 'rgba(38, 10, 28, 0.94)' }}
            >
              浮遊拘束 (SUSPEND) — 移動・射撃・スキル封印
            </div>
          )}

          {hud.detainActive && !hud.levitateActive && (
            <div
              className="border border-red-500 px-3 py-1 text-xs font-bold text-red-200"
              style={{ backgroundColor: 'rgba(40, 10, 14, 0.94)' }}
            >
              拘束 (DETAINED) — 移動・射撃・スキル封印
            </div>
          )}

          {hud.hinderActive && (
            <div
              className="border border-cyan-400 px-3 py-1 text-xs font-bold text-cyan-200"
              style={{ backgroundColor: 'rgba(10, 24, 34, 0.92)' }}
            >
              行動妨害 (HINDER) — 移動・連射・リロード速度低下
            </div>
          )}

          {hud.abilityImmuneActive && (
            <div
              className="border border-violet-400 px-3 py-1 text-xs font-bold text-violet-200"
              style={{ backgroundColor: 'rgba(24, 12, 38, 0.92)' }}
            >
              エヴォリューション — 敵スキル無効 / 戦闘刺激 / 自動回復
            </div>
          )}

          {hud.harborCoveShieldReady && (
            <div
              className="border border-sky-400/80 px-3 py-1 text-xs font-bold text-sky-200"
              style={{ backgroundColor: 'rgba(10, 24, 36, 0.9)' }}
            >
              [E] 再発動でコーヴに防弾シールドを展開
            </div>
          )}

          {hud.deafenActive && (
            <div
              className="border border-slate-400 px-3 py-1 text-xs font-bold text-slate-200"
              style={{ backgroundColor: 'rgba(15, 20, 28, 0.92)' }}
            >
              聴覚奪取 (DEAFENED) — 周囲の環境音遮断
            </div>
          )}

          {(hud.decayAmount ?? 0) > 0 && (
            <div
              className="border border-purple-400 px-3 py-1 text-xs font-bold text-purple-200"
              style={{ backgroundColor: 'rgba(24, 12, 34, 0.92)' }}
            >
              衰弱 (DECAY) — 一時体力減少 -{hud.decayAmount} HP (時間経過で回復)
            </div>
          )}

          {settings?.audioVisualIndicators &&
            (hud.spikeState === 'planted' ||
              hud.lowHpWarning ||
              (hud.damageIndicators && hud.damageIndicators.length > 0)) && (
              <div
                className="border border-amber-300/75 px-3 py-1 font-mono text-[10px] font-bold tracking-wider text-amber-200"
                style={{ backgroundColor: 'rgba(12, 18, 28, 0.92)' }}
              >
                {hud.spikeState === 'planted'
                  ? `▲ SPIKE BEEP (${hud.spikeFuseRemaining.toFixed(1)}s)`
                  : hud.damageIndicators && hud.damageIndicators.length > 0
                  ? '● GUNFIRE / DAMAGE DETECTED'
                  : '♥ LOW HP HEARTBEAT'}
              </div>
            )}

          {hud.isoDuelActive && (
            <div
              className="border border-violet-400 px-4 py-1 text-xs font-bold text-violet-200"
              style={{ backgroundColor: 'rgba(28, 14, 48, 0.94)' }}
            >
              キルコントラクト — 1対1 異空間決闘中
            </div>
          )}

          {hud.playerAgent === 'viper' && (
            <div
              className="w-44 border border-emerald-400/50 px-3 py-1 text-center"
              style={{ backgroundColor: 'rgba(8, 26, 18, 0.88)' }}
            >
              <div className="flex items-center justify-between text-[10px] font-bold text-emerald-300">
                <span>TOXIN FUEL</span>
                <span>{hud.viperFuel ?? 100}%</span>
              </div>
              <div className="mt-1 h-1.5 w-full bg-black/50">
                <div
                  className="h-full bg-emerald-400 transition-all"
                  style={{ width: `${hud.viperFuel ?? 100}%` }}
                />
              </div>
            </div>
          )}

          {hud.playerAgent === 'hush' && (hud.hushTelekinesisCd ?? 0) > 0 && (
            <div className="border border-pink-400/60 bg-[#1e0c18]/90 px-3 py-1 font-mono text-[10px] font-bold text-pink-200 tabular-nums">
              TELEKINESIS [F] · CD {Math.ceil(hud.hushTelekinesisCd ?? 0)}s
            </div>
          )}

          {hud.playerAgent === 'hush' && hud.hushTelekinesisTargetLabel && (hud.hushTelekinesisCd ?? 0) <= 0 && (
            <div className="border border-pink-400 bg-[#2a0f22]/95 px-3.5 py-1 text-xs font-bold text-pink-200 shadow-lg">
              テレキネシス — {hud.hushTelekinesisTargetLabel}
            </div>
          )}

          {hud.armedAbility && (
            <div className="flex items-center gap-2.5 border border-cyan-400/85 bg-[#0b1522]/95 px-3.5 py-1.5 text-xs shadow-lg">
              <span className="border border-cyan-300/80 bg-cyan-400/20 px-1.5 py-0.5 font-mono text-[10px] font-black text-cyan-200">
                {hud.armedAbility.key}
              </span>
              <span className="font-bold text-white">{hud.armedAbility.nameJa}</span>
              <span className="text-cyan-200">{hud.armedAbility.hintJa}</span>
              <span className="font-mono text-[10px] text-slate-400">[1-3] 解除</span>
            </div>
          )}

          {!hud.armedAbility && hud.duelistHudState?.statusHintJa && (
            <div className="border border-amber-300/75 bg-[#0d1624]/92 px-3.5 py-1 text-xs font-semibold text-amber-100 shadow-md">
              {hud.duelistHudState.statusHintJa}
            </div>
          )}

          {hud.duelistHudState && (
            <div className="flex flex-wrap items-center justify-center gap-1.5">
              {hud.duelistHudState.phoenixUltRemainingSec !== undefined && (
                <div className="border border-orange-400 bg-[#2a120a]/92 px-2.5 py-1 font-mono text-[11px] font-bold text-orange-200 tabular-nums">
                  ラン・イット・バック {hud.duelistHudState.phoenixUltRemainingSec.toFixed(1)}s
                </div>
              )}
              {hud.duelistHudState.jettTailwindRemainingSec !== undefined && (
                <div className="border border-sky-400 bg-[#0b1c2c]/92 px-2.5 py-1 font-mono text-[11px] font-bold text-sky-200 tabular-nums">
                  テイルウィンド {hud.duelistHudState.jettTailwindRemainingSec.toFixed(1)}s [E]
                </div>
              )}
              {hud.duelistHudState.jettKnivesRemaining !== undefined && (
                <div className="flex items-center gap-2 border border-cyan-300/90 bg-[#081a28]/95 px-3 py-1.5 font-mono text-[11px] font-bold text-cyan-100 shadow-[0_0_16px_rgba(56,189,248,0.35)] tabular-nums">
                  <span className="tracking-wider text-cyan-200">ブレードストーム</span>
                  <div className="flex items-center gap-1" aria-label={`クナイ残数 ${hud.duelistHudState.jettKnivesRemaining}/5`}>
                    {[0, 1, 2, 3, 4].map((idx) => {
                      const active = idx < (hud.duelistHudState?.jettKnivesRemaining ?? 0);
                      return (
                        <span
                          key={idx}
                          className={`inline-block h-3.5 w-1.5 rotate-12 transition-all duration-150 [clip-path:polygon(50%_0%,100%_65%,50%_100%,0%_65%)] ${
                            active
                              ? 'bg-gradient-to-b from-white via-cyan-300 to-sky-500 shadow-[0_0_8px_rgba(56,189,248,0.9)]'
                              : 'bg-slate-700/70 opacity-40'
                          }`}
                        />
                      );
                    })}
                  </div>
                  <span className="text-cyan-300">{hud.duelistHudState.jettKnivesRemaining}/5</span>
                </div>
              )}
              {hud.duelistHudState.razeRocketRemainingSec !== undefined && (
                <div className="border border-orange-400 bg-[#291308]/95 px-2.5 py-1 font-mono text-[11px] font-bold text-orange-200 tabular-nums">
                  ショーストッパー {hud.duelistHudState.razeRocketRemainingSec.toFixed(1)}s
                </div>
              )}
              {hud.duelistHudState.reynaSoulOrbAvailable && (
                <div className="border border-fuchsia-400 bg-[#240d2b]/95 px-2.5 py-1 text-[11px] font-bold text-fuchsia-200">
                  ソウルオーブ出現中 — [Q] デバウアー / [E] ディスミス
                </div>
              )}
              {hud.duelistHudState.reynaEmpressRemainingSec !== undefined && (
                <div className="border border-purple-400 bg-[#260b30]/95 px-2.5 py-1 font-mono text-[11px] font-bold text-purple-200 tabular-nums">
                  エンプレス {hud.duelistHudState.reynaEmpressRemainingSec.toFixed(1)}s
                </div>
              )}
              {hud.duelistHudState.yoruDriftRemainingSec !== undefined && (
                <div className="border border-blue-400 bg-[#0b1633]/95 px-2.5 py-1 font-mono text-[11px] font-bold text-blue-200 tabular-nums">
                  ディメンショナルドリフト {hud.duelistHudState.yoruDriftRemainingSec.toFixed(1)}s
                </div>
              )}
              {hud.duelistHudState.neonBatteryPct !== undefined && (
                <div className="w-44 border border-sky-400/65 bg-[#09192b]/92 px-3 py-1 text-center">
                  <div className="flex items-center justify-between font-mono text-[10px] font-bold text-sky-300 tabular-nums">
                    <span>
                      {hud.duelistHudState.neonOverdriveRemainingSec !== undefined
                        ? `オーバードライブ ${hud.duelistHudState.neonOverdriveRemainingSec.toFixed(1)}s`
                        : hud.duelistHudState.neonHighGearActive
                        ? 'ハイギア起動中'
                        : 'バッテリー'}
                    </span>
                    <span>
                      {hud.duelistHudState.neonBatteryPct}% · スライド {hud.duelistHudState.neonSlideCharges ?? 0}
                    </span>
                  </div>
                  <div className="mt-1 h-1.5 w-full bg-black/50">
                    <div
                      className={`h-full transition-all ${
                        hud.duelistHudState.neonHighGearActive || hud.duelistHudState.neonOverdriveRemainingSec !== undefined
                          ? 'bg-cyan-300'
                          : 'bg-sky-500'
                      }`}
                      style={{ width: `${hud.duelistHudState.neonBatteryPct}%` }}
                    />
                  </div>
                </div>
              )}
              {hud.duelistHudState.isoFocusRemainingSec !== undefined && (
                <div className="border border-violet-300 bg-[#1e1033]/92 px-2.5 py-1 font-mono text-[11px] font-bold text-violet-200 tabular-nums">
                  ダブルタップ集中 {hud.duelistHudState.isoFocusRemainingSec.toFixed(1)}s
                </div>
              )}
              {hud.duelistHudState.isoFlowRemainingSec !== undefined && (
                <div className="border border-purple-400 bg-[#201038]/92 px-2.5 py-1 font-mono text-[11px] font-bold text-purple-200 tabular-nums">
                  ダブルタップ {hud.duelistHudState.isoFlowRemainingSec.toFixed(1)}s
                </div>
              )}
              {hud.duelistHudState.isoShieldActive && (
                <div className="border border-fuchsia-300 bg-[#2a1242]/95 px-2.5 py-1 font-mono text-[11px] font-bold text-fuchsia-200">
                  シールド展開中
                </div>
              )}
              {hud.duelistHudState.waylayRefractRemainingSec !== undefined && (
                <div className="border border-cyan-400 bg-[#0b202c]/95 px-2.5 py-1 font-mono text-[11px] font-bold text-cyan-200 tabular-nums">
                  リフラクト {hud.duelistHudState.waylayRefractRemainingSec.toFixed(1)}s [E]
                </div>
              )}
              {hud.duelistHudState.hushFlashStandbySec !== undefined && (
                <div className="border border-pink-400 bg-[#2a0f22]/95 px-2.5 py-1 font-mono text-[11px] font-bold text-pink-200 tabular-nums">
                  フラッシュバルブ待機 {hud.duelistHudState.hushFlashStandbySec.toFixed(1)}s [Q]
                </div>
              )}
              {hud.duelistHudState.hushPullStandbySec !== undefined && (
                <div className="border border-pink-400 bg-[#2a0f22]/95 px-2.5 py-1 font-mono text-[11px] font-bold text-pink-200 tabular-nums">
                  ディスプレイスメント待機 {hud.duelistHudState.hushPullStandbySec.toFixed(1)}s [E]
                </div>
              )}
            </div>
          )}

          {!hud.armedAbility && hud.initiatorHudState?.statusHintJa && (
            <div className="border border-sky-300/75 bg-[#0a1626]/92 px-3.5 py-1 text-xs font-semibold text-sky-100 shadow-md">
              {hud.initiatorHudState.statusHintJa}
            </div>
          )}

          {hud.initiatorHudState?.intelAlertJa && (
            <div className="border border-emerald-400/90 bg-[#07211a]/95 px-3.5 py-1 text-xs font-bold text-emerald-200 shadow-lg">
              {hud.initiatorHudState.intelAlertJa}
            </div>
          )}

          {hud.initiatorHudState && (
            <div className="flex flex-wrap items-center justify-center gap-1.5">
              {hud.initiatorHudState.sovaBounces !== undefined && (
                <div className="border border-sky-400 bg-[#0b1c2e]/95 px-2.5 py-1 font-mono text-[11px] font-bold text-sky-200 tabular-nums">
                  バウンド: {hud.initiatorHudState.sovaBounces}回 [右クリック切替]
                </div>
              )}
              {hud.initiatorHudState.chargeRatio !== undefined && (
                <div className="w-48 border border-amber-400/80 bg-[#1a1308]/95 px-3 py-1 text-center">
                  <div className="flex items-center justify-between font-mono text-[10px] font-bold text-amber-200 tabular-nums">
                    <span>{hud.initiatorHudState.chargeLabelJa ?? 'チャージ'}</span>
                    <span>{Math.round(hud.initiatorHudState.chargeRatio * 100)}%</span>
                  </div>
                  <div className="mt-1 h-1.5 w-full bg-black/60">
                    <div
                      className="h-full bg-amber-400 transition-all"
                      style={{ width: `${Math.round(hud.initiatorHudState.chargeRatio * 100)}%` }}
                    />
                  </div>
                </div>
              )}
              {hud.initiatorHudState.sovaFuryRemainingSec !== undefined && (
                <div className="border border-cyan-300 bg-[#081c2e]/95 px-2.5 py-1 font-mono text-[11px] font-bold text-cyan-200 tabular-nums">
                  ハンターズフューリー {hud.initiatorHudState.sovaFuryRemainingSec.toFixed(1)}s · 残弾 {hud.initiatorHudState.sovaFuryShotsLeft ?? 0}/3
                </div>
              )}
              {hud.initiatorHudState.skyeHealPool !== undefined && (
                <div className="w-44 border border-emerald-400/75 bg-[#082018]/92 px-3 py-1 text-center">
                  <div className="flex items-center justify-between font-mono text-[10px] font-bold text-emerald-200 tabular-nums">
                    <span>{hud.initiatorHudState.skyeHealingActive ? '味方回復中' : 'リグロウス残量'}</span>
                    <span>{hud.initiatorHudState.skyeHealPool}/100 HP</span>
                  </div>
                  <div className="mt-1 h-1.5 w-full bg-black/50">
                    <div
                      className="h-full bg-emerald-400 transition-all"
                      style={{ width: `${hud.initiatorHudState.skyeHealPool}%` }}
                    />
                  </div>
                </div>
              )}
              {hud.initiatorHudState.kayoCmdRemainingSec !== undefined && (
                <div className="border border-sky-400 bg-[#081b2e]/95 px-2.5 py-1 font-mono text-[11px] font-bold text-sky-200 tabular-nums">
                  ヌル/コマンド {hud.initiatorHudState.kayoCmdRemainingSec.toFixed(1)}s
                </div>
              )}
              {hud.initiatorHudState.kayoDownedRemainingSec !== undefined && (
                <div className="border border-rose-400 bg-[#2e0b14]/95 px-3 py-1 font-mono text-xs font-bold text-rose-200 tabular-nums">
                  ダウン状態 {hud.initiatorHudState.kayoDownedRemainingSec.toFixed(1)}s — 味方の蘇生(F長押し)待機中
                </div>
              )}
              {hud.initiatorHudState.gekkoOrbPromptJa && (
                <div className="w-52 border border-lime-400/85 bg-[#152409]/95 px-3 py-1 text-center">
                  <div className="text-[11px] font-bold text-lime-200">
                    {hud.initiatorHudState.gekkoOrbPromptJa}
                  </div>
                  {hud.initiatorHudState.gekkoOrbPickupProgress !== undefined && (
                    <div className="mt-1 h-1.5 w-full bg-black/60">
                      <div
                        className="h-full bg-lime-400 transition-all"
                        style={{ width: `${Math.round(hud.initiatorHudState.gekkoOrbPickupProgress * 100)}%` }}
                      />
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {!hud.armedAbility && hud.controllerHudState?.statusHintJa && (
            <div className="border border-fuchsia-300/80 bg-[#1a0b26]/92 px-3.5 py-1 text-xs font-semibold text-fuchsia-100 shadow-md">
              {hud.controllerHudState.statusHintJa}
            </div>
          )}

          {hud.controllerHudState?.intelAlertJa && (
            <div className="border border-emerald-400/90 bg-[#07211a]/95 px-3.5 py-1 text-xs font-bold text-emerald-200 shadow-lg">
              {hud.controllerHudState.intelAlertJa}
            </div>
          )}

          {hud.controllerHudState && (
            <div className="flex flex-wrap items-center justify-center gap-1.5">
              {hud.controllerHudState.stimRemainingSec !== undefined && (
                <div className="border border-amber-400 bg-[#221506]/95 px-2.5 py-1 font-mono text-[11px] font-bold text-amber-200 tabular-nums">
                  {hud.playerAgent === 'miks'
                    ? `ハーモナイズ ${hud.controllerHudState.stimRemainingSec.toFixed(1)}s${
                        hud.controllerHudState.harmonizeSharedAllyName
                          ? ` (共有: ${hud.controllerHudState.harmonizeSharedAllyName})`
                          : ' (自分のみ)'
                      }`
                    : `スティムビーコン ${hud.controllerHudState.stimRemainingSec.toFixed(1)}s`}
                </div>
              )}
              {hud.controllerHudState.smoke3dPlacement && (() => {
                const s3d = hud.controllerHudState.smoke3dPlacement;
                const isHarbor = s3d.agent === 'harbor';
                return (
                  <>
                    {s3d.phasedView && (
                      <div
                        className="pointer-events-none fixed inset-0 z-0"
                        style={{
                          boxShadow: isHarbor
                            ? 'inset 0 0 110px rgba(20, 184, 166, 0.32)'
                            : 'inset 0 0 110px rgba(99, 102, 241, 0.34)',
                        }}
                      />
                    )}
                    <div
                      className={`w-64 border px-3 py-1 text-center ${
                        isHarbor
                          ? 'border-teal-400/85 bg-[#061c24]/95'
                          : 'border-indigo-400/85 bg-[#0f1329]/95'
                      }`}
                    >
                      <div
                        className={`flex items-center justify-between font-mono text-[10px] font-bold tabular-nums ${
                          isHarbor ? 'text-teal-200' : 'text-indigo-200'
                        }`}
                      >
                        <span>
                          {s3d.phasedView ? 'スモーク専用空間 [R]' : '通常視点（自位置） [R]'}
                        </span>
                        <span>
                          距離 {s3d.distanceMeters.toFixed(1)}m / {s3d.maxDistance}m
                        </span>
                      </div>
                      <div className="mt-1 h-1.5 w-full bg-black/60">
                        <div
                          className={`h-full transition-all ${
                            isHarbor ? 'bg-teal-400' : 'bg-indigo-400'
                          }`}
                          style={{
                            width: `${Math.round(
                              ((s3d.distanceMeters - s3d.minDistance) /
                                Math.max(1, s3d.maxDistance - s3d.minDistance)) *
                                100
                            )}%`,
                          }}
                        />
                      </div>
                    </div>
                  </>
                );
              })()}
              {hud.controllerHudState.omenShadowRemainingSec !== undefined && (
                <div className="border border-indigo-400 bg-[#13112c]/95 px-2.5 py-1 font-mono text-[11px] font-bold text-indigo-200 tabular-nums">
                  影の姿 {hud.controllerHudState.omenShadowRemainingSec.toFixed(1)}s — [X] 再押しで帰還
                </div>
              )}
              {hud.controllerHudState.viperOrbDeployed && (
                <div
                  className={`border px-2.5 py-1 font-mono text-[11px] font-bold ${
                    hud.controllerHudState.viperOrbActive
                      ? 'border-emerald-400 bg-[#082416]/95 text-emerald-200'
                      : 'border-slate-500 bg-[#0f1722]/90 text-slate-300'
                  }`}
                >
                  ポイズンクラウド: {hud.controllerHudState.viperOrbActive ? 'ON [Q]' : 'OFF [Q]'}
                </div>
              )}
              {hud.controllerHudState.viperWallDeployed && (
                <div
                  className={`border px-2.5 py-1 font-mono text-[11px] font-bold ${
                    hud.controllerHudState.viperWallActive
                      ? 'border-emerald-400 bg-[#082416]/95 text-emerald-200'
                      : 'border-slate-500 bg-[#0f1722]/90 text-slate-300'
                  }`}
                >
                  トキシックスクリーン: {hud.controllerHudState.viperWallActive ? 'ON [E]' : 'OFF [E]'}
                </div>
              )}
              {hud.controllerHudState.viperOrbPickupPromptJa && (
                <div className="border border-lime-400 bg-[#14260a]/95 px-2.5 py-1 text-[11px] font-bold text-lime-200">
                  {hud.controllerHudState.viperOrbPickupPromptJa}
                </div>
              )}
              {hud.controllerHudState.viperPitActive && (
                <div className="border border-emerald-400 bg-[#072214]/95 px-2.5 py-1 font-mono text-[11px] font-bold text-emerald-200 tabular-nums">
                  {hud.controllerHudState.viperPitOutTimer !== undefined
                    ? `ヴァイパーズピット雲外猶予: ${hud.controllerHudState.viperPitOutTimer.toFixed(1)}s`
                    : 'ヴァイパーズピット展開中 (雲内無制限)'}
                </div>
              )}
              {hud.controllerHudState.astraStarsRemaining !== undefined && (
                <div className="border border-purple-400 bg-[#1f0d33]/95 px-2.5 py-1 font-mono text-[11px] font-bold text-purple-200 tabular-nums">
                  所持スター: {hud.controllerHudState.astraStarsRemaining} · 配置済: {hud.controllerHudState.astraPlacedStars ?? 0}/4
                </div>
              )}
              {hud.controllerHudState.astraTargetedStarPromptJa && (
                <div className="border border-fuchsia-400 bg-[#270e3b]/95 px-3 py-1 text-[11px] font-bold text-fuchsia-200">
                  {hud.controllerHudState.astraTargetedStarPromptJa}
                </div>
              )}
              {hud.controllerHudState.clovePickMeUpReadySec !== undefined && (
                <div className="border border-pink-400 bg-[#2b0c20]/95 px-2.5 py-1 font-mono text-[11px] font-bold text-pink-200 tabular-nums">
                  [C] ピック・ミー・アップ発動可 ({hud.controllerHudState.clovePickMeUpReadySec.toFixed(1)}s)
                </div>
              )}
              {hud.controllerHudState.cloveOverhealRemainingSec !== undefined && (
                <div className="border border-fuchsia-400 bg-[#290d28]/95 px-2.5 py-1 font-mono text-[11px] font-bold text-fuchsia-200 tabular-nums">
                  ピック・ミー・アップ +50HP &amp; 加速 {hud.controllerHudState.cloveOverhealRemainingSec.toFixed(1)}s
                </div>
              )}
              {hud.controllerHudState.cloveReviveRemainingSec !== undefined && (
                <div className="border border-rose-400 bg-[#2f0a18]/95 px-3 py-1 font-mono text-xs font-bold text-rose-200 tabular-nums">
                  ノット・デッド・イェット 残り {hud.controllerHudState.cloveReviveRemainingSec.toFixed(1)}s — キル/アシストで生存確定！
                </div>
              )}
              {hud.controllerHudState.miksPulseMode && (
                <div
                  className={`border px-2.5 py-1 font-mono text-[11px] font-bold ${
                    hud.controllerHudState.miksPulseMode === 'heal'
                      ? 'border-emerald-400 bg-[#072617]/95 text-emerald-200'
                      : 'border-orange-400 bg-[#291306]/95 text-orange-200'
                  }`}
                >
                  M-パルス[C]: {hud.controllerHudState.miksPulseMode === 'heal' ? '回復モード (緑)' : 'スタンモード (オレンジ)'} [右クリック切替]
                </div>
              )}
            </div>
          )}

          {hud.sentinelHudState && (
            <div className="flex flex-wrap items-center justify-center gap-1.5">
              {hud.sentinelHudState.fKeyPromptJa && (
                <div className="border border-cyan-400 bg-[#081d2c]/95 px-3 py-1 text-[11px] font-bold text-cyan-200 shadow-md">
                  {hud.sentinelHudState.fKeyPromptJa}
                </div>
              )}
              {hud.sentinelHudState.sageWallOrientation && hud.armedAbility?.key === 'C' && (
                <div className="border border-sky-400 bg-[#081e30]/95 px-2.5 py-1 font-mono text-[11px] font-bold text-sky-200 tabular-nums">
                  バリアオーブ向き: {hud.sentinelHudState.sageWallOrientation === 'horizontal' ? '横' : '縦'} [右クリック切替] · 角度補正 {hud.sentinelHudState.sageWallYawOffsetDeg ?? 0}° [C長押し+マウス]
                </div>
              )}
              {hud.sentinelHudState.sageResurrectProgress !== undefined && (
                <div className="w-48 border border-emerald-400 bg-[#062418]/95 px-3 py-1 text-center">
                  <div className="flex items-center justify-between font-mono text-[10px] font-bold text-emerald-200 tabular-nums">
                    <span>リザレクション処置中</span>
                    <span>{Math.round(hud.sentinelHudState.sageResurrectProgress * 100)}%</span>
                  </div>
                  <div className="mt-1 h-1.5 w-full bg-black/60">
                    <div
                      className="h-full bg-emerald-400 transition-all"
                      style={{ width: `${Math.round(hud.sentinelHudState.sageResurrectProgress * 100)}%` }}
                    />
                  </div>
                </div>
              )}
              {hud.sentinelHudState.intelAlertJa && (
                <div className="border border-cyan-400 bg-[#071a29]/95 px-3.5 py-1 font-mono text-xs font-bold text-cyan-200 shadow-lg">
                  {hud.sentinelHudState.intelAlertJa}
                </div>
              )}
              {hud.sentinelHudState.cypherTrapwireRecallProgress !== undefined && (
                <div className="w-52 border border-cyan-400 bg-[#061826]/95 px-3 py-1 text-center">
                  <div className="text-[11px] font-bold text-cyan-200">
                    トラップワイヤー回収中 (0.5s)
                  </div>
                  <div className="mt-1 h-1.5 w-full bg-black/60">
                    <div
                      className="h-full bg-cyan-400 transition-all"
                      style={{
                        width: `${Math.round((hud.sentinelHudState.cypherTrapwireRecallProgress ?? 0) * 100)}%`,
                      }}
                    />
                  </div>
                </div>
              )}
              {hud.sentinelHudState.cypherSpycamActive && (
                <div className="border-2 border-cyan-400 bg-[#061826]/95 px-3.5 py-1 font-mono text-xs font-bold text-cyan-200 shadow-lg">
                  スパイカメラ視点操作中 — [左クリック] マーキングダーツ発射 / [E] 視点終了
                </div>
              )}
              {hud.sentinelHudState.cypherTaggedByDart && (
                <div className="w-52 border border-amber-400 bg-[#261606]/95 px-3 py-1 text-center">
                  <div className="text-[11px] font-bold text-amber-200">
                    位置特定ダーツ被弾 — [F長押し] で引き抜く
                  </div>
                  <div className="mt-1 h-1.5 w-full bg-black/60">
                    <div
                      className="h-full bg-amber-400 transition-all"
                      style={{ width: `${Math.round((hud.sentinelHudState.cypherDartRemoveProgress ?? 0) * 100)}%` }}
                    />
                  </div>
                </div>
              )}
              {hud.sentinelHudState.killjoyLockdownTimerSec !== undefined && (
                <div className="border border-yellow-400 bg-[#261e06]/95 px-3 py-1 font-mono text-[11px] font-bold text-yellow-200 tabular-nums">
                  ロックダウン起動まで {hud.sentinelHudState.killjoyLockdownTimerSec.toFixed(1)}s (HP {hud.sentinelHudState.killjoyLockdownHp ?? 200})
                </div>
              )}
              {hud.sentinelHudState.chamberWeaponEquipped && (
                <div className="border border-amber-400 bg-[#241806]/95 px-3 py-1 font-mono text-[11px] font-bold text-amber-200 tabular-nums">
                  {hud.sentinelHudState.chamberWeaponEquipped === 'headhunter'
                    ? `ヘッドハンター装備中 — 残弾 ${hud.sentinelHudState.chamberHeadhunterBullets ?? 0}/8 [右クリック ADS]`
                    : `ツール・ド・フォース装備中 — 残弾 ${hud.sentinelHudState.chamberTourDeForceBullets ?? 0}/5 [右クリック 2段階スコープ]`}
                </div>
              )}
              {hud.sentinelHudState.chamberRendezvousInRange && (
                <div className="border border-yellow-300 bg-[#241a05]/95 px-2.5 py-1 font-mono text-[11px] font-bold text-yellow-200">
                  ランデヴー圏内 — [E] 即時テレポート可能
                </div>
              )}
              {hud.sentinelHudState.deadlockGravNetTrapped && (
                <div className="w-52 border border-cyan-400 bg-[#081d2c]/95 px-3 py-1 text-center">
                  <div className="text-[11px] font-bold text-cyan-200">
                    グラヴィネット拘束 (強制しゃがみ) — [F長押し] で解除
                  </div>
                  <div className="mt-1 h-1.5 w-full bg-black/60">
                    <div
                      className="h-full bg-cyan-400 transition-all"
                      style={{ width: `${Math.round((hud.sentinelHudState.deadlockGravNetRemoveProgress ?? 0) * 100)}%` }}
                    />
                  </div>
                </div>
              )}
              {hud.sentinelHudState.deadlockCocoonPullSec !== undefined && (
                <div className="border border-sky-400 bg-[#071d30]/95 px-2.5 py-1 font-mono text-[11px] font-bold text-sky-200 tabular-nums">
                  アナイアレーション コクーン牽引中 {hud.sentinelHudState.deadlockCocoonPullSec.toFixed(1)}s
                </div>
              )}
              {hud.sentinelHudState.vyseSteelGardenTimerSec !== undefined && (
                <div className="border border-purple-400 bg-[#210b33]/95 px-2.5 py-1 font-mono text-[11px] font-bold text-purple-200 tabular-nums">
                  スチールガーデン チャージ {hud.sentinelHudState.vyseSteelGardenTimerSec.toFixed(1)}s
                </div>
              )}
              {hud.sentinelHudState.primaryWeaponJammedSec !== undefined && (
                <div className="border border-rose-500 bg-[#2d0a14]/95 px-3 py-1 font-mono text-xs font-bold text-rose-200 tabular-nums">
                  メイン武器ジャム (スチールガーデン) — 残り {hud.sentinelHudState.primaryWeaponJammedSec.toFixed(1)}s
                </div>
              )}
              {hud.sentinelHudState.vetoInterceptorActiveSec !== undefined && (
                <div className="border border-cyan-300 bg-[#07202b]/95 px-2.5 py-1 font-mono text-[11px] font-bold text-cyan-200 tabular-nums">
                  インタセプター迎撃稼働中 {hud.sentinelHudState.vetoInterceptorActiveSec.toFixed(1)}s
                </div>
              )}
              {hud.sentinelHudState.vetoEvolutionActive && (
                <div className="border border-violet-400 bg-[#1e0b36]/95 px-2.5 py-1 font-mono text-[11px] font-bold text-violet-200">
                  エヴォリューション発動中 — 射速+15% / 非戦闘回復 / デバフ完全無効
                </div>
              )}
            </div>
          )}

          {hud.spreadDebuffActive && !hud.concussActive && (
            <div
              className="border border-purple-400 px-3 py-1 text-xs font-bold text-purple-200"
              style={{ backgroundColor: 'rgba(24, 14, 34, 0.9)' }}
            >
              威圧スマイル — 射撃精度低下中
            </div>
          )}
        </div>
      )}

      {/* Clove Post-Death Abilities Prompt (E: Ruse post-death smoke / X: Not Dead Yet self-revive grace window) */}
      {!hud.playerAlive &&
        (hud.controllerHudState?.cloveDeadUltGraceSec !== undefined ||
          hud.controllerHudState?.cloveDeadSmokeAvailable) && (
          <div className="pointer-events-none fixed bottom-28 left-1/2 z-30 flex -translate-x-1/2 flex-col items-center gap-1.5">
            {hud.controllerHudState?.cloveDeadUltGraceSec !== undefined && (
              <div className="border-2 border-pink-400 bg-[#2b0b22]/96 px-5 py-2 text-center shadow-2xl">
                <div className="font-mono text-xs font-black tracking-wider text-pink-200 tabular-nums">
                  [X] ノット・デッド・イェット発動猶予: {hud.controllerHudState.cloveDeadUltGraceSec.toFixed(1)}s
                </div>
                <div className="text-[11px] text-pink-100">
                  今すぐ [X] キーで2秒間の無敵霊体状態に入り自己蘇生！
                </div>
              </div>
            )}
            {hud.controllerHudState?.cloveDeadSmokeAvailable && (
              <div className="border border-fuchsia-400/85 bg-[#1e0b28]/94 px-4 py-1 text-xs font-bold text-fuchsia-200 shadow-lg">
                [E] ルース: デス後も周囲50m以内にスモークを展開可能（6秒間・1回のみ）
              </div>
            )}
          </div>
        )}

      {/* Astra Astral Form Top-Down Free-Flight HUD Frame */}
      {hud.controllerHudState?.astraAstralForm && (
        <div className="pointer-events-none fixed inset-0 z-20 flex flex-col items-center justify-between border-4 border-purple-400/50 py-14">
          <div className="flex items-center gap-4 border border-purple-400/85 bg-[#19092b]/94 px-5 py-1.5 font-mono text-xs font-bold text-purple-200 shadow-xl tabular-nums">
            <span className="text-fuchsia-300">アストラルフォーム (幽体離脱視点)</span>
            <span>所持スター: {hud.controllerHudState.astraStarsRemaining ?? 0}</span>
            <span>配置済: {hud.controllerHudState.astraPlacedStars ?? 0}/4</span>
            <span className={hud.controllerHudState.astraDivideMode ? 'text-amber-300' : 'text-purple-200'}>
              {hud.controllerHudState.astraDivideMode
                ? 'ULT: コズミックディバイド2点指定モード'
                : '通常: スター配置モード'}
            </span>
          </div>
          <div className="h-7 w-7 rounded-full border-2 border-fuchsia-300/90 shadow-[0_0_12px_rgba(232,121,249,0.8)]" />
          <div className="border border-purple-400/75 bg-[#19092b]/92 px-4 py-1 text-xs font-semibold text-purple-100">
            WASD: 視点移動 · [左クリック] {hud.controllerHudState.astraDivideMode ? '壁の起点/終点を指定' : '星を配置'} · [右クリック] コズミックディバイド切替 · [X] 通常視点へ戻る
          </div>
        </div>
      )}

      {/* Controlled Initiator Drone / Creature POV Frame (Sova C, Skye Q, Gekko X, Tejo C) */}
      {hud.initiatorHudState?.controlledDrone && (
        <div className="pointer-events-none fixed inset-0 z-20 flex flex-col items-center justify-between border-4 border-sky-400/45 py-16">
          <div className="flex items-center gap-3 border border-sky-400/80 bg-[#081524]/92 px-4 py-1.5 font-mono text-xs font-bold text-sky-200 shadow-lg tabular-nums">
            <span className="text-white">{hud.initiatorHudState.controlledDrone.nameJa}</span>
            <span>残り {hud.initiatorHudState.controlledDrone.remainingSec.toFixed(1)}s</span>
            <span>
              HP {hud.initiatorHudState.controlledDrone.hp}/{hud.initiatorHudState.controlledDrone.maxHp}
            </span>
            <span className={hud.initiatorHudState.controlledDrone.actionReady ? 'text-emerald-300' : 'text-slate-400'}>
              {hud.initiatorHudState.controlledDrone.actionReady ? 'アクション準備完了' : 'リチャージ中'}
            </span>
          </div>
          <div className="h-6 w-6 rounded-full border-2 border-sky-300/80" />
          <div className="border border-sky-400/70 bg-[#081524]/90 px-4 py-1 text-xs font-semibold text-sky-100">
            {hud.initiatorHudState.controlledDrone.hintJa}
          </div>
        </div>
      )}

      {/* Tejo AR Target Map (E: Guided Salvo) / Tactical Map (X: Armageddon) Overlay */}
      {hud.initiatorHudState?.tejoMapOverlay && (() => {
        const tm = hud.initiatorHudState.tejoMapOverlay;
        const size = 300;
        const half = size / 2;
        const scale = (half - 18) / Math.max(1, tm.rangeMeters);
        const yaw = hud.playerPos.yaw;
        const fwdX = -Math.sin(yaw);
        const fwdZ = -Math.cos(yaw);
        const rightX = Math.cos(yaw);
        const rightZ = -Math.sin(yaw);
        const toMap = (wx: number, wz: number) => {
          const dx = wx - hud.playerPos.x;
          const dz = wz - hud.playerPos.z;
          const rx = dx * rightX + dz * rightZ;
          const fy = dx * fwdX + dz * fwdZ;
          return {
            x: half + rx * scale,
            y: half - fy * scale,
          };
        };
        const curPt = toMap(tm.cursorX, tm.cursorZ);
        const startPt = tm.startPoint ? toMap(tm.startPoint.x, tm.startPoint.z) : null;
        return (
          <div className="pointer-events-none fixed inset-0 z-30 flex items-center justify-center">
            <div className="flex flex-col items-center gap-2 border-2 border-amber-400/85 bg-[#0a1320]/94 p-3.5 shadow-2xl">
              <div className="flex w-full items-center justify-between font-mono text-xs font-bold text-amber-300">
                <span>
                  {tm.mode === 'salvo'
                    ? `AR ターゲットマップ — 誘導サルヴォ (${tm.targets.length}/${tm.maxTargets})`
                    : 'タクティカルマップ — アルマゲドン'}
                </span>
                <span className="text-[10px] text-slate-300">射程 {tm.rangeMeters}m</span>
              </div>
              <svg width={size} height={size} className="border border-amber-400/40 bg-[#060d17]">
                {hud.realMinimap?.officialTransform && (() => {
                  const ot = hud.realMinimap.officialTransform;
                  const o0 = officialUVToWorld(0, 0, ot);
                  const oU = officialUVToWorld(1, 0, ot);
                  const oV = officialUVToWorld(0, 1, ot);
                  const p0 = toMap(o0.x, o0.z);
                  const pU = toMap(oU.x, oU.z);
                  const pV = toMap(oV.x, oV.z);
                  const mat = `matrix(${(pU.x - p0.x).toFixed(2)} ${(pU.y - p0.y).toFixed(2)} ${(pV.x - p0.x).toFixed(2)} ${(pV.y - p0.y).toFixed(2)} ${p0.x.toFixed(2)} ${p0.y.toFixed(2)})`;
                  return (
                    <g transform={mat} opacity="0.62">
                      <image href={ot.imageUrl} x="0" y="0" width="1" height="1" preserveAspectRatio="none" />
                    </g>
                  );
                })()}
                <circle cx={half} cy={half} r={half - 18} fill="rgba(245,158,11,0.05)" stroke="rgba(245,158,11,0.45)" strokeWidth="1.5" strokeDasharray="4 4" />
                <circle cx={half} cy={half} r={(half - 18) * 0.5} fill="none" stroke="rgba(245,158,11,0.2)" strokeWidth="1" />
                <line x1={half} y1={14} x2={half} y2={size - 14} stroke="rgba(148,163,184,0.18)" strokeWidth="1" />
                <line x1={14} y1={half} x2={size - 14} y2={half} stroke="rgba(148,163,184,0.18)" strokeWidth="1" />

                {/* Map Sites */}
                {hud.realMinimap?.sites?.map((s) => {
                  const p = toMap(s.x, s.z);
                  const polyPts =
                    s.plantOutline && s.plantOutline.length >= 3
                      ? s.plantOutline
                          .map(([ox, oz]) => {
                            const mp = toMap(ox, oz);
                            return `${mp.x.toFixed(1)},${mp.y.toFixed(1)}`;
                          })
                          .join(' ')
                      : null;
                  return (
                    <g key={s.id}>
                      {polyPts ? (
                        <polygon points={polyPts} fill="rgba(250,204,21,0.12)" stroke="rgba(250,204,21,0.65)" strokeWidth="1.1" />
                      ) : (
                        <circle cx={p.x} cy={p.y} r={Math.max(8, s.radius * scale)} fill="rgba(250,204,21,0.10)" stroke="rgba(250,204,21,0.5)" strokeWidth="1" />
                      )}
                      {p.x >= 8 && p.x <= size - 8 && p.y >= 8 && p.y <= size - 8 && (
                        <text x={p.x} y={p.y + 4} textAnchor="middle" fill="#fde047" fontSize="11" fontWeight="bold">
                          {s.id}
                        </text>
                      )}
                    </g>
                  );
                })}

                {/* Entities */}
                {hud.minimapEntities.map((ent) => {
                  if (!ent.visible || ent.isPlayer) return null;
                  const p = toMap(ent.x, ent.z);
                  if (p.x < 6 || p.x > size - 6 || p.y < 6 || p.y > size - 6) return null;
                  const isAlly = ent.team === hud.playerTeam;
                  return (
                    <circle
                      key={ent.id}
                      cx={p.x}
                      cy={p.y}
                      r={4}
                      fill={isAlly ? '#38bdf8' : '#fb7185'}
                      stroke="#0f172a"
                      strokeWidth="1"
                    />
                  );
                })}

                {/* Salvo Pinned Targets */}
                {tm.mode === 'salvo' &&
                  tm.targets.map((tg, idx) => {
                    const p = toMap(tg.x, tg.z);
                    return (
                      <g key={idx}>
                        <circle cx={p.x} cy={p.y} r={4.5 * scale} fill="rgba(245,158,11,0.22)" stroke="#f59e0b" strokeWidth="1.5" />
                        <text x={p.x} y={p.y + 4} textAnchor="middle" fill="#fef3c7" fontSize="11" fontWeight="bold">
                          {idx + 1}
                        </text>
                      </g>
                    );
                  })}

                {/* Armageddon Start -> Cursor Blast Corridor */}
                {tm.mode === 'armageddon' && startPt && (
                  <g>
                    <line
                      x1={startPt.x}
                      y1={startPt.y}
                      x2={curPt.x}
                      y2={curPt.y}
                      stroke="#fb923c"
                      strokeWidth={Math.max(10, 5.8 * scale * 1.4)}
                      strokeOpacity="0.28"
                      strokeLinecap="round"
                    />
                    <line
                      x1={startPt.x}
                      y1={startPt.y}
                      x2={curPt.x}
                      y2={curPt.y}
                      stroke="#f97316"
                      strokeWidth="2"
                      strokeDasharray="5 3"
                    />
                    <circle cx={startPt.x} cy={startPt.y} r="5" fill="#fb923c" stroke="#fff" strokeWidth="1.5" />
                  </g>
                )}

                {/* Player Center Marker */}
                <polygon points={`${half},${half - 6} ${half - 5},${half + 5} ${half + 5},${half + 5}`} fill="#38bdf8" />

                {/* Live Reticle Cursor */}
                <g transform={`translate(${curPt.x}, ${curPt.y})`}>
                  <circle cx="0" cy="0" r={tm.mode === 'salvo' ? 4.5 * scale : 5.8 * scale} fill="rgba(251,191,36,0.12)" stroke="#fbbf24" strokeWidth="1.5" />
                  <line x1="-8" y1="0" x2="8" y2="0" stroke="#fef08a" strokeWidth="1.5" />
                  <line x1="0" y1="-8" x2="0" y2="8" stroke="#fef08a" strokeWidth="1.5" />
                </g>
              </svg>
              <div className="font-mono text-[11px] text-amber-100">
                {tm.mode === 'salvo'
                  ? '[左クリック] 地点指定(最大2) · [右クリック] ミサイル発射 · [1-3] キャンセル'
                  : tm.startPoint
                  ? '[左クリック] 終点決定＆発射 · [右クリック] 起点キャンセル'
                  : '[左クリック] 起点指定 · [1-3] キャンセル'}
              </div>
            </div>
          </div>
        );
      })()}

      {/* Controller Tactical Map Overlay (Brimstone E/X, Omen X, Clove E alive/dead, Miks E) */}
      {hud.controllerHudState?.controllerMapOverlay && (() => {
        const cm = hud.controllerHudState.controllerMapOverlay;
        const size = 310;
        const half = size / 2;
        const scale = (half - 18) / Math.max(1, cm.rangeMeters);
        const yaw = hud.playerPos.yaw;
        const fwdX = -Math.sin(yaw);
        const fwdZ = -Math.cos(yaw);
        const rightX = Math.cos(yaw);
        const rightZ = -Math.sin(yaw);
        const toMap = (wx: number, wz: number) => {
          const dx = wx - hud.playerPos.x;
          const dz = wz - hud.playerPos.z;
          const rx = dx * rightX + dz * rightZ;
          const fy = dx * fwdX + dz * fwdZ;
          return {
            x: half + rx * scale,
            y: half - fy * scale,
          };
        };
        const curPt = toMap(cm.cursorX, cm.cursorZ);
        const accentHex =
          cm.mode === 'brimstone_orbital' || cm.mode === 'brimstone_smoke'
            ? '#f97316'
            : cm.mode === 'omen_ult'
            ? '#818cf8'
            : cm.mode === 'clove_smoke'
            ? '#f472b6'
            : '#a855f7';
        return (
          <div className="pointer-events-none fixed inset-0 z-30 flex items-center justify-center">
            <div className="flex flex-col items-center gap-2 border-2 border-white/35 bg-[#09121e]/95 p-3.5 shadow-2xl">
              <div className="flex w-full items-center justify-between font-mono text-xs font-bold text-white">
                <span style={{ color: accentHex }}>
                  {cm.titleJa}
                  {cm.maxTargets > 1 ? ` (${cm.targets.length}/${cm.maxTargets})` : ''}
                </span>
                <span className="text-[10px] text-slate-300">
                  {cm.fullMap ? '全域マップ' : `範囲 ${cm.rangeMeters}m`}
                </span>
              </div>
              <svg width={size} height={size} className="border border-white/25 bg-[#050b14]">
                {hud.realMinimap?.officialTransform && (() => {
                  const ot = hud.realMinimap.officialTransform;
                  const o0 = officialUVToWorld(0, 0, ot);
                  const oU = officialUVToWorld(1, 0, ot);
                  const oV = officialUVToWorld(0, 1, ot);
                  const p0 = toMap(o0.x, o0.z);
                  const pU = toMap(oU.x, oU.z);
                  const pV = toMap(oV.x, oV.z);
                  const mat = `matrix(${(pU.x - p0.x).toFixed(2)} ${(pU.y - p0.y).toFixed(2)} ${(pV.x - p0.x).toFixed(2)} ${(pV.y - p0.y).toFixed(2)} ${p0.x.toFixed(2)} ${p0.y.toFixed(2)})`;
                  return (
                    <g transform={mat} opacity="0.68">
                      <image href={ot.imageUrl} x="0" y="0" width="1" height="1" preserveAspectRatio="none" />
                    </g>
                  );
                })()}
                <circle
                  cx={half}
                  cy={half}
                  r={half - 18}
                  fill="rgba(255,255,255,0.03)"
                  stroke={accentHex}
                  strokeWidth="1.5"
                  strokeDasharray={cm.fullMap ? undefined : '5 4'}
                />
                <line x1={half} y1={12} x2={half} y2={size - 12} stroke="rgba(148,163,184,0.18)" strokeWidth="1" />
                <line x1={12} y1={half} x2={size - 12} y2={half} stroke="rgba(148,163,184,0.18)" strokeWidth="1" />

                {/* Map Sites */}
                {hud.realMinimap?.sites?.map((s) => {
                  const p = toMap(s.x, s.z);
                  const polyPts =
                    s.plantOutline && s.plantOutline.length >= 3
                      ? s.plantOutline
                          .map(([ox, oz]) => {
                            const mp = toMap(ox, oz);
                            return `${mp.x.toFixed(1)},${mp.y.toFixed(1)}`;
                          })
                          .join(' ')
                      : null;
                  return (
                    <g key={s.id}>
                      {polyPts ? (
                        <polygon points={polyPts} fill="rgba(250,204,21,0.12)" stroke="rgba(250,204,21,0.65)" strokeWidth="1.1" />
                      ) : (
                        <circle cx={p.x} cy={p.y} r={Math.max(8, s.radius * scale)} fill="rgba(250,204,21,0.10)" stroke="rgba(250,204,21,0.5)" strokeWidth="1" />
                      )}
                      {p.x >= 8 && p.x <= size - 8 && p.y >= 8 && p.y <= size - 8 && (
                        <text x={p.x} y={p.y + 4} textAnchor="middle" fill="#fde047" fontSize="11" fontWeight="bold">
                          {s.id}
                        </text>
                      )}
                    </g>
                  );
                })}

                {/* Pinned Smoke Targets */}
                {cm.targets.map((tg, idx) => {
                  const p = toMap(tg.x, tg.z);
                  return (
                    <g key={idx}>
                      <circle
                        cx={p.x}
                        cy={p.y}
                        r={Math.max(10, 4.0 * scale)}
                        fill="rgba(255,255,255,0.18)"
                        stroke={accentHex}
                        strokeWidth="2"
                      />
                      <text x={p.x} y={p.y + 4} textAnchor="middle" fill="#ffffff" fontSize="11" fontWeight="bold">
                        {idx + 1}
                      </text>
                    </g>
                  );
                })}

                {/* Player Center Marker */}
                <polygon points={`${half},${half - 6} ${half - 5},${half + 5} ${half + 5},${half + 5}`} fill="#38bdf8" />

                {/* Live Reticle Cursor */}
                <g transform={`translate(${curPt.x}, ${curPt.y})`}>
                  <circle
                    cx="0"
                    cy="0"
                    r={Math.max(10, (cm.mode === 'brimstone_orbital' ? 6.0 : 4.0) * scale)}
                    fill="rgba(255,255,255,0.12)"
                    stroke={accentHex}
                    strokeWidth="1.75"
                  />
                  <line x1="-8" y1="0" x2="8" y2="0" stroke="#ffffff" strokeWidth="1.5" />
                  <line x1="0" y1="-8" x2="0" y2="8" stroke="#ffffff" strokeWidth="1.5" />
                </g>
              </svg>
              <div className="font-mono text-[11px] text-slate-100">{cm.hintJa}</div>
            </div>
          </div>
        );
      })()}

      {/* Round / Match Banner (High-Impact Tactical Presentation) */}
      {hud.roundBanner && (() => {
        const banner = hud.roundBanner;
        const bannerText = `${banner.title} ${banner.subtitle}`.toUpperCase();
        const outcome = banner.outcome;
        const isGoldAccolade =
          outcome === 'ACE' || outcome === 'TEAM_ACE' || outcome === 'THRIFTY';
        const isClutchOutcome = outcome === 'CLUTCH';
        const isPerfectOrWon = outcome === 'PERFECT' || outcome === 'WON';
        const isLostOutcome = outcome === 'LOST';

        const accentBorderClass = isGoldAccolade
          ? 'border-[#f5c542] shadow-[#f5c542]/25'
          : isClutchOutcome
          ? 'border-[#38bdf8] shadow-[#38bdf8]/25'
          : isPerfectOrWon
          ? 'border-[#18e6b8] shadow-[#18e6b8]/25'
          : isLostOutcome
          ? 'border-[#ff4655] shadow-[#ff4655]/25'
          : banner.tone === 'attackers'
          ? 'border-[#4fd1c5] shadow-[#4fd1c5]/20'
          : banner.tone === 'defenders'
          ? 'border-[#ff4655] shadow-[#ff4655]/25'
          : 'border-[#ece8e1]/45';

        const accentTextClass = isGoldAccolade
          ? 'text-[#f5c542]'
          : isClutchOutcome
          ? 'text-[#38bdf8]'
          : isPerfectOrWon
          ? 'text-[#18e6b8]'
          : isLostOutcome
          ? 'text-[#ff4655]'
          : banner.tone === 'attackers'
          ? 'text-[#65e8cb]'
          : banner.tone === 'defenders'
          ? 'text-[#ff4655]'
          : 'text-white/70';

        const secondaryKicker =
          banner.labelJa ||
          (banner.badge && banner.badge !== banner.title
            ? banner.badge.replace('_', ' ')
            : bannerText.includes('OVERTIME')
            ? 'OVERTIME'
            : bannerText.includes('MATCH POINT') || bannerText.includes('マッチポイント')
            ? 'MATCH POINT'
            : bannerText.includes('SWAP') || bannerText.includes('攻守交代')
            ? 'SIDE SWAP'
            : null);

        return (
          <div
            key={banner.eventId ?? banner.title}
            className="pointer-events-none fixed left-1/2 top-24 -translate-x-1/2 text-center rp-banner-enter"
          >
            <div
              className={`relative border-y-2 px-14 py-3.5 shadow-2xl bg-[#0b121c]/95 ${accentBorderClass}`}
            >
              <div className="flex items-center justify-center gap-2.5 text-[11px] font-mono font-bold tracking-[0.28em] tabular-nums">
                <span className={accentTextClass}>
                  {hud.phase === 'matchEnd' ? 'MATCH RESULT' : `ROUND ${hud.roundNumber}`}
                </span>
                {secondaryKicker && (
                  <>
                    <span className="text-white/30" aria-hidden="true">·</span>
                    <span className={accentTextClass}>{secondaryKicker}</span>
                  </>
                )}
              </div>
              <div
                className={`mt-1 font-valorant text-5xl font-bold leading-none tracking-[0.14em] ${
                  isGoldAccolade
                    ? 'text-[#fde68a]'
                    : isLostOutcome
                    ? 'text-[#ffccd1]'
                    : 'text-[#ece8e1]'
                }`}
              >
                {banner.title}
              </div>
              <div className="mt-1.5 text-xs font-semibold tracking-wider text-[#cbd5e1]">
                {banner.subtitle}
              </div>
            </div>
          </div>
        );
      })()}

      {/* Deathmatch Respawn Status Indicator */}
      {hud.mode === 'deathmatch' && !hud.playerAlive && hud.phase !== 'matchEnd' && (
        <div className="pointer-events-none fixed left-1/2 top-44 -translate-x-1/2 border border-[#ff4655]/60 bg-[#0b131e]/92 px-6 py-2.5 text-center shadow-xl">
          <div className="font-mono text-[10px] font-bold tracking-[0.26em] text-[#ff4655]">
            DEATHMATCH RESPAWN
          </div>
          <div className="mt-0.5 font-valorant text-2xl font-bold tracking-wider text-white">
            まもなくリスポーンします...
          </div>
        </div>
      )}

      {/* Equipped Spray Decal Callout ([T] Key) */}
      {activeSpray && (
        <div className="pointer-events-none fixed bottom-44 left-1/2 z-30 -translate-x-1/2 rp-banner-enter">
          <div
            className="flex flex-col items-center border-2 bg-[#0b131e]/92 px-6 py-3 text-center shadow-2xl"
            style={{ borderColor: activeSpray.color }}
          >
            <div className="text-4xl font-black leading-none" style={{ color: activeSpray.color }}>
              {activeSpray.glyph}
            </div>
            <div className="mt-1 font-mono text-[10px] font-bold tracking-[0.22em] text-white">
              SPRAY · {activeSpray.nameJa}
            </div>
          </div>
        </div>
      )}

      {/* Authentic Circular Double-Ring VALORANT Skull Kill Medallion (Bottom-Center Directly Above Fuel/Ability Bar) */}
      {showPlayerHud &&
        settings?.killIconEnabled !== false &&
        hud.killStreakBanner &&
        Date.now() - hud.killStreakBanner.timestamp <
          (hud.killStreakBanner.count >= 5 ? 4200 : 2800) && (() => {
          const kb = hud.killStreakBanner;
          const isAce = kb.count >= 5;
          const tier = getValorantKillTierTheme(kb.count);
          return (
            <div
              key={kb.eventId ?? kb.timestamp}
              className="val-killbanner-enter pointer-events-none fixed bottom-[106px] left-1/2 -translate-x-1/2 flex flex-col items-center"
            >
              <ValorantKillMedallionSvg
                count={kb.count}
                headshot={kb.headshot}
                className={
                  isAce
                    ? 'h-[104px] w-[104px] drop-shadow-[0_0_16px_rgba(255,70,85,0.65)]'
                    : 'h-[86px] w-[86px] drop-shadow-[0_2px_12px_rgba(0,0,0,0.6)]'
                }
              />
              {(kb.count >= 2 || kb.isFirstBlood || kb.isFinalKill) && (
                <div
                  className="-mt-1 flex items-center gap-2 px-4 py-0.5 val-text-shadow"
                  style={{
                    background:
                      'linear-gradient(90deg, transparent 0%, rgba(12,18,26,0.62) 24%, rgba(12,18,26,0.62) 76%, transparent 100%)',
                  }}
                >
                  <span
                    className="font-valorant text-sm font-bold tracking-[0.2em]"
                    style={{ color: tier.primary }}
                  >
                    {isAce ? 'ACE' : kb.isFinalKill ? 'FINAL KILL' : tier.label}
                  </span>
                </div>
              )}
            </div>
          );
        })()}

      {/* Right-Side Authentic VALORANT KILLED BY + Combat Report Panel (Shown on Death or Round End; [N] toggles) */}
      {showCombatReport &&
        !reportHiddenByKey &&
        (!hud.playerAlive || hud.phase === 'roundEnd') &&
        hud.combatReport &&
        hud.combatReport.length > 0 && (() => {
          const killerEntry =
            hud.combatReport.find((e) => e.killedByOpponent) ||
            (!hud.playerAlive ? hud.combatReport[0] : null);
          const killerAg = killerEntry ? AGENTS[killerEntry.opponentAgent] || AGENTS.jett : null;
          return (
            <div className="fixed right-3 top-1/2 -translate-y-1/2 w-[264px] select-none rp-screen-enter">
              {/* Top KILLED BY Player Card (Matches Screenshot Header + Dark V-Banner) */}
              {killerEntry && killerAg && !hud.playerAlive && (
                <div className="mb-0.5 overflow-hidden shadow-xl">
                  <div
                    className="flex h-[22px] items-center justify-center font-sans text-[10px] font-bold tracking-[0.22em] text-[#222831]"
                    style={{
                      background:
                        'linear-gradient(90deg, rgba(226,222,202,0.88) 0%, rgba(242,238,220,0.95) 50%, rgba(218,212,190,0.88) 100%)',
                    }}
                  >
                    KILLED BY
                  </div>
                  <div
                    className="relative flex h-[74px] flex-col items-center justify-center overflow-hidden px-3"
                    style={{
                      background:
                        'linear-gradient(135deg, rgba(46, 52, 60, 0.92) 0%, rgba(30, 36, 44, 0.94) 55%, rgba(42, 48, 56, 0.92) 100%)',
                    }}
                  >
                    <ValorantMarkSvg className="pointer-events-none absolute h-16 w-16 text-white/85 opacity-85" />
                    <div className="relative z-10 text-center val-text-shadow">
                      <div className="font-sans text-[13px] font-bold tracking-wide text-white">
                        {killerEntry.opponentName}
                      </div>
                      <div className="mt-0.5 font-mono text-[9px] font-semibold tracking-[0.12em] text-white/75">
                        {killerAg.nameJa}
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* OUTGOING | COMBAT REPORT | INCOMING Table */}
              <div
                className="overflow-hidden border border-white/15 shadow-2xl"
                style={{ backgroundColor: 'rgba(20, 24, 30, 0.84)' }}
              >
                <div className="grid grid-cols-12 items-center border-b border-white/15 bg-black/30 px-2 py-1.5">
                  <span className="col-span-3 text-left font-mono text-[8px] font-bold tracking-[0.12em] text-white/75">
                    OUTGOING
                  </span>
                  <span className="col-span-6 text-center font-display text-[11px] font-bold tracking-[0.16em] text-white">
                    COMBAT REPORT
                  </span>
                  <span className="col-span-3 text-right font-mono text-[8px] font-bold tracking-[0.12em] text-white/75">
                    INCOMING
                  </span>
                </div>

                <div className="divide-y divide-white/10 max-h-[210px] overflow-y-auto">
                  {hud.combatReport.slice(0, 4).map((entry) => {
                    const oppAg = AGENTS[entry.opponentAgent] || AGENTS.jett;
                    const rowTint = entry.killedByOpponent
                      ? 'rgba(255, 70, 85, 0.12)'
                      : entry.killedOpponent
                      ? 'rgba(24, 230, 184, 0.08)'
                      : 'transparent';
                    return (
                      <div
                        key={entry.opponentName}
                        className="grid grid-cols-12 items-center px-2 py-1.5"
                        style={{ backgroundColor: rowTint }}
                      >
                        {/* LEFT: Outgoing Damage + KILLED + 3-tier Hit Counts + Body Silhouette */}
                        <div className="col-span-4 flex items-center justify-between pr-1">
                          <div className="flex flex-col items-center min-w-[34px]">
                            <span className="font-valorant text-[22px] font-bold leading-none text-white tabular-nums">
                              {entry.dmgDealt}
                            </span>
                            {entry.killedOpponent && (
                              <span className="mt-0.5 font-mono text-[7px] font-black tracking-[0.12em] text-white/90">
                                KILLED
                              </span>
                            )}
                          </div>
                          <div className="flex items-center gap-0.5">
                            <div className="flex flex-col items-end font-mono text-[8px] leading-[9.5px] tabular-nums text-white/75">
                              <span className={entry.hitsDealt.head > 0 ? 'font-bold text-white' : 'text-white/40'}>
                                {entry.hitsDealt.head}
                              </span>
                              <span className={entry.hitsDealt.body > 0 ? 'font-bold text-white' : 'text-white/40'}>
                                {entry.hitsDealt.body}
                              </span>
                              <span className={entry.hitsDealt.leg > 0 ? 'font-bold text-white' : 'text-white/40'}>
                                {entry.hitsDealt.leg}
                              </span>
                            </div>
                            <HitZoneBodySilhouetteSvg
                              head={entry.hitsDealt.head}
                              body={entry.hitsDealt.body}
                              leg={entry.hitsDealt.leg}
                              className="h-7 w-3.5"
                            />
                          </div>
                        </div>

                        {/* CENTER: Agent Square Portrait + Weapon Icon + Name */}
                        <div className="col-span-4 flex flex-col items-center justify-center px-0.5">
                          <div className="flex items-center gap-1.5">
                            <div
                              className="h-8 w-8 shrink-0 overflow-hidden border border-white/25"
                              style={{
                                background: entry.killedByOpponent
                                  ? 'rgba(180, 46, 56, 0.45)'
                                  : 'rgba(120, 42, 48, 0.35)',
                              }}
                            >
                              <OfficialAgentImg
                                agentId={entry.opponentAgent}
                                variant="display"
                                alt={oppAg.nameJa}
                                className="h-full w-full object-contain object-bottom"
                              />
                            </div>
                            <div className="flex flex-col items-center">
                              {entry.weaponId === 'ability' ? (
                                <span className="font-mono text-[7px] font-bold text-[#65E8CB]">
                                  SKILL
                                </span>
                              ) : entry.weaponId === 'spike' ? (
                                <SpikeIconSvg className="h-3.5 w-3.5 text-[#ECE8A1]" />
                              ) : (
                                <OfficialWeaponIcon
                                  weaponId={entry.weaponId}
                                  variant="killStream"
                                  invertToWhite
                                  className="h-3.5 w-auto max-w-[34px] text-white/90"
                                />
                              )}
                            </div>
                          </div>
                          <span className="mt-0.5 max-w-[78px] truncate font-sans text-[8px] font-semibold text-white/80">
                            {entry.opponentName}
                          </span>
                        </div>

                        {/* RIGHT: Body Silhouette + 3-tier Hit Counts + Incoming Damage + KILLED YOU */}
                        <div className="col-span-4 flex items-center justify-between pl-1">
                          <div className="flex items-center gap-0.5">
                            <HitZoneBodySilhouetteSvg
                              head={entry.hitsTaken.head}
                              body={entry.hitsTaken.body}
                              leg={entry.hitsTaken.leg}
                              className="h-7 w-3.5"
                            />
                            <div className="flex flex-col items-start font-mono text-[8px] leading-[9.5px] tabular-nums text-white/75">
                              <span className={entry.hitsTaken.head > 0 ? 'font-bold text-white' : 'text-white/40'}>
                                {entry.hitsTaken.head}
                              </span>
                              <span className={entry.hitsTaken.body > 0 ? 'font-bold text-white' : 'text-white/40'}>
                                {entry.hitsTaken.body}
                              </span>
                              <span className={entry.hitsTaken.leg > 0 ? 'font-bold text-white' : 'text-white/40'}>
                                {entry.hitsTaken.leg}
                              </span>
                            </div>
                          </div>
                          <div className="flex flex-col items-center min-w-[34px]">
                            <span className="font-valorant text-[22px] font-bold leading-none text-white tabular-nums">
                              {entry.dmgTaken}
                            </span>
                            {entry.killedByOpponent && (
                              <span className="mt-0.5 font-mono text-[7px] font-black tracking-[0.06em] text-white/90 whitespace-nowrap">
                                KILLED YOU
                              </span>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Compact Footer Hint Matching Screenshot */}
              <div className="mt-1 text-center font-mono text-[8px] font-bold tracking-[0.12em] text-white/80 val-text-shadow">
                [N] SHOW/HIDE REPORT
              </div>
            </div>
          );
        })()}

      {/* Pointer-unlock menu bar intentionally omitted during active gameplay; ESC Pause Menu in App.tsx handles pause actions */}

      {/* In-Game VALORANT Chat Box (Left side above HP dock) */}
      {showPlayerHud && (() => {
        const allowAll = settings?.textChatAllEnabled !== false;
        const allowTeam = settings?.textChatTeamEnabled !== false;
        const visibleChat = chatMessages.filter((m) =>
          m.channel === 'team' ? allowTeam : allowAll
        );
        return (
        <div className="fixed bottom-28 left-4 w-72">
          <div
            className={`border transition-colors ${
              chatOpen
                ? 'pointer-events-auto border-white/25'
                : 'pointer-events-none border-transparent'
            }`}
            style={{
              backgroundColor: chatOpen
                ? 'rgba(13, 21, 31, 0.94)'
                : visibleChat.length > 0
                ? 'rgba(13, 21, 31, 0.58)'
                : 'transparent',
            }}
          >
            {(chatOpen || visibleChat.length > 0) && (
              <div className="max-h-32 space-y-1 overflow-y-auto px-2.5 py-1.5 text-xs">
                {(chatOpen ? visibleChat.slice(-14) : visibleChat.slice(-4)).map((m) => (
                  <div key={m.id} className="leading-snug drop-shadow">
                    <span className="mr-1 text-[10px] font-bold text-[#9fb2c5]">
                      [{m.channel === 'team' ? 'TEAM' : 'ALL'}]
                    </span>
                    <span
                      className={`font-semibold ${
                        m.senderRole === 'spectator'
                          ? 'text-amber-300'
                          : m.senderTeam === 'attackers'
                          ? 'text-[#4fd1c5]'
                          : 'text-[#ff4655]'
                      }`}
                    >
                      {m.senderName}:
                    </span>{' '}
                    <span className="text-[#ece8e1]">{m.text}</span>
                  </div>
                ))}
              </div>
            )}

            {chatOpen ? (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (chatText.trim()) {
                    onSendChat(chatText, chatChannel);
                    setChatText('');
                  }
                  onCloseChat();
                }}
                className="flex items-center border-t border-white/15"
              >
                <button
                  type="button"
                  onClick={() => setChatChannel((c) => (c === 'team' ? 'all' : 'team'))}
                  className="cursor-pointer bg-white/10 px-2 py-1.5 text-[10px] font-bold text-[#65e8cb] hover:bg-white/20 whitespace-nowrap"
                >
                  {chatChannel === 'team' ? 'TEAM' : 'ALL'}
                </button>
                <input
                  ref={chatInputRef}
                  type="text"
                  value={chatText}
                  onChange={(e) => setChatText(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.code === 'Tab') {
                      e.preventDefault();
                      setChatChannel((c) => (c === 'team' ? 'all' : 'team'));
                    } else if (e.code === 'Escape') {
                      e.preventDefault();
                      onCloseChat();
                    }
                  }}
                  placeholder="Enterで送信 · Tabで全体/チーム"
                  className="w-full bg-transparent px-2 py-1.5 text-xs text-white placeholder-slate-500 focus:outline-none"
                />
              </form>
            ) : (
              <div className="px-1 py-1">
                <button
                  type="button"
                  onClick={onOpenChat}
                  className="pointer-events-auto cursor-pointer border border-white/15 bg-[#0f1923]/80 px-2.5 py-1 text-[10px] font-semibold text-[#cbd5e1] hover:border-white/40 hover:text-white"
                >
                  [Enter] チャット
                </button>
              </div>
            )}
          </div>
        </div>
        );
      })()}

      {/* Reference-Matched VALORANT Unified Bottom HUD Strip + Far-Right Vertical Weapon Spine */}
      {showPlayerHud && (
        <>
          {/* Bottom-Center Cluster: Optional Agent Fuel Bar + Angled-Wing [HP | C Q E X Abilities | Ammo] */}
          <div className="fixed bottom-3 left-1/2 flex -translate-x-1/2 flex-col items-center val-text-shadow">
            {/* Sleek Horizontal Agent Fuel / Resource Bar (e.g. Viper Toxin / Neon Sprint — matches screenshot's emerald 100 bar) */}
            {(hud.playerAgent === 'viper' || hud.playerAgent === 'neon') && (() => {
              const fuelPct =
                hud.playerAgent === 'viper'
                  ? Math.max(0, Math.min(100, Math.round(hud.viperFuel ?? 100)))
                  : Math.max(0, Math.min(100, Math.round(hud.duelistHudState?.neonBatteryPct ?? 100)));
              return (
                <div className="mb-1 flex flex-col items-center">
                  <div className="flex items-center gap-1">
                    <span className="h-2 w-[1.5px] bg-white/75" />
                    <div className="h-[5px] w-[224px] overflow-hidden bg-black/40 border border-white/20">
                      <div
                        className="h-full transition-all duration-150"
                        style={{
                          width: `${fuelPct}%`,
                          backgroundColor: hud.playerAgent === 'neon' ? '#38bdf8' : '#3ee09c',
                          boxShadow:
                            hud.playerAgent === 'neon'
                              ? '0 0 8px rgba(56,189,248,0.6)'
                              : '0 0 8px rgba(62,224,156,0.55)',
                        }}
                      />
                    </div>
                    <span className="h-2 w-[1.5px] bg-white/75" />
                  </div>
                  <span className="mt-0.5 font-mono-tabular text-[11px] font-bold leading-none text-white/95">
                    {fuelPct}
                  </span>
                </div>
              );
            })()}

            {/* Unified Angled-Wing Bottom Bar */}
            <div
              className="relative flex items-end gap-5 px-7 pt-2 pb-1.5"
              style={{
                background:
                  'linear-gradient(90deg, transparent 0%, rgba(16, 22, 28, 0.42) 14%, rgba(14, 20, 26, 0.56) 50%, rgba(16, 22, 28, 0.42) 86%, transparent 100%)',
              }}
            >
              {/* LEFT: Optional Shield Crest + Crisp Condensed White HP (100) */}
              <div
                className="flex items-end gap-2 pr-1 pb-0.5"
                style={
                  hud.hp <= 25
                    ? {
                        background:
                          'linear-gradient(90deg, rgba(255, 70, 85, 0) 0%, rgba(255, 70, 85, 0.36) 55%, rgba(255, 70, 85, 0) 100%)',
                      }
                    : undefined
                }
              >
                {hud.shield > 0 && (
                  <div className="relative mb-0.5 flex h-7 w-7 items-center justify-center val-icon-shadow">
                    <ShieldCrestSvg active className="h-6 w-6 text-white/90" />
                    <span className="absolute font-valorant text-[11px] font-bold leading-none text-white tabular-nums">
                      {hud.shield}
                    </span>
                  </div>
                )}
                <span
                  className={`font-valorant text-[44px] font-bold leading-[0.78] tracking-tight tabular-nums ${
                    hud.hp <= 25 ? 'text-[#FF4655]' : 'text-white'
                  }`}
                >
                  {hud.hp}
                </span>
              </div>

              {/* Left Angled Wing Hairline (\) */}
              <svg
                width="26"
                height="44"
                viewBox="0 0 26 44"
                className="pointer-events-none shrink-0 -mx-2 mb-0.5 opacity-60"
              >
                <polyline
                  points="2,42 22,6 26,6"
                  fill="none"
                  stroke="rgba(255,255,255,0.8)"
                  strokeWidth="1.2"
                />
              </svg>

              {/* CENTER: 4 Clean VALORANT Ability Slots (C / Q / E / X) with Continuous Bottom Hairline + Diamond Ult Pips */}
              <div className="flex items-end gap-3.5">
                {basicAbilities.map((ab) => {
                  const st = hud.abilities.find((s) => s.key === ab.key);
                  const charges = st?.charges ?? 0;
                  const cd = st?.cooldownRemaining ?? 0;
                  const ready = charges > 0;
                  const rechargingWhileReady = ready && cd > 0;
                  const isSignature = ab.key === 'E';
                  return (
                    <div
                      key={ab.key}
                      className={`flex w-[54px] flex-col items-center transition-opacity ${
                        ready ? 'opacity-100' : 'opacity-38'
                      }`}
                    >
                      <div
                        className="relative flex h-9 w-9 items-center justify-center"
                        style={
                          isSignature && ready
                            ? {
                                background:
                                  'radial-gradient(circle, rgba(255,255,255,0.22) 0%, transparent 72%)',
                              }
                            : undefined
                        }
                      >
                        <img
                          src={ab.iconUrl}
                          alt={ab.nameJa}
                          referrerPolicy="no-referrer"
                          className="h-7 w-7 object-contain brightness-0 invert val-icon-shadow"
                        />
                        {rechargingWhileReady ? (
                          <span className="absolute -right-2 -top-1.5 border border-[#5eead4]/60 bg-[#0b131d]/90 px-1 py-[0.5px] font-mono-tabular text-[9px] font-black leading-none text-[#5eead4]">
                            {Math.ceil(cd)}
                          </span>
                        ) : cd > 0 ? (
                          <span className="absolute inset-0 flex items-center justify-center font-mono-tabular text-xs font-black text-white">
                            {Math.ceil(cd)}
                          </span>
                        ) : null}
                      </div>

                      {/* Charge Pips Right Above Hairline */}
                      <div className="mt-0.5 flex h-[6px] items-center justify-center gap-1">
                        {Array.from({ length: Math.max(1, ab.maxCharges) }).map((_, idx) => (
                          <span
                            key={idx}
                            className={`h-[4px] w-[4px] rotate-45 ${
                              idx < charges ? 'bg-white' : 'bg-white/25'
                            }`}
                          />
                        ))}
                      </div>

                      {/* Continuous Slot Divider Line (Bright White Active Highlight for Ready Signature) */}
                      <div
                        className={`mt-0.5 h-[2px] w-full ${
                          isSignature && ready
                            ? 'bg-white shadow-[0_0_6px_rgba(255,255,255,0.85)]'
                            : 'bg-white/35'
                        }`}
                      />

                      {/* Crisp Compact Keycap Chip */}
                      <span
                        className={`mt-1 px-2 py-[1px] font-mono text-[9px] font-bold tracking-wider ${
                          isSignature && ready
                            ? 'bg-white/90 text-[#101820]'
                            : 'bg-white/20 text-white/90'
                        }`}
                      >
                        {abilityKeyLabel(ab.key as 'C' | 'Q' | 'E' | 'X')}
                      </span>
                    </div>
                  );
                })}

                {/* Ultimate [X] Slot with Horizontal Row of Tiny Diamond Pips (Matches Screenshot!) */}
                {ultAbility &&
                  (() => {
                    const st = hud.abilities.find((s) => s.key === 'X');
                    const ultCur = hud.ultPoints ?? 0;
                    const ultMax = Math.max(1, hud.ultMaxPoints ?? 7);
                    const cd = st?.cooldownRemaining ?? 0;
                    const ready = (st?.charges ?? 0) > 0 || ultCur >= ultMax;
                    return (
                      <div
                        className={`flex w-[58px] flex-col items-center transition-opacity ${
                          ready ? 'opacity-100' : 'opacity-65'
                        }`}
                      >
                        <div
                          className="relative flex h-9 w-9 items-center justify-center"
                          style={
                            ready
                              ? {
                                  background:
                                    'radial-gradient(circle, rgba(101,232,203,0.32) 0%, transparent 72%)',
                                }
                              : undefined
                          }
                        >
                          <img
                            src={ultAbility.iconUrl}
                            alt={ultAbility.nameJa}
                            referrerPolicy="no-referrer"
                            className="h-7 w-7 object-contain brightness-0 invert val-icon-shadow"
                            style={
                              ready
                                ? {
                                    filter:
                                      'brightness(0) invert(92%) sepia(28%) saturate(580%) hue-rotate(12deg) drop-shadow(0 0 6px rgba(245,200,76,0.75))',
                                  }
                                : undefined
                            }
                          />
                          {!ready && cd > 0 && (
                            <span className="absolute inset-0 flex items-center justify-center font-mono-tabular text-xs font-black text-white">
                              {Math.ceil(cd)}
                            </span>
                          )}
                        </div>

                        {/* Horizontal Row of Tiny VALORANT Diamond Ult Pips (◇◇◇◇◇◇◇) */}
                        <div className="mt-0.5 flex h-[6px] items-center justify-center gap-[3px]">
                          {Array.from({ length: ultMax }).map((_, idx) => {
                            const filled = ready || idx < ultCur;
                            return (
                              <span
                                key={idx}
                                className="h-[4px] w-[4px] rotate-45"
                                style={{
                                  backgroundColor: ready
                                    ? '#ECE8A1'
                                    : filled
                                    ? '#ffffff'
                                    : 'transparent',
                                  border: filled
                                    ? 'none'
                                    : '1px solid rgba(255,255,255,0.55)',
                                }}
                              />
                            );
                          })}
                        </div>

                        <div
                          className={`mt-0.5 h-[2px] w-full ${
                            ready
                              ? 'bg-[#ECE8A1] shadow-[0_0_6px_rgba(236,232,161,0.85)]'
                              : 'bg-white/35'
                          }`}
                        />

                        <span
                          className={`mt-1 px-2 py-[1px] font-mono text-[9px] font-bold tracking-wider ${
                            ready
                              ? 'bg-[#ECE8A1] text-[#101820]'
                              : 'bg-white/20 text-white/90'
                          }`}
                        >
                          {abilityKeyLabel('X')}
                        </span>
                      </div>
                    );
                  })()}
              </div>

              {/* Right Angled Wing Hairline (/) */}
              <svg
                width="26"
                height="44"
                viewBox="0 0 26 44"
                className="pointer-events-none shrink-0 -mx-2 mb-0.5 opacity-60"
              >
                <polyline
                  points="0,6 4,6 24,42"
                  fill="none"
                  stroke="rgba(255,255,255,0.8)"
                  strokeWidth="1.2"
                />
              </svg>

              {/* RIGHT: Clean Crisp White Mag Count + 3-Bullet Icon (iii) + Reserve Count (Matches "6 iii 39") */}
              <div
                className="flex items-end gap-2 pl-1 pb-0.5"
                style={
                  weapon.magSize > 0 && hud.ammoInMag <= Math.ceil(weapon.magSize * 0.25)
                    ? {
                        background:
                          'linear-gradient(90deg, rgba(255, 70, 85, 0) 0%, rgba(255, 70, 85, 0.34) 45%, rgba(255, 70, 85, 0) 100%)',
                      }
                    : undefined
                }
              >
                {hud.activeSlot === 4 && isCarryingSpike ? (
                  <div className="flex items-center gap-2 text-[#ECE8A1]">
                    <SpikeIconSvg className="h-6 w-6 val-icon-shadow" />
                    <span className="font-valorant text-[24px] font-bold leading-none tracking-[0.12em]">
                      SPIKE
                    </span>
                  </div>
                ) : weapon.magSize > 0 ? (
                  <div className="flex items-end gap-1.5">
                    <span
                      className={`font-valorant text-[44px] font-bold leading-[0.78] tracking-tight tabular-nums ${
                        hud.ammoInMag <= Math.ceil(weapon.magSize * 0.25)
                          ? 'text-[#FF4655]'
                          : 'text-white'
                      }`}
                    >
                      {hud.ammoInMag}
                    </span>
                    {/* 3-Bullet Vertical Icon Stack (iii) + Reserve Count */}
                    <div className="mb-0.5 flex items-center gap-1.5">
                      <svg
                        width="12"
                        height="16"
                        viewBox="0 0 12 16"
                        className="text-white/90 val-icon-shadow"
                        aria-hidden="true"
                      >
                        {[0, 4, 8].map((bx, i) => {
                          const pct = hud.ammoInMag / Math.max(1, weapon.magSize);
                          const active = pct >= (i + 1) / 3 - 0.18;
                          return (
                            <g key={i} opacity={active ? 0.95 : 0.3}>
                              <path d={`M${bx + 1.5} 1 L${bx + 2.8} 4.5 H${bx + 0.2} Z`} fill="currentColor" />
                              <rect x={bx + 0.3} y="5.2" width="2.4" height="9.8" fill="currentColor" />
                            </g>
                          );
                        })}
                      </svg>
                      <span className="font-valorant text-[20px] font-bold leading-none text-white/85 tabular-nums">
                        {hud.ammoReserve}
                      </span>
                    </div>
                  </div>
                ) : (
                  <span className="font-valorant text-3xl font-bold leading-none text-white/90">
                    ∞
                  </span>
                )}
              </div>
            </div>
          </div>

          {/* Far-Right Vertical Weapon Slot Spine (3 / 2 / 1) + Bottom-Right Minimalist ¤ Credits */}
          <div className="fixed bottom-3 right-4 flex flex-col items-end val-text-shadow">
            <div className="relative mb-6 flex flex-col items-end gap-3.5 pr-4">
              {/* Thin Vertical Right Spine Line */}
              <div className="pointer-events-none absolute right-[5px] top-2 bottom-2 w-px bg-white/30" />

              {hud.primaryWeapon && (
                <div
                  className={`relative flex flex-col items-end transition-opacity ${
                    hud.activeSlot === 1 ? 'opacity-100' : 'opacity-35'
                  }`}
                >
                  <div className="flex items-center gap-2">
                    <OfficialWeaponIcon
                      weaponId={hud.primaryWeapon}
                      variant="display"
                      invertToWhite
                      className="h-6 w-auto max-w-[106px] text-white val-icon-shadow"
                    />
                  </div>
                  {hud.activeSlot === 1 && (
                    <span className="mt-0.5 font-sans text-[10px] font-bold uppercase tracking-[0.18em] text-white">
                      {WEAPONS[hud.primaryWeapon].name}
                    </span>
                  )}
                  <span
                    className={`absolute -right-[14px] top-2 h-[7px] w-[7px] rotate-45 ${
                      hud.activeSlot === 1 ? 'bg-white shadow-[0_0_6px_#fff]' : 'bg-white/40'
                    }`}
                  />
                  <span className="absolute -right-[23px] top-1 font-mono text-[9px] font-bold text-white/75">
                    {formatKeyCode(kb.equipPrimary, true)}
                  </span>
                </div>
              )}

              {hud.hasSecondaryWeapon !== false && (
                <div
                  className={`relative flex flex-col items-end transition-opacity ${
                    hud.activeSlot === 2 ? 'opacity-100' : 'opacity-35'
                  }`}
                >
                  <div className="flex items-center gap-2">
                    <OfficialWeaponIcon
                      weaponId={hud.secondaryWeapon}
                      variant="display"
                      invertToWhite
                      className="h-6 w-auto max-w-[78px] text-white val-icon-shadow"
                    />
                  </div>
                  {hud.activeSlot === 2 && (
                    <span className="mt-0.5 font-sans text-[10px] font-bold uppercase tracking-[0.18em] text-white">
                      {WEAPONS[hud.secondaryWeapon].name}
                    </span>
                  )}
                  <span
                    className={`absolute -right-[14px] top-2 h-[7px] w-[7px] rotate-45 ${
                      hud.activeSlot === 2 ? 'bg-white shadow-[0_0_6px_#fff]' : 'bg-white/40'
                    }`}
                  />
                  <span className="absolute -right-[23px] top-1 font-mono text-[9px] font-bold text-white/75">
                    {formatKeyCode(kb.equipSecondary, true)}
                  </span>
                </div>
              )}

              <div
                className={`relative flex flex-col items-end transition-opacity ${
                  hud.activeSlot === 3 ? 'opacity-100' : 'opacity-35'
                }`}
              >
                <div className="flex items-center gap-2">
                  <OfficialWeaponIcon
                    weaponId="knife"
                    variant="display"
                    invertToWhite
                    className="h-5 w-auto max-w-[68px] text-white val-icon-shadow"
                  />
                </div>
                {hud.activeSlot === 3 && (
                  <span className="mt-0.5 font-sans text-[10px] font-bold uppercase tracking-[0.18em] text-white">
                    MELEE
                  </span>
                )}
                <span
                  className={`absolute -right-[14px] top-1.5 h-[7px] w-[7px] rotate-45 ${
                    hud.activeSlot === 3 ? 'bg-white shadow-[0_0_6px_#fff]' : 'bg-white/40'
                  }`}
                />
                <span className="absolute -right-[23px] top-0.5 font-mono text-[9px] font-bold text-white/75">
                  {formatKeyCode(kb.equipMelee, true)}
                </span>
              </div>

              {isCarryingSpike && (
                <div
                  className={`relative flex flex-col items-end text-[#ECE8A1] transition-opacity ${
                    hud.activeSlot === 4 ? 'opacity-100' : 'opacity-50'
                  }`}
                >
                  <div className="flex items-center gap-1.5">
                    <SpikeIconSvg className="h-4 w-4 val-icon-shadow" />
                    <span className="font-sans text-[10px] font-bold tracking-[0.16em]">SPIKE</span>
                  </div>
                  {hud.activeSlot === 4 && (
                    <span className="mt-0.5 font-mono text-[9px] font-semibold tracking-wider text-[#ECE8A1]/90">
                      [{formatKeyCode(kb.dropWeapon, true)}] ドロップ
                    </span>
                  )}
                  <span
                    className={`absolute -right-[14px] top-1 h-[7px] w-[7px] rotate-45 ${
                      hud.activeSlot === 4
                        ? 'bg-[#ECE8A1] shadow-[0_0_7px_#ECE8A1]'
                        : 'bg-[#ECE8A1]/50'
                    }`}
                  />
                  <span className="absolute -right-[23px] top-0 font-mono text-[9px] font-bold text-[#ECE8A1]">
                    {formatKeyCode(kb.equipSpike, true)}
                  </span>
                </div>
              )}
            </div>

            {/* Minimalist Bottom-Right ¤ Credits */}
            <div className="font-mono-tabular text-[11px] font-bold tracking-wider text-white/90">
              ¤ {hud.credits.toLocaleString()}
            </div>
          </div>
        </>
      )}

      {/* Reference-Matched Translucent VALORANT [TAB] Scoreboard (NAME | ULTIMATE | ACS | KDA | LOADOUT | CREDS | PING) */}
      {showScoreboard && (
        <div className="fixed inset-0 z-30 flex items-center justify-center p-4">
          <div
            className="w-full max-w-[920px] overflow-hidden border border-white/15 shadow-2xl"
            style={{
              backgroundColor: 'rgba(10, 16, 24, 0.90)',
            }}
          >
            {/* Column Headers Row */}
            <div className="grid grid-cols-12 items-center border-b border-white/15 bg-black/45 px-4 py-1.5 font-mono text-[10px] font-bold tracking-[0.16em] text-white/75 uppercase">
              <span className="col-span-3 pl-8">NAME</span>
              <span className="col-span-1 text-center">ULT</span>
              <span className="col-span-1 text-right">ACS</span>
              <span className="col-span-2 text-center">K D A</span>
              <span className="col-span-2 text-center">LOADOUT</span>
              <span className="col-span-2 text-right">CREDS</span>
              <span className="col-span-1 text-right">PING</span>
            </div>

            {/* Ally 5 Rows (Translucent Dark Teal) */}
            <div className="divide-y divide-white/10">
              {leftRoster
                .slice()
                .sort((a, b) => (b.acs ?? b.kills * 180) - (a.acs ?? a.kills * 180))
                .map((row) => {
                  const ag = AGENTS[row.agentId] || AGENTS.jett;
                  const ultCur = row.ultPoints ?? (row.isPlayer ? hud.ultPoints ?? 0 : 0);
                  const ultMax = row.ultMaxPoints ?? 7;
                  const ultReady = ultCur >= ultMax;
                  const pingLabel = row.isBot
                    ? 'BOT'
                    : row.pingMs !== null && row.pingMs !== undefined
                    ? `${row.pingMs}ms`
                    : '—';
                  return (
                    <div
                      key={row.id}
                      className={`grid grid-cols-12 items-center px-4 py-1.5 text-xs val-text-shadow ${
                        !row.alive ? 'opacity-50' : ''
                      }`}
                      style={{
                        backgroundColor: row.isPlayer
                          ? 'rgba(28, 128, 118, 0.68)'
                          : 'rgba(20, 88, 84, 0.56)',
                      }}
                    >
                      <div className="col-span-3 flex items-center gap-2.5 min-w-0">
                        <OfficialAgentImg
                          agentId={row.agentId}
                          variant="display"
                          alt={ag.nameJa}
                          className="h-7 w-7 shrink-0 object-contain object-bottom"
                        />
                        <span className="truncate font-display font-bold tracking-wide text-white">
                          {row.name}
                        </span>
                      </div>
                      <div className="col-span-1 text-center font-mono-tabular text-[10px] font-bold">
                        {ultReady ? (
                          <span className="text-[#ECE8A1]">RDY</span>
                        ) : (
                          <span className="text-white/85">
                            {ultCur}/{ultMax}
                          </span>
                        )}
                      </div>
                      <div className="col-span-1 text-right font-mono-tabular text-[11px] font-bold text-[#ECE8A1]">
                        {row.acs ?? 0}
                      </div>
                      <div className="col-span-2 flex items-center justify-center gap-3 font-mono-tabular text-xs font-bold text-white">
                        <span>{row.kills}</span>
                        <span className="text-white/80">{row.deaths}</span>
                        <span className="text-white/80">{row.assists}</span>
                      </div>
                      <div className="col-span-2 flex items-center justify-center gap-2">
                        <OfficialWeaponIcon
                          weaponId={row.weaponId}
                          variant="display"
                          invertToWhite
                          className="h-4 w-auto max-w-[64px] text-white"
                        />
                        {row.shield > 0 && (
                          <ShieldCrestSvg active={true} className="h-3.5 w-3.5 text-white/90" />
                        )}
                      </div>
                      <div className="col-span-2 text-right font-mono-tabular text-xs font-semibold text-white/95">
                        ¤ {row.credits.toLocaleString()}
                      </div>
                      <div className="col-span-1 text-right font-mono-tabular text-[10px] text-white/80">
                        {pingLabel}
                      </div>
                    </div>
                  );
                })}
            </div>

            {/* Middle Round-History Timeline Strip (DEF / ATK + Win Icons + Halftime Divider) */}
            <div className="border-y border-white/15 bg-black/45 px-4 py-2">
              <div className="flex items-center gap-3 text-[10px] font-mono">
                <div className="flex w-16 items-center justify-between">
                  <span className="font-bold text-white/70">
                    {myTeam === 'attackers' ? 'ATK' : 'DEF'}
                  </span>
                  <span className="font-valorant text-base font-bold text-[#18E6B8] tabular-nums">
                    {leftScore}
                  </span>
                </div>
                <div className="flex flex-1 items-center gap-1">
                  {Array.from({ length: timelineSlotCount }).map((_, idx) => {
                    const rNum = idx + 1;
                    const entry = (hud.roundHistory || []).find((r) => r.round === rNum);
                    const won = entry?.winner === myTeam;
                    return (
                      <React.Fragment key={rNum}>
                        {rNum === halftimeSplitRound && (
                          <div className="mx-1 h-4 w-px bg-white/30" />
                        )}
                        <div className="flex h-4 w-3.5 items-center justify-center">
                          {won ? (
                            <span className="text-[11px] font-black text-[#18E6B8]">
                              {entry?.reason === 'defuse'
                                ? '✦'
                                : entry?.reason === 'spike'
                                ? '▲'
                                : '✕'}
                            </span>
                          ) : (
                            <span className="h-1 w-1 rounded-full bg-white/25" />
                          )}
                        </div>
                      </React.Fragment>
                    );
                  })}
                </div>
                <span
                  className={`text-[9px] font-bold tracking-widest uppercase ${
                    resolvedQueue === 'competitive' ? 'text-[#f5d16c]' : 'text-white/55'
                  }`}
                >
                  {queueLabel} · {mapDef.codename}
                </span>
              </div>

              <div className="mt-1 flex items-center gap-3 text-[10px] font-mono">
                <div className="flex w-16 items-center justify-between">
                  <span className="font-bold text-white/70">
                    {enemyTeam === 'attackers' ? 'ATK' : 'DEF'}
                  </span>
                  <span className="font-valorant text-base font-bold text-[#FF4655] tabular-nums">
                    {rightScore}
                  </span>
                </div>
                <div className="flex flex-1 items-center gap-1">
                  {Array.from({ length: timelineSlotCount }).map((_, idx) => {
                    const rNum = idx + 1;
                    const entry = (hud.roundHistory || []).find((r) => r.round === rNum);
                    const won = entry?.winner === enemyTeam;
                    return (
                      <React.Fragment key={rNum}>
                        {rNum === halftimeSplitRound && (
                          <div className="mx-1 h-4 w-px bg-white/30" />
                        )}
                        <div className="flex h-4 w-3.5 items-center justify-center">
                          {won ? (
                            <span className="text-[11px] font-black text-[#FF4655]">
                              {entry?.reason === 'defuse'
                                ? '✦'
                                : entry?.reason === 'spike'
                                ? '▲'
                                : '✕'}
                            </span>
                          ) : (
                            <span className="h-1 w-1 rounded-full bg-white/25" />
                          )}
                        </div>
                      </React.Fragment>
                    );
                  })}
                </div>
                <span className="text-[9px] text-white/55 tracking-widest">
                  R{hud.roundNumber}
                </span>
              </div>
            </div>

            {/* Enemy 5 Rows (Translucent Dark Red) */}
            <div className="divide-y divide-white/10">
              {rightRoster
                .slice()
                .sort((a, b) => (b.acs ?? b.kills * 180) - (a.acs ?? a.kills * 180))
                .map((row) => {
                  const ag = AGENTS[row.agentId] || AGENTS.jett;
                  const ultCur = row.ultPoints ?? 0;
                  const ultMax = row.ultMaxPoints ?? 7;
                  const ultReady = ultCur >= ultMax;
                  const pingLabel = row.isBot
                    ? 'BOT'
                    : row.pingMs !== null && row.pingMs !== undefined
                    ? `${row.pingMs}ms`
                    : '—';
                  return (
                    <div
                      key={row.id}
                      className={`grid grid-cols-12 items-center px-4 py-1.5 text-xs val-text-shadow ${
                        !row.alive ? 'opacity-50' : ''
                      }`}
                      style={{ backgroundColor: 'rgba(128, 38, 48, 0.58)' }}
                    >
                      <div className="col-span-3 flex items-center gap-2.5 min-w-0">
                        <OfficialAgentImg
                          agentId={row.agentId}
                          variant="display"
                          alt={ag.nameJa}
                          className="h-7 w-7 shrink-0 object-contain object-bottom"
                        />
                        <span className="truncate font-display font-bold tracking-wide text-white">
                          {row.name}
                        </span>
                      </div>
                      <div className="col-span-1 text-center font-mono-tabular text-[10px] font-bold">
                        {ultReady ? (
                          <span className="text-[#ECE8A1]">RDY</span>
                        ) : (
                          <span className="text-white/85">
                            {ultCur}/{ultMax}
                          </span>
                        )}
                      </div>
                      <div className="col-span-1 text-right font-mono-tabular text-[11px] font-bold text-[#ECE8A1]">
                        {row.acs ?? 0}
                      </div>
                      <div className="col-span-2 flex items-center justify-center gap-3 font-mono-tabular text-xs font-bold text-white">
                        <span>{row.kills}</span>
                        <span className="text-white/80">{row.deaths}</span>
                        <span className="text-white/80">{row.assists}</span>
                      </div>
                      <div className="col-span-2 flex items-center justify-center gap-2 text-white/50">
                        {hud.myRole === 'spectator' ? (
                          <OfficialWeaponIcon
                            weaponId={row.weaponId}
                            variant="display"
                            invertToWhite
                            className="h-4 w-auto max-w-[64px] text-white"
                          />
                        ) : (
                          <span className="font-mono text-[10px]">—</span>
                        )}
                      </div>
                      <div className="col-span-2 text-right font-mono-tabular text-xs font-semibold text-white/85">
                        ¤ {row.credits.toLocaleString()}
                      </div>
                      <div className="col-span-1 text-right font-mono-tabular text-[10px] text-white/80">
                        {pingLabel}
                      </div>
                    </div>
                  );
                })}
            </div>

            {/* Bottom Strip */}
            <div className="border-t border-white/15 bg-black/50 py-1 text-center font-mono text-[10px] tracking-[0.22em] text-white/70">
              [ TAB ] SCOREBOARD · {mapDef.nameJa}
            </div>
          </div>
        </div>
      )}

      {/* Tactical Ping Wheel Overlay ([G] Key) */}
      {showPlayerHud && pingWheelOpen && (
        <div className="pointer-events-auto fixed inset-0 z-40 flex items-center justify-center bg-black/45">
          <div className="w-[360px] border border-white/20 bg-[#0b131f]/96 p-4 shadow-2xl">
            <div className="mb-3 flex items-center justify-between border-b border-white/10 pb-2">
              <div>
                <div className="text-[10px] font-bold tracking-[0.22em] text-[#65e8cb]">
                  TACTICAL PING WHEEL
                </div>
                <div className="text-xs font-bold text-white">照準位置へ戦術ピンを配置</div>
              </div>
              <button
                type="button"
                onClick={onClosePingWheel}
                className="cursor-pointer border border-white/15 px-2 py-0.5 text-[10px] font-bold text-white/75 hover:bg-white/10"
              >
                閉じる [G]
              </button>
            </div>
            <div className="grid grid-cols-2 gap-2">
              {PING_OPTIONS.map((opt) => (
                <button
                  key={opt.type}
                  type="button"
                  onClick={() => {
                    onPlacePing?.(opt.type);
                    onClosePingWheel?.();
                  }}
                  className="flex cursor-pointer items-center gap-2.5 border border-white/15 bg-[#121e2b] px-3 py-2.5 text-left transition hover:border-white/50 hover:bg-[#19293a]"
                >
                  <span
                    className="flex h-6 w-6 shrink-0 items-center justify-center font-mono text-xs font-black text-[#090e15]"
                    style={{ backgroundColor: opt.color }}
                  >
                    {opt.short}
                  </span>
                  <span className="text-xs font-bold text-white">{opt.label}</span>
                </button>
              ))}
            </div>
            <div className="mt-3 flex items-center justify-between border-t border-white/10 pt-2.5">
              <button
                type="button"
                onClick={() => {
                  onClearPings?.();
                  onClosePingWheel?.();
                }}
                className="cursor-pointer border border-white/15 bg-white/5 px-3 py-1 text-[11px] font-bold text-white/75 hover:bg-white/15"
              >
                自分のピンを消去
              </button>
              <span className="font-mono text-[10px] text-white/45">[Z] で即時クイックピン</span>
            </div>
          </div>
        </div>
      )}

      {/* Expanded Interactive Tactical Map Overlay ([N] Key) */}
      {tacticalMapOpen && (
        <div className="pointer-events-auto fixed inset-0 z-40 flex items-center justify-center bg-[#060a10]/82 p-4">
          <div className="flex flex-col gap-3 border border-white/20 bg-[#0b131f] p-4 shadow-2xl">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-2.5">
              <div>
                <div className="text-[10px] font-bold tracking-[0.22em] text-[#65e8cb]">
                  TACTICAL MAP · {mapDef.codename}
                </div>
                <div className="text-xs text-white/75">
                  マップ上の任意地点をクリックして戦術ピンを配置（未視認の敵は表示されません）
                </div>
              </div>
              <button
                type="button"
                onClick={onToggleTacticalMap}
                className="cursor-pointer border border-white/20 bg-white/10 px-3 py-1 text-xs font-bold text-white hover:bg-white/20"
              >
                閉じる [N]
              </button>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1.5">
                {PING_OPTIONS.map((opt) => (
                  <button
                    key={opt.type}
                    type="button"
                    onClick={() => setMapPingType(opt.type)}
                    className={`cursor-pointer border px-2.5 py-1 text-[11px] font-bold transition ${
                      mapPingType === opt.type
                        ? 'text-[#090e15]'
                        : 'border-white/15 bg-[#121e2b] text-white/80 hover:border-white/40'
                    }`}
                    style={
                      mapPingType === opt.type
                        ? { backgroundColor: opt.color, borderColor: opt.color }
                        : undefined
                    }
                  >
                    {opt.short} {opt.label}
                  </button>
                ))}
              </div>
              <button
                type="button"
                onClick={() => onClearPings?.()}
                className="cursor-pointer border border-white/15 bg-white/5 px-2.5 py-1 text-[11px] font-bold text-white/75 hover:bg-white/15"
              >
                ピン消去
              </button>
            </div>

            <div className="flex flex-wrap items-start justify-center gap-4">
              <Minimap
                hud={hud}
                pings={hud.pings}
                jammed={hud.minimapJammed}
                interactive
                showVisionCones={settings?.minimapVisionCones !== false}
                showCallouts={settings?.minimapShowCallouts !== false}
                scale={2.1}
                onMapClick={(wx, wz) => onPlacePing?.(mapPingType, { x: wx, z: wz })}
              />
              <MapMarkerEditor
                mapId={hud.mapId}
                playerPos={{ x: hud.playerPos.x, y: 0, z: hud.playerPos.z }}
                playerTeam={hud.playerTeam}
              />
            </div>
          </div>
        </div>
      )}
      </div>
    </>
  );
};

export const HudOverlay = React.memo(HudOverlayInner);
