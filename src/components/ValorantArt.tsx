import React, { useState } from 'react';
import { AGENTS } from '../game/constants';
import type { PlayerCardItem } from '../game/progressionStore';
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
        alt={ag.nameJa}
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
 * Natural horizontal facing direction of each agent's display icon (`displayicon.png` / local `*_icon.png`).
 * Almost all VALORANT agent icons face right ('right'); Cypher's official icon faces left ('left').
 */
export const LEFT_FACING_AGENT_ICONS = new Set<AgentId>(['cypher']);

/**
 * Returns true when an agent icon placed on `side` ('left' or 'right' of center)
 * should be horizontally mirrored so the character's face points toward the center of the screen.
 */
export function shouldFlipAgentIconTowardCenter(
  agentId: AgentId,
  side: 'left' | 'right'
): boolean {
  const naturalFacing: 'left' | 'right' = LEFT_FACING_AGENT_ICONS.has(agentId) ? 'left' : 'right';
  const desiredFacing: 'left' | 'right' = side === 'left' ? 'right' : 'left';
  return naturalFacing !== desiredFacing;
}

/**
 * Official VALORANT API agent portrait (preserves local custom transparent portraits for oishi/ube/ito/hush/miks).
 */
export const OfficialAgentImg: React.FC<{
  agentId: AgentId;
  variant?: 'display' | 'killfeed' | 'bust' | 'portrait';
  className?: string;
  alt?: string;
  flipX?: boolean;
}> = ({ agentId, variant = 'display', className = 'h-10 w-10 object-cover', alt, flipX = false }) => {
  useValorantAssets();
  const ag = AGENTS[agentId] || AGENTS.jett;
  const [failedUrls, setFailedUrls] = useState<string[]>([]);

  const candidates: string[] = [];
  if (variant === 'portrait') {
    if (ag.portraitUrl) candidates.push(ag.portraitUrl);
    const officialBust = getOfficialAgentIcon(agentId, 'bust');
    if (officialBust) candidates.push(officialBust);
    if (ag.iconUrl) candidates.push(ag.iconUrl);
  } else if (variant === 'bust') {
    const officialBust = getOfficialAgentIcon(agentId, 'bust');
    if (officialBust) candidates.push(officialBust);
    if (ag.portraitUrl) candidates.push(ag.portraitUrl);
    if (ag.iconUrl) candidates.push(ag.iconUrl);
  } else {
    const officialUrl = getOfficialAgentIcon(agentId, variant);
    if (officialUrl) candidates.push(officialUrl);
    if (ag.iconUrl) candidates.push(ag.iconUrl);
  }

  const src = candidates.find((u) => !failedUrls.includes(u)) || ag.iconUrl;

  return (
    <img
      src={src}
      alt={alt || ag.nameJa}
      referrerPolicy="no-referrer"
      loading="eager"
      decoding="async"
      draggable={false}
      onError={() => {
        if (src && !failedUrls.includes(src)) {
          setFailedUrls((prev) => (prev.includes(src) ? prev : [...prev, src]));
        }
      }}
      className={`${className}${flipX ? ' -scale-x-100' : ''}`}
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

export interface AgentFlashPalette {
  colorName: string;
  veilMid: string;
  veilOuter: string;
  veilEdge: string;
  softMid: string;
  softOuter: string;
  softEdge: string;
  rayGlow: string;
  rayPrimary: string;
  rayHot: string;
  core: string;
}

const DEFAULT_FLASH_PALETTE: AgentFlashPalette = {
  colorName: 'orange',
  veilMid: '#8a5532',
  veilOuter: '#613c27',
  veilEdge: '#472c1e',
  softMid: '#6b4730',
  softOuter: '#4c3323',
  softEdge: '#362419',
  rayGlow: '#ea580c',
  rayPrimary: '#fb923c',
  rayHot: '#ffedd5',
  core: '#fffbe8',
};

export const AGENT_FLASH_PALETTES: Partial<Record<AgentId, AgentFlashPalette>> = {
  // フェニックス：オレンジがかった白（炎の閃光）
  phoenix: {
    colorName: 'red',
    veilMid: '#944722',
    veilOuter: '#662f18',
    veilEdge: '#421e0f',
    softMid: '#73381d',
    softOuter: '#4f2614',
    softEdge: '#33180c',
    rayGlow: '#ea580c',
    rayPrimary: '#fb923c',
    rayHot: '#ffedd5',
    core: '#fff9f2',
  },
  // スカイ：緑
  skye: {
    colorName: 'green',
    veilMid: '#2e633f',
    veilOuter: '#1f442c',
    veilEdge: '#152e1e',
    softMid: '#274f35',
    softOuter: '#1b3624',
    softEdge: '#122418',
    rayGlow: '#16a34a',
    rayPrimary: '#4ade80',
    rayHot: '#d9ffe4',
    core: '#f4fff7',
  },
  // ヨル：青
  yoru: {
    colorName: 'blue',
    veilMid: '#29487d',
    veilOuter: '#1b3054',
    veilEdge: '#12203b',
    softMid: '#233c66',
    softOuter: '#182947',
    softEdge: '#101c30',
    rayGlow: '#2563eb',
    rayPrimary: '#60a5fa',
    rayHot: '#dbeafe',
    core: '#f2f8ff',
  },
  // ヴァイス：紫
  vyse: {
    colorName: 'purple',
    veilMid: '#582f7d',
    veilOuter: '#3b2054',
    veilEdge: '#28153b',
    softMid: '#482866',
    softOuter: '#311b45',
    softEdge: '#211230',
    rayGlow: '#9333ea',
    rayPrimary: '#c084fc',
    rayHot: '#f3e0ff',
    core: '#fbf5ff',
  },
  // ブリーチ：黄白色の閃光
  breach: {
    colorName: 'orange',
    veilMid: '#8a6c28',
    veilOuter: '#614a1c',
    veilEdge: '#423212',
    softMid: '#6b5422',
    softOuter: '#4a3918',
    softEdge: '#332710',
    rayGlow: '#eab308',
    rayPrimary: '#facc15',
    rayHot: '#fef9c3',
    core: '#fffff5',
  },
  // ハッシュ：ピンク
  hush: {
    colorName: 'pink',
    veilMid: '#7d305a',
    veilOuter: '#54203d',
    veilEdge: '#3b152a',
    softMid: '#632949',
    softOuter: '#451c33',
    softEdge: '#2e1222',
    rayGlow: '#db2777',
    rayPrimary: '#f472b6',
    rayHot: '#fce7f3',
    core: '#fff5fa',
  },
  // KAY/O：シアンブルー
  kayo: {
    colorName: 'cyan',
    veilMid: '#245d75',
    veilOuter: '#194052',
    veilEdge: '#112b38',
    softMid: '#204d61',
    softOuter: '#163542',
    softEdge: '#0f242e',
    rayGlow: '#0284c7',
    rayPrimary: '#38bdf8',
    rayHot: '#e0f2fe',
    core: '#f4fbff',
  },
  // ゲッコー（ディジー）：青いプラズマ液体スプラッター
  gekko: {
    colorName: 'blue',
    veilMid: '#1f547a',
    veilOuter: '#163b57',
    veilEdge: '#0e273b',
    softMid: '#1b4563',
    softOuter: '#123047',
    softEdge: '#0b1f2e',
    rayGlow: '#0284c7',
    rayPrimary: '#38bdf8',
    rayHot: '#e0f2fe',
    core: '#f4fbff',
  },
  // レイナ：マゼンタパープル
  reyna: {
    colorName: 'magenta',
    veilMid: '#6b2a75',
    veilOuter: '#481c50',
    veilEdge: '#301236',
    softMid: '#57245e',
    softOuter: '#3b1840',
    softEdge: '#27102b',
    rayGlow: '#a21caf',
    rayPrimary: '#e879f9',
    rayHot: '#fae8ff',
    core: '#fdf4ff',
  },
  // オーメン：インディゴブルー
  omen: {
    colorName: 'indigo',
    veilMid: '#313775',
    veilOuter: '#212552',
    veilEdge: '#161838',
    softMid: '#292e61',
    softOuter: '#1c1f42',
    softEdge: '#12142e',
    rayGlow: '#4f46e5',
    rayPrimary: '#818cf8',
    rayHot: '#e0e7ff',
    core: '#f4f6ff',
  },
  // フェイド：ダークバイオレット
  fade: {
    colorName: 'violet',
    veilMid: '#482d69',
    veilOuter: '#311e47',
    veilEdge: '#201330',
    softMid: '#3b2554',
    softOuter: '#28193a',
    softEdge: '#1a1026',
    rayGlow: '#7e22ce',
    rayPrimary: '#a855f7',
    rayHot: '#f3e8ff',
    core: '#faf5ff',
  },
  // シンペイ（イトウ）：ゴールドイエロー
  ito: {
    colorName: 'gold',
    veilMid: '#7d6328',
    veilOuter: '#54431b',
    veilEdge: '#3b2e12',
    softMid: '#634f21',
    softOuter: '#453717',
    softEdge: '#2e240f',
    rayGlow: '#ca8a04',
    rayPrimary: '#facc15',
    rayHot: '#fef9c3',
    core: '#fffef0',
  },
};

export function getAgentFlashPalette(agentId?: AgentId | null): AgentFlashPalette {
  if (agentId && AGENT_FLASH_PALETTES[agentId]) {
    return AGENT_FLASH_PALETTES[agentId] as AgentFlashPalette;
  }
  return DEFAULT_FLASH_PALETTE;
}

export interface FlashOverlayPresentation {
  background: string;
  opacity: number;
  rayOpacity: number;
  isGrayMode: boolean;
  palette: AgentFlashPalette;
}

/**
 * Pure presentation helper for VALORANT-style radial starburst flashblind overlay & comfort modes:
 * - 'full': Opaque dusty agent-colored veil + vivid central starburst rays matching the flashing agent
 * - 'soft': Eye-friendly softened tint & reduced ray intensity while keeping agent color identity
 * - 'gray': Neutral charcoal/slate gray-out to eliminate bright glare
 */
export function getFlashOverlayStyle(
  blindFlash: number,
  mode: FlashScreenMode = 'full',
  agentId?: AgentId | null
): FlashOverlayPresentation {
  const clamped = Math.max(0, Math.min(1, blindFlash));
  const palette = getAgentFlashPalette(agentId);
  if (mode === 'gray') {
    return {
      background:
        'radial-gradient(circle at 50% 43%, #525866 0%, #3d4350 58%, #242933 100%)',
      opacity: Math.min(1, clamped),
      rayOpacity: Math.min(0.22, clamped * 0.25),
      isGrayMode: true,
      palette,
    };
  }
  if (mode === 'soft') {
    return {
      background: `radial-gradient(circle at 50% 43%, ${palette.softMid} 0%, ${palette.softOuter} 56%, ${palette.softEdge} 100%)`,
      opacity: Math.min(0.94, clamped * 0.94),
      rayOpacity: Math.min(0.56, clamped * 0.62),
      isGrayMode: false,
      palette,
    };
  }
  return {
    background: `radial-gradient(circle at 50% 43%, ${palette.veilMid} 0%, ${palette.veilOuter} 56%, ${palette.veilEdge} 100%)`,
    opacity: Math.min(1, clamped),
    rayOpacity: Math.min(1, clamped * 1.06),
    isGrayMode: false,
    palette,
  };
}

interface StarburstRaySpec {
  angleDeg: number;
  length: number;
  spreadDeg: number;
  weight: number;
}

// Primary asymmetric VALORANT-style starburst rays (bold X-diagonals + organic secondary streaks)
const PRIMARY_FLASH_RAYS: StarburstRaySpec[] = [
  { angleDeg: -140, length: 1180, spreadDeg: 3.1, weight: 1.0 },
  { angleDeg: -41, length: 1180, spreadDeg: 3.1, weight: 1.0 },
  { angleDeg: 38, length: 1180, spreadDeg: 3.0, weight: 0.98 },
  { angleDeg: 139, length: 1180, spreadDeg: 3.0, weight: 0.98 },
  { angleDeg: -95, length: 820, spreadDeg: 1.9, weight: 0.72 },
  { angleDeg: -66, length: 880, spreadDeg: 2.3, weight: 0.82 },
  { angleDeg: 87, length: 860, spreadDeg: 1.8, weight: 0.72 },
  { angleDeg: 113, length: 920, spreadDeg: 2.3, weight: 0.84 },
  { angleDeg: -162, length: 1020, spreadDeg: 2.1, weight: 0.68 },
  { angleDeg: 176, length: 1040, spreadDeg: 1.5, weight: 0.62 },
  { angleDeg: -3, length: 1060, spreadDeg: 1.5, weight: 0.62 },
  { angleDeg: 19, length: 1020, spreadDeg: 2.1, weight: 0.7 },
  { angleDeg: -120, length: 740, spreadDeg: 1.5, weight: 0.56 },
  { angleDeg: 61, length: 760, spreadDeg: 1.5, weight: 0.56 },
];

// Fine inner sunburst spikes surrounding the blinding core
const FINE_FLASH_NEEDLES: StarburstRaySpec[] = Array.from({ length: 36 }, (_, i) => {
  const angleDeg = -180 + i * 10 + ((i % 3) - 1) * 2.1;
  const lenFactor = 0.62 + ((i * 37) % 11) * 0.055;
  return {
    angleDeg,
    length: Math.round(330 * lenFactor),
    spreadDeg: 1.05 + (i % 3) * 0.45,
    weight: 0.45 + (i % 4) * 0.14,
  };
});

function buildRayPolygonPoints(
  cx: number,
  cy: number,
  angleDeg: number,
  length: number,
  spreadDeg: number
): string {
  const radA = ((angleDeg - spreadDeg) * Math.PI) / 180;
  const radB = ((angleDeg + spreadDeg) * Math.PI) / 180;
  const radMid = (angleDeg * Math.PI) / 180;
  const x1 = cx + Math.cos(radA) * length;
  const y1 = cy + Math.sin(radA) * length;
  const xTip = cx + Math.cos(radMid) * (length * 1.06);
  const yTip = cy + Math.sin(radMid) * (length * 1.06);
  const x2 = cx + Math.cos(radB) * length;
  const y2 = cy + Math.sin(radB) * length;
  return `${cx.toFixed(1)},${cy.toFixed(1)} ${x1.toFixed(1)},${y1.toFixed(1)} ${xTip.toFixed(1)},${yTip.toFixed(1)} ${x2.toFixed(1)},${y2.toFixed(1)}`;
}

/**
 * Fullscreen VALORANT starburst blind flash overlay tinted by the flashing agent's signature hue.
 */
export const ValorantFlashScreenOverlay: React.FC<{
  blindFlash: number;
  agentId?: AgentId | null;
  mode?: FlashScreenMode;
}> = ({ blindFlash, agentId, mode = 'full' }) => {
  const clamped = Math.max(0, Math.min(1, blindFlash));
  if (clamped <= 0) return null;

  const presentation = getFlashOverlayStyle(clamped, mode, agentId);
  const { palette, isGrayMode } = presentation;
  const cx = 800;
  const cy = 388;
  const rayGlowColor = isGrayMode ? '#94a3b8' : palette.rayGlow;
  const rayPrimaryColor = isGrayMode ? '#cbd5e1' : palette.rayPrimary;
  const rayHotColor = isGrayMode ? '#e2e8f0' : palette.rayHot;
  const coreColor = isGrayMode ? '#f1f5f9' : palette.core;
  const scale = 0.94 + clamped * 0.1;

  return (
    <div
      className="pointer-events-none fixed inset-0 flex items-center justify-center overflow-hidden"
      style={{
        background: presentation.background,
        opacity: presentation.opacity,
      }}
      data-flash-agent={agentId ?? 'default'}
      data-flash-color={palette.colorName}
    >
      <svg
        viewBox="0 0 1600 900"
        preserveAspectRatio="xMidYMid slice"
        className="h-full w-full"
        style={{
          opacity: presentation.rayOpacity,
          transform: `scale(${scale.toFixed(3)})`,
          transformOrigin: '50% 43%',
        }}
        aria-hidden="true"
      >
        <defs>
          <radialGradient
            id="vflash-outer-ray-grad"
            gradientUnits="userSpaceOnUse"
            cx={cx}
            cy={cy}
            r="1120"
          >
            <stop offset="0%" stopColor={coreColor} stopOpacity="0.98" />
            <stop offset="9%" stopColor={rayHotColor} stopOpacity="0.92" />
            <stop offset="28%" stopColor={rayPrimaryColor} stopOpacity="0.72" />
            <stop offset="65%" stopColor={rayGlowColor} stopOpacity="0.34" />
            <stop offset="100%" stopColor={rayGlowColor} stopOpacity="0" />
          </radialGradient>
          <radialGradient
            id="vflash-inner-ray-grad"
            gradientUnits="userSpaceOnUse"
            cx={cx}
            cy={cy}
            r="1020"
          >
            <stop offset="0%" stopColor={coreColor} stopOpacity="1" />
            <stop offset="12%" stopColor={rayHotColor} stopOpacity="0.94" />
            <stop offset="40%" stopColor={rayPrimaryColor} stopOpacity="0.62" />
            <stop offset="78%" stopColor={rayGlowColor} stopOpacity="0.16" />
            <stop offset="100%" stopColor={rayGlowColor} stopOpacity="0" />
          </radialGradient>
          <radialGradient
            id="vflash-needle-grad"
            gradientUnits="userSpaceOnUse"
            cx={cx}
            cy={cy}
            r="390"
          >
            <stop offset="0%" stopColor={coreColor} stopOpacity="0.96" />
            <stop offset="28%" stopColor={rayHotColor} stopOpacity="0.76" />
            <stop offset="68%" stopColor={rayPrimaryColor} stopOpacity="0.28" />
            <stop offset="100%" stopColor={rayGlowColor} stopOpacity="0" />
          </radialGradient>
          <radialGradient
            id="vflash-core-halo"
            gradientUnits="userSpaceOnUse"
            cx={cx}
            cy={cy}
            r="260"
          >
            <stop offset="0%" stopColor={coreColor} stopOpacity="1" />
            <stop offset="16%" stopColor={rayHotColor} stopOpacity="0.94" />
            <stop offset="42%" stopColor={rayPrimaryColor} stopOpacity="0.52" />
            <stop offset="75%" stopColor={rayGlowColor} stopOpacity="0.18" />
            <stop offset="100%" stopColor={rayGlowColor} stopOpacity="0" />
          </radialGradient>
          <radialGradient
            id="vflash-core-hotspot"
            gradientUnits="userSpaceOnUse"
            cx={cx}
            cy={cy}
            r="68"
          >
            <stop offset="0%" stopColor="#ffffff" stopOpacity="1" />
            <stop offset="45%" stopColor={coreColor} stopOpacity="0.96" />
            <stop offset="82%" stopColor={rayHotColor} stopOpacity="0.55" />
            <stop offset="100%" stopColor={rayPrimaryColor} stopOpacity="0" />
          </radialGradient>
          <filter id="vflash-blur-lg" x="-20%" y="-20%" width="140%" height="140%">
            <feGaussianBlur stdDeviation="12" />
          </filter>
          <filter id="vflash-blur-sm" x="-15%" y="-15%" width="130%" height="130%">
            <feGaussianBlur stdDeviation="2.6" />
          </filter>
        </defs>

        {/* Soft atmospheric glow behind primary beams */}
        <g filter="url(#vflash-blur-lg)">
          {PRIMARY_FLASH_RAYS.map((ray, idx) => (
            <polygon
              key={`glow-${idx}`}
              points={buildRayPolygonPoints(cx, cy, ray.angleDeg, ray.length, ray.spreadDeg * 2.1)}
              fill="url(#vflash-outer-ray-grad)"
              opacity={ray.weight * 0.82}
            />
          ))}
        </g>

        {/* Fine sunburst needle crown around the blinding core */}
        <g filter="url(#vflash-blur-sm)">
          {FINE_FLASH_NEEDLES.map((ray, idx) => (
            <polygon
              key={`needle-${idx}`}
              points={buildRayPolygonPoints(cx, cy, ray.angleDeg, ray.length, ray.spreadDeg)}
              fill="url(#vflash-needle-grad)"
              opacity={ray.weight}
            />
          ))}
        </g>

        {/* Razor-sharp luminous primary starburst beams */}
        <g filter="url(#vflash-blur-sm)">
          {PRIMARY_FLASH_RAYS.map((ray, idx) => (
            <polygon
              key={`beam-${idx}`}
              points={buildRayPolygonPoints(cx, cy, ray.angleDeg, ray.length, ray.spreadDeg * 0.72)}
              fill="url(#vflash-inner-ray-grad)"
              opacity={ray.weight}
            />
          ))}
        </g>

        {/* Central blinding flare halo & white-hot star core */}
        <circle cx={cx} cy={cy} r="260" fill="url(#vflash-core-halo)" />
        <circle cx={cx} cy={cy} r="68" fill="url(#vflash-core-hotspot)" />
      </svg>

      {isGrayMode && clamped > 0.25 && (
        <div className="absolute font-mono text-xs font-bold tracking-[0.38em] text-white/35">
          BLINDED
        </div>
      )}
    </div>
  );
};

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

/**
 * Reusable player banner artwork renderer for Lobby Party Banner, Collection customization,
 * Home profile badge, Career header, and Match Intro VS strips.
 * - Default banner (`valorant_default`): Iconic crimson-obsidian VALORANT typography & emblem card
 * - Agent banners (`agent`): Official character portrait artwork with accent lighting
 * - Collection banners: Geometric tactical gradient cards
 */
export const PlayerCardBannerArt: React.FC<{
  card: PlayerCardItem;
  variant?: 'tall' | 'card' | 'wide' | 'badge';
  className?: string;
  showWatermark?: boolean;
}> = ({ card, variant = 'card', className = 'absolute inset-0 h-full w-full', showWatermark = true }) => {
  if (card.motif === 'valorant_default') {
    const isBadge = variant === 'badge';
    const isWide = variant === 'wide';
    const isTall = variant === 'tall';
    return (
      <div
        className={`pointer-events-none select-none overflow-hidden ${className}`}
        style={{
          background:
            'linear-gradient(168deg, #3c101d 0%, #1c0c16 42%, #0e1622 80%, #1a0b12 100%)',
        }}
      >
        {/* Architectural diagonal grid & crimson top accent */}
        <svg
          viewBox="0 0 180 300"
          className="absolute inset-0 h-full w-full"
          preserveAspectRatio="xMidYMid slice"
          aria-hidden="true"
        >
          <defs>
            <linearGradient id="valDefaultGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#ff4655" stopOpacity="0.24" />
              <stop offset="48%" stopColor="#120c15" stopOpacity="0.12" />
              <stop offset="100%" stopColor="#ff4655" stopOpacity="0.34" />
            </linearGradient>
          </defs>
          <rect width="180" height="300" fill="url(#valDefaultGrad)" />
          <line x1="16" y1="0" x2="16" y2="300" stroke="#ff4655" strokeOpacity="0.22" strokeWidth="1" />
          <line x1="164" y1="0" x2="164" y2="300" stroke="#ff4655" strokeOpacity="0.22" strokeWidth="1" />
          <polygon points="0,0 74,0 0,94" fill="#ff4655" fillOpacity="0.14" />
          <polygon points="180,300 104,300 180,206" fill="#ff4655" fillOpacity="0.16" />
          <path d="M26 24 H154 M26 276 H154" stroke="#ffffff" strokeOpacity="0.12" strokeWidth="1" />
        </svg>

        {isBadge ? (
          <div className="relative z-10 flex h-full w-full flex-col items-center justify-center">
            <ValorantMarkSvg className="h-5 w-5 text-[#ff4655] drop-shadow-[0_2px_6px_rgba(255,70,85,0.55)]" />
          </div>
        ) : isWide ? (
          <div className="relative z-10 flex h-full w-full items-center justify-center gap-2.5 px-4">
            <ValorantMarkSvg className="h-5 w-5 shrink-0 text-[#ff4655] drop-shadow-[0_2px_8px_rgba(255,70,85,0.45)]" />
            <span className="font-valorant text-lg font-black tracking-[0.26em] text-[#ece8e1] drop-shadow-[0_2px_10px_rgba(0,0,0,0.75)] sm:text-xl">
              VALORANT
            </span>
          </div>
        ) : (
          <div
            className={`relative z-10 flex h-full w-full flex-col items-center justify-center px-2 text-center ${
              isTall ? 'pb-16' : 'pb-2'
            }`}
          >
            {/* Subtle vertical background watermark for tall banner */}
            {isTall && showWatermark && (
              <div
                className="pointer-events-none absolute inset-x-0 top-6 flex justify-center font-valorant text-[44px] font-black leading-none tracking-[0.18em] text-[#ff4655]/10"
                style={{ writingMode: 'vertical-rl' }}
              >
                VALORANT
              </div>
            )}
            <ValorantMarkSvg
              className={`${
                isTall ? 'h-12 w-12' : 'h-8 w-8'
              } text-[#ff4655] drop-shadow-[0_4px_14px_rgba(255,70,85,0.5)]`}
            />
            <div className="mt-2 h-[2px] w-10 bg-gradient-to-r from-transparent via-[#ff4655] to-transparent" />
            <div
              className={`mt-2 font-valorant font-black tracking-[0.22em] text-[#ece8e1] drop-shadow-[0_2px_10px_rgba(0,0,0,0.85)] ${
                isTall ? 'text-xl' : 'text-sm'
              }`}
            >
              VALORANT
            </div>
            {showWatermark && (
              <div className="mt-0.5 font-mono text-[8px] font-bold tracking-[0.28em] text-[#ff8a94]/80">
                PROTOCOL // 00
              </div>
            )}
          </div>
        )}
      </div>
    );
  }

  if (card.motif === 'agent' && card.agentId) {
    const ag = AGENTS[card.agentId] || AGENTS.jett;
    const isBadge = variant === 'badge';
    const isWide = variant === 'wide';
    const isTall = variant === 'tall';
    return (
      <div
        className={`pointer-events-none select-none overflow-hidden ${className}`}
        style={{
          background: `radial-gradient(ellipse 95% 65% at 50% 18%, ${ag.accentHex}66 0%, #101b27 60%, #091018 100%)`,
        }}
      >
        {/* Subtle geometric slash behind agent */}
        <div
          className="absolute inset-0 opacity-30"
          style={{
            background: `linear-gradient(135deg, ${ag.accentHex}44 0%, transparent 48%, ${ag.accentHex}22 100%)`,
          }}
        />
        {showWatermark && !isBadge && !isWide && (
          <div
            className="pointer-events-none absolute right-1.5 top-3 font-valorant text-[28px] font-black uppercase leading-none tracking-[0.14em] text-white/10"
            style={{ writingMode: 'vertical-rl' }}
          >
            {ag.codename}
          </div>
        )}
        {isBadge ? (
          <OfficialAgentImg
            agentId={ag.id}
            variant="display"
            alt={ag.nameJa}
            className="relative z-10 h-full w-full scale-[1.12] object-cover object-top"
          />
        ) : (
          <div
            className={`relative z-10 flex h-full w-full items-start justify-center overflow-hidden ${
              isTall ? 'pt-2' : isWide ? '' : 'pt-1'
            }`}
          >
            <OfficialAgentImg
              agentId={ag.id}
              variant="portrait"
              alt={ag.nameJa}
              className={`w-auto max-w-none object-contain object-top drop-shadow-[0_10px_20px_rgba(0,0,0,0.62)] ${
                isWide
                  ? 'h-[215%] opacity-65'
                  : isTall
                    ? 'h-[88%] opacity-95'
                    : 'h-[148%] opacity-95'
              }`}
            />
          </div>
        )}
        {/* Crisp edge vignette so foreground text / level badge remains sharp */}
        <div
          className="absolute inset-0 z-10"
          style={{
            background: isBadge
              ? 'linear-gradient(180deg, rgba(8,14,22,0.04) 0%, rgba(8,14,22,0.06) 65%, rgba(8,14,22,0.45) 100%)'
              : isWide
                ? 'linear-gradient(90deg, rgba(8,14,22,0.72) 0%, rgba(8,14,22,0.18) 50%, rgba(8,14,22,0.72) 100%)'
                : 'linear-gradient(180deg, rgba(8,14,22,0.10) 0%, rgba(8,14,22,0.06) 52%, rgba(8,14,22,0.84) 100%)',
          }}
        />
        {!isBadge && (
          <span
            className="absolute inset-x-0 top-0 z-20 h-[2px]"
            style={{ backgroundColor: ag.accentHex }}
          />
        )}
      </div>
    );
  }

  // Standard collection banner cards
  return (
    <div
      className={`pointer-events-none select-none overflow-hidden ${className}`}
      style={{
        background: `linear-gradient(160deg, ${card.accentFrom} 0%, ${card.accentTo} 100%)`,
      }}
    >
      <div
        className="absolute inset-0 opacity-20"
        style={{
          backgroundImage:
            'linear-gradient(135deg, rgba(255,255,255,0.18) 0%, transparent 45%, rgba(255,255,255,0.08) 100%)',
        }}
      />
      {variant !== 'wide' && (
        <div className="relative z-10 flex h-full w-full items-center justify-center">
          <ValorantMarkSvg
            className={`${
              variant === 'badge' ? 'h-5 w-5' : variant === 'tall' ? 'h-12 w-12 mb-12' : 'h-8 w-8'
            } text-white/25`}
          />
        </div>
      )}
    </div>
  );
};

/**
 * Renders the official rank tier image, or a crisp tactical Unranked crest SVG when imageUrl is empty.
 */
export const RankBadgeIcon: React.FC<{
  imageUrl?: string | null;
  alt: string;
  className?: string;
}> = ({ imageUrl, alt, className = 'h-10 w-10' }) => {
  if (imageUrl) {
    return (
      <img
        src={imageUrl}
        alt={alt}
        draggable={false}
        className={`shrink-0 object-contain ${className}`}
      />
    );
  }
  return (
    <svg
      viewBox="0 0 64 64"
      fill="none"
      role="img"
      aria-label={alt}
      className={`shrink-0 ${className}`}
    >
      <polygon
        points="32,4 56,18 56,46 32,60 8,46 8,18"
        fill="#15202b"
        stroke="#64748b"
        strokeWidth="2.5"
      />
      <polygon
        points="32,11 49,21 49,43 32,53 15,43 15,21"
        fill="#1e293b"
        stroke="#94a3b8"
        strokeWidth="1.5"
        strokeOpacity="0.6"
      />
      <polygon
        points="32,19 42,32 32,45 22,32"
        fill="none"
        stroke="#cbd5e1"
        strokeWidth="2"
        strokeOpacity="0.7"
      />
      <line x1="25" y1="32" x2="39" y2="32" stroke="#94a3b8" strokeWidth="2.2" />
    </svg>
  );
};
