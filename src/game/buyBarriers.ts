import * as THREE from 'three';
import type { MapId, Team } from './types';

export interface OfficialMaskTransform {
  width: number;
  height: number;
  xMul: number;
  yMul: number;
  xAdd: number;
  yAdd: number;
  centerTx: number;
  centerTz: number;
  bitsB64?: string;
}

export interface NormalizedBarrierDef {
  id: string;
  label: string;
  u1: number;
  v1: number;
  u2: number;
  v2: number;
}

export interface MapNormalizedBuyBarriers {
  defenders: NormalizedBarrierDef[];
  attackers: NormalizedBarrierDef[];
}

export interface WorldBuyBarrierSegment {
  id: string;
  label: string;
  team: Team;
  x1: number;
  z1: number;
  x2: number;
  z2: number;
  u1: number;
  v1: number;
  u2: number;
  v2: number;
  /** Corridor-clipped visual spans so 3D glowing walls sit flush inside real doorways without poking into void. */
  visualSpans: Array<{ x1: number; z1: number; x2: number; z2: number; floorY: number }>;
  floorY: number;
}

export interface CompiledMapBuyBarriers {
  mapId: MapId;
  defenders: WorldBuyBarrierSegment[];
  attackers: WorldBuyBarrierSegment[];
  maskMeta: OfficialMaskTransform | null;
  defenderReachableGrid: Uint8Array | null;
  attackerReachableGrid: Uint8Array | null;
}

/**
 * Official VALORANT Buy-Phase barrier definitions across all 11 official maps,
 * authored in normalized official minimap (u, v) coordinates [0..1]:
 * - Defenders have immediate full access to all Spike Sites (A, B, and C on Haven/Lotus)
 *   and defensive Mid angles during Buy Phase; Defender barriers sit at site entrances & chokes.
 * - Attackers are NOT confined to a spawn circle; Attacker barriers sit forward at the
 *   front entry chokepoints (A Main / Mid / B Main / C Long; Fracture North & South fronts).
 */
export const OFFICIAL_BUY_BARRIERS: Partial<Record<MapId, MapNormalizedBuyBarriers>> = {
  ascent: {
    defenders: [
      { id: 'def_a_main', label: 'Aメイン入口', u1: 0.440, v1: 0.070, u2: 0.440, v2: 0.240 },
      { id: 'def_a_tree', label: 'Aツリー入口', u1: 0.440, v1: 0.246, u2: 0.440, v2: 0.395 },
      { id: 'def_mid_market', label: 'ミッド市場', u1: 0.440, v1: 0.390, u2: 0.440, v2: 0.565 },
      { id: 'def_b_main', label: 'Bメイン入口', u1: 0.415, v1: 0.595, u2: 0.415, v2: 0.795 },
    ],
    attackers: [
      { id: 'att_a_main', label: 'Aロビー前', u1: 0.610, v1: 0.215, u2: 0.610, v2: 0.315 },
      { id: 'att_mid_top', label: 'トップミッド', u1: 0.610, v1: 0.380, u2: 0.610, v2: 0.480 },
      { id: 'att_b_main', label: 'Bロビー前', u1: 0.610, v1: 0.625, u2: 0.610, v2: 0.790 },
    ],
  },
  bind: {
    defenders: [
      { id: 'def_b_long', label: 'Bロング入口', u1: 0.130, v1: 0.405, u2: 0.285, v2: 0.405 },
      { id: 'def_b_hookah', label: 'フッカー出口', u1: 0.285, v1: 0.370, u2: 0.355, v2: 0.370 },
      { id: 'def_a_short', label: 'Aショート入口', u1: 0.555, v1: 0.410, u2: 0.725, v2: 0.410 },
      { id: 'def_a_showers', label: 'シャワー出口', u1: 0.730, v1: 0.410, u2: 0.890, v2: 0.410 },
    ],
    attackers: [
      { id: 'att_b_long', label: 'Bロング前', u1: 0.155, v1: 0.610, u2: 0.325, v2: 0.610 },
      { id: 'att_b_hookah', label: 'フッカー前', u1: 0.350, v1: 0.610, u2: 0.550, v2: 0.610 },
      { id: 'att_a_main', label: 'Aメイン前', u1: 0.655, v1: 0.610, u2: 0.885, v2: 0.610 },
    ],
  },
  haven: {
    defenders: [
      { id: 'def_a_long', label: 'Aロング入口', u1: 0.525, v1: 0.070, u2: 0.525, v2: 0.245 },
      { id: 'def_a_short', label: 'Aショート入口', u1: 0.525, v1: 0.350, u2: 0.525, v2: 0.415 },
      { id: 'def_mid_b', label: 'Bサイト入口', u1: 0.525, v1: 0.450, u2: 0.525, v2: 0.582 },
      { id: 'def_c_garage', label: 'ガレージ入口', u1: 0.525, v1: 0.582, u2: 0.525, v2: 0.690 },
      { id: 'def_c_long', label: 'Cロング入口', u1: 0.525, v1: 0.810, u2: 0.525, v2: 0.880 },
    ],
    attackers: [
      { id: 'att_a_main', label: 'Aロビー前', u1: 0.675, v1: 0.245, u2: 0.675, v2: 0.560 },
      { id: 'att_c_garage', label: 'ガレージ前', u1: 0.675, v1: 0.560, u2: 0.675, v2: 0.686 },
      { id: 'att_c_long', label: 'Cロング前', u1: 0.675, v1: 0.686, u2: 0.675, v2: 0.908 },
    ],
  },
  split: {
    defenders: [
      { id: 'def_a_main', label: 'Aメイン入口', u1: 0.455, v1: 0.100, u2: 0.455, v2: 0.188 },
      { id: 'def_a_ramps', label: 'Aスロープ', u1: 0.455, v1: 0.188, u2: 0.455, v2: 0.275 },
      { id: 'def_a_heaven', label: 'Aベント前', u1: 0.455, v1: 0.305, u2: 0.455, v2: 0.400 },
      { id: 'def_mid_vents', label: 'ミッドメール', u1: 0.455, v1: 0.485, u2: 0.455, v2: 0.815 },
      { id: 'def_b_main', label: 'Bメイン入口', u1: 0.455, v1: 0.880, u2: 0.455, v2: 0.955 },
    ],
    attackers: [
      { id: 'att_a_main', label: 'Aロビー前', u1: 0.615, v1: 0.070, u2: 0.615, v2: 0.260 },
      { id: 'att_mid', label: 'ミッド入口', u1: 0.605, v1: 0.385, u2: 0.605, v2: 0.740 },
      { id: 'att_b_main', label: 'Bロビー前', u1: 0.615, v1: 0.740, u2: 0.615, v2: 0.855 },
    ],
  },
  icebox: {
    defenders: [
      { id: 'def_b_main', label: 'Bサイト入口', u1: 0.545, v1: 0.065, u2: 0.545, v2: 0.225 },
      { id: 'def_mid_kitchen', label: 'キッチン前', u1: 0.545, v1: 0.345, u2: 0.545, v2: 0.540 },
      { id: 'def_a_main', label: 'Aサイト入口', u1: 0.545, v1: 0.640, u2: 0.545, v2: 0.915 },
    ],
    attackers: [
      { id: 'att_b_garage', label: 'Bガレージ前', u1: 0.385, v1: 0.180, u2: 0.385, v2: 0.260 },
      { id: 'att_mid_boiler', label: 'ミッドボイラー', u1: 0.385, v1: 0.315, u2: 0.385, v2: 0.480 },
      { id: 'att_a_belt', label: 'Aベルト前', u1: 0.385, v1: 0.545, u2: 0.385, v2: 0.915 },
    ],
  },
  breeze: {
    defenders: [
      { id: 'def_b_main', label: 'Bメイン入口', u1: 0.050, v1: 0.415, u2: 0.215, v2: 0.415 },
      { id: 'def_b_elbow', label: 'Bエルボー', u1: 0.220, v1: 0.415, u2: 0.515, v2: 0.415 },
      { id: 'def_mid_doors', label: 'ミッドドア', u1: 0.515, v1: 0.415, u2: 0.675, v2: 0.535 },
      { id: 'def_a_main', label: 'Aメイン入口', u1: 0.675, v1: 0.535, u2: 0.945, v2: 0.535 },
    ],
    attackers: [
      { id: 'att_b_main', label: 'Bメイン前', u1: 0.080, v1: 0.615, u2: 0.200, v2: 0.615 },
      { id: 'att_b_elbow', label: 'Bエルボー前', u1: 0.215, v1: 0.615, u2: 0.385, v2: 0.615 },
      { id: 'att_mid', label: 'ミッド入口', u1: 0.440, v1: 0.615, u2: 0.525, v2: 0.615 },
      { id: 'att_a_cave', label: 'Aケーブ前', u1: 0.610, v1: 0.615, u2: 0.655, v2: 0.615 },
      { id: 'att_a_shop', label: 'Aショップ前', u1: 0.725, v1: 0.615, u2: 0.915, v2: 0.615 },
    ],
  },
  fracture: {
    defenders: [
      { id: 'def_b_arcade', label: 'Bアーケード入口', u1: 0.105, v1: 0.375, u2: 0.355, v2: 0.375 },
      { id: 'def_b_main', label: 'Bメイン入口', u1: 0.080, v1: 0.625, u2: 0.365, v2: 0.625 },
      { id: 'def_a_dish', label: 'Aディッシュ入口', u1: 0.725, v1: 0.375, u2: 0.835, v2: 0.375 },
      { id: 'def_a_main', label: 'Aメイン入口', u1: 0.550, v1: 0.625, u2: 0.875, v2: 0.625 },
    ],
    attackers: [
      { id: 'att_b_arcade', label: 'Bアーケード前', u1: 0.280, v1: 0.275, u2: 0.415, v2: 0.275 },
      { id: 'att_b_main', label: 'Bメイン前', u1: 0.120, v1: 0.735, u2: 0.315, v2: 0.735 },
      { id: 'att_a_dish', label: 'Aディッシュ前', u1: 0.640, v1: 0.275, u2: 0.745, v2: 0.275 },
      { id: 'att_a_main', label: 'Aメイン前', u1: 0.585, v1: 0.735, u2: 0.875, v2: 0.735 },
    ],
  },
  pearl: {
    defenders: [
      { id: 'def_b_long', label: 'Bロング入口', u1: 0.035, v1: 0.485, u2: 0.150, v2: 0.485 },
      { id: 'def_b_link', label: 'Bリンク入口', u1: 0.205, v1: 0.485, u2: 0.535, v2: 0.485 },
      { id: 'def_a_art', label: 'Aアート入口', u1: 0.650, v1: 0.485, u2: 0.745, v2: 0.485 },
      { id: 'def_a_main', label: 'Aメイン入口', u1: 0.775, v1: 0.455, u2: 0.975, v2: 0.455 },
    ],
    attackers: [
      { id: 'att_b_long', label: 'Bロング前', u1: 0.035, v1: 0.635, u2: 0.150, v2: 0.635 },
      { id: 'att_mid', label: 'ミッド広場', u1: 0.355, v1: 0.635, u2: 0.650, v2: 0.635 },
      { id: 'att_a_main', label: 'Aメイン前', u1: 0.690, v1: 0.635, u2: 0.800, v2: 0.635 },
    ],
  },
  lotus: {
    defenders: [
      { id: 'def_c_mound', label: 'Cマウンド入口', u1: 0.045, v1: 0.535, u2: 0.320, v2: 0.535 },
      { id: 'def_b_main', label: 'Bメイン入口', u1: 0.325, v1: 0.535, u2: 0.550, v2: 0.535 },
      { id: 'def_a_root', label: 'Aメイン入口', u1: 0.645, v1: 0.535, u2: 0.870, v2: 0.535 },
    ],
    attackers: [
      { id: 'att_c_lobby', label: 'Cロビー前', u1: 0.210, v1: 0.655, u2: 0.345, v2: 0.655 },
      { id: 'att_b_lobby', label: 'Bロビー前', u1: 0.425, v1: 0.655, u2: 0.545, v2: 0.655 },
      { id: 'att_a_lobby', label: 'Aロビー前', u1: 0.625, v1: 0.655, u2: 0.865, v2: 0.655 },
    ],
  },
  sunset: {
    defenders: [
      { id: 'def_b_main', label: 'Bメイン入口', u1: 0.035, v1: 0.555, u2: 0.190, v2: 0.555 },
      { id: 'def_b_market', label: 'Bマーケット', u1: 0.215, v1: 0.505, u2: 0.375, v2: 0.505 },
      { id: 'def_mid_top', label: 'ミッドトップ', u1: 0.390, v1: 0.505, u2: 0.625, v2: 0.505 },
      { id: 'def_a_main', label: 'Aメイン入口', u1: 0.660, v1: 0.505, u2: 0.980, v2: 0.505 },
    ],
    attackers: [
      { id: 'att_b_main', label: 'Bロビー前', u1: 0.050, v1: 0.640, u2: 0.350, v2: 0.640 },
      { id: 'att_mid', label: 'ミッド入口', u1: 0.355, v1: 0.640, u2: 0.635, v2: 0.640 },
      { id: 'att_a_main', label: 'Aロビー前', u1: 0.645, v1: 0.640, u2: 0.845, v2: 0.640 },
    ],
  },
  abyss: {
    defenders: [
      { id: 'def_a_main', label: 'Aメイン入口', u1: 0.565, v1: 0.005, u2: 0.565, v2: 0.165 },
      { id: 'def_mid', label: 'ミッド入口', u1: 0.465, v1: 0.330, u2: 0.465, v2: 0.575 },
      { id: 'def_b_main', label: 'Bメイン入口', u1: 0.565, v1: 0.650, u2: 0.565, v2: 0.990 },
    ],
    attackers: [
      { id: 'att_a_main', label: 'Aロビー前', u1: 0.685, v1: 0.035, u2: 0.685, v2: 0.305 },
      { id: 'att_mid', label: 'ミッド前', u1: 0.645, v1: 0.345, u2: 0.645, v2: 0.595 },
      { id: 'att_b_main', label: 'Bロビー前', u1: 0.685, v1: 0.690, u2: 0.685, v2: 0.940 },
    ],
  },
};

export function officialUvToWorldXZ(
  mask: OfficialMaskTransform,
  u: number,
  v: number
): { x: number; z: number } {
  const ue4Y = (u - mask.xAdd) / mask.xMul;
  const ue4X = (v - mask.yAdd) / mask.yMul;
  return {
    x: ue4X / 100.0 - mask.centerTx,
    z: ue4Y / 100.0 - mask.centerTz,
  };
}

export function worldXZToOfficialUv(
  mask: OfficialMaskTransform,
  x: number,
  z: number
): { u: number; v: number } {
  const ue4X = (x + mask.centerTx) * 100.0;
  const ue4Y = (z + mask.centerTz) * 100.0;
  return {
    u: ue4Y * mask.xMul + mask.xAdd,
    v: ue4X * mask.yMul + mask.yAdd,
  };
}

export function decodeOfficialMaskBits(mask: OfficialMaskTransform): Uint8Array | null {
  if (!mask.bitsB64) return null;
  let bytes: Uint8Array;
  if (typeof Buffer !== 'undefined') {
    bytes = new Uint8Array(Buffer.from(mask.bitsB64, 'base64'));
  } else if (typeof atob === 'function') {
    const raw = atob(mask.bitsB64);
    bytes = new Uint8Array(raw.length);
    for (let i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i);
  } else {
    return null;
  }
  const total = mask.width * mask.height;
  const grid = new Uint8Array(total);
  for (let i = 0; i < total; i++) {
    grid[i] = (bytes[i >> 3] >> (i & 7)) & 1;
  }
  return grid;
}

function segmentsIntersect2D(
  ax: number,
  ay: number,
  bx: number,
  by: number,
  cx: number,
  cy: number,
  dx: number,
  dy: number
): boolean {
  const ccw = (p1x: number, p1y: number, p2x: number, p2y: number, p3x: number, p3y: number) =>
    (p3y - p1y) * (p2x - p1x) > (p2y - p1y) * (p3x - p1x);
  return (
    ccw(ax, ay, cx, cy, dx, dy) !== ccw(bx, by, cx, cy, dx, dy) &&
    ccw(ax, ay, bx, by, cx, cy) !== ccw(ax, ay, bx, by, dx, dy)
  );
}

/**
 * Computes the exact set of playable 128x128 mask cells reachable from `spawns`
 * without crossing any of `barriers` (in normalized UV space).
 */
export function computeBuyPhaseReachableGrid(
  mask: OfficialMaskTransform,
  playableGrid: Uint8Array,
  spawns: ReadonlyArray<{ x: number; z: number }>,
  barriers: ReadonlyArray<NormalizedBarrierDef>
): Uint8Array {
  const W = mask.width;
  const H = mask.height;
  const visited = new Uint8Array(W * H);
  const queue: number[] = [];

  for (const sp of spawns) {
    const { u, v } = worldXZToOfficialUv(mask, sp.x, sp.z);
    const px = Math.floor(u * W);
    const py = Math.floor(v * H);
    for (let dy = -2; dy <= 2; dy++) {
      for (let dx = -2; dx <= 2; dx++) {
        const nx = px + dx;
        const ny = py + dy;
        if (nx >= 0 && nx < W && ny >= 0 && ny < H) {
          const idx = ny * W + nx;
          if (playableGrid[idx] && !visited[idx]) {
            visited[idx] = 1;
            queue.push(nx, ny);
          }
        }
      }
    }
  }

  const dirs = [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
  ] as const;

  let head = 0;
  while (head < queue.length) {
    const cx = queue[head++];
    const cy = queue[head++];
    const u0 = (cx + 0.5) / W;
    const v0 = (cy + 0.5) / H;

    for (const [dx, dy] of dirs) {
      const nx = cx + dx;
      const ny = cy + dy;
      if (nx < 0 || nx >= W || ny < 0 || ny >= H) continue;
      const nIdx = ny * W + nx;
      if (!playableGrid[nIdx] || visited[nIdx]) continue;
      const u1 = (nx + 0.5) / W;
      const v1 = (ny + 0.5) / H;

      let blocked = false;
      for (let b = 0; b < barriers.length; b++) {
        const seg = barriers[b];
        if (segmentsIntersect2D(u0, v0, u1, v1, seg.u1, seg.v1, seg.u2, seg.v2)) {
          blocked = true;
          break;
        }
      }
      if (!blocked) {
        visited[nIdx] = 1;
        queue.push(nx, ny);
      }
    }
  }

  return visited;
}

/**
 * Clips a barrier segment against the 128x128 playable mask so visual energy walls sit cleanly
 * inside real walkable doorways (tucked 0.75m into solid walls on each side) without protruding into void.
 */
function clipBarrierToWalkableSpans(
  def: NormalizedBarrierDef,
  mask: OfficialMaskTransform,
  playableGrid: Uint8Array | null,
  sampleFloorY?: (x: number, z: number) => number | null,
  defaultFloorY = 0
): Array<{ x1: number; z1: number; x2: number; z2: number; floorY: number }> {
  const p1 = officialUvToWorldXZ(mask, def.u1, def.v1);
  const p2 = officialUvToWorldXZ(mask, def.u2, def.v2);
  const totalLen = Math.hypot(p2.x - p1.x, p2.z - p1.z);
  if (!playableGrid || totalLen < 0.5) {
    const midX = (p1.x + p2.x) * 0.5;
    const midZ = (p1.z + p2.z) * 0.5;
    const fy = sampleFloorY?.(midX, midZ) ?? defaultFloorY;
    return [{ x1: p1.x, z1: p1.z, x2: p2.x, z2: p2.z, floorY: fy }];
  }

  const W = mask.width;
  const H = mask.height;
  const steps = Math.max(16, Math.ceil(totalLen * 2.5));
  const spans: Array<{ t0: number; t1: number }> = [];
  let inRun = false;
  let runStart = 0;

  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const u = def.u1 + (def.u2 - def.u1) * t;
    const v = def.v1 + (def.v2 - def.v1) * t;
    const px = Math.floor(u * W);
    const py = Math.floor(v * H);
    let walkable = false;
    if (i < steps) {
      for (let dy = -1; dy <= 1 && !walkable; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          const nx = px + dx;
          const ny = py + dy;
          if (nx >= 0 && nx < W && ny >= 0 && ny < H && playableGrid[ny * W + nx]) {
            walkable = true;
            break;
          }
        }
      }
    }
    if (walkable && !inRun) {
      inRun = true;
      runStart = t;
    } else if (!walkable && inRun) {
      inRun = false;
      spans.push({ t0: runStart, t1: t });
    }
  }

  if (spans.length === 0) {
    const midX = (p1.x + p2.x) * 0.5;
    const midZ = (p1.z + p2.z) * 0.5;
    const fy = sampleFloorY?.(midX, midZ) ?? defaultFloorY;
    return [{ x1: p1.x, z1: p1.z, x2: p2.x, z2: p2.z, floorY: fy }];
  }

  const padT = Math.min(0.12, 0.75 / Math.max(totalLen, 1));
  return spans.map(({ t0, t1 }) => {
    const a = Math.max(0, t0 - padT);
    const b = Math.min(1, t1 + padT);
    const x1 = p1.x + (p2.x - p1.x) * a;
    const z1 = p1.z + (p2.z - p1.z) * a;
    const x2 = p1.x + (p2.x - p1.x) * b;
    const z2 = p1.z + (p2.z - p1.z) * b;
    // Sample multiple points along the doorway to get the cleanest ground elevation
    let bestY = defaultFloorY;
    let foundFloor = false;
    if (sampleFloorY) {
      for (const s of [0.5, 0.35, 0.65, 0.2, 0.8]) {
        const sx = x1 + (x2 - x1) * s;
        const sz = z1 + (z2 - z1) * s;
        const y = sampleFloorY(sx, sz);
        if (y !== null && Number.isFinite(y)) {
          bestY = y;
          foundFloor = true;
          break;
        }
      }
    }
    return { x1, z1, x2, z2, floorY: foundFloor ? bestY : defaultFloorY };
  });
}

/**
 * Compiles official buy-phase barriers for a Drive map into world-space collision segments,
 * corridor-clipped 3D visual spans, and fast 128x128 team reachable territory masks.
 */
export function compileOfficialBuyBarriers(
  mapId: MapId,
  mask: OfficialMaskTransform | null | undefined,
  spawns: {
    attackers: ReadonlyArray<{ x: number; z: number }>;
    defenders: ReadonlyArray<{ x: number; z: number }>;
  },
  sampleFloorY?: (x: number, z: number) => number | null,
  defaultFloorY = 0
): CompiledMapBuyBarriers | null {
  const defSet = OFFICIAL_BUY_BARRIERS[mapId];
  if (!defSet || !mask) return null;

  const playableGrid = decodeOfficialMaskBits(mask);

  const compileList = (
    team: Team,
    list: ReadonlyArray<NormalizedBarrierDef>
  ): WorldBuyBarrierSegment[] =>
    list.map((d) => {
      const p1 = officialUvToWorldXZ(mask, d.u1, d.v1);
      const p2 = officialUvToWorldXZ(mask, d.u2, d.v2);
      const visualSpans = clipBarrierToWalkableSpans(
        d,
        mask,
        playableGrid,
        sampleFloorY,
        defaultFloorY
      );
      const floorY = visualSpans[0]?.floorY ?? defaultFloorY;
      return {
        id: d.id,
        label: d.label,
        team,
        x1: p1.x,
        z1: p1.z,
        x2: p2.x,
        z2: p2.z,
        u1: d.u1,
        v1: d.v1,
        u2: d.u2,
        v2: d.v2,
        visualSpans,
        floorY,
      };
    });

  const defenders = compileList('defenders', defSet.defenders);
  const attackers = compileList('attackers', defSet.attackers);

  const defenderReachableGrid = playableGrid
    ? computeBuyPhaseReachableGrid(mask, playableGrid, spawns.defenders, defSet.defenders)
    : null;
  const attackerReachableGrid = playableGrid
    ? computeBuyPhaseReachableGrid(mask, playableGrid, spawns.attackers, defSet.attackers)
    : null;

  return {
    mapId,
    defenders,
    attackers,
    maskMeta: mask,
    defenderReachableGrid,
    attackerReachableGrid,
  };
}

/**
 * Checks whether (x, z) is allowed inside the team's Buy-Phase territory (anti-teleport / anti-clip guard).
 */
export function isPointInsideTeamBuyTerritory(
  compiled: CompiledMapBuyBarriers,
  team: Team,
  x: number,
  z: number
): boolean {
  const mask = compiled.maskMeta;
  const grid =
    team === 'defenders' ? compiled.defenderReachableGrid : compiled.attackerReachableGrid;
  if (!mask || !grid) return true;

  const { u, v } = worldXZToOfficialUv(mask, x, z);
  const px = Math.floor(u * mask.width);
  const py = Math.floor(v * mask.height);
  if (px < 0 || px >= mask.width || py < 0 || py >= mask.height) return false;
  // Allow 1-cell tolerance for wall edges so players can hug walls right next to barriers cleanly
  for (let dy = -1; dy <= 1; dy++) {
    for (let dx = -1; dx <= 1; dx++) {
      const nx = px + dx;
      const ny = py + dy;
      if (nx >= 0 && nx < mask.width && ny >= 0 && ny < mask.height) {
        if (grid[ny * mask.width + nx] !== 0) return true;
      }
    }
  }
  return false;
}

/**
 * Resolves smooth 2D capsule collision + anti-tunneling crossing prevention against
 * the active team's Buy-Phase barrier segments.
 */
export function resolveBuyBarrierCollision(
  pos: THREE.Vector3,
  prevX: number,
  prevZ: number,
  radius: number,
  team: Team,
  compiled: CompiledMapBuyBarriers,
  velToSlide?: THREE.Vector3
): boolean {
  const segments = team === 'defenders' ? compiled.defenders : compiled.attackers;
  let hitAny = false;
  const clearance = radius + 0.08;

  for (let pass = 0; pass < 2; pass++) {
    for (let i = 0; i < segments.length; i++) {
      const seg = segments[i];
      const sx = seg.x2 - seg.x1;
      const sz = seg.z2 - seg.z1;
      const lenSq = sx * sx + sz * sz;
      if (lenSq < 1e-6) continue;

      // 1. Anti-tunneling: if movement segment crossed the barrier line, snap back to prev side
      if (
        pass === 0 &&
        (prevX !== pos.x || prevZ !== pos.z) &&
        segmentsIntersect2D(prevX, prevZ, pos.x, pos.z, seg.x1, seg.z1, seg.x2, seg.z2)
      ) {
        const len = Math.sqrt(lenSq);
        let nx = -sz / len;
        let nz = sx / len;
        // Orient normal toward prev side
        const sidePrev = (prevX - seg.x1) * nx + (prevZ - seg.z1) * nz;
        if (sidePrev < 0) {
          nx = -nx;
          nz = -nz;
        }
        const t = THREE.MathUtils.clamp(
          ((pos.x - seg.x1) * sx + (pos.z - seg.z1) * sz) / lenSq,
          0,
          1
        );
        const cx = seg.x1 + sx * t;
        const cz = seg.z1 + sz * t;
        pos.x = cx + nx * clearance;
        pos.z = cz + nz * clearance;
        if (velToSlide) {
          const into = velToSlide.x * nx + velToSlide.z * nz;
          if (into < 0) {
            velToSlide.x -= into * nx;
            velToSlide.z -= into * nz;
          }
        }
        hitAny = true;
        continue;
      }

      // 2. Closest-point capsule push-out along segment normal
      const t = THREE.MathUtils.clamp(
        ((pos.x - seg.x1) * sx + (pos.z - seg.z1) * sz) / lenSq,
        0,
        1
      );
      const cx = seg.x1 + sx * t;
      const cz = seg.z1 + sz * t;
      const dx = pos.x - cx;
      const dz = pos.z - cz;
      const distSq = dx * dx + dz * dz;
      if (distSq < clearance * clearance) {
        const len = Math.sqrt(lenSq);
        let nx: number;
        let nz: number;
        if (distSq > 1e-8) {
          const d = Math.sqrt(distSq);
          nx = dx / d;
          nz = dz / d;
        } else {
          nx = -sz / len;
          nz = sx / len;
          const sidePrev = (prevX - seg.x1) * nx + (prevZ - seg.z1) * nz;
          if (sidePrev < 0) {
            nx = -nx;
            nz = -nz;
          }
        }
        pos.x = cx + nx * clearance;
        pos.z = cz + nz * clearance;
        if (velToSlide) {
          const into = velToSlide.x * nx + velToSlide.z * nz;
          if (into < 0) {
            velToSlide.x -= into * nx;
            velToSlide.z -= into * nz;
          }
        }
        hitAny = true;
      }
    }
  }

  // 3. Hard territory fallback: if a dash/teleport somehow landed outside the team's Buy-Phase mask,
  //    revert to previous valid position (assuming prev was valid; Fracture zipline stays allowed).
  if (
    compiled.mapId !== 'fracture' &&
    isPointInsideTeamBuyTerritory(compiled, team, prevX, prevZ) &&
    !isPointInsideTeamBuyTerritory(compiled, team, pos.x, pos.z)
  ) {
    pos.x = prevX;
    pos.z = prevZ;
    if (velToSlide) {
      velToSlide.x = 0;
      velToSlide.z = 0;
    }
    hitAny = true;
  }

  return hitAny;
}

let cachedBarrierTexture: THREE.CanvasTexture | null = null;

function getValorantBuyBarrierTexture(): THREE.CanvasTexture | null {
  if (cachedBarrierTexture) return cachedBarrierTexture;
  if (typeof document === 'undefined') return null;

  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  // Vertical translucent cyan VALORANT buy-wall gradient (strongest near floor, soft fade near top)
  const grad = ctx.createLinearGradient(0, 512, 0, 0);
  grad.addColorStop(0.0, 'rgba(34, 211, 238, 0.85)');
  grad.addColorStop(0.06, 'rgba(34, 211, 238, 0.44)');
  grad.addColorStop(0.35, 'rgba(20, 184, 166, 0.24)');
  grad.addColorStop(0.75, 'rgba(56, 189, 248, 0.14)');
  grad.addColorStop(1.0, 'rgba(56, 189, 248, 0.0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 512);

  // Subtle horizontal tactical energy scanlines
  ctx.strokeStyle = 'rgba(165, 243, 252, 0.22)';
  ctx.lineWidth = 1.5;
  for (let y = 16; y < 500; y += 22) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(256, y);
    ctx.stroke();
  }

  // Subtle diagonal chevron lattice
  ctx.strokeStyle = 'rgba(103, 232, 249, 0.12)';
  ctx.lineWidth = 1;
  for (let x = -512; x < 512; x += 48) {
    ctx.beginPath();
    ctx.moveTo(x, 512);
    ctx.lineTo(x + 256, 0);
    ctx.stroke();
  }

  // Crisp glowing threshold bar at bottom
  ctx.fillStyle = 'rgba(165, 243, 252, 0.92)';
  ctx.fillRect(0, 502, 256, 10);

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  cachedBarrierTexture = tex;
  return tex;
}

/**
 * Builds the 3D glowing VALORANT Buy-Phase barrier walls for all Defender & Attacker doorways.
 * Each team's walls are placed in a dedicated sub-group (`attackers` / `defenders`) so the engine
 * shows ONLY the local player's own team barriers (authentic VALORANT behavior).
 */
export function buildOfficialBuyBarriersGroup(compiled: CompiledMapBuyBarriers): THREE.Group {
  const root = new THREE.Group();
  root.name = 'drive_buy_barriers';
  root.userData.isBuyBarrier = true;

  const tex = getValorantBuyBarrierTexture();
  const buildTeamGroup = (team: Team, segments: ReadonlyArray<WorldBuyBarrierSegment>) => {
    const teamGroup = new THREE.Group();
    teamGroup.name = `buy_barriers_${team}`;
    teamGroup.userData.isBuyBarrier = true;
    teamGroup.userData.barrierTeam = team;

    const wallHeight = 9.5;
    const stripMat = new THREE.MeshBasicMaterial({
      color: 0x67e8f9,
      transparent: true,
      opacity: 0.9,
      side: THREE.DoubleSide,
      depthWrite: false,
    });

    for (const seg of segments) {
      for (let sIdx = 0; sIdx < seg.visualSpans.length; sIdx++) {
        const sp = seg.visualSpans[sIdx];
        const dx = sp.x2 - sp.x1;
        const dz = sp.z2 - sp.z1;
        const len = Math.hypot(dx, dz);
        if (len < 0.35) continue;

        const midX = (sp.x1 + sp.x2) * 0.5;
        const midZ = (sp.z1 + sp.z2) * 0.5;
        const yaw = Math.atan2(-dz, dx);

        const wallMat = new THREE.MeshBasicMaterial({
          color: 0x22d3ee,
          map: tex ? tex.clone() : null,
          transparent: true,
          opacity: tex ? 0.82 : 0.28,
          side: THREE.DoubleSide,
          depthWrite: false,
        });
        if (wallMat.map) {
          wallMat.map.repeat.set(Math.max(1, len / 3.2), 1);
          wallMat.map.needsUpdate = true;
        }

        const wallMesh = new THREE.Mesh(new THREE.PlaneGeometry(len, wallHeight), wallMat);
        wallMesh.position.set(midX, sp.floorY + wallHeight * 0.5 - 0.8, midZ);
        wallMesh.rotation.y = yaw;
        wallMesh.userData.isBuyBarrier = true;
        wallMesh.userData.barrierId = `${seg.id}_${sIdx}`;
        wallMesh.userData.barrierTeam = team;
        teamGroup.add(wallMesh);

        // Glowing floor threshold line marking exact barrier boundary
        const floorStrip = new THREE.Mesh(new THREE.PlaneGeometry(len, 0.24), stripMat);
        floorStrip.rotation.x = -Math.PI / 2;
        floorStrip.rotation.z = yaw;
        floorStrip.position.set(midX, sp.floorY + 0.07, midZ);
        floorStrip.userData.isBuyBarrier = true;
        floorStrip.userData.barrierTeam = team;
        teamGroup.add(floorStrip);
      }
    }

    root.add(teamGroup);
  };

  buildTeamGroup('defenders', compiled.defenders);
  buildTeamGroup('attackers', compiled.attackers);
  return root;
}
