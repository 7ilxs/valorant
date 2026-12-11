import type { MapId, SiteId } from './types';

export interface OfficialMinimapTransform {
  /** Path to the official 1024x1024 VALORANT minimap PNG (displayicon.png) */
  imageUrl: string;
  /** Optional fallback CDN URL (valorant-api.com displayicon.png) */
  fallbackUrl?: string;
  xMul: number;
  yMul: number;
  xAdd: number;
  yAdd: number;
  centerTx: number;
  centerTz: number;
}

export interface SitePlantZoneLike {
  id: SiteId;
  x: number;
  z: number;
  radius: number;
  /** Exact world-space rectangles [minX, minZ, maxX, maxZ] extracted from the official olive-green plant pixels */
  plantRects?: Array<[number, number, number, number]>;
  /** Exact ordered closed outer contour [[x, z], ...] of the official plant zone */
  plantOutline?: Array<[number, number]>;
}

export const OFFICIAL_MINIMAP_TRANSFORMS: Partial<Record<MapId, OfficialMinimapTransform>> = {
  abyss: {
    imageUrl: '/maps/official/abyss.png',
    fallbackUrl: 'https://media.valorant-api.com/maps/224b0a95-48b9-f703-1bd8-67aca101a61f/displayicon.png',
    xMul: 0.000081,
    yMul: -0.000081,
    xAdd: 0.5,
    yAdd: 0.5,
    centerTx: 0.48,
    centerTz: -0.48,
  },
  ascent: {
    imageUrl: '/maps/official/ascent.png',
    fallbackUrl: 'https://media.valorant-api.com/maps/7eaecc1b-4337-bbf6-6ab9-04b8f06b3319/displayicon.png',
    xMul: 0.00007,
    yMul: -0.00007,
    xAdd: 0.813895,
    yAdd: 0.573242,
    centerTx: 12,
    centerTz: -52.5,
  },
  bind: {
    imageUrl: '/maps/official/bind.png',
    fallbackUrl: 'https://media.valorant-api.com/maps/2c9d57ec-4431-9c5e-2939-8f9ef6dd5cba/displayicon.png',
    xMul: 0.000059,
    yMul: -0.000059,
    xAdd: 0.576941,
    yAdd: 0.967566,
    centerTx: 81.9,
    centerTz: -6.42,
  },
  breeze: {
    imageUrl: '/maps/official/breeze.png',
    fallbackUrl: 'https://media.valorant-api.com/maps/2fb9a4fd-47b8-4e7d-a969-74b4046ebd53/displayicon.png',
    xMul: 0.00007,
    yMul: -0.00007,
    xAdd: 0.465123,
    yAdd: 0.833078,
    centerTx: 48.7,
    centerTz: 4.98,
  },
  fracture: {
    imageUrl: '/maps/official/fracture.png',
    fallbackUrl: 'https://media.valorant-api.com/maps/b529448b-4d60-346e-e89e-00a4c527a405/displayicon.png',
    xMul: 0.000078,
    yMul: -0.000078,
    xAdd: 0.556952,
    yAdd: 1.155886,
    centerTx: 84.59,
    centerTz: -10.81,
  },
  haven: {
    imageUrl: '/maps/official/haven.png',
    fallbackUrl: 'https://media.valorant-api.com/maps/2bee0dc9-4ffe-519b-1cbd-7fbe763a6047/displayicon.png',
    xMul: 0.000075,
    yMul: -0.000075,
    xAdd: 1.09345,
    yAdd: 0.642728,
    centerTx: 19.03,
    centerTz: -79.13,
  },
  icebox: {
    imageUrl: '/maps/official/icebox.png',
    fallbackUrl: 'https://media.valorant-api.com/maps/e2ad5c54-4114-a870-9641-8ea21279579a/displayicon.png',
    xMul: 0.000072,
    yMul: -0.000072,
    xAdd: 0.460214,
    yAdd: 0.304687,
    centerTx: -25.5,
    centerTz: 9.32,
  },
  lotus: {
    imageUrl: '/maps/official/lotus.png',
    fallbackUrl: 'https://media.valorant-api.com/maps/2fe4ed3a-450a-948b-6d6b-e89a78e680a9/displayicon.png',
    xMul: 0.000072,
    yMul: -0.000072,
    xAdd: 0.454789,
    yAdd: 0.917752,
    centerTx: 56.94,
    centerTz: 5.74,
  },
  pearl: {
    imageUrl: '/maps/official/pearl.png',
    fallbackUrl: 'https://media.valorant-api.com/maps/fd267378-4d1d-484f-ff52-77821ed10dc2/displayicon.png',
    xMul: 0.000078,
    yMul: -0.000078,
    xAdd: 0.480469,
    yAdd: 0.916016,
    centerTx: 53.34,
    centerTz: 2.5,
  },
  split: {
    imageUrl: '/maps/official/split.png',
    fallbackUrl: 'https://media.valorant-api.com/maps/d960549e-485c-e861-8d71-aa9d1aed12a2/displayicon.png',
    xMul: 0.000078,
    yMul: -0.000078,
    xAdd: 0.842188,
    yAdd: 0.697578,
    centerTx: 24.33,
    centerTz: -45.37,
  },
  sunset: {
    imageUrl: '/maps/official/sunset.png',
    fallbackUrl: 'https://media.valorant-api.com/maps/92584fbe-486a-b1b2-9faa-39b0f486b498/displayicon.png',
    xMul: 0.000078,
    yMul: -0.000078,
    xAdd: 0.5,
    yAdd: 0.515625,
    centerTx: 2,
    centerTz: 1,
  },
};

/**
 * Projects 3D GLB world coordinates (x, z) onto official VALORANT minimap UV coordinates [0..1] x [0..1].
 */
export function worldToOfficialUV(
  x: number,
  z: number,
  t: Pick<OfficialMinimapTransform, 'xMul' | 'yMul' | 'xAdd' | 'yAdd' | 'centerTx' | 'centerTz'>
): { u: number; v: number } {
  const ue4X = (x + t.centerTx) * 100.0;
  const ue4Y = (z + t.centerTz) * 100.0;
  return {
    u: ue4Y * t.xMul + t.xAdd,
    v: ue4X * t.yMul + t.yAdd,
  };
}

/**
 * Inverse projection: official VALORANT minimap UV [0..1] x [0..1] -> 3D GLB world coordinates (x, z).
 */
export function officialUVToWorld(
  u: number,
  v: number,
  t: Pick<OfficialMinimapTransform, 'xMul' | 'yMul' | 'xAdd' | 'yAdd' | 'centerTx' | 'centerTz'>
): { x: number; z: number } {
  const ue4X = (v - t.yAdd) / t.yMul;
  const ue4Y = (u - t.xAdd) / t.xMul;
  return {
    x: ue4X / 100.0 - t.centerTx,
    z: ue4Y / 100.0 - t.centerTz,
  };
}

/**
 * Converts a Three.js world yaw angle (forward = (-sin(yaw), -cos(yaw))) into SVG clockwise rotation degrees
 * on the official VALORANT minimap, where 0 deg points UP (0, -1).
 */
export function worldYawToOfficialMinimapDeg(
  yaw: number,
  t: Pick<OfficialMinimapTransform, 'xMul' | 'yMul'>
): number {
  const fwdX = -Math.sin(yaw);
  const fwdZ = -Math.cos(yaw);
  const du = fwdZ * t.xMul;
  const dv = fwdX * t.yMul;
  return (Math.atan2(du, -dv) * 180) / Math.PI;
}

/**
 * Converts a world-space radius in meters to normalized official minimap UV length.
 */
export function worldRadiusToOfficialUV(
  radiusMeters: number,
  t: Pick<OfficialMinimapTransform, 'xMul' | 'yMul'>
): number {
  const scale = (Math.abs(t.xMul) + Math.abs(t.yMul)) * 0.5;
  return Math.max(0, radiusMeters) * 100.0 * scale;
}

/**
 * Exact spike plantable zone check matching the official VALORANT site plant rectangles
 * extracted from each map's official minimap olive-green plant zones.
 */
export function isPointInSitePlantZone(
  x: number,
  z: number,
  site: SitePlantZoneLike,
  lineToleranceMeters = 0.25
): boolean {
  if (site.plantRects && site.plantRects.length > 0) {
    const pad = Math.max(0, lineToleranceMeters);
    for (let i = 0; i < site.plantRects.length; i++) {
      const [minX, minZ, maxX, maxZ] = site.plantRects[i];
      if (x >= minX - pad && x <= maxX + pad && z >= minZ - pad && z <= maxZ + pad) {
        return true;
      }
    }
    return false;
  }
  return Math.hypot(x - site.x, z - site.z) <= site.radius;
}

export function findPlantSiteAt(
  x: number,
  z: number,
  sites: ReadonlyArray<SitePlantZoneLike>,
  lineToleranceMeters = 0.25
): SitePlantZoneLike | undefined {
  for (let i = 0; i < sites.length; i++) {
    if (isPointInSitePlantZone(x, z, sites[i], lineToleranceMeters)) {
      return sites[i];
    }
  }
  return undefined;
}
