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
  getFlashOverlayStyle,
  getValorantKillTierTheme,
  OfficialAgentImg,
  OfficialWeaponIcon,
  ShieldCrestSvg,
  SpikeIconSvg,
  ValorantKillMedallionSvg,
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
          className={`relative h-10 w-10 overflow-hidden transition-opacity ${
            p.alive ? 'opacity-100' : 'opacity-40'
          }`}
          style={{
            background: p.alive
              ? isAllySide
                ? 'linear-gradient(180deg, rgba(24,230,184,0.14) 0%, rgba(16,32,36,0.48) 100%)'
                : 'linear-gradient(180deg, rgba(255,70,85,0.16) 0%, rgba(42,16,22,0.52) 100%)'
              : 'rgba(10, 14, 20, 0.45)',
            borderBottom: `2px solid ${
              !p.alive
                ? 'rgba(255,255,255,0.15)'
                : ultReady
                ? '#ECE8A1'
                : isAllySide
                ? 'rgba(24,230,184,0.55)'
                : 'rgba(255,70,85,0.55)'
            }`,
          }}
        >
          <OfficialAgentImg
            agentId={p.agentId}
            variant="display"
            alt={ag.nameJa}
            className={`h-full w-full object-contain object-bottom val-icon-shadow ${p.alive ? '' : 'grayscale brightness-50'}`}
          />
          {!p.alive && (
            <div className="absolute inset-0 flex items-center justify-center font-valorant text-2xl font-bold text-[#FF4655] val-text-shadow">
              ×
            </div>
          )}
          {/* Thin HP bar right along the bottom edge */}
          {p.alive && (
            <div className="absolute bottom-0 left-0 right-0 h-[3px] bg-black/55">
              <div
                className={isAllySide ? 'h-full bg-[#18E6B8]' : 'h-full bg-[#FF4655]'}
                style={{ width: `${hpPct}%` }}
              />
            </div>
          )}
        </div>
        {/* White Spike Icon floating underneath carrier */}
        {isCarrier && (
          <div className="mt-1 flex items-center justify-center text-[#ECE8A1] val-icon-shadow">
            <SpikeIconSvg className="h-4 w-4" />
          </div>
        )}
      </div>
    );
  };

  const hudOpacity = settings?.hudOpacity ?? 1;
  const hudScale = settings?.hudScale ?? 1;
  const showCombatReport = settings?.showCombatReport !== false;

  return (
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
      {showPlayerHud && hud.blindFlash > 0 && (() => {
        const flashPresentation = getFlashOverlayStyle(
          hud.blindFlash,
          settings?.flashScreenMode ?? 'full'
        );
        return (
          <div
            className="fixed inset-0 flex items-center justify-center"
            style={{
              background: flashPresentation.background,
              opacity: flashPresentation.opacity,
            }}
          >
            {flashPresentation.isGrayMode && hud.blindFlash > 0.25 && (
              <div className="font-mono text-xs font-bold tracking-[0.38em] text-white/35">
                BLINDED
              </div>
            )}
          </div>
        );
      })()}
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
            opacity: Math.min(0.68, hud.inSmokeIntensity ?? 0),
            background:
              'radial-gradient(circle at 50% 50%, rgba(56, 72, 88, 0.36) 0%, rgba(30, 42, 54, 0.58) 78%, rgba(20, 30, 40, 0.72) 100%)',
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

      {/* Operator / Marshal / Outlaw Sniper Scope Overlay */}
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

      {/* Top-Left: Frameless Circular Tactical Radar + Subtle Ping Callouts */}
      <div className="fixed left-4 top-3 flex flex-col gap-1.5">
        <Minimap
          hud={hud}
          pings={hud.pings}
          jammed={hud.minimapJammed}
          sizePx={settings?.minimapSize ?? 212}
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

      {/* Top-Center: Reference-Matched Translucent Trapezoid Timer + Geometric V Line + Teal/Red Score Plates + 5v5 Portraits */}
      <div className="fixed left-1/2 top-2 -translate-x-1/2">
        {hud.mode === 'practice' ? (
          <div
            className="flex items-center gap-5 px-6 py-1.5 val-text-shadow"
            style={{
              background: 'linear-gradient(90deg, transparent, rgba(16,28,38,0.48), transparent)',
            }}
          >
            <span className="font-valorant text-sm font-bold tracking-[0.22em] text-[#18E6B8]">
              PRACTICE RANGE · {mapDef.codename}
            </span>
            <span className="font-mono text-[10px] text-white/75">
              [F2] 設定 · [B] 武器変更 · [ESC] メニュー
            </span>
          </div>
        ) : hud.mode === 'deathmatch' ? (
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
            <div className="flex items-start gap-1.5">
              {/* Ally Portraits (Left) */}
              <div className="hidden items-start gap-1 pt-0.5 md:flex">
                {leftRoster.slice(0, 5).map((p) => renderPortraitTile(p, true))}
              </div>

              {/* Translucent Teal Ally Score Plate */}
              <div
                className="flex h-10 min-w-[44px] items-center justify-center px-2.5 val-text-shadow"
                style={{
                  background:
                    'linear-gradient(135deg, rgba(24,230,184,0.28) 0%, rgba(16,44,46,0.44) 100%)',
                  clipPath: 'polygon(0 0, 100% 0, 100% 100%, 10% 100%)',
                }}
              >
                <span className="font-valorant text-[28px] font-bold leading-none text-[#18E6B8] tabular-nums">
                  {leftScore}
                </span>
              </div>

              {/* Translucent Tapered Trapezoid Center Timer OR Planted Spike Diamond */}
              <div className="relative flex flex-col items-center">
                <div
                  className="val-trapezoid-timer flex h-10 min-w-[94px] items-center justify-center px-5 val-text-shadow"
                  style={{
                    backgroundColor:
                      hud.spikeState === 'planted'
                        ? 'rgba(180, 30, 46, 0.72)'
                        : 'rgba(14, 22, 32, 0.78)',
                  }}
                >
                  {hud.spikeState === 'planted' ? (
                    <div className="flex items-center gap-1.5">
                      <SpikeIconSvg className="h-4 w-4 text-[#FF4655] animate-pulse" />
                      <span className="font-valorant text-2xl font-bold leading-none text-white tabular-nums">
                        {hud.spikeFuseRemaining.toFixed(1)}
                      </span>
                    </div>
                  ) : (
                    <span
                      className={`font-valorant text-[26px] font-bold leading-none tracking-[0.04em] tabular-nums ${
                        hud.phaseTimer < 15 && hud.phase === 'combat'
                          ? 'text-[#FF4655]'
                          : 'text-white'
                      }`}
                    >
                      {formatTimer(hud.phaseTimer, hud.phase === 'combat')}
                    </span>
                  )}
                </div>

                {/* Delicate VALORANT Geometric V-Ornament Hairline below timer */}
                <svg
                  width="116"
                  height="16"
                  viewBox="0 0 116 16"
                  className="-mt-0.5 pointer-events-none opacity-65"
                >
                  <polyline
                    points="2,1 46,1 58,13 70,1 114,1"
                    fill="none"
                    stroke="rgba(255,255,255,0.65)"
                    strokeWidth="1"
                  />
                  <polygon points="58,6 61,9 58,12 55,9" fill="rgba(255,255,255,0.75)" />
                </svg>
                {hud.phase === 'buy' && (
                  <span className="-mt-1 font-mono text-[9px] font-bold tracking-[0.22em] text-[#ECE8A1] val-text-shadow">
                    {resolvedQueue === 'competitive' ? 'COMPETITIVE · BUY' : 'BUY PHASE'}
                  </span>
                )}
              </div>

              {/* Translucent Coral-Red Enemy Score Plate */}
              <div
                className="flex h-10 min-w-[44px] items-center justify-center px-2.5 val-text-shadow"
                style={{
                  background:
                    'linear-gradient(225deg, rgba(255,70,85,0.32) 0%, rgba(56,20,26,0.46) 100%)',
                  clipPath: 'polygon(0 0, 100% 0, 90% 100%, 0 100%)',
                }}
              >
                <span className="font-valorant text-[28px] font-bold leading-none text-[#FF4655] tabular-nums">
                  {rightScore}
                </span>
              </div>

              {/* Enemy Portraits (Right) */}
              <div className="hidden items-start gap-1 pt-0.5 md:flex">
                {rightRoster.slice(0, 5).map((p) => renderPortraitTile(p, false))}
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

      {/* Top-Right: Reference-Matched Diagonal-Split Translucent Teal/Red Kill Feed Banners */}
      <div className="fixed right-4 top-3 flex flex-col items-end gap-1">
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
          const leftBg = killerIsAlly ? 'rgba(102, 195, 169, 0.80)' : 'rgba(241, 91, 86, 0.82)';
          const rightBg = victimIsAlly ? 'rgba(102, 195, 169, 0.80)' : 'rgba(241, 91, 86, 0.82)';
          const isSelfKill = entry.killerName === 'YOU';
          const killerAgent = findAgentByName(entry.killerName);
          const victimAgent = findAgentByName(entry.victimName);

          return (
            <div
              key={entry.id}
              className="val-killfeed-enter flex h-7 items-center gap-2 px-1.5 text-[11px] val-text-shadow"
              style={{
                background: `linear-gradient(108deg, ${leftBg} 0%, ${leftBg} 49%, ${rightBg} 51%, ${rightBg} 100%)`,
                border: isSelfKill ? '1px solid rgba(231, 236, 119, 0.88)' : undefined,
              }}
            >
              {/* Killer Portrait + Name + Optional Assist / First Blood */}
              <OfficialAgentImg
                agentId={killerAgent}
                variant="display"
                alt={entry.killerName}
                className="h-6 w-6 object-contain object-bottom val-icon-shadow"
              />
              <span className="font-display font-bold tracking-wide text-white">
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

              {/* White Weapon Silhouette / Ability Tag + Headshot Glyph */}
              <span className="flex items-center gap-1 px-1.5">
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
                    className="h-3.5 w-auto max-w-[54px] text-white val-icon-shadow"
                  />
                )}
                {entry.headshot && (
                  <svg
                    width="13"
                    height="13"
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

              {/* Victim Name + Portrait */}
              <span className="font-display font-bold tracking-wide text-white">
                {entry.victimName}
              </span>
              <OfficialAgentImg
                agentId={victimAgent}
                variant="display"
                alt={entry.victimName}
                className="h-6 w-6 object-contain object-bottom val-icon-shadow"
              />
            </div>
          );
        })}
      </div>

      {/* Center Authentic VALORANT Crosshair + AimPro Counter-Strafe Precision Ticks */}
      {((showPlayerHud && hud.playerAlive && !hud.isScoped) ||
        (hud.spectating && hud.spectateCameraMode === 'pov' && hud.spectateTargetId)) && (
        <div className="fixed left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2">
          <ValorantCrosshairRenderer
            crosshair={
              hud.isAds && settings?.useSeparateAdsCrosshair && settings?.adsCrosshair
                ? settings.adsCrosshair
                : crosshair
            }
            movementErrorPx={showPlayerHud ? (hud.movementErrorPx ?? 0) : 0}
            firingErrorPx={showPlayerHud ? (hud.firingErrorPx ?? 0) : 0}
          />

          {showPlayerHud && hud.currentWeapon !== 'knife' && (() => {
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
              [{formatKeyCode(kb.equipSpike, true)}] または [{formatKeyCode(kb.signatureAbility, true)}] 長押しでスパイクを設置
            </div>
          )}

          {!hud.actionLabel && hud.canDefuse && (
            <div
              className="border border-[#4fd1c5] px-4 py-1.5 text-xs font-bold text-[#ece8e1]"
              style={{ backgroundColor: 'rgba(13, 21, 31, 0.9)' }}
            >
              [{formatKeyCode(kb.equipSpike, true)}] または [{formatKeyCode(kb.signatureAbility, true)}] 長押しでスパイクを解除 {hud.spikeHalfDefused ? '(ハーフ済 · 残り3.5s)' : ''}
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

          {hud.detainActive && (
            <div
              className="border border-red-500 px-3 py-1 text-xs font-bold text-red-200"
              style={{ backgroundColor: 'rgba(40, 10, 14, 0.94)' }}
            >
              拘束 (DETAINED) — 移動・射撃・スキル封印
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
              KILL CONTRACT — 1対1 異空間決闘中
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

      {/* Round / Match Banner (High-Impact Tactical Presentation) */}
      {hud.roundBanner && (() => {
        const bannerText = `${hud.roundBanner.title} ${hud.roundBanner.subtitle}`.toUpperCase();
        const specialTag =
          hud.roundBanner.badge ||
          (bannerText.includes('CLUTCH')
            ? 'CLUTCH'
            : bannerText.includes('FLAWLESS')
            ? 'FLAWLESS'
            : bannerText.includes('ACE')
            ? 'ACE'
            : bannerText.includes('OVERTIME')
            ? 'OVERTIME'
            : bannerText.includes('MATCH POINT') || bannerText.includes('マッチポイント')
            ? 'MATCH POINT'
            : bannerText.includes('SWAP') || bannerText.includes('攻守交代')
            ? 'SIDE SWAP'
            : null);
        return (
          <div
            key={hud.roundBanner.eventId ?? hud.roundBanner.title}
            className="pointer-events-none fixed left-1/2 top-24 -translate-x-1/2 text-center rp-banner-enter"
          >
            <div
              className={`relative border-y-2 px-14 py-3.5 shadow-2xl ${
                hud.roundBanner.tone === 'attackers'
                  ? 'border-[#4fd1c5] shadow-[#4fd1c5]/20'
                  : hud.roundBanner.tone === 'defenders'
                  ? 'border-[#ff4655] shadow-[#ff4655]/25'
                  : 'border-[#ece8e1]/45'
              }`}
              style={{ backgroundColor: 'rgba(11, 18, 28, 0.94)' }}
            >
              <div className="flex items-center justify-center gap-2.5">
                <span
                  className={`text-[10px] font-mono font-bold tracking-[0.34em] uppercase ${
                    hud.roundBanner.tone === 'attackers'
                      ? 'text-[#65e8cb]'
                      : hud.roundBanner.tone === 'defenders'
                      ? 'text-[#ff4655]'
                      : 'text-white/60'
                  }`}
                >
                  {hud.phase === 'matchEnd' ? 'MATCH RESULT' : `ROUND ${hud.roundNumber}`}
                </span>
                {specialTag && (
                  <span className="border border-amber-300/60 bg-amber-300/15 px-1.5 py-0.5 font-mono text-[9px] font-black tracking-[0.2em] text-amber-300">
                    {specialTag}
                  </span>
                )}
              </div>
              <div className="mt-0.5 font-valorant text-5xl font-bold leading-none tracking-[0.14em] text-[#ece8e1]">
                {hud.roundBanner.title}
              </div>
              <div className="mt-1.5 text-xs font-semibold tracking-wider text-[#cbd5e1]">
                {hud.roundBanner.subtitle}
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

      {/* Authentic Animated Winged VALORANT Kill Banner (Bottom-Center Expanding Geometric Wings + Skull + 1..5 Streak) */}
      {showPlayerHud &&
        settings?.killIconEnabled !== false &&
        hud.killStreakBanner &&
        Date.now() - hud.killStreakBanner.timestamp <
          (hud.killStreakBanner.count >= 5 ? 4200 : 2800) && (() => {
          const kb = hud.killStreakBanner;
          const isAce = kb.count >= 5;
          const tier = getValorantKillTierTheme(kb.count);
          const weaponName =
            kb.weaponId && kb.weaponId !== 'ability' && kb.weaponId !== 'spike'
              ? WEAPONS[kb.weaponId]?.name.toUpperCase()
              : kb.weaponId
              ? kb.weaponId.toUpperCase()
              : null;
          return (
            <div
              key={kb.eventId ?? kb.timestamp}
              className="val-killbanner-enter pointer-events-none fixed bottom-28 left-1/2 flex flex-col items-center"
            >
              {isAce ? (
                <div className="mb-1 px-4 py-0.5 font-mono text-[11px] font-black tracking-[0.34em] text-[#ECE8A1] val-text-shadow">
                  ACE · 5 KILLS
                </div>
              ) : kb.isFinalKill ? (
                <div className="mb-1 px-3 py-0.5 font-mono text-[10px] font-black tracking-[0.28em] text-[#ECE8A1] val-text-shadow">
                  FINAL KILL
                </div>
              ) : kb.isFirstBlood ? (
                <div className="mb-1 px-3 py-0.5 font-mono text-[10px] font-black tracking-[0.28em] text-[#FF4655] val-text-shadow">
                  FIRST BLOOD
                </div>
              ) : null}

              {/* Expanding Geometric Wing Emblem + Central Skull */}
              <div className="relative flex items-center justify-center">
                {/* Left Geometric Expanding Wing */}
                <svg
                  width="92"
                  height="36"
                  viewBox="0 0 92 36"
                  className="val-wing-l -mr-4 val-icon-shadow"
                >
                  <polygon
                    points="92,16 32,6 6,16 36,20"
                    fill={tier.primary}
                    opacity="0.82"
                  />
                  <polygon
                    points="88,22 44,24 22,30 56,28"
                    fill={tier.primary}
                    opacity="0.48"
                  />
                </svg>

                <ValorantKillMedallionSvg
                  count={kb.count}
                  headshot={kb.headshot}
                  className={
                    isAce
                      ? 'relative z-10 h-28 w-36'
                      : kb.headshot
                        ? 'relative z-10 h-24 w-28'
                        : 'relative z-10 h-20 w-24'
                  }
                />

                {/* Right Geometric Expanding Wing */}
                <svg
                  width="92"
                  height="36"
                  viewBox="0 0 92 36"
                  className="val-wing-r -ml-4 val-icon-shadow"
                >
                  <polygon
                    points="0,16 60,6 86,16 56,20"
                    fill={tier.primary}
                    opacity="0.82"
                  />
                  <polygon
                    points="4,22 48,24 70,30 36,28"
                    fill={tier.primary}
                    opacity="0.48"
                  />
                </svg>
              </div>

              {/* Streak Emblem Pips + Label (Frameless Translucent Strip) */}
              <div
                className="-mt-1 flex items-center gap-2.5 px-5 py-0.5 val-text-shadow"
                style={{
                  background: `linear-gradient(90deg, transparent 0%, rgba(12,20,28,0.65) 22%, rgba(12,20,28,0.65) 78%, transparent 100%)`,
                }}
              >
                <div className="flex items-center gap-1">
                  {Array.from({ length: Math.min(5, Math.max(1, kb.count)) }).map((_, idx) => (
                    <span
                      key={idx}
                      className="h-2 w-2 rotate-45"
                      style={{
                        backgroundColor: tier.primary,
                        boxShadow: `0 0 8px ${tier.glow}`,
                      }}
                    />
                  ))}
                </div>
                <span
                  className={`font-valorant font-bold leading-none ${
                    isAce ? 'text-3xl tracking-[0.22em]' : 'text-xl tracking-[0.16em]'
                  }`}
                  style={{ color: tier.primary }}
                >
                  {tier.label}
                </span>
                {kb.headshot && (
                  <span className="border border-[#FF4655]/75 bg-[#FF4655]/25 px-1.5 py-0.5 font-mono text-[10px] font-black tracking-widest text-[#FACC15] shadow-[0_0_10px_rgba(255,70,85,0.45)]">
                    HEADSHOT
                  </span>
                )}
              </div>
              {(kb.victimName || weaponName) && (
                <div className="mt-0.5 font-mono text-[10px] tracking-wider text-white/80 val-text-shadow">
                  {kb.victimName ? `${kb.victimName}` : ''}
                  {kb.victimName && weaponName ? ' · ' : ''}
                  {weaponName || ''}
                </div>
              )}
            </div>
          );
        })()}

      {/* Right-Side Tactical Combat Report (Shown on Death or Round End) */}
      {showCombatReport &&
        (!hud.playerAlive || hud.phase === 'roundEnd') &&
        hud.combatReport &&
        hud.combatReport.length > 0 && (
          <div
            className="fixed right-4 top-1/2 -translate-y-1/2 w-76 border border-white/20 p-3 shadow-2xl rp-screen-enter"
            style={{ backgroundColor: 'rgba(11, 17, 26, 0.94)' }}
          >
            <div className="flex items-center justify-between border-b border-white/15 pb-1.5 mb-2">
              <span className="font-display text-xs font-bold tracking-[0.18em] text-[#ff4655] uppercase">
                COMBAT REPORT
              </span>
              <span className="text-[10px] text-white/50">ダメージ詳細</span>
            </div>
            <div className="grid grid-cols-12 text-[9px] font-mono uppercase text-white/45 pb-1 border-b border-white/10">
              <span className="col-span-4 text-left">与ダメ (DEALT)</span>
              <span className="col-span-4 text-center">OPPONENT</span>
              <span className="col-span-4 text-right">被ダメ (TAKEN)</span>
            </div>
            <div className="divide-y divide-white/10 max-h-64 overflow-y-auto">
              {hud.combatReport.map((entry) => {
                const oppAg = AGENTS[entry.opponentAgent] || AGENTS.jett;
                const dealtHits =
                  entry.hitsDealt.head + entry.hitsDealt.body + entry.hitsDealt.leg;
                const takenHits =
                  entry.hitsTaken.head + entry.hitsTaken.body + entry.hitsTaken.leg;
                return (
                  <div
                    key={entry.opponentName}
                    className="grid grid-cols-12 items-center py-2 text-xs font-mono tabular-nums"
                  >
                    {/* Dealt + Hit-Zone Dots */}
                    <div className="col-span-4 text-left">
                      <div className="text-base font-bold text-[#4fd1c5] leading-none">
                        {entry.dmgDealt}
                      </div>
                      <div className="text-[9px] text-white/55 mt-0.5">
                        {dealtHits} HIT{entry.hitsDealt.head > 0 ? ` · ${entry.hitsDealt.head} HS` : ''}
                      </div>
                      <div className="mt-1 flex items-center gap-1 text-[8px] text-white/60">
                        <span className={entry.hitsDealt.head > 0 ? 'text-[#ff4655] font-bold' : ''}>
                          H:{entry.hitsDealt.head}
                        </span>
                        <span className={entry.hitsDealt.body > 0 ? 'text-[#18e6b8]' : ''}>
                          B:{entry.hitsDealt.body}
                        </span>
                        <span>L:{entry.hitsDealt.leg}</span>
                      </div>
                    </div>

                    {/* Opponent Center */}
                    <div className="col-span-4 flex flex-col items-center justify-center text-center">
                      <OfficialAgentImg
                        agentId={entry.opponentAgent}
                        variant="display"
                        alt={oppAg.nameJa}
                        className="w-7 h-7 object-cover border border-white/20"
                      />
                      <span className="text-[10px] font-sans font-bold text-[#ece8e1] truncate max-w-[85px] mt-0.5">
                        {entry.opponentName}
                      </span>
                    </div>

                    {/* Taken + Hit-Zone Dots */}
                    <div className="col-span-4 text-right">
                      <div className="text-base font-bold text-[#ff4655] leading-none">
                        {entry.dmgTaken}
                      </div>
                      <div className="text-[9px] text-white/55 mt-0.5">
                        {takenHits} HIT{entry.hitsTaken.head > 0 ? ` · ${entry.hitsTaken.head} HS` : ''}
                      </div>
                      <div className="mt-1 flex items-center justify-end gap-1 text-[8px] text-white/60">
                        <span className={entry.hitsTaken.head > 0 ? 'text-[#ff4655] font-bold' : ''}>
                          H:{entry.hitsTaken.head}
                        </span>
                        <span>B:{entry.hitsTaken.body}</span>
                        <span>L:{entry.hitsTaken.leg}</span>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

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

      {/* Reference-Matched Frameless Floating Bottom HUD (Zero Dark Boxes!) */}
      {showPlayerHud && (
        <>
          {/* Bottom-Center Floating Cluster: [Shield + HP]  /  [C Q E X Abilities]  /  [Ammo + Stance] */}
          <div className="fixed bottom-4 left-1/2 flex -translate-x-1/2 items-end gap-5 val-text-shadow">
            {/* LEFT: Hex Shield + Oversized White HP with AimPro Low-HP Alert Glow */}
            <div
              className="flex items-end gap-2.5 px-2.5 py-1"
              style={
                hud.hp <= 25
                  ? {
                      background:
                        'linear-gradient(90deg, rgba(255, 70, 85, 0.0) 0%, rgba(255, 70, 85, 0.36) 55%, rgba(255, 70, 85, 0.0) 100%)',
                    }
                  : undefined
              }
            >
              <div className="relative flex h-9 w-9 items-center justify-center val-icon-shadow">
                <ShieldCrestSvg
                  active={hud.shield > 0}
                  className={`h-8 w-8 ${hud.shield > 0 ? 'text-white/90' : 'text-white/30'}`}
                />
                <span
                  className={`absolute font-valorant text-[13px] font-bold leading-none tabular-nums ${
                    hud.shield > 0 ? 'text-white' : 'text-white/40'
                  }`}
                >
                  {hud.shield}
                </span>
              </div>
              <span
                className={`font-valorant text-[54px] font-bold leading-[0.8] tracking-tight tabular-nums ${
                  hud.hp <= 25 ? 'text-[#FF4655]' : 'text-white'
                }`}
              >
                {hud.hp}
              </span>
            </div>

            {/* Subtle Diagonal Hairline Divider */}
            <div className="mb-2 h-8 w-px rotate-[22deg] bg-white/30" />

            {/* CENTER: 4 Pure-White Ability Icons + Charge Bars + Keycaps + Dotted Ult Gauge */}
            <div className="flex items-end gap-5 pb-0.5">
              {basicAbilities.map((ab) => {
                const st = hud.abilities.find((s) => s.key === ab.key);
                const charges = st?.charges ?? 0;
                const cd = st?.cooldownRemaining ?? 0;
                const ready = charges > 0 && cd <= 0;
                return (
                  <div
                    key={ab.key}
                    className={`flex flex-col items-center transition-opacity ${
                      ready ? 'opacity-100' : 'opacity-40'
                    }`}
                  >
                    <div className="relative flex h-9 w-9 items-center justify-center">
                      <img
                        src={ab.iconUrl}
                        alt={ab.nameJa}
                        referrerPolicy="no-referrer"
                        className="h-8 w-8 object-contain brightness-0 invert val-icon-shadow"
                      />
                      {cd > 0 && (
                        <span className="absolute inset-0 flex items-center justify-center font-mono-tabular text-xs font-black text-white">
                          {Math.ceil(cd)}
                        </span>
                      )}
                    </div>
                    {/* Charge Pips */}
                    <div className="mt-1 flex items-center gap-1">
                      {Array.from({ length: Math.max(1, ab.maxCharges) }).map((_, idx) => (
                        <span
                          key={idx}
                          className={`h-[3px] w-2.5 ${
                            idx < charges ? 'bg-white' : 'bg-white/25'
                          }`}
                        />
                      ))}
                    </div>
                    <span className="mt-0.5 px-1.5 py-[1px] font-mono text-[9px] font-bold tracking-wider text-white/85 bg-black/25">
                      {abilityKeyLabel(ab.key as 'C' | 'Q' | 'E' | 'X')}
                    </span>
                  </div>
                );
              })}

              {/* Ultimate [X] Slot with Circular Dotted Gold Gauge */}
              {ultAbility &&
                (() => {
                  const st = hud.abilities.find((s) => s.key === 'X');
                  const ultCur = hud.ultPoints ?? 0;
                  const ultMax = Math.max(1, hud.ultMaxPoints ?? 7);
                  const cd = st?.cooldownRemaining ?? 0;
                  const ready = ((st?.charges ?? 0) > 0 && cd <= 0) || ultCur >= ultMax;
                  const segs = Array.from({ length: ultMax });
                  return (
                    <div
                      className={`flex flex-col items-center transition-opacity ${
                        ready ? 'opacity-100' : 'opacity-70'
                      }`}
                    >
                      <div className="relative flex h-10 w-10 items-center justify-center">
                        {/* Dotted Circular Ult Progress Ring */}
                        <svg width="42" height="42" viewBox="0 0 42 42" className="absolute inset-0">
                          {segs.map((_, idx) => {
                            const angle = -Math.PI / 2 + (idx / ultMax) * Math.PI * 2;
                            const x = 21 + Math.cos(angle) * 18;
                            const y = 21 + Math.sin(angle) * 18;
                            const filled = ready || idx < ultCur;
                            return (
                              <circle
                                key={idx}
                                cx={x}
                                cy={y}
                                r={filled ? 2.1 : 1.5}
                                fill={
                                  ready
                                    ? '#ECE8A1'
                                    : filled
                                    ? '#ffffff'
                                    : 'rgba(255,255,255,0.28)'
                                }
                              />
                            );
                          })}
                        </svg>
                        <img
                          src={ultAbility.iconUrl}
                          alt={ultAbility.nameJa}
                          referrerPolicy="no-referrer"
                          className="h-6 w-6 object-contain brightness-0 invert val-icon-shadow"
                          style={
                            ready
                              ? {
                                  filter:
                                    'brightness(0) invert(92%) sepia(28%) saturate(580%) hue-rotate(12deg) drop-shadow(0 0 6px rgba(245,200,76,0.75))',
                                }
                              : undefined
                          }
                        />
                      </div>
                      <span
                        className={`mt-1 px-1.5 py-[1px] font-mono text-[9px] font-bold tracking-wider ${
                          ready
                            ? 'bg-[#ECE8A1]/25 text-[#ECE8A1]'
                            : 'bg-black/25 text-white/80'
                        }`}
                      >
                        {abilityKeyLabel('X')}
                      </span>
                    </div>
                  );
                })()}
            </div>

            {/* Subtle Diagonal Hairline Divider */}
            <div className="mb-2 h-8 w-px -rotate-[22deg] bg-white/30" />

            {/* RIGHT: Oversized White Mag Ammo + Vertical Segmented Bars + Reserve + Stance Silhouette */}
            <div
              className="flex items-end gap-2.5 px-2.5 py-1"
              style={
                weapon.magSize > 0 && hud.ammoInMag <= Math.ceil(weapon.magSize * 0.25)
                  ? {
                      background:
                        'linear-gradient(90deg, rgba(255, 70, 85, 0.0) 0%, rgba(255, 70, 85, 0.34) 45%, rgba(255, 70, 85, 0.0) 100%)',
                    }
                  : undefined
              }
            >
              {weapon.magSize > 0 ? (
                <div className="flex items-end gap-1.5">
                  <span
                    className={`font-valorant text-[54px] font-bold leading-[0.8] tracking-tight tabular-nums ${
                      hud.ammoInMag <= Math.ceil(weapon.magSize * 0.25)
                        ? 'text-[#FF4655]'
                        : 'text-white'
                    }`}
                  >
                    {hud.ammoInMag}
                  </span>
                  {/* Vertical Segmented Ammo Bars + Reserve Number */}
                  <div className="flex flex-col items-start justify-end pb-0.5">
                    <div className="flex items-end gap-[2px] h-3.5 mb-0.5">
                      {Array.from({ length: 5 }).map((_, i) => {
                        const pct = hud.ammoInMag / Math.max(1, weapon.magSize);
                        const active = pct >= (i + 1) / 5 - 0.12;
                        return (
                          <span
                            key={i}
                            className={`w-[2.5px] ${
                              active ? 'bg-white' : 'bg-white/25'
                            }`}
                            style={{ height: `${8 + i * 1.5}px` }}
                          />
                        );
                      })}
                    </div>
                    <span className="font-valorant text-lg font-bold leading-none text-white/75 tabular-nums">
                      {hud.ammoReserve}
                    </span>
                  </div>
                </div>
              ) : (
                <span className="font-valorant text-3xl font-bold leading-none text-white/90">
                  ∞
                </span>
              )}

              {/* Crisp White Standing / Crouching Agent Stance Silhouette */}
              <svg
                width="20"
                height="38"
                viewBox="0 0 24 44"
                className="mb-0.5 text-white/90 val-icon-shadow"
              >
                {hud.isCrouching ? (
                  <g fill="currentColor">
                    <circle cx="12" cy="14" r="3.6" />
                    <path d="M8 20 L16 20 L18 30 L14 31 L14 40 L10 40 L10 31 L6 30 Z" />
                  </g>
                ) : (
                  <g fill="currentColor">
                    <circle cx="12" cy="6.5" r="3.8" />
                    <path d="M7.5 12.5 L16.5 12.5 L17.5 25 L15 25.5 L15.5 41 L12.5 41 L12 28 L11.5 41 L8.5 41 L9 25.5 L6.5 25 Z" />
                  </g>
                )}
              </svg>
            </div>
          </div>

          {/* Far-Right & Bottom-Right: Frameless White Weapon Silhouettes Stack + Tiny ¤ Credits */}
          <div className="fixed bottom-4 right-5 flex flex-col items-end gap-2 val-text-shadow">
            <div className="flex flex-col items-end gap-2.5 mb-2">
              {hud.primaryWeapon && (
                <div
                  className={`flex flex-col items-end transition-opacity ${
                    hud.activeSlot === 1 ? 'opacity-100' : 'opacity-35'
                  }`}
                >
                  <div className="flex items-center gap-1.5">
                    <OfficialWeaponIcon
                      weaponId={hud.primaryWeapon}
                      variant="display"
                      invertToWhite
                      className="h-7 w-auto max-w-[116px] text-white val-icon-shadow"
                    />
                    <span className="font-mono text-[9px] font-bold text-white/75 bg-black/30 px-1 py-[1px]">
                      {formatKeyCode(kb.equipPrimary, true)}
                    </span>
                  </div>
                  {hud.activeSlot === 1 && (
                    <span className="mt-0.5 font-display text-[10px] font-bold uppercase tracking-[0.18em] text-white/90">
                      {WEAPONS[hud.primaryWeapon].name}
                    </span>
                  )}
                </div>
              )}

              <div
                className={`flex flex-col items-end transition-opacity ${
                  hud.activeSlot === 2 ? 'opacity-100' : 'opacity-35'
                }`}
              >
                <div className="flex items-center gap-1.5">
                  <OfficialWeaponIcon
                    weaponId={hud.secondaryWeapon}
                    variant="display"
                    invertToWhite
                    className="h-6 w-auto max-w-[82px] text-white val-icon-shadow"
                  />
                  <span className="font-mono text-[9px] font-bold text-white/75 bg-black/30 px-1 py-[1px]">
                    {formatKeyCode(kb.equipSecondary, true)}
                  </span>
                </div>
                {hud.activeSlot === 2 && (
                  <span className="mt-0.5 font-display text-[10px] font-bold uppercase tracking-[0.18em] text-white/90">
                    {WEAPONS[hud.secondaryWeapon].name}
                  </span>
                )}
              </div>

              <div
                className={`flex flex-col items-end transition-opacity ${
                  hud.activeSlot === 3 ? 'opacity-100' : 'opacity-35'
                }`}
              >
                <div className="flex items-center gap-1.5">
                  <OfficialWeaponIcon
                    weaponId="knife"
                    variant="display"
                    invertToWhite
                    className="h-5 w-auto max-w-[74px] text-white val-icon-shadow"
                  />
                  <span className="font-mono text-[9px] font-bold text-white/75 bg-black/30 px-1 py-[1px]">
                    {formatKeyCode(kb.equipMelee, true)}
                  </span>
                </div>
                {hud.activeSlot === 3 && (
                  <span className="mt-0.5 font-display text-[10px] font-bold uppercase tracking-[0.18em] text-white/90">
                    MELEE
                  </span>
                )}
              </div>

              {isCarryingSpike && (
                <div className="flex items-center gap-1 text-[#ECE8A1]">
                  <SpikeIconSvg className="h-4 w-4 val-icon-shadow" />
                  <span className="font-display text-[10px] font-bold tracking-[0.16em]">SPIKE</span>
                  <span className="font-mono text-[9px] font-bold text-[#ECE8A1] bg-black/30 px-1 py-[1px]">
                    {formatKeyCode(kb.equipSpike, true)}
                  </span>
                </div>
              )}
            </div>

            {/* Tiny Frameless Credits Counter Bottom-Right */}
            <div className="font-mono-tabular text-xs font-bold tracking-wider text-white/90">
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
  );
};

export const HudOverlay = React.memo(HudOverlayInner);
