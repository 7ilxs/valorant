import * as THREE from 'three';
import { MapId } from './types';
import { TeleporterDef, TeleporterExitDoorDef } from './mapsData';
import { disposeObject3D } from './webglUtils';

export type MapRopeKind = 'vertical' | 'zipline';

export interface Vec3Like {
  x: number;
  y: number;
  z: number;
}

export interface MapRopeDef {
  id: string;
  mapId: MapId;
  kind: MapRopeKind;
  labelJa: string;
  /** Player feet position at t = 0 (bottom of vertical rope, or one platform edge of zipline). */
  start: Vec3Like;
  /** Player feet position at t = 1 (top of vertical rope, or far platform edge of zipline). */
  end: Vec3Like;
  /** Safe solid dismount landing spot when exiting past t = 0. */
  startExit?: Vec3Like;
  /** Safe solid dismount landing spot when exiting past t = 1. */
  endExit?: Vec3Like;
  /** Maximum 3D grab distance from the rope/zipline segment (meters). */
  grabRadius: number;
  /** Visual cable offset above feet (vertical pulley mast extension or zipline overhead cable height). */
  cableTopYOffset?: number;
  /** Base traversal speed (m/s). */
  speed?: number;
  /** Slow/silent Shift traversal speed (m/s). */
  slowSpeed?: number;
}

export interface RopeGrabCandidate {
  rope: MapRopeDef;
  /** Parameter along [0, 1] closest to the player. */
  t: number;
  /** Shortest 3D distance from player torso to the rope segment. */
  dist: number;
}

export interface RopeStepInput {
  forward: boolean;
  back: boolean;
  left?: boolean;
  right?: boolean;
  shift: boolean;
  lookYaw: number;
  lookPitch: number;
}

export interface RopeStepResult {
  t: number;
  pos: Vec3Like;
  dismounted: boolean;
  dismountEnd?: 'start' | 'end';
  speed: number;
}

export interface BindExitDoorRuntime {
  id: string;
  door: TeleporterExitDoorDef;
  openRatio: number; // 0 = closed, 1 = fully open
  leftPanel: THREE.Object3D;
  rightPanel: THREE.Object3D;
  baseX: number;
  slideDist: number;
  statusLightMat: THREE.MeshBasicMaterial;
}

export interface MapTraversalVisuals {
  group: THREE.Group;
  doorRuntimes: BindExitDoorRuntime[];
  update: (dt: number, actorPositions: ReadonlyArray<Vec3Like>) => void;
  resolveDoorCollisions: (pos: THREE.Vector3, radius: number, capsuleHeight: number) => boolean;
  dispose: () => void;
}

/**
 * Exact verified yellow ascender ropes & horizontal ziplines for all 3D GLB official maps
 * (Split, Icebox, Breeze, Fracture, Lotus, Abyss).
 */
const DRIVE_MAP_ROPES: Partial<Record<MapId, MapRopeDef[]>> = {
  fracture: [
    // Official parallel central chasm ziplines passing beneath Defender Spawn bridge
    {
      id: 'fracture_chasm_zip_west',
      mapId: 'fracture',
      kind: 'zipline',
      labelJa: '中央ジップライン（西）',
      start: { x: -34.5, y: -3.55, z: 1.2 },
      end: { x: 40.5, y: -3.95, z: 1.2 },
      startExit: { x: -35.8, y: -3.05, z: 1.2 },
      endExit: { x: 41.8, y: -3.45, z: 1.2 },
      grabRadius: 2.9,
      cableTopYOffset: 1.85,
      speed: 11.4,
      slowSpeed: 6.2,
    },
    {
      id: 'fracture_chasm_zip_east',
      mapId: 'fracture',
      kind: 'zipline',
      labelJa: '中央ジップライン（東）',
      start: { x: -34.5, y: -3.55, z: 5.56 },
      end: { x: 40.5, y: -3.95, z: 5.56 },
      startExit: { x: -35.8, y: -3.05, z: 5.56 },
      endExit: { x: 41.8, y: -3.45, z: 5.56 },
      grabRadius: 2.9,
      cableTopYOffset: 1.85,
      speed: 11.4,
      slowSpeed: 6.2,
    },
    // Official A Rope vertical shaft (A Hall <-> A Site Upper)
    {
      id: 'fracture_a_rope',
      mapId: 'fracture',
      kind: 'vertical',
      labelJa: 'Aロープ',
      start: { x: 5.1, y: 0.06, z: 38.8 },
      end: { x: 5.1, y: 3.08, z: 38.8 },
      startExit: { x: 4.1, y: 0.08, z: 38.8 },
      endExit: { x: 6.1, y: 3.1, z: 38.8 },
      grabRadius: 2.2,
      cableTopYOffset: 2.2,
    },
  ],
  split: [
    {
      id: 'split_a_sewer',
      mapId: 'split',
      kind: 'vertical',
      labelJa: 'A下水ロープ',
      start: { x: 40.3, y: -0.04, z: 12.2 },
      end: { x: 40.3, y: 5.52, z: 12.2 },
      startExit: { x: 41.2, y: 0.02, z: 12.6 },
      endExit: { x: 40.3, y: 5.54, z: 10.9 },
      grabRadius: 2.2,
      cableTopYOffset: 2.2,
    },
    {
      id: 'split_mid_vent',
      mapId: 'split',
      kind: 'vertical',
      labelJa: 'ミッドベントロープ',
      start: { x: 11.7, y: -0.5, z: -12.0 },
      end: { x: 11.7, y: 3.56, z: -12.0 },
      startExit: { x: 10.6, y: -0.48, z: -12.0 },
      endExit: { x: 12.8, y: 3.6, z: -12.0 },
      grabRadius: 2.2,
      cableTopYOffset: 2.1,
    },
    {
      id: 'split_b_heaven',
      mapId: 'split',
      kind: 'vertical',
      labelJa: 'Bタワーロープ',
      start: { x: -26.3, y: 2.0, z: -9.5 },
      end: { x: -26.3, y: 6.02, z: -9.5 },
      startExit: { x: -27.8, y: 2.02, z: -9.5 },
      endExit: { x: -24.8, y: 6.04, z: -9.5 },
      grabRadius: 2.2,
      cableTopYOffset: 2.2,
    },
  ],
  icebox: [
    {
      id: 'icebox_a_zipline',
      mapId: 'icebox',
      kind: 'zipline',
      labelJa: 'Aサイトジップライン',
      start: { x: -44.82, y: 4.74, z: 1.07 },
      end: { x: -44.82, y: 4.74, z: 23.98 },
      startExit: { x: -44.82, y: 4.76, z: 0.25 },
      endExit: { x: -44.82, y: 4.76, z: 24.55 },
      grabRadius: 2.6,
      cableTopYOffset: 1.85,
      speed: 9.8,
      slowSpeed: 5.5,
    },
    {
      id: 'icebox_a_belt',
      mapId: 'icebox',
      kind: 'vertical',
      labelJa: 'Aベルトロープ',
      start: { x: -45.38, y: 0.02, z: -0.32 },
      end: { x: -45.38, y: 4.74, z: -0.32 },
      startExit: { x: -44.3, y: 0.04, z: -0.32 },
      endExit: { x: -44.8, y: 4.76, z: 0.65 },
      grabRadius: 2.2,
      cableTopYOffset: 2.1,
    },
    {
      id: 'icebox_a_rafters',
      mapId: 'icebox',
      kind: 'vertical',
      labelJa: 'Aラフターロープ',
      start: { x: -43.99, y: 1.08, z: 24.68 },
      end: { x: -43.99, y: 4.74, z: 24.68 },
      startExit: { x: -42.9, y: 1.1, z: 24.68 },
      endExit: { x: -44.7, y: 4.76, z: 23.95 },
      grabRadius: 2.2,
      cableTopYOffset: 2.1,
    },
    {
      id: 'icebox_b_yellow',
      mapId: 'icebox',
      kind: 'vertical',
      labelJa: 'Bイエローロープ',
      start: { x: 31.0, y: 0.02, z: 13.6 },
      end: { x: 31.0, y: 3.78, z: 13.6 },
      grabRadius: 2.2,
      cableTopYOffset: 2.1,
    },
    {
      id: 'icebox_b_upper',
      mapId: 'icebox',
      kind: 'vertical',
      labelJa: 'Bアッパーロープ',
      start: { x: 35.9, y: 0.02, z: 11.5 },
      end: { x: 35.9, y: 4.22, z: 11.5 },
      grabRadius: 2.2,
      cableTopYOffset: 2.1,
    },
    {
      id: 'icebox_b_kitchen',
      mapId: 'icebox',
      kind: 'vertical',
      labelJa: 'Bキッチンロープ',
      start: { x: 24.8, y: 0.02, z: 20.5 },
      end: { x: 24.8, y: 3.72, z: 20.5 },
      grabRadius: 2.2,
      cableTopYOffset: 2.1,
    },
  ],
  breeze: [
    {
      id: 'breeze_a_hall_def',
      mapId: 'breeze',
      kind: 'vertical',
      labelJa: 'Aホールロープ（防衛側）',
      start: { x: 37.45, y: 1.0, z: 33.57 },
      end: { x: 37.45, y: 5.02, z: 33.57 },
      startExit: { x: 38.6, y: 1.02, z: 33.57 },
      endExit: { x: 36.2, y: 5.04, z: 33.57 },
      grabRadius: 2.2,
      cableTopYOffset: 2.2,
    },
    {
      id: 'breeze_a_hall_atk',
      mapId: 'breeze',
      kind: 'vertical',
      labelJa: 'Aホールロープ（攻撃側）',
      start: { x: -24.0, y: 0.96, z: 30.7 },
      end: { x: -24.0, y: 5.2, z: 30.7 },
      startExit: { x: -25.2, y: 0.98, z: 30.7 },
      endExit: { x: -23.5, y: 5.22, z: 30.7 },
      grabRadius: 2.2,
      cableTopYOffset: 2.2,
    },
  ],
  lotus: [
    {
      id: 'lotus_a_top',
      mapId: 'lotus',
      kind: 'vertical',
      labelJa: 'Aトップロープ',
      start: { x: 30.47, y: 0.02, z: 43.64 },
      end: { x: 30.47, y: 3.78, z: 43.64 },
      startExit: { x: 29.4, y: 0.04, z: 44.3 },
      endExit: { x: 31.4, y: 3.8, z: 42.9 },
      grabRadius: 2.2,
      cableTopYOffset: 2.2,
    },
  ],
  abyss: [
    {
      id: 'abyss_a_tower',
      mapId: 'abyss',
      kind: 'vertical',
      labelJa: 'Aタワーロープ',
      start: { x: 35.92, y: 0.02, z: -1.5 },
      end: { x: 35.92, y: 4.02, z: -1.5 },
      startExit: { x: 36.85, y: 0.04, z: -1.5 },
      endExit: { x: 34.6, y: 4.04, z: -1.5 },
      grabRadius: 2.2,
      cableTopYOffset: 2.2,
    },
    {
      id: 'abyss_mid_cat',
      mapId: 'abyss',
      kind: 'vertical',
      labelJa: 'ミッドロープ',
      start: { x: 5.0, y: 0.02, z: 16.84 },
      end: { x: 5.0, y: 4.02, z: 16.84 },
      startExit: { x: 5.0, y: 0.04, z: 17.8 },
      endExit: { x: 5.0, y: 4.04, z: 15.2 },
      grabRadius: 2.2,
      cableTopYOffset: 2.2,
    },
    {
      id: 'abyss_b_main',
      mapId: 'abyss',
      kind: 'vertical',
      labelJa: 'Bメインロープ',
      start: { x: -20.13, y: -3.98, z: 14.8 },
      end: { x: -20.13, y: 0.02, z: 14.8 },
      startExit: { x: -21.1, y: -3.96, z: 14.8 },
      endExit: { x: -18.7, y: 0.04, z: 14.8 },
      grabRadius: 2.2,
      cableTopYOffset: 2.2,
    },
  ],
};

/**
 * Fallback procedural-map yellow ropes & Fracture central chasm ziplines
 * (used when the .glb arena is not loaded).
 */
const PROCEDURAL_MAP_ROPES: Partial<Record<MapId, MapRopeDef[]>> = {
  fracture: [
    {
      id: 'proc_fracture_zip_west',
      mapId: 'fracture',
      kind: 'zipline',
      labelJa: '中央ジップライン（西）',
      start: { x: -1.6, y: 0.05, z: 22.0 },
      end: { x: -1.6, y: 0.05, z: -22.0 },
      startExit: { x: -1.6, y: 0.05, z: 23.4 },
      endExit: { x: -1.6, y: 0.05, z: -23.4 },
      grabRadius: 2.8,
      cableTopYOffset: 1.9,
      speed: 10.5,
      slowSpeed: 5.6,
    },
    {
      id: 'proc_fracture_zip_east',
      mapId: 'fracture',
      kind: 'zipline',
      labelJa: '中央ジップライン（東）',
      start: { x: 1.6, y: 0.05, z: 22.0 },
      end: { x: 1.6, y: 0.05, z: -22.0 },
      startExit: { x: 1.6, y: 0.05, z: 23.4 },
      endExit: { x: 1.6, y: 0.05, z: -23.4 },
      grabRadius: 2.8,
      cableTopYOffset: 1.9,
      speed: 10.5,
      slowSpeed: 5.6,
    },
  ],
  split: [
    {
      id: 'proc_split_a_heaven',
      mapId: 'split',
      kind: 'vertical',
      labelJa: 'Aヘヴンロープ',
      start: { x: -14.0, y: 0.02, z: -12.0 },
      end: { x: -14.0, y: 2.55, z: -12.0 },
      grabRadius: 2.2,
    },
    {
      id: 'proc_split_b_heaven',
      mapId: 'split',
      kind: 'vertical',
      labelJa: 'Bタワーロープ',
      start: { x: 14.0, y: 0.02, z: -12.0 },
      end: { x: 14.0, y: 2.55, z: -12.0 },
      grabRadius: 2.2,
    },
  ],
  icebox: [
    {
      id: 'proc_icebox_a_zip',
      mapId: 'icebox',
      kind: 'zipline',
      labelJa: 'Aサイトジップライン',
      start: { x: -24.0, y: 2.2, z: 4.0 },
      end: { x: -24.0, y: 2.2, z: -14.0 },
      grabRadius: 2.5,
      cableTopYOffset: 1.85,
      speed: 9.6,
    },
    {
      id: 'proc_icebox_a_rope',
      mapId: 'icebox',
      kind: 'vertical',
      labelJa: 'Aベルトロープ',
      start: { x: -24.0, y: 0.02, z: 4.5 },
      end: { x: -24.0, y: 2.25, z: 4.5 },
      grabRadius: 2.2,
    },
  ],
  breeze: [
    {
      id: 'proc_breeze_hall',
      mapId: 'breeze',
      kind: 'vertical',
      labelJa: 'Aホールロープ',
      start: { x: -12.0, y: 0.02, z: -8.0 },
      end: { x: -12.0, y: 2.6, z: -8.0 },
      grabRadius: 2.2,
    },
  ],
  lotus: [
    {
      id: 'proc_lotus_a_top',
      mapId: 'lotus',
      kind: 'vertical',
      labelJa: 'Aトップロープ',
      start: { x: -20.0, y: 0.02, z: -10.0 },
      end: { x: -20.0, y: 2.6, z: -10.0 },
      grabRadius: 2.2,
    },
  ],
  abyss: [
    {
      id: 'proc_abyss_mid',
      mapId: 'abyss',
      kind: 'vertical',
      labelJa: 'ミッドロープ',
      start: { x: 0.0, y: 0.02, z: -4.0 },
      end: { x: 0.0, y: 2.6, z: -4.0 },
      grabRadius: 2.2,
    },
  ],
};

/**
 * Exact verified Bind One-Way Teleporters on `drive_bind.glb`
 * matched 1:1 against official Bind minimap arrows & GLB `TeleporterReceiver_10` / `KingdomTech_1_M0_Teleporter_MI` meshes:
 *  - TP 1: A Short -> B Short (Exit Room facing -Z out toward B Short)
 *  - TP 2: B Long  -> Outside A Showers (Exit Room facing -Z out toward A Showers)
 */
const DRIVE_MAP_TELEPORTERS: Partial<Record<MapId, TeleporterDef[]>> = {
  bind: [
    {
      id: 'bind_tp_a_to_b',
      fromX: 12.62,
      fromY: 1.0,
      fromZ: 11.48,
      toX: 7.12,
      toY: 4.02,
      toZ: -11.5,
      toYaw: 0, // Player faces -Z directly toward the B Short one-way exit door
      radius: 2.15,
      label: 'テレポーター（Aショート → Bショート）',
      portalWidth: 3.6,
      portalHeight: 2.45,
      exitDoor: {
        x: 7.12,
        y: 4.0,
        z: -18.63,
        width: 3.85,
        height: 2.5,
        thickness: 0.42,
        insideNormalZ: 1,
      },
    },
    {
      id: 'bind_tp_b_to_a',
      fromX: 8.56,
      fromY: 2.0,
      fromZ: -66.54,
      toX: -5.5,
      toY: 0.06,
      toZ: 63.5,
      toYaw: 0, // Player faces -Z directly toward the A Showers one-way exit door
      radius: 2.15,
      label: 'テレポーター（Bロング → Aシャワー外）',
      portalWidth: 3.6,
      portalHeight: 2.45,
      exitDoor: {
        x: -5.48,
        y: 0.03,
        z: 56.37,
        width: 3.85,
        height: 2.5,
        thickness: 0.42,
        insideNormalZ: 1,
      },
    },
  ],
};

export function getDriveMapRopes(mapId: MapId | string): MapRopeDef[] {
  const key = (mapId || '').toLowerCase() as MapId;
  return (DRIVE_MAP_ROPES[key] ?? []).map((r) => ({
    ...r,
    start: { ...r.start },
    end: { ...r.end },
    startExit: r.startExit ? { ...r.startExit } : undefined,
    endExit: r.endExit ? { ...r.endExit } : undefined,
  }));
}

export function getProceduralMapRopes(mapId: MapId | string): MapRopeDef[] {
  const key = (mapId || '').toLowerCase() as MapId;
  return (PROCEDURAL_MAP_ROPES[key] ?? []).map((r) => ({
    ...r,
    start: { ...r.start },
    end: { ...r.end },
    startExit: r.startExit ? { ...r.startExit } : undefined,
    endExit: r.endExit ? { ...r.endExit } : undefined,
  }));
}

export function getDriveMapTeleporters(mapId: MapId | string): TeleporterDef[] {
  const key = (mapId || '').toLowerCase() as MapId;
  return (DRIVE_MAP_TELEPORTERS[key] ?? []).map((tp) => ({
    ...tp,
    exitDoor: tp.exitDoor ? { ...tp.exitDoor } : undefined,
  }));
}

export function sampleRopePosition(rope: MapRopeDef, t: number): Vec3Like {
  const clamped = Math.max(0, Math.min(1, t));
  return {
    x: rope.start.x + (rope.end.x - rope.start.x) * clamped,
    y: rope.start.y + (rope.end.y - rope.start.y) * clamped,
    z: rope.start.z + (rope.end.z - rope.start.z) * clamped,
  };
}

/**
 * Finds the nearest grabbable rope or zipline within range of the player's current feet position.
 */
export function findNearestGrabbableRope(
  playerPos: Vec3Like,
  ropes: ReadonlyArray<MapRopeDef>,
  maxDistOverride?: number
): RopeGrabCandidate | null {
  if (!ropes || ropes.length === 0) return null;

  // Use torso center height (~0.9m above feet) so both lower & upper anchor landings grab comfortably
  const px = playerPos.x;
  const py = playerPos.y + 0.85;
  const pz = playerPos.z;

  let best: RopeGrabCandidate | null = null;

  for (let i = 0; i < ropes.length; i++) {
    const rope = ropes[i];
    const ax = rope.start.x;
    const ay = rope.start.y + 0.85;
    const az = rope.start.z;
    const bx = rope.end.x;
    const by = rope.end.y + 0.85;
    const bz = rope.end.z;

    const abx = bx - ax;
    const aby = by - ay;
    const abz = bz - az;
    const lenSq = abx * abx + aby * aby + abz * abz;
    let t = 0;
    if (lenSq > 1e-6) {
      t = ((px - ax) * abx + (py - ay) * aby + (pz - az) * abz) / lenSq;
      if (t < 0) t = 0;
      else if (t > 1) t = 1;
    }

    const cx = ax + abx * t;
    const cy = ay + aby * t;
    const cz = az + abz * t;

    const dx = px - cx;
    const dy = py - cy;
    const dz = pz - cz;
    const dist = Math.hypot(dx, dy, dz);
    const limit = maxDistOverride ?? rope.grabRadius;

    if (dist <= limit && (!best || dist < best.dist)) {
      best = { rope, t, dist };
    }
  }

  return best;
}

/**
 * Advances a player along a vertical ascender rope or horizontal zipline for one simulation step.
 */
export function stepRopeTraversal(
  rope: MapRopeDef,
  currentT: number,
  input: RopeStepInput,
  dt: number
): RopeStepResult {
  const segX = rope.end.x - rope.start.x;
  const segY = rope.end.y - rope.start.y;
  const segZ = rope.end.z - rope.start.z;
  const segLen = Math.max(0.05, Math.hypot(segX, segY, segZ));

  const baseSpeed =
    rope.kind === 'zipline'
      ? input.shift
        ? rope.slowSpeed ?? 5.8
        : rope.speed ?? 10.8
      : input.shift
      ? rope.slowSpeed ?? 3.0
      : rope.speed ?? 5.6;

  let dirSign = 0;

  if (rope.kind === 'vertical') {
    const rawMove = (input.forward ? 1 : 0) - (input.back ? 1 : 0);
    // Standard VALORANT behavior: W climbs up (unless looking steeply downward), S climbs down
    const invertByLook = input.lookPitch < -0.78 ? -1 : 1;
    dirSign = rawMove * invertByLook;
  } else {
    // Horizontal zipline: project player's WASD wish direction onto the zipline XZ axis
    const horizLen = Math.hypot(segX, segZ) || 1;
    const ux = segX / horizLen;
    const uz = segZ / horizLen;

    const fwdX = -Math.sin(input.lookYaw);
    const fwdZ = -Math.cos(input.lookYaw);
    const rightX = Math.cos(input.lookYaw);
    const rightZ = -Math.sin(input.lookYaw);

    const moveF = (input.forward ? 1 : 0) - (input.back ? 1 : 0);
    const moveR = (input.right ? 1 : 0) - (input.left ? 1 : 0);

    if (moveF !== 0 || moveR !== 0) {
      const wishX = fwdX * moveF + rightX * moveR;
      const wishZ = fwdZ * moveF + rightZ * moveR;
      const proj = wishX * ux + wishZ * uz;
      if (Math.abs(proj) > 0.12) {
        dirSign = proj > 0 ? 1 : -1;
      } else if (moveF !== 0) {
        // Looking nearly perpendicular to cable: default W towards the farther endpoint!
        const towardEnd = currentT < 0.5 ? 1 : -1;
        dirSign = moveF > 0 ? towardEnd : -towardEnd;
      }
    }
  }

  const deltaT = (dirSign * baseSpeed * dt) / segLen;
  const rawNextT = currentT + deltaT;

  if (rawNextT >= 1.0 && dirSign > 0) {
    const exitPos = rope.endExit ? { ...rope.endExit } : { ...rope.end };
    return {
      t: 1,
      pos: exitPos,
      dismounted: true,
      dismountEnd: 'end',
      speed: baseSpeed,
    };
  }

  if (rawNextT <= 0.0 && dirSign < 0) {
    const exitPos = rope.startExit ? { ...rope.startExit } : { ...rope.start };
    return {
      t: 0,
      pos: exitPos,
      dismounted: true,
      dismountEnd: 'start',
      speed: baseSpeed,
    };
  }

  const clampedT = Math.max(0, Math.min(1, rawNextT));
  return {
    t: clampedT,
    pos: sampleRopePosition(rope, clampedT),
    dismounted: false,
    speed: Math.abs(dirSign) > 0 ? baseSpeed : 0,
  };
}

/**
 * Checks whether any actor (player or bot) is inside a Bind teleporter exit room close enough
 * to automatically trigger the one-way sliding blast door.
 */
export function isBindExitDoorTriggered(
  door: TeleporterExitDoorDef,
  actorPositions: ReadonlyArray<Vec3Like>
): boolean {
  const halfW = door.width * 0.55 + 1.1;
  for (let i = 0; i < actorPositions.length; i++) {
    const p = actorPositions[i];
    const dzFromDoor = (p.z - door.z) * door.insideNormalZ;
    if (dzFromDoor >= 0.08 && dzFromDoor <= 7.8) {
      if (Math.abs(p.x - door.x) <= halfW && Math.abs(p.y - door.y) <= 2.4) {
        return true;
      }
    }
  }
  return false;
}

/**
 * Enforces solid one-way collision on a Bind teleporter exit blast door while it is closed.
 */
export function resolveBindExitDoorCollision(
  pos: THREE.Vector3,
  radius: number,
  capsuleHeight: number,
  door: TeleporterExitDoorDef,
  openRatio: number
): boolean {
  if (openRatio >= 0.52) return false;
  if (pos.y + capsuleHeight <= door.y || pos.y >= door.y + door.height) return false;

  const halfW = door.width * 0.5 + 0.15;
  if (pos.x + radius <= door.x - halfW || pos.x - radius >= door.x + halfW) return false;

  const halfT = (door.thickness ?? 0.42) * 0.5;
  const dz = pos.z - door.z;
  const minClearZ = halfT + radius;
  if (Math.abs(dz) < minClearZ) {
    // Push back to whichever side the actor is currently on (prevents walking in from outside!)
    const sign = dz === 0 ? -door.insideNormalZ : Math.sign(dz);
    pos.z = door.z + sign * minClearZ;
    return true;
  }
  return false;
}

const _tmpStart = new THREE.Vector3();
const _tmpEnd = new THREE.Vector3();
const _tmpDir = new THREE.Vector3();
const _tmpMid = new THREE.Vector3();
const _upAxis = new THREE.Vector3(0, 1, 0);

/**
 * Builds composite 3D meshes for all map ascender ropes, Fracture/Icebox ziplines,
 * Bind glowing teleporter entry curtains, and animated Bind one-way sliding blast doors.
 */
export function buildMapTraversalVisuals(
  ropes: ReadonlyArray<MapRopeDef>,
  teleporters: ReadonlyArray<TeleporterDef>,
  isSoftwareGl = false
): MapTraversalVisuals {
  const group = new THREE.Group();
  group.name = 'MapTraversalVisuals';

  const ownedGeos: THREE.BufferGeometry[] = [];
  const ownedMats: THREE.Material[] = [];
  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    ownedGeos.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    ownedMats.push(m);
    return m;
  };

  // Shared PBR materials for yellow ascender ropes & mechanical pulleys
  const ropeYellowMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xfacc15,
      emissive: 0x854d0e,
      emissiveIntensity: 0.35,
      roughness: 0.45,
      metalness: 0.18,
    })
  );
  const ropeStripeDarkMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x1e242c,
      roughness: 0.55,
      metalness: 0.5,
    })
  );
  const housingMetalMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x26303c,
      roughness: 0.38,
      metalness: 0.72,
    })
  );
  const anchorGlowMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0xfde047,
      transparent: true,
      opacity: 0.42,
      side: THREE.DoubleSide,
      depthWrite: false,
    })
  );

  // Reusable small geometries
  const pulleyWheelGeo = trackGeo(new THREE.TorusGeometry(0.14, 0.04, 8, 16));
  const housingBoxGeo = trackGeo(new THREE.BoxGeometry(0.32, 0.24, 0.32));
  const stripeBandGeo = trackGeo(new THREE.CylinderGeometry(0.056, 0.056, 0.14, 8));
  const floorRingGeo = trackGeo(new THREE.RingGeometry(0.42, 0.56, 20));
  const zipAnchorPostGeo = trackGeo(new THREE.CylinderGeometry(0.09, 0.12, 2.05, 10));

  for (const rope of ropes) {
    const ropeGroup = new THREE.Group();
    ropeGroup.name = `Rope_${rope.id}`;
    ropeGroup.userData.__isCollidable = false;

    if (rope.kind === 'vertical') {
      const topExtra = rope.cableTopYOffset ?? 2.15;
      const bottomY = rope.start.y + 0.12;
      const topY = rope.end.y + topExtra;
      const cableH = Math.max(0.8, topY - bottomY);

      // Main thick braided yellow ascender rope
      const cableGeo = trackGeo(new THREE.CylinderGeometry(0.046, 0.046, cableH, 10));
      const cableMesh = new THREE.Mesh(cableGeo, ropeYellowMat);
      cableMesh.position.set(rope.start.x, bottomY + cableH * 0.5, rope.start.z);
      ropeGroup.add(cableMesh);

      // Dark caution bands spaced every 1.15m for clear vertical motion cues
      const bandCount = Math.max(2, Math.floor(cableH / 1.15));
      for (let b = 1; b < bandCount; b++) {
        const band = new THREE.Mesh(stripeBandGeo, ropeStripeDarkMat);
        band.position.set(rope.start.x, bottomY + (b / bandCount) * cableH, rope.start.z);
        ropeGroup.add(band);
      }

      // Top & bottom mechanical pulley housings
      for (const anchorY of [bottomY, topY]) {
        const housing = new THREE.Mesh(housingBoxGeo, housingMetalMat);
        housing.position.set(rope.start.x, anchorY, rope.start.z);
        const pulley = new THREE.Mesh(pulleyWheelGeo, ropeYellowMat);
        pulley.position.set(rope.start.x, anchorY, rope.start.z);
        ropeGroup.add(housing, pulley);
      }

      // Floor indicator rings at lower & upper platforms
      for (const pt of [rope.start, rope.end]) {
        const ring = new THREE.Mesh(floorRingGeo, anchorGlowMat);
        ring.rotation.x = -Math.PI / 2;
        ring.position.set(pt.x, pt.y + 0.05, pt.z);
        ropeGroup.add(ring);
      }
    } else {
      // Horizontal / sloped overhead yellow zipline cable
      const cableOffY = rope.cableTopYOffset ?? 1.85;
      _tmpStart.set(rope.start.x, rope.start.y + cableOffY, rope.start.z);
      _tmpEnd.set(rope.end.x, rope.end.y + cableOffY, rope.end.z);
      _tmpDir.subVectors(_tmpEnd, _tmpStart);
      const spanLen = Math.max(0.5, _tmpDir.length());
      _tmpMid.addVectors(_tmpStart, _tmpEnd).multiplyScalar(0.5);

      const cableGeo = trackGeo(new THREE.CylinderGeometry(0.055, 0.055, spanLen, 10));
      const cableMesh = new THREE.Mesh(cableGeo, ropeYellowMat);
      cableMesh.position.copy(_tmpMid);
      cableMesh.quaternion.setFromUnitVectors(_upAxis, _tmpDir.clone().normalize());
      ropeGroup.add(cableMesh);

      // Dark guide sleeves along long zipline cable so crossing speed reads vividly
      const sleeveStep = 4.2;
      const sleeveCount = Math.max(2, Math.floor(spanLen / sleeveStep));
      const normDir = _tmpDir.clone().normalize();
      const quat = new THREE.Quaternion().setFromUnitVectors(_upAxis, normDir);
      for (let s = 1; s < sleeveCount; s++) {
        const frac = s / sleeveCount;
        const sleeve = new THREE.Mesh(stripeBandGeo, ropeStripeDarkMat);
        sleeve.position.lerpVectors(_tmpStart, _tmpEnd, frac);
        sleeve.quaternion.copy(quat);
        ropeGroup.add(sleeve);
      }

      // Anchor pylons + yellow pulleys + glowing entry markers at both ends
      for (const endPt of [rope.start, rope.end]) {
        const post = new THREE.Mesh(zipAnchorPostGeo, housingMetalMat);
        post.position.set(endPt.x, endPt.y + cableOffY * 0.5, endPt.z);
        const cap = new THREE.Mesh(housingBoxGeo, housingMetalMat);
        cap.position.set(endPt.x, endPt.y + cableOffY, endPt.z);
        const wheel = new THREE.Mesh(pulleyWheelGeo, ropeYellowMat);
        wheel.position.set(endPt.x, endPt.y + cableOffY, endPt.z);
        const ring = new THREE.Mesh(floorRingGeo, anchorGlowMat);
        ring.rotation.x = -Math.PI / 2;
        ring.position.set(endPt.x, endPt.y + 0.06, endPt.z);
        ropeGroup.add(post, cap, wheel, ring);
      }
    }

    group.add(ropeGroup);
  }

  // Bind Teleporter Entry Portals & One-Way Sliding Exit Blast Doors
  const portalCurtainMats: THREE.MeshBasicMaterial[] = [];
  const portalBarGroups: THREE.Object3D[] = [];
  const doorRuntimes: BindExitDoorRuntime[] = [];

  if (teleporters.length > 0) {
    const frameMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x1e293b,
        roughness: 0.42,
        metalness: 0.68,
      })
    );
    const doorSteelMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x2d3a49,
        roughness: 0.44,
        metalness: 0.62,
      })
    );
    const doorTrimAmberMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xf59e0b,
        emissive: 0x92400e,
        emissiveIntensity: 0.45,
        roughness: 0.35,
        metalness: 0.4,
      })
    );
    const portalEdgeGlowMat = trackMat(
      new THREE.MeshBasicMaterial({
        color: 0x38bdf8,
        transparent: true,
        opacity: 0.85,
      })
    );

    for (const tp of teleporters) {
      const tpGroup = new THREE.Group();
      tpGroup.name = `Teleporter_${tp.id}`;
      tpGroup.userData.__isCollidable = false;

      const pw = tp.portalWidth ?? 3.4;
      const ph = tp.portalHeight ?? 2.4;
      const py = tp.fromY ?? 0.0;

      // Glowing cyan-teal energy curtain at teleporter entry
      const curtainMat = trackMat(
        new THREE.MeshBasicMaterial({
          color: 0x22d3ee,
          transparent: true,
          opacity: isSoftwareGl ? 0.34 : 0.42,
          side: THREE.DoubleSide,
          depthWrite: false,
        })
      );
      portalCurtainMats.push(curtainMat);

      const curtain = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(pw, ph)), curtainMat);
      curtain.position.set(tp.fromX, py + ph * 0.5, tp.fromZ);
      tpGroup.add(curtain);

      // Animated shimmer scanlines inside the portal curtain
      const barGroup = new THREE.Group();
      barGroup.position.set(tp.fromX, py + ph * 0.5, tp.fromZ);
      const barGeo = trackGeo(new THREE.PlaneGeometry(pw * 0.94, 0.08));
      for (let b = -2; b <= 2; b++) {
        const bar = new THREE.Mesh(barGeo, portalEdgeGlowMat);
        bar.position.y = b * 0.42;
        bar.position.z = 0.03;
        barGroup.add(bar);
      }
      portalBarGroups.push(barGroup);
      tpGroup.add(barGroup);

      // Sleek Kingdom emitter frame pillars + floor threshold light strip
      const pillarGeo = trackGeo(new THREE.BoxGeometry(0.18, ph + 0.16, 0.24));
      const leftPillar = new THREE.Mesh(pillarGeo, frameMat);
      leftPillar.position.set(tp.fromX - pw * 0.5, py + ph * 0.5, tp.fromZ);
      const rightPillar = new THREE.Mesh(pillarGeo, frameMat);
      rightPillar.position.set(tp.fromX + pw * 0.5, py + ph * 0.5, tp.fromZ);
      const topLintel = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(pw + 0.36, 0.2, 0.28)), frameMat);
      topLintel.position.set(tp.fromX, py + ph + 0.08, tp.fromZ);
      const floorStrip = new THREE.Mesh(
        trackGeo(new THREE.PlaneGeometry(pw, 0.42)),
        portalEdgeGlowMat
      );
      floorStrip.rotation.x = -Math.PI / 2;
      floorStrip.position.set(tp.fromX, py + 0.04, tp.fromZ + 0.35);
      tpGroup.add(leftPillar, rightPillar, topLintel, floorStrip);

      // One-Way Sliding Blast Door at Exit Room
      if (tp.exitDoor) {
        const d = tp.exitDoor;
        const doorGroup = new THREE.Group();
        doorGroup.name = `BindExitDoor_${tp.id}`;
        doorGroup.userData.__isCollidable = false;

        const halfW = d.width * 0.5;
        const thick = d.thickness ?? 0.38;
        const panelGeo = trackGeo(new THREE.BoxGeometry(halfW - 0.03, d.height, thick));
        const stripeGeo = trackGeo(new THREE.BoxGeometry(halfW * 0.72, 0.16, thick + 0.04));

        const leftPanel = new THREE.Group();
        const leftSlab = new THREE.Mesh(panelGeo, doorSteelMat);
        const leftWarn = new THREE.Mesh(stripeGeo, doorTrimAmberMat);
        leftWarn.position.y = -0.35;
        leftPanel.add(leftSlab, leftWarn);
        leftPanel.position.set(d.x - halfW * 0.5, d.y + d.height * 0.5, d.z);

        const rightPanel = new THREE.Group();
        const rightSlab = new THREE.Mesh(panelGeo, doorSteelMat);
        const rightWarn = new THREE.Mesh(stripeGeo, doorTrimAmberMat);
        rightWarn.position.y = -0.35;
        rightPanel.add(rightSlab, rightWarn);
        rightPanel.position.set(d.x + halfW * 0.5, d.y + d.height * 0.5, d.z);

        // Interior sensor status bar (switches from amber to bright teal when opening!)
        const statusLightMat = trackMat(
          new THREE.MeshBasicMaterial({ color: 0xf59e0b })
        );
        const statusBar = new THREE.Mesh(
          trackGeo(new THREE.BoxGeometry(d.width * 0.7, 0.12, 0.16)),
          statusLightMat
        );
        statusBar.position.set(d.x, d.y + d.height + 0.08, d.z + d.insideNormalZ * 0.24);

        doorGroup.add(leftPanel, rightPanel, statusBar);
        tpGroup.add(doorGroup);

        doorRuntimes.push({
          id: tp.id,
          door: d,
          openRatio: 0,
          leftPanel,
          rightPanel,
          baseX: d.x,
          slideDist: halfW * 0.92,
          statusLightMat,
        });
      }

      group.add(tpGroup);
    }
  }

  let animTime = 0;

  const update = (dt: number, actorPositions: ReadonlyArray<Vec3Like>) => {
    animTime += dt;

    // Gentle cyan portal energy shimmer
    const pulse = 0.34 + Math.sin(animTime * 4.2) * 0.08;
    for (let i = 0; i < portalCurtainMats.length; i++) {
      portalCurtainMats[i].opacity = pulse;
    }
    for (let i = 0; i < portalBarGroups.length; i++) {
      const bg = portalBarGroups[i];
      const children = bg.children;
      for (let c = 0; c < children.length; c++) {
        const y = ((c * 0.42 + animTime * 0.9) % 2.1) - 1.05;
        children[c].position.y = y;
      }
    }

    // Smoothly slide Bind one-way exit blast doors open when any actor is inside the exit room
    for (let i = 0; i < doorRuntimes.length; i++) {
      const rt = doorRuntimes[i];
      const triggered = isBindExitDoorTriggered(rt.door, actorPositions);
      const target = triggered ? 1 : 0;
      const rate = triggered ? 4.8 : 2.6;
      if (rt.openRatio < target) {
        rt.openRatio = Math.min(1, rt.openRatio + dt * rate);
      } else if (rt.openRatio > target) {
        rt.openRatio = Math.max(0, rt.openRatio - dt * rate);
      }

      const halfW = rt.door.width * 0.5;
      const offset = rt.openRatio * rt.slideDist;
      rt.leftPanel.position.x = rt.baseX - halfW * 0.5 - offset;
      rt.rightPanel.position.x = rt.baseX + halfW * 0.5 + offset;
      rt.statusLightMat.color.setHex(rt.openRatio > 0.35 ? 0x2dd4bf : 0xf59e0b);
    }
  };

  const resolveDoorCollisions = (
    pos: THREE.Vector3,
    radius: number,
    capsuleHeight: number
  ): boolean => {
    let hit = false;
    for (let i = 0; i < doorRuntimes.length; i++) {
      const rt = doorRuntimes[i];
      if (resolveBindExitDoorCollision(pos, radius, capsuleHeight, rt.door, rt.openRatio)) {
        hit = true;
      }
    }
    return hit;
  };

  const dispose = () => {
    for (const g of ownedGeos) g.dispose();
    for (const m of ownedMats) m.dispose();
    disposeObject3D(group, { disposeShared: false });
  };

  return {
    group,
    doorRuntimes,
    update,
    resolveDoorCollisions,
    dispose,
  };
}
