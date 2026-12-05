import type { MapId } from './types';

export type AimProInternalCodename =
  | 'ascent'
  | 'bonsai'
  | 'duality'
  | 'triad'
  | 'jam'
  | 'juliett'
  | 'infinity'
  | 'plummet'
  | 'rook';

export interface AimProMapEntry {
  mapId: MapId;
  aimProCode: AimProInternalCodename;
  displayName: string;
  nameJa: string;
  accentHex: string;
  /** Calibrated AimPro directional lighting & alGameRamp contrast intensity */
  rampStrength: number;
  exposure: number;
  hasRopes?: boolean;
  hasTeleporters?: boolean;
  hasRotatingDoors?: boolean;
  hasFallChasms?: boolean;
  siteCount: 2 | 3;
}

/**
 * Complete catalog of all 9 official 3D maps featured on AimPro (aimpro.world/aim),
 * mapped directly to this game's canonical MapId and on-demand 3D .glb compilation pipeline.
 */
export const AIMPRO_MAPS: readonly AimProMapEntry[] = [
  {
    mapId: 'ascent',
    aimProCode: 'ascent',
    displayName: 'ASCENT',
    nameJa: 'アセント',
    accentHex: '#b49cff',
    rampStrength: 0.72,
    exposure: 1.06,
    siteCount: 2,
  },
  {
    mapId: 'split',
    aimProCode: 'bonsai',
    displayName: 'SPLIT',
    nameJa: 'スプリット',
    accentHex: '#3fd6c6',
    rampStrength: 0.72,
    exposure: 1.05,
    hasRopes: true,
    siteCount: 2,
  },
  {
    mapId: 'bind',
    aimProCode: 'duality',
    displayName: 'BIND',
    nameJa: 'バインド',
    accentHex: '#e8b04c',
    rampStrength: 0.74,
    exposure: 1.04,
    hasTeleporters: true,
    siteCount: 2,
  },
  {
    mapId: 'haven',
    aimProCode: 'triad',
    displayName: 'HAVEN',
    nameJa: 'ヘイヴン',
    accentHex: '#f2b25e',
    rampStrength: 0.72,
    exposure: 1.05,
    siteCount: 3,
  },
  {
    mapId: 'lotus',
    aimProCode: 'jam',
    displayName: 'LOTUS',
    nameJa: 'ロータス',
    accentHex: '#ff8fb1',
    rampStrength: 0.72,
    exposure: 1.06,
    hasRotatingDoors: true,
    siteCount: 3,
  },
  {
    mapId: 'sunset',
    aimProCode: 'juliett',
    displayName: 'SUNSET',
    nameJa: 'サンセット',
    accentHex: '#ff6f7d',
    rampStrength: 0.74,
    exposure: 1.04,
    siteCount: 2,
  },
  {
    mapId: 'abyss',
    aimProCode: 'infinity',
    displayName: 'ABYSS',
    nameJa: 'アビス',
    accentHex: '#6fb6ff',
    rampStrength: 0.70,
    exposure: 1.08,
    hasFallChasms: true,
    siteCount: 2,
  },
  {
    mapId: 'corrode',
    aimProCode: 'rook',
    displayName: 'CORRODE',
    nameJa: 'コロウド',
    accentHex: '#ff9466',
    rampStrength: 0.72,
    exposure: 1.06,
    siteCount: 2,
  },
  {
    mapId: 'summit',
    aimProCode: 'plummet',
    displayName: 'SUMMIT',
    nameJa: 'サミット',
    accentHex: '#57d8c4',
    rampStrength: 0.72,
    exposure: 1.06,
    siteCount: 2,
  },
] as const;

export const AIMPRO_MAP_ID_SET: ReadonlySet<MapId> = new Set(AIMPRO_MAPS.map((m) => m.mapId));

/** All maps supported by the full-3D .glb Drive compiler (all 9 AimPro maps + 4 classic maps) */
export const PLAYABLE_3D_GLB_MAP_IDS: ReadonlySet<string> = new Set([
  'ascent',
  'bind',
  'split',
  'haven',
  'lotus',
  'sunset',
  'abyss',
  'corrode',
  'summit',
  'icebox',
  'breeze',
  'fracture',
  'pearl',
]);

const CODENAME_TO_MAP_ID: Record<string, MapId> = {
  ascent: 'ascent',
  bonsai: 'split',
  split: 'split',
  duality: 'bind',
  bind: 'bind',
  triad: 'haven',
  haven: 'haven',
  jam: 'lotus',
  lotus: 'lotus',
  juliett: 'sunset',
  sunset: 'sunset',
  infinity: 'abyss',
  abyss: 'abyss',
  rook: 'corrode',
  corrode: 'corrode',
  plummet: 'summit',
  summit: 'summit',
  port: 'icebox',
  icebox: 'icebox',
  foxtrot: 'breeze',
  breeze: 'breeze',
  canyon: 'fracture',
  fracture: 'fracture',
  pitt: 'pearl',
  pearl: 'pearl',
};

const MAP_BY_ID: Partial<Record<MapId, AimProMapEntry>> = Object.fromEntries(
  AIMPRO_MAPS.map((entry) => [entry.mapId, entry])
);

export function resolveAimProMapId(rawId: string): MapId | null {
  const key = (rawId || '').trim().toLowerCase();
  return CODENAME_TO_MAP_ID[key] ?? null;
}

export function getAimProMapEntry(mapId: MapId | string): AimProMapEntry | null {
  const resolved = resolveAimProMapId(String(mapId));
  if (!resolved) return null;
  return MAP_BY_ID[resolved] ?? null;
}
