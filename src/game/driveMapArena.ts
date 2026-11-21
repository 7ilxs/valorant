import * as THREE from 'three';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { MapId } from './types';
import {
  VALTRAINER_MAP_CATALOG,
  buildValTrainerMapGroup,
  loadValTrainerMapData,
} from './valTrainerLoader';
import { disposeObject3D } from './webglUtils';

/** Maps that ship real pre-compiled .glb + .meta.json files under public/models/maps/ */
export const DRIVE_GLB_MAP_IDS: ReadonlySet<string> = new Set(['ascent', 'bind']);

export interface DriveMapErrorInfo {
  url: string;
  status: number | null;
  detail: string;
}

export interface DriveMapLoadResult {
  arena: DriveMapArena | null;
  error?: DriveMapErrorInfo;
}

export function withBaseUrl(relOrAbsPath: string): string {
  const rawBase =
    (typeof import.meta !== 'undefined' &&
      (import.meta as unknown as { env?: { BASE_URL?: string } }).env?.BASE_URL) ||
    '/';
  const base = rawBase.endsWith('/') ? rawBase : `${rawBase}/`;
  const trimmed = (relOrAbsPath || '').trim();
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  if (trimmed.startsWith(base)) return trimmed;
  if (trimmed.startsWith('/')) return `${base}${trimmed.slice(1)}`;
  return `${base}${trimmed}`;
}

export interface DriveMapMeta {
  mapId: string;
  sourceBlend: string;
  glbUrl: string;
  uniqueMeshes: number;
  placedObjects: number;
  uniqueTriangles: number;
  embeddedTextures: number;
  skyHex?: number;
  bounds: {
    minX: number;
    maxX: number;
    minZ: number;
    maxZ: number;
    floorY: number;
  };
  attackerSpawns: Array<{ x: number; y: number; z: number }>;
  defenderSpawns: Array<{ x: number; y: number; z: number }>;
  deathmatchSpawns: Array<{ x: number; y: number; z: number }>;
  sites: Array<{ id: 'A' | 'B' | 'C'; label: string; x: number; y: number; z: number; radius: number }>;
  waypoints: Array<{ id: string; x: number; y: number; z: number; neighbors: string[] }>;
}

export interface DriveRaycastHit {
  dist: number;
  point: THREE.Vector3;
  normal: THREE.Vector3;
}

// Triangle record layout inside Float32Array (stride = 14 floats):
// [0..2]: A(x,y,z), [3..5]: B(x,y,z), [6..8]: C(x,y,z),
// [9..11]: N(x,y,z), [12]: minY, [13]: maxY
const TRI_STRIDE = 14;
const CELL_SIZE = 2.5;

const _vA = new THREE.Vector3();
const _vB = new THREE.Vector3();
const _vC = new THREE.Vector3();
const _e1 = new THREE.Vector3();
const _e2 = new THREE.Vector3();
const _norm = new THREE.Vector3();
const _mat4 = new THREE.Matrix4();

function cellKey(cx: number, cz: number): number {
  return ((cx + 4096) << 13) | (cz + 4096);
}

/**
 * Spatial 2D grid triangle accelerator built directly from a real Google Drive 3D map (.glb).
 * Powers 60 FPS floor/ramp walking, horizontal wall/crate sliding, and triangle-exact bullet raycasting.
 */
export class DriveMapPhysics {
  private tris: Float32Array;
  private triCount: number;
  private floorCells = new Map<number, number[]>();
  private wallCells = new Map<number, number[]>();
  private allCells = new Map<number, number[]>();
  private visitedStamp: Uint32Array;
  private stampCounter = 1;
  public readonly bounds: DriveMapMeta['bounds'];

  constructor(root: THREE.Object3D, bounds: DriveMapMeta['bounds']) {
    this.bounds = bounds;
    root.updateMatrixWorld(true);

    const triData: number[] = [];
    const minPlayY = bounds.floorY - 6.0;
    const maxPlayY = bounds.floorY + 12.0;
    const maxHorizX = Math.max(Math.abs(bounds.minX), Math.abs(bounds.maxX)) + 16;
    const maxHorizZ = Math.max(Math.abs(bounds.minZ), Math.abs(bounds.maxZ)) + 16;

    const pushTriangle = (ax: number, ay: number, az: number, bx: number, by: number, bz: number, cx: number, cy: number, cz: number) => {
      const minY = Math.min(ay, by, cy);
      const maxY = Math.max(ay, by, cy);
      if (maxY < minPlayY || minY > maxPlayY) return;
      if (
        Math.abs(ax) > maxHorizX &&
        Math.abs(bx) > maxHorizX &&
        Math.abs(cx) > maxHorizX
      ) {
        return;
      }
      if (
        Math.abs(az) > maxHorizZ &&
        Math.abs(bz) > maxHorizZ &&
        Math.abs(cz) > maxHorizZ
      ) {
        return;
      }

      const e1x = bx - ax;
      const e1y = by - ay;
      const e1z = bz - az;
      const e2x = cx - ax;
      const e2y = cy - ay;
      const e2z = cz - az;
      const nx = e1y * e2z - e1z * e2y;
      const ny = e1z * e2x - e1x * e2z;
      const nz = e1x * e2y - e1y * e2x;
      const area2 = Math.sqrt(nx * nx + ny * ny + nz * nz);
      // Skip degenerate or tiny decorative micro-triangles (< 0.012 m^2)
      if (area2 < 0.024) return;
      const invLen = 1 / area2;
      triData.push(
        ax, ay, az,
        bx, by, bz,
        cx, cy, cz,
        nx * invLen, ny * invLen, nz * invLen,
        minY, maxY
      );
    };

    root.traverse((obj) => {
      if (!(obj instanceof THREE.Mesh) || !obj.geometry) return;
      const posAttr = obj.geometry.getAttribute('position') as THREE.BufferAttribute | undefined;
      if (!posAttr) return;
      const index = obj.geometry.getIndex();
      const triTotal = index ? Math.floor(index.count / 3) : Math.floor(posAttr.count / 3);
      if (triTotal === 0) return;

      const isInstanced = obj instanceof THREE.InstancedMesh;
      const instCount = isInstanced ? obj.count : 1;

      for (let inst = 0; inst < instCount; inst++) {
        if (isInstanced) {
          obj.getMatrixAt(inst, _mat4);
          _mat4.premultiply(obj.matrixWorld);
        } else {
          _mat4.copy(obj.matrixWorld);
        }

        // Skip huge high-poly decorative clutter props beyond 4000 tris per single instance
        const step = triTotal > 4500 ? 3 : 1;
        for (let t = 0; t < triTotal; t += step) {
          const i0 = index ? index.getX(t * 3) : t * 3;
          const i1 = index ? index.getX(t * 3 + 1) : t * 3 + 1;
          const i2 = index ? index.getX(t * 3 + 2) : t * 3 + 2;

          _vA.fromBufferAttribute(posAttr, i0).applyMatrix4(_mat4);
          _vB.fromBufferAttribute(posAttr, i1).applyMatrix4(_mat4);
          _vC.fromBufferAttribute(posAttr, i2).applyMatrix4(_mat4);
          pushTriangle(_vA.x, _vA.y, _vA.z, _vB.x, _vB.y, _vB.z, _vC.x, _vC.y, _vC.z);
        }
      }
    });

    this.triCount = Math.floor(triData.length / TRI_STRIDE);
    this.tris = new Float32Array(triData);
    this.visitedStamp = new Uint32Array(this.triCount);

    for (let t = 0; t < this.triCount; t++) {
      const o = t * TRI_STRIDE;
      const ax = this.tris[o], az = this.tris[o + 2];
      const bx = this.tris[o + 3], bz = this.tris[o + 5];
      const cx = this.tris[o + 6], cz = this.tris[o + 8];
      const absNy = Math.abs(this.tris[o + 10]);

      const minCx = Math.floor(Math.min(ax, bx, cx) / CELL_SIZE);
      const maxCx = Math.floor(Math.max(ax, bx, cx) / CELL_SIZE);
      const minCz = Math.floor(Math.min(az, bz, cz) / CELL_SIZE);
      const maxCz = Math.floor(Math.max(az, bz, cz) / CELL_SIZE);

      // Guard against runaway giant triangles spanning > 32 cells
      if (maxCx - minCx > 32 || maxCz - minCz > 32) continue;

      const isFloor = absNy >= 0.52;
      const isWall = absNy <= 0.65;

      for (let gx = minCx; gx <= maxCx; gx++) {
        for (let gz = minCz; gz <= maxCz; gz++) {
          const key = cellKey(gx, gz);
          let allArr = this.allCells.get(key);
          if (!allArr) {
            allArr = [];
            this.allCells.set(key, allArr);
          }
          allArr.push(t);

          if (isFloor) {
            let fArr = this.floorCells.get(key);
            if (!fArr) {
              fArr = [];
              this.floorCells.set(key, fArr);
            }
            fArr.push(t);
          }
          if (isWall) {
            let wArr = this.wallCells.get(key);
            if (!wArr) {
              wArr = [];
              this.wallCells.set(key, wArr);
            }
            wArr.push(t);
          }
        }
      }
    }
  }

  public getTriangleCount(): number {
    return this.triCount;
  }

  /**
   * Samples exact walkable floor/ramp surface height beneath (x, z) within [footY - 6, footY + stepUp].
   */
  public getGroundHeight(x: number, z: number, footY: number, stepUp = 0.72): number | null {
    const maxYAllowed = footY + stepUp;
    const minYAllowed = footY - 8.0;
    let bestY = -Infinity;

    // Sample center + 4 tiny foot footprint points so stepping across triangle seams never dips
    const sampleOffsets = [
      [0, 0],
      [0.16, 0],
      [-0.16, 0],
      [0, 0.16],
      [0, -0.16],
    ];

    for (let s = 0; s < sampleOffsets.length; s++) {
      const sx = x + sampleOffsets[s][0];
      const sz = z + sampleOffsets[s][1];
      const gx = Math.floor(sx / CELL_SIZE);
      const gz = Math.floor(sz / CELL_SIZE);
      const arr = this.floorCells.get(cellKey(gx, gz));
      if (!arr) continue;

      for (let i = 0; i < arr.length; i++) {
        const o = arr[i] * TRI_STRIDE;
        if (this.tris[o + 12] > maxYAllowed || this.tris[o + 13] < minYAllowed) continue;

        const ax = this.tris[o], ay = this.tris[o + 1], az = this.tris[o + 2];
        const bx = this.tris[o + 3], by = this.tris[o + 4], bz = this.tris[o + 5];
        const cx = this.tris[o + 6], cy = this.tris[o + 7], cz = this.tris[o + 8];

        // 2D barycentric test in XZ plane
        const v0x = cx - ax, v0z = cz - az;
        const v1x = bx - ax, v1z = bz - az;
        const v2x = sx - ax, v2z = sz - az;

        const dot00 = v0x * v0x + v0z * v0z;
        const dot01 = v0x * v1x + v0z * v1z;
        const dot02 = v0x * v2x + v0z * v2z;
        const dot11 = v1x * v1x + v1z * v1z;
        const dot12 = v1x * v2x + v1z * v2z;
        const denom = dot00 * dot11 - dot01 * dot01;
        if (Math.abs(denom) < 1e-8) continue;

        const invD = 1 / denom;
        const u = (dot11 * dot02 - dot01 * dot12) * invD;
        if (u < -0.005 || u > 1.005) continue;
        const v = (dot00 * dot12 - dot01 * dot02) * invD;
        if (v < -0.005 || u + v > 1.005) continue;

        const hy = ay + u * (cy - ay) + v * (by - ay);
        if (hy <= maxYAllowed && hy >= minYAllowed && hy > bestY) {
          bestY = hy;
        }
      }
      // If center hit cleanly, skip remaining samples for speed unless center missed
      if (s === 0 && bestY > -Infinity) break;
    }

    return bestY > -Infinity ? bestY : null;
  }

  /**
   * 2-pass cylinder-vs-wall-triangle horizontal sliding collision so players & bots never walk through walls.
   */
  public resolveHorizontalCollision(pos: THREE.Vector3, radius: number, height = 1.65): void {
    const bodyMinY = pos.y + 0.52; // allow smooth stepping up stairs/ramps/curbs <= 0.52m
    const bodyMaxY = pos.y + height;
    const radSq = radius * radius;

    for (let pass = 0; pass < 2; pass++) {
      const minCx = Math.floor((pos.x - radius) / CELL_SIZE);
      const maxCx = Math.floor((pos.x + radius) / CELL_SIZE);
      const minCz = Math.floor((pos.z - radius) / CELL_SIZE);
      const maxCz = Math.floor((pos.z + radius) / CELL_SIZE);

      this.stampCounter++;
      if (this.stampCounter >= 0xfffffffe) {
        this.visitedStamp.fill(0);
        this.stampCounter = 1;
      }
      const stamp = this.stampCounter;

      for (let gx = minCx; gx <= maxCx; gx++) {
        for (let gz = minCz; gz <= maxCz; gz++) {
          const arr = this.wallCells.get(cellKey(gx, gz));
          if (!arr) continue;

          for (let i = 0; i < arr.length; i++) {
            const tIdx = arr[i];
            if (this.visitedStamp[tIdx] === stamp) continue;
            this.visitedStamp[tIdx] = stamp;

            const o = tIdx * TRI_STRIDE;
            const triMinY = this.tris[o + 12];
            const triMaxY = this.tris[o + 13];
            if (triMaxY <= bodyMinY || triMinY >= bodyMaxY) continue;

            const ax = this.tris[o], ay = this.tris[o + 1], az = this.tris[o + 2];
            const bx = this.tris[o + 3], by = this.tris[o + 4], bz = this.tris[o + 5];
            const cx = this.tris[o + 6], cy = this.tris[o + 7], cz = this.tris[o + 8];

            // Fast XZ AABB reject
            if (
              pos.x + radius < Math.min(ax, bx, cx) ||
              pos.x - radius > Math.max(ax, bx, cx) ||
              pos.z + radius < Math.min(az, bz, cz) ||
              pos.z - radius > Math.max(az, bz, cz)
            ) {
              continue;
            }

            // Test closest point on triangle to player's chest height clamped to triangle Y span
            const testY = Math.max(bodyMinY, Math.min(bodyMaxY, (triMinY + triMaxY) * 0.5));
            const cp = closestPointOnTriangle(pos.x, testY, pos.z, ax, ay, az, bx, by, bz, cx, cy, cz);
            if (cp[1] < bodyMinY - 0.15 || cp[1] > bodyMaxY + 0.15) continue;

            const dx = pos.x - cp[0];
            const dz = pos.z - cp[2];
            const dSq = dx * dx + dz * dz;
            if (dSq >= radSq) continue;

            if (dSq > 1e-8) {
              const dist = Math.sqrt(dSq);
              const push = radius - dist;
              pos.x += (dx / dist) * push;
              pos.z += (dz / dist) * push;
            } else {
              // Exactly on triangle plane — push along horizontal face normal
              const nx = this.tris[o + 9];
              const nz = this.tris[o + 11];
              const nl = Math.hypot(nx, nz) || 1;
              pos.x += (nx / nl) * radius * 0.5;
              pos.z += (nz / nl) * radius * 0.5;
            }
          }
        }
      }
    }

    pos.x = THREE.MathUtils.clamp(pos.x, this.bounds.minX + radius, this.bounds.maxX - radius);
    pos.z = THREE.MathUtils.clamp(pos.z, this.bounds.minZ + radius, this.bounds.maxZ - radius);
  }

  /**
   * 2D DDA grid raycast against all triangles of the real Google Drive 3D map.
   */
  public raycast(origin: THREE.Vector3, dir: THREE.Vector3, maxDist: number): DriveRaycastHit | null {
    const ox = origin.x, oy = origin.y, oz = origin.z;
    const dx = dir.x, dy = dir.y, dz = dir.z;

    let bestDist = maxDist;
    let hitNx = 0, hitNy = 1, hitNz = 0;
    let found = false;

    this.stampCounter++;
    if (this.stampCounter >= 0xfffffffe) {
      this.visitedStamp.fill(0);
      this.stampCounter = 1;
    }
    const stamp = this.stampCounter;

    // 2D DDA in XZ plane
    let cx = Math.floor(ox / CELL_SIZE);
    let cz = Math.floor(oz / CELL_SIZE);
    const stepX = dx >= 0 ? 1 : -1;
    const stepZ = dz >= 0 ? 1 : -1;
    const tDeltaX = Math.abs(dx) > 1e-7 ? CELL_SIZE / Math.abs(dx) : 1e9;
    const tDeltaZ = Math.abs(dz) > 1e-7 ? CELL_SIZE / Math.abs(dz) : 1e9;
    let tMaxX =
      Math.abs(dx) > 1e-7
        ? ((cx + (dx >= 0 ? 1 : 0)) * CELL_SIZE - ox) / dx
        : 1e9;
    let tMaxZ =
      Math.abs(dz) > 1e-7
        ? ((cz + (dz >= 0 ? 1 : 0)) * CELL_SIZE - oz) / dz
        : 1e9;

    const maxSteps = Math.min(180, Math.ceil(maxDist / CELL_SIZE) * 2 + 4);
    let traveled = 0;

    for (let step = 0; step < maxSteps; step++) {
      if (traveled > bestDist) break;

      const arr = this.allCells.get(cellKey(cx, cz));
      if (arr) {
        for (let i = 0; i < arr.length; i++) {
          const tIdx = arr[i];
          if (this.visitedStamp[tIdx] === stamp) continue;
          this.visitedStamp[tIdx] = stamp;

          const o = tIdx * TRI_STRIDE;
          const ax = this.tris[o], ay = this.tris[o + 1], az = this.tris[o + 2];
          const bx = this.tris[o + 3], by = this.tris[o + 4], bz = this.tris[o + 5];
          const cxp = this.tris[o + 6], cyp = this.tris[o + 7], czp = this.tris[o + 8];

          // Möller–Trumbore double-sided ray-triangle intersection
          const e1x = bx - ax, e1y = by - ay, e1z = bz - az;
          const e2x = cxp - ax, e2y = cyp - ay, e2z = czp - az;
          const px = dy * e2z - dz * e2y;
          const py = dz * e2x - dx * e2z;
          const pz = dx * e2y - dy * e2x;
          const det = e1x * px + e1y * py + e1z * pz;
          if (Math.abs(det) < 1e-7) continue;

          const invDet = 1 / det;
          const tx = ox - ax, ty = oy - ay, tz = oz - az;
          const u = (tx * px + ty * py + tz * pz) * invDet;
          if (u < 0 || u > 1) continue;

          const qx = ty * e1z - tz * e1y;
          const qy = tz * e1x - tx * e1z;
          const qz = tx * e1y - ty * e1x;
          const v = (dx * qx + dy * qy + dz * qz) * invDet;
          if (v < 0 || u + v > 1) continue;

          const tHit = (e2x * qx + e2y * qy + e2z * qz) * invDet;
          if (tHit > 0.02 && tHit < bestDist) {
            bestDist = tHit;
            hitNx = this.tris[o + 9];
            hitNy = this.tris[o + 10];
            hitNz = this.tris[o + 11];
            if (det < 0) {
              hitNx = -hitNx;
              hitNy = -hitNy;
              hitNz = -hitNz;
            }
            found = true;
          }
        }
      }

      if (tMaxX < tMaxZ) {
        traveled = tMaxX;
        tMaxX += tDeltaX;
        cx += stepX;
      } else {
        traveled = tMaxZ;
        tMaxZ += tDeltaZ;
        cz += stepZ;
      }
    }

    if (!found) return null;
    return {
      dist: bestDist,
      point: new THREE.Vector3(ox + dx * bestDist, oy + dy * bestDist, oz + dz * bestDist),
      normal: new THREE.Vector3(hitNx, hitNy, hitNz),
    };
  }

  /**
   * Raycasts straight down from (x, refY + 20m, z) to find the nearest walkable horizontal floor
   * (|normal.y| >= 0.7) inside the playable vertical band (rejecting rooftops and underground voids).
   * Returns groundY + 0.1m so character feet sit cleanly above the floor surface.
   */
  public findSafeGroundY(x: number, z: number, referenceY?: number): number | null {
    const baseY = Number.isFinite(referenceY) ? (referenceY as number) : this.bounds.floorY;
    const minPlayableY = this.bounds.floorY - 2.0;
    const maxPlayableY = Math.min(this.bounds.floorY + 6.5, baseY + 3.4);
    const hardMaxY = this.bounds.floorY + 7.0;
    const castTopY = baseY + 20.0;

    const sampleFloorInBand = (minBandY: number, maxBandY: number): number | null => {
      const gx = Math.floor(x / CELL_SIZE);
      const gz = Math.floor(z / CELL_SIZE);
      const arr = this.floorCells.get(cellKey(gx, gz));
      if (!arr) return null;

      let bestY = -Infinity;
      for (let i = 0; i < arr.length; i++) {
        const o = arr[i] * TRI_STRIDE;
        // Strict walkable horizontal surface: |normal.y| >= 0.7
        if (Math.abs(this.tris[o + 10]) < 0.7) continue;
        if (this.tris[o + 12] > maxBandY || this.tris[o + 13] < minBandY) continue;

        const ax = this.tris[o], ay = this.tris[o + 1], az = this.tris[o + 2];
        const bx = this.tris[o + 3], by = this.tris[o + 4], bz = this.tris[o + 5];
        const cx = this.tris[o + 6], cy = this.tris[o + 7], cz = this.tris[o + 8];

        const v0x = cx - ax, v0z = cz - az;
        const v1x = bx - ax, v1z = bz - az;
        const v2x = x - ax, v2z = z - az;

        const dot00 = v0x * v0x + v0z * v0z;
        const dot01 = v0x * v1x + v0z * v1z;
        const dot02 = v0x * v2x + v0z * v2z;
        const dot11 = v1x * v1x + v1z * v1z;
        const dot12 = v1x * v2x + v1z * v2z;
        const denom = dot00 * dot11 - dot01 * dot01;
        if (Math.abs(denom) < 1e-8) continue;

        const invD = 1 / denom;
        const u = (dot11 * dot02 - dot01 * dot12) * invD;
        if (u < -0.002 || u > 1.002) continue;
        const v = (dot00 * dot12 - dot01 * dot02) * invD;
        if (v < -0.002 || u + v > 1.002) continue;

        const hy = ay + u * (cy - ay) + v * (by - ay);
        if (hy <= castTopY && hy >= minBandY && hy <= maxBandY && hy > bestY) {
          bestY = hy;
        }
      }
      return bestY > -Infinity ? bestY : null;
    };

    // First prefer floor near referenceY; fallback to entire playable elevation range
    let groundY = sampleFloorInBand(minPlayableY, maxPlayableY);
    if (groundY === null) {
      groundY = sampleFloorInBand(minPlayableY, hardMaxY);
    }
    if (groundY === null) return null;

    // Verify with a downward raycast from just above head height (groundY + 1.95m) so we don't pick
    // a floor buried underneath a solid crate/ramp/building block sitting right on top of it
    const downOrigin = new THREE.Vector3(x, groundY + 1.95, z);
    const downDir = new THREE.Vector3(0, -1, 0);
    const downHit = this.raycast(downOrigin, downDir, 2.2);
    if (downHit) {
      const hitY = downHit.point.y;
      if (hitY > groundY + 0.28) {
        // Something is covering this floor inside player body height!
        if (Math.abs(downHit.normal.y) >= 0.7 && hitY <= maxPlayableY) {
          groundY = hitY;
        } else {
          return null;
        }
      }
    }

    return groundY + 0.1;
  }

  /**
   * Validates that a spawn point at (x, footY, z) has full physical clearance:
   * - 8 horizontal directions (N/NE/E/SE/S/SW/W/NW) clear up to `radius` (0.8m) at heights 0.35m..1.75m
   * - Upward headroom clear (>= 1.8m above feet) so characters never spawn inside low ceilings/roofs
   * - No overlapping 3D map wall/obstacle triangles inside cylinder (radius 0.8m, Y in [footY+0.3, footY+1.8])
   * - Not trapped inside a tiny enclosed hollow building/pillar interior
   */
  public isSpawnPositionClear(x: number, footY: number, z: number, radius = 0.8): boolean {
    if (
      x < this.bounds.minX + 1.0 ||
      x > this.bounds.maxX - 1.0 ||
      z < this.bounds.minZ + 1.0 ||
      z > this.bounds.maxZ - 1.0
    ) {
      return false;
    }

    // 1. Upward ceiling raycast: require >= 1.85m clearance above feet
    const upOrigin = new THREE.Vector3(x, footY + 0.25, z);
    const upDir = new THREE.Vector3(0, 1, 0);
    const upHit = this.raycast(upOrigin, upDir, 1.75);
    if (upHit && upHit.dist < 1.65) {
      return false;
    }

    // 2. 8-direction horizontal raycast clearance check across body heights [0.35m, 1.0m, 1.68m]
    const dirs8: Array<[number, number]> = [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
      [0.7071, 0.7071],
      [0.7071, -0.7071],
      [-0.7071, 0.7071],
      [-0.7071, -0.7071],
    ];
    const checkHeights = [footY + 0.35, footY + 1.0, footY + 1.68];
    const rayOrig = new THREE.Vector3();
    const rayDir = new THREE.Vector3();
    let cardinalTightHits = 0;

    for (let h = 0; h < checkHeights.length; h++) {
      const cy = checkHeights[h];
      rayOrig.set(x, cy, z);
      for (let d = 0; d < dirs8.length; d++) {
        rayDir.set(dirs8[d][0], 0, dirs8[d][1]);
        const hit = this.raycast(rayOrig, rayDir, h === 1 && d < 4 ? Math.max(radius + 0.05, 1.45) : radius + 0.05);
        if (hit && hit.dist < radius) {
          return false;
        }
        if (h === 1 && d < 4 && hit && hit.dist < 1.35) {
          cardinalTightHits++;
        }
      }
    }

    // Reject hollow sealed box/pillar interiors where all 4 cardinal walls close in tightly
    if (cardinalTightHits >= 4) {
      const tallUpHit = this.raycast(upOrigin, upDir, 3.8);
      if (tallUpHit) return false;
    }

    // 3. Direct triangle & bounding-box cylinder overlap check against wall/steep geometry
    const bodyMinY = footY + 0.3;
    const bodyMaxY = footY + 1.8;
    const radSq = radius * radius;
    const minCx = Math.floor((x - radius) / CELL_SIZE);
    const maxCx = Math.floor((x + radius) / CELL_SIZE);
    const minCz = Math.floor((z - radius) / CELL_SIZE);
    const maxCz = Math.floor((z + radius) / CELL_SIZE);

    this.stampCounter++;
    if (this.stampCounter >= 0xfffffffe) {
      this.visitedStamp.fill(0);
      this.stampCounter = 1;
    }
    const stamp = this.stampCounter;

    for (let gx = minCx; gx <= maxCx; gx++) {
      for (let gz = minCz; gz <= maxCz; gz++) {
        const arr = this.allCells.get(cellKey(gx, gz));
        if (!arr) continue;

        for (let i = 0; i < arr.length; i++) {
          const tIdx = arr[i];
          if (this.visitedStamp[tIdx] === stamp) continue;
          this.visitedStamp[tIdx] = stamp;

          const o = tIdx * TRI_STRIDE;
          const triMinY = this.tris[o + 12];
          const triMaxY = this.tris[o + 13];
          if (triMaxY < bodyMinY || triMinY > bodyMaxY) continue;

          const ax = this.tris[o], ay = this.tris[o + 1], az = this.tris[o + 2];
          const bx = this.tris[o + 3], by = this.tris[o + 4], bz = this.tris[o + 5];
          const cx = this.tris[o + 6], cy = this.tris[o + 7], cz = this.tris[o + 8];

          if (
            x + radius < Math.min(ax, bx, cx) ||
            x - radius > Math.max(ax, bx, cx) ||
            z + radius < Math.min(az, bz, cz) ||
            z - radius > Math.max(az, bz, cz)
          ) {
            continue;
          }

          // Sample at 3 heights inside the character capsule to catch both vertical walls & protruding shelves
          const sampleYs = [
            Math.max(bodyMinY, Math.min(bodyMaxY, footY + 0.45)),
            Math.max(bodyMinY, Math.min(bodyMaxY, footY + 1.05)),
            Math.max(bodyMinY, Math.min(bodyMaxY, footY + 1.65)),
          ];
          for (let sy = 0; sy < sampleYs.length; sy++) {
            const cp = closestPointOnTriangle(x, sampleYs[sy], z, ax, ay, az, bx, by, bz, cx, cy, cz);
            if (cp[1] < bodyMinY - 0.05 || cp[1] > bodyMaxY + 0.05) continue;
            const dx = x - cp[0];
            const dz = z - cp[2];
            if (dx * dx + dz * dz < radSq) {
              return false;
            }
          }
        }
      }
    }

    return true;
  }

  /**
   * Finds a verified, unobstructed, walkable floor spawn coordinate for `candidate`.
   * - Snaps to safe walkable floor (|normal.y| >= 0.7) at groundY + 0.1m
   * - Verifies 0.8m horizontal clearance (0.3m..1.8m height) + ceiling clearance
   * - If blocked, spiral-searches radius 1m..8m (and extended 10m..16m fallback) for an open floor spot
   * - Enforces >= minSpacing (1.5m) separation from all `occupiedPositions`
   */
  public findSafeSpawnPoint(
    candidate: { x: number; y: number; z: number },
    occupiedPositions: Array<{ x: number; y?: number; z: number }> = [],
    options?: {
      clearanceRadius?: number;
      minSpacing?: number;
      maxSearchRadius?: number;
    }
  ): { x: number; y: number; z: number } {
    const clearanceRadius = options?.clearanceRadius ?? 0.8;
    const minSpacing = options?.minSpacing ?? 1.5;
    const maxSearchRadius = options?.maxSearchRadius ?? 8.0;

    const isSpaced = (x: number, z: number, spacing: number): boolean => {
      const spSq = spacing * spacing;
      for (let i = 0; i < occupiedPositions.length; i++) {
        const dx = x - occupiedPositions[i].x;
        const dz = z - occupiedPositions[i].z;
        if (dx * dx + dz * dz < spSq) return false;
      }
      return true;
    };

    const tryPoint = (
      x: number,
      z: number,
      refY: number,
      rad: number,
      spacing: number
    ): { x: number; y: number; z: number } | null => {
      if (!isSpaced(x, z, spacing)) return null;
      const gy = this.findSafeGroundY(x, z, refY);
      if (gy === null) return null;
      if (!this.isSpawnPositionClear(x, gy, z, rad)) return null;
      return { x, y: gy, z };
    };

    // 1. Check original candidate coordinate first
    const direct = tryPoint(candidate.x, candidate.z, candidate.y, clearanceRadius, minSpacing);
    if (direct) return direct;

    // 2. Spiral ring search from 1m up to maxSearchRadius (8m)
    const rings: number[] = [];
    for (let r = 1.0; r <= maxSearchRadius + 0.01; r += 0.9) {
      rings.push(Math.min(maxSearchRadius, r));
    }
    const anglesPerRing = 16;

    for (let ri = 0; ri < rings.length; ri++) {
      const r = rings[ri];
      const phase = (ri % 2) * (Math.PI / anglesPerRing);
      for (let ai = 0; ai < anglesPerRing; ai++) {
        const theta = phase + (ai / anglesPerRing) * Math.PI * 2;
        const tx = candidate.x + Math.cos(theta) * r;
        const tz = candidate.z + Math.sin(theta) * r;
        const found = tryPoint(tx, tz, candidate.y, clearanceRadius, minSpacing);
        if (found) return found;
      }
    }

    // 3. Extended search 9m..16m (in case a raw coordinate was deep inside a large building)
    for (let r = maxSearchRadius + 1.5; r <= 16.0; r += 1.8) {
      for (let ai = 0; ai < 16; ai++) {
        const theta = (ai / 16) * Math.PI * 2;
        const tx = candidate.x + Math.cos(theta) * r;
        const tz = candidate.z + Math.sin(theta) * r;
        const found = tryPoint(tx, tz, candidate.y, clearanceRadius, minSpacing);
        if (found) return found;
      }
    }

    // 4. Last-resort fallback with slightly smaller clearance (0.58m) so character still spawns outside walls
    for (let r = 0; r <= 12.0; r += 1.2) {
      const count = r === 0 ? 1 : 12;
      for (let ai = 0; ai < count; ai++) {
        const theta = (ai / count) * Math.PI * 2;
        const tx = candidate.x + Math.cos(theta) * r;
        const tz = candidate.z + Math.sin(theta) * r;
        const found = tryPoint(tx, tz, candidate.y, 0.58, Math.min(1.5, minSpacing));
        if (found) return found;
      }
    }

    // Absolute fallback: ground-snap + horizontal collision pushout
    const fallbackY = this.findSafeGroundY(candidate.x, candidate.z, candidate.y) ?? this.bounds.floorY + 0.1;
    const v = new THREE.Vector3(candidate.x, fallbackY, candidate.z);
    this.resolveHorizontalCollision(v, 0.75, 1.8);
    const snappedAfter = this.findSafeGroundY(v.x, v.z, v.y) ?? fallbackY;
    return { x: v.x, y: snappedAfter, z: v.z };
  }

  /**
   * Validates and auto-relocates an entire spawn list, ensuring every point has safe floor grounding,
   * full wall/ceiling clearance, and >= minSpacing (1.5m) separation from all prior spawns.
   */
  public validateSpawnList(
    spawns: Array<{ x: number; y: number; z: number }>,
    alreadyOccupied: Array<{ x: number; y?: number; z: number }> = [],
    minSpacing = 1.5
  ): Array<{ x: number; y: number; z: number }> {
    const occupied = [...alreadyOccupied];
    const validated: Array<{ x: number; y: number; z: number }> = [];
    for (let i = 0; i < spawns.length; i++) {
      const safe = this.findSafeSpawnPoint(spawns[i], occupied, {
        clearanceRadius: 0.8,
        minSpacing,
        maxSearchRadius: 8.0,
      });
      validated.push(safe);
      occupied.push(safe);
    }
    return validated;
  }
}

// Allocation-free scratch return for closestPointOnTriangle
const _cpOut: [number, number, number] = [0, 0, 0];

function closestPointOnTriangle(
  px: number, py: number, pz: number,
  ax: number, ay: number, az: number,
  bx: number, by: number, bz: number,
  cx: number, cy: number, cz: number
): [number, number, number] {
  const abx = bx - ax, aby = by - ay, abz = bz - az;
  const acx = cx - ax, acy = cy - ay, acz = cz - az;
  const apx = px - ax, apy = py - ay, apz = pz - az;

  const d1 = abx * apx + aby * apy + abz * apz;
  const d2 = acx * apx + acy * apy + acz * apz;
  if (d1 <= 0 && d2 <= 0) {
    _cpOut[0] = ax; _cpOut[1] = ay; _cpOut[2] = az;
    return _cpOut;
  }

  const bpx = px - bx, bpy = py - by, bpz = pz - bz;
  const d3 = abx * bpx + aby * bpy + abz * bpz;
  const d4 = acx * bpx + acy * bpy + acz * bpz;
  if (d3 >= 0 && d4 <= d3) {
    _cpOut[0] = bx; _cpOut[1] = by; _cpOut[2] = bz;
    return _cpOut;
  }

  const vc = d1 * d4 - d3 * d2;
  if (vc <= 0 && d1 >= 0 && d3 <= 0) {
    const v = d1 / (d1 - d3);
    _cpOut[0] = ax + v * abx; _cpOut[1] = ay + v * aby; _cpOut[2] = az + v * abz;
    return _cpOut;
  }

  const cpx = px - cx, cpy = py - cy, cpz = pz - cz;
  const d5 = abx * cpx + aby * cpy + abz * cpz;
  const d6 = acx * cpx + acy * cpy + acz * cpz;
  if (d6 >= 0 && d5 <= d6) {
    _cpOut[0] = cx; _cpOut[1] = cy; _cpOut[2] = cz;
    return _cpOut;
  }

  const vb = d5 * d2 - d1 * d6;
  if (vb <= 0 && d2 >= 0 && d6 <= 0) {
    const w = d2 / (d2 - d6);
    _cpOut[0] = ax + w * acx; _cpOut[1] = ay + w * acy; _cpOut[2] = az + w * acz;
    return _cpOut;
  }

  const va = d3 * d6 - d5 * d4;
  if (va <= 0 && d4 - d3 >= 0 && d5 - d6 >= 0) {
    const w = (d4 - d3) / ((d4 - d3) + (d5 - d6));
    _cpOut[0] = bx + w * (cx - bx); _cpOut[1] = by + w * (cy - by); _cpOut[2] = bz + w * (cz - bz);
    return _cpOut;
  }

  const denom = 1 / (va + vb + vc);
  const v = vb * denom;
  const w = vc * denom;
  _cpOut[0] = ax + abx * v + acx * w;
  _cpOut[1] = ay + aby * v + acy * w;
  _cpOut[2] = az + abz * v + acz * w;
  return _cpOut;
}

export interface DriveMapArena {
  mapId: string;
  meta: DriveMapMeta;
  group: THREE.Group;
  physics: DriveMapPhysics;
  dispose: () => void;
}

/**
 * Checks whether an embedded GLB texture image is a solid-white/near-white placeholder mask
 * (mean luminance > 0.87) that would cause blown-out white surfaces on the 3D map.
 */
function isBlownWhiteTexture(tex: THREE.Texture | null | undefined): boolean {
  const img = tex?.image as
    | HTMLImageElement
    | ImageBitmap
    | HTMLCanvasElement
    | undefined;
  if (!img || typeof document === 'undefined') return false;
  try {
    const c = document.createElement('canvas');
    c.width = 8;
    c.height = 8;
    const ctx = c.getContext('2d');
    if (!ctx) return false;
    ctx.drawImage(img as CanvasImageSource, 0, 0, 8, 8);
    const data = ctx.getImageData(0, 0, 8, 8).data;
    let sum = 0;
    for (let i = 0; i < data.length; i += 4) {
      sum += (data[i] * 0.299 + data[i + 1] * 0.587 + data[i + 2] * 0.114) / 255;
    }
    return sum / 64 > 0.87;
  } catch {
    return false;
  }
}

/**
 * Picks grounded, non-blown-out VALORANT architectural PBR colors for untextured map materials
 * based on Riot's material naming conventions (eliminates Blender's blinding default [0.8, 0.8, 0.8] linear gray).
 */
function pickArchitecturalFallbackStyle(matName: string): {
  hex: number;
  roughness: number;
  metalness: number;
} {
  const n = (matName || '').toLowerCase();
  if (/wood|plank|crate|door|beam|barrel|pole|boat|bench|railing/.test(n)) {
    return { hex: 0x7a5c44, roughness: 0.86, metalness: 0.04 };
  }
  if (/terracotta|roof|clay|pot|brick|rust|copper|pig|red|crimson/.test(n)) {
    return { hex: 0x995d46, roughness: 0.84, metalness: 0.06 };
  }
  if (/moss|vine|tree|foliage|leaf|leaves|grass|bush|plant|olive|hedge|ivy/.test(n)) {
    return { hex: 0x4b6845, roughness: 0.9, metalness: 0.02 };
  }
  if (/metal|tech|generator|solar|pipe|iron|steel|vent|antenna|trim|gate|frame|radianite|kingdom|teleporter/.test(n)) {
    return { hex: 0x525c68, roughness: 0.58, metalness: 0.34 };
  }
  if (/glass|window|stain|crystal|ice|snow|water|canal/.test(n)) {
    return { hex: 0x4c6e7d, roughness: 0.38, metalness: 0.16 };
  }
  if (/tarp|fabric|cloth|banner|sack|laundry|awning|flag|canvas|sand|grain|desert/.test(n)) {
    return { hex: 0x9e8868, roughness: 0.9, metalness: 0.02 };
  }
  if (/stone|cobble|tile|floor|pave|statue|marble|pillar|column|arch|wall|concrete|plaster|stucco/.test(n)) {
    return { hex: 0x8e867a, roughness: 0.88, metalness: 0.04 };
  }
  return { hex: 0x847c70, roughness: 0.88, metalness: 0.05 };
}

function configureHighQualityTexture(
  tex: THREE.Texture | null | undefined,
  maxAniso: number,
  isColorTexture: boolean
): void {
  if (!tex) return;
  tex.colorSpace = isColorTexture ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.anisotropy = Math.max(1, maxAniso);
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.needsUpdate = true;
}

/**
 * Optimizes a loaded 3D map material for crisp high-fidelity PBR rendering:
 * - SRGBColorSpace on albedo (map) & emissiveMap
 * - Full hardware anisotropic filtering + LinearMipmapLinearFilter on ALL texture channels
 * - Balanced roughness / metalness / envMapIntensity (prevents whiteout, dark crush, or plastic glare)
 */
export function sanitizeDriveMapMaterial(
  mat: THREE.Material,
  fallbackName = '',
  maxAniso = 4
): void {
  mat.side = THREE.DoubleSide;
  if (mat instanceof THREE.MeshStandardMaterial) {
    // Configure non-color data maps with full anisotropy & mipmaps
    configureHighQualityTexture(mat.normalMap, maxAniso, false);
    configureHighQualityTexture(mat.roughnessMap, maxAniso, false);
    configureHighQualityTexture(mat.metalnessMap, maxAniso, false);
    configureHighQualityTexture(mat.aoMap, maxAniso, false);

    // Preserve legitimate emissive maps in sRGB; strip blown-white masks or leaked emissives
    if (mat.emissiveMap && !isBlownWhiteTexture(mat.emissiveMap)) {
      configureHighQualityTexture(mat.emissiveMap, maxAniso, true);
      mat.emissiveIntensity = Math.min(Math.max(0.25, mat.emissiveIntensity || 0.7), 0.9);
    } else {
      if (mat.emissiveMap) {
        mat.emissiveMap.dispose();
        mat.emissiveMap = null;
      }
      mat.emissive.setHex(0x000000);
      mat.emissiveIntensity = 0;
    }

    // Balanced PMREM IBL intensity for natural sky/ground reflection without washing out shadows
    mat.envMapIntensity = 0.58;

    const hasValidTexture = Boolean(mat.map) && !isBlownWhiteTexture(mat.map);
    if (hasValidTexture && mat.map) {
      configureHighQualityTexture(mat.map, maxAniso, true);
      // Keep albedo vibrant and natural while preventing pure-white clipping under sunlight
      const lum = mat.color.r * 0.299 + mat.color.g * 0.587 + mat.color.b * 0.114;
      if (lum > 0.94) {
        mat.color.setHex(0xedeae2);
      }
      // Keep architectural surfaces crisp & realistic without plastic glare
      if (mat.roughnessMap) {
        mat.roughness = Math.max(0.55, Math.min(1.0, mat.roughness || 0.9));
      } else {
        mat.roughness = Math.max(0.52, Math.min(0.92, mat.roughness > 0 ? mat.roughness : 0.8));
      }
      mat.metalness = Math.max(0, Math.min(0.58, Number.isFinite(mat.metalness) ? mat.metalness : 0.08));
    } else {
      if (mat.map) {
        mat.map.dispose();
        mat.map = null;
      }
      const style = pickArchitecturalFallbackStyle(mat.name || fallbackName);
      mat.color.setHex(style.hex);
      mat.roughness = style.roughness;
      mat.metalness = style.metalness;
    }
    mat.needsUpdate = true;
  } else if ('map' in mat && (mat as THREE.MeshBasicMaterial).map) {
    const bm = mat as THREE.MeshBasicMaterial;
    configureHighQualityTexture(bm.map, maxAniso, true);
    bm.needsUpdate = true;
  }
}

/**
 * Optimizes a loaded GLB scene by collapsing identical (geometry, material) Mesh nodes
 * into THREE.InstancedMesh objects (~10x fewer WebGL draw calls -> smooth 60 FPS).
 */
function buildInstancedSceneGroup(
  rawScene: THREE.Object3D,
  maxAniso: number,
  isSoftwareGl: boolean
): THREE.Group {
  rawScene.updateMatrixWorld(true);
  const outGroup = new THREE.Group();
  outGroup.name = 'DriveMapInstancedGroup';

  const buckets = new Map<
    string,
    { geo: THREE.BufferGeometry; mat: THREE.Material; matrices: THREE.Matrix4[]; castShadow: boolean }
  >();

  const tunedMats = new Set<THREE.Material>();

  rawScene.traverse((obj) => {
    if (!(obj instanceof THREE.Mesh) || !obj.geometry) return;
    const mat = Array.isArray(obj.material) ? obj.material[0] : obj.material;
    if (!mat) return;

    if (!tunedMats.has(mat)) {
      tunedMats.add(mat);
      sanitizeDriveMapMaterial(mat, obj.name || '', maxAniso);
    }

    if (!obj.geometry.boundingBox) {
      obj.geometry.computeBoundingBox();
    }
    const geoSize = obj.geometry.boundingBox
      ? obj.geometry.boundingBox.getSize(new THREE.Vector3())
      : null;
    const isStructuralCaster = Boolean(geoSize && geoSize.y > 0.55 && Math.max(geoSize.x, geoSize.z) < 95);

    const key = `${obj.geometry.uuid}_${mat.uuid}`;
    let bucket = buckets.get(key);
    if (!bucket) {
      bucket = { geo: obj.geometry, mat, matrices: [], castShadow: isStructuralCaster };
      buckets.set(key, bucket);
    }
    bucket.matrices.push(obj.matrixWorld.clone());
  });

  buckets.forEach(({ geo, mat, matrices, castShadow }) => {
    if (matrices.length === 1) {
      const mesh = new THREE.Mesh(geo, mat);
      mesh.applyMatrix4(matrices[0]);
      mesh.frustumCulled = true;
      mesh.matrixAutoUpdate = false;
      mesh.updateMatrix();
      mesh.receiveShadow = !isSoftwareGl;
      mesh.castShadow = !isSoftwareGl && castShadow;
      outGroup.add(mesh);
    } else {
      const im = new THREE.InstancedMesh(geo, mat, matrices.length);
      for (let i = 0; i < matrices.length; i++) {
        im.setMatrixAt(i, matrices[i]);
      }
      im.instanceMatrix.needsUpdate = true;
      im.computeBoundingSphere();
      im.frustumCulled = true;
      im.matrixAutoUpdate = false;
      im.updateMatrix();
      im.receiveShadow = !isSoftwareGl;
      im.castShadow = !isSoftwareGl && castShadow && matrices.length <= 160;
      outGroup.add(im);
    }
  });

  return outGroup;
}

/**
 * Adds subtle glowing VALORANT Site A / Site B ground boundary rings & pillars on the real Drive map.
 */
function addSiteMarkersToGroup(group: THREE.Group, meta: DriveMapMeta) {
  for (const site of meta.sites) {
    const color = site.id === 'A' ? 0x65e8cb : site.id === 'B' ? 0xff4655 : 0xfacc15;
    const ringGeo = new THREE.RingGeometry(site.radius - 0.18, site.radius, 40);
    ringGeo.rotateX(-Math.PI / 2);
    const ringMat = new THREE.MeshBasicMaterial({
      color,
      transparent: true,
      opacity: 0.72,
      side: THREE.DoubleSide,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });
    const ring = new THREE.Mesh(ringGeo, ringMat);
    ring.position.set(site.x, site.y + 0.08, site.z);
    group.add(ring);

    const discGeo = new THREE.CircleGeometry(site.radius - 0.2, 32);
    discGeo.rotateX(-Math.PI / 2);
    const discMat = new THREE.MeshBasicMaterial({
      color,
      transparent: true,
      opacity: 0.11,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const disc = new THREE.Mesh(discGeo, discMat);
    disc.position.set(site.x, site.y + 0.06, site.z);
    group.add(disc);
  }
}

function createGltfLoader(): { loader: GLTFLoader; draco: DRACOLoader } {
  const loader = new GLTFLoader();
  const draco = new DRACOLoader();
  draco.setDecoderPath('https://www.gstatic.com/draco/versioned/decoders/1.5.7/');
  loader.setDRACOLoader(draco);
  loader.setMeshoptDecoder(MeshoptDecoder);
  return { loader, draco };
}

async function fetchBinaryWithProgress(
  url: string,
  onDownloadRatio: (ratio: number, loadedBytes: number, totalBytes: number) => void
): Promise<{ buffer: ArrayBuffer; status: number }> {
  const res = await fetch(url, { cache: 'default' });
  const status = res.status;
  if (!res.ok) {
    throw Object.assign(new Error(`HTTP ${status} ${res.statusText || 'Failed'}`), {
      httpStatus: status,
      requestUrl: url,
    });
  }
  const contentType = (res.headers.get('content-type') || '').toLowerCase();
  if (contentType.includes('text/html')) {
    throw Object.assign(
      new Error(`GLBファイルではなくHTMLが返却されました (Content-Type: ${contentType})`),
      { httpStatus: status, requestUrl: url }
    );
  }

  const totalBytes = Number(res.headers.get('content-length') || '0');
  if (!res.body || typeof res.body.getReader !== 'function') {
    const buffer = await res.arrayBuffer();
    onDownloadRatio(1, buffer.byteLength, buffer.byteLength);
    return { buffer, status };
  }

  const reader = res.body.getReader();
  const chunks: Uint8Array[] = [];
  let loadedBytes = 0;

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    if (value) {
      chunks.push(value);
      loadedBytes += value.byteLength;
      const ratio = totalBytes > 0 ? Math.min(1, loadedBytes / totalBytes) : Math.min(0.95, loadedBytes / (18 * 1024 * 1024));
      onDownloadRatio(ratio, loadedBytes, totalBytes);
    }
  }

  const merged = new Uint8Array(loadedBytes);
  let offset = 0;
  for (const ch of chunks) {
    merged.set(ch, offset);
    offset += ch.byteLength;
  }

  // Verify GLB magic header ("glTF" = 0x46546C67)
  if (merged.byteLength >= 4) {
    const magic = new DataView(merged.buffer).getUint32(0, true);
    if (magic !== 0x46546c67) {
      throw Object.assign(
        new Error('ダウンロードしたデータが有効なバイナリGLB形式ではありません（破損またはリダイレクトの可能性）'),
        { httpStatus: status, requestUrl: url }
      );
    }
  }

  onDownloadRatio(1, loadedBytes, totalBytes || loadedBytes);
  return { buffer: merged.buffer, status };
}

/**
 * Loads a real 3D map (.glb + .meta.json under public/models/maps/) for direct FPS combat!
 * Reports 0–100% progress and returns concrete error metadata (URL, HTTP status, detail) on failure.
 */
export async function loadDriveMapArena(
  mapId: MapId | string,
  maxAniso: number,
  isSoftwareGl: boolean,
  onProgress?: (status: string, percent: number) => void
): Promise<DriveMapLoadResult> {
  let draco: DRACOLoader | null = null;
  const metaUrl = withBaseUrl(`models/maps/drive_${mapId}.meta.json`);
  let activeUrl = metaUrl;

  try {
    onProgress?.(`3Dマップ (${mapId.toUpperCase()}) メタデータを読み込み中...`, 4);
    let meta: DriveMapMeta | null = null;

    const metaRes = await fetch(metaUrl, { cache: 'default' });
    const metaCt = (metaRes.headers.get('content-type') || '').toLowerCase();
    if (metaRes.ok && !metaCt.includes('text/html')) {
      meta = (await metaRes.json()) as DriveMapMeta;
    } else if (!DRIVE_GLB_MAP_IDS.has(mapId)) {
      // Optional on-demand backend compilation when running local Express server
      onProgress?.(`3Dマップ (${mapId.toUpperCase()}) の変換を確認中...`, 8);
      const compUrl = withBaseUrl(`api/drive-maps/compile/${encodeURIComponent(mapId)}`);
      activeUrl = compUrl;
      const compRes = await fetch(compUrl, { method: 'POST' });
      if (!compRes.ok) {
        const detail = `メタデータが見つかりません (${metaUrl}: HTTP ${metaRes.status})`;
        console.error('[driveMapArena] Meta fetch failed:', { mapId, url: metaUrl, status: metaRes.status, detail });
        return { arena: null, error: { url: metaUrl, status: metaRes.status, detail } };
      }
      const compJson = (await compRes.json()) as { ok: boolean; meta?: DriveMapMeta };
      if (!compJson.ok || !compJson.meta) {
        const detail = `サーバーからのマップメタデータ生成に失敗しました (${mapId})`;
        console.error('[driveMapArena] Compile failed:', { mapId, url: compUrl, status: compRes.status, detail });
        return { arena: null, error: { url: compUrl, status: compRes.status, detail } };
      }
      meta = compJson.meta;
    } else {
      const detail = `マップメタデータの読み込みに失敗しました (HTTP ${metaRes.status} / Content-Type: ${metaCt || 'unknown'})`;
      console.error('[driveMapArena] Bundled GLB meta fetch failed:', {
        mapId,
        url: metaUrl,
        status: metaRes.status,
        detail,
      });
      return { arena: null, error: { url: metaUrl, status: metaRes.status, detail } };
    }

    const glbUrl = withBaseUrl(meta.glbUrl || `models/maps/drive_${mapId}.glb`);
    activeUrl = glbUrl;
    onProgress?.(`3Dマップ (${mapId.toUpperCase()}) GLBモデルをダウンロード中...`, 10);

    const { buffer } = await fetchBinaryWithProgress(glbUrl, (ratio, loadedBytes, totalBytes) => {
      const pct = 10 + Math.round(ratio * 66); // 10% -> 76%
      const mbLoaded = (loadedBytes / (1024 * 1024)).toFixed(1);
      const mbTotal = totalBytes > 0 ? ` / ${(totalBytes / (1024 * 1024)).toFixed(1)} MB` : ' MB';
      onProgress?.(`3Dマップ (${mapId.toUpperCase()}) ダウンロード中 (${mbLoaded}${mbTotal})`, pct);
    });

    onProgress?.(`DRACO / Meshopt デコード＆テクスチャ最適化中...`, 80);
    await MeshoptDecoder.ready;
    const created = createGltfLoader();
    draco = created.draco;
    const baseDir = glbUrl.slice(0, glbUrl.lastIndexOf('/') + 1);
    const gltf = await created.loader.parseAsync(buffer, baseDir);

    onProgress?.(`PBRマテリアル・異方性フィルタリング＆シャドウ最適化中...`, 88);
    const instancedGroup = buildInstancedSceneGroup(gltf.scene, maxAniso, isSoftwareGl);

    // Ensure valid bounding box & floor grounding alignment
    const worldBox = new THREE.Box3().setFromObject(instancedGroup);
    if (!Number.isFinite(worldBox.min.y) || worldBox.isEmpty()) {
      throw new Error('読み込んだGLB内に描画可能な3Dメッシュが見つかりませんでした');
    }

    onProgress?.(`衝突判定メッシュ & ナビゲーション構築中 (${meta.placedObjects}オブジェクト)...`, 94);
    const physics = new DriveMapPhysics(instancedGroup, meta.bounds);

    // Validate & auto-relocate ALL spawn points (ground snap + 0.8m wall/ceiling clearance + >=1.5m spacing)
    const safeAttackerSpawns = physics.validateSpawnList(meta.attackerSpawns, [], 1.75);
    const safeDefenderSpawns = physics.validateSpawnList(meta.defenderSpawns, safeAttackerSpawns, 1.75);
    const safeDeathmatchSpawns = physics.validateSpawnList(meta.deathmatchSpawns, [], 2.4);
    const groundedMeta: DriveMapMeta = {
      ...meta,
      glbUrl,
      attackerSpawns: safeAttackerSpawns,
      defenderSpawns: safeDefenderSpawns,
      deathmatchSpawns: safeDeathmatchSpawns,
    };

    addSiteMarkersToGroup(instancedGroup, groundedMeta);

    // Subtle safety floor beneath the map bounds so nothing ever looks like a dark void under cracks
    const safetyFloor = new THREE.Mesh(
      new THREE.PlaneGeometry(420, 420),
      new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.95, metalness: 0.02 })
    );
    safetyFloor.rotation.x = -Math.PI / 2;
    safetyFloor.position.y = groundedMeta.bounds.floorY - 10;
    safetyFloor.matrixAutoUpdate = false;
    safetyFloor.updateMatrix();
    instancedGroup.add(safetyFloor);

    const dispose = () => {
      disposeObject3D(instancedGroup, { disposeShared: true });
    };

    onProgress?.(`3Dマップ (${mapId.toUpperCase()}) ロード完了`, 100);

    return {
      arena: {
        mapId,
        meta: groundedMeta,
        group: instancedGroup,
        physics,
        dispose,
      },
    };
  } catch (err) {
    const anyErr = err as { httpStatus?: number; requestUrl?: string; message?: string };
    const status = typeof anyErr?.httpStatus === 'number' ? anyErr.httpStatus : null;
    const url = anyErr?.requestUrl || activeUrl;
    const detail = err instanceof Error ? err.message : String(err || '不明なエラー');
    console.error(`[driveMapArena] 3Dマップ読み込み失敗 (${mapId}):`, {
      mapId,
      url,
      status,
      detail,
      err,
    });
    return {
      arena: null,
      error: { url, status, detail },
    };
  } finally {
    draco?.dispose();
  }
}

/**
 * Loads ANY custom .glb/.gltf ArrayBuffer (e.g. uploaded locally or picked from Google Drive OAuth)
 * directly into a live combat-ready DriveMapArena with automatic floor normalization,
 * collision physics, spawns, sites, and bot waypoints!
 */
export async function buildCustomGlbCombatArena(
  buffer: ArrayBuffer,
  label: string,
  maxAniso: number,
  isSoftwareGl: boolean
): Promise<DriveMapArena> {
  const { loader, draco } = createGltfLoader();
  let gltf;
  try {
    gltf = await loader.parseAsync(buffer, '');
  } finally {
    draco.dispose();
  }
  const rawRoot = gltf.scene;
  rawRoot.updateMatrixWorld(true);

  // Normalize custom GLB scale & center onto playable arena dimensions (~60-90m across, floor at Y=0)
  const box = new THREE.Box3().setFromObject(rawRoot);
  const size = new THREE.Vector3();
  const center = new THREE.Vector3();
  box.getSize(size);
  box.getCenter(center);

  const horizSpan = Math.max(size.x, size.z, 1);
  let scaleFactor = 1.0;
  if (horizSpan < 22) scaleFactor = 56 / horizSpan;
  else if (horizSpan > 240) scaleFactor = 96 / horizSpan;

  rawRoot.scale.multiplyScalar(scaleFactor);
  rawRoot.position.set(
    -center.x * scaleFactor,
    -box.min.y * scaleFactor,
    -center.z * scaleFactor
  );
  rawRoot.updateMatrixWorld(true);

  const instancedGroup = buildInstancedSceneGroup(rawRoot, maxAniso, isSoftwareGl);
  const finalBox = new THREE.Box3().setFromObject(instancedGroup);

  const minX = Math.max(-68, finalBox.min.x + 2);
  const maxX = Math.min(68, finalBox.max.x - 2);
  const minZ = Math.max(-68, finalBox.min.z + 2);
  const maxZ = Math.min(68, finalBox.max.z - 2);
  const bounds = { minX, maxX, minZ, maxZ, floorY: 0 };

  const physics = new DriveMapPhysics(instancedGroup, bounds);

  // Sample grid to discover real walkable points inside the custom GLB
  const walkable: Array<{ x: number; y: number; z: number }> = [];
  const stepX = Math.max(2.5, (maxX - minX) / 20);
  const stepZ = Math.max(2.5, (maxZ - minZ) / 20);
  for (let x = minX + 2; x <= maxX - 2; x += stepX) {
    for (let z = minZ + 2; z <= maxZ - 2; z += stepZ) {
      const hy = physics.getGroundHeight(x, z, finalBox.max.y + 1, finalBox.max.y + 4);
      if (hy !== null && hy < finalBox.min.y + (finalBox.max.y - finalBox.min.y) * 0.65) {
        walkable.push({ x, y: hy + 0.12, z });
      }
    }
  }
  if (walkable.length < 6) {
    walkable.push(
      { x: 0, y: 0.2, z: 18 },
      { x: -4, y: 0.2, z: 18 },
      { x: 4, y: 0.2, z: 18 },
      { x: 0, y: 0.2, z: -18 },
      { x: -4, y: 0.2, z: -18 },
      { x: 4, y: 0.2, z: -18 },
      { x: -14, y: 0.2, z: 0 },
      { x: 14, y: 0.2, z: 0 }
    );
  }

  const byZ = [...walkable].sort((a, b) => a.z - b.z);
  const byX = [...walkable].sort((a, b) => a.x - b.x);
  const defSpawns = byZ.slice(0, 5);
  const atkSpawns = byZ.slice(-5).reverse();
  const siteAPt = byX[Math.floor(byX.length * 0.18)] || walkable[0];
  const siteBPt = byX[Math.floor(byX.length * 0.82)] || walkable[walkable.length - 1];

  const wpPool = walkable.slice(0, 14);
  const waypoints = wpPool.map((p, i) => ({
    id: `cwp_${i}`,
    x: p.x,
    y: p.y,
    z: p.z,
    neighbors: wpPool
      .map((q, j) => ({ j, d: Math.hypot(p.x - q.x, p.z - q.z) }))
      .filter((n) => n.j !== i)
      .sort((a, b) => a.d - b.d)
      .slice(0, 4)
      .map((n) => `cwp_${n.j}`),
  }));

  const safeAtkSpawns = physics.validateSpawnList(atkSpawns, [], 1.75);
  const safeDefSpawns = physics.validateSpawnList(defSpawns, safeAtkSpawns, 1.75);
  const safeDmSpawns = physics.validateSpawnList(wpPool.slice(0, 8), [], 2.4);

  const meta: DriveMapMeta = {
    mapId: `custom_${Date.now()}`,
    sourceBlend: label,
    glbUrl: '',
    uniqueMeshes: instancedGroup.children.length,
    placedObjects: instancedGroup.children.length,
    uniqueTriangles: physics.getTriangleCount(),
    embeddedTextures: 0,
    bounds,
    attackerSpawns: safeAtkSpawns,
    defenderSpawns: safeDefSpawns,
    deathmatchSpawns: safeDmSpawns,
    sites: [
      { id: 'A', label: 'SITE A', x: siteAPt.x, y: siteAPt.y, z: siteAPt.z, radius: 5.5 },
      { id: 'B', label: 'SITE B', x: siteBPt.x, y: siteBPt.y, z: siteBPt.z, radius: 5.5 },
    ],
    waypoints,
  };

  addSiteMarkersToGroup(instancedGroup, meta);

  return {
    mapId: meta.mapId,
    meta,
    group: instancedGroup,
    physics,
    dispose: () => {
      disposeObject3D(instancedGroup, { disposeShared: true });
    },
  };
}

/**
 * Loads any of the 11 ValTrainer true-scale 3D maps (Haven / Split / Ascent / Bind / Breeze /
 * Icebox / Lotus / Sunset / Abyss / Corrode / Summit) directly into a live playable FPS combat
 * arena with floor normalization (including Abyss), exact DriveMapPhysics collision/raycasting,
 * ground-snapped team spawns, glowing bomb site, and connected bot navigation waypoints.
 */
export async function loadValTrainerCombatArena(
  mapId: MapId | string,
  maxAniso: number,
  isSoftwareGl: boolean,
  onProgress?: (status: string) => void
): Promise<DriveMapArena | null> {
  const entry = VALTRAINER_MAP_CATALOG.find((m) => m.key === mapId);
  if (!entry) return null;

  try {
    onProgress?.(`実寸3Dマップ (${entry.map} / ${entry.labelJa}) を読み込み中...`);
    let loaded;
    try {
      loaded = await loadValTrainerMapData(entry.key, 'local');
    } catch {
      loaded = await loadValTrainerMapData(entry.key, 'auto');
    }
    const data = loaded.data;

    onProgress?.(`3Dマップ (${entry.map}) ジオメトリ＆衝突判定を構築中...`);
    const built = buildValTrainerMapGroup(
      data,
      isSoftwareGl ? 2 : Math.min(8, maxAniso),
      false
    );

    // Normalize Y so main playable floor sits cleanly at Y = 0 on ALL 11 maps (crucial for Abyss at Y=20)
    const baseY = Math.min(data.startFeet[1], data.choke[1]);
    built.root.position.y = -baseY;
    built.root.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        obj.receiveShadow = !isSoftwareGl;
        obj.castShadow = !isSoftwareGl && obj.userData.surf !== 'floor';
      }
    });
    built.root.updateMatrixWorld(true);

    const worldBox = new THREE.Box3().setFromObject(built.root);
    const bounds: DriveMapMeta['bounds'] = {
      minX: worldBox.min.x + 0.4,
      maxX: worldBox.max.x - 0.4,
      minZ: worldBox.min.z + 0.4,
      maxZ: worldBox.max.z - 0.4,
      floorY: 0,
    };

    const physics = new DriveMapPhysics(built.root, bounds);

    const startPt = {
      x: data.startFeet[0],
      y: data.startFeet[1] - baseY,
      z: data.startFeet[2],
    };
    const chokePt = {
      x: data.choke[0],
      y: data.choke[1] - baseY,
      z: data.choke[2],
    };
    const shiftedEnemies = data.enemies.map((e) => ({
      name: e.name,
      x: e.feet[0],
      y: e.feet[1] - baseY,
      z: e.feet[2],
    }));

    const snapSafe = (
      x: number,
      yHint: number,
      z: number
    ): { x: number; y: number; z: number } | null => {
      const gy = physics.getGroundHeight(x, z, yHint + 1.4, 1.8);
      if (gy === null) return null;
      const v = new THREE.Vector3(x, gy + 0.06, z);
      physics.resolveHorizontalCollision(v, 0.52, 1.65);
      const gy2 = physics.getGroundHeight(v.x, v.z, v.y + 0.9, 1.2);
      if (gy2 === null) return null;
      return { x: v.x, y: gy2 + 0.06, z: v.z };
    };

    const safeStart = snapSafe(startPt.x, startPt.y, startPt.z) ?? {
      x: startPt.x,
      y: startPt.y + 0.06,
      z: startPt.z,
    };
    const safeChoke = snapSafe(chokePt.x, chokePt.y, chokePt.z) ?? {
      x: chokePt.x,
      y: chokePt.y + 0.06,
      z: chokePt.z,
    };

    // Build 5 Attacker spawns spread around StartFeet oriented perpendicular to the push lane
    const fwdX = safeChoke.x - safeStart.x;
    const fwdZ = safeChoke.z - safeStart.z;
    const fwdLen = Math.hypot(fwdX, fwdZ) || 1;
    const ux = fwdX / fwdLen;
    const uz = fwdZ / fwdLen;
    const rx = -uz;
    const rz = ux;

    const atkOffsets: Array<[number, number]> = [
      [0, 0],
      [1.35, -0.25],
      [-1.35, -0.25],
      [0.75, -1.45],
      [-0.75, -1.45],
      [2.1, -0.9],
      [-2.1, -0.9],
    ];
    const attackerSpawns: Array<{ x: number; y: number; z: number }> = [];
    for (const [side, back] of atkOffsets) {
      if (attackerSpawns.length >= 5) break;
      const cand = snapSafe(
        safeStart.x + rx * side + ux * back,
        safeStart.y,
        safeStart.z + rz * side + uz * back
      );
      if (cand) attackerSpawns.push(cand);
    }
    while (attackerSpawns.length < 5) {
      attackerSpawns.push({ ...safeStart });
    }

    // Build 5 Defender spawns from real ValTrainer enemy positions (preferring deeper site/backsite positions)
    const snappedEnemies: Array<{ x: number; y: number; z: number; distFromAtk: number }> = [];
    for (const e of shiftedEnemies) {
      const s = snapSafe(e.x, e.y, e.z);
      if (!s) continue;
      snappedEnemies.push({
        ...s,
        distFromAtk: Math.hypot(s.x - safeStart.x, s.z - safeStart.z),
      });
    }
    snappedEnemies.sort((a, b) => b.distFromAtk - a.distFromAtk);

    const defenderSpawns: Array<{ x: number; y: number; z: number }> = [];
    for (const e of snappedEnemies) {
      if (defenderSpawns.length >= 5) break;
      const tooClose = defenderSpawns.some((d) => Math.hypot(d.x - e.x, d.z - e.z) < 2.2);
      if (!tooClose) {
        defenderSpawns.push({ x: e.x, y: e.y, z: e.z });
      }
    }
    for (const e of snappedEnemies) {
      if (defenderSpawns.length >= 5) break;
      defenderSpawns.push({ x: e.x, y: e.y, z: e.z });
    }
    while (defenderSpawns.length < 5) {
      defenderSpawns.push({ ...safeChoke });
    }

    // Deathmatch spawns combining Start, Choke, and distinct Defender spots
    const dmCandidates = [safeStart, safeChoke, ...snappedEnemies];
    const deathmatchSpawns: Array<{ x: number; y: number; z: number }> = [];
    for (const c of dmCandidates) {
      if (deathmatchSpawns.length >= 12) break;
      const tooClose = deathmatchSpawns.some((p) => Math.hypot(p.x - c.x, p.z - c.z) < 3.4);
      if (!tooClose) {
        deathmatchSpawns.push({ x: c.x, y: c.y, z: c.z });
      }
    }
    if (deathmatchSpawns.length < 4) {
      deathmatchSpawns.push(...attackerSpawns.slice(0, 2), ...defenderSpawns.slice(0, 2));
    }

    // Bomb Site placement (A / B / C parsed from ValTrainer drill route name)
    const siteLetter: 'A' | 'B' | 'C' = /C\s*Site/i.test(data.name)
      ? 'C'
      : /B\s*Site/i.test(data.name)
      ? 'B'
      : 'A';

    const groundEnemies = snappedEnemies.filter((e) => Math.abs(e.y - safeChoke.y) <= 1.8);
    const sitePool = groundEnemies.length > 0 ? groundEnemies : snappedEnemies;
    let sitePos = { ...safeChoke };
    if (sitePool.length > 0) {
      let sx = 0;
      let sz = 0;
      for (const e of sitePool) {
        sx += e.x;
        sz += e.z;
      }
      const cx = sx / sitePool.length;
      const cz = sz / sitePool.length;
      const snappedCentroid = snapSafe(cx, safeChoke.y, cz);
      if (snappedCentroid) {
        sitePos = snappedCentroid;
      } else {
        // Fallback to the ground enemy spot closest to centroid
        let best = sitePool[0];
        let bestD = Infinity;
        for (const e of sitePool) {
          const d = Math.hypot(e.x - cx, e.z - cz);
          if (d < bestD) {
            bestD = d;
            best = e;
          }
        }
        sitePos = { x: best.x, y: best.y, z: best.z };
      }
    }

    // Connected Bot Navigation Waypoint Graph: Attacker Spawn -> Mid -> Choke -> Site -> Defender Angles
    const wpNodes: Array<{ id: string; x: number; y: number; z: number; neighbors: string[] }> = [];
    const addWp = (pt: { x: number; y: number; z: number }, force = false): string | null => {
      if (!force && wpNodes.some((w) => Math.hypot(w.x - pt.x, w.z - pt.z) < 2.6)) {
        return null;
      }
      const id = `vt_wp_${wpNodes.length}`;
      wpNodes.push({ id, x: pt.x, y: pt.y, z: pt.z, neighbors: [] });
      return id;
    };

    const wpStart = addWp(safeStart, true)!;
    const midPt = snapSafe(
      (safeStart.x + safeChoke.x) * 0.5,
      (safeStart.y + safeChoke.y) * 0.5,
      (safeStart.z + safeChoke.z) * 0.5
    );
    const wpMid = midPt ? addWp(midPt, true) : null;
    const wpChoke = addWp(safeChoke, true)!;
    const wpSite = addWp(sitePos, true)!;
    for (const e of snappedEnemies.slice(0, 10)) {
      addWp({ x: e.x, y: e.y, z: e.z });
    }

    const linkWp = (aId: string | null, bId: string | null) => {
      if (!aId || !bId || aId === bId) return;
      const a = wpNodes.find((w) => w.id === aId);
      const b = wpNodes.find((w) => w.id === bId);
      if (!a || !b) return;
      if (!a.neighbors.includes(bId)) a.neighbors.push(bId);
      if (!b.neighbors.includes(aId)) b.neighbors.push(aId);
    };

    // Guarantee primary tactical spine from Attacker Spawn -> Choke -> Bomb Site
    if (wpMid) {
      linkWp(wpStart, wpMid);
      linkWp(wpMid, wpChoke);
    } else {
      linkWp(wpStart, wpChoke);
    }
    linkWp(wpChoke, wpSite);

    // Connect each waypoint to its 4 nearest neighbors for smooth tactical flanking
    for (let i = 0; i < wpNodes.length; i++) {
      const p = wpNodes[i];
      const nearest = wpNodes
        .map((q, j) => ({ id: q.id, j, d: Math.hypot(p.x - q.x, p.z - q.z) }))
        .filter((n) => n.j !== i)
        .sort((a, b) => a.d - b.d)
        .slice(0, 4);
      for (const n of nearest) {
        linkWp(p.id, n.id);
      }
    }

    const validatedAtk = physics.validateSpawnList(attackerSpawns, [], 1.6);
    const validatedDef = physics.validateSpawnList(defenderSpawns, validatedAtk, 1.6);
    const validatedDm = physics.validateSpawnList(deathmatchSpawns, [], 2.4);

    const meta: DriveMapMeta = {
      mapId: entry.key,
      sourceBlend: `ValTrainer (${entry.repoFile})`,
      glbUrl: '',
      uniqueMeshes: built.meshCount,
      placedObjects: built.meshCount,
      uniqueTriangles: physics.getTriangleCount(),
      embeddedTextures: 5,
      skyHex: built.skyColor.getHex(),
      bounds,
      attackerSpawns: validatedAtk,
      defenderSpawns: validatedDef,
      deathmatchSpawns: validatedDm,
      sites: [
        {
          id: siteLetter,
          label: `SITE ${siteLetter}`,
          x: sitePos.x,
          y: sitePos.y,
          z: sitePos.z,
          radius: 5.2,
        },
      ],
      waypoints: wpNodes,
    };

    const arenaGroup = new THREE.Group();
    arenaGroup.name = `ValTrainerCombatArena_${entry.key}`;
    arenaGroup.add(built.root);
    addSiteMarkersToGroup(arenaGroup, meta);

    // Subtle deep sub-floor under non-Abyss maps so nothing ever shows empty sky through cracks
    let safetyFloorGeo: THREE.PlaneGeometry | null = null;
    let safetyFloorMat: THREE.MeshStandardMaterial | null = null;
    if (entry.key !== 'abyss') {
      safetyFloorGeo = new THREE.PlaneGeometry(360, 360);
      safetyFloorMat = new THREE.MeshStandardMaterial({
        color: new THREE.Color(data.palette.floor).multiplyScalar(0.55),
        roughness: 0.96,
        metalness: 0.02,
      });
      const safetyFloor = new THREE.Mesh(safetyFloorGeo, safetyFloorMat);
      safetyFloor.rotation.x = -Math.PI / 2;
      safetyFloor.position.y = bounds.floorY - 12;
      safetyFloor.matrixAutoUpdate = false;
      safetyFloor.updateMatrix();
      arenaGroup.add(safetyFloor);
    }

    return {
      mapId: entry.key,
      meta,
      group: arenaGroup,
      physics,
      dispose: () => {
        built.dispose();
        safetyFloorGeo?.dispose();
        safetyFloorMat?.dispose();
        disposeObject3D(arenaGroup, { disposeShared: false });
      },
    };
  } catch (err) {
    console.warn(`[driveMapArena] Failed to load ValTrainer 3D combat map ${mapId}:`, err);
    return null;
  }
}
