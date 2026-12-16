import React, { useEffect, useRef, useState } from 'react';
import { audioEngine } from '../game/audio';
import { MAPS_DATA } from '../game/mapsData';
import { GameMode, MapId, MatchQueueType } from '../game/types';
import { ValorantMark } from './ValorantArt';

/** Exact display duration (milliseconds) for the post-countdown Map Reveal screen before Agent Select. */
export const MAP_REVEAL_DURATION_MS = 4000;

export function resolveModeLabelJa(mode: GameMode, queueType?: MatchQueueType): string {
  if (mode === 'deathmatch') return 'デスマッチ';
  if (mode === 'practice') return '射撃場';
  if (queueType === 'competitive') return 'コンペティティブ';
  if (queueType === 'swift_competitive') return 'スイフトコンペティティブ';
  if (queueType === 'unrated') return 'アンレート';
  if (queueType === 'custom') return 'カスタムゲーム';
  return 'スイフトプレイ';
}

function hexToCss(hex: number): string {
  return `#${(hex & 0xffffff).toString(16).padStart(6, '0')}`;
}

interface MapRevealOverlayProps {
  mapId: MapId;
  mode: GameMode;
  queueType?: MatchQueueType;
  durationMs?: number;
  /** True once the target Agent Select screen & 3D assets loaded in the background are ready to reveal */
  isBackgroundReady?: boolean;
  /** Upper bound extra wait (ms) if background preload takes longer than durationMs */
  maxExtraWaitMs?: number;
  onComplete: () => void;
}

/**
 * Full-screen VALORANT-style Map Reveal transition screen shown immediately after the
 * Match Found (5 -> 0) countdown finishes. Displays each map's full-bleed artwork,
 * coordinates, nested diamond frame, and bold Japanese map name while match & Agent Select
 * assets preload silently behind it, then crossfades seamlessly into Agent Select.
 */
export const MapRevealOverlay: React.FC<MapRevealOverlayProps> = ({
  mapId,
  mode,
  queueType,
  durationMs = MAP_REVEAL_DURATION_MS,
  isBackgroundReady = true,
  maxExtraWaitMs = 3000,
  onComplete,
}) => {
  const mapDef = MAPS_DATA[mapId] || MAPS_DATA.ascent;
  const modeLabelJa = resolveModeLabelJa(mode, queueType);
  const [imgFailed, setImgFailed] = useState(false);
  const [exiting, setExiting] = useState(false);
  const [minDisplayElapsed, setMinDisplayElapsed] = useState(false);
  const [forceRelease, setForceRelease] = useState(false);
  const completedRef = useRef(false);
  const exitStartedRef = useRef(false);
  const onCompleteRef = useRef(onComplete);
  onCompleteRef.current = onComplete;

  const fadeDurationMs = Math.min(420, Math.max(240, Math.floor(durationMs * 0.14)));

  useEffect(() => {
    setImgFailed(false);
  }, [mapDef.splashUrl]);

  useEffect(() => {
    completedRef.current = false;
    exitStartedRef.current = false;
    setExiting(false);
    setMinDisplayElapsed(false);
    setForceRelease(false);
    audioEngine.playUiClick(true);

    const minDisplayTimer = window.setTimeout(() => {
      setMinDisplayElapsed(true);
    }, Math.max(0, durationMs - fadeDurationMs));

    const maxWaitTimer = window.setTimeout(() => {
      setForceRelease(true);
    }, Math.max(durationMs, durationMs - fadeDurationMs + maxExtraWaitMs));

    return () => {
      window.clearTimeout(minDisplayTimer);
      window.clearTimeout(maxWaitTimer);
    };
  }, [mapId, durationMs, fadeDurationMs, maxExtraWaitMs]);

  useEffect(() => {
    if (exitStartedRef.current || completedRef.current) return;
    if (!minDisplayElapsed) return;
    if (!isBackgroundReady && !forceRelease) return;

    exitStartedRef.current = true;
    setExiting(true);
    const finishTimer = window.setTimeout(() => {
      if (!completedRef.current) {
        completedRef.current = true;
        onCompleteRef.current();
      }
    }, fadeDurationMs);

    return () => {
      window.clearTimeout(finishTimer);
    };
  }, [minDisplayElapsed, isBackgroundReady, forceRelease, fadeDurationMs]);

  const skyColor = hexToCss(mapDef.theme.skyHex);
  const wallColor = hexToCss(mapDef.theme.wallHex);
  const accentColor = hexToCss(mapDef.theme.accentHex);

  return (
    <div
      role="status"
      aria-live="polite"
      aria-label={`マップ決定: ${mapDef.nameJa}`}
      className={`fixed inset-0 z-[76] overflow-hidden select-none bg-[#0d1724] transition-opacity duration-400 ease-out ${
        exiting ? 'pointer-events-none opacity-0' : 'opacity-100'
      }`}
    >
      {/* Per-map styled biome gradient fallback (always visible underneath; guarantees zero broken frame) */}
      <div
        className="pointer-events-none absolute inset-0"
        style={{
          background: `radial-gradient(ellipse 80% 70% at 50% 42%, ${wallColor} 0%, ${skyColor}55 46%, #0b1420 100%)`,
        }}
      />

      {/* Full-Bleed Official Map Artwork with Subtle Ken-Burns Drift */}
      {!imgFailed && (
        <img
          src={mapDef.splashUrl}
          alt={mapDef.nameJa}
          referrerPolicy="no-referrer"
          onError={() => setImgFailed(true)}
          className="rp-map-reveal-bg pointer-events-none absolute inset-0 h-full w-full object-cover object-center"
        />
      )}

      {/* Atmospheric Misty Slate Vignette matching VALORANT Map Reveal framing */}
      <div
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            'radial-gradient(ellipse 68% 64% at 50% 48%, rgba(16, 28, 44, 0.12) 0%, rgba(15, 25, 39, 0.56) 66%, rgba(9, 16, 26, 0.88) 100%)',
        }}
      />

      {/* Subtle accent horizon glow for offline gradient fallback */}
      {imgFailed && (
        <div
          className="pointer-events-none absolute inset-0 opacity-30"
          style={{
            background: `radial-gradient(circle at 50% 46%, ${accentColor} 0%, transparent 58%)`,
          }}
        />
      )}

      {/* Centered Nested Double-Diamond Geometric Emblem */}
      <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
        <svg
          viewBox="0 0 640 640"
          className="h-[min(86vh,760px)] w-[min(86vh,760px)] max-w-[92vw]"
          fill="none"
          aria-hidden="true"
        >
          {/* Outer Diamond */}
          <polygon
            points="320,38 602,320 320,602 38,320"
            stroke="rgba(255,255,255,0.34)"
            strokeWidth="1.2"
          />
          {/* Inner Diamond */}
          <polygon
            points="320,82 558,320 320,558 82,320"
            stroke="rgba(255,255,255,0.18)"
            strokeWidth="1"
          />
          {/* Subtle top & bottom axis hairlines */}
          <line x1="320" y1="8" x2="320" y2="38" stroke="rgba(255,255,255,0.22)" strokeWidth="1" />
          <line x1="320" y1="602" x2="320" y2="632" stroke="rgba(255,255,255,0.22)" strokeWidth="1" />
          {/* Crisp white diamond vertex pips */}
          <polygon points="320,76 326,82 320,88 314,82" fill="#ffffff" fillOpacity="0.92" />
          <polygon points="320,552 326,558 320,564 314,558" fill="#ffffff" fillOpacity="0.92" />
          <polygon points="320,34 323,38 320,42 317,38" fill="#ffffff" fillOpacity="0.65" />
          <polygon points="320,598 323,602 320,606 317,602" fill="#ffffff" fillOpacity="0.65" />
        </svg>
      </div>

      {/* Top-Right Compact Brand Emblem Tile */}
      <div className="pointer-events-none absolute right-5 top-5 z-20 flex h-8 w-8 items-center justify-center bg-white/90 text-[#0f1923] shadow-[0_4px_16px_rgba(0,0,0,0.4)] sm:right-8 sm:top-7">
        <ValorantMark className="h-5 w-5" />
      </div>

      {/* Full-Width Centered Translucent Frost Band: Coordinates | Japanese Map Name | Mode */}
      <div className="relative z-10 flex h-full w-full items-center justify-center">
        <div
          className="relative flex w-full items-center justify-between border-y border-white/18 px-5 py-4 sm:px-10 md:px-14 lg:px-20"
          style={{
            minHeight: 'clamp(88px, 13.5vh, 126px)',
            background:
              'linear-gradient(90deg, rgba(15, 25, 38, 0.56) 0%, rgba(214, 224, 236, 0.24) 18%, rgba(15, 25, 38, 0.42) 50%, rgba(214, 224, 236, 0.24) 82%, rgba(15, 25, 38, 0.56) 100%)',
          }}
        >
          {/* Left: Official Map Coordinates */}
          <div className="hidden min-w-0 flex-1 items-center justify-start sm:flex">
            <span
              className="truncate font-mono text-[11px] font-semibold tracking-[0.2em] text-white/92 tabular-nums md:text-xs"
              style={{ textShadow: '0 1px 8px rgba(0, 0, 0, 0.78)' }}
            >
              {mapDef.coordinates}
            </span>
          </div>

          {/* Center: Bold Japanese Map Name */}
          <div className="rp-map-reveal-title mx-auto flex shrink-0 flex-col items-center justify-center px-3 text-center sm:px-8">
            <h1
              className="whitespace-nowrap font-black leading-none tracking-[0.08em] text-white"
              style={{
                fontSize: 'clamp(2.5rem, 6.4vw, 5.25rem)',
                fontFamily:
                  '"Hiragino Kaku Gothic ProN", "Noto Sans JP", "Yu Gothic", system-ui, sans-serif',
                textShadow:
                  '0 6px 28px rgba(0, 0, 0, 0.72), 0 2px 8px rgba(0, 0, 0, 0.85)',
              }}
            >
              {mapDef.nameJa}
            </h1>
          </div>

          {/* Right: Mode Emblem & Japanese Mode Name */}
          <div className="hidden min-w-0 flex-1 items-center justify-end gap-2.5 sm:flex">
            <svg
              viewBox="0 0 28 28"
              className="h-6 w-6 shrink-0 text-white/92"
              fill="none"
              aria-hidden="true"
              style={{ filter: 'drop-shadow(0 1px 6px rgba(0,0,0,0.75))' }}
            >
              <polygon
                points="14,2 25,8.5 21,23.5 7,23.5 3,8.5"
                stroke="currentColor"
                strokeWidth="1.8"
              />
              <circle cx="14" cy="14" r="3.4" stroke="currentColor" strokeWidth="1.6" />
              <circle cx="14" cy="14" r="1.2" fill="currentColor" />
            </svg>
            <span
              className="whitespace-nowrap text-xs font-bold tracking-[0.18em] text-white/95 md:text-sm"
              style={{
                fontFamily:
                  '"Hiragino Kaku Gothic ProN", "Noto Sans JP", "Yu Gothic", system-ui, sans-serif',
                textShadow: '0 1px 8px rgba(0, 0, 0, 0.78)',
              }}
            >
              {modeLabelJa}
            </span>
          </div>
        </div>
      </div>

      {/* Mobile-only compact bottom metadata row so narrow viewports stay balanced */}
      <div className="pointer-events-none absolute inset-x-0 bottom-7 z-20 flex items-center justify-center gap-3 px-4 text-xs font-semibold text-white/85 sm:hidden">
        <span className="font-mono tabular-nums">{mapDef.coordinates}</span>
        <span aria-hidden="true">·</span>
        <span>{modeLabelJa}</span>
      </div>

      {/* Subtle Bottom 4-Second Pacing Hairline */}
      <div className="pointer-events-none absolute inset-x-0 bottom-0 z-20 h-[2px] bg-white/12">
        <div
          className="rp-map-reveal-bar h-full w-full bg-white/75"
          style={{ animationDuration: `${durationMs}ms` }}
        />
      </div>
    </div>
  );
};
