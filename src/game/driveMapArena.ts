import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { createConfiguredGltfLoaderAsync } from './gltfLoaderFactory';
import { optimizeTextureInPlace } from './textureOptimizer';
import {
  freezeStaticMapSubtree,
  getGeometryAttributeSignature,
  optimizeStaticMapMaterials,
  recordStaticOptimizationMetrics,
} from './staticMeshOptimizer';
import { MapId } from './types';
import {
  buildOfficialBuyBarriersGroup,
  CompiledMapBuyBarriers,
  compileOfficialBuyBarriers,
} from './buyBarriers';
import {
  VALTRAINER_MAP_CATALOG,
  buildValTrainerMapGroup,
  loadValTrainerMapData,
} from './valTrainerLoader';
import { disposeObject3D } from './webglUtils';
import {
  AIMPRO_GAME_RAMP_GLSL,
  AIMPRO_HEAD_LEVEL_HEIGHT_M,
  TacticalVisualGuides3D,
  buildValorantGlbFallbackTriplet,
  createAtmosphericSkyDome,
  getValorantLightingSpec,
  preloadValorantBaseTextures,
} from './mapVisualUpgrade';

import { PLAYABLE_3D_GLB_MAP_IDS, resolveAimProMapId } from './aimProMaps';
import {
  OFFICIAL_MINIMAP_TRANSFORMS,
  OfficialMinimapTransform,
  officialUVToWorld,
  worldToOfficialUV,
} from './officialMinimap';
import { TeleporterDef } from './mapsData';
import {
  MapRopeDef,
  MapTraversalVisuals,
  buildMapTraversalVisuals,
  getDriveMapRopes,
  getDriveMapTeleporters,
} from './mapTraversal';
import { buildSpatialChunkKey } from './sceneVisibilityCuller';

/** Maps that ship pre-compiled .glb + .meta.json files under public/models/maps/ */
export const DRIVE_GLB_MAP_IDS: ReadonlySet<string> = new Set([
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
]);
/** All 11 official full-3D .glb maps bundled directly under public/models/maps/ */
export const ALL_DRIVE_GLB_MAP_IDS: ReadonlySet<string> = PLAYABLE_3D_GLB_MAP_IDS;

export interface DriveGlbLightingConfig {
  skyHex: number;
  fogHex: number;
  fogDensity: number;
  hemiSkyHex: number;
  hemiGroundHex: number;
  hemiIntensity: number;
  sunHex: number;
  sunIntensity: number;
  sunPos: [number, number, number];
  fillHex: number;
  fillIntensity: number;
  environmentIntensity: number;
  exposure: number;
  shadowRadius: number;
  shadowBias: number;
  shadowNormalBias: number;
}

/**
 * Bright, high-readability AimPro / VALORANT lighting configuration tuned specifically
 * for real 3D .glb arenas (`drive_ascent.glb`, `drive_bind.glb`, custom GLBs):
 * - Strong sky + warm ground-bounce HemisphereLight eliminates shadow crush in corners
 * - Soft, restrained directional sun + wide shadow radius keeps walls & cover evenly readable
 * - Controlled environmentIntensity prevents RoomEnvironment from glazing matte walls/floors
 * - Clear blue sky & thin distance fog keep far enemy silhouettes sharp without graying out
 */
export function getDriveGlbLightingConfig(mapId: string): DriveGlbLightingConfig {
  const key = (mapId || 'ascent').toLowerCase();
  const base = getValorantLightingSpec(key);

  if (key === 'bind') {
    return {
      skyHex: 0x6cb8f5,
      fogHex: 0xa4d2f6,
      fogDensity: 0.0014,
      hemiSkyHex: 0xeaf6ff,
      hemiGroundHex: 0xd0bda4,
      hemiIntensity: 1.42,
      sunHex: 0xfff3de,
      sunIntensity: 1.42,
      sunPos: [44, 66, 26],
      fillHex: 0x9addff,
      fillIntensity: 0.60,
      environmentIntensity: 0.34,
      exposure: 1.16,
      shadowRadius: 3.8,
      shadowBias: -0.00042,
      shadowNormalBias: 0.028,
    };
  }

  if (key === 'split') {
    return {
      skyHex: 0x68b4f2,
      fogHex: 0xa0cef4,
      fogDensity: 0.0015,
      hemiSkyHex: 0xe8f5ff,
      hemiGroundHex: 0xa6b0be,
      hemiIntensity: 1.38,
      sunHex: 0xfff8eb,
      sunIntensity: 1.38,
      sunPos: [30, 68, 24],
      fillHex: 0x8ad8ff,
      fillIntensity: 0.64,
      environmentIntensity: 0.34,
      exposure: 1.16,
      shadowRadius: 3.8,
      shadowBias: -0.00042,
      shadowNormalBias: 0.028,
    };
  }

  if (key === 'ascent') {
    return {
      skyHex: 0x6bb7f6,
      fogHex: 0xa2d1f7,
      fogDensity: 0.0013,
      hemiSkyHex: 0xebf6ff,
      hemiGroundHex: 0xc8b8a3,
      hemiIntensity: 1.40,
      sunHex: 0xfff5e4,
      sunIntensity: 1.40,
      sunPos: [38, 62, 30],
      fillHex: 0xa0d4ff,
      fillIntensity: 0.60,
      environmentIntensity: 0.34,
      exposure: 1.16,
      shadowRadius: 3.8,
      shadowBias: -0.00042,
      shadowNormalBias: 0.028,
    };
  }

  const hemiCol = new THREE.Color(base.hemiGroundHex).lerp(new THREE.Color(0xc2b6a6), 0.48).getHex();
  const isMoodyBiome = key === 'abyss' || key === 'pearl' || key === 'sunset';
  const clearSkyHex = isMoodyBiome
    ? base.skyHex
    : new THREE.Color(base.skyHex).lerp(new THREE.Color(0x6bb7f6), 0.55).getHex();
  const clearFogHex = isMoodyBiome
    ? base.fogHex
    : new THREE.Color(base.fogHex).lerp(new THREE.Color(0xa2d1f7), 0.52).getHex();
  return {
    skyHex: clearSkyHex,
    fogHex: clearFogHex,
    fogDensity: THREE.MathUtils.clamp(base.fogDensity * 0.58, 0.0012, 0.0019),
    hemiSkyHex: new THREE.Color(base.hemiSkyHex).lerp(new THREE.Color(0xffffff), 0.24).getHex(),
    hemiGroundHex: hemiCol,
    hemiIntensity: THREE.MathUtils.clamp(base.hemiIntensity * 1.42, 1.32, 1.46),
    sunHex: base.sunHex,
    sunIntensity: THREE.MathUtils.clamp(base.sunIntensity * 0.84, 1.32, 1.50),
    sunPos: base.sunPos,
    fillHex: base.fillHex,
    fillIntensity: THREE.MathUtils.clamp(base.fillIntensity * 1.24, 0.54, 0.66),
    environmentIntensity: 0.34,
    exposure: THREE.MathUtils.clamp(base.exposure * 1.09, 1.13, 1.18),
    shadowRadius: 3.8,
    shadowBias: -0.00042,
    shadowNormalBias: 0.028,
  };
}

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

export interface OfficialPlayableMaskMeta {
  width: number;
  height: number;
  xMul: number;
  yMul: number;
  xAdd: number;
  yAdd: number;
  centerTx: number;
  centerTz: number;
  minFloorY: number;
  maxFloorY: number;
  bitsB64: string;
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
  officialPlayableMask?: OfficialPlayableMaskMeta;
  attackerSpawns: Array<{ x: number; y: number; z: number }>;
  defenderSpawns: Array<{ x: number; y: number; z: number }>;
  deathmatchSpawns: Array<{ x: number; y: number; z: number }>;
  sites: Array<{
    id: 'A' | 'B' | 'C';
    label: string;
    x: number;
    y: number;
    z: number;
    radius: number;
    plantRects?: Array<[number, number, number, number]>;
    plantOutline?: Array<[number, number]>;
  }>;
  waypoints: Array<{ id: string; x: number; y: number; z: number; neighbors: string[] }>;
}

export interface DriveRaycastHit {
  dist: number;
  point: THREE.Vector3;
  normal: THREE.Vector3;
  isBackface?: boolean;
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

const _tmpWorldBox = new THREE.Box3();
const _tmpBoxSize = new THREE.Vector3();
const _tmpSceneSize = new THREE.Vector3();

/**
 * Mesh / ancestor node names that must NEVER generate solid player/bot collision
 * (eliminates invisible mid-air walls from sky domes, clouds, water, glass, triggers, FX, foliage, banners).
 * IMPORTANT: Avoid generic color adjectives like "light" or terrain words like "grass_dirtblend" / "beam"
 * because VALORANT materials name solid walls e.g. `Metal_M5_KingdomMetalTrim_Light_Int_MI`, `Wood_M3_Light_MI`,
 * `Kingdom_M0_Concrete_Light_MI`, and ground terrain `Grass_M0_Dirtblend_A`.
 */
const NON_COLLIDABLE_NAME_RE =
  /(^|[_\-\s./])(sky|skydome|skybox|dome|cloud|clouds|fog|mist|background|backdrop|horizon|water|ocean|sea|river|lake|glass|windowglass|fx|vfx|particle|particles|trigger|triggers|zone|volume|lamp|lamps|lampglow|sconce|spotlight|lantern|fluorescent|glow|flare|decal|decals|foliage|leaf|leaves|vine|vines|ivy|bush|cloth|curtain|curtains|awning|awnings|banner|banners|flag|flags|laundry|towel|wire|wires|cable|cables|rope|chain|papers|graffiti|sign|signs|smoke|steam|audio|sound|collision_ignore|nocollide|noncollidable)([_\-\s./0-9]|$)/i;

const NON_COLLIDABLE_SUBSTR_RE =
  /(clothwrap|dualitybcloth|hanginga|curtain|awning|switchroom_0_tarp|switchroom_m1_0_tarp|rug_0_m0_hanging|rug_0_m0_draped|glasswarped|glassstylized|glassshard|lightfixtureglass|spicesigns|lanternsigns|signframe|laundrykit|papers_0_m0|graffiti_)/i;

const NON_COLLIDABLE_PREFIX_RE = /^(light|lights|grass_m0_cards|grass_4_dry)/i;

/**
 * Only the two authentic VALORANT switchable interior mechanical doors on Ascent
 * (B Market door `FTDoor_0_M0_A_MI` and A Tree door `Metal_M0_SlatedDoorIndoor_MI`)
 * start in the raised/open position. All other exterior gates, spawn barriers, shop doors,
 * teleporter exit shutters, and window panes remain closed and solid so players cannot enter
 * out-of-bounds areas outside the official map silhouette.
 */
const ASCENT_SWITCHABLE_DOOR_RE = /(FTDoor_0_M0_A_MI|Metal_M0_SlatedDoorIndoor_MI)/i;
const SOLID_CLOSED_BOUNDARY_DOOR_RE =
  /(FTDoor_0_M0_A_MI|Metal_M0_SlatedDoorAscent_MI|Metal_M0_SlatedDoor_MI|Metal_M0_SlatedDoorIndoor_MI|Gate_2_M0_MI|CanalGate_0_M0_Wood_MI|Kingdom_3_M0_ConstructionBarrier_MI|Door_11_M0_KingdomBlastDoor_MI|DefSpawn_0_M0_DoorsLgRed_MI|Door_6_M0_WoodenRoundedC_MI|Door_0_M0_KingdomSmallA_MI|Door_2_M0_MediumWood_MI|Door_9_M0_ASide_MI|Door_0_M0_PizzaB_MI|Door_0_M0_Pizza_MI|Door_1_M0_Pizza_MI|Door_2_M0_Church_MI|Door_0_M0_Panel_MI|Door_0_M0_PanelB_MI|Door_0_M0_PanelBlue|DefArch_2_M0_Door_MI|DefArch_1_M0_Grate_MI|DefArch_0_M0_A_MI|Door_3_M0_Knocker_MI|Door_0_M0_Knocker_MI|MidButcher_0_M0_Curtain_MI|Awning_0_M0_LargeDoorway_MI|Construction_M0_WalkwayFenceVent_MI|Teleporter_0_M0_MI|KingdomTech_1_M0_Teleporter_MI|KingdomTech_1_M2_Teleporter_MI|WindowFrameKit_0_Panes_MI|Glass_M0_OpaqueShinyDarkB_MI)/i;


const SOLID_ARCH_OVERRIDE_RE =
  /(floorstone|sewerstone|tilewater|hexagonwater|watertank|opaqueshiny|hourglass|shell_0_.*glass|csite_floor|wallwindow|walkway|stair|ramp|bridge)/i;

function isNonCollidableName(rawName: string): boolean {
  if (!rawName) return false;
  if (SOLID_ARCH_OVERRIDE_RE.test(rawName)) return false;
  if (NON_COLLIDABLE_PREFIX_RE.test(rawName)) return true;
  if (NON_COLLIDABLE_NAME_RE.test(rawName)) return true;
  if (NON_COLLIDABLE_SUBSTR_RE.test(rawName)) return true;
  return false;
}

/**
 * Checks whether a mesh (including its ancestor hierarchy, material opacity, and world bounding box)
 * represents real solid terrain/building/wall/crate geometry suitable for collision.
 */
export function isCollidableMapMesh(
  obj: THREE.Mesh,
  sceneBounds?: THREE.Box3 | null
): boolean {
  if (!obj.geometry) return false;
  if (obj.userData && obj.userData.__isCollidable === false) return false;

  // Walk ancestor chain: exclude hidden subtrees and non-collidable named groups (Sky/FX/Water/etc.)
  let cur: THREE.Object3D | null = obj;
  while (cur) {
    if (cur.visible === false) return false;
    if (cur.name && isNonCollidableName(cur.name)) {
      return false;
    }
    cur = cur.parent;
  }

  // Exclude transparent or low-opacity materials (glass panes, decals, FX sheets, water surfaces)
  const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
  let allMaterialsNonSolid = mats.length > 0;
  for (const m of mats) {
    if (!m) continue;
    if (m.name && isNonCollidableName(m.name)) {
      continue;
    }
    const opacity = typeof m.opacity === 'number' ? m.opacity : 1;
    const isAlphaCutout = typeof m.alphaTest === 'number' && m.alphaTest > 0;
    const isTransparentNonSolid =
      !isAlphaCutout && ((m.transparent === true && opacity < 0.8) || opacity < 0.8);
    if (!isTransparentNonSolid) {
      allMaterialsNonSolid = false;
      break;
    }
  }
  if (allMaterialsNonSolid) return false;

  // Exclude giant outer enclosure boxes / sky shells wrapping the entire map
  if (sceneBounds && !sceneBounds.isEmpty()) {
    if (!obj.geometry.boundingBox) {
      obj.geometry.computeBoundingBox();
    }
    if (obj.geometry.boundingBox) {
      _tmpWorldBox.copy(obj.geometry.boundingBox).applyMatrix4(obj.matrixWorld);
      _tmpWorldBox.getSize(_tmpBoxSize);
      sceneBounds.getSize(_tmpSceneSize);
      const spansEntireHoriz =
        _tmpSceneSize.x > 30 &&
        _tmpSceneSize.z > 30 &&
        _tmpBoxSize.x > _tmpSceneSize.x * 0.85 &&
        _tmpBoxSize.z > _tmpSceneSize.z * 0.85;
      if (spansEntireHoriz && _tmpBoxSize.y > 16) {
        return false;
      }
    }
  }

  return true;
}

export interface CapsuleSlideResult {
  hitWall: boolean;
  normalX: number;
  normalZ: number;
}

/**
 * Spatial 2D grid triangle accelerator built directly from a real 3D map (.glb).
 * Uses baked world-space triangles exclusively from valid solid architecture/terrain meshes
 * for zero-drift 60 FPS floor walking, smooth capsule wall sliding, and exact bullet/LOS raycasting.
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
  public readonly mapId: string;
  private playableGrid: Uint8Array | null = null;
  private playableGridW = 0;
  private playableGridH = 0;
  private playableMinX = 0;
  private playableMinZ = 0;
  private playableWorldW = 1;
  private playableWorldH = 1;
  private officialMask: OfficialPlayableMaskMeta | null = null;
  private officialMaskGrid: Uint8Array | null = null;
  private officialMaskDilated: Uint8Array | null = null;
  private cachedRadarLayout: {
    W: number;
    H: number;
    minX: number;
    maxX: number;
    minZ: number;
    maxZ: number;
    minSeedY: number;
    maxSeedY: number;
    floorY: Float32Array;
    wallMask: Uint8Array;
    playable: Uint8Array;
  } | null = null;

  constructor(
    root: THREE.Object3D,
    bounds: DriveMapMeta['bounds'],
    mapId = '',
    officialMask?: OfficialPlayableMaskMeta | null
  ) {
    this.bounds = bounds;
    this.mapId = (mapId || '').toLowerCase();
    this.initOfficialMask(officialMask ?? null);
    root.updateMatrixWorld(true);

    const sceneBox = new THREE.Box3().setFromObject(root);
    const triData: number[] = [];
    const minPlayY = officialMask
      ? Math.min(bounds.floorY - 8.5, officialMask.minFloorY - 4.0)
      : bounds.floorY - 8.5;
    const maxPlayY = officialMask
      ? Math.max(bounds.floorY + 14.5, officialMask.maxFloorY + 7.0)
      : bounds.floorY + 14.5;
    const maxHorizX = Math.max(Math.abs(bounds.minX), Math.abs(bounds.maxX)) + 16;
    const maxHorizZ = Math.max(Math.abs(bounds.minZ), Math.abs(bounds.maxZ)) + 16;

    const pushTriangle = (
      ax: number,
      ay: number,
      az: number,
      bx: number,
      by: number,
      bz: number,
      cx: number,
      cy: number,
      cz: number
    ) => {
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
      if (area2 < 1e-6) return;
      const invLen = 1 / area2;
      const absNyNorm = Math.abs(ny) * invLen;
      // Retain finely tessellated horizontal metal grate/slat floor triangles (>= 0.0006 m^2),
      // while still filtering degenerate wall micro-slivers (< 0.004 m^2) that snag capsules.
      const minArea2 = absNyNorm >= 0.55 ? 0.0012 : 0.008;
      if (area2 < minArea2) return;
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
      // Respect pre-classified flag from buildInstancedSceneGroup or classify directly
      if (obj.userData.__isCollidable === false) return;
      if (obj.userData.__isCollidable !== true && !isCollidableMapMesh(obj, sceneBox)) return;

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

        // Preserve outward winding on mirrored Blender meshes (negative scale -> determinant < 0)
        const isMirrored = _mat4.determinant() < 0;

        // Bake EVERY triangle of valid architectural/terrain meshes (step = 1 -> zero missing wall holes)
        for (let t = 0; t < triTotal; t++) {
          const i0 = index ? index.getX(t * 3) : t * 3;
          const i1 = index ? index.getX(t * 3 + 1) : t * 3 + 1;
          const i2 = index ? index.getX(t * 3 + 2) : t * 3 + 2;

          _vA.fromBufferAttribute(posAttr, i0).applyMatrix4(_mat4);
          _vB.fromBufferAttribute(posAttr, i1).applyMatrix4(_mat4);
          _vC.fromBufferAttribute(posAttr, i2).applyMatrix4(_mat4);
          if (isMirrored) {
            pushTriangle(_vA.x, _vA.y, _vA.z, _vC.x, _vC.y, _vC.z, _vB.x, _vB.y, _vB.z);
          } else {
            pushTriangle(_vA.x, _vA.y, _vA.z, _vB.x, _vB.y, _vB.z, _vC.x, _vC.y, _vC.z);
          }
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

      // Allow large architectural floor/wall slabs (up to 120 cells = 300m) while guarding runaway sky planes
      if (maxCx - minCx > 120 || maxCz - minCz > 120) continue;

      // Strict non-overlapping floor/wall partition:
      // Walkable floors, stair treads & ramps (<= ~63 deg slope) NEVER enter wallCells,
      // eliminating backward wall-push snagging on sloped ramps & beveled 3D staircases.
      const isFloor = absNy >= 0.45;
      const isWall = absNy < 0.45;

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

  private initOfficialMask(mask: OfficialPlayableMaskMeta | null): void {
    this.officialMask = mask;
    this.officialMaskGrid = null;
    this.officialMaskDilated = null;
    if (!mask || !mask.bitsB64 || mask.width <= 0 || mask.height <= 0) return;

    const total = mask.width * mask.height;
    let bytes: Uint8Array;
    if (typeof atob === 'function') {
      const bin = atob(mask.bitsB64);
      bytes = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    } else if (typeof Buffer !== 'undefined') {
      bytes = Uint8Array.from(Buffer.from(mask.bitsB64, 'base64'));
    } else {
      return;
    }

    const grid = new Uint8Array(total);
    for (let i = 0; i < total; i++) {
      const byteIdx = i >> 3;
      if (byteIdx < bytes.length && (bytes[byteIdx] & (1 << (i & 7))) !== 0) {
        grid[i] = 1;
      }
    }

    // 1-cell border dilation so players walking flush along interior walls never get snagged
    const dilated = new Uint8Array(grid);
    const W = mask.width;
    const H = mask.height;
    for (let py = 0; py < H; py++) {
      for (let px = 0; px < W; px++) {
        if (!grid[py * W + px]) continue;
        for (let dy = -1; dy <= 1; dy++) {
          const ny = py + dy;
          if (ny < 0 || ny >= H) continue;
          for (let dx = -1; dx <= 1; dx++) {
            const nx = px + dx;
            if (nx < 0 || nx >= W) continue;
            dilated[ny * W + nx] = 1;
          }
        }
      }
    }

    this.officialMaskGrid = grid;
    this.officialMaskDilated = dilated;
  }

  /**
   * Checks whether world (x, z) falls inside the exact official VALORANT minimap silhouette
   * decoded from `meta.officialPlayableMask`.
   */
  public isWithinOfficialMinimapMask(x: number, z: number, useDilated = true): boolean {
    const m = this.officialMask;
    const grid = useDilated ? this.officialMaskDilated : this.officialMaskGrid;
    if (!m || !grid) return true;
    const ue4X = (x + m.centerTx) * 100.0;
    const ue4Y = (z + m.centerTz) * 100.0;
    const u = ue4Y * m.xMul + m.xAdd;
    const v = ue4X * m.yMul + m.yAdd;
    const px = Math.floor(u * m.width);
    const py = Math.floor(v * m.height);
    if (px < 0 || px >= m.width || py < 0 || py >= m.height) return false;
    return grid[py * m.width + px] !== 0;
  }

  /**
   * Returns true if (x, y, z) lies inside the official VALORANT playable map silhouette,
   * elevation band, and outer bounds.
   */
  public isWithinOfficialMapFootprint(
    x: number,
    y: number,
    z: number,
    checkFloorElevation = true
  ): boolean {
    if (
      x < this.bounds.minX ||
      x > this.bounds.maxX ||
      z < this.bounds.minZ ||
      z > this.bounds.maxZ
    ) {
      return false;
    }

    if (this.officialMask && this.officialMaskGrid) {
      if (!this.isWithinOfficialMinimapMask(x, z, !checkFloorElevation)) {
        return false;
      }
      if (y < this.officialMask.minFloorY - 2.6) return false;
      if (checkFloorElevation && y > this.officialMask.maxFloorY + 3.6) return false;
      // Ascent extra safety guard: keep players out of deep Venice canal water beneath B Boathouse
      if (this.mapId === 'ascent' && x < -53.2 && y < -1.55) {
        return false;
      }
    } else if (this.mapId === 'ascent') {
      if (y < -3.8) return false;
      if (checkFloorElevation && y > 7.6) return false;
      if (x < -53.2 && y < -1.55) {
        return false;
      }
      if (z > 74.5) return false;
      if (z > 64.5 && (x < -19.2 || x > -7.2)) return false;
    } else if (this.mapId === 'bind') {
      if (y < -3.6) return false;
      if (checkFloorElevation && y > 7.6) return false;
    } else if (this.mapId === 'abyss') {
      if (y < this.bounds.floorY - 8.0) return false;
      if (checkFloorElevation && y > this.bounds.floorY + 9.2) return false;
    } else if (this.mapId) {
      if (y < this.bounds.floorY - 6.8) return false;
      if (checkFloorElevation && y > this.bounds.floorY + 9.2) return false;
    }

    return true;
  }

  /**
   * Computes the exact 247x208 top-down architectural playable silhouette (flood-filled from validated
   * spawns, sites, and waypoints through connected walkable floors/ramps/stairs/crates).
   * Shared 1:1 between minimap baking (`bakeTopDownRadarMap`) and player/bot playable-area containment
   * (`isPointInPlayableArea` / `constrainToPlayableArea`) so movement bounds match the minimap exactly.
   */
  private computeRadarPlayableLayout(
    seeds: ReadonlyArray<{ x: number; y: number; z: number }>
  ) {
    let minSeedY = Infinity;
    let maxSeedY = -Infinity;
    let sMinX = Infinity;
    let sMaxX = -Infinity;
    let sMinZ = Infinity;
    let sMaxZ = -Infinity;

    for (const s of seeds) {
      if (s.y < minSeedY) minSeedY = s.y;
      if (s.y > maxSeedY) maxSeedY = s.y;
      if (s.x < sMinX) sMinX = s.x;
      if (s.x > sMaxX) sMaxX = s.x;
      if (s.z < sMinZ) sMinZ = s.z;
      if (s.z > sMaxZ) sMaxZ = s.z;
    }

    if (!Number.isFinite(minSeedY)) {
      minSeedY = this.bounds.floorY - 2;
      maxSeedY = this.bounds.floorY + 4;
      sMinX = this.bounds.minX;
      sMaxX = this.bounds.maxX;
      sMinZ = this.bounds.minZ;
      sMaxZ = this.bounds.maxZ;
    }

    const pad = 12.0;
    let minX = Math.min(this.bounds.minX, sMinX - pad);
    let maxX = Math.max(this.bounds.maxX, sMaxX + pad);
    let minZ = Math.min(this.bounds.minZ, sMinZ - pad);
    let maxZ = Math.max(this.bounds.maxZ, sMaxZ + pad);

    // Match 247:208 aspect ratio so world shapes never distort on the minimap
    const targetAspect = 247 / 208;
    const spanX = Math.max(10, maxX - minX);
    const spanZ = Math.max(10, maxZ - minZ);
    if (spanX / spanZ > targetAspect) {
      const neededZ = spanX / targetAspect;
      const extraZ = (neededZ - spanZ) * 0.5;
      minZ -= extraZ;
      maxZ += extraZ;
    } else {
      const neededX = spanZ * targetAspect;
      const extraX = (neededX - spanX) * 0.5;
      minX -= extraX;
      maxX += extraX;
    }

    const W = 247;
    const H = 208;
    const total = W * H;
    const worldW = Math.max(1e-3, maxX - minX);
    const worldH = Math.max(1e-3, maxZ - minZ);

    const seedRefY = new Float32Array(total);
    const seedDist = new Float32Array(total);
    for (let gz = 0; gz < H; gz++) {
      const wz = minZ + ((gz + 0.5) / H) * worldH;
      for (let gx = 0; gx < W; gx++) {
        const wx = minX + ((gx + 0.5) / W) * worldW;
        let bestD = Infinity;
        let bestY = this.bounds.floorY;
        for (let i = 0; i < seeds.length; i++) {
          const s = seeds[i];
          const d = Math.hypot(wx - s.x, wz - s.z);
          if (d < bestD) {
            bestD = d;
            bestY = s.y;
          }
        }
        const idx = gz * W + gx;
        seedRefY[idx] = bestY;
        seedDist[idx] = bestD;
      }
    }

    const floorY = new Float32Array(total);
    floorY.fill(NaN);
    const hasFloor = new Uint8Array(total);
    const wallMask = new Uint8Array(total); // 0 = none, 1 = low cover, 2 = structural wall

    const toGx = (x: number) => Math.floor(((x - minX) / worldW) * W);
    const toGz = (z: number) => Math.floor(((z - minZ) / worldH) * H);

    // Pass 1: Rasterize walkable floor/ramp/crate triangles (absNy >= 0.45 matching getGroundHeight)
    for (let t = 0; t < this.triCount; t++) {
      const o = t * TRI_STRIDE;
      const absNy = Math.abs(this.tris[o + 10]);
      if (absNy < 0.45) continue;
      const tMinY = this.tris[o + 12];
      const tMaxY = this.tris[o + 13];
      if (tMinY > maxSeedY + 4.5 || tMaxY < minSeedY - 4.5) continue;

      const ax = this.tris[o], ay = this.tris[o + 1], az = this.tris[o + 2];
      const bx = this.tris[o + 3], by = this.tris[o + 4], bz = this.tris[o + 5];
      const cx = this.tris[o + 6], cy = this.tris[o + 7], cz = this.tris[o + 8];
      const avgY = (ay + by + cy) / 3;

      const gx0 = Math.max(0, Math.min(W - 1, Math.min(toGx(ax), toGx(bx), toGx(cx))));
      const gx1 = Math.max(0, Math.min(W - 1, Math.max(toGx(ax), toGx(bx), toGx(cx))));
      const gz0 = Math.max(0, Math.min(H - 1, Math.min(toGz(az), toGz(bz), toGz(cz))));
      const gz1 = Math.max(0, Math.min(H - 1, Math.max(toGz(az), toGz(bz), toGz(cz))));

      const v0x = cx - ax, v0z = cz - az;
      const v1x = bx - ax, v1z = bz - az;
      const dot00 = v0x * v0x + v0z * v0z;
      const dot01 = v0x * v1x + v0z * v1z;
      const dot11 = v1x * v1x + v1z * v1z;
      const denom = dot00 * dot11 - dot01 * dot01;
      const isSmall = gx1 - gx0 <= 1 && gz1 - gz0 <= 1;

      for (let gz = gz0; gz <= gz1; gz++) {
        const wz = minZ + ((gz + 0.5) / H) * worldH;
        for (let gx = gx0; gx <= gx1; gx++) {
          const wx = minX + ((gx + 0.5) / W) * worldW;
          if (!this.isWithinOfficialMapFootprint(wx, avgY, wz, true)) continue;
          if (!isSmall && Math.abs(denom) > 1e-8) {
            const v2x = wx - ax, v2z = wz - az;
            const dot02 = v0x * v2x + v0z * v2z;
            const dot12 = v1x * v2x + v1z * v2z;
            const inv = 1 / denom;
            const u = (dot11 * dot02 - dot01 * dot12) * inv;
            const v = (dot00 * dot12 - dot01 * dot02) * inv;
            if (u < -0.15 || v < -0.15 || u + v > 1.15) continue;
          }
          const idx = gz * W + gx;
          const ref = seedRefY[idx];
          if (Math.abs(avgY - ref) > 4.5) continue;
          if (!hasFloor[idx] || Math.abs(avgY - ref) < Math.abs(floorY[idx] - ref)) {
            floorY[idx] = avgY;
            hasFloor[idx] = 1;
          }
        }
      }
    }

    // 1-pixel gap fill for metal grates / triangle seams (strictly inside official footprint)
    const filledFloor = new Uint8Array(hasFloor);
    for (let gz = 1; gz < H - 1; gz++) {
      const wz = minZ + ((gz + 0.5) / H) * worldH;
      for (let gx = 1; gx < W - 1; gx++) {
        const idx = gz * W + gx;
        if (hasFloor[idx]) continue;
        const wx = minX + ((gx + 0.5) / W) * worldW;
        let count = 0;
        let sumY = 0;
        for (let dz = -1; dz <= 1; dz++) {
          for (let dx = -1; dx <= 1; dx++) {
            const nIdx = (gz + dz) * W + (gx + dx);
            if (hasFloor[nIdx]) {
              count++;
              sumY += floorY[nIdx];
            }
          }
        }
        if (count >= 5) {
          const avgFillY = sumY / count;
          if (this.isWithinOfficialMapFootprint(wx, avgFillY, wz, true)) {
            filledFloor[idx] = 1;
            floorY[idx] = avgFillY;
          }
        }
      }
    }
    hasFloor.set(filledFloor);

    // Pass 2: Rasterize vertical wall & cover triangles relative to local floor height
    for (let t = 0; t < this.triCount; t++) {
      const o = t * TRI_STRIDE;
      const absNy = Math.abs(this.tris[o + 10]);
      if (absNy >= 0.48) continue;
      const tMinY = this.tris[o + 12];
      const tMaxY = this.tris[o + 13];
      if (tMaxY - tMinY < 0.35) continue;

      const ax = this.tris[o], az = this.tris[o + 2];
      const bx = this.tris[o + 3], bz = this.tris[o + 5];
      const cx = this.tris[o + 6], cz = this.tris[o + 8];

      const edges: Array<[number, number, number, number]> = [
        [ax, az, bx, bz],
        [bx, bz, cx, cz],
        [cx, cz, ax, az],
      ];
      for (let e = 0; e < 3; e++) {
        const [x0, z0, x1, z1] = edges[e];
        const steps = Math.max(1, Math.min(48, Math.ceil(Math.hypot(x1 - x0, z1 - z0) * 2.2)));
        for (let s = 0; s <= steps; s++) {
          const frac = s / steps;
          const gx = toGx(x0 + (x1 - x0) * frac);
          const gz = toGz(z0 + (z1 - z0) * frac);
          if (gx < 0 || gx >= W || gz < 0 || gz >= H) continue;
          const idx = gz * W + gx;
          const localF = hasFloor[idx] ? floorY[idx] : seedRefY[idx];
          if (tMinY > localF + 1.55 || tMaxY < localF + 0.45) continue;
          const relTop = tMaxY - localF;
          if (relTop >= 1.65) {
            wallMask[idx] = 2;
          } else if (relTop >= 0.55 && wallMask[idx] < 2) {
            wallMask[idx] = 1;
          }
        }
      }
    }

    // Pass 3: Flood-fill playable interior floor from all spawn/site/waypoint seeds
    const playable = new Uint8Array(total);
    const queue = new Int32Array(total);
    let qHead = 0;
    let qTail = 0;

    for (const s of seeds) {
      const cgx = toGx(s.x);
      const cgz = toGz(s.z);
      for (let dz = -2; dz <= 2; dz++) {
        for (let dx = -2; dx <= 2; dx++) {
          const gx = cgx + dx;
          const gz = cgz + dz;
          if (gx < 0 || gx >= W || gz < 0 || gz >= H) continue;
          const idx = gz * W + gx;
          if (hasFloor[idx] && !playable[idx]) {
            playable[idx] = 1;
            queue[qTail++] = idx;
          }
        }
      }
    }

    while (qHead < qTail) {
      const cur = queue[qHead++];
      const cx = cur % W;
      const cz = (cur - cx) / W;
      const curY = floorY[cur];
      for (let dz = -1; dz <= 1; dz++) {
        for (let dx = -1; dx <= 1; dx++) {
          if (dx === 0 && dz === 0) continue;
          const nx = cx + dx;
          const nz = cz + dz;
          if (nx < 0 || nx >= W || nz < 0 || nz >= H) continue;
          const nIdx = nz * W + nx;
          if (playable[nIdx] || !hasFloor[nIdx]) continue;
          if (wallMask[nIdx] === 2) continue;
          const maxSeedReach = this.officialMask ? 44.0 : 26.0;
          if (seedDist[nIdx] > maxSeedReach) continue;
          if (Math.abs(floorY[nIdx] - curY) > 1.95) continue;
          playable[nIdx] = 1;
          queue[qTail++] = nIdx;
        }
      }
    }

    if (qTail < 300) {
      for (let i = 0; i < total; i++) {
        if (hasFloor[i] && seedDist[i] <= (this.officialMask ? 38.0 : 22.0)) playable[i] = 1;
      }
    }

    return { W, H, minX, maxX, minZ, maxZ, minSeedY, maxSeedY, floorY, wallMask, playable };
  }

  /**
   * Checks whether (x, y, z) lies inside BOTH the official map footprint AND the minimap playable silhouette.
   */
  public isPointInPlayableArea(
    x: number,
    y: number,
    z: number,
    checkFloorElevation = false
  ): boolean {
    if (!this.isWithinOfficialMapFootprint(x, y, z, checkFloorElevation)) {
      return false;
    }
    // When the exact official VALORANT minimap mask is loaded (all 11 official maps),
    // treat the official mask as the single authoritative playable silhouette so official corridors,
    // elevation drops, and ziplines are never erroneously cut off by flood-fill heuristics.
    if (this.officialMask && this.officialMaskGrid) {
      return true;
    }
    if (this.playableGrid && this.playableGridW > 0 && this.playableGridH > 0) {
      const gx = Math.floor(((x - this.playableMinX) / this.playableWorldW) * this.playableGridW);
      const gz = Math.floor(((z - this.playableMinZ) / this.playableWorldH) * this.playableGridH);
      if (gx < 0 || gx >= this.playableGridW || gz < 0 || gz >= this.playableGridH) {
        return false;
      }
      return this.playableGrid[gz * this.playableGridW + gx] !== 0;
    }
    return true;
  }

  /**
   * Builds the minimap-aligned 2D playable-area mask from validated spawns, sites, and waypoints
   * so player/bot movement strictly stays within the playable corridors & sites shown on the minimap,
   * with a 1-cell border cushion (~0.45m) so hugging walls, climbing ramps, or jumping onto cover crates never snags.
   */
  public initPlayableAreaMask(seeds: Array<{ x: number; y: number; z: number }>): void {
    if (this.triCount === 0 || seeds.length === 0) {
      this.playableGrid = null;
      this.cachedRadarLayout = null;
      return;
    }
    const layout = this.computeRadarPlayableLayout(seeds);
    this.cachedRadarLayout = layout;

    const { W, H, minX, maxX, minZ, maxZ, playable } = layout;
    const dilated = new Uint8Array(playable);
    // 1-cell dilation around playable interior so players can walk flush to walls, crates, and ramps
    for (let gz = 0; gz < H; gz++) {
      for (let gx = 0; gx < W; gx++) {
        if (!playable[gz * W + gx]) continue;
        for (let dz = -1; dz <= 1; dz++) {
          const nz = gz + dz;
          if (nz < 0 || nz >= H) continue;
          for (let dx = -1; dx <= 1; dx++) {
            const nx = gx + dx;
            if (nx < 0 || nx >= W) continue;
            dilated[nz * W + nx] = 1;
          }
        }
      }
    }
    // Guarantee every validated seed (spawn/site/waypoint) is explicitly inside the playable mask
    const worldW = Math.max(1e-3, maxX - minX);
    const worldH = Math.max(1e-3, maxZ - minZ);
    for (const s of seeds) {
      const cgx = Math.floor(((s.x - minX) / worldW) * W);
      const cgz = Math.floor(((s.z - minZ) / worldH) * H);
      for (let dz = -2; dz <= 2; dz++) {
        const nz = cgz + dz;
        if (nz < 0 || nz >= H) continue;
        for (let dx = -2; dx <= 2; dx++) {
          const nx = cgx + dx;
          if (nx < 0 || nx >= W) continue;
          dilated[nz * W + nx] = 1;
        }
      }
    }

    this.playableGrid = dilated;
    this.playableGridW = W;
    this.playableGridH = H;
    this.playableMinX = minX;
    this.playableMinZ = minZ;
    this.playableWorldW = worldW;
    this.playableWorldH = worldH;
  }

  /**
   * Constrains a player/bot position to the official minimap playable area, sliding smoothly along the
   * playable boundary if a movement step attempts to cross into an out-of-bounds cell.
   */
  public constrainToPlayableArea(
    pos: THREE.Vector3,
    prevX: number,
    prevZ: number,
    radius = 0.35
  ): { clamped: boolean; normalX: number; normalZ: number } {
    pos.x = THREE.MathUtils.clamp(pos.x, this.bounds.minX + radius, this.bounds.maxX - radius);
    pos.z = THREE.MathUtils.clamp(pos.z, this.bounds.minZ + radius, this.bounds.maxZ - radius);

    if (this.isPointInPlayableArea(pos.x, pos.y, pos.z, false)) {
      return { clamped: false, normalX: 0, normalZ: 0 };
    }

    const origX = pos.x;
    const origZ = pos.z;

    // Try axis-separated sliding along the playable boundary first
    if (this.isPointInPlayableArea(origX, pos.y, prevZ, false)) {
      pos.z = prevZ;
      const nz = origZ >= prevZ ? -1 : 1;
      return { clamped: true, normalX: 0, normalZ: nz };
    }
    if (this.isPointInPlayableArea(prevX, pos.y, origZ, false)) {
      pos.x = prevX;
      const nx = origX >= prevX ? -1 : 1;
      return { clamped: true, normalX: nx, normalZ: 0 };
    }
    if (this.isPointInPlayableArea(prevX, pos.y, prevZ, false)) {
      const dx = origX - prevX;
      const dz = origZ - prevZ;
      const len = Math.hypot(dx, dz) || 1;
      pos.x = prevX;
      pos.z = prevZ;
      return { clamped: true, normalX: -dx / len, normalZ: -dz / len };
    }

    // Emergency recovery if previous position also ended up outside:
    // First search the exact official minimap mask when loaded, otherwise fall back to playableGrid.
    if (this.officialMask && this.officialMaskGrid) {
      const m = this.officialMask;
      const W = m.width;
      const H = m.height;
      const { u, v } = worldToOfficialUV(pos.x, pos.z, m);
      const cgx = THREE.MathUtils.clamp(Math.floor(u * W), 0, W - 1);
      const cgy = THREE.MathUtils.clamp(Math.floor(v * H), 0, H - 1);
      for (let r = 1; r <= 14; r++) {
        let bestD2 = Infinity;
        let bestX = pos.x;
        let bestZ = pos.z;
        for (let dy = -r; dy <= r; dy++) {
          const ny = cgy + dy;
          if (ny < 0 || ny >= H) continue;
          for (let dx = -r; dx <= r; dx++) {
            if (Math.abs(dx) !== r && Math.abs(dy) !== r) continue;
            const nx = cgx + dx;
            if (nx < 0 || nx >= W) continue;
            if (!this.officialMaskGrid[ny * W + nx]) continue;
            const wPt = officialUVToWorld((nx + 0.5) / W, (ny + 0.5) / H, m);
            const d2 = (wPt.x - pos.x) * (wPt.x - pos.x) + (wPt.z - pos.z) * (wPt.z - pos.z);
            if (d2 < bestD2) {
              bestD2 = d2;
              bestX = wPt.x;
              bestZ = wPt.z;
            }
          }
        }
        if (bestD2 < Infinity) {
          const dx = bestX - pos.x;
          const dz = bestZ - pos.z;
          const len = Math.hypot(dx, dz) || 1;
          pos.x = bestX;
          pos.z = bestZ;
          return { clamped: true, normalX: dx / len, normalZ: dz / len };
        }
      }
    } else if (this.playableGrid && this.playableGridW > 0 && this.playableGridH > 0) {
      const W = this.playableGridW;
      const H = this.playableGridH;
      const cgx = THREE.MathUtils.clamp(
        Math.floor(((pos.x - this.playableMinX) / this.playableWorldW) * W),
        0,
        W - 1
      );
      const cgz = THREE.MathUtils.clamp(
        Math.floor(((pos.z - this.playableMinZ) / this.playableWorldH) * H),
        0,
        H - 1
      );
      for (let r = 1; r <= 12; r++) {
        let bestD2 = Infinity;
        let bestX = pos.x;
        let bestZ = pos.z;
        for (let dz = -r; dz <= r; dz++) {
          const nz = cgz + dz;
          if (nz < 0 || nz >= H) continue;
          for (let dx = -r; dx <= r; dx++) {
            if (Math.abs(dx) !== r && Math.abs(dz) !== r) continue;
            const nx = cgx + dx;
            if (nx < 0 || nx >= W) continue;
            if (!this.playableGrid[nz * W + nx]) continue;
            const wx = this.playableMinX + ((nx + 0.5) / W) * this.playableWorldW;
            const wz = this.playableMinZ + ((nz + 0.5) / H) * this.playableWorldH;
            if (!this.isWithinOfficialMapFootprint(wx, pos.y, wz, false)) continue;
            const d2 = (wx - pos.x) * (wx - pos.x) + (wz - pos.z) * (wz - pos.z);
            if (d2 < bestD2) {
              bestD2 = d2;
              bestX = wx;
              bestZ = wz;
            }
          }
        }
        if (bestD2 < Infinity) {
          const dx = bestX - pos.x;
          const dz = bestZ - pos.z;
          const len = Math.hypot(dx, dz) || 1;
          pos.x = bestX;
          pos.z = bestZ;
          return { clamped: true, normalX: dx / len, normalZ: dz / len };
        }
      }
    }

    return { clamped: true, normalX: 0, normalZ: 0 };
  }

  /**
   * Samples exact walkable floor/ramp/crate surface height beneath (x, z) within [minFootY - 8, footY + stepUp].
   * Handles both upward-facing (ny >= 0.45) and inverted-winding/double-sided GLB crate tops & ramps (ny <= -0.45)
   * without dropping through to deeper floors underneath, while still preferring the upward top face of thin slabs.
   */
  public getGroundHeight(
    x: number,
    z: number,
    footY: number,
    stepUp = 0.66,
    fallMinY = footY
  ): number | null {
    const maxYAllowed = footY + stepUp;
    const baseLowY = Math.min(footY, fallMinY);
    const minYAllowed = baseLowY - 8.0;
    const nearFloorCutoff = baseLowY - 0.95;

    const pickSurface = (upY: number, anyY: number): number => {
      if (upY > -Infinity && anyY > -Infinity) {
        // Keep a genuinely higher inverted-winding surface (e.g. crate top / ramp above main floor),
        // while preferring the upward-facing top surface over a nearly coplanar slab underside.
        return anyY > upY + 0.08 ? anyY : upY;
      }
      return upY > -Infinity ? upY : anyY;
    };

    const samplePoint = (sx: number, sz: number) => {
      let upNear = -Infinity;
      let upDeep = -Infinity;
      let anyNear = -Infinity;
      let anyDeep = -Infinity;

      const gx = Math.floor(sx / CELL_SIZE);
      const gz = Math.floor(sz / CELL_SIZE);
      const arr = this.floorCells.get(cellKey(gx, gz));
      if (!arr) {
        return { near: -Infinity, deep: -Infinity };
      }

      for (let i = 0; i < arr.length; i++) {
        const o = arr[i] * TRI_STRIDE;
        if (this.tris[o + 12] > maxYAllowed || this.tris[o + 13] < minYAllowed) continue;

        const ax = this.tris[o], ay = this.tris[o + 1], az = this.tris[o + 2];
        const bx = this.tris[o + 3], by = this.tris[o + 4], bz = this.tris[o + 5];
        const cx = this.tris[o + 6], cy = this.tris[o + 7], cz = this.tris[o + 8];

        // 2D barycentric test in XZ plane (with subtle seam tolerance)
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
        if (u < -0.025 || u > 1.025) continue;
        const v = (dot00 * dot12 - dot01 * dot02) * invD;
        if (v < -0.025 || u + v > 1.025) continue;

        const hy = ay + u * (cy - ay) + v * (by - ay);
        if (hy > maxYAllowed || hy < minYAllowed) continue;
        if (!this.isWithinOfficialMapFootprint(sx, hy, sz, true)) continue;

        const isUpward = this.tris[o + 10] >= 0.45;
        if (hy >= nearFloorCutoff) {
          if (isUpward && hy > upNear) upNear = hy;
          if (hy > anyNear) anyNear = hy;
        } else {
          if (isUpward && hy > upDeep) upDeep = hy;
          if (hy > anyDeep) anyDeep = hy;
        }
      }

      return {
        near: pickSurface(upNear, anyNear),
        deep: pickSurface(upDeep, anyDeep),
      };
    };

    const center = samplePoint(x, z);

    const innerOffsets: ReadonlyArray<readonly [number, number]> = [
      [0.22, 0],
      [-0.22, 0],
      [0, 0.22],
      [0, -0.22],
      [0.16, 0.16],
      [-0.16, 0.16],
      [0.16, -0.16],
      [-0.16, -0.16],
    ];

    let innerNear = -Infinity;
    let innerDeep = -Infinity;
    for (let s = 0; s < innerOffsets.length; s++) {
      const r = samplePoint(x + innerOffsets[s][0], z + innerOffsets[s][1]);
      if (r.near > innerNear) innerNear = r.near;
      if (r.deep > innerDeep) innerDeep = r.deep;
    }

    // Prefer exact center near floor; allow gentle seam/slope/crate-rim smoothing from inner ring (<= +0.34m),
    // and bridge seamlessly if center lies over a tiny triangle gap
    if (center.near > -Infinity) {
      if (innerNear > center.near && innerNear - center.near <= 0.34) {
        return innerNear;
      }
      return center.near;
    }
    if (innerNear > -Infinity) {
      return innerNear;
    }

    // On Abyss, never reach 0.44m–0.68m sideways past cliff edges to fabricate invisible air-floors over voids.
    if (this.mapId === 'abyss') {
      if (center.deep > -Infinity) return center.deep;
      if (innerDeep > -Infinity) return innerDeep;
      return null;
    }

    // Secondary wider seam-bridge ring (only reached when neither center nor 0.22m ring hits a near floor)
    const fallbackOffsets: ReadonlyArray<readonly [number, number]> = [
      [0.44, 0],
      [-0.44, 0],
      [0, 0.44],
      [0, -0.44],
      [0.32, 0.32],
      [-0.32, 0.32],
      [0.32, -0.32],
      [-0.32, -0.32],
      [0.68, 0],
      [-0.68, 0],
      [0, 0.68],
      [0, -0.68],
    ];
    let outerNear = -Infinity;
    let outerDeep = -Infinity;
    for (let s = 0; s < fallbackOffsets.length; s++) {
      const r = samplePoint(x + fallbackOffsets[s][0], z + fallbackOffsets[s][1]);
      if (r.near > outerNear) outerNear = r.near;
      if (r.deep > outerDeep) outerDeep = r.deep;
    }

    if (outerNear > -Infinity) return outerNear;
    if (center.deep > -Infinity) return center.deep;
    if (innerDeep > -Infinity) return innerDeep;
    if (outerDeep > -Infinity) return outerDeep;
    return null;
  }

  /**
   * Detects when a player capsule has dipped underneath a walkable floor slab (inside floor thickness
   * where stepUp cannot reach the top face) and returns the safe floor top Y to lift onto.
   * Returns null if player is already standing on a valid floor near footY (e.g. inside an underpass).
   */
  public recoverSunkSurfaceY(
    x: number,
    z: number,
    footY: number,
    playerHeight = 1.75
  ): number | null {
    // If already supported cleanly at current footY, player is NOT sunk (do not pull onto upper walkways)
    const curFloor = this.getGroundHeight(x, z, footY + 0.14, 0.18);
    if (curFloor !== null && Math.abs(curFloor - footY) <= 0.24) {
      return null;
    }

    const minSearchY = footY + 0.04;
    const maxSearchY = footY + Math.min(1.55, Math.max(0.95, playerHeight - 0.18));
    const probeOffsets: ReadonlyArray<readonly [number, number]> =
      this.mapId === 'abyss'
        ? [[0, 0]]
        : [
            [0, 0],
            [0.18, 0],
            [-0.18, 0],
            [0, 0.18],
            [0, -0.18],
          ];

    const candidateHeights: number[] = [];
    for (let s = 0; s < probeOffsets.length; s++) {
      const sx = x + probeOffsets[s][0];
      const sz = z + probeOffsets[s][1];
      const gx = Math.floor(sx / CELL_SIZE);
      const gz = Math.floor(sz / CELL_SIZE);
      const arr = this.floorCells.get(cellKey(gx, gz));
      if (!arr) continue;

      for (let i = 0; i < arr.length; i++) {
        const o = arr[i] * TRI_STRIDE;
        if (Math.abs(this.tris[o + 10]) < 0.45) continue;
        if (this.tris[o + 12] > maxSearchY || this.tris[o + 13] < minSearchY) continue;

        const ax = this.tris[o], ay = this.tris[o + 1], az = this.tris[o + 2];
        const bx = this.tris[o + 3], by = this.tris[o + 4], bz = this.tris[o + 5];
        const cx = this.tris[o + 6], cy = this.tris[o + 7], cz = this.tris[o + 8];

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
        if (u < -0.02 || u > 1.02) continue;
        const v = (dot00 * dot12 - dot01 * dot02) * invD;
        if (v < -0.02 || u + v > 1.02) continue;

        const hy = ay + u * (cy - ay) + v * (by - ay);
        if (hy >= minSearchY && hy <= maxSearchY && this.isWithinOfficialMapFootprint(sx, hy, sz, true)) {
          candidateHeights.push(hy);
        }
      }
      if (s === 0 && candidateHeights.length > 0) break;
    }

    if (candidateHeights.length === 0) return null;
    candidateHeights.sort((a, b) => a - b);

    const upOrig = _vA;
    const upDir = _vB.set(0, 1, 0);
    for (let i = 0; i < candidateHeights.length; i++) {
      const candY = candidateHeights[i];
      upOrig.set(x, candY + 0.25, z);
      const ceilHit = this.raycast(upOrig, upDir, playerHeight - 0.24);
      if (!ceilHit || ceilHit.dist >= playerHeight - 0.36) {
        return candY;
      }
    }

    return null;
  }

  /**
   * Core single-elevation sub-stepped capsule-vs-wall-triangle slide pass.
   */
  private runCapsuleSlideAtY(
    pos: THREE.Vector3,
    dx: number,
    dz: number,
    radius: number,
    height: number,
    stepHeight: number
  ): CapsuleSlideResult {
    const totalDist = Math.hypot(dx, dz);
    const substeps = totalDist > 1e-5 ? Math.min(16, Math.max(1, Math.ceil(totalDist / 0.12))) : 1;
    let remX = dx;
    let remZ = dz;

    const bodyMinY = pos.y + stepHeight;
    const bodyMaxY = pos.y + height;
    const radSq = radius * radius;
    const lowProbeY = Math.min(bodyMaxY, bodyMinY + 0.22);
    const midProbeY = (bodyMinY + bodyMaxY) * 0.5;
    const highProbeY = Math.max(bodyMinY, bodyMaxY - 0.22);

    let hitWall = false;
    let accNx = 0;
    let accNz = 0;

    const sweepOrig = _vA;
    const sweepDir = _vB;

    for (let step = 0; step < substeps; step++) {
      const leftSteps = substeps - step;
      let stepDx = remX / leftSteps;
      let stepDz = remZ / leftSteps;
      remX -= stepDx;
      remZ -= stepDz;

      const prevX = pos.x;
      const prevZ = pos.z;

      // Swept tri-height wall barrier check BEFORE committing substep (only true walls: absNy < 0.55)
      const stepLen = Math.hypot(stepDx, stepDz);
      if (stepLen > 1e-5) {
        const dirX = stepDx / stepLen;
        const dirZ = stepDz / stepLen;
        const probeRange = stepLen + radius * 0.92;
        sweepDir.set(dirX, 0, dirZ);

        let nearestHitDist = Infinity;
        let hitNx = 0;
        let hitNz = 0;
        const sweepYs = [lowProbeY, midProbeY, highProbeY];
        for (let si = 0; si < sweepYs.length; si++) {
          sweepOrig.set(prevX, sweepYs[si], prevZ);
          const hit = this.raycast(sweepOrig, sweepDir, probeRange);
          if (hit && Math.abs(hit.normal.y) < 0.45 && hit.dist < nearestHitDist) {
            nearestHitDist = hit.dist;
            hitNx = hit.normal.x;
            hitNz = hit.normal.z;
          }
        }

        if (nearestHitDist < probeRange) {
          const nLen = Math.hypot(hitNx, hitNz);
          if (nLen > 1e-5) {
            hitNx /= nLen;
            hitNz /= nLen;
            if (hitNx * dirX + hitNz * dirZ > 0) {
              hitNx = -hitNx;
              hitNz = -hitNz;
            }
          } else {
            hitNx = -dirX;
            hitNz = -dirZ;
          }
          const allowed = Math.max(0, nearestHitDist - radius * 0.92);
          const excess = Math.max(0, stepLen - allowed);
          const slideX = dirX * excess;
          const slideZ = dirZ * excess;
          const into = slideX * hitNx + slideZ * hitNz;
          const slideVecX = into < 0 ? slideX - into * hitNx : slideX;
          const slideVecZ = into < 0 ? slideZ - into * hitNz : slideZ;
          // Apply wall-projected slide immediately in this substep so substeps===1 never drops movement!
          stepDx = dirX * allowed + slideVecX;
          stepDz = dirZ * allowed + slideVecZ;
          const remInto = remX * hitNx + remZ * hitNz;
          if (remInto < 0) {
            remX -= remInto * hitNx;
            remZ -= remInto * hitNz;
          }
          accNx += hitNx;
          accNz += hitNz;
          hitWall = true;
        }
      }

      pos.x = THREE.MathUtils.clamp(pos.x + stepDx, this.bounds.minX + radius, this.bounds.maxX - radius);
      pos.z = THREE.MathUtils.clamp(pos.z + stepDz, this.bounds.minZ + radius, this.bounds.maxZ - radius);

      for (let pass = 0; pass < 3; pass++) {
        let pushedInPass = false;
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

              if (
                pos.x + radius < Math.min(ax, bx, cx) ||
                pos.x - radius > Math.max(ax, bx, cx) ||
                pos.z + radius < Math.min(az, bz, cz) ||
                pos.z - radius > Math.max(az, bz, cz)
              ) {
                continue;
              }

              const spanMinY = Math.max(bodyMinY, triMinY);
              const spanMaxY = Math.min(bodyMaxY, triMaxY);
              const yA = THREE.MathUtils.clamp(lowProbeY, spanMinY, spanMaxY);
              const yM = THREE.MathUtils.clamp(midProbeY, spanMinY, spanMaxY);
              const yB = THREE.MathUtils.clamp(highProbeY, spanMinY, spanMaxY);

              let bestDSq = radSq;
              let bestDx = 0;
              let bestDz = 0;
              let hitTri = false;

              const probeList =
                Math.abs(yB - yA) > 0.16 ? [yA, yM, yB] : Math.abs(yB - yA) > 0.06 ? [yA, yB] : [yA];

              for (let pi = 0; pi < probeList.length; pi++) {
                const cp = closestPointOnTriangle(pos.x, probeList[pi], pos.z, ax, ay, az, bx, by, bz, cx, cy, cz);
                if (cp[1] >= bodyMinY - 0.04 && cp[1] <= bodyMaxY + 0.04) {
                  const vx = pos.x - cp[0];
                  const vz = pos.z - cp[2];
                  const dSq = vx * vx + vz * vz;
                  if (dSq < bestDSq) {
                    bestDSq = dSq;
                    bestDx = vx;
                    bestDz = vz;
                    hitTri = true;
                  }
                }
              }

              if (!hitTri) continue;

              let nx: number;
              let nz: number;
              let push: number;
              if (bestDSq > 1e-8) {
                const dist = Math.sqrt(bestDSq);
                nx = bestDx / dist;
                nz = bestDz / dist;
                push = radius - dist;
              } else if (stepLen > 1e-5) {
                nx = -stepDx / stepLen;
                nz = -stepDz / stepLen;
                push = radius * 0.55;
              } else {
                const fnx = this.tris[o + 9];
                const fnz = this.tris[o + 11];
                const nl = Math.hypot(fnx, fnz) || 1;
                nx = fnx / nl;
                nz = fnz / nl;
                push = radius * 0.5;
              }

              pos.x += nx * push;
              pos.z += nz * push;
              accNx += nx;
              accNz += nz;
              hitWall = true;
              pushedInPass = true;

              const remIntoWall = remX * nx + remZ * nz;
              if (remIntoWall < 0) {
                remX -= remIntoWall * nx;
                remZ -= remIntoWall * nz;
              }
            }
          }
        }
        if (!pushedInPass) break;
      }

      // Final anti-tunneling check across substep (true walls only: absNy < 0.55)
      const finalDx = pos.x - prevX;
      const finalDz = pos.z - prevZ;
      const finalDist = Math.hypot(finalDx, finalDz);
      if (finalDist > 0.025) {
        sweepDir.set(finalDx / finalDist, 0, finalDz / finalDist);
        sweepOrig.set(prevX, midProbeY, prevZ);
        const crossHit = this.raycast(sweepOrig, sweepDir, finalDist + 0.04);
        if (crossHit && Math.abs(crossHit.normal.y) < 0.45 && crossHit.dist <= finalDist) {
          const safeBack = Math.max(0, crossHit.dist - 0.04);
          pos.x = prevX + sweepDir.x * safeBack;
          pos.z = prevZ + sweepDir.z * safeBack;
          hitWall = true;
        }
      }

      // Enforce official playable map silhouette and flood-filled playable corridor boundary
      // (skip on Abyss, where open chasm pits and outer cliff edges intentionally have no invisible walls)
      if (this.mapId !== 'abyss') {
        const boundaryRes = this.constrainToPlayableArea(pos, prevX, prevZ, radius);
        if (boundaryRes.clamped) {
          hitWall = true;
          accNx += boundaryRes.normalX;
          accNz += boundaryRes.normalZ;
          const remInto = remX * boundaryRes.normalX + remZ * boundaryRes.normalZ;
          if (remInto < 0) {
            remX -= remInto * boundaryRes.normalX;
            remZ -= remInto * boundaryRes.normalZ;
          }
        }
      }
    }

    pos.x = THREE.MathUtils.clamp(pos.x, this.bounds.minX + radius, this.bounds.maxX - radius);
    pos.z = THREE.MathUtils.clamp(pos.z, this.bounds.minZ + radius, this.bounds.maxZ - radius);

    const nLen = Math.hypot(accNx, accNz);
    return {
      hitWall,
      normalX: nLen > 1e-5 ? accNx / nLen : 0,
      normalZ: nLen > 1e-5 ? accNz / nLen : 0,
    };
  }

  /**
   * Sub-stepped capsule-vs-wall-triangle movement with true Source/VALORANT Slide-and-Step stair climbing:
   * - Tests horizontal slide FIRST at true feet clearance (0.18m grounded, 0.05m airborne) so capsules
   *   NEVER penetrate horizontally through the side walls of hollow crates or ramps while jumping or walking.
   * - If obstructed by a stair riser, curb, or climbable crate lip, lifts capsule by effectiveStep
   *   (with ceiling headroom verification), advances horizontally, and ONLY commits the step-up if a
   *   verified walkable surface (`landY`) exists directly underneath with clear headroom.
   */
  public resolveCapsuleSlide(
    pos: THREE.Vector3,
    dx: number,
    dz: number,
    radius = 0.35,
    height = 1.75,
    stepHeight = 0.64,
    isGrounded = true
  ): CapsuleSlideResult {
    const startX = pos.x;
    const startY = pos.y;
    const startZ = pos.z;
    const reqDist = Math.hypot(dx, dz);

    // True feet clearance prevents skipping crate/ramp side walls without verifying a walkable top surface
    const baseFootClearance = isGrounded ? Math.min(0.18, Math.max(0.05, stepHeight)) : 0.05;
    const baseRes = this.runCapsuleSlideAtY(pos, dx, dz, radius, height, baseFootClearance);

    const effectiveStep = isGrounded ? stepHeight : Math.min(0.24, stepHeight);
    if (!baseRes.hitWall || reqDist < 1e-4 || effectiveStep <= baseFootClearance + 0.02) {
      return baseRes;
    }

    const dirX = reqDist > 1e-6 ? dx / reqDist : 0;
    const dirZ = reqDist > 1e-6 ? dz / reqDist : 0;
    // Measure SIGNED forward progress along intended movement direction (backward pushout counts as negative!)
    const baseProgress = (pos.x - startX) * dirX + (pos.z - startZ) * dirZ;
    if (baseProgress >= reqDist * 0.9) {
      return baseRes;
    }

    // Verify overhead clearance before attempting stair/ledge step-up so we never clip into low lintels
    _vA.set(startX, startY + 0.6, startZ);
    _vB.set(0, 1, 0);
    const ceilAtStart = this.raycast(_vA, _vB, height + effectiveStep - 0.5);
    const maxLift = ceilAtStart
      ? Math.min(effectiveStep, Math.max(0, ceilAtStart.dist - (height - 0.58)))
      : effectiveStep;
    if (maxLift < 0.12) {
      return baseRes;
    }

    const tryPos = new THREE.Vector3(startX, startY + maxLift, startZ);
    this.runCapsuleSlideAtY(tryPos, dx, dz, radius, height, 0.08);
    const stepProgress = (tryPos.x - startX) * dirX + (tryPos.z - startZ) * dirZ;

    if (stepProgress > Math.max(0, baseProgress) + 0.012) {
      const centerLandY = this.getGroundHeight(tryPos.x, tryPos.z, startY, maxLift + 0.12);
      // Also probe leading edge of the foot capsule so stepping over a stair riser onto a tread
      // within `radius` ahead lifts smoothly onto the tread instead of snagging on the next frame
      const leadLandY = this.getGroundHeight(
        tryPos.x + dirX * radius * 0.85,
        tryPos.z + dirZ * radius * 0.85,
        startY,
        maxLift + 0.12
      );
      let landY = centerLandY;
      if (
        leadLandY !== null &&
        leadLandY <= startY + maxLift + 0.08 &&
        (landY === null || leadLandY > landY)
      ) {
        landY = leadLandY;
      }
      const minAcceptableLandY = isGrounded ? startY - 0.25 : startY - 0.04;
      if (landY !== null && landY <= startY + maxLift + 0.08 && landY >= minAcceptableLandY) {
        // Verify headroom at landing tread so player doesn't wedge under a low ceiling
        _vA.set(tryPos.x, landY + 0.5, tryPos.z);
        _vB.set(0, 1, 0);
        const ceilAtLand = this.raycast(_vA, _vB, height - 0.42);
        if (!ceilAtLand || ceilAtLand.dist >= height - 0.56) {
          pos.x = tryPos.x;
          pos.z = tryPos.z;
          if (landY > pos.y) {
            pos.y = landY;
          }
          return {
            hitWall: false,
            normalX: 0,
            normalZ: 0,
          };
        }
      }
    }

    return baseRes;
  }

  /**
   * Backward-compatible zero-displacement capsule resolution wrapper.
   */
  public resolveHorizontalCollision(pos: THREE.Vector3, radius: number, height = 1.75): void {
    this.resolveCapsuleSlide(pos, 0, 0, radius, height, 0.64);
  }

  /**
   * 2D DDA grid raycast against all triangles of the real Google Drive 3D map.
   */
  public raycast(
    origin: THREE.Vector3,
    dir: THREE.Vector3,
    maxDist: number,
    minDist = 0.02
  ): DriveRaycastHit | null {
    const ox = origin.x, oy = origin.y, oz = origin.z;
    const dx = dir.x, dy = dir.y, dz = dir.z;

    let bestDist = maxDist;
    let hitNx = 0, hitNy = 1, hitNz = 0;
    let hitBackface = false;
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
          if (tHit > minDist && tHit < bestDist) {
            bestDist = tHit;
            hitNx = this.tris[o + 9];
            hitNy = this.tris[o + 10];
            hitNz = this.tris[o + 11];
            hitBackface = det < 0;
            if (hitBackface) {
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
      isBackface: hitBackface,
    };
  }

  /**
   * Zero-allocation early-exit 2D DDA occlusion raycast.
   * Returns `true` immediately on the very first solid map triangle intersected in `(0.02, maxDist)`.
   * Used for high-frequency bot Line-of-Sight checks and per-frame visibility occlusion culling.
   */
  public hasOcclusionHit(
    ox: number,
    oy: number,
    oz: number,
    dx: number,
    dy: number,
    dz: number,
    maxDist: number
  ): boolean {
    if (maxDist <= 0.03) return false;

    this.stampCounter++;
    if (this.stampCounter >= 0xfffffffe) {
      this.visitedStamp.fill(0);
      this.stampCounter = 1;
    }
    const stamp = this.stampCounter;

    const endY = oy + dy * maxDist;
    const rayMinY = (oy < endY ? oy : endY) - 0.15;
    const rayMaxY = (oy > endY ? oy : endY) + 0.15;

    let cx = Math.floor(ox / CELL_SIZE);
    let cz = Math.floor(oz / CELL_SIZE);
    const stepX = dx >= 0 ? 1 : -1;
    const stepZ = dz >= 0 ? 1 : -1;
    const absDx = Math.abs(dx);
    const absDz = Math.abs(dz);
    const tDeltaX = absDx > 1e-7 ? CELL_SIZE / absDx : 1e9;
    const tDeltaZ = absDz > 1e-7 ? CELL_SIZE / absDz : 1e9;
    let tMaxX =
      absDx > 1e-7 ? ((cx + (dx >= 0 ? 1 : 0)) * CELL_SIZE - ox) / dx : 1e9;
    let tMaxZ =
      absDz > 1e-7 ? ((cz + (dz >= 0 ? 1 : 0)) * CELL_SIZE - oz) / dz : 1e9;

    const maxSteps = Math.min(140, Math.ceil(maxDist / CELL_SIZE) * 2 + 4);
    let traveled = 0;

    for (let step = 0; step < maxSteps; step++) {
      if (traveled > maxDist) break;

      const arr = this.allCells.get(cellKey(cx, cz));
      if (arr) {
        for (let i = 0; i < arr.length; i++) {
          const tIdx = arr[i];
          if (this.visitedStamp[tIdx] === stamp) continue;
          this.visitedStamp[tIdx] = stamp;

          const o = tIdx * TRI_STRIDE;
          const ay = this.tris[o + 1];
          const by = this.tris[o + 4];
          const cyp = this.tris[o + 7];
          // Quick vertical span rejection before Möller–Trumbore math
          const triMaxY = ay > by ? (ay > cyp ? ay : cyp) : (by > cyp ? by : cyp);
          if (triMaxY < rayMinY) continue;
          const triMinY = ay < by ? (ay < cyp ? ay : cyp) : (by < cyp ? by : cyp);
          if (triMinY > rayMaxY) continue;

          const ax = this.tris[o], az = this.tris[o + 2];
          const bx = this.tris[o + 3], bz = this.tris[o + 5];
          const cxp = this.tris[o + 6], czp = this.tris[o + 8];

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
          if (tHit > 0.02 && tHit < maxDist) {
            return true;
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

    return false;
  }

  /**
   * Finds the highest horizontal/landable floor triangle directly at or below (x, refY + 0.35, z)
   * within `maxDrop` meters. Never falls back to player elevation or refY, so mid-air projectiles
   * never falsely detect a floor over seams/voids and ground pools snap flush onto real floors
   * (including negative-Y zones such as Ascent Site B).
   */
  public findFloorBelow(
    x: number,
    refY: number,
    z: number,
    maxDrop = 36.0
  ): number | null {
    const maxY = refY + 0.35;
    const minY = refY - Math.max(2.0, maxDrop);

    const sampleAt = (sx: number, sz: number): number => {
      const gx = Math.floor(sx / CELL_SIZE);
      const gz = Math.floor(sz / CELL_SIZE);
      const arr = this.floorCells.get(cellKey(gx, gz));
      if (!arr) return -Infinity;

      let bestY = -Infinity;
      for (let i = 0; i < arr.length; i++) {
        const o = arr[i] * TRI_STRIDE;
        if (Math.abs(this.tris[o + 10]) < 0.45) continue;
        if (this.tris[o + 12] > maxY || this.tris[o + 13] < minY) continue;

        const ax = this.tris[o], ay = this.tris[o + 1], az = this.tris[o + 2];
        const bx = this.tris[o + 3], by = this.tris[o + 4], bz = this.tris[o + 5];
        const cx = this.tris[o + 6], cy = this.tris[o + 7], cz = this.tris[o + 8];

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
        if (u < -0.02 || u > 1.02) continue;
        const v = (dot00 * dot12 - dot01 * dot02) * invD;
        if (v < -0.02 || u + v > 1.02) continue;

        const hy = ay + u * (cy - ay) + v * (by - ay);
        if (hy <= maxY && hy >= minY && hy > bestY) {
          bestY = hy;
        }
      }
      return bestY;
    };

    const centerY = sampleAt(x, z);
    if (centerY > -Infinity) return centerY;

    // Tiny seam-bridge ring so narrow triangle edges don't drop a landing molly into the void
    const seamOffsets: ReadonlyArray<readonly [number, number]> = [
      [0.24, 0],
      [-0.24, 0],
      [0, 0.24],
      [0, -0.24],
    ];
    let bestRing = -Infinity;
    for (let i = 0; i < seamOffsets.length; i++) {
      const sy = sampleAt(x + seamOffsets[i][0], z + seamOffsets[i][1]);
      if (sy > bestRing) bestRing = sy;
    }
    return bestRing > -Infinity ? bestRing : null;
  }

  /**
   * Raycasts straight down from (x, refY + 20m, z) to find the nearest walkable horizontal floor
   * (|normal.y| >= 0.7) inside the playable vertical band (rejecting rooftops and underground voids).
   * Returns groundY + 0.1m so character feet sit cleanly above the floor surface.
   */
  public findSafeGroundY(x: number, z: number, referenceY?: number): number | null {
    const baseY = Number.isFinite(referenceY) ? (referenceY as number) : this.bounds.floorY;
    // Allow deep playable zones like Ascent Site B (y = -3.0m) while rejecting exterior voids & rooftops
    const minPlayableY = Math.min(this.bounds.floorY - 5.5, baseY - 3.2);
    const tightMinY = baseY - 2.0;
    const tightMaxY = baseY + 1.65;
    const hardMaxY = this.bounds.floorY + 5.5;

    const collectFloorHits = (minBandY: number, maxBandY: number): number[] => {
      const gx = Math.floor(x / CELL_SIZE);
      const gz = Math.floor(z / CELL_SIZE);
      const arr = this.floorCells.get(cellKey(gx, gz));
      if (!arr) return [];

      const hits: number[] = [];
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
        if (hy >= minBandY && hy <= maxBandY) {
          if (!this.isWithinOfficialMapFootprint(x, hy, z, true)) continue;
          if (!this.isPointInPlayableArea(x, hy, z, true)) continue;
          hits.push(hy);
        }
      }
      return hits;
    };

    // Prefer walkable floor closest to referenceY (prevents snapping onto overhead rock ledges, crates, or roofs)
    let candidates = collectFloorHits(tightMinY, tightMaxY);
    if (candidates.length === 0) {
      candidates = collectFloorHits(minPlayableY, hardMaxY);
    }
    if (candidates.length === 0) return null;

    // Sort by closeness to baseY (preferring the actual floor level instead of overhangs/roofs)
    candidates.sort((a, b) => Math.abs(a - baseY) - Math.abs(b - baseY));

    const downOrigin = new THREE.Vector3();
    const downDir = new THREE.Vector3(0, -1, 0);
    for (let ci = 0; ci < Math.min(candidates.length, 6); ci++) {
      let groundY = candidates[ci];
      // Verify headroom above this floor so we don't pick a floor buried underneath a solid crate/block
      downOrigin.set(x, groundY + 1.92, z);
      const downHit = this.raycast(downOrigin, downDir, 2.15);
      if (downHit) {
        const hitY = downHit.point.y;
        if (hitY > groundY + 0.28) {
          if (
            Math.abs(downHit.normal.y) >= 0.7 &&
            hitY <= tightMaxY &&
            this.isWithinOfficialMapFootprint(x, hitY, z, true)
          ) {
            groundY = hitY;
          } else {
            continue;
          }
        }
      }
      return groundY + 0.1;
    }

    return null;
  }

  /**
   * Validates that a spawn point at (x, footY, z) has full physical clearance:
   * - 8 horizontal directions (N/NE/E/SE/S/SW/W/NW) clear up to `radius` (0.8m) at heights 0.35m..1.75m
   * - Upward headroom clear (>= 1.85m above feet) so characters never spawn inside low ceilings/roofs
   * - At least 2 open escape directions (>= 2.6m clear) so characters NEVER spawn inside a sealed room/box
   * - No overlapping 3D map wall/obstacle triangles inside cylinder (radius 0.8m, Y in [footY+0.3, footY+1.8])
   */
  public isSpawnPositionClear(x: number, footY: number, z: number, radius = 0.8): boolean {
    if (
      x < this.bounds.minX + 1.0 ||
      x > this.bounds.maxX - 1.0 ||
      z < this.bounds.minZ + 1.0 ||
      z > this.bounds.maxZ - 1.0 ||
      !this.isPointInPlayableArea(x, footY, z, true)
    ) {
      return false;
    }

    // 1. Upward ceiling raycast: require >= 1.85m clearance above feet
    const upOrigin = new THREE.Vector3(x, footY + 0.25, z);
    const upDir = new THREE.Vector3(0, 1, 0);
    const upHit = this.raycast(upOrigin, upDir, 1.85);
    if (upHit && upHit.dist < 1.68) {
      return false;
    }

    // 2. 8-direction horizontal raycast clearance check across body heights [0.35m, 1.05m, 1.68m]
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
    const checkHeights = [footY + 0.35, footY + 1.05, footY + 1.68];
    const rayOrig = new THREE.Vector3();
    const rayDir = new THREE.Vector3();
    let cardinalTightHits = 0;
    let openEscapeDirs = 0;

    for (let h = 0; h < checkHeights.length; h++) {
      const cy = checkHeights[h];
      rayOrig.set(x, cy, z);
      for (let d = 0; d < dirs8.length; d++) {
        rayDir.set(dirs8[d][0], 0, dirs8[d][1]);
        const castDist = h === 1 ? 3.2 : radius + 0.08;
        const hit = this.raycast(rayOrig, rayDir, castDist);
        if (hit && hit.dist < radius) {
          return false;
        }
        if (h === 1) {
          if (!hit || hit.dist >= 2.6) {
            openEscapeDirs++;
          }
          if (d < 4 && hit && hit.dist < 1.35) {
            cardinalTightHits++;
          }
        }
      }
    }

    // Require at least 2 open escape rays (>= 2.6m) so we never spawn inside a sealed room, kiosk, or pillar
    if (openEscapeDirs < 2) {
      return false;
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
   * Bounded walkable BFS from (x, y, z) on a 1.5m grid to ensure a spawn point connects to at least
   * `minCells` open walkable cells — prevents spawning inside isolated rock pockets, kiosks, or balconies.
   */
  public hasWalkableEscapeArea(x: number, y: number, z: number, minCells = 18): boolean {
    const step = 1.5;
    const keyOf = (wx: number, wz: number) =>
      ((Math.round(wx / step) + 2048) << 12) | (Math.round(wz / step) + 2048);

    const visited = new Set<number>();
    const startKey = keyOf(x, z);
    visited.add(startKey);
    const queue: Array<{ x: number; y: number; z: number }> = [{ x, y, z }];
    const dirs: Array<[number, number]> = [
      [step, 0],
      [-step, 0],
      [0, step],
      [0, -step],
    ];
    const probe = new THREE.Vector3();
    let head = 0;

    while (head < queue.length && visited.size < minCells && head < 72) {
      const cur = queue[head++];
      for (let d = 0; d < 4; d++) {
        const dx = dirs[d][0];
        const dz = dirs[d][1];
        const nk = keyOf(cur.x + dx, cur.z + dz);
        if (visited.has(nk)) continue;

        probe.set(cur.x, cur.y, cur.z);
        this.resolveCapsuleSlide(probe, dx, dz, 0.35, 1.75, 0.54);
        if (Math.hypot(probe.x - cur.x, probe.z - cur.z) < step * 0.58) continue;

        const gy = this.getGroundHeight(probe.x, probe.z, cur.y, 0.56);
        if (gy === null || cur.y - gy > 1.6 || gy - cur.y > 0.62) continue;

        visited.add(nk);
        if (visited.size >= minCells) return true;
        queue.push({ x: probe.x, y: gy, z: probe.z });
      }
    }

    return visited.size >= minCells;
  }

  /**
   * Finds a verified, unobstructed, walkable floor spawn coordinate for `candidate`.
   * - Snaps to safe walkable floor (|normal.y| >= 0.7) at groundY + 0.1m
   * - Verifies 0.8m horizontal clearance (0.3m..1.8m height) + ceiling clearance + open walkable escape area
   * - If blocked or trapped in a pocket, spiral-searches radius 1m..8m (and extended 10m..16m) for an open spot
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
      spacing: number,
      requireEscapeArea = true
    ): { x: number; y: number; z: number } | null => {
      if (!isSpaced(x, z, spacing)) return null;
      const gy = this.findSafeGroundY(x, z, refY);
      if (gy === null) return null;
      if (!this.isSpawnPositionClear(x, gy, z, rad)) return null;
      if (requireEscapeArea && !this.hasWalkableEscapeArea(x, gy, z, 18)) return null;
      return { x, y: gy, z };
    };

    // 1. Check original candidate coordinate first
    const direct = tryPoint(candidate.x, candidate.z, candidate.y, clearanceRadius, minSpacing, true);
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
        const found = tryPoint(tx, tz, candidate.y, clearanceRadius, minSpacing, true);
        if (found) return found;
      }
    }

    // 3. Extended search 9m..16m (in case a raw coordinate was deep inside a building or rock pocket)
    for (let r = maxSearchRadius + 1.5; r <= 16.0; r += 1.8) {
      for (let ai = 0; ai < 16; ai++) {
        const theta = (ai / 16) * Math.PI * 2;
        const tx = candidate.x + Math.cos(theta) * r;
        const tz = candidate.z + Math.sin(theta) * r;
        const found = tryPoint(tx, tz, candidate.y, clearanceRadius, minSpacing, true);
        if (found) return found;
      }
    }

    // 4. Last-resort fallback with slightly smaller clearance (0.58m) & relaxed escape check
    for (let r = 0; r <= 12.0; r += 1.2) {
      const count = r === 0 ? 1 : 12;
      for (let ai = 0; ai < count; ai++) {
        const theta = (ai / count) * Math.PI * 2;
        const tx = candidate.x + Math.cos(theta) * r;
        const tz = candidate.z + Math.sin(theta) * r;
        const found = tryPoint(tx, tz, candidate.y, 0.58, Math.min(1.5, minSpacing), false);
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
        clearanceRadius: 0.78,
        minSpacing,
        maxSearchRadius: 7.5,
      });
      validated.push(safe);
      occupied.push(safe);
    }
    return validated;
  }

  /**
   * Checks whether a direct walkable corridor (with full player capsule width clearance)
   * exists between two 3D points without clipping solid walls, corners, or floor drops.
   */
  public hasClearWalkableEdge(
    a: { x: number; y: number; z: number },
    b: { x: number; y: number; z: number }
  ): boolean {
    const dx = b.x - a.x;
    const dz = b.z - a.z;
    const horizDist = Math.hypot(dx, dz);
    if (horizDist < 0.6) return true;
    if (horizDist > 26) return false;

    const dir = new THREE.Vector3(dx, b.y - a.y, dz).normalize();
    const total3D = Math.hypot(dx, b.y - a.y, dz);
    const checkLen = Math.max(0.2, total3D - 0.32);

    // Perpendicular lateral normal in XZ plane for capsule-shoulder clearance (±0.32m)
    const nx = -dz / horizDist;
    const nz = dx / horizDist;

    const orig = new THREE.Vector3();
    for (const lat of [0, 0.32, -0.32]) {
      const ox = a.x + nx * lat;
      const oz = a.z + nz * lat;
      for (const hOff of [0.65, 1.35]) {
        orig.set(ox, a.y + hOff, oz);
        const hit = this.raycast(orig, dir, checkLen);
        if (hit && hit.dist < checkLen - 0.15) {
          return false;
        }
      }
    }

    // Verify floor continuity at 25%, 50%, and 75% along the segment
    for (const t of [0.25, 0.5, 0.75]) {
      const sx = a.x + dx * t;
      const sz = a.z + dz * t;
      const sy = a.y + (b.y - a.y) * t;
      const segFloor = this.getGroundHeight(sx, sz, sy + 1.2, 2.2);
      if (segFloor === null || Math.abs(segFloor - sy) > 2.4) {
        return false;
      }
    }

    return true;
  }

  /**
   * Grounds every waypoint to a real walkable floor, auto-discovers intermediate walkable corridor nodes
   * around walls/corners, and rebuilds neighbor links so bots ONLY navigate along genuine unobstructed corridors.
   */
  public sanitizeWaypointGraph(
    rawWaypoints: Array<{ id: string; x: number; y: number; z: number; neighbors: string[] }>,
    extraAnchors: Array<{ x: number; y: number; z: number }> = []
  ): Array<{ id: string; x: number; y: number; z: number; neighbors: string[] }> {
    const cleaned: Array<{ id: string; x: number; y: number; z: number; neighbors: string[] }> = [];

    // 1) Add key spawn & site anchors first so every spawn and bomb site has an exact graph node
    for (let i = 0; i < extraAnchors.length; i++) {
      const a = extraAnchors[i];
      const safe = this.findSafeSpawnPoint(a, [], {
        clearanceRadius: 0.65,
        minSpacing: 0,
        maxSearchRadius: 4.5,
      });
      if (cleaned.some((c) => Math.hypot(c.x - safe.x, c.z - safe.z) < 2.2)) continue;
      cleaned.push({ id: `anchor_wp_${i}`, x: safe.x, y: safe.y, z: safe.z, neighbors: [] });
    }

    // 2) Add authored waypoints snapped to safe walkable floor
    for (let i = 0; i < rawWaypoints.length; i++) {
      const w = rawWaypoints[i];
      const safe = this.findSafeSpawnPoint(
        { x: w.x, y: w.y, z: w.z },
        [],
        { clearanceRadius: 0.65, minSpacing: 0, maxSearchRadius: 5.5 }
      );
      if (cleaned.some((c) => Math.hypot(c.x - safe.x, c.z - safe.z) < 2.2)) continue;
      cleaned.push({ id: w.id || `wp_${i}`, x: safe.x, y: safe.y, z: safe.z, neighbors: [] });
    }

    // 3) Auto-sample intermediate corridor waypoints across the active play area so bots have smooth corner turns
    if (cleaned.length > 0) {
      let minX = Infinity;
      let maxX = -Infinity;
      let minZ = Infinity;
      let maxZ = -Infinity;
      let sumY = 0;
      for (const c of cleaned) {
        if (c.x < minX) minX = c.x;
        if (c.x > maxX) maxX = c.x;
        if (c.z < minZ) minZ = c.z;
        if (c.z > maxZ) maxZ = c.z;
        sumY += c.y;
      }
      const avgY = sumY / cleaned.length;
      minX = Math.max(this.bounds.minX + 1.5, minX - 6.0);
      maxX = Math.min(this.bounds.maxX - 1.5, maxX + 6.0);
      minZ = Math.max(this.bounds.minZ + 1.5, minZ - 6.0);
      maxZ = Math.min(this.bounds.maxZ - 1.5, maxZ + 6.0);

      const stepX = Math.max(5.5, (maxX - minX) / 11);
      const stepZ = Math.max(5.5, (maxZ - minZ) / 11);
      let gridSeq = 0;
      for (let gx = minX; gx <= maxX; gx += stepX) {
        for (let gz = minZ; gz <= maxZ; gz += stepZ) {
          if (cleaned.length >= 68) break;
          if (cleaned.some((c) => Math.hypot(c.x - gx, c.z - gz) < 4.2)) continue;
          const gy = this.findSafeGroundY(gx, gz, avgY);
          if (gy === null || Math.abs(gy - avgY) > 4.5) continue;
          if (!this.isSpawnPositionClear(gx, gy, gz, 0.65)) continue;
          cleaned.push({
            id: `grid_wp_${gridSeq++}`,
            x: Number(gx.toFixed(2)),
            y: Number(gy.toFixed(2)),
            z: Number(gz.toFixed(2)),
            neighbors: [],
          });
        }
      }
    }

    // 4) Link pairs with verified capsule-width unobstructed 3D corridor clearance
    for (let i = 0; i < cleaned.length; i++) {
      const p = cleaned[i];
      const clearCands: Array<{ idx: number; dist: number }> = [];
      for (let j = 0; j < cleaned.length; j++) {
        if (i === j) continue;
        const q = cleaned[j];
        const dist = Math.hypot(p.x - q.x, p.z - q.z);
        if (dist < 1.8 || dist > 22.0) continue;
        if (this.hasClearWalkableEdge(p, q)) {
          clearCands.push({ idx: j, dist });
        }
      }
      clearCands.sort((a, b) => a.dist - b.dist);
      for (const c of clearCands.slice(0, 8)) {
        const nbId = cleaned[c.idx].id;
        if (!p.neighbors.includes(nbId)) p.neighbors.push(nbId);
        if (!cleaned[c.idx].neighbors.includes(p.id)) cleaned[c.idx].neighbors.push(p.id);
      }
    }

    return cleaned;
  }

  /**
   * Bakes a top-down VALORANT architectural radar image and exact world bounds directly from
   * the loaded 3D map's walkable floor triangles, cover boxes, and structural walls.
   */
  public bakeTopDownRadarMap(meta: DriveMapMeta): {
    dataUrl: string;
    bounds: { minX: number; maxX: number; minZ: number; maxZ: number };
    officialTransform?: OfficialMinimapTransform;
    sites: Array<{
      id: 'A' | 'B' | 'C';
      x: number;
      z: number;
      radius: number;
      plantRects?: Array<[number, number, number, number]>;
      plantOutline?: Array<[number, number]>;
    }>;
  } | null {
    // Build exact official VALORANT minimap transform when available (all 11 official maps!)
    const knownCfg = OFFICIAL_MINIMAP_TRANSFORMS[meta.mapId as MapId];
    const mask = meta.officialPlayableMask ?? this.officialMask;
    const officialTransform: OfficialMinimapTransform | undefined = mask
      ? {
          imageUrl: withBaseUrl(knownCfg?.imageUrl || `/maps/official/${meta.mapId}.png`),
          fallbackUrl: knownCfg?.fallbackUrl,
          xMul: mask.xMul,
          yMul: mask.yMul,
          xAdd: mask.xAdd,
          yAdd: mask.yAdd,
          centerTx: mask.centerTx,
          centerTz: mask.centerTz,
        }
      : knownCfg
      ? {
          ...knownCfg,
          imageUrl: withBaseUrl(knownCfg.imageUrl),
        }
      : undefined;

    const sitesPayload = meta.sites.map((s) => ({
      id: s.id,
      x: s.x,
      z: s.z,
      radius: s.radius,
      plantRects: s.plantRects,
      plantOutline: s.plantOutline,
    }));

    // When official VALORANT minimap transform is available, return immediately with zero canvas baking overhead!
    if (officialTransform) {
      return {
        dataUrl: officialTransform.imageUrl,
        bounds: {
          minX: meta.bounds.minX,
          maxX: meta.bounds.maxX,
          minZ: meta.bounds.minZ,
          maxZ: meta.bounds.maxZ,
        },
        officialTransform,
        sites: sitesPayload,
      };
    }

    if (typeof document === 'undefined' || this.triCount === 0) return null;

    if (!this.cachedRadarLayout) {
      this.initPlayableAreaMask([
        ...meta.attackerSpawns,
        ...meta.defenderSpawns,
        ...meta.deathmatchSpawns,
        ...meta.sites.map((s) => ({ x: s.x, y: s.y, z: s.z })),
        ...meta.waypoints.map((w) => ({ x: w.x, y: w.y, z: w.z })),
      ]);
    }
    const layout = this.cachedRadarLayout;
    if (!layout) return null;
    const { W, H, minX, maxX, minZ, maxZ, minSeedY, maxSeedY, floorY, wallMask, playable } = layout;

    // Pass 4: Write crisp VALORANT architectural radar pixels directly from the exact playable layout
    const canvas = document.createElement('canvas');
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;
    const img = ctx.createImageData(W, H);
    const data = img.data;
    const elevSpan = Math.max(1.0, maxSeedY - minSeedY);

    for (let gz = 0; gz < H; gz++) {
      for (let gx = 0; gx < W; gx++) {
        const idx = gz * W + gx;
        const pOff = idx * 4;

        if (playable[idx]) {
          if (wallMask[idx] === 1) {
            data[pOff] = 74;
            data[pOff + 1] = 95;
            data[pOff + 2] = 118;
            data[pOff + 3] = 248;
          } else {
            const normElev = Math.max(0, Math.min(1, (floorY[idx] - minSeedY) / elevSpan));
            const boost = Math.round(normElev * 18);
            data[pOff] = 26 + boost;
            data[pOff + 1] = 40 + boost;
            data[pOff + 2] = 54 + boost;
            data[pOff + 3] = 238;
          }
        } else {
          let touchesPlayable = false;
          for (let dz = -1; dz <= 1 && !touchesPlayable; dz++) {
            for (let dx = -1; dx <= 1; dx++) {
              const nx = gx + dx;
              const nz = gz + dz;
              if (nx >= 0 && nx < W && nz >= 0 && nz < H && playable[nz * W + nx]) {
                touchesPlayable = true;
                break;
              }
            }
          }
          if (touchesPlayable) {
            data[pOff] = 208;
            data[pOff + 1] = 220;
            data[pOff + 2] = 234;
            data[pOff + 3] = 255;
          }
        }
      }
    }

    for (let gz = 1; gz < H - 1; gz++) {
      for (let gx = 1; gx < W - 1; gx++) {
        const idx = gz * W + gx;
        if (wallMask[idx] !== 2) continue;
        let nearPlayable = false;
        for (let dz = -2; dz <= 2 && !nearPlayable; dz++) {
          for (let dx = -2; dx <= 2; dx++) {
            if (playable[(gz + dz) * W + (gx + dx)]) {
              nearPlayable = true;
              break;
            }
          }
        }
        if (nearPlayable) {
          const pOff = idx * 4;
          data[pOff] = 214;
          data[pOff + 1] = 226;
          data[pOff + 2] = 238;
          data[pOff + 3] = 255;
        }
      }
    }

    ctx.putImageData(img, 0, 0);

    return {
      dataUrl: canvas.toDataURL('image/png'),
      bounds: { minX, maxX, minZ, maxZ },
      sites: sitesPayload,
    };
  }

  /**
   * Builds multi-level height-conforming 3D tactical visual guides directly from the GLB collision triangles:
   * 1) Cyan horizontal head-level guide ribbons (`localFloorY + 1.58m`) across every interior wall/cover
   *    at multi-level elevations (Spawn, Mid, Heaven, Basement, Ramps)
   * 2) Ground grid overlay (1m minor lines + 4m bold cyan lines) conforming to actual floor & ramp heights
   */
  public buildTacticalVisualGuides3D(): TacticalVisualGuides3D {
    const root = new THREE.Group();
    root.name = 'DriveArenaVisualGuides3D';
    root.userData.__isCollidable = false;

    const headLineGroup = new THREE.Group();
    headLineGroup.name = 'DriveHeadLevelGuide3D';
    headLineGroup.userData.__isCollidable = false;
    headLineGroup.visible = false;

    const groundGridGroup = new THREE.Group();
    groundGridGroup.name = 'DriveGroundGrid3D';
    groundGridGroup.userData.__isCollidable = false;
    groundGridGroup.visible = false;

    const disposables: Array<{ dispose: () => void }> = [];

    const minX = Math.floor(this.bounds.minX);
    const maxX = Math.ceil(this.bounds.maxX);
    const minZ = Math.floor(this.bounds.minZ);
    const maxZ = Math.ceil(this.bounds.maxZ);
    const gridW = Math.max(1, Math.min(240, maxX - minX + 1));
    const gridD = Math.max(1, Math.min(240, maxZ - minZ + 1));

    const floorPrimary = new Float32Array(gridW * gridD);
    floorPrimary.fill(NaN);
    const floorUpper = new Float32Array(gridW * gridD);
    floorUpper.fill(NaN);

    const hasCeilingObstacle = (wx: number, wy: number, wz: number): boolean => {
      const gx = Math.floor(wx / CELL_SIZE);
      const gz = Math.floor(wz / CELL_SIZE);
      const arr = this.allCells.get(cellKey(gx, gz));
      if (!arr) return false;
      const minBlockY = wy + 0.28;
      const maxBlockY = wy + 1.62;
      for (let i = 0; i < arr.length; i++) {
        const o = arr[i] * TRI_STRIDE;
        if (this.tris[o + 12] > maxBlockY || this.tris[o + 13] < minBlockY) continue;
        const ax = this.tris[o], ay = this.tris[o + 1], az = this.tris[o + 2];
        const bx = this.tris[o + 3], by = this.tris[o + 4], bz = this.tris[o + 5];
        const cx = this.tris[o + 6], cy = this.tris[o + 7], cz = this.tris[o + 8];

        const v0x = cx - ax, v0z = cz - az;
        const v1x = bx - ax, v1z = bz - az;
        const v2x = wx - ax, v2z = wz - az;
        const dot00 = v0x * v0x + v0z * v0z;
        const dot01 = v0x * v1x + v0z * v1z;
        const dot02 = v0x * v2x + v0z * v2z;
        const dot11 = v1x * v1x + v1z * v1z;
        const dot12 = v1x * v2x + v1z * v2z;
        const denom = dot00 * dot11 - dot01 * dot01;
        if (Math.abs(denom) < 1e-8) continue;
        const invD = 1 / denom;
        const u = (dot11 * dot02 - dot01 * dot12) * invD;
        if (u < -0.01 || u > 1.01) continue;
        const v = (dot00 * dot12 - dot01 * dot02) * invD;
        if (v < -0.01 || u + v > 1.01) continue;

        const hy = ay + u * (cy - ay) + v * (by - ay);
        if (hy >= minBlockY && hy <= maxBlockY) {
          return true;
        }
      }
      return false;
    };

    const sampleOffsets: ReadonlyArray<readonly [number, number]> = [
      [0, 0],
      [0.18, 0],
      [-0.18, 0],
      [0, 0.18],
      [0, -0.18],
    ];
    const tmpLayers: number[] = [];

    for (let iz = 0; iz < gridD; iz++) {
      const wz = minZ + iz;
      for (let ix = 0; ix < gridW; ix++) {
        const wx = minX + ix;
        tmpLayers.length = 0;

        for (let si = 0; si < sampleOffsets.length; si++) {
          const sx = wx + sampleOffsets[si][0];
          const sz = wz + sampleOffsets[si][1];
          const gx = Math.floor(sx / CELL_SIZE);
          const gz = Math.floor(sz / CELL_SIZE);
          const arr = this.floorCells.get(cellKey(gx, gz));
          if (!arr) continue;

          for (let i = 0; i < arr.length; i++) {
            const o = arr[i] * TRI_STRIDE;
            if (this.tris[o + 10] < 0.68) continue;
            const ax = this.tris[o], ay = this.tris[o + 1], az = this.tris[o + 2];
            const bx = this.tris[o + 3], by = this.tris[o + 4], bz = this.tris[o + 5];
            const cx = this.tris[o + 6], cy = this.tris[o + 7], cz = this.tris[o + 8];
            if (
              sx < Math.min(ax, bx, cx) - 0.05 ||
              sx > Math.max(ax, bx, cx) + 0.05 ||
              sz < Math.min(az, bz, cz) - 0.05 ||
              sz > Math.max(az, bz, cz) + 0.05
            ) {
              continue;
            }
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
            if (u < -0.02 || u > 1.02) continue;
            const v = (dot00 * dot12 - dot01 * dot02) * invD;
            if (v < -0.02 || u + v > 1.02) continue;

            const hy = ay + u * (cy - ay) + v * (by - ay);
            if (!this.isWithinOfficialMapFootprint(sx, hy, sz, true)) continue;
            if (hasCeilingObstacle(sx, hy, sz)) continue;

            let merged = false;
            for (let li = 0; li < tmpLayers.length; li++) {
              if (Math.abs(tmpLayers[li] - hy) < 0.85) {
                if (hy > tmpLayers[li]) tmpLayers[li] = hy;
                merged = true;
                break;
              }
            }
            if (!merged) {
              tmpLayers.push(hy);
            }
          }
          if (tmpLayers.length > 0 && si === 0) break;
        }

        if (tmpLayers.length > 0) {
          tmpLayers.sort((a, b) => a - b);
          const idx = iz * gridW + ix;
          floorPrimary[idx] = tmpLayers[0];
          if (tmpLayers.length > 1 && tmpLayers[tmpLayers.length - 1] - tmpLayers[0] >= 2.0) {
            floorUpper[idx] = tmpLayers[tmpLayers.length - 1];
          }
        }
      }
    }

    // 1) Height-conforming Ground Grid Overlay (1m minor + 4m cyan major lines + major ribbon strips)
    const minorVerts: number[] = [];
    const majorVerts: number[] = [];
    const majorStripPos: number[] = [];
    const majorStripIdx: number[] = [];
    const halfW = 0.028;
    const gridOffset = 0.042;

    const pushStrip = (
      x0: number, y0: number, z0: number,
      x1: number, y1: number, z1: number,
      ox: number, oz: number
    ) => {
      const base = majorStripPos.length / 3;
      majorStripPos.push(
        x0 - ox, y0, z0 - oz,
        x0 + ox, y0, z0 + oz,
        x1 + ox, y1, z1 + oz,
        x1 - ox, y1, z1 - oz
      );
      majorStripIdx.push(base, base + 1, base + 2, base, base + 2, base + 3);
    };

    const layers = [floorPrimary, floorUpper];
    for (let l = 0; l < layers.length; l++) {
      const arr = layers[l];
      // Horizontal segments along X
      for (let iz = 0; iz < gridD; iz++) {
        const wz = minZ + iz;
        const isMajor = ((wz % 4) + 4) % 4 === 0;
        const dst = isMajor ? majorVerts : minorVerts;
        for (let ix = 0; ix < gridW - 1; ix++) {
          const y0 = arr[iz * gridW + ix];
          const y1 = arr[iz * gridW + ix + 1];
          if (!Number.isFinite(y0) || !Number.isFinite(y1) || Math.abs(y1 - y0) > 0.72) continue;
          const x0 = minX + ix;
          const x1 = x0 + 1;
          dst.push(x0, y0 + gridOffset, wz, x1, y1 + gridOffset, wz);
          if (isMajor) {
            pushStrip(x0, y0 + gridOffset, wz, x1, y1 + gridOffset, wz, 0, halfW);
          }
        }
      }
      // Horizontal segments along Z
      for (let ix = 0; ix < gridW; ix++) {
        const wx = minX + ix;
        const isMajor = ((wx % 4) + 4) % 4 === 0;
        const dst = isMajor ? majorVerts : minorVerts;
        for (let iz = 0; iz < gridD - 1; iz++) {
          const y0 = arr[iz * gridW + ix];
          const y1 = arr[(iz + 1) * gridW + ix];
          if (!Number.isFinite(y0) || !Number.isFinite(y1) || Math.abs(y1 - y0) > 0.72) continue;
          const z0 = minZ + iz;
          const z1 = z0 + 1;
          dst.push(wx, y0 + gridOffset, z0, wx, y1 + gridOffset, z1);
          if (isMajor) {
            pushStrip(wx, y0 + gridOffset, z0, wx, y1 + gridOffset, z1, halfW, 0);
          }
        }
      }
    }

    if (minorVerts.length > 0) {
      const minorGeo = new THREE.BufferGeometry();
      minorGeo.setAttribute('position', new THREE.Float32BufferAttribute(minorVerts, 3));
      const minorMat = new THREE.LineBasicMaterial({
        color: 0xb6ebff,
        transparent: true,
        opacity: 0.44,
        depthWrite: false,
        fog: false,
        toneMapped: false,
      });
      const minorLines = new THREE.LineSegments(minorGeo, minorMat);
      minorLines.userData.__isCollidable = false;
      minorLines.renderOrder = 3;
      minorLines.matrixAutoUpdate = false;
      minorLines.updateMatrix();
      groundGridGroup.add(minorLines);
      disposables.push(minorGeo, minorMat);
    }

    if (majorVerts.length > 0) {
      const majorGeo = new THREE.BufferGeometry();
      majorGeo.setAttribute('position', new THREE.Float32BufferAttribute(majorVerts, 3));
      const majorMat = new THREE.LineBasicMaterial({
        color: 0x2ef2ff,
        transparent: true,
        opacity: 0.86,
        depthWrite: false,
        fog: false,
        toneMapped: false,
      });
      const majorLines = new THREE.LineSegments(majorGeo, majorMat);
      majorLines.userData.__isCollidable = false;
      majorLines.renderOrder = 4;
      majorLines.matrixAutoUpdate = false;
      majorLines.updateMatrix();
      groundGridGroup.add(majorLines);
      disposables.push(majorGeo, majorMat);
    }

    if (majorStripIdx.length > 0) {
      const stripGeo = new THREE.BufferGeometry();
      stripGeo.setAttribute('position', new THREE.Float32BufferAttribute(majorStripPos, 3));
      stripGeo.setIndex(majorStripIdx);
      stripGeo.computeBoundingSphere();
      const stripMat = new THREE.MeshBasicMaterial({
        color: 0x2ef2ff,
        transparent: true,
        opacity: 0.62,
        side: THREE.DoubleSide,
        depthWrite: false,
        fog: false,
        toneMapped: false,
        polygonOffset: true,
        polygonOffsetFactor: -4,
        polygonOffsetUnits: -4,
      });
      const stripMesh = new THREE.Mesh(stripGeo, stripMat);
      stripMesh.userData.__isCollidable = false;
      stripMesh.renderOrder = 4;
      stripMesh.matrixAutoUpdate = false;
      stripMesh.updateMatrix();
      groundGridGroup.add(stripMesh);
      disposables.push(stripGeo, stripMat);
    }

    // 2) Multi-level Cyan Head-Level Wall Ribbons (y = localFloorY + 1.58m)
    const lookupFloorsNear = (wx: number, wz: number, out: number[]) => {
      out.length = 0;
      const cx = Math.round(wx - minX);
      const cz = Math.round(wz - minZ);
      const pushUnique = (yVal: number) => {
        if (!Number.isFinite(yVal)) return;
        for (let i = 0; i < out.length; i++) {
          if (Math.abs(out[i] - yVal) < 0.25) return;
        }
        out.push(yVal);
      };
      for (let dz = -1; dz <= 1; dz++) {
        const gz = cz + dz;
        if (gz < 0 || gz >= gridD) continue;
        for (let dx = -1; dx <= 1; dx++) {
          const gx = cx + dx;
          if (gx < 0 || gx >= gridW) continue;
          const idx = gz * gridW + gx;
          pushUnique(floorPrimary[idx]);
          pushUnique(floorUpper[idx]);
        }
      }
    };

    const intersectTriAtY = (
      ax: number, ay: number, az: number,
      bx: number, by: number, bz: number,
      cx: number, cy: number, cz: number,
      yPlane: number,
      outPts: number[]
    ): boolean => {
      outPts.length = 0;
      const edges = [
        ax, ay, az, bx, by, bz,
        bx, by, bz, cx, cy, cz,
        cx, cy, cz, ax, ay, az,
      ];
      for (let e = 0; e < 18; e += 6) {
        const x0 = edges[e], y0 = edges[e + 1], z0 = edges[e + 2];
        const x1 = edges[e + 3], y1 = edges[e + 4], z1 = edges[e + 5];
        if ((y0 < yPlane && y1 < yPlane) || (y0 > yPlane && y1 > yPlane)) continue;
        const dy = y1 - y0;
        if (Math.abs(dy) < 1e-6) continue;
        const t = (yPlane - y0) / dy;
        if (t < -1e-4 || t > 1 + 1e-4) continue;
        const px = x0 + (x1 - x0) * t;
        const pz = z0 + (z1 - z0) * t;
        // Deduplicate vertex hits
        if (
          outPts.length === 0 ||
          Math.hypot(px - outPts[0], pz - outPts[1]) > 1e-3
        ) {
          outPts.push(px, pz);
          if (outPts.length >= 4) return true;
        }
      }
      return outPts.length >= 4;
    };

    const headVerts: number[] = [];
    const headIdx: number[] = [];
    const ribbonHalfH = 0.028; // ~5.6cm crisp AimPro cyan head-level ribbon
    const sideOffset = 0.042;
    const tmpFloorsPos: number[] = [];
    const tmpFloorsNeg: number[] = [];
    const candidateHeights: Array<{ yTarget: number; pushX: number; pushZ: number }> = [];
    const segPts: number[] = [];

    for (let t = 0; t < this.triCount; t++) {
      const o = t * TRI_STRIDE;
      const absNy = Math.abs(this.tris[o + 10]);
      if (absNy >= 0.35) continue;
      const triMinY = this.tris[o + 12];
      const triMaxY = this.tris[o + 13];
      if (triMaxY - triMinY < 0.45) continue;

      const ax = this.tris[o], ay = this.tris[o + 1], az = this.tris[o + 2];
      const bx = this.tris[o + 3], by = this.tris[o + 4], bz = this.tris[o + 5];
      const cx = this.tris[o + 6], cy = this.tris[o + 7], cz = this.tris[o + 8];
      const midX = (ax + bx + cx) / 3;
      const midZ = (az + bz + cz) / 3;

      let hnx = this.tris[o + 9];
      let hnz = this.tris[o + 11];
      const hnLen = Math.hypot(hnx, hnz);
      if (hnLen < 1e-4) continue;
      hnx /= hnLen;
      hnz /= hnLen;

      if (!this.isWithinOfficialMapFootprint(midX, (triMinY + triMaxY) * 0.5, midZ, false)) {
        continue;
      }

      // Check floor elevations immediately on both sides of the wall triangle
      lookupFloorsNear(midX + hnx * 0.65, midZ + hnz * 0.65, tmpFloorsPos);
      lookupFloorsNear(midX - hnx * 0.65, midZ - hnz * 0.65, tmpFloorsNeg);

      candidateHeights.length = 0;
      const addFloorSide = (fy: number, sign: number) => {
        const yTarget = fy + AIMPRO_HEAD_LEVEL_HEIGHT_M;
        if (yTarget <= triMinY + 0.02 || yTarget >= triMaxY - 0.02) return;
        for (let k = 0; k < candidateHeights.length; k++) {
          if (
            Math.abs(candidateHeights[k].yTarget - yTarget) < 0.14 &&
            Math.sign(candidateHeights[k].pushX * hnx + candidateHeights[k].pushZ * hnz) === sign
          ) {
            return;
          }
        }
        candidateHeights.push({ yTarget, pushX: hnx * sign * sideOffset, pushZ: hnz * sign * sideOffset });
      };

      for (let i = 0; i < tmpFloorsPos.length; i++) addFloorSide(tmpFloorsPos[i], 1);
      for (let i = 0; i < tmpFloorsNeg.length; i++) addFloorSide(tmpFloorsNeg[i], -1);

      for (let ci = 0; ci < candidateHeights.length; ci++) {
        const { yTarget, pushX, pushZ } = candidateHeights[ci];
        if (!intersectTriAtY(ax, ay, az, bx, by, bz, cx, cy, cz, yTarget, segPts)) continue;
        const x0 = segPts[0], z0 = segPts[1];
        const x1 = segPts[2], z1 = segPts[3];
        const segLen = Math.hypot(x1 - x0, z1 - z0);
        if (segLen < 0.08) continue;

        if (segLen <= 2.2) {
          const base = headVerts.length / 3;
          headVerts.push(
            x0 + pushX, yTarget - ribbonHalfH, z0 + pushZ,
            x0 + pushX, yTarget + ribbonHalfH, z0 + pushZ,
            x1 + pushX, yTarget + ribbonHalfH, z1 + pushZ,
            x1 + pushX, yTarget - ribbonHalfH, z1 + pushZ
          );
          headIdx.push(base, base + 1, base + 2, base, base + 2, base + 3);
        } else {
          // Subdivide long wall triangles across stairs/ramps so ribbon height tracks local floor elevation
          const sign = Math.sign(pushX * hnx + pushZ * hnz) || 1;
          const slices = Math.min(14, Math.ceil(segLen / 1.6));
          const subFloors: number[] = [];
          for (let s = 0; s < slices; s++) {
            const f0 = s / slices;
            const f1 = (s + 1) / slices;
            const fm = (f0 + f1) * 0.5;
            const sxm = x0 + (x1 - x0) * fm;
            const szm = z0 + (z1 - z0) * fm;
            lookupFloorsNear(sxm + hnx * sign * 0.65, szm + hnz * sign * 0.65, subFloors);
            let localY = yTarget;
            let bestDiff = Infinity;
            for (let fi = 0; fi < subFloors.length; fi++) {
              const candY = subFloors[fi] + AIMPRO_HEAD_LEVEL_HEIGHT_M;
              if (candY <= triMinY + 0.02 || candY >= triMaxY - 0.02) continue;
              const diff = Math.abs(candY - yTarget);
              if (diff < 2.2 && diff < bestDiff) {
                bestDiff = diff;
                localY = candY;
              }
            }
            const sx0 = x0 + (x1 - x0) * f0;
            const sz0 = z0 + (z1 - z0) * f0;
            const sx1 = x0 + (x1 - x0) * f1;
            const sz1 = z0 + (z1 - z0) * f1;
            const base = headVerts.length / 3;
            headVerts.push(
              sx0 + pushX, localY - ribbonHalfH, sz0 + pushZ,
              sx0 + pushX, localY + ribbonHalfH, sz0 + pushZ,
              sx1 + pushX, localY + ribbonHalfH, sz1 + pushZ,
              sx1 + pushX, localY - ribbonHalfH, sz1 + pushZ
            );
            headIdx.push(base, base + 1, base + 2, base, base + 2, base + 3);
          }
        }
      }
    }

    if (headIdx.length > 0) {
      const headGeo = new THREE.BufferGeometry();
      headGeo.setAttribute('position', new THREE.Float32BufferAttribute(headVerts, 3));
      headGeo.setIndex(headIdx);
      headGeo.computeBoundingSphere();
      const headMat = new THREE.MeshBasicMaterial({
        color: 0x2ef2ff,
        transparent: true,
        opacity: 0.96,
        side: THREE.DoubleSide,
        depthWrite: false,
        fog: false,
        toneMapped: false,
        polygonOffset: true,
        polygonOffsetFactor: -4,
        polygonOffsetUnits: -4,
      });
      const headMesh = new THREE.Mesh(headGeo, headMat);
      headMesh.userData.__isCollidable = false;
      headMesh.renderOrder = 6;
      headMesh.matrixAutoUpdate = false;
      headMesh.updateMatrix();
      headLineGroup.add(headMesh);
      disposables.push(headGeo, headMat);
    }

    root.add(headLineGroup, groundGridGroup);

    return {
      group: root,
      headLineGroup,
      groundGridGroup,
      setVisibility: (showHeadLine: boolean, showGroundGrid: boolean) => {
        headLineGroup.visible = showHeadLine;
        groundGridGroup.visible = showGroundGrid;
      },
      dispose: () => {
        disposables.forEach((d) => d.dispose());
      },
    };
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
  buyBarriersGroup?: THREE.Group;
  buyBarriers?: CompiledMapBuyBarriers | null;
  ropes?: MapRopeDef[];
  teleporters?: TeleporterDef[];
  traversalVisuals?: MapTraversalVisuals;
  setVisualGuides?: (headLevelGuideLines: boolean, groundGridOverlay: boolean) => void;
  radarMap?: {
    dataUrl: string;
    bounds: { minX: number; maxX: number; minZ: number; maxZ: number };
    officialTransform?: OfficialMinimapTransform;
    sites: Array<{
      id: 'A' | 'B' | 'C';
      x: number;
      z: number;
      radius: number;
      plantRects?: Array<[number, number, number, number]>;
      plantOutline?: Array<[number, number]>;
    }>;
  } | null;
  dispose: () => void;
}

type ArchMaterialKind = 'concrete' | 'stone' | 'metal' | 'wood' | 'terracotta';

interface ProceduralArchPbrBundle {
  albedo: THREE.CanvasTexture;
  normalMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
}

/**
 * Checks whether an embedded GLB texture image is blown-out white (mean > 0.88)
 * OR a flat single-color placeholder (luminance stddev < 0.015).
 */
function isFlatOrBlownTexture(tex: THREE.Texture | null | undefined): boolean {
  const img = tex?.image as
    | HTMLImageElement
    | ImageBitmap
    | HTMLCanvasElement
    | undefined;
  if (!img || typeof document === 'undefined') return false;
  try {
    const c = document.createElement('canvas');
    c.width = 16;
    c.height = 16;
    const ctx = c.getContext('2d');
    if (!ctx) return false;
    ctx.drawImage(img as CanvasImageSource, 0, 0, 16, 16);
    const data = ctx.getImageData(0, 0, 16, 16).data;
    const n = 256;
    let sum = 0;
    let sumSq = 0;
    for (let i = 0; i < data.length; i += 4) {
      const lum = (data[i] * 0.299 + data[i + 1] * 0.587 + data[i + 2] * 0.114) / 255;
      sum += lum;
      sumSq += lum * lum;
    }
    const mean = sum / n;
    const variance = Math.max(0, sumSq / n - mean * mean);
    const stdDev = Math.sqrt(variance);
    // Preserve real sunlit cream stucco / desert sandstone textures; reject only truly flat placeholders or clipped pure-white masks
    return stdDev < 0.008 || (mean > 0.965 && stdDev < 0.03);
  } catch {
    return false;
  }
}

/**
 * Picks grounded, non-blown-out VALORANT architectural PBR styles & surface material family
 * for untextured or flat map materials.
 */
function pickArchitecturalFallbackStyle(matName: string): {
  kind: ArchMaterialKind;
  hex: number;
  roughness: number;
  metalness: number;
} {
  const n = (matName || '').toLowerCase();
  if (/wood|plank|crate|door|beam|barrel|pole|boat|bench|railing/.test(n)) {
    return { kind: 'wood', hex: 0x86654a, roughness: 0.84, metalness: 0.04 };
  }
  if (/terracotta|roof|clay|pot|brick|rust|copper|pig|red|crimson/.test(n)) {
    return { kind: 'terracotta', hex: 0xa6634b, roughness: 0.82, metalness: 0.06 };
  }
  if (/moss|vine|tree|foliage|leaf|leaves|grass|bush|plant|olive|hedge|ivy/.test(n)) {
    return { kind: 'stone', hex: 0x4f6d49, roughness: 0.9, metalness: 0.02 };
  }
  if (/metal|tech|generator|solar|pipe|iron|steel|vent|antenna|trim|gate|frame|radianite|kingdom|teleporter/.test(n)) {
    return { kind: 'metal', hex: 0x5c6775, roughness: 0.48, metalness: 0.42 };
  }
  if (/glass|window|stain|crystal|ice|snow|water|canal/.test(n)) {
    return { kind: 'metal', hex: 0x54798a, roughness: 0.34, metalness: 0.18 };
  }
  if (/tarp|fabric|cloth|banner|sack|laundry|awning|flag|canvas|sand|grain|desert/.test(n)) {
    return { kind: 'concrete', hex: 0xa99272, roughness: 0.9, metalness: 0.02 };
  }
  if (/stone|cobble|tile|floor|pave|statue|marble|pillar|column|arch/.test(n)) {
    return { kind: 'stone', hex: 0x9b9081, roughness: 0.86, metalness: 0.04 };
  }
  return { kind: 'concrete', hex: 0x978f82, roughness: 0.84, metalness: 0.05 };
}

function hash2D(x: number, y: number, seed: number): number {
  const h = Math.sin(x * 127.1 + y * 311.7 + seed * 74.7) * 43758.5453123;
  return h - Math.floor(h);
}

/**
 * Generates crisp tileable procedural architectural PBR textures (sRGB albedo + tangent-space normalMap + roughnessMap)
 * so untextured or low-detail surfaces on .glb maps render with rich VALORANT Ascent-grade micro-relief.
 */
function buildProceduralArchPbrBundle(
  kind: ArchMaterialKind,
  maxAniso: number,
  size = 256
): ProceduralArchPbrBundle | null {
  if (typeof document === 'undefined') return null;

  const height = new Float32Array(size * size);
  const seed =
    kind === 'concrete'
      ? 11
      : kind === 'stone'
      ? 23
      : kind === 'metal'
      ? 37
      : kind === 'wood'
      ? 53
      : 71;

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const idx = y * size + x;
      const u = x / size;
      const v = y / size;
      const nFine = hash2D(x, y, seed);
      const nCoarse = hash2D(Math.floor(x / 4), Math.floor(y / 4), seed + 3);
      const nMacro = hash2D(Math.floor(x / 16), Math.floor(y / 16), seed + 7);
      let h = 0.52 + (nFine - 0.5) * 0.14 + (nCoarse - 0.5) * 0.18 + (nMacro - 0.5) * 0.14;

      if (kind === 'concrete') {
        // Architectural plaster panels with clean recessed mortar grid
        const gx = (x % 64) < 2 || (x % 64) > 62;
        const gy = (y % 64) < 2 || (y % 64) > 62;
        if (gx || gy) h -= 0.32;
      } else if (kind === 'stone') {
        // Staggered Mediterranean ashlar masonry blocks
        const row = Math.floor(y / 32);
        const offsetX = (row % 2) * 32;
        const bx = (x + offsetX) % 64;
        const by = y % 32;
        const blockHash = hash2D(Math.floor((x + offsetX) / 64), row, seed + 13);
        h = 0.48 + (blockHash - 0.5) * 0.24 + (nFine - 0.5) * 0.16 + (nCoarse - 0.5) * 0.16;
        if (bx < 3 || by < 3) h -= 0.38;
      } else if (kind === 'metal') {
        // Brushed Kingdom alloy panels with bevel seams & micro-brushing
        const brush = hash2D(Math.floor(x / 12), y, seed + 5) * 0.14;
        h = 0.54 + brush + (nFine - 0.5) * 0.05;
        if (x % 128 < 2 || y % 64 < 2) h -= 0.34;
      } else if (kind === 'wood') {
        // Directional timber grain & plank seams
        const plankIdx = Math.floor(y / 32);
        const grain = Math.sin((u * 10 + hash2D(plankIdx, 2, seed) * 4) * Math.PI * 2 + nCoarse * 1.4) * 0.12;
        const streak = hash2D(Math.floor(x / 8), y, seed + 9) * 0.16;
        h = 0.5 + grain + streak + (nFine - 0.5) * 0.08;
        if (y % 32 < 2) h -= 0.36;
      } else {
        // Terracotta clay tile / warm brickwork
        const row = Math.floor(y / 24);
        const offsetX = (row % 2) * 24;
        const bx = (x + offsetX) % 48;
        const by = y % 24;
        const ridge = Math.sin((by / 24) * Math.PI) * 0.16;
        h = 0.46 + ridge + (nCoarse - 0.5) * 0.15 + (nFine - 0.5) * 0.1;
        if (bx < 2 || by < 2) h -= 0.34;
      }

      height[idx] = THREE.MathUtils.clamp(h, 0, 1);
    }
  }

  const baseRgb: [number, number, number] =
    kind === 'concrete'
      ? [164, 156, 144]
      : kind === 'stone'
      ? [162, 150, 134]
      : kind === 'metal'
      ? [102, 114, 128]
      : kind === 'wood'
      ? [144, 108, 78]
      : [176, 106, 82];

  const baseRough =
    kind === 'metal' ? 0.44 : kind === 'wood' ? 0.8 : kind === 'terracotta' ? 0.82 : 0.86;

  const albedoCanvas = document.createElement('canvas');
  albedoCanvas.width = size;
  albedoCanvas.height = size;
  const albedoCtx = albedoCanvas.getContext('2d')!;
  const albedoImg = albedoCtx.createImageData(size, size);

  const normalCanvas = document.createElement('canvas');
  normalCanvas.width = size;
  normalCanvas.height = size;
  const normalCtx = normalCanvas.getContext('2d')!;
  const normalImg = normalCtx.createImageData(size, size);

  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = size;
  roughCanvas.height = size;
  const roughCtx = roughCanvas.getContext('2d')!;
  const roughImg = roughCtx.createImageData(size, size);

  const bumpStrength = kind === 'metal' ? 2.1 : 3.2;

  for (let y = 0; y < size; y++) {
    const ym = (y - 1 + size) % size;
    const yp = (y + 1) % size;
    for (let x = 0; x < size; x++) {
      const xm = (x - 1 + size) % size;
      const xp = (x + 1) % size;
      const idx = y * size + x;
      const p = idx * 4;
      const h = height[idx];

      // Albedo shaded subtly by height & crevices
      const shade = 0.78 + h * 0.36;
      albedoImg.data[p] = Math.min(240, Math.max(24, Math.round(baseRgb[0] * shade)));
      albedoImg.data[p + 1] = Math.min(240, Math.max(24, Math.round(baseRgb[1] * shade)));
      albedoImg.data[p + 2] = Math.min(240, Math.max(24, Math.round(baseRgb[2] * shade)));
      albedoImg.data[p + 3] = 255;

      // Sobel-like tangent-space normal map from tileable heightfield
      const dX = (height[y * size + xp] - height[y * size + xm]) * bumpStrength;
      const dY = (height[yp * size + x] - height[ym * size + x]) * bumpStrength;
      const invLen = 1 / Math.sqrt(dX * dX + dY * dY + 1);
      normalImg.data[p] = Math.round((-dX * invLen * 0.5 + 0.5) * 255);
      normalImg.data[p + 1] = Math.round((-dY * invLen * 0.5 + 0.5) * 255);
      normalImg.data[p + 2] = Math.round((invLen * 0.5 + 0.5) * 255);
      normalImg.data[p + 3] = 255;

      // Roughness map: crevices rougher, raised ridges slightly smoother
      const rVal = THREE.MathUtils.clamp(baseRough + (0.52 - h) * 0.24, 0.25, 0.98);
      const rByte = Math.round(rVal * 255);
      roughImg.data[p] = rByte;
      roughImg.data[p + 1] = rByte;
      roughImg.data[p + 2] = rByte;
      roughImg.data[p + 3] = 255;
    }
  }

  albedoCtx.putImageData(albedoImg, 0, 0);
  normalCtx.putImageData(normalImg, 0, 0);
  roughCtx.putImageData(roughImg, 0, 0);

  const prepTex = (canvas: HTMLCanvasElement, isColor: boolean): THREE.CanvasTexture => {
    const t = new THREE.CanvasTexture(canvas);
    t.wrapS = THREE.RepeatWrapping;
    t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(3, 3);
    configureHighQualityTexture(t, maxAniso, isColor);
    return t;
  };

  return {
    albedo: prepTex(albedoCanvas, true),
    normalMap: prepTex(normalCanvas, false),
    roughnessMap: prepTex(roughCanvas, false),
  };
}

function configureHighQualityTexture(
  tex: THREE.Texture | null | undefined,
  maxAniso: number,
  isColorTexture: boolean
): void {
  if (!tex) return;
  optimizeTextureInPlace(tex, {
    role: 'map',
    nameOrUrl: tex.name || '',
    isColorTexture,
    maxAnisotropy: Math.min(4, Math.max(1, maxAniso)),
  });
}

/**
 * Attaches an AimPro / VALORANT lighting-calibration shader specifically for 3D .glb materials:
 * - Lifts indirect ambient bounce to prevent dark shadow crush in corners
 * - Applies crisp AimPro contrast ramp across lit midtones
 * - Suppresses waxy/plastic specular glare on matte architectural walls & floors
 */
function attachDriveGlbAimProShader(
  mat: THREE.MeshStandardMaterial,
  opts: { isMatte: boolean }
): THREE.MeshStandardMaterial {
  if (mat.userData.__driveGlbAimProAttached) return mat;
  mat.userData.__driveGlbAimProAttached = true;
  mat.userData.__aimProRampAttached = true;

  const isMatte = opts.isMatte;
  const hasOwnCacheKey = Object.prototype.hasOwnProperty.call(mat, 'customProgramCacheKey');
  const prevCacheKey = hasOwnCacheKey ? mat.customProgramCacheKey.bind(mat) : null;
  const hasOwnCompile = Object.prototype.hasOwnProperty.call(mat, 'onBeforeCompile');
  const prevCompile = hasOwnCompile ? mat.onBeforeCompile : null;

  mat.customProgramCacheKey = () => {
    const base = prevCacheKey ? prevCacheKey() : '';
    const tag = `drive_glb_aimpro_v2_${isMatte ? 'matte' : 'metal'}`;
    return base ? `${base}_${tag}` : tag;
  };

  mat.onBeforeCompile = (shader, renderer) => {
    if (prevCompile) prevCompile.call(mat, shader, renderer);
    if (!shader.fragmentShader.includes('#include <lights_fragment_end>')) return;

    if (!shader.fragmentShader.includes('alGameRamp(')) {
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <common>',
        `#include <common>\n${AIMPRO_GAME_RAMP_GLSL}`
      );
    }

    const specMul = isMatte ? '0.24' : '0.66';
    const envSpecMul = isMatte ? '0.20' : '0.62';

    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <lights_fragment_end>',
      `#include <lights_fragment_end>
{
  float alLitLuma = max(dot(reflectedLight.directDiffuse, vec3(0.299, 0.587, 0.114)), 1e-4);
  float alRamped = alGameRamp(clamp(alLitLuma * 0.62 + 0.26, 0.0, 1.0));
  float alRatio = mix(1.0, alRamped / max(alLitLuma, 0.22), 0.32);
  reflectedLight.directDiffuse *= clamp(alRatio, 0.84, 1.24);
  reflectedLight.indirectDiffuse = reflectedLight.indirectDiffuse * 1.28 + diffuseColor.rgb * 0.085;
  reflectedLight.directSpecular *= ${specMul};
  reflectedLight.indirectSpecular *= ${envSpecMul};
}`
    );
  };
  mat.needsUpdate = true;
  return mat;
}

/**
 * Optimizes a loaded 3D map material for crisp VALORANT-grade PBR rendering:
 * - SRGBColorSpace on albedo (map) & emissiveMap; NoColorSpace on normal/roughness/metalness/ao maps
 * - Full hardware anisotropic filtering + LinearMipmapLinearFilter on ALL texture channels
 * - Matte architectural roughness (0.75-0.92) & suppressed IBL/specular glare for clear enemy silhouettes
 * - Procedural architectural albedo + normalMap + roughnessMap fallback for untextured/flat materials
 * - Subtle procedural normalMap relief when embedded albedo lacks a normalMap
 */
export function sanitizeDriveMapMaterial(
  mat: THREE.Material,
  fallbackName = '',
  maxAniso = 4,
  pbrBank?: Map<ArchMaterialKind, ProceduralArchPbrBundle>,
  isSoftwareGl = false,
  _legacyPendingNormals?: unknown,
  mapId = 'ascent'
): void {
  mat.side = THREE.DoubleSide;
  const labelForOpacity = `${mat.name || ''} ${fallbackName || ''}`;
  const isLegitTranslucent =
    /(^|[_\-\s./])(glass|windowglass|decal|foliage|leaf|leaves|vine|ivy|fx|vfx|particle|smoke|steam|water|puddle|cloud|fog)([_\-\s./0-9]|$)/i.test(
      labelForOpacity
    ) && !SOLID_ARCH_OVERRIDE_RE.test(labelForOpacity);
  if (!isLegitTranslucent) {
    mat.transparent = false;
    mat.opacity = 1.0;
    mat.depthWrite = true;
  }
  if (mat instanceof THREE.MeshStandardMaterial) {
    // Configure existing non-color data maps with full anisotropy & mipmaps
    configureHighQualityTexture(mat.normalMap, maxAniso, false);
    configureHighQualityTexture(mat.roughnessMap, maxAniso, false);
    configureHighQualityTexture(mat.metalnessMap, maxAniso, false);
    configureHighQualityTexture(mat.aoMap, maxAniso, false);

    // Preserve legitimate emissive maps in sRGB; strip blown-white masks or leaked emissives
    if (mat.emissiveMap && !isFlatOrBlownTexture(mat.emissiveMap)) {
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

    const style = pickArchitecturalFallbackStyle(mat.name || fallbackName);
    const isMatte = style.kind !== 'metal';

    // Suppress RoomEnvironment plastic sheen on matte architectural walls & floors
    mat.envMapIntensity = isMatte ? 0.20 : 0.44;
    if (typeof mat.aoMapIntensity === 'number') {
      mat.aoMapIntensity = Math.min(mat.aoMapIntensity, 0.24);
    }

    const procSize = isSoftwareGl ? 256 : 512;
    const getBundle = (): ProceduralArchPbrBundle | null => {
      if (!pbrBank) return null;
      let b = pbrBank.get(style.kind);
      if (!b) {
        const created =
          buildValorantGlbFallbackTriplet(style.kind, mapId, maxAniso, isSoftwareGl) ??
          buildProceduralArchPbrBundle(style.kind, maxAniso, procSize);
        if (created) {
          pbrBank.set(style.kind, created);
          b = created;
        }
      }
      return b || null;
    };

    const hasValidTexture = Boolean(mat.map) && !isFlatOrBlownTexture(mat.map);
    if (hasValidTexture && mat.map) {
      configureHighQualityTexture(mat.map, maxAniso, true);
      // Keep albedo vibrant and crisp while preventing white clipping under strong sunlight
      const lum = mat.color.r * 0.299 + mat.color.g * 0.587 + mat.color.b * 0.114;
      if (lum > 0.94) {
        mat.color.setHex(0xf4f1ea);
      }

      // Keep embedded GLB painted diffuse crisp and clean without mid-match Sobel normalMap
      // synthesis mutations (eliminates shader recompilation stutters & saves 2 texture taps/pixel).

      if (isMatte) {
        mat.roughness = THREE.MathUtils.clamp(
          mat.roughness > 0 ? mat.roughness : 0.86,
          mat.roughnessMap ? 0.80 : 0.75,
          0.92
        );
        mat.metalness = THREE.MathUtils.clamp(
          Number.isFinite(mat.metalness) ? mat.metalness : 0.0,
          0.0,
          0.03
        );
      } else {
        mat.roughness = THREE.MathUtils.clamp(
          mat.roughness > 0 ? mat.roughness : 0.56,
          0.45,
          0.72
        );
        mat.metalness = THREE.MathUtils.clamp(
          Number.isFinite(mat.metalness) ? mat.metalness : 0.24,
          0.08,
          0.46
        );
      }
    } else {
      // Preserve authentic artistic base color from GLB when it isn't Blender's flat white/gray default
      const origColor = mat.color.clone();
      const maxC = Math.max(origColor.r, origColor.g, origColor.b);
      const minC = Math.min(origColor.r, origColor.g, origColor.b);
      const origLum = origColor.r * 0.299 + origColor.g * 0.587 + origColor.b * 0.114;
      const hasCustomTint = maxC - minC >= 0.06 || (origLum > 0.05 && origLum < 0.72);

      if (mat.map) {
        mat.map.dispose();
        mat.map = null;
      }
      const bundle = getBundle();
      if (bundle) {
        mat.map = bundle.albedo;
        mat.normalMap = bundle.normalMap;
        mat.normalScale.set(0.76, 0.76);
        mat.roughnessMap = bundle.roughnessMap;
        if (hasCustomTint) {
          const lifted =
            origLum < 0.14
              ? origColor.clone().lerp(new THREE.Color(0x6e6a63), 0.26)
              : origColor;
          mat.color.copy(lifted).lerp(new THREE.Color(0xffffff), 0.28);
        } else {
          mat.color.setHex(style.hex).lerp(new THREE.Color(0xffffff), 0.42);
        }
        mat.roughness = isMatte ? 0.88 : 0.60;
        mat.metalness = isMatte ? 0.02 : style.metalness;
      } else {
        if (!hasCustomTint) {
          mat.color.setHex(style.hex);
        } else if (origLum < 0.14) {
          mat.color.copy(origColor).lerp(new THREE.Color(0x6e6a63), 0.26);
        }
        mat.roughness = isMatte
          ? THREE.MathUtils.clamp(style.roughness, 0.75, 0.92)
          : style.roughness;
        mat.metalness = isMatte ? 0.02 : style.metalness;
      }
    }

    if (
      !mat.transparent &&
      !(typeof mat.alphaTest === 'number' && mat.alphaTest > 0) &&
      !mat.userData.__driveGlbAimProAttached
    ) {
      attachDriveGlbAimProShader(mat, { isMatte });
    }
    mat.needsUpdate = true;
  } else if ('map' in mat && (mat as THREE.MeshBasicMaterial).map) {
    const bm = mat as THREE.MeshBasicMaterial;
    configureHighQualityTexture(bm.map, maxAniso, true);
    bm.needsUpdate = true;
  }
}

/**
 * Optimizes a loaded GLB scene by collapsing identical (geometry, material, collidable) Mesh nodes
 * into THREE.InstancedMesh objects (~10x fewer WebGL draw calls -> smooth 60 FPS) while preserving
 * exact world transforms and non-collidable classification tags.
 */
/**
 * Checks whether a loaded 3D scene root (or its immediate Blender/glTF pivot child)
 * ALREADY carries a ±90° X-axis conversion (Z-up -> Y-up), preventing double rotation.
 */
function hasExistingZUpToYUpRotation(root: THREE.Object3D): boolean {
  const candidates: THREE.Object3D[] = [root, ...root.children];
  const euler = new THREE.Euler();
  const up = new THREE.Vector3();
  for (const node of candidates) {
    euler.setFromQuaternion(node.quaternion, 'XYZ');
    const absRx = Math.abs(euler.x);
    if (Math.abs(absRx - Math.PI / 2) < 0.08) {
      return true;
    }
    // Also detect non-identity rotation mapping local +Z to world ±Y
    up.set(0, 0, 1).applyQuaternion(node.quaternion);
    if (Math.abs(up.y) > 0.96) {
      return true;
    }
  }
  return false;
}

/**
 * Inspects finalized world-space geometry to detect raw Z-up Blender exports that were NOT
 * converted to Y-up by the exporter. Guaranteed to return false if an X-axis conversion is
 * already present on the root hierarchy (prevents double rotation).
 */
function isSceneStillZUp(root: THREE.Object3D): boolean {
  if (hasExistingZUpToYUpRotation(root)) return false;

  root.updateMatrixWorld(true);
  const box = computeExactSceneWorldBox(root);
  if (box.isEmpty()) return false;
  const size = box.getSize(new THREE.Vector3());

  // Architectural maps are much wider horizontally than tall vertically.
  // In a raw un-rotated Z-up map, the two large horizontal axes are X & Y while Z is short height.
  if (size.z < 1e-3 || size.y <= size.z * 1.85 || size.x <= size.z * 1.4) {
    return false;
  }

  // Confirm via sampled world-space triangle normals: Z-up floors have |nz| > 0.85, Y-up floors have |ny| > 0.85
  let yFlatArea = 0;
  let zFlatArea = 0;
  const a = new THREE.Vector3();
  const b = new THREE.Vector3();
  const c = new THREE.Vector3();
  const e1 = new THREE.Vector3();
  const e2 = new THREE.Vector3();
  const n = new THREE.Vector3();
  const instM = new THREE.Matrix4();
  let sampledMeshes = 0;

  root.traverse((obj) => {
    if (sampledMeshes >= 120) return;
    if (!(obj instanceof THREE.Mesh) || !obj.geometry || !obj.visible) return;
    const posAttr = obj.geometry.getAttribute('position') as THREE.BufferAttribute | undefined;
    if (!posAttr) return;
    const index = obj.geometry.getIndex();
    const triTotal = index ? Math.floor(index.count / 3) : Math.floor(posAttr.count / 3);
    if (triTotal === 0) return;
    sampledMeshes++;

    const worldMat =
      obj instanceof THREE.InstancedMesh && obj.count > 0
        ? (obj.getMatrixAt(0, instM), instM.premultiply(obj.matrixWorld))
        : obj.matrixWorld;

    const step = Math.max(1, Math.floor(triTotal / 40));
    for (let t = 0; t < triTotal; t += step) {
      const i0 = index ? index.getX(t * 3) : t * 3;
      const i1 = index ? index.getX(t * 3 + 1) : t * 3 + 1;
      const i2 = index ? index.getX(t * 3 + 2) : t * 3 + 2;
      a.fromBufferAttribute(posAttr, i0).applyMatrix4(worldMat);
      b.fromBufferAttribute(posAttr, i1).applyMatrix4(worldMat);
      c.fromBufferAttribute(posAttr, i2).applyMatrix4(worldMat);
      e1.subVectors(b, a);
      e2.subVectors(c, a);
      n.crossVectors(e1, e2);
      const area2 = n.length();
      if (area2 < 1e-4) continue;
      const absNy = Math.abs(n.y) / area2;
      const absNz = Math.abs(n.z) / area2;
      if (absNy > 0.85) yFlatArea += area2;
      if (absNz > 0.85) zFlatArea += area2;
    }
  });

  return zFlatArea > yFlatArea * 2.2;
}

/**
 * Computes the exact world-space bounding box of a loaded hierarchy including both regular Meshes
 * and GPU InstancedMeshes (EXT_mesh_gpu_instancing), respecting every parent Empty transform.
 */
export function computeExactSceneWorldBox(
  root: THREE.Object3D,
  onlyCollidable = false,
  fullBoxRef?: THREE.Box3
): THREE.Box3 {
  root.updateMatrixWorld(true);
  const out = new THREE.Box3();
  const tmpBox = new THREE.Box3();
  const instMat = new THREE.Matrix4();
  const worldMat = new THREE.Matrix4();

  root.traverse((obj) => {
    if (!(obj instanceof THREE.Mesh) || !obj.geometry) return;
    let cur: THREE.Object3D | null = obj;
    while (cur) {
      if (cur.visible === false) return;
      cur = cur.parent;
    }
    if (onlyCollidable && !isCollidableMapMesh(obj, fullBoxRef)) return;
    if (!obj.geometry.boundingBox) obj.geometry.computeBoundingBox();
    const localBBox = obj.geometry.boundingBox;
    if (!localBBox || localBBox.isEmpty()) return;

    if (obj instanceof THREE.InstancedMesh) {
      for (let i = 0; i < obj.count; i++) {
        obj.getMatrixAt(i, instMat);
        worldMat.multiplyMatrices(obj.matrixWorld, instMat);
        tmpBox.copy(localBBox).applyMatrix4(worldMat);
        if (Number.isFinite(tmpBox.min.x) && Number.isFinite(tmpBox.max.x)) {
          out.union(tmpBox);
        }
      }
    } else {
      tmpBox.copy(localBBox).applyMatrix4(obj.matrixWorld);
      if (Number.isFinite(tmpBox.min.x) && Number.isFinite(tmpBox.max.x)) {
        out.union(tmpBox);
      }
    }
  });

  return out;
}

/**
 * Safely wraps a Blender-exported / free 3D map scene inside outer normalization groups so the
 * original scene's root position, rotation, and scale are NEVER clobbered:
 * 1. Immediately executes updateMatrixWorld(true) to finalize every Empty/parent/child transform.
 * 2. Protects against double Z-up -> Y-up rotation, fixing Z-up ONLY if the raw file actually needs it.
 * 3. Normalizes abnormal Blender scales (e.g. 100x cm or 0.01x mm) and optional XZ-center / floor grounding
 *    on the outer wrapper, then locks all final world matrices via updateMatrixWorld(true).
 */
export function normalizeBlenderMapHierarchy(
  rawScene: THREE.Object3D,
  options: {
    autoFixZUp?: boolean;
    autoCenterAndGround?: boolean;
    minHorizSpan?: number;
    maxHorizSpan?: number;
    smallTargetSpan?: number;
    largeTargetSpan?: number;
  } = {}
): {
  root: THREE.Group;
  scaleFactor: number;
  appliedZUpFix: boolean;
  worldBox: THREE.Box3;
} {
  const {
    autoFixZUp = false,
    autoCenterAndGround = false,
    minHorizSpan = 22,
    maxHorizSpan = 240,
    smallTargetSpan = 56,
    largeTargetSpan = 96,
  } = options;

  // Step 1: Wrap rawScene without mutating its own position/rotation/scale and lock world matrices
  const axisWrapper = new THREE.Group();
  axisWrapper.name = 'BlenderAxisWrapper';
  axisWrapper.add(rawScene);
  axisWrapper.updateMatrixWorld(true);

  // Step 2: Z-up -> Y-up integrity check (never double-rotates glTF/Blender scenes already in Y-up)
  let appliedZUpFix = false;
  if (autoFixZUp && isSceneStillZUp(axisWrapper)) {
    axisWrapper.rotation.x = -Math.PI / 2;
    axisWrapper.updateMatrixWorld(true);
    appliedZUpFix = true;
  }

  const fullBox = computeExactSceneWorldBox(axisWrapper, false);
  const collidableBox = computeExactSceneWorldBox(axisWrapper, true, fullBox);
  const activeBox = collidableBox.isEmpty() ? fullBox : collidableBox;

  const size = new THREE.Vector3();
  const center = new THREE.Vector3();
  if (!activeBox.isEmpty()) {
    activeBox.getSize(size);
    activeBox.getCenter(center);
  }

  const horizSpan = Math.max(size.x, size.z);
  let scaleFactor = 1.0;
  if (horizSpan > 0.05 && horizSpan < minHorizSpan) {
    scaleFactor = smallTargetSpan / horizSpan;
  } else if (horizSpan > maxHorizSpan) {
    scaleFactor = largeTargetSpan / horizSpan;
  }

  // Step 3: Apply scale & optional centering/grounding on a clean outer group (never overwrites rawScene!)
  const normRoot = new THREE.Group();
  normRoot.name = 'NormalizedBlenderMapRoot';
  normRoot.add(axisWrapper);
  if (Math.abs(scaleFactor - 1.0) >= 0.01) {
    normRoot.scale.setScalar(scaleFactor);
  }
  if (autoCenterAndGround && !activeBox.isEmpty()) {
    normRoot.position.set(
      -center.x * scaleFactor,
      -activeBox.min.y * scaleFactor,
      -center.z * scaleFactor
    );
  }
  normRoot.updateMatrixWorld(true);

  const worldBox = computeExactSceneWorldBox(normRoot, false);
  return { root: normRoot, scaleFactor, appliedZUpFix, worldBox };
}

/**
 * Copies a finalized 4x4 world matrix onto a standalone extracted mesh WITHOUT losing
 * non-uniform parent scale + child rotation (shear) or Blender negative/mirror scales.
 */
function applyExactWorldTransformToMesh(mesh: THREE.Mesh, worldMat: THREE.Matrix4): void {
  worldMat.decompose(mesh.position, mesh.quaternion, mesh.scale);
  mesh.matrix.copy(worldMat);
  mesh.matrixAutoUpdate = false;
  mesh.matrixWorldNeedsUpdate = true;
}

/**
 * Optimizes a loaded GLB scene by collapsing identical (geometry, material, collidable) Mesh nodes
 * into THREE.InstancedMesh objects (~10x fewer WebGL draw calls -> smooth 60 FPS) while preserving
 * 100% of Blender's finalized world transforms (Empty parents, 100x scale, negative/mirror scale,
 * non-uniform parent shear, EXT_mesh_gpu_instancing InstancedMeshes, and multi-material slots).
 */
function buildInstancedSceneGroup(
  rawScene: THREE.Object3D,
  maxAniso: number,
  isSoftwareGl: boolean,
  mapId = 'ascent'
): THREE.Group {
  rawScene.updateMatrixWorld(true);
  const sceneWorldBox = computeExactSceneWorldBox(rawScene, false);
  const outGroup = new THREE.Group();
  outGroup.name = 'DriveMapInstancedGroup';

  const buckets = new Map<
    string,
    {
      geo: THREE.BufferGeometry;
      mat: THREE.Material;
      matrices: THREE.Matrix4[];
      castShadow: boolean;
      collidable: boolean;
      hasNegativeScale: boolean;
    }
  >();

  const tunedMats = new Set<THREE.Material>();
  const pbrBank = new Map<ArchMaterialKind, ProceduralArchPbrBundle>();

  const doorBox = new THREE.Box3();
  const doorSize = new THREE.Vector3();
  const openShutterOffsetMat = new THREE.Matrix4();
  const tmpInstMat = new THREE.Matrix4();

  const ensureMaterialTuned = (mat: THREE.Material, fallbackName: string) => {
    if (tunedMats.has(mat)) return;
    tunedMats.add(mat);
    sanitizeDriveMapMaterial(
      mat,
      fallbackName,
      maxAniso,
      pbrBank,
      isSoftwareGl,
      undefined,
      mapId
    );
  };

  rawScene.traverse((obj) => {
    if (!(obj instanceof THREE.Mesh) || !obj.geometry) return;
    // Skip hidden meshes or hidden parent subtrees completely
    let cur: THREE.Object3D | null = obj;
    while (cur) {
      if (cur.visible === false) return;
      cur = cur.parent;
    }

    const rawMaterials = Array.isArray(obj.material) ? obj.material : [obj.material];
    const validMaterials = rawMaterials.filter((m): m is THREE.Material => Boolean(m));
    if (validMaterials.length === 0) return;

    const isMultiMat = Array.isArray(obj.material) && validMaterials.length > 1;
    const primaryMat = validMaterials[0];

    if (!obj.geometry.boundingBox) {
      obj.geometry.computeBoundingBox();
    }

    // Collect every finalized world matrix for this Mesh (expanding Blender EXT_mesh_gpu_instancing!)
    const instanceWorldMats: THREE.Matrix4[] = [];
    if (obj instanceof THREE.InstancedMesh) {
      for (let i = 0; i < obj.count; i++) {
        obj.getMatrixAt(i, tmpInstMat);
        const wm = new THREE.Matrix4().multiplyMatrices(obj.matrixWorld, tmpInstMat);
        // Skip degenerate zero-scale instances
        if (Math.abs(wm.determinant()) < 1e-12) continue;
        instanceWorldMats.push(wm);
      }
    } else {
      if (Math.abs(obj.matrixWorld.determinant()) >= 1e-12) {
        instanceWorldMats.push(obj.matrixWorld.clone());
      }
    }
    if (instanceWorldMats.length === 0) return;

    const matName = primaryMat.name || '';
    const fullLabel = `${obj.name || ''} ${matName}`;

    // Classify base collidability BEFORE material mutations
    const baseCollidable = isCollidableMapMesh(obj, sceneWorldBox);
    for (const m of validMaterials) {
      ensureMaterialTuned(m, obj.name || '');
    }

    for (let mi = 0; mi < instanceWorldMats.length; mi++) {
      const worldMat = instanceWorldMats[mi];
      let forceNonCollidable = false;
      let forceCollidable = false;
      let skipInstance = false;

      if (obj.geometry.boundingBox) {
        doorBox.copy(obj.geometry.boundingBox).applyMatrix4(worldMat);
        doorBox.getSize(doorSize);
        const inVerticalBand = doorBox.min.y < 5.4 && doorBox.max.y > -4.2;
        const inPlayableBand = inVerticalBand && doorSize.y >= 0.9;

        // Flat horizontal walkable floor/grate/hatch/glass deck slabs MUST NEVER be deleted as
        // doorway blockers (e.g. metal mesh walkways `Construction_M0_WalkwayFenceVent_MI`,
        // horizontal floor grates/hatches `FTDoor_0_M0_C_MI`, or flat glass-over-grate floors).
        const horizMin = Math.min(doorSize.x, doorSize.z);
        const horizMax = Math.max(doorSize.x, doorSize.z);
        const isFlatHorizontalSlab =
          doorSize.y <= 0.45 &&
          horizMin >= 0.45 &&
          horizMax >= 0.65 &&
          horizMax > doorSize.y * 4.0;

        // Remove low canal archway blocker slab at Ascent Site B Main canal (-38, y=-3..-1.4, -34.6)
        const isAscentCanalSlab =
          /BMainArchway_0_MI/i.test(fullLabel) &&
          doorSize.y <= 2.15 &&
          horizMin <= 0.65 &&
          doorBox.min.y < -1.4;
        if (isAscentCanalSlab) {
          skipInstance = true;
        } else if (
          mapId === 'ascent' &&
          inPlayableBand &&
          ASCENT_SWITCHABLE_DOOR_RE.test(fullLabel)
        ) {
          // Only raise the two authentic VALORANT switchable interior mechanical doors on Ascent
          // (B Market `FTDoor_0_M0_A_MI` and A Tree `Metal_M0_SlatedDoorIndoor_MI`).
          openShutterOffsetMat.makeTranslation(0, Math.min(3.1, Math.max(2.35, doorSize.y * 0.88)), 0);
          worldMat.premultiply(openShutterOffsetMat);
          forceNonCollidable = true;
        } else if (
          !isFlatHorizontalSlab &&
          inVerticalBand &&
          doorSize.y >= 0.08 &&
          SOLID_CLOSED_BOUNDARY_DOOR_RE.test(fullLabel)
        ) {
          // Keep all other exterior gates, spawn barriers, shop doors, teleporter exit shutters,
          // curtains, and window panes closed and solid so out-of-bounds areas remain sealed off.
          forceCollidable = true;
        }

        // Guarantee solid floor/cover collision on horizontal metal-grate, catwalk, floor-glass decks,
        // walkable grass/dirt/mud terrain (Ascent Mid Courtyard, A Garden, B Lobby), flat floor rugs,
        // puddles, and tarp-covered radianite crates.
        if (
          !skipInstance &&
          inVerticalBand &&
          (/(walkway|grate|catwalk|scaffold|grid|glass_m0d|glassstylized_m3|ftdoor_0_m0_c|grass_m0_a|grass_m0_dirtblend|mud_m0|mud_m3|dirt_m1|blendable_m3|trashground|floorgrass|tilesgrass|herringbonegrass|rug_0_m0_floor|rug_0_m0_arearug|puddle_1_m0|puddle_2_m0|tarpcrate)/i.test(fullLabel) ||
            (isFlatHorizontalSlab &&
              !/(decal|foliage|leaf|cloth|curtain|awning|water|wire|paper|graffiti)/i.test(fullLabel))) &&
          !/(grass_m0_cards|grass_4_dry|rug_0_m0_hanging|tarp_0_m0_draped|tarp_0_m1_hanging|hangingtarp|tarphanging)/i.test(fullLabel)
        ) {
          forceCollidable = true;
        }
      }

      if (skipInstance) continue;

      const collidable = forceNonCollidable ? false : forceCollidable ? true : baseCollidable;
      const worldSize = obj.geometry.boundingBox ? doorSize : null;
      const isStructuralCaster =
        collidable && Boolean(worldSize && worldSize.y > 0.55 && Math.max(worldSize.x, worldSize.z) < 95);
      const isNegScale = worldMat.determinant() < 0;

      // Preserve multi-material meshes verbatim with exact 4x4 world matrix (never drop material slots 1..N)
      if (isMultiMat) {
        const mesh = new THREE.Mesh(obj.geometry, obj.material);
        applyExactWorldTransformToMesh(mesh, worldMat);
        mesh.userData.__isCollidable = collidable;
        mesh.frustumCulled = !isNegScale;
        mesh.matrixAutoUpdate = false;
        mesh.receiveShadow = !isSoftwareGl;
        mesh.castShadow = !isSoftwareGl && isStructuralCaster;
        outGroup.add(mesh);
        continue;
      }

      // Partition InstancedMesh buckets into 22m x 22m spatial chunks so frustum & wall-occlusion
      // culling can drop off-screen/occluded map rooms instead of drawing whole-map batches!
      const instCx = obj.geometry.boundingBox
        ? (doorBox.min.x + doorBox.max.x) * 0.5
        : worldMat.elements[12];
      const instCz = obj.geometry.boundingBox
        ? (doorBox.min.z + doorBox.max.z) * 0.5
        : worldMat.elements[14];
      const baseKey = `${obj.geometry.uuid}_${primaryMat.uuid}_${collidable ? 'c' : 'n'}`;
      const key = buildSpatialChunkKey(baseKey, instCx, instCz, 22);
      let bucket = buckets.get(key);
      if (!bucket) {
        bucket = {
          geo: obj.geometry,
          mat: primaryMat,
          matrices: [],
          castShadow: isStructuralCaster,
          collidable,
          hasNegativeScale: isNegScale,
        };
        buckets.set(key, bucket);
      } else if (isNegScale) {
        bucket.hasNegativeScale = true;
      }
      bucket.matrices.push(worldMat);
    }
  });

  // Spatially merge single-instance static meshes that share the same material + collidability
  // inside 28m x 28m cells to slash WebGL draw calls by 60-85% while keeping tight frustum bounds!
  interface SingleStaticEntry {
    geo: THREE.BufferGeometry;
    worldMat: THREE.Matrix4;
    hasNegativeScale: boolean;
  }
  const staticMergeBuckets = new Map<
    string,
    {
      mat: THREE.Material;
      collidable: boolean;
      castShadow: boolean;
      items: SingleStaticEntry[];
    }
  >();

  const tmpSingleBox = new THREE.Box3();
  const tmpSingleCenter = new THREE.Vector3();
  const unmergeableSingles: Array<{
    item: SingleStaticEntry;
    mat: THREE.Material;
    collidable: boolean;
    castShadow: boolean;
  }> = [];

  buckets.forEach(({ geo, mat, matrices, castShadow, collidable, hasNegativeScale }) => {
    if (matrices.length === 1) {
      const m0 = matrices[0];
      const hasMorphTargets = Boolean(
        geo.morphAttributes && Object.keys(geo.morphAttributes).length > 0
      );
      // Strict anti-corruption guards: never merge negative-scale mirrored meshes (det < 0)
      // or morph-target geometries into static batches.
      if (hasNegativeScale || hasMorphTargets) {
        recordStaticOptimizationMetrics(
          hasNegativeScale
            ? { skippedMirroredMeshes: 1 }
            : { skippedDynamicOrSpecialMeshes: 1 }
        );
        unmergeableSingles.push({
          item: { geo, worldMat: m0, hasNegativeScale },
          mat,
          collidable,
          castShadow,
        });
        return;
      }

      let cx = m0.elements[12];
      let cz = m0.elements[14];
      if (geo.boundingBox) {
        tmpSingleBox.copy(geo.boundingBox).applyMatrix4(m0);
        tmpSingleBox.getCenter(tmpSingleCenter);
        cx = tmpSingleCenter.x;
        cz = tmpSingleCenter.z;
      }
      const attrSig = getGeometryAttributeSignature(geo);
      const mergeBase = `${mat.uuid}_${collidable ? 'c' : 'n'}_${castShadow ? 's' : '0'}_${attrSig}`;
      const mergeKey = buildSpatialChunkKey(mergeBase, cx, cz, 28);
      let mb = staticMergeBuckets.get(mergeKey);
      if (!mb) {
        mb = { mat, collidable, castShadow, items: [] };
        staticMergeBuckets.set(mergeKey, mb);
      }
      mb.items.push({ geo, worldMat: m0, hasNegativeScale: false });
    } else {
      const im = new THREE.InstancedMesh(geo, mat, matrices.length);
      for (let i = 0; i < matrices.length; i++) {
        im.setMatrixAt(i, matrices[i]);
      }
      im.instanceMatrix.needsUpdate = true;
      im.computeBoundingBox();
      im.computeBoundingSphere();
      im.userData.__isCollidable = collidable;
      // Disable Three.js internal sphere culling on negative-scale instances; SceneVisibilityCuller
      // culls them accurately via their exact transformed world Box3!
      im.frustumCulled = !hasNegativeScale;
      im.matrixAutoUpdate = false;
      im.updateMatrix();
      im.receiveShadow = !isSoftwareGl;
      im.castShadow = !isSoftwareGl && castShadow && matrices.length <= 220;
      outGroup.add(im);
    }
  });

  const addFallbackSingleMesh = (
    item: SingleStaticEntry,
    mat: THREE.Material,
    collidable: boolean,
    castShadow: boolean
  ) => {
    const mesh = new THREE.Mesh(item.geo, mat);
    applyExactWorldTransformToMesh(mesh, item.worldMat);
    mesh.userData.__isCollidable = collidable;
    mesh.frustumCulled = !item.hasNegativeScale;
    mesh.matrixAutoUpdate = false;
    mesh.receiveShadow = !isSoftwareGl;
    mesh.castShadow = !isSoftwareGl && castShadow;
    outGroup.add(mesh);
  };

  const bakeNormalizedGeoForMerge = (
    srcGeo: THREE.BufferGeometry,
    worldMat: THREE.Matrix4,
    hasNegativeScale: boolean,
    wantUv: boolean,
    wantColor: boolean,
    wantIndex: boolean
  ): THREE.BufferGeometry | null => {
    if (!srcGeo.attributes.position || srcGeo.attributes.position.count === 0) return null;
    const raw = wantIndex
      ? srcGeo.clone()
      : srcGeo.index
      ? srcGeo.toNonIndexed()
      : srcGeo.clone();

    // Strip morph targets & extra unused attributes so mergeGeometries signatures match cleanly
    raw.morphAttributes = {};
    for (const attrName of Object.keys(raw.attributes)) {
      if (
        attrName !== 'position' &&
        attrName !== 'normal' &&
        (attrName !== 'uv' || !wantUv) &&
        (attrName !== 'color' || !wantColor)
      ) {
        raw.deleteAttribute(attrName);
      }
    }

    // Ensure position is a regular float32 BufferAttribute (not InterleavedBufferAttribute)
    const posAttr = raw.attributes.position;
    if ((posAttr as unknown as { isInterleavedBufferAttribute?: boolean }).isInterleavedBufferAttribute) {
      const arr = new Float32Array(posAttr.count * 3);
      for (let i = 0; i < posAttr.count; i++) {
        arr[i * 3] = posAttr.getX(i);
        arr[i * 3 + 1] = posAttr.getY(i);
        arr[i * 3 + 2] = posAttr.getZ(i);
      }
      raw.setAttribute('position', new THREE.BufferAttribute(arr, 3));
    }

    if (!raw.attributes.normal) {
      raw.computeVertexNormals();
    } else if (
      (raw.attributes.normal as unknown as { isInterleavedBufferAttribute?: boolean })
        .isInterleavedBufferAttribute
    ) {
      const nAttr = raw.attributes.normal;
      const arr = new Float32Array(nAttr.count * 3);
      for (let i = 0; i < nAttr.count; i++) {
        arr[i * 3] = nAttr.getX(i);
        arr[i * 3 + 1] = nAttr.getY(i);
        arr[i * 3 + 2] = nAttr.getZ(i);
      }
      raw.setAttribute('normal', new THREE.BufferAttribute(arr, 3));
    }

    if (wantUv) {
      if (!raw.attributes.uv) {
        raw.setAttribute(
          'uv',
          new THREE.BufferAttribute(new Float32Array(raw.attributes.position.count * 2), 2)
        );
      } else if (
        (raw.attributes.uv as unknown as { isInterleavedBufferAttribute?: boolean })
          .isInterleavedBufferAttribute
      ) {
        const uvAttr = raw.attributes.uv;
        const arr = new Float32Array(uvAttr.count * 2);
        for (let i = 0; i < uvAttr.count; i++) {
          arr[i * 2] = uvAttr.getX(i);
          arr[i * 2 + 1] = uvAttr.getY(i);
        }
        raw.setAttribute('uv', new THREE.BufferAttribute(arr, 2));
      }
    }

    if (wantColor) {
      const vcCount = raw.attributes.position.count;
      if (!raw.attributes.color) {
        const white = new Float32Array(vcCount * 3);
        white.fill(1);
        raw.setAttribute('color', new THREE.BufferAttribute(white, 3));
      } else {
        const cAttr = raw.attributes.color;
        if (
          cAttr.itemSize !== 3 ||
          (cAttr as unknown as { isInterleavedBufferAttribute?: boolean }).isInterleavedBufferAttribute
        ) {
          const arr = new Float32Array(vcCount * 3);
          for (let i = 0; i < vcCount; i++) {
            arr[i * 3] = cAttr.getX(i);
            arr[i * 3 + 1] = cAttr.getY(i);
            arr[i * 3 + 2] = cAttr.getZ(i);
          }
          raw.setAttribute('color', new THREE.BufferAttribute(arr, 3));
        }
      }
    }

    raw.applyMatrix4(worldMat);

    // Negative/mirror scale flips triangle winding; reverse winding so baked front faces stay consistent
    if (hasNegativeScale) {
      if (raw.index) {
        const idxArr = raw.index.array;
        for (let i = 0; i + 2 < idxArr.length; i += 3) {
          const tmp = idxArr[i + 1];
          (idxArr as Uint16Array | Uint32Array)[i + 1] = idxArr[i + 2];
          (idxArr as Uint16Array | Uint32Array)[i + 2] = tmp;
        }
        raw.index.needsUpdate = true;
      } else {
        for (const attr of Object.values(raw.attributes)) {
          const sz = attr.itemSize;
          const arr = attr.array as Float32Array;
          for (let i = 0; i + 2 < attr.count; i += 3) {
            const b1 = (i + 1) * sz;
            const b2 = (i + 2) * sz;
            for (let k = 0; k < sz; k++) {
              const tmp = arr[b1 + k];
              arr[b1 + k] = arr[b2 + k];
              arr[b2 + k] = tmp;
            }
          }
          attr.needsUpdate = true;
        }
      }
    }

    return raw;
  };

  for (const entry of unmergeableSingles) {
    addFallbackSingleMesh(entry.item, entry.mat, entry.collidable, entry.castShadow);
  }

  const MAX_MERGED_VERTS = 60000;
  let mergedSourceTotal = 0;
  let mergedOutputTotal = 0;

  staticMergeBuckets.forEach(({ mat, collidable, castShadow, items }) => {
    if (items.length === 1) {
      addFallbackSingleMesh(items[0], mat, collidable, castShadow);
      return;
    }

    const wantColor = Boolean((mat as THREE.MeshStandardMaterial).vertexColors);
    const wantUv = items.some((it) => Boolean(it.geo.attributes.uv));
    const allIndexed = items.every((it) => Boolean(it.geo.index));

    let batchGeos: THREE.BufferGeometry[] = [];
    let batchItems: SingleStaticEntry[] = [];
    let batchVerts = 0;

    const flushBatch = () => {
      if (batchGeos.length === 0) return;
      if (batchGeos.length === 1) {
        batchGeos[0].dispose();
        addFallbackSingleMesh(batchItems[0], mat, collidable, castShadow);
      } else {
        const merged = mergeGeometries(batchGeos, false);
        for (const g of batchGeos) g.dispose();
        if (merged) {
          merged.computeBoundingBox();
          merged.computeBoundingSphere();
          const mesh = new THREE.Mesh(merged, mat);
          mesh.userData.__isCollidable = collidable;
          mesh.frustumCulled = true;
          mesh.matrixAutoUpdate = false;
          mesh.updateMatrix();
          mesh.receiveShadow = !isSoftwareGl;
          mesh.castShadow = !isSoftwareGl && castShadow;
          outGroup.add(mesh);
          mergedSourceTotal += batchItems.length;
          mergedOutputTotal += 1;
        } else {
          for (const it of batchItems) {
            addFallbackSingleMesh(it, mat, collidable, castShadow);
          }
        }
      }
      batchGeos = [];
      batchItems = [];
      batchVerts = 0;
    };

    for (const item of items) {
      const baked = bakeNormalizedGeoForMerge(
        item.geo,
        item.worldMat,
        item.hasNegativeScale,
        wantUv,
        wantColor,
        allIndexed
      );
      if (!baked) {
        addFallbackSingleMesh(item, mat, collidable, castShadow);
        continue;
      }
      const vCount = baked.attributes.position.count;
      if (batchGeos.length > 0 && batchVerts + vCount > MAX_MERGED_VERTS) {
        flushBatch();
      }
      batchGeos.push(baked);
      batchItems.push(item);
      batchVerts += vCount;
    }
    flushBatch();
  });

  if (mergedSourceTotal > mergedOutputTotal) {
    recordStaticOptimizationMetrics({
      mergedSourceMeshes: mergedSourceTotal,
      mergedOutputMeshes: mergedOutputTotal,
      drawCallsSaved: mergedSourceTotal - mergedOutputTotal,
    });
  }

  // Convert qualifying pure-matte non-metallic albedo/solid static materials to MeshLambertMaterial
  // (strictly preserving PBR materials with normal/roughness/metalness/ao maps and metals/glass)
  optimizeStaticMapMaterials(outGroup, { disposeReplaced: true });
  freezeStaticMapSubtree(outGroup);

  outGroup.updateMatrixWorld(true);
  return outGroup;
}

/**
 * Verifies loaded GLB architectural scale against 1 unit = 1m VALORANT player height (1.75m).
 * Preserves properly scaled maps (~40m–220m), and auto-calibrates abnormally tiny (< 24m)
 * or centimeter-exported (> 380m) GLB scenes along with their metadata coordinates.
 */
function calibrateGlbScaleToPlayer(
  rawScene: THREE.Object3D,
  meta: DriveMapMeta
): { root: THREE.Group; meta: DriveMapMeta } {
  const { root, scaleFactor } = normalizeBlenderMapHierarchy(rawScene, {
    autoFixZUp: false, // Pre-compiled Drive GLBs already carry DriveMapRoot Z-up -> Y-up transform
    autoCenterAndGround: false,
    minHorizSpan: 24,
    maxHorizSpan: 380,
    smallTargetSpan: 96,
    largeTargetSpan: 112,
  });

  if (Math.abs(scaleFactor - 1.0) < 0.01) {
    return { root, meta };
  }

  const scalePt = (p: { x: number; y: number; z: number }) => ({
    x: p.x * scaleFactor,
    y: p.y * scaleFactor,
    z: p.z * scaleFactor,
  });

  return {
    root,
    meta: {
      ...meta,
      bounds: {
        minX: meta.bounds.minX * scaleFactor,
        maxX: meta.bounds.maxX * scaleFactor,
        minZ: meta.bounds.minZ * scaleFactor,
        maxZ: meta.bounds.maxZ * scaleFactor,
        floorY: meta.bounds.floorY * scaleFactor,
      },
      attackerSpawns: meta.attackerSpawns.map(scalePt),
      defenderSpawns: meta.defenderSpawns.map(scalePt),
      deathmatchSpawns: meta.deathmatchSpawns.map(scalePt),
      sites: meta.sites.map((s) => ({
        ...s,
        x: s.x * scaleFactor,
        y: s.y * scaleFactor,
        z: s.z * scaleFactor,
        radius: s.radius * scaleFactor,
        plantRects: s.plantRects?.map(([x0, z0, x1, z1]) => [
          x0 * scaleFactor,
          z0 * scaleFactor,
          x1 * scaleFactor,
          z1 * scaleFactor,
        ]),
        plantOutline: s.plantOutline?.map(([ox, oz]) => [ox * scaleFactor, oz * scaleFactor]),
      })),
      waypoints: meta.waypoints.map((w) => ({
        ...w,
        x: w.x * scaleFactor,
        y: w.y * scaleFactor,
        z: w.z * scaleFactor,
      })),
    },
  };
}

function createSiteStencilTexture(siteId: string): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  ctx.clearRect(0, 0, size, size);

  // Subtle VALORANT tactical floor stencil framing
  ctx.strokeStyle = 'rgba(236, 232, 225, 0.72)';
  ctx.lineWidth = 6;
  ctx.strokeRect(20, 20, size - 40, size - 40);

  // Corner accents
  ctx.strokeStyle = 'rgba(0, 245, 212, 0.85)';
  ctx.lineWidth = 10;
  const c = 38;
  // Top-left
  ctx.beginPath();
  ctx.moveTo(16, 16 + c);
  ctx.lineTo(16, 16);
  ctx.lineTo(16 + c, 16);
  // Top-right
  ctx.moveTo(size - 16 - c, 16);
  ctx.lineTo(size - 16, 16);
  ctx.lineTo(size - 16, 16 + c);
  // Bottom-left
  ctx.moveTo(16, size - 16 - c);
  ctx.lineTo(16, size - 16);
  ctx.lineTo(16 + c, size - 16);
  // Bottom-right
  ctx.moveTo(size - 16 - c, size - 16);
  ctx.lineTo(size - 16, size - 16);
  ctx.lineTo(size - 16, size - 16 - c);
  ctx.stroke();

  // Crisp painted site letter ("A" / "B" / "C")
  ctx.fillStyle = 'rgba(236, 232, 225, 0.86)';
  ctx.font = 'bold 148px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(siteId, size / 2, size / 2 + 6);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function createBuyBarrierStripeTexture(): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const w = 128;
  const h = 256;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  const grad = ctx.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0, 'rgba(0, 245, 212, 0.05)');
  grad.addColorStop(0.18, 'rgba(56, 189, 248, 0.24)');
  grad.addColorStop(0.5, 'rgba(0, 245, 212, 0.34)');
  grad.addColorStop(0.85, 'rgba(56, 189, 248, 0.42)');
  grad.addColorStop(1, 'rgba(0, 245, 212, 0.72)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  // Diagonal holographic VALORANT buy-barrier chevron stripes
  ctx.strokeStyle = 'rgba(224, 252, 255, 0.32)';
  ctx.lineWidth = 4;
  for (let y = -w; y < h + w; y += 22) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(w, y + 36);
    ctx.stroke();
  }

  // Crisp bright horizontal bottom & top barrier rim lines
  ctx.fillStyle = 'rgba(0, 245, 212, 0.92)';
  ctx.fillRect(0, h - 8, w, 8);
  ctx.fillStyle = 'rgba(186, 246, 255, 0.75)';
  ctx.fillRect(0, 4, w, 4);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.repeat.set(8, 1);
  tex.needsUpdate = true;
  return tex;
}

/**
 * Adds authentic VALORANT crisp white plant-zone boundary lines, corner brackets, and A/B floor
 * stencils accurately snapped to the real 3D map floor height (zero z-fighting, non-collidable).
 */
function addSiteMarkersToGroup(
  group: THREE.Group,
  meta: DriveMapMeta,
  physics?: DriveMapPhysics
) {
  for (const site of meta.sites) {
    const sampledY = physics?.getGroundHeight(site.x, site.z, site.y + 0.6, 1.4);
    const floorY = sampledY !== null && sampledY !== undefined ? sampledY : site.y;
    const accentHex = site.id === 'A' ? 0x00f5d4 : site.id === 'B' ? 0xff4655 : 0xfacc15;
    const r = Math.max(3.2, site.radius);

    if (site.plantOutline && site.plantOutline.length >= 3) {
      // Trace the EXACT official VALORANT plant-zone outer boundary perimeter onto the real 3D floor!
      const whitePositions: number[] = [];
      const accentPositions: number[] = [];
      const outline = site.plantOutline;
      const bandW = 0.16;
      const accentW = 0.08;
      const sampleEdgeY = (wx: number, wz: number): number => {
        const y = physics?.getGroundHeight(wx, wz, floorY + 2.4, 2.8, floorY - 3.0);
        if (y !== null && y !== undefined && Math.abs(y - floorY) <= 4.2) return y;
        return floorY;
      };
      const pushRibbonSeg = (
        arr: number[],
        x0: number,
        y0: number,
        z0: number,
        x1: number,
        y1: number,
        z1: number,
        halfW: number
      ) => {
        const dx = x1 - x0;
        const dz = z1 - z0;
        const len = Math.hypot(dx, dz);
        if (len < 1e-4) return;
        const nx = (-dz / len) * halfW;
        const nz = (dx / len) * halfW;
        // 2 triangles forming a flat floor ribbon conforming to real terrain slope
        arr.push(
          x0 - nx, y0, z0 - nz,
          x0 + nx, y0, z0 + nz,
          x1 + nx, y1, z1 + nz,
          x0 - nx, y0, z0 - nz,
          x1 + nx, y1, z1 + nz,
          x1 - nx, y1, z1 - nz
        );
      };

      for (let i = 0; i < outline.length; i++) {
        const [ax, az] = outline[i];
        const [bx, bz] = outline[(i + 1) % outline.length];
        const segLen = Math.hypot(bx - ax, bz - az);
        const steps = Math.max(1, Math.min(16, Math.ceil(segLen / 1.4)));
        let prevX = ax;
        let prevZ = az;
        let prevY = sampleEdgeY(ax, az);
        for (let s = 1; s <= steps; s++) {
          const t = s / steps;
          const cx = ax + (bx - ax) * t;
          const cz = az + (bz - az) * t;
          const cy = sampleEdgeY(cx, cz);
          pushRibbonSeg(whitePositions, prevX, prevY + 0.05, prevZ, cx, cy + 0.05, cz, bandW * 0.5);
          pushRibbonSeg(accentPositions, prevX, prevY + 0.042, prevZ, cx, cy + 0.042, cz, bandW * 0.5 + accentW);
          prevX = cx;
          prevZ = cz;
          prevY = cy;
        }
      }

      if (whitePositions.length > 0) {
        const whiteGeo = new THREE.BufferGeometry();
        whiteGeo.setAttribute('position', new THREE.Float32BufferAttribute(whitePositions, 3));
        whiteGeo.computeVertexNormals();
        const whiteMat = new THREE.MeshBasicMaterial({
          color: 0xece8e1,
          transparent: true,
          opacity: 0.92,
          side: THREE.DoubleSide,
          depthWrite: false,
          polygonOffset: true,
          polygonOffsetFactor: -2,
          polygonOffsetUnits: -2,
        });
        const whiteMesh = new THREE.Mesh(whiteGeo, whiteMat);
        whiteMesh.userData.__isCollidable = false;
        group.add(whiteMesh);
      }

      if (accentPositions.length > 0) {
        const accentGeo = new THREE.BufferGeometry();
        accentGeo.setAttribute('position', new THREE.Float32BufferAttribute(accentPositions, 3));
        accentGeo.computeVertexNormals();
        const accentMat = new THREE.MeshBasicMaterial({
          color: accentHex,
          transparent: true,
          opacity: 0.36,
          side: THREE.DoubleSide,
          depthWrite: false,
          polygonOffset: true,
          polygonOffsetFactor: -1,
          polygonOffsetUnits: -1,
        });
        const accentMesh = new THREE.Mesh(accentGeo, accentMat);
        accentMesh.userData.__isCollidable = false;
        group.add(accentMesh);
      }
    } else {
      // Fallback chamfered ring when no official outline is attached
      const outerWhiteGeo = new THREE.RingGeometry(r - 0.14, r, 12);
      outerWhiteGeo.rotateX(-Math.PI / 2);
      outerWhiteGeo.rotateY(Math.PI / 12);
      const outerWhiteMat = new THREE.MeshBasicMaterial({
        color: 0xece8e1,
        transparent: true,
        opacity: 0.92,
        side: THREE.DoubleSide,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -2,
        polygonOffsetUnits: -2,
      });
      const outerWhite = new THREE.Mesh(outerWhiteGeo, outerWhiteMat);
      outerWhite.position.set(site.x, floorY + 0.045, site.z);
      outerWhite.userData.__isCollidable = false;
      group.add(outerWhite);

      const innerRingGeo = new THREE.RingGeometry(r - 0.36, r - 0.24, 36);
      innerRingGeo.rotateX(-Math.PI / 2);
      const innerRingMat = new THREE.MeshBasicMaterial({
        color: accentHex,
        transparent: true,
        opacity: 0.42,
        side: THREE.DoubleSide,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -1,
      });
      const innerRing = new THREE.Mesh(innerRingGeo, innerRingMat);
      innerRing.position.set(site.x, floorY + 0.04, site.z);
      innerRing.userData.__isCollidable = false;
      group.add(innerRing);
    }

    // Painted VALORANT floor stencil ("A" / "B" / "C") at site center
    const stencilTex = createSiteStencilTexture(site.id);
    if (stencilTex) {
      const stencilGeo = new THREE.PlaneGeometry(2.3, 2.3);
      stencilGeo.rotateX(-Math.PI / 2);
      const stencilMat = new THREE.MeshBasicMaterial({
        map: stencilTex,
        transparent: true,
        opacity: 0.85,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -3,
        polygonOffsetUnits: -3,
      });
      const stencilMesh = new THREE.Mesh(stencilGeo, stencilMat);
      stencilMesh.position.set(site.x, floorY + 0.055, site.z);
      stencilMesh.userData.__isCollidable = false;
      group.add(stencilMesh);
    }
  }
}

/**
 * Creates translucent glowing cyan/blue VALORANT Buy-Phase energy barrier walls around attacker &
 * defender spawn staging perimeters (synced with the 14.5m Buy Phase perimeter in GameEngine).
 */
function createDriveBuyBarriersGroup(
  meta: DriveMapMeta,
  physics?: DriveMapPhysics,
  compiledBuyBarriers?: CompiledMapBuyBarriers | null
): THREE.Group {
  if (compiledBuyBarriers) {
    const officialGroup = buildOfficialBuyBarriersGroup(compiledBuyBarriers);
    officialGroup.userData.__isCollidable = false;
    officialGroup.traverse((obj) => {
      obj.userData.__isCollidable = false;
      obj.userData.isBuyBarrier = true;
    });
    officialGroup.visible = false;
    return officialGroup;
  }

  const barriersGroup = new THREE.Group();
  barriersGroup.name = 'ValorantBuyPhaseBarriers';
  barriersGroup.userData.__isCollidable = false;

  const stripeTex = createBuyBarrierStripeTexture();
  const barrierMat = new THREE.MeshBasicMaterial({
    color: 0x38bdf8,
    map: stripeTex ?? null,
    transparent: true,
    opacity: 0.44,
    side: THREE.DoubleSide,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const rimMat = new THREE.MeshBasicMaterial({
    color: 0x00f5d4,
    transparent: true,
    opacity: 0.86,
    side: THREE.DoubleSide,
    depthWrite: false,
  });

  const centerX = (meta.bounds.minX + meta.bounds.maxX) * 0.5;
  const centerZ = (meta.bounds.minZ + meta.bounds.maxZ) * 0.5;
  const teams: Array<{ sp: { x: number; y: number; z: number }; isCentralDefender: boolean }> = [];
  if (meta.attackerSpawns[0]) {
    teams.push({ sp: meta.attackerSpawns[0], isCentralDefender: false });
  }
  if (meta.defenderSpawns[0]) {
    teams.push({ sp: meta.defenderSpawns[0], isCentralDefender: meta.mapId === 'fracture' });
  }

  for (const { sp, isCentralDefender } of teams) {
    const sampledY = physics?.getGroundHeight(sp.x, sp.z, sp.y + 0.6, 1.4);
    const floorY = sampledY !== null && sampledY !== undefined ? sampledY : sp.y;
    const toCenterAngle = Math.atan2(centerX - sp.x, centerZ - sp.z);
    // Open curved glowing barrier cylinder matching the 14.5m buy-phase staging perimeter
    const radius = 14.4;
    const height = 4.2;
    const arcLen = isCentralDefender ? Math.PI * 2 : Math.PI * 1.15;
    const thetaStart = isCentralDefender ? 0 : toCenterAngle - arcLen * 0.5;

    const wallGeo = new THREE.CylinderGeometry(radius, radius, height, 36, 1, true, thetaStart, arcLen);
    const wallMesh = new THREE.Mesh(wallGeo, barrierMat);
    wallMesh.position.set(sp.x, floorY + height * 0.5, sp.z);
    wallMesh.userData.__isCollidable = false;
    barriersGroup.add(wallMesh);

    // Glowing cyan floor strip tracing the barrier line
    const floorStripGeo = new THREE.RingGeometry(radius - 0.14, radius + 0.04, 36, 1, -thetaStart - arcLen + Math.PI * 0.5, arcLen);
    floorStripGeo.rotateX(-Math.PI / 2);
    const floorStrip = new THREE.Mesh(floorStripGeo, rimMat);
    floorStrip.position.set(sp.x, floorY + 0.06, sp.z);
    floorStrip.userData.__isCollidable = false;
    barriersGroup.add(floorStrip);
  }

  barriersGroup.visible = false;
  return barriersGroup;
}

function createGltfLoaderAsync() {
  return createConfiguredGltfLoaderAsync();
}

function sleepMs(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function isRetryableMapFetchError(err: unknown): boolean {
  const anyErr = err as { httpStatus?: number | null; retryable?: boolean; name?: string } | null;
  if (!anyErr) return false;
  if (anyErr.retryable === true) return true;
  if (anyErr.name === 'AbortError' || anyErr.name === 'TypeError') return true;
  if (typeof anyErr.httpStatus === 'number') {
    return anyErr.httpStatus >= 500 || anyErr.httpStatus === 408 || anyErr.httpStatus === 429;
  }
  return anyErr.httpStatus == null;
}

async function fetchWithTimeout(
  url: string,
  init: RequestInit,
  timeoutMs: number
): Promise<Response> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    return await fetch(url, { ...init, signal: ctrl.signal });
  } catch (err) {
    if ((err as { name?: string })?.name === 'AbortError') {
      throw Object.assign(new Error(`通信がタイムアウトしました (${Math.round(timeoutMs / 1000)}秒)`), {
        httpStatus: null,
        requestUrl: url,
        retryable: true,
      });
    }
    throw Object.assign(err instanceof Error ? err : new Error(String(err)), {
      httpStatus: null,
      requestUrl: url,
      retryable: true,
    });
  } finally {
    clearTimeout(timer);
  }
}

async function fetchBinaryWithProgress(
  url: string,
  onDownloadRatio: (ratio: number, loadedBytes: number, totalBytes: number) => void,
  options?: { stallTimeoutMs?: number; maxTotalTimeoutMs?: number }
): Promise<{ buffer: ArrayBuffer; status: number }> {
  const stallTimeoutMs = options?.stallTimeoutMs ?? 20_000;
  const maxTotalTimeoutMs = options?.maxTotalTimeoutMs ?? 90_000;
  const ctrl = new AbortController();
  let timedOutReason: 'stall' | 'total' | null = null;

  const totalTimer = setTimeout(() => {
    timedOutReason = 'total';
    ctrl.abort();
  }, maxTotalTimeoutMs);

  let stallTimer: ReturnType<typeof setTimeout> | null = null;
  const resetStallTimer = () => {
    if (stallTimer !== null) clearTimeout(stallTimer);
    stallTimer = setTimeout(() => {
      timedOutReason = 'stall';
      ctrl.abort();
    }, stallTimeoutMs);
  };

  resetStallTimer();
  let reader: ReadableStreamDefaultReader<Uint8Array> | null = null;

  try {
    const res = await fetch(url, { cache: 'default', signal: ctrl.signal });
    resetStallTimer();
    const status = res.status;
    if (!res.ok) {
      throw Object.assign(new Error(`HTTP ${status} ${res.statusText || 'Failed'}`), {
        httpStatus: status,
        requestUrl: url,
        retryable: status >= 500 || status === 408 || status === 429,
      });
    }
    const contentType = (res.headers.get('content-type') || '').toLowerCase();
    if (contentType.includes('text/html')) {
      throw Object.assign(
        new Error(`GLBファイルではなくHTMLが返却されました (Content-Type: ${contentType})`),
        { httpStatus: status, requestUrl: url, retryable: false }
      );
    }

    const totalBytes = Number(res.headers.get('content-length') || '0');
    if (!res.body || typeof res.body.getReader !== 'function') {
      const buffer = await res.arrayBuffer();
      onDownloadRatio(1, buffer.byteLength, buffer.byteLength);
      return { buffer, status };
    }

    reader = res.body.getReader();
    const chunks: Uint8Array[] = [];
    let loadedBytes = 0;

    while (true) {
      const { done, value } = await reader.read();
      resetStallTimer();
      if (done) break;
      if (value) {
        chunks.push(value);
        loadedBytes += value.byteLength;
        const ratio =
          totalBytes > 0
            ? Math.min(1, loadedBytes / totalBytes)
            : Math.min(0.95, loadedBytes / (18 * 1024 * 1024));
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
          { httpStatus: status, requestUrl: url, retryable: true }
        );
      }
    } else {
      throw Object.assign(new Error('ダウンロードしたGLBデータが空です'), {
        httpStatus: status,
        requestUrl: url,
        retryable: true,
      });
    }

    onDownloadRatio(1, loadedBytes, totalBytes || loadedBytes);
    return { buffer: merged.buffer, status };
  } catch (err) {
    if (timedOutReason || (err as { name?: string })?.name === 'AbortError') {
      const msg =
        timedOutReason === 'stall'
          ? '3Dマップのダウンロードが途中で停止したためタイムアウトしました'
          : '3Dマップのダウンロードがタイムアウトしました';
      throw Object.assign(new Error(msg), {
        httpStatus: null,
        requestUrl: url,
        retryable: true,
      });
    }
    throw err;
  } finally {
    clearTimeout(totalTimer);
    if (stallTimer !== null) clearTimeout(stallTimer);
    if (reader) {
      try {
        reader.releaseLock();
      } catch {
        // ignore release errors
      }
    }
  }
}

/**
 * Loads a real 3D map (.glb + .meta.json under public/models/maps/) for direct FPS combat!
 * Reports 0–100% progress and returns concrete error metadata (URL, HTTP status, detail) on failure.
 */
export async function loadDriveMapArena(
  rawMapId: MapId | string,
  maxAniso: number,
  isSoftwareGl: boolean,
  onProgress?: (status: string, percent: number) => void
): Promise<DriveMapLoadResult> {
  const mapId = resolveAimProMapId(String(rawMapId)) ?? String(rawMapId).toLowerCase().trim();
  let disposeLoader: (() => void) | null = null;
  let progressPollTimer: number | null = null;
  const metaUrl = withBaseUrl(`models/maps/drive_${mapId}.meta.json`);
  let activeUrl = metaUrl;

  try {
    onProgress?.(`3Dマップ (${mapId.toUpperCase()}) メタデータを読み込み中...`, 4);
    let meta: DriveMapMeta | null = null;

    let metaRes: Response | null = null;
    let lastMetaErr: unknown = null;
    for (let attempt = 1; attempt <= 3; attempt++) {
      try {
        metaRes = await fetchWithTimeout(metaUrl, { cache: 'default' }, 15_000);
        if (metaRes.ok || (metaRes.status < 500 && metaRes.status !== 408 && metaRes.status !== 429)) {
          break;
        }
        lastMetaErr = Object.assign(new Error(`HTTP ${metaRes.status}`), {
          httpStatus: metaRes.status,
          requestUrl: metaUrl,
          retryable: true,
        });
      } catch (err) {
        lastMetaErr = err;
        metaRes = null;
      }
      if (attempt < 3) {
        onProgress?.(`3Dマップ (${mapId.toUpperCase()}) メタデータ再取得中 (${attempt + 1}/3)...`, 5);
        await sleepMs(attempt === 1 ? 600 : 1400);
      }
    }
    if (!metaRes) {
      throw lastMetaErr || new Error('メタデータの取得に失敗しました');
    }

    const metaCt = (metaRes.headers.get('content-type') || '').toLowerCase();
    if (metaRes.ok && !metaCt.includes('text/html')) {
      meta = (await metaRes.json()) as DriveMapMeta;
    } else if (ALL_DRIVE_GLB_MAP_IDS.has(mapId)) {
      // On-demand server-side compilation into runtime cache with live progress polling
      onProgress?.(`3Dマップ (${mapId.toUpperCase()}) ソース取得＆変換を開始中...`, 8);
      const compUrl = withBaseUrl(`api/drive-maps/compile/${encodeURIComponent(mapId)}`);
      const progUrl = withBaseUrl(`api/drive-maps/progress/${encodeURIComponent(mapId)}`);
      activeUrl = compUrl;

      if (typeof window !== 'undefined') {
        progressPollTimer = window.setInterval(async () => {
          try {
            const pr = await fetch(progUrl, { cache: 'no-store' });
            if (!pr.ok) return;
            const pj = (await pr.json()) as {
              ok?: boolean;
              percent?: number;
              detail?: string;
            };
            if (pj.ok && typeof pj.percent === 'number' && pj.percent > 0) {
              // Scale server compile 0..100% into 8..60% of overall load bar
              const scaled = 8 + Math.round(Math.min(100, pj.percent) * 0.52);
              onProgress?.(pj.detail || `3Dマップ (${mapId.toUpperCase()}) を構築中...`, scaled);
            }
          } catch {
            // ignore transient poll error
          }
        }, 1200);
      }

      const compRes = await fetchWithTimeout(compUrl, { method: 'POST' }, 60_000);
      if (progressPollTimer !== null) {
        window.clearInterval(progressPollTimer);
        progressPollTimer = null;
      }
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
    onProgress?.(`3Dマップ (${mapId.toUpperCase()}) GLBモデルをダウンロード中...`, 12);

    // Preload real high-res VALORANT PBR base textures in parallel with GLB download (zero extra wait)
    const baseTexPromise = preloadValorantBaseTextures().catch(() => undefined);

    let buffer: ArrayBuffer | null = null;
    let lastGlbErr: unknown = null;
    for (let attempt = 1; attempt <= 3; attempt++) {
      try {
        const res = await fetchBinaryWithProgress(glbUrl, (ratio, loadedBytes, totalBytes) => {
          const pct = 10 + Math.round(ratio * 66); // 10% -> 76%
          const mbLoaded = (loadedBytes / (1024 * 1024)).toFixed(1);
          const mbTotal = totalBytes > 0 ? ` / ${(totalBytes / (1024 * 1024)).toFixed(1)} MB` : ' MB';
          onProgress?.(`3Dマップ (${mapId.toUpperCase()}) ダウンロード中 (${mbLoaded}${mbTotal})`, pct);
        });
        buffer = res.buffer;
        break;
      } catch (err) {
        lastGlbErr = err;
        if (attempt >= 3 || !isRetryableMapFetchError(err)) {
          throw err;
        }
        onProgress?.(`3Dマップ (${mapId.toUpperCase()}) ダウンロード再試行中 (${attempt + 1}/3)...`, 12);
        await sleepMs(attempt === 1 ? 600 : 1400);
      }
    }
    if (!buffer) {
      throw lastGlbErr || new Error('GLBダウンロードに失敗しました');
    }

    onProgress?.(`DRACO / Meshopt デコード＆ワールド行列確定中...`, 80);
    const created = await createGltfLoaderAsync();
    disposeLoader = created.dispose;
    const baseDir = glbUrl.slice(0, glbUrl.lastIndexOf('/') + 1);
    const gltf = await created.loader.parseAsync(buffer, baseDir);

    // Lock world-space hierarchy transforms via wrapper & verify 1 unit = 1m VALORANT player scale BEFORE instancing/colliders
    gltf.scene.updateMatrixWorld(true);
    const { root: normalizedRoot, meta: calibratedMeta } = calibrateGlbScaleToPlayer(gltf.scene, meta);

    onProgress?.(`VALORANT高品質PBRテクスチャ・法線マップ・異方性フィルタリング最適化中...`, 88);
    await baseTexPromise;
    const instancedGroup = buildInstancedSceneGroup(normalizedRoot, maxAniso, isSoftwareGl, mapId);

    // Ensure valid bounding box & floor grounding alignment
    const worldBox = computeExactSceneWorldBox(instancedGroup, false);
    if (!Number.isFinite(worldBox.min.y) || worldBox.isEmpty()) {
      throw new Error('読み込んだGLB内に描画可能な3Dメッシュが見つかりませんでした');
    }

    onProgress?.(`衝突判定メッシュ（不要コリジョン除外）& ナビゲーション構築中...`, 94);
    const physics = new DriveMapPhysics(
      instancedGroup,
      calibratedMeta.bounds,
      String(mapId),
      calibratedMeta.officialPlayableMask ?? null
    );
    physics.initPlayableAreaMask([
      ...calibratedMeta.attackerSpawns,
      ...calibratedMeta.defenderSpawns,
      ...calibratedMeta.deathmatchSpawns,
      ...calibratedMeta.sites.map((s) => ({ x: s.x, y: s.y, z: s.z })),
      ...calibratedMeta.waypoints.map((w) => ({ x: w.x, y: w.y, z: w.z })),
    ]);

    // Validate & auto-relocate ALL spawn points (ground snap + 0.78m wall/ceiling/escape clearance + >=1.5m spacing)
    const safeAttackerSpawns = physics.validateSpawnList(calibratedMeta.attackerSpawns, [], 1.75);
    const safeDefenderSpawns = physics.validateSpawnList(calibratedMeta.defenderSpawns, safeAttackerSpawns, 1.75);
    const safeDeathmatchSpawns = physics.validateSpawnList(calibratedMeta.deathmatchSpawns, [], 2.4);
    const sanitizedWaypoints = physics.sanitizeWaypointGraph(calibratedMeta.waypoints, [
      ...safeAttackerSpawns.slice(0, 2),
      ...safeDefenderSpawns.slice(0, 2),
      ...calibratedMeta.sites.map((s) => ({ x: s.x, y: s.y, z: s.z })),
    ]);
    const groundedMeta: DriveMapMeta = {
      ...calibratedMeta,
      glbUrl,
      attackerSpawns: safeAttackerSpawns,
      defenderSpawns: safeDefenderSpawns,
      deathmatchSpawns: safeDeathmatchSpawns,
      waypoints: sanitizedWaypoints.length >= 4 ? sanitizedWaypoints : calibratedMeta.waypoints,
    };
    physics.initPlayableAreaMask([
      ...groundedMeta.attackerSpawns,
      ...groundedMeta.defenderSpawns,
      ...groundedMeta.deathmatchSpawns,
      ...groundedMeta.sites.map((s) => ({ x: s.x, y: s.y, z: s.z })),
      ...groundedMeta.waypoints.map((w) => ({ x: w.x, y: w.y, z: w.z })),
    ]);

    addSiteMarkersToGroup(instancedGroup, groundedMeta, physics);
    const compiledBuyBarriers = compileOfficialBuyBarriers(
      mapId as MapId,
      groundedMeta.officialPlayableMask,
      {
        attackers: groundedMeta.attackerSpawns,
        defenders: groundedMeta.defenderSpawns,
      },
      (x, z) => {
        const y = physics.getGroundHeight(x, z, groundedMeta.bounds.floorY + 6.5, 4.0);
        return y !== null && Number.isFinite(y) ? y : null;
      },
      groundedMeta.bounds.floorY
    );
    const buyBarriersGroup = createDriveBuyBarriersGroup(groundedMeta, physics, compiledBuyBarriers);
    instancedGroup.add(buyBarriersGroup);

    const visualGuides = physics.buildTacticalVisualGuides3D();
    instancedGroup.add(visualGuides.group);

    // Interactive yellow ascender ropes, Fracture central chasm ziplines, & Bind one-way teleporters/doors
    const driveRopes = getDriveMapRopes(mapId);
    const driveTeleporters = getDriveMapTeleporters(mapId);
    const traversalVisuals = buildMapTraversalVisuals(driveRopes, driveTeleporters, isSoftwareGl);
    instancedGroup.add(traversalVisuals.group);

    // Vivid 3D Atmospheric Sky Dome (strictly non-collidable, centered over playable map bounds)
    const skyDome = createAtmosphericSkyDome(mapId, 215);
    if (skyDome) {
      skyDome.position.set(
        (groundedMeta.bounds.minX + groundedMeta.bounds.maxX) * 0.5,
        groundedMeta.bounds.floorY,
        (groundedMeta.bounds.minZ + groundedMeta.bounds.maxZ) * 0.5
      );
      skyDome.updateMatrix();
      instancedGroup.add(skyDome);
    }

    // Subtle safety floor beneath the map bounds so nothing ever looks like a dark void under cracks
    const safetyFloor = new THREE.Mesh(
      new THREE.PlaneGeometry(420, 420),
      new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.92, metalness: 0.02 })
    );
    safetyFloor.userData.__isCollidable = false;
    safetyFloor.rotation.x = -Math.PI / 2;
    safetyFloor.position.y = groundedMeta.bounds.floorY - 10;
    safetyFloor.matrixAutoUpdate = false;
    safetyFloor.updateMatrix();
    instancedGroup.add(safetyFloor);

    const dispose = () => {
      if (typeof instancedGroup.userData.__cancelAsyncPbr === 'function') {
        instancedGroup.userData.__cancelAsyncPbr();
      }
      traversalVisuals.dispose();
      visualGuides.dispose();
      disposeObject3D(instancedGroup, { disposeShared: false });
    };

    onProgress?.(`3Dマップ (${mapId.toUpperCase()}) ロード完了`, 100);

    return {
      arena: {
        mapId,
        meta: groundedMeta,
        group: instancedGroup,
        physics,
        buyBarriersGroup,
        buyBarriers: compiledBuyBarriers,
        ropes: driveRopes,
        teleporters: driveTeleporters,
        traversalVisuals,
        setVisualGuides: (headLevelGuideLines: boolean, groundGridOverlay: boolean) => {
          visualGuides.setVisibility(headLevelGuideLines, groundGridOverlay);
        },
        radarMap: physics.bakeTopDownRadarMap(groundedMeta),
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
    if (progressPollTimer !== null) {
      window.clearInterval(progressPollTimer);
      progressPollTimer = null;
    }
    disposeLoader?.();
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
  const { loader, dispose: disposeLoader } = await createGltfLoaderAsync();
  let gltf;
  try {
    gltf = await loader.parseAsync(buffer, '');
  } finally {
    disposeLoader();
  }
  // Finalize all Blender Empty/parent transforms first, guard against double Z-up -> Y-up rotation,
  // and normalize scale & floor grounding on an outer wrapper (never overwriting gltf.scene's root transform!)
  const { root: normalizedRoot } = normalizeBlenderMapHierarchy(gltf.scene, {
    autoFixZUp: true,
    autoCenterAndGround: true,
    minHorizSpan: 22,
    maxHorizSpan: 240,
    smallTargetSpan: 56,
    largeTargetSpan: 96,
  });

  await preloadValorantBaseTextures().catch(() => undefined);
  const instancedGroup = buildInstancedSceneGroup(normalizedRoot, maxAniso, isSoftwareGl, 'ascent');
  const finalBox = computeExactSceneWorldBox(instancedGroup, false);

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
  physics.initPlayableAreaMask([
    ...safeAtkSpawns,
    ...safeDefSpawns,
    ...safeDmSpawns,
    siteAPt,
    siteBPt,
    ...waypoints,
  ]);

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

  addSiteMarkersToGroup(instancedGroup, meta, physics);
  const buyBarriersGroup = createDriveBuyBarriersGroup(meta, physics);
  instancedGroup.add(buyBarriersGroup);
  const customVisualGuides = physics.buildTacticalVisualGuides3D();
  instancedGroup.add(customVisualGuides.group);
  const customSkyDome = createAtmosphericSkyDome('ascent', 215);
  if (customSkyDome) {
    instancedGroup.add(customSkyDome);
  }

  return {
    mapId: meta.mapId,
    meta,
    group: instancedGroup,
    physics,
    buyBarriersGroup,
    setVisualGuides: (headLevelGuideLines: boolean, groundGridOverlay: boolean) => {
      customVisualGuides.setVisibility(headLevelGuideLines, groundGridOverlay);
    },
    radarMap: physics.bakeTopDownRadarMap(meta),
    dispose: () => {
      customVisualGuides.dispose();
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
    const baseTexPromise = preloadValorantBaseTextures().catch(() => undefined);
    let loaded;
    try {
      loaded = await loadValTrainerMapData(entry.key, 'local');
    } catch {
      loaded = await loadValTrainerMapData(entry.key, 'auto');
    }
    const data = loaded.data;

    onProgress?.(`3Dマップ (${entry.map}) VALORANT高品質PBR建築ディテールを構築中...`);
    await baseTexPromise;
    const built = buildValTrainerMapGroup(
      data,
      isSoftwareGl ? 2 : Math.min(16, maxAniso),
      false,
      isSoftwareGl
    );

    // Normalize Y so main playable floor sits cleanly at Y = 0 on ALL 11 maps (crucial for Abyss at Y=20)
    const baseY = Math.min(data.startFeet[1], data.choke[1]);
    built.root.position.y = -baseY;
    built.root.traverse((obj) => {
      if (obj instanceof THREE.Mesh && obj.userData.__isCollidable !== false) {
        obj.receiveShadow = !isSoftwareGl;
        obj.castShadow = !isSoftwareGl && obj.userData.surf !== 'floor';
      }
    });
    built.root.updateMatrixWorld(true);

    // Use built.bounds (exact playable arena bounds computed before skyline/sky dome)
    const bounds: DriveMapMeta['bounds'] = {
      minX: built.bounds.min.x + 0.4,
      maxX: built.bounds.max.x - 0.4,
      minZ: built.bounds.min.z + 0.4,
      maxZ: built.bounds.max.z - 0.4,
      floorY: 0,
    };

    const physics = new DriveMapPhysics(built.root, bounds, entry.key);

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

    physics.initPlayableAreaMask([
      ...attackerSpawns,
      ...defenderSpawns,
      ...deathmatchSpawns,
      sitePos,
      ...wpNodes.map((w) => ({ x: w.x, y: w.y, z: w.z })),
    ]);

    const validatedAtk = physics.validateSpawnList(attackerSpawns, [], 1.6);
    const validatedDef = physics.validateSpawnList(defenderSpawns, validatedAtk, 1.6);
    const validatedDm = physics.validateSpawnList(deathmatchSpawns, [], 2.4);
    const sanitizedVtWps = physics.sanitizeWaypointGraph(wpNodes, [
      safeStart,
      safeChoke,
      sitePos,
    ]);
    physics.initPlayableAreaMask([
      ...validatedAtk,
      ...validatedDef,
      ...validatedDm,
      sitePos,
      ...(sanitizedVtWps.length >= 3 ? sanitizedVtWps : wpNodes).map((w) => ({ x: w.x, y: w.y, z: w.z })),
    ]);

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
      waypoints: sanitizedVtWps.length >= 3 ? sanitizedVtWps : wpNodes,
    };

    const arenaGroup = new THREE.Group();
    arenaGroup.name = `ValTrainerCombatArena_${entry.key}`;
    arenaGroup.add(built.root);
    addSiteMarkersToGroup(arenaGroup, meta, physics);
    const buyBarriersGroup = createDriveBuyBarriersGroup(meta, physics);
    arenaGroup.add(buyBarriersGroup);
    const vtVisualGuides = physics.buildTacticalVisualGuides3D();
    arenaGroup.add(vtVisualGuides.group);

    const vtSkyDome = createAtmosphericSkyDome(entry.key, 215);
    if (vtSkyDome) {
      vtSkyDome.position.set(
        (bounds.minX + bounds.maxX) * 0.5,
        bounds.floorY,
        (bounds.minZ + bounds.maxZ) * 0.5
      );
      vtSkyDome.updateMatrix();
      arenaGroup.add(vtSkyDome);
    }

    // Subtle deep sub-floor under non-Abyss maps so nothing ever shows empty sky through cracks
    let safetyFloorGeo: THREE.PlaneGeometry | null = null;
    let safetyFloorMat: THREE.MeshStandardMaterial | null = null;
    if (entry.key !== 'abyss') {
      safetyFloorGeo = new THREE.PlaneGeometry(360, 360);
      safetyFloorMat = new THREE.MeshStandardMaterial({
        color: new THREE.Color(data.palette.floor).multiplyScalar(0.55),
        roughness: 0.92,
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
      buyBarriersGroup,
      setVisualGuides: (headLevelGuideLines: boolean, groundGridOverlay: boolean) => {
        vtVisualGuides.setVisibility(headLevelGuideLines, groundGridOverlay);
      },
      radarMap: physics.bakeTopDownRadarMap(meta),
      dispose: () => {
        vtVisualGuides.dispose();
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
