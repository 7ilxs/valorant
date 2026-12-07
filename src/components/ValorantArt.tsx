import React, { useState } from 'react';
import { AGENTS } from '../game/constants';
import { AgentId, FlashScreenMode, WeaponId } from '../game/types';
import {
  getOfficialAgentIcon,
  getOfficialWeaponIcon,
  useValorantAssets,
} from '../game/valorantApi';

export const ValorantMarkSvg: React.FC<{ className?: string }> = ({ className = 'w-6 h-6' }) => (
  <svg viewBox="0 0 100 100" fill="currentColor" className={className} aria-hidden="true">
    <path d="M99.25 48.66V10.28c0-.59-.75-.86-1.12-.39l-41.92 52.4a.627.627 0 00.49 1.02h30.29c.82 0 1.59-.37 2.1-1.01l9.57-11.96c.38-.48.59-1.07.59-1.68zM1.17 50.34L32.66 89.7c.51.64 1.28 1.01 2.1 1.01h30.29c.53 0 .82-.61.49-1.02L1.7 9.89c-.37-.46-1.12-.2-1.12.39v38.38c0 .61.21 1.2.59 1.68z" />
  </svg>
);

export const ValorantMark = ValorantMarkSvg;

export const AgentPortraitSvg: React.FC<{ agentId: AgentId; className?: string }> = ({
  agentId,
  className = 'w-12 h-12',
}) => {
  const ag = AGENTS[agentId] || AGENTS.jett;
  return (
    <div
      className={`relative overflow-hidden bg-transparent select-none ${className}`}
      style={{ borderBottom: `2px solid ${ag.accentHex}` }}
    >
      <img
        src={ag.iconUrl}
        alt={ag.nameJa}
        referrerPolicy="no-referrer"
        className="h-full w-full object-contain object-bottom drop-shadow-[0_2px_6px_rgba(0,0,0,0.55)]"
      />
    </div>
  );
};

export const PlayerBannerCardArt: React.FC<{
  agentId: AgentId;
  seed?: number;
  className?: string;
}> = ({ agentId, seed = 0, className = 'w-full h-full' }) => {
  const ag = AGENTS[agentId] || AGENTS.jett;
  return (
    <div
      className={`overflow-hidden ${className}`}
      style={{
        background: `linear-gradient(${125 + (seed % 4) * 15}deg, #0b131d 15%, ${ag.accentHex}33 65%, #090e16 100%)`,
      }}
    >
      <img
        src={ag.portraitUrl}
        alt={ag.codename}
        referrerPolicy="no-referrer"
        className="h-full w-full object-cover object-top opacity-45 mix-blend-lighten"
      />
    </div>
  );
};

export const SpikeIconSvg: React.FC<{ className?: string }> = ({ className = 'w-5 h-5' }) => (
  <svg viewBox="0 0 64 64" fill="none" className={className} aria-hidden="true">
    <path
      d="M32 4L50 22V44L32 60L14 44V22L32 4Z"
      stroke="currentColor"
      strokeWidth="3.5"
      fill="currentColor"
      fillOpacity="0.18"
    />
    <path d="M32 12L42 24V40L32 52L22 40V24L32 12Z" fill="currentColor" />
    <path d="M32 4V60M14 22H50M14 44H50" stroke="currentColor" strokeWidth="2" strokeOpacity="0.6" />
  </svg>
);

export const ShieldCrestSvg: React.FC<{ className?: string; active?: boolean }> = ({
  className = 'w-5 h-5',
  active = true,
}) => (
  <svg viewBox="0 0 32 32" fill="none" className={className} aria-hidden="true">
    <path
      d="M16 3L27 7.5V15.5C27 22.4 22.3 27.6 16 29.5C9.7 27.6 5 22.4 5 15.5V7.5L16 3Z"
      stroke="currentColor"
      strokeWidth="2.4"
      fill={active ? 'currentColor' : 'none'}
      fillOpacity={active ? 0.25 : 0}
    />
    {active && (
      <path d="M16 7L23 10V15.2C23 20.1 19.9 23.9 16 25.4V7Z" fill="currentColor" fillOpacity="0.55" />
    )}
  </svg>
);

/**
 * Crisp side-profile VALORANT weapon silhouette SVGs for Buy Menu, HUD Loadout Stack, Scoreboard & Kill Feed
 */
export const WeaponSilhouetteSvg: React.FC<{
  weaponId: WeaponId | 'ability' | 'spike';
  className?: string;
}> = ({ weaponId, className = 'w-24 h-8' }) => {
  switch (weaponId) {
    case 'classic':
      return (
        <svg viewBox="0 0 160 56" fill="currentColor" className={className} aria-hidden="true">
          <path d="M38 14h68l6 5v9H92l-6 4v4h-12l-5 15H53l6-19H38v-18z" />
          <rect x="44" y="10" width="54" height="3" opacity="0.65" />
          <path d="M68 32h11v4H68z" opacity="0.5" />
        </svg>
      );
    case 'shorty':
      return (
        <svg viewBox="0 0 160 56" fill="currentColor" className={className} aria-hidden="true">
          <path d="M26 16h92v9H98l-8 5h-16l-9 17H48l8-17H28l-2-14z" />
          <rect x="64" y="25" width="42" height="5" opacity="0.7" />
          <rect x="30" y="13" width="84" height="2.5" opacity="0.55" />
        </svg>
      );
    case 'frenzy':
      return (
        <svg viewBox="0 0 160 56" fill="currentColor" className={className} aria-hidden="true">
          <path d="M40 12h62l8 4v11h-12v11h-7v-11H76l-5 24H55l5-24H40V12z" />
          <rect x="57" y="38" width="11" height="14" opacity="0.75" />
          <rect x="104" y="14" width="10" height="9" opacity="0.6" />
        </svg>
      );
    case 'ghost':
      return (
        <svg viewBox="0 0 160 56" fill="currentColor" className={className} aria-hidden="true">
          <path d="M18 15h66v13H66l-6 20H44l6-20H18V15z" />
          <rect x="84" y="17" width="58" height="8" rx="1" />
          <rect x="82" y="15" width="5" height="12" opacity="0.65" />
        </svg>
      );
    case 'sheriff':
      return (
        <svg viewBox="0 0 160 56" fill="currentColor" className={className} aria-hidden="true">
          <path d="M26 17l-6-4h8l4 3h88v11H78l-6 5H58l-9 19H33l8-21H26V17z" />
          <rect x="54" y="15" width="22" height="14" rx="2" opacity="0.55" />
          <rect x="78" y="27" width="38" height="4" opacity="0.75" />
        </svg>
      );
    case 'stinger':
      return (
        <svg viewBox="0 0 160 56" fill="currentColor" className={className} aria-hidden="true">
          <path d="M22 16h94l10 3v8h-14l-5 12h-8l3-12H84l-4 22H68l4-22H54l-6 16H36l5-16H22V16z" />
          <rect x="44" y="11" width="52" height="4" opacity="0.65" />
        </svg>
      );
    case 'spectre':
      return (
        <svg viewBox="0 0 160 56" fill="currentColor" className={className} aria-hidden="true">
          <path d="M12 17h20v6H12v-6zm20-3h74v14H88l-4 21H72l3-21H54l-6 16H34l6-16H32V14z" />
          <rect x="106" y="16" width="42" height="9" rx="1" />
          <rect x="52" y="9" width="34" height="4" opacity="0.7" />
        </svg>
      );
    case 'bucky':
      return (
        <svg viewBox="0 0 160 56" fill="currentColor" className={className} aria-hidden="true">
          <path d="M8 22l22-5h118v7H84v5H48l-10 15H12L8 22z" />
          <rect x="76" y="24" width="46" height="7" rx="1" opacity="0.8" />
          <rect x="148" y="17" width="6" height="6" opacity="0.65" />
        </svg>
      );
    case 'judge':
      return (
        <svg viewBox="0 0 160 56" fill="currentColor" className={className} aria-hidden="true">
          <path d="M10 18h24v-3h78v11h32v5h-32v3H54l-8 16H32l6-16H10V18z" />
          <circle cx="82" cy="36" r="12" />
          <circle cx="82" cy="36" r="5" fill="#090d14" />
        </svg>
      );
    case 'bulldog':
      return (
        <svg viewBox="0 0 160 56" fill="currentColor" className={className} aria-hidden="true">
          <path d="M14 14h98l12 4v10h22v5h-22l-6 4H80l-5 15H62l4-15H44l-5 17H27l4-17H14V14z" />
          <rect x="34" y="8" width="66" height="5" opacity="0.75" />
        </svg>
      );
    case 'guardian':
      return (
        <svg viewBox="0 0 160 56" fill="currentColor" className={className} aria-hidden="true">
          <path d="M6 18h30l6-4h68v11h44v4h-44l-8 4H82l-3 15H66l2-15H50l-7 16H30l6-16H6V18z" />
          <rect x="54" y="9" width="36" height="5" rx="1" opacity="0.8" />
        </svg>
      );
    case 'phantom':
      return (
        <svg viewBox="0 0 160 56" fill="currentColor" className={className} aria-hidden="true">
          <path d="M8 16h26l6-3h70v14H86l-5 21H68l4-21H52l-6 16H34l5-16H8V16z" />
          <rect x="110" y="16" width="44" height="8" rx="1" />
          <rect x="52" y="8" width="32" height="5" opacity="0.75" />
        </svg>
      );
    case 'vandal':
      return (
        <svg viewBox="0 0 160 56" fill="currentColor" className={className} aria-hidden="true">
          <path d="M8 17h26l6-4h68l16 3v9h28v4h-28l-10 3H85c2 8 6 15 11 20H82c-5-5-9-12-11-20H54l-7 16H34l6-16H8V17z" />
          <rect x="106" y="13" width="26" height="3" opacity="0.75" />
          <polygon points="150,15 156,19 150,23" />
        </svg>
      );
    case 'marshal':
      return (
        <svg viewBox="0 0 160 56" fill="currentColor" className={className} aria-hidden="true">
          <path d="M4 21l28-5h76v6h48v4h-48l-10 4H54l-12 14H10L4 21z" />
          <rect x="52" y="9" width="44" height="5" rx="1" />
          <path d="M54 30h16v6H54z" opacity="0.65" />
        </svg>
      );
    case 'outlaw':
      return (
        <svg viewBox="0 0 160 56" fill="currentColor" className={className} aria-hidden="true">
          <path d="M8 19h28l8-4h96v11H76l-8 5H54l-9 16H31l7-16H8V19z" />
          <rect x="52" y="8" width="46" height="6" rx="1" />
          <rect x="92" y="26" width="48" height="4" opacity="0.8" />
        </svg>
      );
    case 'operator':
      return (
        <svg viewBox="0 0 160 56" fill="currentColor" className={className} aria-hidden="true">
          <path d="M4 17h26l8-4h66v14H82l-3 13H65l2-13H50l-6 16H32l5-16H4V17z" />
          <rect x="104" y="18" width="48" height="5" />
          <rect x="148" y="15" width="10" height="11" />
          <path d="M46 6h54l4 4H42l4-4z" />
          <line x1="112" y1="24" x2="104" y2="38" stroke="currentColor" strokeWidth="3" />
        </svg>
      );
    case 'ares':
      return (
        <svg viewBox="0 0 160 56" fill="currentColor" className={className} aria-hidden="true">
          <path d="M8 16h26l6-4h74v14h36v5h-36l-8 4H54l-6 15H35l5-15H8V16z" />
          <rect x="64" y="28" width="24" height="16" rx="2" />
          <line x1="118" y1="26" x2="110" y2="40" stroke="currentColor" strokeWidth="3" />
        </svg>
      );
    case 'odin':
      return (
        <svg viewBox="0 0 160 56" fill="currentColor" className={className} aria-hidden="true">
          <path d="M6 14h28l6-4h78l10 4v14h26v6h-26l-8 4H54l-6 15H34l5-15H6V14z" />
          <rect x="60" y="28" width="32" height="19" rx="2" />
          <rect x="46" y="7" width="52" height="4" opacity="0.75" />
          <line x1="122" y1="28" x2="114" y2="42" stroke="currentColor" strokeWidth="3.5" />
        </svg>
      );
    case 'knife':
      return (
        <svg viewBox="0 0 160 56" fill="currentColor" className={className} aria-hidden="true">
          <circle cx="34" cy="32" r="8" fill="none" stroke="currentColor" strokeWidth="4" />
          <path d="M41 28h28v9H41z" />
          <rect x="68" y="21" width="5" height="22" />
          <path d="M73 23l58-7-14 19-44 4V23z" />
        </svg>
      );
    case 'spike':
      return <SpikeIconSvg className={className} />;
    default:
      return <ValorantMarkSvg className={className} />;
  }
};

const LOADED_WEAPON_ICON_URLS = new Set<string>();

/**
 * Official VALORANT API weapon icon (`displayIcon` / `killStreamIcon`) with instant SVG silhouette fallback.
 * Never displays an empty blank box while remote PNGs decode — swaps seamlessly the instant `onLoad` fires.
 */
export const OfficialWeaponIcon: React.FC<{
  weaponId: WeaponId | 'ability' | 'spike';
  variant?: 'display' | 'killStream';
  className?: string;
  invertToWhite?: boolean;
}> = React.memo(({ weaponId, variant = 'display', className = 'h-8 w-auto', invertToWhite = false }) => {
  useValorantAssets();
  const officialUrl = getOfficialWeaponIcon(weaponId, variant);
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  const [loadedUrl, setLoadedUrl] = useState<string | null>(() =>
    officialUrl && LOADED_WEAPON_ICON_URLS.has(officialUrl) ? officialUrl : null
  );

  const canShowImg = Boolean(officialUrl && failedUrl !== officialUrl);
  const isReady = Boolean(
    canShowImg && officialUrl && (loadedUrl === officialUrl || LOADED_WEAPON_ICON_URLS.has(officialUrl))
  );

  if (canShowImg && officialUrl) {
    if (isReady) {
      return (
        <img
          src={officialUrl}
          alt={weaponId}
          referrerPolicy="no-referrer"
          decoding="async"
          draggable={false}
          onError={() => setFailedUrl(officialUrl)}
          className={`object-contain select-none ${
            invertToWhite ? 'brightness-0 invert' : ''
          } ${className}`}
        />
      );
    }
    return (
      <span className="relative inline-flex items-center justify-center">
        <WeaponSilhouetteSvg weaponId={weaponId} className={className} />
        <img
          src={officialUrl}
          alt=""
          aria-hidden="true"
          referrerPolicy="no-referrer"
          decoding="async"
          draggable={false}
          onLoad={() => {
            LOADED_WEAPON_ICON_URLS.add(officialUrl);
            setLoadedUrl(officialUrl);
          }}
          onError={() => setFailedUrl(officialUrl)}
          className="pointer-events-none absolute inset-0 h-full w-full opacity-0"
        />
      </span>
    );
  }

  return <WeaponSilhouetteSvg weaponId={weaponId} className={className} />;
});

/**
 * Official VALORANT API agent portrait (preserves local custom transparent portraits for oishi/ube/ito/hush/miks).
 */
export const OfficialAgentImg: React.FC<{
  agentId: AgentId;
  variant?: 'display' | 'killfeed' | 'bust';
  className?: string;
  alt?: string;
}> = ({ agentId, variant = 'display', className = 'h-10 w-10 object-cover', alt }) => {
  useValorantAssets();
  const ag = AGENTS[agentId] || AGENTS.jett;
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  const officialUrl = getOfficialAgentIcon(agentId, variant);
  const src = officialUrl && failedUrl !== officialUrl ? officialUrl : ag.iconUrl;

  return (
    <img
      src={src}
      alt={alt || ag.nameJa}
      referrerPolicy="no-referrer"
      draggable={false}
      onError={() => {
        if (officialUrl && failedUrl !== officialUrl) {
          setFailedUrl(officialUrl);
        }
      }}
      className={className}
    />
  );
};

export interface KillTierTheme {
  primary: string;
  secondary: string;
  glow: string;
  label: string;
}

export function getValorantKillTierTheme(count: number): KillTierTheme {
  if (count >= 5) {
    return {
      primary: '#fbbf24',
      secondary: '#ff4655',
      glow: 'rgba(255, 70, 85, 0.72)',
      label: 'ACE',
    };
  }
  if (count === 4) {
    return {
      primary: '#c084fc',
      secondary: '#9333ea',
      glow: 'rgba(192, 132, 252, 0.65)',
      label: 'QUADRA KILL',
    };
  }
  if (count === 3) {
    return {
      primary: '#38bdf8',
      secondary: '#2563eb',
      glow: 'rgba(56, 189, 248, 0.6)',
      label: 'TRIPLE KILL',
    };
  }
  if (count === 2) {
    return {
      primary: '#00f5d4',
      secondary: '#10b981',
      glow: 'rgba(0, 245, 212, 0.55)',
      label: 'DOUBLE KILL',
    };
  }
  return {
    primary: '#ece8e1',
    secondary: '#94a3b8',
    glow: 'rgba(236, 232, 225, 0.4)',
    label: 'ELIMINATED',
  };
}

export interface FlashOverlayPresentation {
  background: string;
  opacity: number;
  isGrayMode: boolean;
}

/**
 * Pure presentation helper for flashbang blind comfort modes:
 * - 'full': Classic bright whiteout radial flash
 * - 'soft': Eye-friendly softened warm cream with reduced luminance & peak opacity
 * - 'gray': Neutral charcoal/slate gray-out to eliminate bright glare
 */
export function getFlashOverlayStyle(
  blindFlash: number,
  mode: FlashScreenMode = 'full'
): FlashOverlayPresentation {
  const clamped = Math.max(0, Math.min(1, blindFlash));
  if (mode === 'gray') {
    return {
      background:
        'radial-gradient(circle at 50% 50%, #525866 0%, #3d4350 62%, #242933 100%)',
      opacity: Math.min(0.95, clamped * 0.96),
      isGrayMode: true,
    };
  }
  if (mode === 'soft') {
    return {
      background:
        'radial-gradient(circle at 50% 50%, #dbd8cf 0%, #c6c1b4 65%, #a8a293 100%)',
      opacity: Math.min(0.84, clamped * 0.86),
      isGrayMode: false,
    };
  }
  return {
    background:
      'radial-gradient(circle at 50% 50%, #ffffff 0%, #fffbe6 65%, #fef08a 100%)',
    opacity: Math.min(0.98, clamped),
    isGrayMode: false,
  };
}

/**
 * Compact VALORANT Combat Report human-body hit-zone silhouette (head / chest / legs).
 * Highlights each body region in crisp white when hit count > 0.
 */
export const HitZoneBodySilhouetteSvg: React.FC<{
  head: number;
  body: number;
  leg: number;
  className?: string;
}> = ({ head, body, leg, className = 'w-4 h-7' }) => {
  const headFill = head > 0 ? '#ffffff' : 'rgba(255,255,255,0.28)';
  const bodyFill = body > 0 ? '#ffffff' : 'rgba(255,255,255,0.28)';
  const legFill = leg > 0 ? '#ffffff' : 'rgba(255,255,255,0.28)';
  return (
    <svg viewBox="0 0 20 34" fill="none" className={className} aria-hidden="true">
      {/* Head */}
      <circle cx="10" cy="4.8" r="3.1" fill={headFill} />
      {/* Torso + Shoulders */}
      <path
        d="M5.2 9.4 C5.2 8.7 5.8 8.3 6.6 8.3 H13.4 C14.2 8.3 14.8 8.7 14.8 9.4 L15.5 18.2 H13.2 L12.9 19.6 H7.1 L6.8 18.2 H4.5 Z"
        fill={bodyFill}
      />
      {/* Legs */}
      <path d="M7.0 20.8 H9.6 L9.2 32.5 H6.8 Z" fill={legFill} />
      <path d="M10.4 20.8 H13.0 L13.2 32.5 H10.8 Z" fill={legFill} />
    </svg>
  );
};

/**
 * Authentic VALORANT Circular Double-Ring Skull Kill Medallion (Bottom-Center above Fuel/Ability Bar)
 * Matches the crisp white circular double-ring + stylized angular skull + side wing-ticks from VALORANT HUD.
 * Color progression: 1K Crisp White -> 2K Emerald -> 3K Electric Blue -> 4K Radiant Purple -> 5K/ACE Gold+Crimson.
 */
export const ValorantKillMedallionSvg: React.FC<{
  count: number;
  headshot?: boolean;
  className?: string;
}> = ({ count, headshot = false, className = 'w-20 h-20' }) => {
  const isAce = count >= 5;
  const isSingle = count <= 1;
  const tier = getValorantKillTierTheme(count);
  const skullColor = isSingle ? '#ffffff' : tier.primary;
  const ringColor = isSingle ? 'rgba(255,255,255,0.92)' : tier.primary;
  const accentColor = isSingle ? (headshot ? '#ff4655' : 'rgba(255,255,255,0.58)') : tier.secondary;

  return (
    <svg viewBox="0 0 140 140" fill="none" className={className} aria-hidden="true">
      {/* Subtle Radial Soft Backdrop Halo */}
      <circle
        cx="70"
        cy="70"
        r="52"
        fill="rgba(12, 18, 26, 0.42)"
      />

      {/* Outer Crisp Circular Ring + Cardinal/Diagonal Ticks */}
      <g className="val-killring-enter" style={{ transformOrigin: '70px 70px' }}>
        <circle
          cx="70"
          cy="70"
          r="56"
          stroke={ringColor}
          strokeWidth="1.2"
          strokeOpacity="0.42"
        />
        <circle
          cx="70"
          cy="70"
          r="46"
          stroke={ringColor}
          strokeWidth={isAce ? '2.8' : '2.1'}
          strokeOpacity="0.92"
        />
        {/* Cardinal Accent Brackets */}
        <line x1="70" y1="8" x2="70" y2="20" stroke={ringColor} strokeWidth="2" strokeOpacity="0.88" />
        <line x1="70" y1="120" x2="70" y2="132" stroke={ringColor} strokeWidth="2" strokeOpacity="0.88" />
        <line x1="8" y1="70" x2="20" y2="70" stroke={ringColor} strokeWidth="1.8" strokeOpacity="0.72" />
        <line x1="120" y1="70" x2="132" y2="70" stroke={ringColor} strokeWidth="1.8" strokeOpacity="0.72" />

        {/* Subtle Side Wing Arcs Scaling with Kill Count */}
        {count >= 2 && (
          <>
            <path d="M18 52 L6 70 L18 88" stroke={accentColor} strokeWidth="2.4" strokeOpacity="0.88" />
            <path d="M122 52 L134 70 L122 88" stroke={accentColor} strokeWidth="2.4" strokeOpacity="0.88" />
          </>
        )}
        {count >= 3 && (
          <>
            <polygon points="4,64 15,56 12,70 15,84 4,76" fill={ringColor} fillOpacity="0.85" />
            <polygon points="136,64 125,56 128,70 125,84 136,76" fill={ringColor} fillOpacity="0.85" />
          </>
        )}
        {isAce && (
          <circle
            cx="70"
            cy="70"
            r="52"
            stroke="#fbbf24"
            strokeWidth="2.2"
            strokeDasharray="10 5"
          />
        )}
      </g>

      {/* Stylized Crisp VALORANT Angular Skull Emblem */}
      <path
        d="M44 62 C44 43 55 34 70 34 C85 34 96 43 96 62 L94 74 L84 82 V95 H56 V82 L46 74 Z"
        fill={skullColor}
      />
      {/* Left & Right Angled Eye Sockets */}
      <polygon points="52,61 65,65 55,74 49,68" fill={headshot ? '#ff384c' : '#10161e'} />
      <polygon points="88,61 75,65 85,74 91,68" fill={headshot ? '#ff384c' : '#10161e'} />
      {/* Nasal Cavity */}
      <polygon points="70,71 66,80 74,80" fill="#10161e" />
      {/* Jaw Teeth Dividers */}
      <rect x="61.5" y="84" width="2.4" height="11" fill="#10161e" />
      <rect x="68.8" y="84" width="2.4" height="11" fill="#10161e" />
      <rect x="76.1" y="84" width="2.4" height="11" fill="#10161e" />

      {/* Subtle Headshot Crown Sparkle */}
      {headshot && (
        <polygon
          points="70,22 74,29 70,33 66,29"
          fill="#ff4655"
        />
      )}

      {/* Kill Count Diamond Pips along Bottom Ring */}
      <g>
        {Array.from({ length: Math.min(5, Math.max(1, count)) }).map((_, idx) => {
          const total = Math.min(5, Math.max(1, count));
          const cx = 70 + (idx - (total - 1) / 2) * 11;
          return (
            <polygon
              key={idx}
              points={`${cx},104 ${cx + 3.6},107.6 ${cx},111.2 ${cx - 3.6},107.6`}
              fill={isAce ? '#fbbf24' : skullColor}
            />
          );
        })}
      </g>
    </svg>
  );
};

