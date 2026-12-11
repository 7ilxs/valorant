import { MapId, SiteId } from './types';

export const MAP_BOUNDS = {
  minX: -38,
  maxX: 38,
  minZ: -32,
  maxZ: 32,
};

export interface MinimapRect {
  x: number;
  z: number;
  w: number;
  d: number;
  h?: number;
  rotY?: number;
  kind?: 'wall' | 'solid' | 'cover' | 'wood' | 'elevated' | 'window';
  color?: number;
}

export interface ElevatedZoneDef {
  x: number;
  z: number;
  w: number;
  d: number;
  topY: number;
  label: string;
  stairDir?: 'east' | 'west' | 'north' | 'south';
}

export interface SiteZoneDef {
  id: SiteId;
  name: string;
  x: number;
  z: number;
  w: number;
  d: number;
  radius: number;
  plantRects?: Array<[number, number, number, number]>;
  plantOutline?: Array<[number, number]>;
}

export interface BarrierDef {
  id: string;
  x: number;
  z: number;
  w: number;
  d: number;
}

export interface TeleporterExitDoorDef {
  x: number;
  y: number;
  z: number;
  width: number;
  height: number;
  thickness?: number;
  insideNormalZ: 1 | -1;
}

export interface TeleporterDef {
  id: string;
  fromX: number;
  fromY?: number;
  fromZ: number;
  toX: number;
  toY?: number;
  toZ: number;
  toYaw: number;
  radius: number;
  label: string;
  portalWidth?: number;
  portalHeight?: number;
  exitDoor?: TeleporterExitDoorDef;
}

export interface ChasmZoneDef {
  id: string;
  x: number;
  z: number;
  w: number;
  d: number;
  label?: string;
}

export interface WaypointDef {
  id: string;
  x: number;
  z: number;
  neighbors: string[];
  tag?: 'spawnA' | 'spawnD' | 'siteA' | 'siteB' | 'siteC' | 'mid';
}

export interface CalloutDef {
  x: number;
  z: number;
  label: string;
  labelJa: string;
  radius?: number;
}

export type MapPropTheme =
  | 'venetian'
  | 'desert'
  | 'monastery'
  | 'neonTokyo'
  | 'arctic'
  | 'tropical'
  | 'canyon'
  | 'underwater'
  | 'jungle'
  | 'sunsetPlaza'
  | 'abyssal'
  | 'citadel'
  | 'alpine';

export interface MapThemeColors {
  skyHex: number;
  fogHex: number;
  fogDensity: number;
  outerGroundHex: number;
  floorHex: number;
  wallHex: number;
  trimHex: number;
  elevatedHex: number;
  skylineHex: number;
  accentHex: number;
  ambientHex: number;
  sunHex: number;
  propTheme: MapPropTheme;
}

export interface MapDefinition {
  id: MapId;
  codename: string;
  nameJa: string;
  coordinates: string;
  tacticalDescription: string;
  descriptionJa: string;
  splashUrl: string;
  radarIconUrl: string;
  listIconUrl: string;
  theme: MapThemeColors;
  floorPolygon?: Array<{ x: number; z: number }>;
  floorHoles?: Array<Array<{ x: number; z: number }>>;
  rects: MinimapRect[];
  elevated: ElevatedZoneDef[];
  sites: SiteZoneDef[];
  barriers: BarrierDef[];
  callouts: CalloutDef[];
  teleporters?: TeleporterDef[];
  chasmZones?: ChasmZoneDef[];
  attackerSpawns: Array<{ x: number; y: number; z: number }>;
  defenderSpawns: Array<{ x: number; y: number; z: number }>;
  deathmatchSpawns: Array<{ x: number; y: number; z: number }>;
  waypoints: WaypointDef[];
  hasTreeMarker?: { x: number; z: number };
}

export const MAP_IDS: MapId[] = [
  'ascent',
  'bind',
  'haven',
  'split',
  'icebox',
  'breeze',
  'fracture',
  'pearl',
  'lotus',
  'sunset',
  'abyss',
];

const STD_ATT_SPAWNS = [
  { x: -4.5, y: 0, z: 27.5 },
  { x: 0, y: 0, z: 29.0 },
  { x: 4.5, y: 0, z: 27.5 },
];
const STD_DEF_SPAWNS = [
  { x: -4.5, y: 0, z: -27.5 },
  { x: 0, y: 0, z: -29.0 },
  { x: 4.5, y: 0, z: -27.5 },
];
const STD_DM_SPAWNS = [
  { x: -32.5, y: 0, z: 7.0 },
  { x: 33.8, y: 0, z: -15.5 },
  { x: -24.5, y: 0, z: 18.0 },
  { x: 24.5, y: 0, z: 18.0 },
  { x: -5.5, y: 0, z: -18.0 },
  { x: 5.5, y: 0, z: 17.5 },
  { x: -25.0, y: 0, z: -8.0 },
  { x: 29.5, y: 0, z: -8.0 },
];

const THREE_SITE_WAYPOINTS: WaypointDef[] = [
  { id: 'att_spawn', x: 0, z: 28.0, neighbors: ['att_a', 'att_mid', 'att_c'], tag: 'spawnA' },
  { id: 'att_a', x: -26.0, z: 21.0, neighbors: ['att_spawn', 'a_main', 'att_mid'] },
  { id: 'a_main', x: -26.5, z: 7.0, neighbors: ['att_a', 'a_site', 'a_short'] },
  { id: 'a_short', x: -16.5, z: 4.5, neighbors: ['a_main', 'a_site', 'mid_center'] },
  { id: 'a_site', x: -23.8, z: -8.5, neighbors: ['a_main', 'a_short', 'a_ct'], tag: 'siteA' },
  { id: 'a_ct', x: -16.5, z: -21.5, neighbors: ['a_site', 'def_spawn', 'b_back'] },

  { id: 'att_mid', x: 0, z: 16.5, neighbors: ['att_spawn', 'att_a', 'att_c', 'mid_center'], tag: 'mid' },
  { id: 'mid_center', x: 0, z: 5.5, neighbors: ['att_mid', 'a_short', 'b_site', 'c_garage'] },
  { id: 'b_site', x: 0, z: -3.2, neighbors: ['mid_center', 'b_back', 'c_garage'], tag: 'siteB' },
  { id: 'b_back', x: 0, z: -18.0, neighbors: ['b_site', 'a_ct', 'c_ct', 'def_spawn'] },

  { id: 'att_c', x: 26.0, z: 21.0, neighbors: ['att_spawn', 'att_mid', 'c_long'] },
  { id: 'c_garage', x: 14.5, z: 2.0, neighbors: ['mid_center', 'b_site', 'c_site'] },
  { id: 'c_long', x: 27.5, z: 7.0, neighbors: ['att_c', 'c_site'] },
  { id: 'c_site', x: 23.8, z: -8.5, neighbors: ['c_long', 'c_garage', 'c_ct'], tag: 'siteC' },
  { id: 'c_ct', x: 16.5, z: -21.5, neighbors: ['c_site', 'b_back', 'def_spawn'] },
  { id: 'def_spawn', x: 0, z: -27.5, neighbors: ['a_ct', 'b_back', 'c_ct'], tag: 'spawnD' },
];

export const MAPS_DATA: Record<MapId, MapDefinition> = {
  // 1. ASCENT — Italian floating piazza, wide open Mid, A Tree/Heaven, B Market/Boathouse
  ascent: {
    id: 'ascent',
    codename: 'ASCENT',
    nameJa: 'アセント',
    coordinates: "45°26'BF'N,12°20'Q'E",
    tacticalDescription: 'A/B サイト · 広大なミッド制圧型',
    descriptionJa:
      'イタリア・ベネチアが空中に浮上したアリーナ。広大なミッドの制圧がAツリー・Bマーケットへの挟撃の鍵を握る。',
    splashUrl: 'https://media.valorant-api.com/maps/7eaecc1b-4337-bbf6-6ab9-04b8f06b3319/splash.png',
    radarIconUrl: 'https://media.valorant-api.com/maps/7eaecc1b-4337-bbf6-6ab9-04b8f06b3319/displayicon.png',
    listIconUrl: 'https://media.valorant-api.com/maps/7eaecc1b-4337-bbf6-6ab9-04b8f06b3319/listviewicon.png',
    theme: {
      skyHex: 0xc7dce8,
      fogHex: 0xc7dce8,
      fogDensity: 0.0075,
      outerGroundHex: 0x7c8798,
      floorHex: 0xd2c9b8,
      wallHex: 0xe6dac4,
      trimHex: 0x9b453a,
      elevatedHex: 0xbfb39d,
      skylineHex: 0x8b7e6d,
      accentHex: 0x14b8a6,
      ambientHex: 0xdbeafe,
      sunHex: 0xfff1d6,
      propTheme: 'venetian',
    },
    floorPolygon: [
      { x: -16, z: 31.5 },
      { x: -19, z: 23 },
      { x: -34, z: 22 },
      { x: -37.5, z: 10 },
      { x: -37.5, z: -21 },
      { x: -20, z: -21 },
      { x: -16, z: -31.5 },
      { x: 16, z: -31.5 },
      { x: 20, z: -21 },
      { x: 37.5, z: -21 },
      { x: 37.5, z: 19 },
      { x: 26, z: 23 },
      { x: 18, z: 31.5 },
    ],
    rects: [
      { x: -10, z: 20, w: 10, d: 1.5, kind: 'wall', rotY: 0.14 },
      { x: 10, z: 20, w: 10, d: 1.5, kind: 'wall', rotY: -0.14 },
      { x: -12.5, z: 6.5, w: 2, d: 15, kind: 'wall' },
      { x: -12.5, z: -10.25, w: 2, d: 9.5, kind: 'wall' },
      { x: -12.5, z: -26.5, w: 2, d: 11, kind: 'wall' },
      { x: 12.5, z: 4.5, w: 2, d: 21, kind: 'wall' },
      { x: 12.5, z: -13.25, w: 2, d: 5.5, kind: 'wall' },
      { x: 12.5, z: -26.5, w: 2, d: 11, kind: 'wall' },
      { x: -33, z: 2, w: 10, d: 2, kind: 'wall' },
      { x: -18.5, z: 2, w: 10, d: 2, kind: 'wall' },
      { x: -21.5, z: 7.5, w: 2, d: 9, kind: 'wall' },
      { x: -17.5, z: -9.5, w: 1.6, d: 4, kind: 'wall' },
      { x: -17.5, z: -0.5, w: 1.6, d: 4, kind: 'wall' },
      { x: -30, z: -20.5, w: 16, d: 2, kind: 'wall' },
      { x: 22.8, z: 8, w: 2, d: 12, kind: 'wall' },
      { x: 15.5, z: 2, w: 4, d: 2, kind: 'wall' },
      { x: 19.8, z: 2, w: 4.6, d: 1.6, kind: 'window' },
      { x: 33.5, z: 2, w: 9, d: 2, kind: 'wall' },
      { x: 17, z: -6, w: 7, d: 1.8, kind: 'wall' },
      { x: 20.5, z: -13.5, w: 1.8, d: 5, kind: 'wall' },
      { x: 30.2, z: -13.5, w: 5.2, d: 1.5, kind: 'wall' },
      { x: 32, z: -19.5, w: 12, d: 2, kind: 'wall' },
      { x: 0, z: -14.5, w: 3.2, d: 2.4, kind: 'wall', rotY: 0.25 },
      { x: 0, z: 25.5, w: 3.6, d: 1.8, kind: 'cover' },
      { x: 0, z: -25.5, w: 3.2, d: 1.6, kind: 'cover' },
      { x: -28.5, z: -2.5, w: 2.2, d: 2.2, kind: 'cover', rotY: 0.35 },
      { x: -22.5, z: -6.0, w: 1.8, d: 1.8, kind: 'cover' },
      { x: -21.0, z: -1.2, w: 1.3, d: 1.3, kind: 'cover' },
      { x: 0.5, z: -1.0, w: 1.6, d: 1.6, kind: 'cover', rotY: 0.45 },
      { x: 7.5, z: 2.5, w: 1.4, d: 1.4, kind: 'cover', rotY: -0.35 },
      { x: 16.5, z: -12.0, w: 1.3, d: 1.3, kind: 'cover' },
      { x: 27.0, z: -5.5, w: 2.2, d: 2.2, kind: 'cover', rotY: 0.25 },
      { x: 22.5, z: -2.0, w: 1.3, d: 1.3, kind: 'cover' },
      { x: 30.5, z: -16.5, w: 1.4, d: 1.4, kind: 'cover' },
      { x: 34.0, z: -2.5, w: 2.0, d: 4.2, kind: 'wood' },
    ],
    elevated: [
      { x: -29.5, z: -15.25, w: 16, d: 5.5, topY: 1.68, label: 'HEAVEN', stairDir: 'east' },
      { x: -9.25, z: -3.0, w: 4.5, d: 11.0, topY: 0.84, label: 'CAT', stairDir: 'south' },
    ],
    sites: [
      { id: 'A', name: 'A サイト', x: -25.5, z: -5.0, w: 14.0, d: 13.0, radius: 7.2 },
      { id: 'B', name: 'B サイト', x: 28.0, z: -5.5, w: 14.2, d: 13.2, radius: 7.2 },
    ],
    barriers: [
      { id: 'bar_att_a', x: -25.8, z: 13.0, w: 23.0, d: 0.25 },
      { id: 'bar_att_mid', x: 0, z: 14.5, w: 22.0, d: 0.25 },
      { id: 'bar_att_b', x: 25.8, z: 13.5, w: 23.0, d: 0.25 },
      { id: 'bar_def_a', x: -25.75, z: 1.5, w: 5.2, d: 0.25 },
      { id: 'bar_def_tree', x: -12.5, z: -3.25, w: 0.25, d: 4.8 },
      { id: 'bar_def_mid', x: 0, z: -8.5, w: 22.5, d: 0.25 },
      { id: 'bar_def_market', x: 12.5, z: -8.25, w: 0.25, d: 4.8 },
      { id: 'bar_def_b_win', x: 19.8, z: 1.5, w: 4.6, d: 0.25 },
      { id: 'bar_def_b', x: 26.4, z: 1.5, w: 5.6, d: 0.25 },
    ],
    callouts: [
      { x: 0, z: 28.5, label: 'ATK SPAWN', labelJa: 'アタッカーズスポーン' },
      { x: 0, z: -28.5, label: 'DEF SPAWN', labelJa: 'ディフェンダーズスポーン' },
      { x: -26, z: 16.5, label: 'A LOBBY', labelJa: 'A ロビー' },
      { x: -33.5, z: 7.0, label: 'WINE', labelJa: 'A ワイン' },
      { x: -25.8, z: 7.0, label: 'A MAIN', labelJa: 'A メイン' },
      { x: -15.2, z: -4.8, label: 'TREE', labelJa: 'A ツリー / ガーデン' },
      { x: -29.0, z: -15.0, label: 'A HEAVEN', labelJa: 'A ヘヴン' },
      { x: 0, z: 12.0, label: 'MID TILES', labelJa: 'ミッド タイル' },
      { x: 2.5, z: -4.0, label: 'MID', labelJa: 'ミッド コートヤード' },
      { x: 6.5, z: -10.0, label: 'PIZZA', labelJa: 'ミッド ピザ' },
      { x: 16.8, z: -9.5, label: 'MARKET', labelJa: 'B マーケット' },
      { x: 26.5, z: 16.5, label: 'B LOBBY', labelJa: 'B ロビー' },
      { x: 26.8, z: 7.5, label: 'B MAIN', labelJa: 'B メイン' },
      { x: 30.0, z: -16.2, label: 'BOAT', labelJa: 'B ボートハウス' },
    ],
    hasTreeMarker: { x: -15.2, z: -10.2 },
    attackerSpawns: STD_ATT_SPAWNS,
    defenderSpawns: STD_DEF_SPAWNS,
    deathmatchSpawns: STD_DM_SPAWNS,
    waypoints: [
      { id: 'att_spawn', x: 0, z: 28.0, neighbors: ['att_mid_l', 'att_mid_r', 'att_a_s', 'att_b_gate'], tag: 'spawnA' },
      { id: 'att_a_s', x: -15.5, z: 24.5, neighbors: ['att_spawn', 'att_a_gate'] },
      { id: 'att_a_gate', x: -16.8, z: 19.5, neighbors: ['att_a_s', 'att_a_lobby'] },
      { id: 'att_mid_l', x: -5.0, z: 26.5, neighbors: ['att_spawn', 'att_mid_bot'] },
      { id: 'att_mid_r', x: 5.0, z: 26.5, neighbors: ['att_spawn', 'att_mid_bot'] },
      { id: 'att_b_gate', x: 14.5, z: 24.5, neighbors: ['att_spawn', 'att_b_lobby'] },
      { id: 'att_a_lobby', x: -25.5, z: 19.5, neighbors: ['att_a_gate', 'a_lobby_exit', 'a_lobby_e'] },
      { id: 'a_lobby_e', x: -17.0, z: 16.5, neighbors: ['att_a_lobby', 'att_mid_bot'] },
      { id: 'a_lobby_exit', x: -25.8, z: 14.0, neighbors: ['att_a_lobby', 'a_main'] },
      { id: 'a_main', x: -25.8, z: 7.0, neighbors: ['a_lobby_exit', 'a_choke'] },
      { id: 'a_choke', x: -25.8, z: 1.5, neighbors: ['a_main', 'a_site', 'a_front'] },
      { id: 'a_front', x: -20.0, z: -4.2, neighbors: ['a_choke', 'a_site', 'a_tree'] },
      { id: 'a_site', x: -25.5, z: -5.0, neighbors: ['a_choke', 'a_front', 'a_heaven_drop'], tag: 'siteA' },
      { id: 'a_tree', x: -15.2, z: -4.5, neighbors: ['a_front', 'catwalk_mid'] },
      { id: 'a_heaven_drop', x: -22.5, z: -10.5, neighbors: ['a_site', 'a_heaven_stairs'] },
      { id: 'a_heaven_stairs', x: -15.5, z: -15.5, neighbors: ['a_heaven_drop', 'a_ct'] },
      { id: 'a_ct', x: -15.5, z: -18.5, neighbors: ['a_heaven_stairs', 'mid_top', 'def_mid_w'] },
      { id: 'att_mid_bot', x: 0, z: 16.5, neighbors: ['att_mid_l', 'att_mid_r', 'a_lobby_e', 'b_lobby_w', 'catwalk_s', 'mid_courtyard'], tag: 'mid' },
      { id: 'catwalk_s', x: -9.2, z: 6.5, neighbors: ['att_mid_bot', 'catwalk_mid'] },
      { id: 'catwalk_mid', x: -9.2, z: -3.5, neighbors: ['catwalk_s', 'a_tree', 'catwalk_n'] },
      { id: 'catwalk_n', x: -9.2, z: -12.0, neighbors: ['catwalk_mid', 'mid_top'] },
      { id: 'mid_courtyard', x: 4.5, z: 2.5, neighbors: ['att_mid_bot', 'mid_pizza'] },
      { id: 'mid_pizza', x: 7.5, z: -8.0, neighbors: ['mid_courtyard', 'mid_top', 'b_market'] },
      { id: 'mid_top', x: 0, z: -19.5, neighbors: ['catwalk_n', 'mid_pizza', 'a_ct', 'b_ct', 'def_mid_w', 'def_mid_e'] },
      { id: 'def_mid_w', x: -4.5, z: -24.5, neighbors: ['mid_top', 'a_ct', 'def_spawn'] },
      { id: 'def_mid_e', x: 4.5, z: -24.5, neighbors: ['mid_top', 'def_spawn'] },
      { id: 'att_b_lobby', x: 25.5, z: 21.5, neighbors: ['att_b_gate', 'b_lobby_exit', 'b_lobby_w'] },
      { id: 'b_lobby_w', x: 17.0, z: 16.5, neighbors: ['att_b_lobby', 'att_mid_bot'] },
      { id: 'b_lobby_exit', x: 26.5, z: 14.5, neighbors: ['att_b_lobby', 'b_main'] },
      { id: 'b_main', x: 26.5, z: 7.0, neighbors: ['b_lobby_exit', 'b_choke'] },
      { id: 'b_choke', x: 26.5, z: 1.5, neighbors: ['b_main', 'b_site_s', 'b_site_w'] },
      { id: 'b_site_s', x: 28.0, z: -1.5, neighbors: ['b_choke', 'b_site'] },
      { id: 'b_site', x: 30.2, z: -5.5, neighbors: ['b_site_s', 'b_site_n'], tag: 'siteB' },
      { id: 'b_site_w', x: 23.5, z: -9.0, neighbors: ['b_choke', 'b_market', 'b_site_n', 'b_boat_w'] },
      { id: 'b_site_n', x: 30.2, z: -10.5, neighbors: ['b_site', 'b_site_w'] },
      { id: 'b_market', x: 16.5, z: -8.5, neighbors: ['mid_pizza', 'b_site_w', 'b_market_n'] },
      { id: 'b_market_n', x: 18.8, z: -11.8, neighbors: ['b_market', 'b_ct'] },
      { id: 'b_boat_w', x: 24.5, z: -15.5, neighbors: ['b_site_w', 'b_ct'] },
      { id: 'b_ct', x: 16.5, z: -18.5, neighbors: ['b_boat_w', 'b_market_n', 'mid_top'] },
      { id: 'def_spawn', x: 0, z: -28.0, neighbors: ['def_mid_w', 'def_mid_e'], tag: 'spawnD' },
    ],
  },

  // 2. BIND — No Mid! Solid Central Divider + Two Working One-Way Teleporters!
  bind: {
    id: 'bind',
    codename: 'BIND',
    nameJa: 'バインド',
    coordinates: "34°2'A'N,6°51'Z'W",
    tacticalDescription: 'A/B サイト · ミッド無し · 一方通行テレポーター×2',
    descriptionJa:
      'モロッコ砂漠の精製所。ミッドが存在しない代わりに、Aショート⇔B側／Bロング⇔Aロビーを繋ぐ2基の一方通行テレポーターを備える。',
    splashUrl: 'https://media.valorant-api.com/maps/2c9d57ec-4431-9c5e-2939-8f9ef6dd5cba/splash.png',
    radarIconUrl: 'https://media.valorant-api.com/maps/2c9d57ec-4431-9c5e-2939-8f9ef6dd5cba/displayicon.png',
    listIconUrl: 'https://media.valorant-api.com/maps/2c9d57ec-4431-9c5e-2939-8f9ef6dd5cba/listviewicon.png',
    theme: {
      skyHex: 0xf4cfa0,
      fogHex: 0xedd1aa,
      fogDensity: 0.008,
      outerGroundHex: 0xc29563,
      floorHex: 0xd9be96,
      wallHex: 0xd7a879,
      trimHex: 0x166534,
      elevatedHex: 0xc69868,
      skylineHex: 0xb68657,
      accentHex: 0xf59e0b,
      ambientHex: 0xffe8c2,
      sunHex: 0xffd89b,
      propTheme: 'desert',
    },
    floorPolygon: [
      { x: -16, z: 31.5 },
      { x: -24, z: 23 },
      { x: -37.5, z: 16 },
      { x: -37.5, z: -18 },
      { x: -23, z: -22 },
      { x: -14, z: -31.5 },
      { x: 14, z: -31.5 },
      { x: 20, z: -20 },
      { x: 37.5, z: -15 },
      { x: 37.5, z: 22 },
      { x: 25, z: 25 },
      { x: 18, z: 31.5 },
    ],
    // Bind has NO MID — massive central oil-refinery compound cutout between A & B
    floorHoles: [
      [
        { x: -8.2, z: -16.5 },
        { x: 8.2, z: -16.5 },
        { x: 8.2, z: 17.5 },
        { x: -8.2, z: 17.5 },
      ],
      [
        { x: -21.5, z: 10.5 },
        { x: -16.5, z: 10.5 },
        { x: -16.5, z: 17.0 },
        { x: -21.5, z: 17.0 },
      ],
    ],
    rects: [
      // A Showers (Bath) L-curved hallway
      { x: -30.5, z: 4.5, w: 2.0, d: 15.0, kind: 'wall' },
      { x: -34.5, z: -7.0, w: 6.0, d: 2.0, kind: 'wall', rotY: -0.22 },
      // A Short / Lamps (U-Hall L-pocket)
      { x: -20.5, z: -4.5, w: 3.4, d: 4.5, kind: 'wall', rotY: 0.28 },
      { x: -25.8, z: 0.5, w: 5.5, d: 1.8, kind: 'wall' },
      { x: -27.5, z: -19.0, w: 17.0, d: 2.0, kind: 'wall' },
      // B Hookah Elevated Window Room & B Long Garden
      { x: 14.5, z: 5.5, w: 2.0, d: 14.5, kind: 'wall' },
      { x: 25.5, z: 6.5, w: 2.0, d: 14.0, kind: 'wall' },
      { x: 18.8, z: 0.5, w: 3.6, d: 1.6, kind: 'window' },
      { x: 34.0, z: 2.5, w: 7.5, d: 2.0, kind: 'wall', rotY: 0.14 },
      { x: 17.5, z: -15.5, w: 10.5, d: 2.0, kind: 'wall' },
      { x: 31.5, z: -17.5, w: 11.0, d: 2.0, kind: 'wall', rotY: -0.15 },
      // Cover: A Triple Box, A Truck, B Tube Container
      { x: -24.5, z: -8.5, w: 2.6, d: 2.6, kind: 'cover', rotY: -0.25 },
      { x: -28.0, z: -3.0, w: 2.0, d: 3.4, kind: 'cover', rotY: 0.22 },
      { x: 26.5, z: -7.0, w: 3.2, d: 3.6, kind: 'cover', color: 0x15803d, rotY: 0.28 },
      { x: 21.5, z: -9.5, w: 1.8, d: 1.8, kind: 'cover' },
      { x: -11.5, z: 22.0, w: 2.2, d: 2.2, kind: 'wood' },
      { x: 11.5, z: 22.0, w: 2.2, d: 2.2, kind: 'wood' },
    ],
    elevated: [
      { x: 20.0, z: 5.0, w: 6.5, d: 7.0, topY: 1.2, label: 'HOOKAH', stairDir: 'south' },
      { x: -28.0, z: -14.5, w: 14.0, d: 4.5, topY: 1.5, label: 'A TOWER', stairDir: 'east' },
    ],
    sites: [
      { id: 'A', name: 'A サイト', x: -25.5, z: -6.5, w: 13.5, d: 12.5, radius: 7.2 },
      { id: 'B', name: 'B サイト', x: 26.5, z: -7.5, w: 14.0, d: 13.0, radius: 7.2 },
    ],
    teleporters: [
      {
        id: 'tp_a_to_b',
        fromX: -12.0,
        fromZ: 10.5,
        toX: 29.0,
        toZ: 17.5,
        toYaw: 0,
        radius: 1.85,
        label: 'TP Aショート → B前線',
      },
      {
        id: 'tp_b_to_a',
        fromX: 34.5,
        fromZ: -4.0,
        toX: -26.5,
        toZ: 20.5,
        toYaw: Math.PI,
        radius: 1.85,
        label: 'TP Bロング → Aロビー',
      },
    ],
    barriers: [
      { id: 'bar_bind_att_a', x: -22.5, z: 14.5, w: 26, d: 0.25 },
      { id: 'bar_bind_att_b', x: 22.5, z: 14.5, w: 26, d: 0.25 },
      { id: 'bar_bind_def_a1', x: -34.5, z: -1.5, w: 6.0, d: 0.25 },
      { id: 'bar_bind_def_a2', x: -22.5, z: 1.5, w: 11.0, d: 0.25 },
      { id: 'bar_bind_def_b1', x: 20.0, z: -0.5, w: 7.5, d: 0.25 },
      { id: 'bar_bind_def_b2', x: 29.5, z: 1.5, w: 7.5, d: 0.25 },
    ],
    callouts: [
      { x: 0, z: 27.5, label: 'ATK SPAWN', labelJa: 'アタッカーズスポーン' },
      { x: 0, z: -27.5, label: 'DEF SPAWN', labelJa: 'ディフェンダーズスポーン' },
      { x: -34.0, z: 3.0, label: 'SHOWERS', labelJa: 'A シャワー' },
      { x: -13.0, z: 4.5, label: 'A SHORT', labelJa: 'A ショート' },
      { x: -12.0, z: 10.5, label: 'TP A→B', labelJa: 'テレポーター (A→B)' },
      { x: -20.5, z: -4.5, label: 'LAMPS', labelJa: 'A ランプ (Uホール)' },
      { x: 20.0, z: 5.0, label: 'HOOKAH', labelJa: 'B フッカ' },
      { x: 30.5, z: 8.5, label: 'B LONG', labelJa: 'B ロング' },
      { x: 34.5, z: -4.0, label: 'TP B→A', labelJa: 'テレポーター (B→A)' },
      { x: 20.0, z: -12.5, label: 'ELBOW', labelJa: 'B エルボー' },
    ],
    attackerSpawns: STD_ATT_SPAWNS,
    defenderSpawns: STD_DEF_SPAWNS,
    deathmatchSpawns: [
      { x: -34.0, y: 0, z: 3.0 },
      { x: 30.5, y: 0, z: 7.5 },
      { x: -26.5, y: 0, z: 19.0 },
      { x: 22.5, y: 0, z: 19.0 },
      { x: -14.0, y: 0, z: -19.5 },
      { x: 14.0, y: 0, z: -19.5 },
      { x: -25.0, y: 0, z: -6.5 },
      { x: 26.5, y: 0, z: -10.5 },
    ],
    waypoints: [
      { id: 'att_spawn', x: 0, z: 27.0, neighbors: ['att_a_link', 'att_b'], tag: 'spawnA' },
      { id: 'att_a_link', x: -12.5, z: 26.0, neighbors: ['att_spawn', 'att_a', 'a_short_s'] },
      { id: 'att_a', x: -25.5, z: 19.5, neighbors: ['att_a_link', 'a_showers_ent', 'a_short_s'] },
      { id: 'a_showers_ent', x: -34.0, z: 14.5, neighbors: ['att_a', 'a_showers'] },
      { id: 'a_showers', x: -34.0, z: 3.0, neighbors: ['a_showers_ent', 'a_showers_n'] },
      { id: 'a_showers_n', x: -34.0, z: -4.2, neighbors: ['a_showers', 'a_bath_exit'] },
      { id: 'a_bath_exit', x: -29.5, z: -5.5, neighbors: ['a_showers_n', 'a_site_nw'] },
      { id: 'a_site_nw', x: -29.5, z: -11.5, neighbors: ['a_bath_exit', 'a_site'] },
      { id: 'a_short_s', x: -15.0, z: 18.5, neighbors: ['att_a_link', 'att_a', 'a_short'] },
      { id: 'a_short', x: -12.5, z: 6.5, neighbors: ['a_short_s', 'a_lamps_e'] },
      { id: 'a_lamps_e', x: -15.5, z: 0.5, neighbors: ['a_short', 'a_lamps_n'] },
      { id: 'a_lamps_n', x: -17.0, z: -10.5, neighbors: ['a_lamps_e', 'a_site'] },
      { id: 'a_site', x: -24.5, z: -12.5, neighbors: ['a_site_nw', 'a_lamps_n', 'a_ct'], tag: 'siteA' },
      { id: 'a_ct', x: -14.5, z: -20.5, neighbors: ['a_site', 'def_spawn'] },
      { id: 'att_b', x: 22.5, z: 21.0, neighbors: ['att_spawn', 'b_hookah', 'b_long_s'] },
      { id: 'b_hookah', x: 20.0, z: 5.0, neighbors: ['att_b', 'b_hookah_drop'] },
      { id: 'b_hookah_drop', x: 22.8, z: 3.0, neighbors: ['b_hookah', 'b_hookah_exit'] },
      { id: 'b_hookah_exit', x: 22.8, z: -1.5, neighbors: ['b_hookah_drop', 'b_site'] },
      { id: 'b_long_s', x: 28.5, z: 15.5, neighbors: ['att_b', 'b_long'] },
      { id: 'b_long', x: 28.5, z: 8.0, neighbors: ['b_long_s', 'b_long_n'] },
      { id: 'b_long_n', x: 28.5, z: -2.0, neighbors: ['b_long', 'b_site'] },
      { id: 'b_site', x: 22.5, z: -5.0, neighbors: ['b_hookah_exit', 'b_long_n', 'b_elbow'], tag: 'siteB' },
      { id: 'b_elbow', x: 11.0, z: -10.5, neighbors: ['b_site', 'b_ct'] },
      { id: 'b_ct', x: 11.0, z: -20.5, neighbors: ['b_elbow', 'def_spawn'] },
      { id: 'def_spawn', x: 0, z: -27.0, neighbors: ['a_ct', 'b_ct'], tag: 'spawnD' },
    ],
  },

  // 3. HAVEN — Iconic Tri-Lane 3-Site Monastery (A Long L-curve, A Sewers, Mid Window, C Garage + C Long)
  haven: {
    id: 'haven',
    codename: 'HAVEN',
    nameJa: 'ヘイヴン',
    coordinates: "27°28'A'N,89°38'WZ'E",
    tacticalDescription: 'A/B/C 3サイト · 僧院トリプルレーン',
    descriptionJa:
      'ブータンの忘れられた僧院。VALORANT独自の3サイト（A・B・C）構造を持ち、Cガレージ挟撃とAロングの駆け引きが熱い。',
    splashUrl: 'https://media.valorant-api.com/maps/2bee0dc9-4ffe-519b-1cbd-7fbe763a6047/splash.png',
    radarIconUrl: 'https://media.valorant-api.com/maps/2bee0dc9-4ffe-519b-1cbd-7fbe763a6047/displayicon.png',
    listIconUrl: 'https://media.valorant-api.com/maps/2bee0dc9-4ffe-519b-1cbd-7fbe763a6047/listviewicon.png',
    theme: {
      skyHex: 0xc2d8c8,
      fogHex: 0xc4d8ca,
      fogDensity: 0.008,
      outerGroundHex: 0x4d6b57,
      floorHex: 0xbcb6aa,
      wallHex: 0xd6cfc2,
      trimHex: 0x991b1b,
      elevatedHex: 0xa69e90,
      skylineHex: 0x5c6960,
      accentHex: 0xfacc15,
      ambientHex: 0xe2f0e6,
      sunHex: 0xfff5db,
      propTheme: 'monastery',
    },
    floorPolygon: [
      { x: -24, z: 31.5 },
      { x: -37.5, z: 22 },
      { x: -37.5, z: -18 },
      { x: -23, z: -21 },
      { x: -16, z: -31.5 },
      { x: 16, z: -31.5 },
      { x: 23, z: -21 },
      { x: 37.5, z: -18 },
      { x: 37.5, z: 25 },
      { x: 22, z: 31.5 },
    ],
    // Interior Monastery Courtyard Walls carving A Long, A Short/Sewers, Mid Window, C Garage, C Long
    floorHoles: [
      [
        { x: -23.5, z: 4.5 },
        { x: -19.5, z: 4.5 },
        { x: -19.5, z: 16.5 },
        { x: -23.5, z: 16.5 },
      ],
      [
        { x: -13.5, z: 7.5 },
        { x: -8.5, z: 7.5 },
        { x: -8.5, z: 16.0 },
        { x: -13.5, z: 16.0 },
      ],
      [
        { x: 8.5, z: 7.5 },
        { x: 13.5, z: 7.5 },
        { x: 13.5, z: 16.0 },
        { x: 8.5, z: 16.0 },
      ],
      [
        { x: 19.5, z: 4.0 },
        { x: 23.5, z: 4.0 },
        { x: 23.5, z: 16.5 },
        { x: 19.5, z: 16.5 },
      ],
    ],
    rects: [
      // A Long Bend & A Heaven Wall
      { x: -32.0, z: 1.5, w: 7.5, d: 2.0, kind: 'wall', rotY: -0.18 },
      { x: -21.0, z: -18.5, w: 14.0, d: 2.0, kind: 'wall' },
      // Central B Pagoda Temple & Mid Window
      { x: -9.5, z: -9.5, w: 2.0, d: 9.0, kind: 'wall', rotY: 0.14 },
      { x: 9.5, z: -9.5, w: 2.0, d: 9.0, kind: 'wall', rotY: -0.14 },
      { x: -5.5, z: -2.0, w: 6.0, d: 1.8, kind: 'window' },
      { x: 5.5, z: -2.0, w: 6.0, d: 1.8, kind: 'wall' },
      { x: 0, z: -13.5, w: 6.5, d: 1.8, kind: 'wall' },
      // C Garage Doors & C Long Cubby
      { x: 15.0, z: -1.5, w: 4.8, d: 1.8, kind: 'wall', rotY: 0.24 },
      { x: 33.0, z: 2.5, w: 7.5, d: 2.0, kind: 'wall', rotY: 0.14 },
      { x: 22.0, z: -18.5, w: 14.0, d: 2.0, kind: 'wall' },
      // Site Covers
      { x: -27.5, z: -6.5, w: 2.2, d: 2.2, kind: 'cover', rotY: 0.35 },
      { x: 0, z: -7.5, w: 2.4, d: 2.4, kind: 'cover', rotY: Math.PI / 4 },
      { x: 26.5, z: -7.0, w: 2.2, d: 2.2, kind: 'cover', rotY: -0.3 },
      { x: 30.5, z: -3.5, w: 1.8, d: 2.6, kind: 'wood' },
    ],
    elevated: [
      { x: -27.0, z: -14.0, w: 10.0, d: 4.5, topY: 1.5, label: 'A HEAVEN', stairDir: 'east' },
      { x: 26.0, z: -14.0, w: 10.0, d: 4.0, topY: 1.2, label: 'C BACK', stairDir: 'west' },
    ],
    sites: [
      { id: 'A', name: 'A サイト', x: -26.5, z: -6.5, w: 12.5, d: 12.0, radius: 6.8 },
      { id: 'B', name: 'B サイト', x: 0, z: -6.5, w: 13.0, d: 11.0, radius: 6.8 },
      { id: 'C', name: 'C サイト', x: 27.0, z: -7.0, w: 13.0, d: 12.0, radius: 6.8 },
    ],
    barriers: [
      { id: 'bar_hav_a', x: -27.5, z: 12.5, w: 19, d: 0.25 },
      { id: 'bar_hav_mid', x: 0, z: 12.5, w: 16, d: 0.25 },
      { id: 'bar_hav_c', x: 27.5, z: 12.5, w: 19, d: 0.25 },
      { id: 'bar_hav_def_a', x: -26.5, z: -1.5, w: 16, d: 0.25 },
      { id: 'bar_hav_def_b', x: 0, z: -0.5, w: 18, d: 0.25 },
      { id: 'bar_hav_def_c', x: 27.0, z: -1.5, w: 18, d: 0.25 },
    ],
    callouts: [
      { x: 0, z: 27.5, label: 'ATK SPAWN', labelJa: 'アタッカーズスポーン' },
      { x: 0, z: -27.5, label: 'DEF SPAWN', labelJa: 'ディフェンダーズスポーン' },
      { x: -29.0, z: 9.0, label: 'A LONG', labelJa: 'A ロング' },
      { x: -16.5, z: 8.5, label: 'A SHORT', labelJa: 'A ショート / 下水' },
      { x: 0, z: 6.0, label: 'MID COURTYARD', labelJa: 'ミッド コートヤード' },
      { x: 16.5, z: 6.0, label: 'GARAGE', labelJa: 'C ガレージ' },
      { x: 29.0, z: 9.0, label: 'C LONG', labelJa: 'C ロング' },
    ],
    attackerSpawns: STD_ATT_SPAWNS,
    defenderSpawns: STD_DEF_SPAWNS,
    deathmatchSpawns: [
      { x: -32.5, y: 0, z: -6.0 },
      { x: 32.5, y: 0, z: -6.0 },
      { x: -29.0, y: 0, z: 14.0 },
      { x: 29.0, y: 0, z: 14.0 },
      { x: -5.5, y: 0, z: -18.0 },
      { x: 5.5, y: 0, z: 17.5 },
      { x: -16.5, y: 0, z: 3.0 },
      { x: 16.5, y: 0, z: 3.0 },
    ],
    waypoints: [
      { id: 'att_spawn', x: 0, z: 27.5, neighbors: ['att_a', 'att_mid', 'att_c'], tag: 'spawnA' },
      { id: 'att_a', x: -29.0, z: 21.0, neighbors: ['att_spawn', 'a_main', 'att_mid', 'a_short_s'] },
      { id: 'a_short_s', x: -16.5, z: 18.5, neighbors: ['att_a', 'a_short'] },
      { id: 'a_main', x: -29.0, z: 8.0, neighbors: ['att_a', 'a_main_n', 'a_site'] },
      { id: 'a_main_n', x: -25.0, z: 2.0, neighbors: ['a_main', 'a_short_n'] },
      { id: 'a_short', x: -16.5, z: 9.0, neighbors: ['a_short_s', 'a_short_n'] },
      { id: 'a_short_n', x: -16.5, z: 2.5, neighbors: ['a_short', 'a_main_n', 'a_site', 'mid_center'] },
      { id: 'a_site', x: -23.8, z: -8.5, neighbors: ['a_main', 'a_short_n', 'a_heaven_e'], tag: 'siteA' },
      { id: 'a_heaven_e', x: -12.0, z: -15.5, neighbors: ['a_site', 'a_ct_ent'] },
      { id: 'a_ct_ent', x: -12.0, z: -21.5, neighbors: ['a_heaven_e', 'a_ct'] },
      { id: 'a_ct', x: -16.5, z: -21.5, neighbors: ['a_ct_ent', 'def_spawn', 'b_back'] },
      { id: 'att_mid', x: 0, z: 18.0, neighbors: ['att_spawn', 'att_a', 'att_c', 'mid_center'], tag: 'mid' },
      { id: 'mid_center', x: 0, z: 5.5, neighbors: ['att_mid', 'a_short_n', 'b_site', 'c_garage'] },
      { id: 'b_site', x: 0, z: -3.2, neighbors: ['mid_center', 'b_w', 'b_e'], tag: 'siteB' },
      { id: 'b_w', x: -4.8, z: -9.5, neighbors: ['b_site', 'b_w_n'] },
      { id: 'b_w_n', x: -5.2, z: -16.0, neighbors: ['b_w', 'b_back'] },
      { id: 'b_e', x: 4.8, z: -9.5, neighbors: ['b_site', 'b_e_n'] },
      { id: 'b_e_n', x: 5.2, z: -16.0, neighbors: ['b_e', 'b_back'] },
      { id: 'b_back', x: 0, z: -18.0, neighbors: ['b_w_n', 'b_e_n', 'a_ct', 'c_ct', 'def_spawn'] },
      { id: 'att_c', x: 29.0, z: 21.0, neighbors: ['att_spawn', 'att_mid', 'c_long'] },
      { id: 'c_garage', x: 16.5, z: 6.5, neighbors: ['mid_center', 'c_site'] },
      { id: 'c_long', x: 29.5, z: 8.0, neighbors: ['att_c', 'c_site'] },
      { id: 'c_site', x: 23.8, z: -8.5, neighbors: ['c_long', 'c_garage', 'c_ct_w'], tag: 'siteC' },
      { id: 'c_ct_w', x: 13.0, z: -15.5, neighbors: ['c_site', 'c_ct_ent'] },
      { id: 'c_ct_ent', x: 13.0, z: -21.5, neighbors: ['c_ct_w', 'c_ct'] },
      { id: 'c_ct', x: 16.5, z: -21.5, neighbors: ['c_ct_ent', 'b_back', 'def_spawn'] },
      { id: 'def_spawn', x: 0, z: -27.5, neighbors: ['a_ct', 'b_back', 'c_ct'], tag: 'spawnD' },
    ],
  },

  // 4. SPLIT — Hourglass Narrow Tokyo Canyon + Diagonal Sewers + Mail/Vents Split + Dual Heavens
  split: {
    id: 'split',
    codename: 'SPLIT',
    nameJa: 'スプリット',
    coordinates: "35°41'CD'N,139°41'WX'E",
    tacticalDescription: 'A/B サイト · 狭隘チョーク＆高所ベント制御',
    descriptionJa:
      '近未来の東京・渋谷区画。Aメイン／Bガレージの狭い入口と、ミッド・ベント／メールルームを経由する高低差の攻防が特徴。',
    splashUrl: 'https://media.valorant-api.com/maps/d960549e-485c-e861-8d71-aa9d1aed12a2/splash.png',
    radarIconUrl: 'https://media.valorant-api.com/maps/d960549e-485c-e861-8d71-aa9d1aed12a2/displayicon.png',
    listIconUrl: 'https://media.valorant-api.com/maps/d960549e-485c-e861-8d71-aa9d1aed12a2/listviewicon.png',
    theme: {
      skyHex: 0xa6b9cf,
      fogHex: 0xa8bad0,
      fogDensity: 0.0085,
      outerGroundHex: 0x334155,
      floorHex: 0x94a3b8,
      wallHex: 0x475569,
      trimHex: 0xff4655,
      elevatedHex: 0x64748b,
      skylineHex: 0x1e293b,
      accentHex: 0x38bdf8,
      ambientHex: 0xcbd5e1,
      sunHex: 0xfef3c7,
      propTheme: 'neonTokyo',
    },
    floorPolygon: [
      { x: -24, z: 31.5 },
      { x: -28, z: 18 },
      { x: -27, z: 2 },
      { x: -37.5, z: -2 },
      { x: -37.5, z: -20 },
      { x: -24, z: -22 },
      { x: -18, z: -31.5 },
      { x: 18, z: -31.5 },
      { x: 24, z: -22 },
      { x: 37.5, z: -20 },
      { x: 37.5, z: -2 },
      { x: 27, z: 2 },
      { x: 28, z: 18 },
      { x: 24, z: 31.5 },
    ],
    // Tall Tokyo building towers pinching Split into narrow vertical lanes + Central Mid Pillar
    floorHoles: [
      [
        { x: -16.5, z: 2.0 },
        { x: -9.5, z: 2.0 },
        { x: -9.5, z: 14.5 },
        { x: -16.5, z: 14.5 },
      ],
      [
        { x: 9.5, z: 2.0 },
        { x: 16.5, z: 2.0 },
        { x: 16.5, z: 14.5 },
        { x: 9.5, z: 14.5 },
      ],
      [
        { x: -2.6, z: -7.5 },
        { x: 2.6, z: -7.5 },
        { x: 2.6, z: -2.8 },
        { x: -2.6, z: -2.8 },
      ],
    ],
    rects: [
      // Narrow Chokes entering A & B
      { x: -23.5, z: 2.5, w: 6.5, d: 2.2, kind: 'wall' },
      { x: -13.0, z: -13.5, w: 2.4, d: 11.0, kind: 'wall' },
      { x: -19.5, z: -11.0, w: 2.0, d: 6.5, kind: 'wall', rotY: 0.2 },
      { x: 23.5, z: 2.5, w: 6.5, d: 2.2, kind: 'wall' },
      { x: 13.0, z: -13.5, w: 2.4, d: 11.0, kind: 'wall' },
      { x: 19.5, z: -11.0, w: 2.0, d: 6.5, kind: 'wall', rotY: -0.2 },
      { x: 0, z: -19.5, w: 2.0, d: 5.5, kind: 'wall' },
      // Site Covers
      { x: -26.0, z: -5.5, w: 2.6, d: 2.2, kind: 'cover', rotY: -0.25 },
      { x: -30.5, z: -3.0, w: 1.8, d: 1.8, kind: 'cover' },
      { x: 26.5, z: -6.0, w: 2.8, d: 2.8, kind: 'cover', rotY: 0.25 },
      { x: 21.5, z: -2.5, w: 1.6, d: 1.6, kind: 'cover' },
      { x: 4.5, z: 3.0, w: 2.0, d: 1.8, kind: 'cover', rotY: -0.35 },
      { x: -4.8, z: 6.0, w: 1.8, d: 2.2, kind: 'wood', rotY: 0.28 },
    ],
    elevated: [
      { x: -26.5, z: -15.5, w: 13.0, d: 5.0, topY: 1.68, label: 'A HEAVEN', stairDir: 'east' },
      { x: 26.5, z: -15.5, w: 13.0, d: 5.0, topY: 1.68, label: 'B HEAVEN', stairDir: 'west' },
      { x: -6.8, z: -13.5, w: 7.5, d: 4.0, topY: 1.15, label: 'VENTS', stairDir: 'south' },
      { x: 6.8, z: -13.5, w: 7.5, d: 4.0, topY: 1.15, label: 'MAIL', stairDir: 'south' },
    ],
    sites: [
      { id: 'A', name: 'A サイト', x: -26.5, z: -5.5, w: 13.5, d: 12.5, radius: 7.0 },
      { id: 'B', name: 'B サイト', x: 26.5, z: -5.5, w: 13.5, d: 12.5, radius: 7.0 },
    ],
    barriers: [
      { id: 'bar_spl_a', x: -21.5, z: 12.5, w: 13, d: 0.25 },
      { id: 'bar_spl_mid', x: 0, z: 13.5, w: 18, d: 0.25 },
      { id: 'bar_spl_b', x: 21.5, z: 12.5, w: 13, d: 0.25 },
      { id: 'bar_spl_da', x: -20.0, z: 1.0, w: 11, d: 0.25 },
      { id: 'bar_spl_dm', x: 0, z: -1.0, w: 18, d: 0.25 },
      { id: 'bar_spl_db', x: 20.0, z: 1.0, w: 11, d: 0.25 },
    ],
    callouts: [
      { x: 0, z: 28.0, label: 'ATK SPAWN', labelJa: 'アタッカーズスポーン' },
      { x: 0, z: -28.0, label: 'DEF SPAWN', labelJa: 'ディフェンダーズスポーン' },
      { x: -22.0, z: 8.0, label: 'A MAIN', labelJa: 'A メイン' },
      { x: -17.5, z: -10.5, label: 'A RAMPS', labelJa: 'A ランプ' },
      { x: 0, z: 5.5, label: 'MID', labelJa: 'ミッド / 下水' },
      { x: -6.8, z: -13.5, label: 'VENTS', labelJa: 'ベント' },
      { x: 6.8, z: -13.5, label: 'MAIL', labelJa: 'メール' },
      { x: 22.0, z: 8.0, label: 'B GARAGE', labelJa: 'B ガレージ' },
    ],
    attackerSpawns: STD_ATT_SPAWNS,
    defenderSpawns: STD_DEF_SPAWNS,
    deathmatchSpawns: [
      { x: -25.0, y: 0, z: -9.5 },
      { x: 25.0, y: 0, z: -9.5 },
      { x: -22.0, y: 0, z: 16.5 },
      { x: 22.0, y: 0, z: 16.5 },
      { x: -6.5, y: 0, z: -20.0 },
      { x: 6.5, y: 0, z: 17.5 },
      { x: -25.0, y: 0, z: -19.5 },
      { x: 25.0, y: 0, z: -19.5 },
    ],
    waypoints: [
      { id: 'att_spawn', x: 0, z: 27.5, neighbors: ['att_a', 'att_mid', 'att_b'], tag: 'spawnA' },
      { id: 'att_a', x: -22.0, z: 18.0, neighbors: ['att_spawn', 'a_main', 'att_mid'] },
      { id: 'a_main', x: -21.5, z: 7.5, neighbors: ['att_a', 'a_choke'] },
      { id: 'a_choke', x: -18.5, z: 2.5, neighbors: ['a_main', 'a_site'] },
      { id: 'a_site', x: -22.5, z: -6.5, neighbors: ['a_choke', 'a_ramps'], tag: 'siteA' },
      { id: 'a_ramps', x: -16.0, z: -6.5, neighbors: ['a_site', 'a_ramps_n'] },
      { id: 'a_ramps_n', x: -16.0, z: -15.5, neighbors: ['a_ramps', 'a_ct'] },
      { id: 'a_ct', x: -16.5, z: -20.5, neighbors: ['a_ramps_n', 'def_spawn', 'mid_top'] },
      { id: 'att_mid', x: 0, z: 16.5, neighbors: ['att_spawn', 'att_a', 'att_b', 'mid_bot'], tag: 'mid' },
      { id: 'mid_bot', x: 0, z: 4.0, neighbors: ['att_mid', 'mid_l', 'mid_r'] },
      { id: 'mid_l', x: -6.5, z: -5.0, neighbors: ['mid_bot', 'vents'] },
      { id: 'vents', x: -6.5, z: -17.5, neighbors: ['mid_l', 'mid_top'] },
      { id: 'mid_r', x: 6.5, z: -5.0, neighbors: ['mid_bot', 'mail'] },
      { id: 'mail', x: 6.5, z: -17.5, neighbors: ['mid_r', 'mid_top'] },
      { id: 'mid_top', x: 0, z: -24.5, neighbors: ['vents', 'mail', 'a_ct', 'b_ct', 'def_spawn'] },
      { id: 'att_b', x: 22.0, z: 18.0, neighbors: ['att_spawn', 'b_main', 'att_mid'] },
      { id: 'b_main', x: 21.5, z: 7.5, neighbors: ['att_b', 'b_choke'] },
      { id: 'b_choke', x: 18.5, z: 2.5, neighbors: ['b_main', 'b_site_s'] },
      { id: 'b_site_s', x: 18.5, z: -3.5, neighbors: ['b_choke', 'b_site'] },
      { id: 'b_site', x: 22.5, z: -6.5, neighbors: ['b_site_s', 'b_ramps'], tag: 'siteB' },
      { id: 'b_ramps', x: 16.0, z: -6.5, neighbors: ['b_site', 'b_ramps_n'] },
      { id: 'b_ramps_n', x: 16.0, z: -15.5, neighbors: ['b_ramps', 'b_ct'] },
      { id: 'b_ct', x: 16.5, z: -20.5, neighbors: ['b_ramps_n', 'def_spawn', 'mid_top'] },
      { id: 'def_spawn', x: 0, z: -27.5, neighbors: ['a_ct', 'mid_top', 'b_ct'], tag: 'spawnD' },
    ],
  },

  // 5. ICEBOX — True Z-Shaped Arctic Glacier! Low-Left Spawn -> Wide A Hangar / Diagonal Tube -> Narrow B Dock
  icebox: {
    id: 'icebox',
    codename: 'ICEBOX',
    nameJa: 'アイスボックス',
    coordinates: "76°44' A\"N 149°30' Z\"E",
    tacticalDescription: 'A/B サイト · Z字型ハンガー＆コンテナ立体戦',
    descriptionJa:
      '北極圏のキングダム極秘発掘基地。斜めに抜けるZ字型の外周と、イエロー／グリーン／オレンジの巨大コンテナ群が特徴。',
    splashUrl: 'https://media.valorant-api.com/maps/e2ad5c54-4114-a870-9641-8ea21279579a/splash.png',
    radarIconUrl: 'https://media.valorant-api.com/maps/e2ad5c54-4114-a870-9641-8ea21279579a/displayicon.png',
    listIconUrl: 'https://media.valorant-api.com/maps/e2ad5c54-4114-a870-9641-8ea21279579a/listviewicon.png',
    theme: {
      skyHex: 0xdbeafe,
      fogHex: 0xd8e8f8,
      fogDensity: 0.0085,
      outerGroundHex: 0x9fb8cc,
      floorHex: 0xcbd5e1,
      wallHex: 0x3b5268,
      trimHex: 0xfacc15,
      elevatedHex: 0xeab308,
      skylineHex: 0x647d96,
      accentHex: 0x38bdf8,
      ambientHex: 0xe0f2fe,
      sunHex: 0xffffff,
      propTheme: 'arctic',
    },
    // Offset Z-shape: Wide South-West & North-West A Hangar, stepped Mid Boiler/Kitchen, East B Yellow Dock
    floorPolygon: [
      { x: -37.5, z: 31.5 },
      { x: -37.5, z: -20 },
      { x: -24, z: -20 },
      { x: -16, z: -31.5 },
      { x: 37.5, z: -31.5 },
      { x: 37.5, z: 16 },
      { x: 21, z: 20 },
      { x: 10, z: 31.5 },
    ],
    floorHoles: [
      [
        { x: -16.5, z: -5.0 },
        { x: -11.0, z: -5.0 },
        { x: -11.0, z: 13.5 },
        { x: -16.5, z: 13.5 },
      ],
      [
        { x: 11.5, z: -5.0 },
        { x: 16.5, z: -5.0 },
        { x: 16.5, z: 13.5 },
        { x: 11.5, z: 13.5 },
      ],
    ],
    rects: [
      { x: -13.5, z: -16.5, w: 2.2, d: 11.0, kind: 'wall' },
      { x: 14.0, z: -16.5, w: 2.2, d: 11.0, kind: 'wall' },
      // Diagonal Mid Tube / Boiler
      { x: 0, z: -3.5, w: 6.5, d: 3.2, kind: 'solid', rotY: 0.42 },
      // B Dock Yellow & Green Shipping Containers
      { x: 25.5, z: 2.5, w: 5.2, d: 2.6, kind: 'wood', color: 0xfacc15, rotY: -0.18 },
      { x: 21.5, z: 11.5, w: 4.8, d: 2.4, kind: 'cover', color: 0x16a34a, rotY: 0.14 },
      { x: 30.0, z: -6.5, w: 2.8, d: 4.8, kind: 'cover', color: 0xea580c, rotY: 0.22 },
      { x: 22.0, z: -8.5, w: 2.2, d: 2.2, kind: 'cover', color: 0x2563eb },
      // A Hangar Maze Covers
      { x: -25.5, z: -5.0, w: 3.2, d: 3.6, kind: 'cover', color: 0x0284c7, rotY: -0.2 },
      { x: -31.5, z: -2.0, w: 2.4, d: 2.4, kind: 'cover', color: 0xea580c },
      { x: -5.5, z: 11.5, w: 3.5, d: 2.5, kind: 'cover', color: 0x2563eb, rotY: 0.28 },
      { x: -26.5, z: -18.5, w: 12.0, d: 2.0, kind: 'wall' },
      { x: 27.0, z: -19.5, w: 14.0, d: 2.0, kind: 'wall' },
    ],
    elevated: [
      { x: -26.0, z: -13.5, w: 10.5, d: 4.2, topY: 1.5, label: 'A RAFTERS', stairDir: 'east' },
      { x: -29.5, z: 6.5, w: 6.5, d: 6.5, topY: 1.2, label: 'A BELT', stairDir: 'south' },
      { x: 28.0, z: -14.5, w: 11.0, d: 4.5, topY: 1.4, label: 'B UPPER', stairDir: 'west' },
    ],
    sites: [
      { id: 'A', name: 'A サイト', x: -26.5, z: -5.5, w: 14.0, d: 12.5, radius: 7.2 },
      { id: 'B', name: 'B サイト', x: 27.5, z: -6.5, w: 13.5, d: 13.0, radius: 7.2 },
    ],
    barriers: [
      { id: 'bar_ice_a', x: -26.5, z: 13.0, w: 19, d: 0.25 },
      { id: 'bar_ice_mid', x: 0, z: 14.0, w: 20, d: 0.25 },
      { id: 'bar_ice_b', x: 26.5, z: 13.5, w: 19, d: 0.25 },
      { id: 'bar_ice_da', x: -26.5, z: 0.5, w: 18, d: 0.25 },
      { id: 'bar_ice_dm', x: 0, z: -7.5, w: 20, d: 0.25 },
      { id: 'bar_ice_db', x: 26.5, z: 0.5, w: 18, d: 0.25 },
    ],
    callouts: [
      { x: -6.0, z: 27.5, label: 'ATK SPAWN', labelJa: 'アタッカーズスポーン' },
      { x: 6.0, z: -27.5, label: 'DEF SPAWN', labelJa: 'ディフェンダーズスポーン' },
      { x: -29.5, z: 6.5, label: 'BELT', labelJa: 'A ベルト' },
      { x: -26.0, z: -13.5, label: 'RAFTERS', labelJa: 'A ラフター' },
      { x: 0, z: -3.5, label: 'TUBE / BOILER', labelJa: 'ミッド チューブ / ボイラー' },
      { x: 25.5, z: 2.5, label: 'YELLOW', labelJa: 'B イエローコンテナ' },
      { x: 21.5, z: 11.5, label: 'GREEN', labelJa: 'B グリーンコンテナ' },
      { x: 30.5, z: -14.0, label: 'SNOWMAN', labelJa: 'B スノーマン' },
    ],
    attackerSpawns: [
      { x: -12.0, y: 0, z: 27.5 },
      { x: -6.5, y: 0, z: 28.5 },
      { x: -1.0, y: 0, z: 27.5 },
    ],
    defenderSpawns: [
      { x: 1.0, y: 0, z: -27.5 },
      { x: 6.5, y: 0, z: -28.5 },
      { x: 12.0, y: 0, z: -27.5 },
    ],
    deathmatchSpawns: [
      { x: -31.5, y: 0, z: 16.0 },
      { x: 21.5, y: 0, z: 16.5 },
      { x: -21.5, y: 0, z: 18.0 },
      { x: -6.0, y: 0, z: -18.0 },
      { x: 6.0, y: 0, z: 17.5 },
      { x: -25.0, y: 0, z: -9.5 },
      { x: 26.5, y: 0, z: -10.5 },
      { x: 30.5, y: 0, z: 5.5 },
    ],
    waypoints: [
      { id: 'att_spawn', x: -6.0, z: 27.5, neighbors: ['att_a', 'att_mid', 'att_b'], tag: 'spawnA' },
      { id: 'att_a', x: -24.5, z: 18.0, neighbors: ['att_spawn', 'a_main'] },
      { id: 'a_main', x: -23.5, z: 6.0, neighbors: ['att_a', 'a_ent'] },
      { id: 'a_ent', x: -21.5, z: -2.0, neighbors: ['a_main', 'a_site_e'] },
      { id: 'a_site_e', x: -21.5, z: -9.5, neighbors: ['a_ent', 'a_site', 'a_ct_door'] },
      { id: 'a_site', x: -28.0, z: -9.5, neighbors: ['a_site_e'], tag: 'siteA' },
      { id: 'a_ct_door', x: -17.5, z: -17.5, neighbors: ['a_site_e', 'a_ct'] },
      { id: 'a_ct', x: -17.5, z: -23.5, neighbors: ['a_ct_door', 'def_spawn', 'mid_top'] },
      { id: 'att_mid', x: 0, z: 17.5, neighbors: ['att_spawn', 'mid_l', 'mid_r'], tag: 'mid' },
      { id: 'mid_l', x: -7.5, z: -2.0, neighbors: ['att_mid', 'mid_top'] },
      { id: 'mid_r', x: 7.5, z: -2.0, neighbors: ['att_mid', 'mid_top'] },
      { id: 'mid_top', x: 0, z: -24.5, neighbors: ['mid_l', 'mid_r', 'a_ct', 'b_ct', 'def_spawn'] },
      { id: 'att_b', x: 26.0, z: 15.5, neighbors: ['att_spawn', 'b_green_e'] },
      { id: 'b_green_e', x: 26.5, z: 9.5, neighbors: ['att_b', 'b_main'] },
      { id: 'b_main', x: 19.5, z: 5.5, neighbors: ['b_green_e', 'b_site'] },
      { id: 'b_site', x: 26.5, z: -6.5, neighbors: ['b_main', 'b_ct_door'], tag: 'siteB' },
      { id: 'b_ct_door', x: 18.0, z: -17.5, neighbors: ['b_site', 'b_ct'] },
      { id: 'b_ct', x: 17.5, z: -23.5, neighbors: ['b_ct_door', 'def_spawn', 'mid_top'] },
      { id: 'def_spawn', x: 6.0, z: -27.5, neighbors: ['a_ct', 'mid_top', 'b_ct'], tag: 'spawnD' },
    ],
  },

  // 6. BREEZE — Wide Tropical Coastal Fortress, Twin A Pyramids, Open Mid Diamond & B Pillar
  breeze: {
    id: 'breeze',
    codename: 'BREEZE',
    nameJa: 'ブリーズ',
    coordinates: "26°11'AG\"N 71°10'WY\"W",
    tacticalDescription: 'A/B サイト · 広大ロングレンジ＆ツインピラミッド',
    descriptionJa:
      'バミューダ海域の熱帯要塞島。Aサイトに並ぶ2基の巨大ピラミッドとミッド中央ピラーを軸に、極長射線の撃ち合いが発生する。',
    splashUrl: 'https://media.valorant-api.com/maps/2fb9a4fd-47b8-4e7d-a969-74b4046ebd53/splash.png',
    radarIconUrl: 'https://media.valorant-api.com/maps/2fb9a4fd-47b8-4e7d-a969-74b4046ebd53/displayicon.png',
    listIconUrl: 'https://media.valorant-api.com/maps/2fb9a4fd-47b8-4e7d-a969-74b4046ebd53/listviewicon.png',
    theme: {
      skyHex: 0x7dd3fc,
      fogHex: 0xa5e6fa,
      fogDensity: 0.0055,
      outerGroundHex: 0x0ea5e9,
      floorHex: 0xead7b7,
      wallHex: 0xe2d4ba,
      trimHex: 0x0d9488,
      elevatedHex: 0xd1c1a3,
      skylineHex: 0x0284c7,
      accentHex: 0x14b8a6,
      ambientHex: 0xe0f2fe,
      sunHex: 0xfffbeb,
      propTheme: 'tropical',
    },
    floorPolygon: [
      { x: -18, z: 31.5 },
      { x: -29, z: 22 },
      { x: -37.5, z: 12 },
      { x: -37.5, z: -17 },
      { x: -22, z: -22 },
      { x: -16, z: -31.5 },
      { x: 16, z: -31.5 },
      { x: 22, z: -22 },
      { x: 37.5, z: -17 },
      { x: 37.5, z: 12 },
      { x: 29, z: 22 },
      { x: 18, z: 31.5 },
    ],
    floorHoles: [
      [
        { x: -16.5, z: 6.0 },
        { x: -12.0, z: 6.0 },
        { x: -12.0, z: 17.5 },
        { x: -16.5, z: 17.5 },
      ],
      [
        { x: 12.0, z: 6.0 },
        { x: 16.5, z: 6.0 },
        { x: 16.5, z: 17.5 },
        { x: 12.0, z: 17.5 },
      ],
    ],
    rects: [
      { x: 0, z: -30.0, w: 18.0, d: 3.0, kind: 'solid' },
      // Mid Cannon / Wood Doors & Angled Fortress Walls
      { x: -12.5, z: -12.0, w: 2.0, d: 15.0, kind: 'wall', rotY: -0.1 },
      { x: 12.5, z: -12.0, w: 2.0, d: 15.0, kind: 'wall', rotY: 0.1 },
      { x: 0, z: -2.0, w: 4.0, d: 4.0, kind: 'solid', color: 0xc2b280, rotY: Math.PI / 4 },
      // A Twin Pyramids + Cave Choke
      { x: -22.0, z: -5.5, w: 3.5, d: 3.5, kind: 'solid', color: 0xd4a373, rotY: Math.PI / 4 },
      { x: -30.0, z: -6.5, w: 3.5, d: 3.5, kind: 'solid', color: 0xd4a373, rotY: Math.PI / 4 },
      { x: -32.0, z: 3.5, w: 8.5, d: 2.0, kind: 'wall', rotY: -0.24 },
      // B Pillar + Elbow Tunnel
      { x: 26.5, z: -6.0, w: 3.4, d: 3.4, kind: 'solid', color: 0xd4a373, rotY: Math.PI / 4 },
      { x: 20.5, z: -2.0, w: 2.0, d: 2.0, kind: 'cover' },
      { x: 32.5, z: 3.5, w: 7.5, d: 2.0, kind: 'wall', rotY: 0.22 },
    ],
    elevated: [
      { x: -26.0, z: -16.5, w: 14.0, d: 4.0, topY: 1.2, label: 'A BRIDGE', stairDir: 'east' },
      { x: 0, z: -20.5, w: 12.0, d: 4.0, topY: 1.35, label: 'MID NEST', stairDir: 'west' },
    ],
    sites: [
      { id: 'A', name: 'A サイト', x: -26.0, z: -6.0, w: 16.0, d: 14.0, radius: 7.6 },
      { id: 'B', name: 'B サイト', x: 26.5, z: -6.0, w: 15.0, d: 13.5, radius: 7.4 },
    ],
    barriers: [
      { id: 'bar_brz_a', x: -26.0, z: 14.0, w: 20, d: 0.25 },
      { id: 'bar_brz_m', x: 0, z: 14.0, w: 22, d: 0.25 },
      { id: 'bar_brz_b', x: 26.0, z: 14.0, w: 20, d: 0.25 },
      { id: 'bar_brz_da', x: -24.0, z: 1.0, w: 20, d: 0.25 },
      { id: 'bar_brz_dm', x: 0, z: -7.5, w: 22, d: 0.25 },
      { id: 'bar_brz_db', x: 24.0, z: 1.0, w: 20, d: 0.25 },
    ],
    callouts: [
      { x: 0, z: 27.5, label: 'ATK SPAWN', labelJa: 'アタッカーズスポーン' },
      { x: 0, z: -25.0, label: 'DEF NEST', labelJa: 'ミッド ネスト / スポーン' },
      { x: -25.0, z: 7.5, label: 'A CAVE / SHOP', labelJa: 'A ケイブ / ショップ' },
      { x: -26.0, z: -6.0, label: 'PYRAMIDS', labelJa: 'A ツインピラミッド' },
      { x: 0, z: -2.0, label: 'MID PILLAR', labelJa: 'ミッド ピラー' },
      { x: 25.0, z: 7.5, label: 'B WINDOW', labelJa: 'B メイン' },
    ],
    attackerSpawns: STD_ATT_SPAWNS,
    defenderSpawns: [
      { x: -16.0, y: 0, z: -24.0 },
      { x: 0, y: 0, z: -24.5 },
      { x: 16.0, y: 0, z: -24.0 },
    ],
    deathmatchSpawns: [
      { x: -25.5, y: 0, z: 8.5 },
      { x: 25.5, y: 0, z: 8.5 },
      { x: -23.5, y: 0, z: 19.0 },
      { x: 23.5, y: 0, z: 19.0 },
      { x: -6.0, y: 0, z: -15.0 },
      { x: 6.0, y: 0, z: 17.5 },
      { x: -26.0, y: 0, z: -11.5 },
      { x: 26.5, y: 0, z: -11.5 },
    ],
    waypoints: [
      { id: 'att_spawn', x: 0, z: 27.0, neighbors: ['att_a', 'att_mid', 'att_b'], tag: 'spawnA' },
      { id: 'att_a', x: -25.0, z: 20.5, neighbors: ['att_spawn', 'a_main', 'att_mid'] },
      { id: 'a_main', x: -24.5, z: 4.5, neighbors: ['att_a', 'a_site'] },
      { id: 'a_site', x: -26.0, z: -11.5, neighbors: ['a_main', 'a_ct'], tag: 'siteA' },
      { id: 'a_ct', x: -17.0, z: -21.0, neighbors: ['a_site', 'def_spawn', 'mid_top'] },
      { id: 'att_mid', x: 0, z: 20.5, neighbors: ['att_spawn', 'att_a', 'att_b', 'mid_l', 'mid_r'], tag: 'mid' },
      { id: 'mid_l', x: -6.5, z: -2.0, neighbors: ['att_mid', 'mid_top'] },
      { id: 'mid_r', x: 6.5, z: -2.0, neighbors: ['att_mid', 'mid_top'] },
      { id: 'mid_top', x: 0, z: -21.0, neighbors: ['mid_l', 'mid_r', 'a_ct', 'b_ct', 'def_spawn'] },
      { id: 'att_b', x: 25.0, z: 20.5, neighbors: ['att_spawn', 'b_main', 'att_mid'] },
      { id: 'b_main', x: 23.0, z: 4.5, neighbors: ['att_b', 'b_site_e'] },
      { id: 'b_site_e', x: 31.0, z: -5.5, neighbors: ['b_main', 'b_site'] },
      { id: 'b_site', x: 26.5, z: -11.5, neighbors: ['b_site_e', 'b_ct'], tag: 'siteB' },
      { id: 'b_ct', x: 17.0, z: -21.0, neighbors: ['b_site', 'def_spawn', 'mid_top'] },
      { id: 'def_spawn', x: 0, z: -24.5, neighbors: ['a_ct', 'mid_top', 'b_ct'], tag: 'spawnD' },
    ],
  },

  // 7. FRACTURE — Iconic H-Shaped Canyon! Central Defender Compound + North & South Attacker Pinch Bridges
  fracture: {
    id: 'fracture',
    codename: 'FRACTURE',
    nameJa: 'フラクチャー',
    coordinates: "35°48'BI\"N 106°08'YQ\"W",
    tacticalDescription: 'A/B サイト · H字構造・中央防衛＆南北挟撃',
    descriptionJa:
      '実験事故により分断されたH字型研究施設。中央を守る防衛チームに対し、東西の外周ジップ通路から南北両面で挟撃を仕掛ける。',
    splashUrl: 'https://media.valorant-api.com/maps/b529448b-4d60-346e-e89e-00a4c527a405/splash.png',
    radarIconUrl: 'https://media.valorant-api.com/maps/b529448b-4d60-346e-e89e-00a4c527a405/displayicon.png',
    listIconUrl: 'https://media.valorant-api.com/maps/b529448b-4d60-346e-e89e-00a4c527a405/listviewicon.png',
    theme: {
      skyHex: 0xe6a67e,
      fogHex: 0xdca07b,
      fogDensity: 0.0085,
      outerGroundHex: 0x9a4c32,
      floorHex: 0xc29372,
      wallHex: 0x824c38,
      trimHex: 0x22d3ee,
      elevatedHex: 0xa66e53,
      skylineHex: 0x6e3726,
      accentHex: 0x22d3ee,
      ambientHex: 0xffedd5,
      sunHex: 0xffcf9e,
      propTheme: 'canyon',
    },
    // Pinched H-Shape outer contour with flared West (A) & East (B) desert/lush wings
    floorPolygon: [
      { x: -16, z: 31.5 },
      { x: -37.5, z: 26 },
      { x: -37.5, z: -26 },
      { x: -16, z: -31.5 },
      { x: 16, z: -31.5 },
      { x: 37.5, z: -26 },
      { x: 37.5, z: 26 },
      { x: 16, z: 31.5 },
    ],
    // Two Deep Canyon Chasm Holes carving the true H-Shape between Central Defender Compound & North/South Bridges
    floorHoles: [
      [
        { x: -11.5, z: 12.5 },
        { x: 11.5, z: 12.5 },
        { x: 11.5, z: 22.5 },
        { x: -11.5, z: 22.5 },
      ],
      [
        { x: -11.5, z: -22.5 },
        { x: 11.5, z: -22.5 },
        { x: 11.5, z: -12.5 },
        { x: -11.5, z: -12.5 },
      ],
    ],
    chasmZones: [
      { id: 'gorge_south', x: 0, z: 17.5, w: 23.0, d: 10.0, label: 'SOUTH GORGE CHASM' },
      { id: 'gorge_north', x: 0, z: -17.5, w: 23.0, d: 10.0, label: 'NORTH GORGE CHASM' },
    ],
    rects: [
      // South Bridge Barrier Cover (off-center so spawns stay clear)
      { x: 0, z: 25.0, w: 8.5, d: 2.0, kind: 'cover' },
      // Central Defender Compound Perimeter Walls (doorways at x=±11.5, z=0)
      { x: -11.5, z: -7.5, w: 2.2, d: 9.0, kind: 'wall' },
      { x: -11.5, z: 7.5, w: 2.2, d: 9.0, kind: 'wall' },
      { x: 11.5, z: -7.5, w: 2.2, d: 9.0, kind: 'wall' },
      { x: 11.5, z: 7.5, w: 2.2, d: 9.0, kind: 'wall' },
      { x: 0, z: 11.5, w: 21.0, d: 2.0, kind: 'solid' },
      { x: 0, z: -11.5, w: 21.0, d: 2.0, kind: 'solid' },
      // A Dish / Sands & B Arcade / Tree Diagonal Dividers
      { x: -30.5, z: -17.5, w: 9.0, d: 2.0, kind: 'wall', rotY: 0.22 },
      { x: 30.5, z: -17.5, w: 9.0, d: 2.0, kind: 'wall', rotY: -0.22 },
      { x: -30.5, z: 12.5, w: 9.0, d: 2.0, kind: 'wall', rotY: -0.22 },
      { x: 30.5, z: 12.5, w: 9.0, d: 2.0, kind: 'wall', rotY: 0.22 },
      // Site Covers (A Reactor, B Canteen)
      { x: -25.0, z: -3.5, w: 2.6, d: 2.6, kind: 'cover', color: 0x06b6d4, rotY: Math.PI / 4 },
      { x: -29.0, z: 2.5, w: 2.0, d: 2.0, kind: 'cover', rotY: 0.2 },
      { x: 25.5, z: -3.0, w: 2.8, d: 2.8, kind: 'cover', color: 0x16a34a, rotY: -Math.PI / 4 },
      { x: 21.0, z: 2.5, w: 2.0, d: 2.0, kind: 'cover', rotY: -0.2 },
    ],
    elevated: [
      { x: -24.5, z: -12.0, w: 11.0, d: 4.5, topY: 1.4, label: 'A DROP / DISH', stairDir: 'east' },
      { x: 24.5, z: -12.0, w: 11.0, d: 4.5, topY: 1.4, label: 'B TOWER / ARCADE', stairDir: 'west' },
    ],
    sites: [
      { id: 'A', name: 'A サイト', x: -25.5, z: -2.0, w: 14.0, d: 13.0, radius: 7.2 },
      { id: 'B', name: 'B サイト', x: 25.5, z: -2.0, w: 14.0, d: 13.0, radius: 7.2 },
    ],
    barriers: [
      { id: 'bar_frc_sa', x: -25.5, z: 16.5, w: 21, d: 0.25 },
      { id: 'bar_frc_sb', x: 25.5, z: 16.5, w: 21, d: 0.25 },
      { id: 'bar_frc_na', x: -25.5, z: -20.5, w: 21, d: 0.25 },
      { id: 'bar_frc_nb', x: 25.5, z: -20.5, w: 21, d: 0.25 },
      { id: 'bar_frc_da', x: -14.5, z: 0, w: 0.25, d: 20 },
      { id: 'bar_frc_db', x: 14.5, z: 0, w: 0.25, d: 20 },
    ],
    callouts: [
      { x: 0, z: 28.0, label: 'ATK BRIDGE', labelJa: 'アタッカーズ・ブリッジ (南)' },
      { x: 0, z: -27.0, label: 'ATK NORTH', labelJa: 'アタッカーズ・ノース (北)' },
      { x: 0, z: 0, label: 'DEF SPAWN', labelJa: 'ディフェンダーズスポーン (中央)' },
      { x: -25.5, z: 7.5, label: 'A HALL / SANDS', labelJa: 'A ホール / サンズ' },
      { x: -24.5, z: -12.0, label: 'A DISH / DROP', labelJa: 'A ディッシュ / ドロップ' },
      { x: 25.5, z: 7.5, label: 'B TREE / MAIN', labelJa: 'B ツリー / メイン' },
      { x: 24.5, z: -12.0, label: 'B ARCADE / TOWER', labelJa: 'B アーケード / タワー' },
    ],
    attackerSpawns: [
      { x: -4.5, y: 0, z: 29.0 },
      { x: 0, y: 0, z: 29.5 },
      { x: 4.5, y: 0, z: 29.0 },
    ],
    defenderSpawns: [
      { x: -4.0, y: 0, z: 0 },
      { x: 0, y: 0, z: 0 },
      { x: 4.0, y: 0, z: 0 },
    ],
    deathmatchSpawns: [
      { x: -33.5, y: 0, z: 20.0 },
      { x: 33.5, y: 0, z: 20.0 },
      { x: -33.5, y: 0, z: -21.0 },
      { x: 33.5, y: 0, z: -21.0 },
      { x: -18.5, y: 0, z: -2.0 },
      { x: 18.5, y: 0, z: -2.0 },
      { x: -9.5, y: 0, z: 27.5 },
      { x: 0, y: 0, z: -27.0 },
    ],
    waypoints: [
      { id: 'att_spawn', x: 0, z: 29.0, neighbors: ['att_a', 'att_b'], tag: 'spawnA' },
      { id: 'att_a', x: -25.5, z: 22.0, neighbors: ['att_spawn', 'a_main', 'a_sands_s'] },
      { id: 'a_main', x: -21.5, z: 7.5, neighbors: ['att_a', 'a_site'] },
      { id: 'a_sands_s', x: -23.5, z: 12.5, neighbors: ['att_a', 'a_site'] },
      { id: 'a_sands_n', x: -23.5, z: -17.5, neighbors: ['a_site', 'a_north_pinch'] },
      { id: 'a_north_pinch', x: -24.5, z: -24.0, neighbors: ['a_sands_n', 'att_north'] },
      { id: 'att_north', x: 0, z: -27.0, neighbors: ['a_north_pinch', 'b_north_pinch'] },
      { id: 'a_site', x: -21.5, z: -3.5, neighbors: ['a_main', 'a_sands_s', 'a_sands_n', 'a_link'], tag: 'siteA' },
      { id: 'a_link', x: -14.5, z: 0, neighbors: ['a_site', 'def_spawn'] },
      { id: 'att_b', x: 25.5, z: 22.0, neighbors: ['att_spawn', 'b_main', 'b_arcade_s'] },
      { id: 'b_main', x: 24.5, z: 7.5, neighbors: ['att_b', 'b_site_e'] },
      { id: 'b_arcade_s', x: 24.5, z: 12.5, neighbors: ['att_b', 'b_site_e'] },
      { id: 'b_site_e', x: 24.5, z: 0.5, neighbors: ['b_main', 'b_arcade_s', 'b_site'] },
      { id: 'b_arcade_n', x: 23.5, z: -17.5, neighbors: ['b_site', 'b_north_pinch'] },
      { id: 'b_north_pinch', x: 24.5, z: -24.0, neighbors: ['b_arcade_n', 'att_north'] },
      { id: 'b_site', x: 21.5, z: -3.5, neighbors: ['b_site_e', 'b_arcade_n', 'b_link'], tag: 'siteB' },
      { id: 'b_link', x: 14.5, z: 0, neighbors: ['b_site', 'def_spawn'] },
      { id: 'def_spawn', x: 0, z: 0, neighbors: ['a_link', 'b_link'], tag: 'spawnD' },
    ],
  },

  // 8. PEARL — Underwater Lisbon Geo-Dome: Twisty A Restaurant/Art, Mid Plaza & Ultra-Long Straight B Ramp
  pearl: {
    id: 'pearl',
    codename: 'PEARL',
    nameJa: 'パール',
    coordinates: "38°42'ED\"N8 9°08'XS\"W8",
    tacticalDescription: 'A/B サイト · 水中ジオドーム＆長距離Bランプ',
    descriptionJa:
      'オメガアースの深海ジオドーム都市。複雑に繋がるミッド・アート／プラザと、圧倒的な長射線を持つBロングランプが特徴。',
    splashUrl: 'https://media.valorant-api.com/maps/fd267378-4d1d-484f-ff52-77821ed10dc2/splash.png',
    radarIconUrl: 'https://media.valorant-api.com/maps/fd267378-4d1d-484f-ff52-77821ed10dc2/displayicon.png',
    listIconUrl: 'https://media.valorant-api.com/maps/fd267378-4d1d-484f-ff52-77821ed10dc2/listviewicon.png',
    theme: {
      skyHex: 0x0e4f6e,
      fogHex: 0x0c4a6e,
      fogDensity: 0.0088,
      outerGroundHex: 0x082f49,
      floorHex: 0xb0bac4,
      wallHex: 0xc8d2dc,
      trimHex: 0x38bdf8,
      elevatedHex: 0x9aa6b2,
      skylineHex: 0x075985,
      accentHex: 0x38bdf8,
      ambientHex: 0xbae6fd,
      sunHex: 0xe0f2fe,
      propTheme: 'underwater',
    },
    floorPolygon: [
      { x: -18, z: 31.5 },
      { x: -37.5, z: 18 },
      { x: -37.5, z: -15 },
      { x: -24, z: -22 },
      { x: -16, z: -31.5 },
      { x: 18, z: -31.5 },
      { x: 26, z: -20 },
      { x: 37.5, z: -15 },
      { x: 37.5, z: 24 },
      { x: 20, z: 31.5 },
    ],
    // Multi-pocket underwater Lisbon city blocks separating A Restaurant, Mid Plaza/Art, and long straight B Ramp
    floorHoles: [
      [
        { x: -20.5, z: 4.5 },
        { x: -13.5, z: 4.5 },
        { x: -13.5, z: 15.5 },
        { x: -20.5, z: 15.5 },
      ],
      [
        { x: -13.0, z: -15.5 },
        { x: -6.0, z: -15.5 },
        { x: -6.0, z: -6.0 },
        { x: -13.0, z: -6.0 },
      ],
      [
        { x: 10.0, z: -1.5 },
        { x: 17.5, z: -1.5 },
        { x: 17.5, z: 14.5 },
        { x: 10.0, z: 14.5 },
      ],
    ],
    rects: [
      // Mid Shops Fountain / Plaza Planter
      { x: 0, z: 1.5, w: 4.5, d: 4.5, kind: 'solid', color: 0x0284c7, rotY: 0.42 },
      // A Main Restaurant & Secret / Art Chokes
      { x: -28.0, z: 2.5, w: 7.5, d: 2.0, kind: 'wall', rotY: -0.22 },
      { x: -26.5, z: -18.5, w: 12.0, d: 2.0, kind: 'wall' },
      // B Link / Doors / Screen dividers
      { x: 14.5, z: -12.0, w: 2.2, d: 10.0, kind: 'wall' },
      { x: 21.5, z: 3.0, w: 6.5, d: 2.0, kind: 'wall', rotY: 0.16 },
      { x: 29.0, z: -18.0, w: 12.0, d: 2.0, kind: 'wall' },
      // A Dugout & B Pillars Covers
      { x: -26.0, z: -5.5, w: 2.4, d: 2.4, kind: 'cover', rotY: 0.3 },
      { x: -20.5, z: -8.5, w: 1.8, d: 1.8, kind: 'cover' },
      { x: 26.0, z: -6.5, w: 3.2, d: 2.4, kind: 'cover', rotY: -0.24 },
      { x: 32.5, z: -4.0, w: 1.8, d: 2.8, kind: 'wood' },
    ],
    elevated: [
      { x: -24.5, z: -15.5, w: 9.0, d: 4.0, topY: 1.2, label: 'A SECRET', stairDir: 'east' },
      { x: 30.5, z: 12.0, w: 7.5, d: 8.5, topY: 1.1, label: 'B RAMP', stairDir: 'south' },
    ],
    sites: [
      { id: 'A', name: 'A サイト', x: -26.0, z: -5.5, w: 14.0, d: 12.5, radius: 7.2 },
      { id: 'B', name: 'B サイト', x: 27.5, z: -5.5, w: 14.0, d: 12.5, radius: 7.2 },
    ],
    barriers: [
      { id: 'bar_prl_a', x: -28.0, z: 13.0, w: 16, d: 0.25 },
      { id: 'bar_prl_m', x: -1.5, z: 13.0, w: 22, d: 0.25 },
      { id: 'bar_prl_b', x: 27.5, z: 13.0, w: 19, d: 0.25 },
      { id: 'bar_prl_da', x: -26.0, z: 0, w: 18, d: 0.25 },
      { id: 'bar_prl_dm', x: 0, z: -5.0, w: 12, d: 0.25 },
      { id: 'bar_prl_db', x: 27.5, z: 0, w: 19, d: 0.25 },
    ],
    callouts: [
      { x: 0, z: 28.0, label: 'ATK SPAWN', labelJa: 'アタッカーズスポーン' },
      { x: 0, z: -28.0, label: 'DEF SPAWN', labelJa: 'ディフェンダーズスポーン' },
      { x: -28.0, z: 8.0, label: 'A MAIN', labelJa: 'A メイン / レストラン' },
      { x: 0, z: 1.5, label: 'MID PLAZA', labelJa: 'ミッド プラザ / アート' },
      { x: 30.5, z: 12.0, label: 'B RAMP', labelJa: 'B ランプ / ロング' },
    ],
    attackerSpawns: STD_ATT_SPAWNS,
    defenderSpawns: STD_DEF_SPAWNS,
    deathmatchSpawns: [
      { x: -27.5, y: 0, z: 17.5 },
      { x: 25.5, y: 0, z: 18.0 },
      { x: -26.0, y: 0, z: -10.5 },
      { x: 24.5, y: 0, z: -12.0 },
      { x: -1.5, y: 0, z: -18.5 },
      { x: 4.5, y: 0, z: 17.5 },
      { x: -32.5, y: 0, z: 6.0 },
      { x: 31.5, y: 0, z: 2.0 },
    ],
    waypoints: [
      { id: 'att_spawn', x: 0, z: 27.5, neighbors: ['att_a', 'att_mid', 'att_b'], tag: 'spawnA' },
      { id: 'att_a', x: -27.5, z: 19.0, neighbors: ['att_spawn', 'a_main'] },
      { id: 'a_main', x: -29.0, z: 7.0, neighbors: ['att_a', 'a_art_door'] },
      { id: 'a_art_door', x: -22.5, z: 3.5, neighbors: ['a_main', 'a_site'] },
      { id: 'a_site', x: -23.0, z: -4.5, neighbors: ['a_art_door', 'a_secret'], tag: 'siteA' },
      { id: 'a_secret', x: -24.5, z: -13.5, neighbors: ['a_site', 'a_ct'] },
      { id: 'a_ct', x: -16.5, z: -18.5, neighbors: ['a_secret', 'def_spawn', 'mid_top'] },
      { id: 'att_mid', x: 0, z: 17.0, neighbors: ['att_spawn', 'mid_l', 'mid_r'], tag: 'mid' },
      { id: 'mid_l', x: -4.2, z: 1.5, neighbors: ['att_mid', 'mid_top'] },
      { id: 'mid_r', x: 6.5, z: 1.5, neighbors: ['att_mid', 'mid_top'] },
      { id: 'mid_top', x: 1.5, z: -18.5, neighbors: ['mid_l', 'mid_r', 'a_ct', 'b_ct', 'def_spawn'] },
      { id: 'att_b', x: 25.5, z: 18.5, neighbors: ['att_spawn', 'b_main'] },
      { id: 'b_main', x: 24.5, z: 7.0, neighbors: ['att_b', 'b_site'] },
      { id: 'b_site', x: 29.5, z: -9.5, neighbors: ['b_main', 'b_ct'], tag: 'siteB' },
      { id: 'b_ct', x: 18.5, z: -18.5, neighbors: ['b_site', 'def_spawn', 'mid_top'] },
      { id: 'def_spawn', x: 0, z: -27.5, neighbors: ['a_ct', 'mid_top', 'b_ct'], tag: 'spawnD' },
    ],
  },

  // 9. LOTUS — Ancient Indian 3-Site Temple (A Rubble/Tree, Sunken B Pillars, Curved C Mound/Waterfall)
  lotus: {
    id: 'lotus',
    codename: 'LOTUS',
    nameJa: 'ロータス',
    coordinates: "14°07'AD\"N8 74°53'XY\"E8",
    tacticalDescription: 'A/B/C 3サイト · 回転扉＆古代寺院遺跡',
    descriptionJa:
      'インドの山中に封印されていた古代寺院。3サイト構成に加え、AツリーやB・Cの石柱回廊が迅速なローテーションを生む。',
    splashUrl: 'https://media.valorant-api.com/maps/2fe4ed3a-450a-948b-6d6b-e89a78e360a9/splash.png',
    radarIconUrl: 'https://media.valorant-api.com/maps/2fe4ed3a-450a-948b-6d6b-e89a78e360a9/displayicon.png',
    listIconUrl: 'https://media.valorant-api.com/maps/2fe4ed3a-450a-948b-6d6b-e89a78e360a9/listviewicon.png',
    theme: {
      skyHex: 0xd9f99d,
      fogHex: 0xbef264,
      fogDensity: 0.0078,
      outerGroundHex: 0x365314,
      floorHex: 0xd6d3d1,
      wallHex: 0xa8a29e,
      trimHex: 0xea580c,
      elevatedHex: 0x78716c,
      skylineHex: 0x3f6212,
      accentHex: 0xa3e635,
      ambientHex: 0xecfccb,
      sunHex: 0xfef08a,
      propTheme: 'jungle',
    },
    floorPolygon: [
      { x: -16, z: 31.5 },
      { x: -37.5, z: 22 },
      { x: -37.5, z: -18 },
      { x: -24, z: -22 },
      { x: -15, z: -31.5 },
      { x: 15, z: -31.5 },
      { x: 24, z: -22 },
      { x: 37.5, z: -15 },
      { x: 37.5, z: 20 },
      { x: 22, z: 31.5 },
    ],
    // Stepped Rotating-Door Temple Architecture Holes dividing A Rubble, B Pillars & C Mound
    floorHoles: [
      [
        { x: -19.5, z: 1.5 },
        { x: -11.5, z: 1.5 },
        { x: -11.5, z: 13.5 },
        { x: -19.5, z: 13.5 },
      ],
      [
        { x: 11.5, z: 1.5 },
        { x: 19.5, z: 1.5 },
        { x: 19.5, z: 13.5 },
        { x: 11.5, z: 13.5 },
      ],
    ],
    rects: [
      { x: -31.5, z: 2.0, w: 8.5, d: 2.0, kind: 'wall', rotY: -0.18 },
      { x: -9.0, z: -9.5, w: 2.0, d: 9.0, kind: 'wall', rotY: 0.14 },
      { x: 9.0, z: -9.5, w: 2.0, d: 9.0, kind: 'wall', rotY: -0.14 },
      { x: 0, z: -14.0, w: 7.0, d: 2.0, kind: 'wall' },
      { x: 31.5, z: 2.0, w: 8.5, d: 2.0, kind: 'wall', rotY: 0.18 },
      // Rotating Door Pillars (Iconic Lotus Stone Turntables)
      { x: -17.0, z: -4.0, w: 2.6, d: 2.6, kind: 'solid', color: 0xea580c, rotY: 0.45 },
      { x: -27.5, z: -6.5, w: 2.2, d: 2.2, kind: 'cover', rotY: -0.25 },
      { x: 0, z: -6.0, w: 2.5, d: 2.5, kind: 'cover', rotY: Math.PI / 4 },
      { x: 27.5, z: -7.0, w: 2.4, d: 2.4, kind: 'cover', rotY: 0.3 },
      { x: 18.0, z: -3.5, w: 2.6, d: 2.6, kind: 'solid', color: 0xea580c, rotY: -0.45 },
    ],
    elevated: [
      { x: -26.5, z: -15.5, w: 12.0, d: 4.5, topY: 1.35, label: 'A STAIRS', stairDir: 'east' },
      { x: 27.0, z: -15.5, w: 11.0, d: 4.5, topY: 1.35, label: 'C WATERFALL', stairDir: 'west' },
    ],
    sites: [
      { id: 'A', name: 'A サイト', x: -26.5, z: -6.5, w: 12.5, d: 12.0, radius: 6.8 },
      { id: 'B', name: 'B サイト', x: 0, z: -6.0, w: 12.5, d: 11.0, radius: 6.8 },
      { id: 'C', name: 'C サイト', x: 27.0, z: -7.0, w: 12.5, d: 12.0, radius: 6.8 },
    ],
    barriers: [
      { id: 'bar_lot_a', x: -28.0, z: 12.5, w: 17, d: 0.25 },
      { id: 'bar_lot_b', x: 0, z: 12.5, w: 21, d: 0.25 },
      { id: 'bar_lot_c', x: 28.0, z: 12.5, w: 17, d: 0.25 },
      { id: 'bar_lot_da', x: -26.5, z: -1.5, w: 16, d: 0.25 },
      { id: 'bar_lot_db', x: 0, z: 0, w: 18, d: 0.25 },
      { id: 'bar_lot_dc', x: 27.0, z: -1.5, w: 18, d: 0.25 },
    ],
    callouts: [
      { x: 0, z: 27.5, label: 'ATK SPAWN', labelJa: 'アタッカーズスポーン' },
      { x: 0, z: -27.5, label: 'DEF SPAWN', labelJa: 'ディフェンダーズスポーン' },
      { x: -26.5, z: 8.0, label: 'A RUBBLE', labelJa: 'A ラブル' },
      { x: 0, z: 5.5, label: 'PILLARS', labelJa: 'B ピラー / ミッド' },
      { x: 27.0, z: 8.0, label: 'C MOUND', labelJa: 'C マウンド' },
    ],
    hasTreeMarker: { x: -19.0, z: -9.5 },
    attackerSpawns: STD_ATT_SPAWNS,
    defenderSpawns: STD_DEF_SPAWNS,
    deathmatchSpawns: [
      { x: -32.5, y: 0, z: -6.0 },
      { x: 32.5, y: 0, z: -6.0 },
      { x: -25.5, y: 0, z: 15.5 },
      { x: 25.5, y: 0, z: 15.5 },
      { x: -5.5, y: 0, z: -18.0 },
      { x: 5.5, y: 0, z: 16.5 },
      { x: -22.5, y: 0, z: 2.0 },
      { x: 22.5, y: 0, z: 2.0 },
    ],
    waypoints: [
      { id: 'att_spawn', x: 0, z: 28.0, neighbors: ['att_a', 'att_mid', 'att_c'], tag: 'spawnA' },
      { id: 'att_a', x: -26.0, z: 20.5, neighbors: ['att_spawn', 'a_main', 'att_mid'] },
      { id: 'a_main', x: -24.5, z: 7.0, neighbors: ['att_a', 'a_rubble_n'] },
      { id: 'a_rubble_n', x: -24.5, z: -1.0, neighbors: ['a_main', 'a_short', 'a_site'] },
      { id: 'a_short', x: -15.5, z: -0.5, neighbors: ['a_rubble_n', 'mid_center'] },
      { id: 'a_site', x: -23.8, z: -8.5, neighbors: ['a_rubble_n', 'a_ct'], tag: 'siteA' },
      { id: 'a_ct', x: -16.5, z: -21.5, neighbors: ['a_site', 'def_spawn', 'b_back'] },
      { id: 'att_mid', x: 0, z: 16.5, neighbors: ['att_spawn', 'att_a', 'att_c', 'mid_center'], tag: 'mid' },
      { id: 'mid_center', x: 0, z: 5.5, neighbors: ['att_mid', 'a_short', 'b_site', 'c_garage'] },
      { id: 'b_site', x: 0, z: -3.2, neighbors: ['mid_center', 'b_w_ent', 'b_e_ent', 'c_garage'], tag: 'siteB' },
      { id: 'b_w_ent', x: -4.8, z: -4.5, neighbors: ['b_site', 'b_w'] },
      { id: 'b_w', x: -5.8, z: -14.5, neighbors: ['b_w_ent', 'b_back'] },
      { id: 'b_e_ent', x: 4.8, z: -4.5, neighbors: ['b_site', 'b_e'] },
      { id: 'b_e', x: 5.8, z: -14.5, neighbors: ['b_e_ent', 'b_back'] },
      { id: 'b_back', x: 0, z: -18.0, neighbors: ['b_w', 'b_e', 'a_ct', 'c_ct', 'def_spawn'] },
      { id: 'att_c', x: 26.0, z: 20.5, neighbors: ['att_spawn', 'att_mid', 'c_long'] },
      { id: 'c_garage', x: 15.5, z: 0.0, neighbors: ['mid_center', 'b_site', 'c_front'] },
      { id: 'c_front', x: 24.5, z: 0.0, neighbors: ['c_garage', 'c_long', 'c_site'] },
      { id: 'c_long', x: 25.0, z: 7.0, neighbors: ['att_c', 'c_front'] },
      { id: 'c_site', x: 23.8, z: -8.5, neighbors: ['c_front', 'c_ct'], tag: 'siteC' },
      { id: 'c_ct', x: 16.5, z: -21.5, neighbors: ['c_site', 'b_back', 'def_spawn'] },
      { id: 'def_spawn', x: 0, z: -27.5, neighbors: ['a_ct', 'b_back', 'c_ct'], tag: 'spawnD' },
    ],
  },

  // 10. SUNSET — LA Twilight Plaza + Far-West Protruding A Elbow Loop + B Market & B Boba
  sunset: {
    id: 'sunset',
    codename: 'SUNSET',
    nameJa: 'サンセット',
    coordinates: '34° 2′ C″ N, 118° 12′ YT″ W',
    tacticalDescription: 'A/B サイト · Aエルボー裏取り＆Bマーケット挟撃',
    descriptionJa:
      'ロサンゼルスの夕暮れの街並み。ミッド・コートヤードの奪い合いからBマーケット／Aエルボー外周ルートへ展開する。',
    splashUrl: 'https://media.valorant-api.com/maps/92584fbe-486a-b1b2-9faa-39b0f486b498/splash.png',
    radarIconUrl: 'https://media.valorant-api.com/maps/92584fbe-486a-b1b2-9faa-39b0f486b498/displayicon.png',
    listIconUrl: 'https://media.valorant-api.com/maps/92584fbe-486a-b1b2-9faa-39b0f486b498/listviewicon.png',
    theme: {
      skyHex: 0xfb923c,
      fogHex: 0xfdba74,
      fogDensity: 0.0078,
      outerGroundHex: 0x7c2d12,
      floorHex: 0xd6c3b3,
      wallHex: 0xf1d5c2,
      trimHex: 0xea580c,
      elevatedHex: 0xc2ab9a,
      skylineHex: 0x9a3412,
      accentHex: 0xf97316,
      ambientHex: 0xffedd5,
      sunHex: 0xfdba74,
      propTheme: 'sunsetPlaza',
    },
    // Protruding West A Elbow wing + stepped North-East B Boba corner
    floorPolygon: [
      { x: -20, z: 31.5 },
      { x: -37.5, z: 16 },
      { x: -37.5, z: -16 },
      { x: -22, z: -21 },
      { x: -16, z: -31.5 },
      { x: 20, z: -31.5 },
      { x: 28, z: -21 },
      { x: 37.5, z: -15 },
      { x: 37.5, z: 19 },
      { x: 22, z: 31.5 },
    ],
    floorHoles: [
      [
        { x: -33.0, z: -8.0 },
        { x: -30.0, z: -8.0 },
        { x: -30.0, z: 6.0 },
        { x: -33.0, z: 6.0 },
      ],
      [
        { x: -16.5, z: 2.0 },
        { x: -10.5, z: 2.0 },
        { x: -10.5, z: 14.5 },
        { x: -16.5, z: 14.5 },
      ],
      [
        { x: 10.5, z: 2.0 },
        { x: 16.5, z: 2.0 },
        { x: 16.5, z: 14.5 },
        { x: 10.5, z: 14.5 },
      ],
    ],
    rects: [
      { x: -12.5, z: -13.0, w: 2.0, d: 11.0, kind: 'wall' },
      { x: 12.5, z: -13.0, w: 2.0, d: 11.0, kind: 'wall' },
      { x: 0, z: -10.5, w: 4.5, d: 2.2, kind: 'wall', rotY: -0.22 },
      { x: 30.5, z: 2.5, w: 9.5, d: 2.0, kind: 'wall', rotY: 0.14 },
      { x: -23.0, z: -5.5, w: 2.4, d: 2.4, kind: 'cover', rotY: 0.25 },
      { x: -27.5, z: -9.5, w: 1.8, d: 2.4, kind: 'wood' },
      { x: 26.0, z: -5.5, w: 2.4, d: 2.4, kind: 'cover', rotY: -0.3 },
      { x: 20.5, z: -9.5, w: 2.0, d: 2.0, kind: 'cover' },
      { x: 0, z: 1.0, w: 1.8, d: 1.8, kind: 'cover', rotY: Math.PI / 4 },
    ],
    elevated: [
      { x: 26.5, z: -15.0, w: 10.0, d: 4.0, topY: 1.25, label: 'B BOBA', stairDir: 'west' },
    ],
    sites: [
      { id: 'A', name: 'A サイト', x: -24.5, z: -5.5, w: 11.5, d: 12.5, radius: 7.0 },
      { id: 'B', name: 'B サイト', x: 26.5, z: -5.5, w: 14.0, d: 12.5, radius: 7.2 },
    ],
    barriers: [
      { id: 'bar_sun_a', x: -24.5, z: 13.0, w: 16, d: 0.25 },
      { id: 'bar_sun_m', x: 0, z: 13.0, w: 19, d: 0.25 },
      { id: 'bar_sun_b', x: 25.5, z: 13.0, w: 17, d: 0.25 },
      { id: 'bar_sun_da', x: -24.0, z: 0.5, w: 14, d: 0.25 },
      { id: 'bar_sun_dm', x: 0, z: -6.5, w: 20, d: 0.25 },
      { id: 'bar_sun_db', x: 24.5, z: 0.5, w: 18, d: 0.25 },
    ],
    callouts: [
      { x: 0, z: 28.0, label: 'ATK SPAWN', labelJa: 'アタッカーズスポーン' },
      { x: 0, z: -28.0, label: 'DEF SPAWN', labelJa: 'ディフェンダーズスポーン' },
      { x: -35.2, z: -2.0, label: 'A ELBOW', labelJa: 'A エルボー' },
      { x: -22.5, z: 8.0, label: 'A MAIN', labelJa: 'A メイン / アリー' },
      { x: 0, z: 1.0, label: 'MID COURTYARD', labelJa: 'ミッド コートヤード' },
      { x: 16.5, z: -6.5, label: 'MARKET', labelJa: 'B マーケット' },
      { x: 26.5, z: -15.0, label: 'B BOBA', labelJa: 'B ボバ' },
    ],
    attackerSpawns: STD_ATT_SPAWNS,
    defenderSpawns: STD_DEF_SPAWNS,
    deathmatchSpawns: [
      { x: -35.2, y: 0, z: 5.0 },
      { x: 24.5, y: 0, z: -15.5 },
      { x: -24.5, y: 0, z: 18.0 },
      { x: 24.5, y: 0, z: 18.0 },
      { x: -5.5, y: 0, z: -18.0 },
      { x: 5.5, y: 0, z: 17.5 },
      { x: -24.5, y: 0, z: -12.0 },
      { x: 29.5, y: 0, z: -8.0 },
    ],
    waypoints: [
      { id: 'att_spawn', x: 0, z: 27.5, neighbors: ['att_a', 'att_mid', 'att_b'], tag: 'spawnA' },
      { id: 'att_a', x: -25.5, z: 18.0, neighbors: ['att_spawn', 'a_main', 'a_elbow_s'] },
      { id: 'a_main', x: -21.0, z: 6.0, neighbors: ['att_a', 'a_site_front'] },
      { id: 'a_elbow_s', x: -35.2, z: 10.5, neighbors: ['att_a', 'a_elbow'] },
      { id: 'a_elbow', x: -35.2, z: -2.0, neighbors: ['a_elbow_s', 'a_elbow_n'] },
      { id: 'a_elbow_n', x: -34.5, z: -10.5, neighbors: ['a_elbow', 'a_site'] },
      { id: 'a_site_front', x: -20.0, z: -2.0, neighbors: ['a_main', 'a_site_e'] },
      { id: 'a_site_e', x: -19.5, z: -10.5, neighbors: ['a_site_front', 'a_site'] },
      { id: 'a_site', x: -25.5, z: -11.5, neighbors: ['a_site_e', 'a_elbow_n', 'a_ct'], tag: 'siteA' },
      { id: 'a_ct', x: -16.5, z: -20.5, neighbors: ['a_site', 'def_spawn', 'mid_top'] },
      { id: 'att_mid', x: 0, z: 16.5, neighbors: ['att_spawn', 'mid_c'], tag: 'mid' },
      { id: 'mid_c', x: 4.5, z: 1.0, neighbors: ['att_mid', 'mid_n'] },
      { id: 'mid_n', x: 4.5, z: -11.5, neighbors: ['mid_c', 'mid_top'] },
      { id: 'mid_top', x: 0, z: -21.0, neighbors: ['mid_n', 'a_ct', 'b_ct', 'def_spawn'] },
      { id: 'att_b', x: 25.5, z: 18.0, neighbors: ['att_spawn', 'b_main'] },
      { id: 'b_main', x: 21.5, z: 6.0, neighbors: ['att_b', 'b_site_w'] },
      { id: 'b_site_w', x: 21.5, z: -4.5, neighbors: ['b_main', 'b_site_n'] },
      { id: 'b_site_n', x: 24.5, z: -11.5, neighbors: ['b_site_w', 'b_site'] },
      { id: 'b_site', x: 29.0, z: -8.5, neighbors: ['b_site_n', 'b_ct'], tag: 'siteB' },
      { id: 'b_ct', x: 16.5, z: -20.5, neighbors: ['b_site', 'def_spawn', 'mid_top'] },
      { id: 'def_spawn', x: 0, z: -27.5, neighbors: ['a_ct', 'mid_top', 'b_ct'], tag: 'spawnD' },
    ],
  },

  // 11. ABYSS — Subterranean Cliff Islands & Suspended Bridges! Carved Abyssal Chasms with Void Dropoffs
  abyss: {
    id: 'abyss',
    codename: 'ABYSS',
    nameJa: 'アビス',
    coordinates: "70° 50' AJ\" N, 9° 00' VX\" W",
    tacticalDescription: 'A/B サイト · 奈落ドロップオフ（落下死ギミック有）',
    descriptionJa:
      '北欧ヤンマイエン島の地底に築かれた秘密アジト。左右の崖と中央に「奈落（アビス）」があり、足を踏み外すと即死するスリリングな構造。',
    splashUrl: 'https://media.valorant-api.com/maps/224b0a95-48b9-f703-1bd8-67aca101a61f/splash.png',
    radarIconUrl: 'https://media.valorant-api.com/maps/224b0a95-48b9-f703-1bd8-67aca101a61f/displayicon.png',
    listIconUrl: 'https://media.valorant-api.com/maps/224b0a95-48b9-f703-1bd8-67aca101a61f/listviewicon.png',
    theme: {
      skyHex: 0x1e293b,
      fogHex: 0x172536,
      fogDensity: 0.0095,
      outerGroundHex: 0x090d16,
      floorHex: 0x475569,
      wallHex: 0x334155,
      trimHex: 0xa855f7,
      elevatedHex: 0x52637a,
      skylineHex: 0x0f172a,
      accentHex: 0xa855f7,
      ambientHex: 0x94a3b8,
      sunHex: 0xcbd5e1,
      propTheme: 'abyssal',
    },
    // Jagged cliff-island silhouette with pinched cliff dropoffs beside A & B Sites
    floorPolygon: [
      { x: -18, z: 31.5 },
      { x: -34, z: 21 },
      { x: -37.5, z: 4 },
      { x: -37.5, z: -15 },
      { x: -20, z: -31.5 },
      { x: 20, z: -31.5 },
      { x: 37.5, z: -15 },
      { x: 37.5, z: 4 },
      { x: 34, z: 21 },
      { x: 18, z: 31.5 },
    ],
    // Giant Void Holes flanking the suspended Mid Catwalk Bridge (and inside A/B cliff dropoffs)
    floorHoles: [
      [
        { x: -14.0, z: -9.5 },
        { x: -4.2, z: -9.5 },
        { x: -4.2, z: 10.5 },
        { x: -14.0, z: 10.5 },
      ],
      [
        { x: 4.2, z: -9.5 },
        { x: 14.0, z: -9.5 },
        { x: 14.0, z: 10.5 },
        { x: 4.2, z: 10.5 },
      ],
    ],
    chasmZones: [
      { id: 'chasm_west', x: -35.0, z: -5.5, w: 5.0, d: 13.0, label: 'A ABYSS CHASM' },
      { id: 'chasm_east', x: 35.0, z: -5.5, w: 5.0, d: 13.0, label: 'B ABYSS CHASM' },
      { id: 'chasm_mid_l', x: -9.1, z: 0.5, w: 9.8, d: 20.0, label: 'MID CHASM W' },
      { id: 'chasm_mid_r', x: 9.1, z: 0.5, w: 9.8, d: 20.0, label: 'MID CHASM E' },
    ],
    rects: [
      // Mid-to-Defender Stone Buttresses & Catwalk Bridge Cover
      { x: -13.0, z: -14.5, w: 2.2, d: 10.0, kind: 'wall' },
      { x: 13.0, z: -14.5, w: 2.2, d: 10.0, kind: 'wall' },
      { x: -2.0, z: -2.0, w: 1.5, d: 2.6, kind: 'cover', rotY: 0.2 },
      { x: 2.0, z: 2.0, w: 1.5, d: 2.6, kind: 'cover', rotY: 0.2 },
      // A Site & B Site Island Covers
      { x: -24.5, z: -6.0, w: 2.4, d: 2.4, kind: 'cover', rotY: Math.PI / 4 },
      { x: 25.5, z: -6.0, w: 2.6, d: 2.6, kind: 'cover', rotY: Math.PI / 4 },
      { x: -29.0, z: -12.0, w: 2.0, d: 2.0, kind: 'wood' },
      { x: 29.0, z: -12.0, w: 2.0, d: 2.0, kind: 'wood' },
    ],
    elevated: [
      { x: -24.5, z: -16.0, w: 11.0, d: 4.0, topY: 1.5, label: 'A TOWER', stairDir: 'east' },
      { x: 24.5, z: -16.0, w: 11.0, d: 4.0, topY: 1.5, label: 'B TOWER', stairDir: 'west' },
    ],
    sites: [
      { id: 'A', name: 'A サイト', x: -25.0, z: -5.5, w: 13.0, d: 12.5, radius: 7.0 },
      { id: 'B', name: 'B サイト', x: 25.0, z: -5.5, w: 13.0, d: 12.5, radius: 7.0 },
    ],
    barriers: [
      { id: 'bar_aby_a', x: -25.0, z: 13.0, w: 18, d: 0.25 },
      { id: 'bar_aby_m', x: 0, z: 13.0, w: 20, d: 0.25 },
      { id: 'bar_aby_b', x: 25.0, z: 13.0, w: 18, d: 0.25 },
      { id: 'bar_aby_da', x: -25.0, z: 0.5, w: 18, d: 0.25 },
      { id: 'bar_aby_dm', x: 0, z: -7.5, w: 8.5, d: 0.25 },
      { id: 'bar_aby_db', x: 25.0, z: 0.5, w: 18, d: 0.25 },
    ],
    callouts: [
      { x: 0, z: 28.0, label: 'ATK SPAWN', labelJa: 'アタッカーズスポーン' },
      { x: 0, z: -28.0, label: 'DEF SPAWN', labelJa: 'ディフェンダーズスポーン' },
      { x: -24.5, z: 8.0, label: 'A BRIDGE', labelJa: 'A ブリッジ' },
      { x: 0, z: 0, label: 'MID CATWALK', labelJa: 'ミッド キャットブリッジ (奈落注意)' },
      { x: 25.0, z: 8.0, label: 'B DANGER', labelJa: 'B デンジャー' },
    ],
    attackerSpawns: STD_ATT_SPAWNS,
    defenderSpawns: STD_DEF_SPAWNS,
    deathmatchSpawns: [
      { x: -25.5, y: 0, z: 7.0 },
      { x: 25.5, y: 0, z: 7.0 },
      { x: -24.5, y: 0, z: 18.0 },
      { x: 24.5, y: 0, z: 18.0 },
      { x: -5.5, y: 0, z: -18.0 },
      { x: 5.5, y: 0, z: 17.5 },
      { x: -21.0, y: 0, z: -8.0 },
      { x: 21.0, y: 0, z: -8.0 },
    ],
    waypoints: [
      { id: 'att_spawn', x: 0, z: 27.5, neighbors: ['att_a', 'att_mid', 'att_b'], tag: 'spawnA' },
      { id: 'att_a', x: -24.5, z: 18.0, neighbors: ['att_spawn', 'a_main'] },
      { id: 'a_main', x: -22.5, z: 6.0, neighbors: ['att_a', 'a_site'] },
      { id: 'a_site', x: -27.5, z: -8.5, neighbors: ['a_main', 'a_ct'], tag: 'siteA' },
      { id: 'a_ct', x: -16.5, z: -21.0, neighbors: ['a_site', 'def_spawn', 'mid_top'] },
      { id: 'att_mid', x: 0, z: 16.5, neighbors: ['att_spawn', 'mid_bridge'], tag: 'mid' },
      { id: 'mid_bridge', x: 0, z: 0, neighbors: ['att_mid', 'mid_top'] },
      { id: 'mid_top', x: 0, z: -21.0, neighbors: ['mid_bridge', 'a_ct', 'b_ct', 'def_spawn'] },
      { id: 'att_b', x: 24.5, z: 18.0, neighbors: ['att_spawn', 'b_main'] },
      { id: 'b_main', x: 22.5, z: 6.0, neighbors: ['att_b', 'b_site'] },
      { id: 'b_site', x: 28.5, z: -8.5, neighbors: ['b_main', 'b_ct'], tag: 'siteB' },
      { id: 'b_ct', x: 16.5, z: -21.0, neighbors: ['b_site', 'def_spawn', 'mid_top'] },
      { id: 'def_spawn', x: 0, z: -27.5, neighbors: ['a_ct', 'mid_top', 'b_ct'], tag: 'spawnD' },
    ],
  },

  // 12. CORRODE — Normandy Medieval Castle & Salt Mine Bastion (Castellated Silhouette + Central Diamond Keep)
  corrode: {
    id: 'corrode',
    codename: 'CORRODE',
    nameJa: 'カロード',
    coordinates: "48° 38' FH\" N8, 1° 33' YV\" W8",
    tacticalDescription: 'A/B サイト · ノルマンディー古城要塞＆塩鉱',
    descriptionJa:
      'フランス・ノルマンディーの古城とラディアナイト塩鉱が融合した要塞。重厚な中央バスティオンと左右の多層回廊が交差する。',
    splashUrl: 'https://media.valorant-api.com/maps/1c18ab1f-420d-0d8b-71d0-77ad3c439115/splash.png',
    radarIconUrl: 'https://media.valorant-api.com/maps/1c18ab1f-420d-0d8b-71d0-77ad3c439115/displayicon.png',
    listIconUrl: 'https://media.valorant-api.com/maps/1c18ab1f-420d-0d8b-71d0-77ad3c439115/listviewicon.png',
    theme: {
      skyHex: 0x94a3b8,
      fogHex: 0x9fb0c4,
      fogDensity: 0.0082,
      outerGroundHex: 0x475569,
      floorHex: 0xa8a29e,
      wallHex: 0x78716c,
      trimHex: 0x0d9488,
      elevatedHex: 0x8c857e,
      skylineHex: 0x44403c,
      accentHex: 0x2dd4bf,
      ambientHex: 0xd6d3d1,
      sunHex: 0xfef3c7,
      propTheme: 'citadel',
    },
    // Stepped Normandy Castle Ramparts Silhouette
    floorPolygon: [
      { x: -18, z: 31.5 },
      { x: -29, z: 24 },
      { x: -37.5, z: 12 },
      { x: -37.5, z: -12 },
      { x: -28, z: -22 },
      { x: -16, z: -31.5 },
      { x: 16, z: -31.5 },
      { x: 28, z: -22 },
      { x: 37.5, z: -12 },
      { x: 37.5, z: 12 },
      { x: 29, z: 24 },
      { x: 18, z: 31.5 },
    ],
    // Inner Keep Cloister Cutouts flanking the Diamond Bastion
    floorHoles: [
      [
        { x: -16.5, z: 1.5 },
        { x: -10.5, z: 1.5 },
        { x: -10.5, z: 14.5 },
        { x: -16.5, z: 14.5 },
      ],
      [
        { x: 10.5, z: 1.5 },
        { x: 16.5, z: 1.5 },
        { x: 16.5, z: 14.5 },
        { x: 10.5, z: 14.5 },
      ],
    ],
    rects: [
      { x: -13.0, z: -13.5, w: 2.4, d: 12.0, kind: 'wall' },
      { x: 13.0, z: -13.5, w: 2.4, d: 12.0, kind: 'wall' },
      // Central Diamond Bastion Fortress
      { x: 0, z: -3.0, w: 5.5, d: 3.5, kind: 'solid', rotY: 0.48 },
      { x: -29.0, z: 2.0, w: 9.5, d: 2.0, kind: 'wall', rotY: -0.15 },
      { x: 29.0, z: 2.0, w: 9.5, d: 2.0, kind: 'wall', rotY: 0.15 },
      { x: -25.0, z: -6.0, w: 2.6, d: 2.6, kind: 'cover', rotY: -0.25 },
      { x: 25.5, z: -6.0, w: 2.6, d: 2.6, kind: 'cover', rotY: 0.25 },
      { x: -19.5, z: -2.0, w: 1.6, d: 2.4, kind: 'wood' },
      { x: 19.5, z: -2.0, w: 1.6, d: 2.4, kind: 'wood' },
    ],
    elevated: [
      { x: -26.5, z: -15.5, w: 13.0, d: 4.5, topY: 1.4, label: 'A KEEP', stairDir: 'east' },
      { x: 26.5, z: -15.5, w: 13.0, d: 4.5, topY: 1.4, label: 'B QUARRY', stairDir: 'west' },
    ],
    sites: [
      { id: 'A', name: 'A サイト', x: -25.5, z: -5.5, w: 14.0, d: 12.5, radius: 7.2 },
      { id: 'B', name: 'B サイト', x: 26.0, z: -5.5, w: 14.0, d: 12.5, radius: 7.2 },
    ],
    barriers: [
      { id: 'bar_cor_a', x: -25.5, z: 13.0, w: 19, d: 0.25 },
      { id: 'bar_cor_m', x: 0, z: 13.0, w: 20, d: 0.25 },
      { id: 'bar_cor_b', x: 25.5, z: 13.0, w: 19, d: 0.25 },
      { id: 'bar_cor_da', x: -25.0, z: 0.5, w: 20, d: 0.25 },
      { id: 'bar_cor_dm', x: 0, z: -8.0, w: 22, d: 0.25 },
      { id: 'bar_cor_db', x: 25.0, z: 0.5, w: 20, d: 0.25 },
    ],
    callouts: [
      { x: 0, z: 28.0, label: 'ATK SPAWN', labelJa: 'アタッカーズスポーン' },
      { x: 0, z: -28.0, label: 'DEF SPAWN', labelJa: 'ディフェンダーズスポーン' },
      { x: -24.0, z: 7.5, label: 'A GATE', labelJa: 'A ゲート' },
      { x: 0, z: -3.0, label: 'BASTION', labelJa: 'ミッド バスティオン' },
      { x: 24.5, z: 7.5, label: 'B MINE', labelJa: 'B 塩鉱' },
    ],
    attackerSpawns: STD_ATT_SPAWNS,
    defenderSpawns: STD_DEF_SPAWNS,
    deathmatchSpawns: [
      { x: -32.5, y: 0, z: 7.0 },
      { x: 31.5, y: 0, z: -15.5 },
      { x: -24.5, y: 0, z: 16.0 },
      { x: 24.5, y: 0, z: 16.0 },
      { x: -5.5, y: 0, z: -18.0 },
      { x: 5.5, y: 0, z: 17.5 },
      { x: -25.0, y: 0, z: -8.0 },
      { x: 29.5, y: 0, z: -8.0 },
    ],
    waypoints: [
      { id: 'att_spawn', x: 0, z: 27.5, neighbors: ['att_a', 'att_mid', 'att_b'], tag: 'spawnA' },
      { id: 'att_a', x: -25.5, z: 17.5, neighbors: ['att_spawn', 'a_main'] },
      { id: 'a_main', x: -21.5, z: 6.0, neighbors: ['att_a', 'a_site_front'] },
      { id: 'a_site_front', x: -21.5, z: -5.5, neighbors: ['a_main', 'a_site_n'] },
      { id: 'a_site_n', x: -25.0, z: -11.5, neighbors: ['a_site_front', 'a_site'] },
      { id: 'a_site', x: -28.0, z: -8.5, neighbors: ['a_site_n', 'a_ct'], tag: 'siteA' },
      { id: 'a_ct', x: -16.5, z: -21.0, neighbors: ['a_site', 'def_spawn', 'mid_top'] },
      { id: 'att_mid', x: 0, z: 16.5, neighbors: ['att_spawn', 'mid_l', 'mid_r'], tag: 'mid' },
      { id: 'mid_l', x: -6.5, z: -3.0, neighbors: ['att_mid', 'mid_top'] },
      { id: 'mid_r', x: 6.5, z: -3.0, neighbors: ['att_mid', 'mid_top'] },
      { id: 'mid_top', x: 0, z: -21.0, neighbors: ['mid_l', 'mid_r', 'a_ct', 'b_ct', 'def_spawn'] },
      { id: 'att_b', x: 25.5, z: 17.5, neighbors: ['att_spawn', 'b_main'] },
      { id: 'b_main', x: 21.5, z: 6.0, neighbors: ['att_b', 'b_site_front'] },
      { id: 'b_site_front', x: 21.5, z: -5.5, neighbors: ['b_main', 'b_site_n'] },
      { id: 'b_site_n', x: 25.0, z: -11.5, neighbors: ['b_site_front', 'b_site'] },
      { id: 'b_site', x: 28.5, z: -8.5, neighbors: ['b_site_n', 'b_ct'], tag: 'siteB' },
      { id: 'b_ct', x: 16.5, z: -21.0, neighbors: ['b_site', 'def_spawn', 'mid_top'] },
      { id: 'def_spawn', x: 0, z: -27.5, neighbors: ['a_ct', 'mid_top', 'b_ct'], tag: 'spawnD' },
    ],
  },

  // 13. SUMMIT — Tapered Alpine Ridge Observatory (Broad South Base -> Narrowing Summit Crest)
  summit: {
    id: 'summit',
    codename: 'SUMMIT',
    nameJa: 'サミット',
    coordinates: "29° 18' FC\" N, 110° 25' ZQ\" E",
    tacticalDescription: 'A/B サイト · 高山レーダー観測基地＆ヘリパッド',
    descriptionJa:
      '雲海を見下ろす標高数千メートルの山岳観測施設。切り立った山頂に向かって窄まる形状と、Aヘリパッド・B格納庫の制圧戦が特徴。',
    splashUrl: 'https://media.valorant-api.com/maps/756da597-416b-c0f2-f47b-afbdf28670bc/splash.png',
    radarIconUrl: 'https://media.valorant-api.com/maps/756da597-416b-c0f2-f47b-afbdf28670bc/displayicon.png',
    listIconUrl: 'https://media.valorant-api.com/maps/756da597-416b-c0f2-f47b-afbdf28670bc/listviewicon.png',
    theme: {
      skyHex: 0xe0f2fe,
      fogHex: 0xdbeafe,
      fogDensity: 0.0072,
      outerGroundHex: 0xcbd5e1,
      floorHex: 0xe2e8f0,
      wallHex: 0x334155,
      trimHex: 0xff4655,
      elevatedHex: 0x94a3b8,
      skylineHex: 0x64748b,
      accentHex: 0x38bdf8,
      ambientHex: 0xf0f9ff,
      sunHex: 0xffffff,
      propTheme: 'alpine',
    },
    // Aggressively tapered mountain ridge contour converging sharply toward North Defender Peak
    floorPolygon: [
      { x: -24, z: 31.5 },
      { x: -37.5, z: 22 },
      { x: -37.5, z: 5 },
      { x: -30, z: -18 },
      { x: -16, z: -31.5 },
      { x: 16, z: -31.5 },
      { x: 30, z: -18 },
      { x: 37.5, z: 5 },
      { x: 37.5, z: 22 },
      { x: 24, z: 31.5 },
    ],
    floorHoles: [
      [
        { x: -15.5, z: 1.5 },
        { x: -10.5, z: 1.5 },
        { x: -10.5, z: 14.5 },
        { x: -15.5, z: 14.5 },
      ],
      [
        { x: 10.5, z: 1.5 },
        { x: 15.5, z: 1.5 },
        { x: 15.5, z: 14.5 },
        { x: 10.5, z: 14.5 },
      ],
    ],
    rects: [
      { x: -13.0, z: -13.5, w: 2.0, d: 12.0, kind: 'wall' },
      { x: 13.0, z: -13.5, w: 2.0, d: 12.0, kind: 'wall' },
      { x: 0, z: -1.5, w: 4.5, d: 4.5, kind: 'solid', rotY: Math.PI / 4 },
      { x: -29.5, z: 2.5, w: 9.0, d: 2.0, kind: 'wall', rotY: -0.16 },
      { x: 29.5, z: 2.5, w: 9.0, d: 2.0, kind: 'wall', rotY: 0.16 },
      { x: -24.5, z: -5.5, w: 2.6, d: 2.6, kind: 'cover', rotY: 0.2 },
      { x: 25.5, z: -5.5, w: 2.6, d: 2.6, kind: 'cover', rotY: -0.2 },
      { x: -20.5, z: -1.5, w: 1.8, d: 1.8, kind: 'cover' },
      { x: 20.5, z: -1.5, w: 1.8, d: 1.8, kind: 'cover' },
    ],
    elevated: [
      { x: -23.5, z: -15.5, w: 9.5, d: 4.5, topY: 1.4, label: 'A HELIPAD', stairDir: 'east' },
      { x: 23.5, z: -15.5, w: 9.5, d: 4.5, topY: 1.4, label: 'B OVERLOOK', stairDir: 'west' },
    ],
    sites: [
      { id: 'A', name: 'A サイト', x: -25.0, z: -5.5, w: 13.0, d: 12.5, radius: 7.2 },
      { id: 'B', name: 'B サイト', x: 25.5, z: -5.5, w: 13.0, d: 12.5, radius: 7.2 },
    ],
    barriers: [
      { id: 'bar_sum_a', x: -25.5, z: 13.0, w: 19, d: 0.25 },
      { id: 'bar_sum_m', x: 0, z: 13.0, w: 20, d: 0.25 },
      { id: 'bar_sum_b', x: 25.5, z: 13.0, w: 19, d: 0.25 },
      { id: 'bar_sum_da', x: -24.5, z: 0.5, w: 18, d: 0.25 },
      { id: 'bar_sum_dm', x: 0, z: -7.5, w: 22, d: 0.25 },
      { id: 'bar_sum_db', x: 24.5, z: 0.5, w: 18, d: 0.25 },
    ],
    callouts: [
      { x: 0, z: 28.0, label: 'ATK SPAWN', labelJa: 'アタッカーズスポーン' },
      { x: 0, z: -28.0, label: 'DEF SPAWN', labelJa: 'ディフェンダーズスポーン' },
      { x: -24.5, z: 7.5, label: 'A LIFT', labelJa: 'A リフト' },
      { x: 0, z: -1.5, label: 'RADAR', labelJa: 'ミッド レーダー' },
      { x: 24.5, z: 7.5, label: 'B HANGAR', labelJa: 'B ハンガー' },
    ],
    attackerSpawns: STD_ATT_SPAWNS,
    defenderSpawns: STD_DEF_SPAWNS,
    deathmatchSpawns: [
      { x: -32.0, y: 0, z: 7.0 },
      { x: 31.5, y: 0, z: 7.0 },
      { x: -24.5, y: 0, z: 18.0 },
      { x: 24.5, y: 0, z: 18.0 },
      { x: -5.5, y: 0, z: -18.0 },
      { x: 5.5, y: 0, z: 17.5 },
      { x: -25.0, y: 0, z: -8.0 },
      { x: 26.5, y: 0, z: -8.0 },
    ],
    waypoints: [
      { id: 'att_spawn', x: 0, z: 27.5, neighbors: ['att_a', 'att_mid', 'att_b'], tag: 'spawnA' },
      { id: 'att_a', x: -25.5, z: 18.0, neighbors: ['att_spawn', 'a_main'] },
      { id: 'a_main', x: -21.0, z: 6.0, neighbors: ['att_a', 'a_site'] },
      { id: 'a_site', x: -28.0, z: -8.5, neighbors: ['a_main', 'a_ct'], tag: 'siteA' },
      { id: 'a_ct', x: -16.5, z: -21.0, neighbors: ['a_site', 'def_spawn', 'mid_top'] },
      { id: 'att_mid', x: 0, z: 16.5, neighbors: ['att_spawn', 'mid_l', 'mid_r'], tag: 'mid' },
      { id: 'mid_l', x: -6.5, z: -1.5, neighbors: ['att_mid', 'mid_top'] },
      { id: 'mid_r', x: 6.5, z: -1.5, neighbors: ['att_mid', 'mid_top'] },
      { id: 'mid_top', x: 0, z: -21.0, neighbors: ['mid_l', 'mid_r', 'a_ct', 'b_ct', 'def_spawn'] },
      { id: 'att_b', x: 25.5, z: 18.0, neighbors: ['att_spawn', 'b_main'] },
      { id: 'b_main', x: 21.0, z: 6.0, neighbors: ['att_b', 'b_site_front'] },
      { id: 'b_site_front', x: 22.5, z: -2.0, neighbors: ['b_main', 'b_site_w'] },
      { id: 'b_site_w', x: 21.5, z: -8.5, neighbors: ['b_site_front', 'b_site_n'] },
      { id: 'b_site_n', x: 25.5, z: -11.5, neighbors: ['b_site_w', 'b_site'] },
      { id: 'b_site', x: 28.0, z: -8.5, neighbors: ['b_site_n', 'b_ct'], tag: 'siteB' },
      { id: 'b_ct', x: 16.5, z: -21.0, neighbors: ['b_site', 'def_spawn', 'mid_top'] },
      { id: 'def_spawn', x: 0, z: -27.5, neighbors: ['a_ct', 'mid_top', 'b_ct'], tag: 'spawnD' },
    ],
  },
};

let lastPickedRandomMapId: MapId | null = null;
const LAST_RANDOM_MAP_STORAGE_KEY = 'rp_last_random_map_v1';

function readLastRandomMapId(): MapId | null {
  if (lastPickedRandomMapId) return lastPickedRandomMapId;
  try {
    if (typeof window !== 'undefined' && window.sessionStorage) {
      const saved = window.sessionStorage.getItem(LAST_RANDOM_MAP_STORAGE_KEY) as MapId | null;
      if (saved && MAP_IDS.includes(saved)) {
        lastPickedRandomMapId = saved;
        return saved;
      }
    }
  } catch {
    // ignore storage access issues
  }
  return null;
}

export function pickRandomMapId(excludeMapId?: MapId | null): MapId {
  const exclude = excludeMapId ?? readLastRandomMapId();
  const pool =
    MAP_IDS.length > 1 && exclude
      ? MAP_IDS.filter((id) => id !== exclude)
      : MAP_IDS;
  const picked = pool[Math.floor(Math.random() * pool.length)] || MAP_IDS[0] || 'ascent';
  lastPickedRandomMapId = picked;
  try {
    if (typeof window !== 'undefined' && window.sessionStorage) {
      window.sessionStorage.setItem(LAST_RANDOM_MAP_STORAGE_KEY, picked);
    }
  } catch {
    // ignore storage access issues
  }
  return picked;
}


