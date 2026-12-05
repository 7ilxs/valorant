import type { CrosshairSettings } from './types';

export interface CrosshairPresetDefinition {
  id: string;
  name: string;
  desc: string;
  category: 'cross' | 'dot' | 'dynamic' | 'sniper';
  valorantCode: string;
  config: CrosshairSettings;
}

export interface DecodedValorantCrosshairBundle {
  format: 'valorant' | 'rp-ch1';
  primary: CrosshairSettings;
  ads?: CrosshairSettings;
  sniper?: CrosshairSettings;
  useSeparateAds?: boolean;
  useSeparateSniper?: boolean;
  ignoredKeysCount: number;
}

export const VALORANT_COLOR_PALETTE: ReadonlyArray<{
  index: number;
  nameJa: string;
  hex: string;
}> = [
  { index: 0, nameJa: 'ホワイト', hex: '#FFFFFF' },
  { index: 1, nameJa: 'グリーン', hex: '#00FF00' },
  { index: 2, nameJa: 'イエローグリーン', hex: '#7FFF00' },
  { index: 3, nameJa: 'グリーンイエロー', hex: '#DFFF00' },
  { index: 4, nameJa: 'イエロー', hex: '#FFFF00' },
  { index: 5, nameJa: 'シアン', hex: '#00FFFF' },
  { index: 6, nameJa: 'ピンク', hex: '#FF00FF' },
  { index: 7, nameJa: 'レッド', hex: '#FF0000' },
];

const DEFAULT_PRIMARY_BASE: CrosshairSettings = {
  color: '#FFFFFF',
  size: 6,
  thickness: 2,
  gap: 3,
  dynamic: false,
  innerOpacity: 0.8,
  centerDot: false,
  centerDotSize: 2,
  centerDotOpacity: 1,
  outlines: true,
  outlineOpacity: 0.5,
  outlineThickness: 1,
  outerLines: false,
  outerLength: 2,
  outerThickness: 2,
  outerOffset: 10,
  outerOpacity: 0.35,
  movementError: false,
  firingError: false,
};

function clamp(v: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, v));
}

function roundTo(v: number, digits = 3): number {
  const m = 10 ** digits;
  return Math.round(v * m) / m;
}

function normalizeHex(raw: string, fallback = '#FFFFFF'): string {
  const cleaned = raw.trim().replace(/^#/, '');
  if (/^[0-9A-Fa-f]{8}$/.test(cleaned)) {
    return `#${cleaned.slice(0, 6).toUpperCase()}`;
  }
  if (/^[0-9A-Fa-f]{6}$/.test(cleaned)) {
    return `#${cleaned.toUpperCase()}`;
  }
  if (/^[0-9A-Fa-f]{3}$/.test(cleaned)) {
    const r = cleaned[0];
    const g = cleaned[1];
    const b = cleaned[2];
    return `#${r}${r}${g}${g}${b}${b}`.toUpperCase();
  }
  return fallback;
}

function findValorantColorIndex(hex: string): number {
  const target = normalizeHex(hex, '#FFFFFF');
  const exact = VALORANT_COLOR_PALETTE.find((entry) => entry.hex === target);
  if (exact) return exact.index;
  return 8;
}

function parseFiniteNum(val: string | undefined): number | null {
  if (val === undefined || val === '') return null;
  const n = Number(val);
  return Number.isFinite(n) ? n : null;
}

function parseProfileSection(
  kv: Map<string, string>,
  fallback: CrosshairSettings,
  isSniper: boolean
): { config: CrosshairSettings; ignoredKeysCount: number } {
  const result: CrosshairSettings = { ...fallback };
  let ignoredKeysCount = 0;

  let colorHex = fallback.color;
  const cNum = parseFiniteNum(kv.get('c'));
  if (cNum !== null) {
    const idx = Math.round(cNum);
    if (idx >= 0 && idx < VALORANT_COLOR_PALETTE.length) {
      colorHex = VALORANT_COLOR_PALETTE[idx].hex;
    } else if (idx === 8 && kv.has('u')) {
      colorHex = normalizeHex(kv.get('u') || '', colorHex);
    }
  } else if (kv.has('u')) {
    colorHex = normalizeHex(kv.get('u') || '', colorHex);
  }
  result.color = colorHex;

  if (isSniper) {
    const knownSniperKeys = new Set(['c', 'u', 'd', 's', 'o', 't', 'h']);
    kv.forEach((_, k) => {
      if (!knownSniperKeys.has(k)) ignoredKeysCount++;
    });

    result.size = 0;
    result.innerOpacity = 0;
    result.outerLines = false;
    result.movementError = false;
    result.firingError = false;
    result.dynamic = false;
    result.centerDot = true;

    const dVal = parseFiniteNum(kv.get('d'));
    if (dVal !== null) result.centerDot = dVal !== 0;

    const sVal = parseFiniteNum(kv.get('s'));
    if (sVal !== null) {
      result.centerDotSize = clamp(Math.round(sVal * 2), 1, 6);
    }
    const oVal = parseFiniteNum(kv.get('o'));
    if (oVal !== null) {
      result.centerDotOpacity = clamp(roundTo(oVal, 3), 0, 1);
    }
    const hVal = parseFiniteNum(kv.get('h'));
    if (hVal !== null) result.outlines = hVal !== 0;
    const tVal = parseFiniteNum(kv.get('t'));
    if (tVal !== null) result.outlineThickness = clamp(Math.round(tVal), 1, 4);

    return { config: result, ignoredKeysCount };
  }

  const knownKeys = new Set([
    'c',
    'u',
    'h',
    'o',
    't',
    'd',
    'a',
    'z',
    'f',
    'm',
    '0b',
    '0l',
    '0v',
    '0g',
    '0t',
    '0o',
    '0a',
    '0f',
    '0m',
    '0s',
    '0e',
    '1b',
    '1l',
    '1v',
    '1g',
    '1t',
    '1o',
    '1a',
    '1f',
    '1m',
    '1s',
    '1e',
  ]);
  kv.forEach((_, k) => {
    if (!knownKeys.has(k)) ignoredKeysCount++;
  });

  const hVal = parseFiniteNum(kv.get('h'));
  if (hVal !== null) result.outlines = hVal !== 0;
  const oVal = parseFiniteNum(kv.get('o'));
  if (oVal !== null) result.outlineOpacity = clamp(roundTo(oVal, 3), 0, 1);
  const tVal = parseFiniteNum(kv.get('t'));
  if (tVal !== null) result.outlineThickness = clamp(Math.round(tVal), 1, 4);

  const dVal = parseFiniteNum(kv.get('d'));
  if (dVal !== null) result.centerDot = dVal !== 0;
  const aVal = parseFiniteNum(kv.get('a'));
  if (aVal !== null) result.centerDotOpacity = clamp(roundTo(aVal, 3), 0, 1);
  const zVal = parseFiniteNum(kv.get('z'));
  if (zVal !== null) result.centerDotSize = clamp(Math.round(zVal), 1, 8);

  const innerShow = parseFiniteNum(kv.get('0b'));
  const innerLen = parseFiniteNum(kv.get('0l'));
  const innerThick = parseFiniteNum(kv.get('0t'));
  const innerOffset = parseFiniteNum(kv.get('0o'));
  const innerAlpha = parseFiniteNum(kv.get('0a'));

  if (innerLen !== null) result.size = clamp(Math.round(innerLen), 0, 20);
  if (innerThick !== null) result.thickness = clamp(Math.round(innerThick), 1, 10);
  if (innerOffset !== null) result.gap = clamp(Math.round(innerOffset), 0, 20);
  if (innerAlpha !== null) result.innerOpacity = clamp(roundTo(innerAlpha, 3), 0, 1);

  if (innerShow === 0) {
    result.size = 0;
    result.innerOpacity = 0;
  } else if (innerShow === 1 && result.innerOpacity === 0) {
    result.innerOpacity = 1;
  }

  const outerShow = parseFiniteNum(kv.get('1b'));
  const outerLen = parseFiniteNum(kv.get('1l'));
  const outerThick = parseFiniteNum(kv.get('1t'));
  const outerOffset = parseFiniteNum(kv.get('1o'));
  const outerAlpha = parseFiniteNum(kv.get('1a'));

  const hasExplicitOuterParam =
    outerLen !== null || outerThick !== null || outerOffset !== null || outerAlpha !== null;

  if (outerShow !== null) {
    result.outerLines = outerShow !== 0;
  } else if (hasExplicitOuterParam) {
    result.outerLines = true;
  } else {
    result.outerLines = false;
  }

  if (outerLen !== null) result.outerLength = clamp(Math.round(outerLen), 0, 16);
  if (outerThick !== null) result.outerThickness = clamp(Math.round(outerThick), 1, 6);
  if (outerOffset !== null) result.outerOffset = clamp(Math.round(outerOffset), 0, 24);
  if (outerAlpha !== null) result.outerOpacity = clamp(roundTo(outerAlpha, 3), 0, 1);

  const move0 = parseFiniteNum(kv.get('0m'));
  const fire0 = parseFiniteNum(kv.get('0f'));
  const move1 = parseFiniteNum(kv.get('1m'));
  const fire1 = parseFiniteNum(kv.get('1f'));

  const moveErr = move0 !== null ? move0 !== 0 : move1 !== null ? move1 !== 0 : false;
  const fireErr = fire0 !== null ? fire0 !== 0 : fire1 !== null ? fire1 !== 0 : false;
  result.movementError = moveErr;
  result.firingError = fireErr;
  result.dynamic = Boolean(moveErr || fireErr);

  return { config: result, ignoredKeysCount };
}

function encodeProfileTokens(ch: CrosshairSettings, isSniper: boolean): string[] {
  const tokens: string[] = [];
  const colorIdx = findValorantColorIndex(ch.color || '#00F5D4');
  if (colorIdx === 8) {
    tokens.push('c', '8', 'u', `${normalizeHex(ch.color, '#00F5D4').replace('#', '')}FF`);
  } else if (colorIdx !== 0) {
    tokens.push('c', String(colorIdx));
  }

  if (isSniper) {
    tokens.push('d', ch.centerDot === false ? '0' : '1');
    const dotThick = clamp(roundTo((ch.centerDotSize ?? 2) / 2, 2), 0.5, 4);
    tokens.push('s', String(dotThick));
    tokens.push('o', String(clamp(roundTo(ch.centerDotOpacity ?? 1, 3), 0, 1)));
    return tokens;
  }

  const outlinesOn = ch.outlines !== false;
  tokens.push('h', outlinesOn ? '1' : '0');
  if (outlinesOn) {
    tokens.push('o', String(clamp(roundTo(ch.outlineOpacity ?? 0.75, 3), 0, 1)));
    tokens.push('t', String(clamp(Math.round(ch.outlineThickness ?? 1), 1, 4)));
  }

  if (ch.centerDot) {
    tokens.push('d', '1');
    tokens.push('z', String(clamp(Math.round(ch.centerDotSize ?? 2), 1, 6)));
    tokens.push('a', String(clamp(roundTo(ch.centerDotOpacity ?? 1, 3), 0, 1)));
  }

  tokens.push('f', '0');

  const showInner = (ch.size ?? 0) > 0 && (ch.innerOpacity ?? 1) > 0;
  if (!showInner) {
    tokens.push('0b', '0');
  } else {
    tokens.push('0t', String(clamp(Math.round(ch.thickness ?? 2), 1, 10)));
    tokens.push('0l', String(clamp(Math.round(ch.size ?? 4), 0, 20)));
    tokens.push('0o', String(clamp(Math.round(ch.gap ?? 2), 0, 20)));
    tokens.push('0a', String(clamp(roundTo(ch.innerOpacity ?? 1, 3), 0, 1)));
    tokens.push('0f', (ch.firingError ?? ch.dynamic) ? '1' : '0');
    tokens.push('0m', (ch.movementError ?? ch.dynamic) ? '1' : '0');
  }

  if (!ch.outerLines) {
    tokens.push('1b', '0');
  } else {
    tokens.push('1b', '1');
    tokens.push('1t', String(clamp(Math.round(ch.outerThickness ?? 2), 1, 6)));
    tokens.push('1l', String(clamp(Math.round(ch.outerLength ?? 2), 0, 16)));
    tokens.push('1o', String(clamp(Math.round(ch.outerOffset ?? 10), 0, 24)));
    tokens.push('1a', String(clamp(roundTo(ch.outerOpacity ?? 0.35, 3), 0, 1)));
    tokens.push('1f', (ch.firingError ?? ch.dynamic) ? '1' : '0');
    tokens.push('1m', (ch.movementError ?? ch.dynamic) ? '1' : '0');
  }

  return tokens;
}

export function encodeValorantCrosshairCode(
  primary: CrosshairSettings,
  options?: {
    ads?: CrosshairSettings;
    sniper?: CrosshairSettings;
    useSeparateAds?: boolean;
    useSeparateSniper?: boolean;
  }
): string {
  const parts: string[] = ['0'];
  const useAds = Boolean(options?.useSeparateAds && options?.ads);
  const useSniper = Boolean(options?.useSeparateSniper && options?.sniper);

  if (useAds || useSniper) {
    parts.push('s', '1');
  }

  parts.push('P', ...encodeProfileTokens(primary, false));

  if (useAds && options?.ads) {
    parts.push('A', ...encodeProfileTokens(options.ads, false));
  }
  if (useSniper && options?.sniper) {
    parts.push('S', ...encodeProfileTokens(options.sniper, true));
  }

  return parts.join(';');
}

export function decodeValorantCrosshairCode(raw: string): DecodedValorantCrosshairBundle | null {
  if (!raw || typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;

  const tokens = trimmed.split(';').map((t) => t.trim()).filter((t) => t.length > 0);
  if (tokens.length < 3 || tokens[0] !== '0') return null;

  const sections: Record<'G' | 'P' | 'A' | 'S', Map<string, string>> = {
    G: new Map(),
    P: new Map(),
    A: new Map(),
    S: new Map(),
  };

  let currentSection: 'G' | 'P' | 'A' | 'S' = 'G';
  let sawPrimarySection = false;
  let sawAdsSection = false;
  let sawSniperSection = false;

  let i = 1;
  while (i < tokens.length) {
    const tok = tokens[i];
    if (tok === 'P' || tok === 'p') {
      currentSection = 'P';
      sawPrimarySection = true;
      i += 1;
      continue;
    }
    if (tok === 'A') {
      if (currentSection === 'G' || currentSection === 'P' || currentSection === 'S') {
        currentSection = 'A';
        sawAdsSection = true;
        i += 1;
        continue;
      }
    }
    if (tok === 'S') {
      currentSection = 'S';
      sawSniperSection = true;
      i += 1;
      continue;
    }
    if (i + 1 < tokens.length) {
      const val = tokens[i + 1];
      sections[currentSection].set(tok, val);
      i += 2;
    } else {
      i += 1;
    }
  }

  if (!sawPrimarySection && !sawAdsSection && !sawSniperSection) {
    return null;
  }

  const pRes = parseProfileSection(sections.P, DEFAULT_PRIMARY_BASE, false);
  const ignoredKeysCount = pRes.ignoredKeysCount;

  const bundle: DecodedValorantCrosshairBundle = {
    format: 'valorant',
    primary: pRes.config,
    ignoredKeysCount,
  };

  if (sawAdsSection) {
    const aRes = parseProfileSection(sections.A, pRes.config, false);
    bundle.ads = aRes.config;
    bundle.useSeparateAds = true;
    bundle.ignoredKeysCount += aRes.ignoredKeysCount;
  }

  if (sawSniperSection) {
    const sniperFallback: CrosshairSettings = {
      ...pRes.config,
      color: '#FF4655',
      size: 0,
      innerOpacity: 0,
      centerDot: true,
      centerDotSize: 2,
      centerDotOpacity: 1,
      outerLines: false,
      movementError: false,
      firingError: false,
      dynamic: false,
    };
    const sRes = parseProfileSection(sections.S, sniperFallback, true);
    bundle.sniper = sRes.config;
    bundle.useSeparateSniper = true;
    bundle.ignoredKeysCount += sRes.ignoredKeysCount;
  }

  return bundle;
}

export function decodeLegacyRpCrosshairCode(raw: string): CrosshairSettings | null {
  if (!raw || typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  const tokens = trimmed.split(';');
  if (tokens.length !== 19 || tokens[0] !== 'RP-CH1') return null;
  const hex = tokens[1];
  if (!/^[0-9A-Fa-f]{6}$/.test(hex)) return null;
  const nums = tokens.slice(2).map((t) => Number(t));
  if (nums.some((n) => !Number.isFinite(n))) return null;
  const moveErr = nums[15] === 1;
  const fireErr = nums[16] === 1;
  return {
    color: `#${hex.toUpperCase()}`,
    size: clamp(Math.round(nums[0]), 0, 20),
    thickness: clamp(Math.round(nums[1]), 1, 10),
    gap: clamp(Math.round(nums[2]), 0, 20),
    innerOpacity: clamp(nums[3], 0, 100) / 100,
    centerDot: nums[4] === 1,
    centerDotSize: clamp(Math.round(nums[5]), 1, 8),
    centerDotOpacity: clamp(nums[6], 0, 100) / 100,
    outlines: nums[7] === 1,
    outlineThickness: clamp(Math.round(nums[8]), 1, 4),
    outlineOpacity: clamp(nums[9], 0, 100) / 100,
    outerLines: nums[10] === 1,
    outerLength: clamp(Math.round(nums[11]), 0, 16),
    outerThickness: clamp(Math.round(nums[12]), 1, 8),
    outerOffset: clamp(Math.round(nums[13]), 0, 30),
    outerOpacity: clamp(nums[14], 0, 100) / 100,
    movementError: moveErr,
    firingError: fireErr,
    dynamic: Boolean(moveErr || fireErr),
  };
}

export function parseAnyCrosshairCode(raw: string): DecodedValorantCrosshairBundle | null {
  const val = decodeValorantCrosshairCode(raw);
  if (val) return val;
  const legacy = decodeLegacyRpCrosshairCode(raw);
  if (legacy) {
    return {
      format: 'rp-ch1',
      primary: legacy,
      ignoredKeysCount: 0,
    };
  }
  return null;
}

export const PRO_CROSSHAIR_PRESETS: CrosshairPresetDefinition[] = [
  {
    id: 'tenz-cyan',
    name: 'TENZ CYAN',
    desc: '1-4-2-2 シアン定番クロス',
    category: 'cross',
    valorantCode: '0;P;c;5;h;0;f;0;0t;2;0l;4;0o;2;0a;1;0f;0;0m;0;1b;0',
    config: {
      color: '#00FFFF',
      size: 4,
      thickness: 2,
      gap: 2,
      innerOpacity: 1,
      centerDot: false,
      centerDotSize: 2,
      centerDotOpacity: 1,
      outlines: false,
      outlineThickness: 1,
      outlineOpacity: 0.5,
      outerLines: false,
      outerLength: 2,
      outerThickness: 2,
      outerOffset: 10,
      outerOpacity: 0.35,
      movementError: false,
      firingError: false,
      dynamic: false,
    },
  },
  {
    id: 'aspas-slim',
    name: 'ASPAS SLIM',
    desc: '極細1-3-1-2 ホワイト細身クロス',
    category: 'cross',
    valorantCode: '0;P;h;0;f;0;0t;1;0l;3;0o;2;0a;1;0f;0;0m;0;1b;0',
    config: {
      color: '#FFFFFF',
      size: 3,
      thickness: 1,
      gap: 2,
      innerOpacity: 1,
      centerDot: false,
      centerDotSize: 2,
      centerDotOpacity: 1,
      outlines: false,
      outlineThickness: 1,
      outlineOpacity: 0.5,
      outerLines: false,
      outerLength: 2,
      outerThickness: 2,
      outerOffset: 10,
      outerOpacity: 0.35,
      movementError: false,
      firingError: false,
      dynamic: false,
    },
  },
  {
    id: 'yay-plus',
    name: 'YAY PLUS',
    desc: '閉じた精密十字（白＋輪郭）',
    category: 'cross',
    valorantCode: '0;P;h;1;o;0.85;t;1;f;0;0t;2;0l;3;0o;0;0a;1;0f;0;0m;0;1b;0',
    config: {
      color: '#FFFFFF',
      size: 3,
      thickness: 2,
      gap: 0,
      innerOpacity: 1,
      centerDot: false,
      centerDotSize: 2,
      centerDotOpacity: 1,
      outlines: true,
      outlineThickness: 1,
      outlineOpacity: 0.85,
      outerLines: false,
      outerLength: 2,
      outerThickness: 2,
      outerOffset: 10,
      outerOpacity: 0.35,
      movementError: false,
      firingError: false,
      dynamic: false,
    },
  },
  {
    id: 'scream-dot',
    name: 'SCREAM DOT',
    desc: 'ワンタップ精密ドット 3px+黒枠',
    category: 'dot',
    valorantCode: '0;P;h;1;o;0.9;t;1;d;1;z;3;a;1;f;0;0b;0;1b;0',
    config: {
      color: '#FFFFFF',
      size: 0,
      thickness: 2,
      gap: 2,
      innerOpacity: 0,
      centerDot: true,
      centerDotSize: 3,
      centerDotOpacity: 1,
      outlines: true,
      outlineThickness: 1,
      outlineOpacity: 0.9,
      outerLines: false,
      outerLength: 2,
      outerThickness: 2,
      outerOffset: 10,
      outerOpacity: 0.35,
      movementError: false,
      firingError: false,
      dynamic: false,
    },
  },
  {
    id: 'demon1-micro-dot',
    name: 'MICRO DOT',
    desc: '極小2pxシアンドット（HS特化）',
    category: 'dot',
    valorantCode: '0;P;c;5;h;1;o;0.8;t;1;d;1;z;2;a;1;f;0;0b;0;1b;0',
    config: {
      color: '#00FFFF',
      size: 0,
      thickness: 1,
      gap: 1,
      innerOpacity: 0,
      centerDot: true,
      centerDotSize: 2,
      centerDotOpacity: 1,
      outlines: true,
      outlineThickness: 1,
      outlineOpacity: 0.8,
      outerLines: false,
      outerLength: 2,
      outerThickness: 2,
      outerOffset: 10,
      outerOpacity: 0.35,
      movementError: false,
      firingError: false,
      dynamic: false,
    },
  },
  {
    id: 'boaster-green',
    name: 'PRO GREEN',
    desc: '高視認グリーン細身クロス',
    category: 'cross',
    valorantCode: '0;P;c;1;h;1;o;0.85;t;1;f;0;0t;1;0l;4;0o;2;0a;1;0f;0;0m;0;1b;0',
    config: {
      color: '#00FF00',
      size: 4,
      thickness: 1,
      gap: 2,
      innerOpacity: 1,
      centerDot: false,
      centerDotSize: 2,
      centerDotOpacity: 1,
      outlines: true,
      outlineThickness: 1,
      outlineOpacity: 0.85,
      outerLines: false,
      outerLength: 2,
      outerThickness: 2,
      outerOffset: 10,
      outerOpacity: 0.35,
      movementError: false,
      firingError: false,
      dynamic: false,
    },
  },
  {
    id: 'val-dynamic',
    name: 'VAL DYNAMIC',
    desc: 'ストッピング連動クロス',
    category: 'dynamic',
    valorantCode: '0;P;c;5;h;1;o;0.75;t;1;f;0;0t;2;0l;5;0o;3;0a;0.95;0f;1;0m;1;1b;1;1t;2;1l;2;1o;10;1a;0.45;1f;1;1m;1',
    config: {
      color: '#00FFFF',
      size: 5,
      thickness: 2,
      gap: 3,
      innerOpacity: 0.95,
      centerDot: false,
      centerDotSize: 2,
      centerDotOpacity: 1,
      outlines: true,
      outlineThickness: 1,
      outlineOpacity: 0.75,
      outerLines: true,
      outerLength: 2,
      outerThickness: 2,
      outerOffset: 10,
      outerOpacity: 0.45,
      movementError: true,
      firingError: true,
      dynamic: true,
    },
  },
  {
    id: 'sniper-red-dot',
    name: 'SNIPER RED',
    desc: 'スコープ向け高輝度レッドドット',
    category: 'sniper',
    valorantCode: '0;P;c;7;h;1;o;0.85;t;1;d;1;z;3;a;1;f;0;0b;0;1b;0',
    config: {
      color: '#FF4655',
      size: 0,
      thickness: 1,
      gap: 2,
      innerOpacity: 0,
      centerDot: true,
      centerDotSize: 3,
      centerDotOpacity: 1,
      outlines: true,
      outlineThickness: 1,
      outlineOpacity: 0.85,
      outerLines: false,
      outerLength: 2,
      outerThickness: 2,
      outerOffset: 10,
      outerOpacity: 0.35,
      movementError: false,
      firingError: false,
      dynamic: false,
    },
  },
];
