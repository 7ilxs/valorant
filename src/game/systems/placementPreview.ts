import * as THREE from 'three';
import { SENTINEL_CONSTANTS } from '../sentinelAbilities';
import { CONTROLLER_CONSTANTS } from '../controllerAbilities';
import { INITIATOR_CONSTANTS } from '../initiatorAbilities';

export type PlacementPreviewSurface = 'wall' | 'floor' | 'wall_or_floor';

export type PlacementPreviewShape =
  | 'wall_barrier'
  | 'tripwire'
  | 'wall_camera'
  | 'wall_sensor'
  | 'wall_rose'
  | 'wall_breach'
  | 'turret'
  | 'alarmbot'
  | 'lockdown'
  | 'trap_disc'
  | 'tp_anchor'
  | 'cross_barrier'
  | 'shear_strip'
  | 'stim_beacon'
  | 'shroud_marker'
  | 'viper_wall_line'
  | 'pit_zone';

export interface PlacementPreviewSpec {
  abilityId: string;
  surface: PlacementPreviewSurface;
  shape: PlacementPreviewShape;
  maxRange: number;
  ringRadius?: number;
  /** When true, preview only appears while aiming directly at a valid surface hit (e.g. Breach C/Q). */
  requireSurfaceHit?: boolean;
}

export interface PlacementPreviewUpdateParams {
  abilityId: string;
  position: THREE.Vector3;
  yaw: number;
  /** Optional world-space surface normal for wall-mounted guides so they sit flush on walls. */
  surfaceNormal?: THREE.Vector3 | null;
  /** Optional secondary world-space endpoint (used by Cypher Trapwire pA -> pB). */
  secondaryPosition?: THREE.Vector3 | null;
  /** Optional elapsed time in seconds for gentle hologram pulse. */
  elapsedSec?: number;
  /** When false (e.g. invalid Cypher Trapwire placement), tints the preview guide translucent red. Defaults to true (blue). */
  valid?: boolean;
}

export const PLACEMENT_PREVIEW_BLUE = 0x38bdf8;
export const PLACEMENT_PREVIEW_EMISSIVE = 0x0284c7;
export const PLACEMENT_PREVIEW_EDGE = 0x7dd3fc;
export const PLACEMENT_PREVIEW_INVALID_RED = 0xef4444;
export const PLACEMENT_PREVIEW_INVALID_EMISSIVE = 0xb91c1c;
export const PLACEMENT_PREVIEW_INVALID_EDGE = 0xfca5a5;

const PLACEMENT_PREVIEW_SPECS: Record<string, PlacementPreviewSpec> = {
  // --- Wall-mounted / wall-targeting abilities ---
  cypher_c: {
    abilityId: 'cypher_c',
    surface: 'wall',
    shape: 'tripwire',
    maxRange: 20.0,
  },
  cypher_e: {
    abilityId: 'cypher_e',
    surface: 'wall',
    shape: 'wall_camera',
    maxRange: 14.0,
  },
  deadlock_q: {
    abilityId: 'deadlock_q',
    surface: 'wall_or_floor',
    shape: 'wall_sensor',
    maxRange: 9.0,
  },
  vyse_e: {
    abilityId: 'vyse_e',
    surface: 'wall',
    shape: 'wall_rose',
    maxRange: 10.0,
  },
  breach_c: {
    abilityId: 'breach_c',
    surface: 'wall',
    shape: 'wall_breach',
    maxRange: INITIATOR_CONSTANTS.breach.aftershockMaxWallRange,
    ringRadius: 0.85,
    requireSurfaceHit: true,
  },
  breach_q: {
    abilityId: 'breach_q',
    surface: 'wall',
    shape: 'wall_breach',
    maxRange: INITIATOR_CONSTANTS.breach.flashpointMaxWallRange,
    ringRadius: 0.62,
    requireSurfaceHit: true,
  },

  // --- Floor-mounted deployable abilities ---
  sage_c: {
    abilityId: 'sage_c',
    surface: 'floor',
    shape: 'wall_barrier',
    maxRange: 4.5,
  },
  cypher_q: {
    abilityId: 'cypher_q',
    surface: 'floor',
    shape: 'trap_disc',
    maxRange: 9.5,
    ringRadius: 3.2,
  },
  killjoy_c: {
    abilityId: 'killjoy_c',
    surface: 'floor',
    shape: 'trap_disc',
    maxRange: 13.0,
    ringRadius: 3.8,
  },
  killjoy_q: {
    abilityId: 'killjoy_q',
    surface: 'floor',
    shape: 'alarmbot',
    maxRange: 7.5,
    ringRadius: 4.5,
  },
  killjoy_e: {
    abilityId: 'killjoy_e',
    surface: 'floor',
    shape: 'turret',
    maxRange: 7.0,
    ringRadius: 1.0,
  },
  killjoy_x: {
    abilityId: 'killjoy_x',
    surface: 'floor',
    shape: 'lockdown',
    maxRange: 3.5,
    ringRadius: SENTINEL_CONSTANTS.killjoy.lockdownRadiusMeters,
  },
  chamber_c: {
    abilityId: 'chamber_c',
    surface: 'floor',
    shape: 'alarmbot',
    maxRange: 7.5,
    ringRadius: 4.5,
  },
  chamber_e: {
    abilityId: 'chamber_e',
    surface: 'floor',
    shape: 'tp_anchor',
    maxRange: 10.0,
    ringRadius: SENTINEL_CONSTANTS.chamber.rendezvousRadiusMeters,
  },
  deadlock_c: {
    abilityId: 'deadlock_c',
    surface: 'floor',
    shape: 'trap_disc',
    maxRange: 15.0,
    ringRadius: 5.0,
  },
  deadlock_e: {
    abilityId: 'deadlock_e',
    surface: 'floor',
    shape: 'cross_barrier',
    maxRange: 12.0,
  },
  vyse_c: {
    abilityId: 'vyse_c',
    surface: 'floor',
    shape: 'trap_disc',
    maxRange: 12.0,
    ringRadius: 4.0,
  },
  vyse_q: {
    abilityId: 'vyse_q',
    surface: 'floor',
    shape: 'shear_strip',
    maxRange: 7.5,
  },
  veto_c: {
    abilityId: 'veto_c',
    surface: 'floor',
    shape: 'tp_anchor',
    maxRange: 11.0,
    ringRadius: 1.6,
  },
  veto_q: {
    abilityId: 'veto_q',
    surface: 'floor',
    shape: 'trap_disc',
    maxRange: 12.5,
    ringRadius: 3.5,
  },
  veto_e: {
    abilityId: 'veto_e',
    surface: 'floor',
    shape: 'alarmbot',
    maxRange: 9.0,
    ringRadius: 4.5,
  },
  brimstone_c: {
    abilityId: 'brimstone_c',
    surface: 'floor',
    shape: 'stim_beacon',
    maxRange: 3.2,
    ringRadius: CONTROLLER_CONSTANTS.brimstone.stimRadius,
  },
  omen_c: {
    abilityId: 'omen_c',
    surface: 'floor',
    shape: 'shroud_marker',
    maxRange: CONTROLLER_CONSTANTS.omen.shroudRange,
    ringRadius: 0.72,
  },
  viper_e: {
    abilityId: 'viper_e',
    surface: 'floor',
    shape: 'viper_wall_line',
    maxRange: CONTROLLER_CONSTANTS.viper.screenLength,
  },
  viper_x: {
    abilityId: 'viper_x',
    surface: 'floor',
    shape: 'pit_zone',
    maxRange: 9.0,
    ringRadius: 7.5,
  },
};

export function getPlacementPreviewSpec(abilityId: string | null | undefined): PlacementPreviewSpec | null {
  if (!abilityId) return null;
  return PLACEMENT_PREVIEW_SPECS[abilityId] ?? null;
}

export function listPlacementPreviewAbilityIds(): string[] {
  return Object.keys(PLACEMENT_PREVIEW_SPECS);
}

interface HologramPalette {
  bodyMat: THREE.MeshStandardMaterial;
  shellMat: THREE.MeshStandardMaterial;
  edgeMat: THREE.MeshBasicMaterial;
  ringFillMat: THREE.MeshBasicMaterial;
}

function createHologramPalette(): HologramPalette {
  const bodyMat = new THREE.MeshStandardMaterial({
    color: PLACEMENT_PREVIEW_BLUE,
    emissive: PLACEMENT_PREVIEW_EMISSIVE,
    emissiveIntensity: 0.85,
    transparent: true,
    opacity: 0.46,
    roughness: 0.22,
    metalness: 0.1,
    depthWrite: false,
    side: THREE.DoubleSide,
  });

  const shellMat = new THREE.MeshStandardMaterial({
    color: PLACEMENT_PREVIEW_BLUE,
    emissive: PLACEMENT_PREVIEW_BLUE,
    emissiveIntensity: 0.6,
    transparent: true,
    opacity: 0.24,
    roughness: 0.3,
    metalness: 0.05,
    depthWrite: false,
    side: THREE.DoubleSide,
  });

  const edgeMat = new THREE.MeshBasicMaterial({
    color: PLACEMENT_PREVIEW_EDGE,
    transparent: true,
    opacity: 0.86,
    depthWrite: false,
    side: THREE.DoubleSide,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });

  const ringFillMat = new THREE.MeshBasicMaterial({
    color: PLACEMENT_PREVIEW_BLUE,
    transparent: true,
    opacity: 0.16,
    depthWrite: false,
    side: THREE.DoubleSide,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });

  return { bodyMat, shellMat, edgeMat, ringFillMat };
}

function configurePreviewMesh(mesh: THREE.Object3D): void {
  mesh.castShadow = false;
  mesh.receiveShadow = false;
  mesh.renderOrder = 15;
}

function addGroundRing(
  parent: THREE.Group,
  radius: number,
  palette: HologramPalette,
  yOffset = 0.04,
  thickness?: number
): void {
  const ringWidth = thickness ?? Math.max(0.06, Math.min(0.16, radius * 0.04));
  const inner = Math.max(0.05, radius - ringWidth);
  const ring = new THREE.Mesh(new THREE.RingGeometry(inner, radius, 40), palette.edgeMat);
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = yOffset;
  configurePreviewMesh(ring);
  parent.add(ring);

  const disc = new THREE.Mesh(new THREE.CircleGeometry(inner, 36), palette.ringFillMat);
  disc.rotation.x = -Math.PI / 2;
  disc.position.y = yOffset - 0.008;
  configurePreviewMesh(disc);
  parent.add(disc);
}

function addLocalAnchorRing(
  parent: THREE.Group,
  radius: number,
  palette: HologramPalette,
  yOffset = 0.045
): void {
  const inner = Math.max(0.04, radius - 0.055);
  const ring = new THREE.Mesh(new THREE.RingGeometry(inner, radius, 28), palette.edgeMat);
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = yOffset;
  configurePreviewMesh(ring);
  parent.add(ring);
}

interface BuiltPreviewHandle {
  abilityId: string;
  spec: PlacementPreviewSpec;
  root: THREE.Group;
  palette: HologramPalette;
  /** Optional dynamic sub-objects for Cypher tripwire pA -> pB stretching. */
  tripwireParts?: {
    anchorB: THREE.Group;
    beam: THREE.Mesh;
  };
}

function buildPlacementPreviewHandle(spec: PlacementPreviewSpec): BuiltPreviewHandle {
  const palette = createHologramPalette();
  const root = new THREE.Group();
  root.name = `placement_preview_${spec.abilityId}`;
  root.userData.isPlacementPreview = true;

  let tripwireParts: BuiltPreviewHandle['tripwireParts'];

  switch (spec.shape) {
    case 'wall_barrier': {
      // Sage C Barrier Orb: 7.2m wide x 2.65m tall x 0.72m thick translucent blue wall slab + floor footprint
      const width = 7.2;
      const height = 2.65;
      const depth = 0.72;
      const slab = new THREE.Mesh(new THREE.BoxGeometry(width, height, depth), palette.bodyMat);
      slab.position.y = height * 0.5;
      configurePreviewMesh(slab);
      root.add(slab);

      // 4 ice-segment vertical dividers for authentic barrier silhouette
      for (let i = -1; i <= 1; i++) {
        const seam = new THREE.Mesh(new THREE.BoxGeometry(0.05, height + 0.02, depth + 0.04), palette.edgeMat);
        seam.position.set(i * (width / 4), height * 0.5, 0);
        configurePreviewMesh(seam);
        root.add(seam);
      }

      // Crisp ground outline frame
      const borderFront = new THREE.Mesh(new THREE.PlaneGeometry(width + 0.08, 0.08), palette.edgeMat);
      borderFront.rotation.x = -Math.PI / 2;
      borderFront.position.set(0, 0.04, depth * 0.5 + 0.04);
      configurePreviewMesh(borderFront);
      root.add(borderFront);

      const borderBack = borderFront.clone();
      borderBack.position.z = -(depth * 0.5 + 0.04);
      root.add(borderBack);
      break;
    }

    case 'tripwire': {
      // Anchor A (at root origin)
      const anchorA = new THREE.Group();
      const capA = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.14, 0.09, 14), palette.bodyMat);
      capA.rotation.x = Math.PI / 2;
      configurePreviewMesh(capA);
      anchorA.add(capA);
      const ringA = new THREE.Mesh(new THREE.RingGeometry(0.15, 0.22, 20), palette.edgeMat);
      configurePreviewMesh(ringA);
      anchorA.add(ringA);
      root.add(anchorA);

      // Anchor B (positioned dynamically in world offset relative to root)
      const anchorB = new THREE.Group();
      const capB = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.14, 0.09, 14), palette.bodyMat);
      capB.rotation.x = Math.PI / 2;
      configurePreviewMesh(capB);
      anchorB.add(capB);
      const ringB = new THREE.Mesh(new THREE.RingGeometry(0.15, 0.22, 20), palette.edgeMat);
      configurePreviewMesh(ringB);
      anchorB.add(ringB);
      root.add(anchorB);

      // Horizontal laser beam cylinder (unit length along Y, oriented & scaled in update)
      const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 1.0, 10), palette.edgeMat);
      configurePreviewMesh(beam);
      root.add(beam);

      tripwireParts = { anchorB, beam };
      break;
    }

    case 'wall_camera': {
      // Cypher E Spycam: local +Z faces outward from wall
      const basePlate = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.24, 0.07, 16), palette.bodyMat);
      basePlate.rotation.x = Math.PI / 2;
      basePlate.position.z = 0.035;
      configurePreviewMesh(basePlate);
      root.add(basePlate);

      const mountRing = new THREE.Mesh(new THREE.RingGeometry(0.24, 0.31, 24), palette.edgeMat);
      mountRing.position.z = 0.02;
      configurePreviewMesh(mountRing);
      root.add(mountRing);

      const camBody = new THREE.Mesh(new THREE.SphereGeometry(0.16, 14, 12), palette.bodyMat);
      camBody.position.z = 0.16;
      configurePreviewMesh(camBody);
      root.add(camBody);

      const lensRing = new THREE.Mesh(new THREE.TorusGeometry(0.08, 0.018, 8, 18), palette.edgeMat);
      lensRing.position.z = 0.31;
      configurePreviewMesh(lensRing);
      root.add(lensRing);

      // Subtle translucent FOV vision cone pointing outward (+Z)
      const fovCone = new THREE.Mesh(new THREE.ConeGeometry(0.75, 1.85, 16, 1, true), palette.shellMat);
      fovCone.rotation.x = -Math.PI / 2;
      fovCone.position.z = 1.15;
      configurePreviewMesh(fovCone);
      root.add(fovCone);
      break;
    }

    case 'wall_sensor': {
      // Deadlock Q Sonic Sensor: local +Z faces outward from wall
      const sensorBox = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.24, 0.16), palette.bodyMat);
      sensorBox.position.z = 0.08;
      configurePreviewMesh(sensorBox);
      root.add(sensorBox);

      const mountRing = new THREE.Mesh(new THREE.RingGeometry(0.28, 0.35, 24), palette.edgeMat);
      mountRing.position.z = 0.02;
      configurePreviewMesh(mountRing);
      root.add(mountRing);

      // Acoustic detection zone box projecting outward (+Z)
      const zoneW = 2.6;
      const zoneH = 1.8;
      const zoneD = 4.2;
      const zone = new THREE.Mesh(new THREE.BoxGeometry(zoneW, zoneH, zoneD), palette.shellMat);
      zone.position.z = zoneD * 0.5 + 0.16;
      configurePreviewMesh(zone);
      root.add(zone);

      const zoneOutline = new THREE.Mesh(new THREE.RingGeometry(0.68, 0.76, 4), palette.edgeMat);
      zoneOutline.rotation.z = Math.PI / 4;
      zoneOutline.position.z = zoneD + 0.16;
      configurePreviewMesh(zoneOutline);
      root.add(zoneOutline);
      break;
    }

    case 'wall_rose': {
      // Vyse E Arc Rose: local +Z faces outward from wall
      const mountRing = new THREE.Mesh(new THREE.RingGeometry(0.24, 0.32, 24), palette.edgeMat);
      mountRing.position.z = 0.02;
      configurePreviewMesh(mountRing);
      root.add(mountRing);

      const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.2, 0), palette.bodyMat);
      core.position.z = 0.16;
      configurePreviewMesh(core);
      root.add(core);

      const outerHalo = new THREE.Mesh(new THREE.RingGeometry(0.46, 0.52, 28), palette.shellMat);
      outerHalo.position.z = 0.05;
      configurePreviewMesh(outerHalo);
      root.add(outerHalo);
      break;
    }

    case 'wall_breach': {
      // Breach C / Q wall targeting guide: flush circle + bullseye + charge cone into wall
      const r = spec.ringRadius ?? 0.75;
      const outer = new THREE.Mesh(new THREE.RingGeometry(r - 0.08, r, 32), palette.edgeMat);
      outer.position.z = 0.03;
      configurePreviewMesh(outer);
      root.add(outer);

      const fill = new THREE.Mesh(new THREE.CircleGeometry(r - 0.08, 32), palette.ringFillMat);
      fill.position.z = 0.025;
      configurePreviewMesh(fill);
      root.add(fill);

      const coreDiamond = new THREE.Mesh(new THREE.OctahedronGeometry(0.18, 0), palette.bodyMat);
      coreDiamond.position.z = 0.12;
      configurePreviewMesh(coreDiamond);
      root.add(coreDiamond);
      break;
    }

    case 'turret': {
      // Killjoy E Turret: tripod + gun head + forward facing direction cone (-Z forward)
      addLocalAnchorRing(root, spec.ringRadius ?? 1.0, palette);

      const legGeo = new THREE.CylinderGeometry(0.035, 0.045, 0.72, 8);
      for (let i = 0; i < 3; i++) {
        const ang = (i * Math.PI * 2) / 3;
        const leg = new THREE.Mesh(legGeo, palette.bodyMat);
        leg.position.set(Math.sin(ang) * 0.24, 0.34, Math.cos(ang) * 0.24);
        leg.rotation.z = Math.sin(ang) * 0.32;
        leg.rotation.x = -Math.cos(ang) * 0.32;
        configurePreviewMesh(leg);
        root.add(leg);
      }

      const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.11, 0.45, 12), palette.bodyMat);
      stem.position.y = 0.68;
      configurePreviewMesh(stem);
      root.add(stem);

      const head = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.26, 0.56), palette.bodyMat);
      head.position.set(0, 0.98, -0.05);
      configurePreviewMesh(head);
      root.add(head);

      // Twin barrels pointing forward (-Z)
      const barrelGeo = new THREE.CylinderGeometry(0.032, 0.032, 0.48, 8);
      for (const bx of [-0.09, 0.09]) {
        const barrel = new THREE.Mesh(barrelGeo, palette.edgeMat);
        barrel.rotation.x = Math.PI / 2;
        barrel.position.set(bx, 0.98, -0.48);
        configurePreviewMesh(barrel);
        root.add(barrel);
      }

      // Clear forward facing sector cone on ground (-Z) so RMB 180° flip is immediately unmistakable
      const sector = new THREE.Mesh(
        new THREE.CircleGeometry(2.6, 20, Math.PI * 0.2, Math.PI * 0.6),
        palette.ringFillMat
      );
      sector.rotation.x = -Math.PI / 2;
      sector.position.y = 0.035;
      configurePreviewMesh(sector);
      root.add(sector);

      // Forward direction chevron arrow on ground (-Z)
      const arrow = new THREE.Mesh(new THREE.ConeGeometry(0.34, 0.72, 3), palette.edgeMat);
      arrow.rotation.x = -Math.PI / 2;
      arrow.position.set(0, 0.08, -1.65);
      configurePreviewMesh(arrow);
      root.add(arrow);
      break;
    }

    case 'alarmbot': {
      // Floor sentinel bot / pylon (Killjoy Q, Chamber C, Veto E)
      addLocalAnchorRing(root, 0.55, palette);
      if (spec.ringRadius && spec.ringRadius > 0.8) {
        addGroundRing(root, spec.ringRadius, palette, 0.035);
      }
      const base = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.32, 0.2, 16), palette.bodyMat);
      base.position.y = 0.1;
      configurePreviewMesh(base);
      root.add(base);

      const dome = new THREE.Mesh(new THREE.SphereGeometry(0.22, 14, 12), palette.bodyMat);
      dome.position.y = 0.3;
      configurePreviewMesh(dome);
      root.add(dome);

      const beacon = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.42, 10), palette.edgeMat);
      beacon.position.y = 0.48;
      configurePreviewMesh(beacon);
      root.add(beacon);
      break;
    }

    case 'lockdown': {
      // Killjoy X Lockdown core + huge perimeter ring
      addLocalAnchorRing(root, 0.9, palette);
      if (spec.ringRadius) {
        addGroundRing(root, spec.ringRadius, palette, 0.04, 0.22);
      }
      const plinth = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.52, 0.26, 16), palette.bodyMat);
      plinth.position.y = 0.13;
      configurePreviewMesh(plinth);
      root.add(plinth);

      const core = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.34, 0.95, 16), palette.bodyMat);
      core.position.y = 0.72;
      configurePreviewMesh(core);
      root.add(core);

      const topRing = new THREE.Mesh(new THREE.TorusGeometry(0.36, 0.035, 8, 22), palette.edgeMat);
      topRing.rotation.x = Math.PI / 2;
      topRing.position.y = 1.18;
      configurePreviewMesh(topRing);
      root.add(topRing);
      break;
    }

    case 'trap_disc': {
      // Floor trap pad (Cypher Q, Killjoy C, Deadlock C, Vyse C, Veto Q)
      addLocalAnchorRing(root, 0.45, palette);
      if (spec.ringRadius && spec.ringRadius > 0.8) {
        addGroundRing(root, spec.ringRadius, palette, 0.035);
      }
      const pad = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.34, 0.11, 18), palette.bodyMat);
      pad.position.y = 0.06;
      configurePreviewMesh(pad);
      root.add(pad);

      const centerGem = new THREE.Mesh(new THREE.OctahedronGeometry(0.14, 0), palette.edgeMat);
      centerGem.position.y = 0.22;
      configurePreviewMesh(centerGem);
      root.add(centerGem);
      break;
    }

    case 'tp_anchor': {
      // Chamber E Rendezvous / Veto C Crosscut Vortex
      addLocalAnchorRing(root, 0.68, palette);
      if (spec.ringRadius && spec.ringRadius > 1.0) {
        addGroundRing(root, spec.ringRadius, palette, 0.035, 0.14);
      }
      const plate = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.5, 0.08, 6), palette.bodyMat);
      plate.position.y = 0.05;
      configurePreviewMesh(plate);
      root.add(plate);

      const shimmer = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.38, 1.35, 16, 1, true), palette.shellMat);
      shimmer.position.y = 0.72;
      configurePreviewMesh(shimmer);
      root.add(shimmer);

      const floatingCard = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.42, 0.05), palette.edgeMat);
      floatingCard.position.y = 0.78;
      configurePreviewMesh(floatingCard);
      root.add(floatingCard);
      break;
    }

    case 'cross_barrier': {
      // Deadlock E Barrier Mesh: X-shaped 4-arm vertical barrier hologram
      addLocalAnchorRing(root, 0.65, palette);
      const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.42, 1.2, 12), palette.bodyMat);
      hub.position.y = 0.6;
      configurePreviewMesh(hub);
      root.add(hub);

      const armLen = 3.2;
      const armH = 2.1;
      for (let i = 0; i < 4; i++) {
        const ang = Math.PI / 4 + (i * Math.PI) / 2;
        const dx = Math.cos(ang);
        const dz = Math.sin(ang);

        const wallArm = new THREE.Mesh(new THREE.BoxGeometry(armLen, armH, 0.14), palette.shellMat);
        wallArm.position.set(dx * (armLen * 0.5), armH * 0.5, dz * (armLen * 0.5));
        wallArm.rotation.y = -ang;
        configurePreviewMesh(wallArm);
        root.add(wallArm);

        const floorLine = new THREE.Mesh(new THREE.PlaneGeometry(armLen, 0.14), palette.edgeMat);
        floorLine.rotation.x = -Math.PI / 2;
        floorLine.rotation.z = ang;
        floorLine.position.set(dx * (armLen * 0.5), 0.04, dz * (armLen * 0.5));
        configurePreviewMesh(floorLine);
        root.add(floorLine);

        const endNode = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.22, 1.0, 10), palette.bodyMat);
        endNode.position.set(dx * armLen, 0.5, dz * armLen);
        configurePreviewMesh(endNode);
        root.add(endNode);
      }
      break;
    }

    case 'shear_strip': {
      // Vyse Q Shear: 5.5m wide linear floor trap strip + translucent vertical erupting wall preview
      const width = 5.5;
      const wallH = 2.5;
      const floorStrip = new THREE.Mesh(new THREE.BoxGeometry(width, 0.08, 0.48), palette.bodyMat);
      floorStrip.position.y = 0.04;
      configurePreviewMesh(floorStrip);
      root.add(floorStrip);

      const edgeStrip = new THREE.Mesh(new THREE.PlaneGeometry(width + 0.12, 0.1), palette.edgeMat);
      edgeStrip.rotation.x = -Math.PI / 2;
      edgeStrip.position.y = 0.05;
      configurePreviewMesh(edgeStrip);
      root.add(edgeStrip);

      const ghostWall = new THREE.Mesh(new THREE.BoxGeometry(width, wallH, 0.45), palette.shellMat);
      ghostWall.position.y = wallH * 0.5;
      configurePreviewMesh(ghostWall);
      root.add(ghostWall);
      break;
    }

    case 'stim_beacon': {
      // Brimstone C Stim Beacon: floor beacon + 5m buff ring
      addLocalAnchorRing(root, 0.5, palette);
      if (spec.ringRadius) {
        addGroundRing(root, spec.ringRadius, palette, 0.035, 0.12);
      }
      const beacon = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.24, 0.42, 14), palette.bodyMat);
      beacon.position.y = 0.21;
      configurePreviewMesh(beacon);
      root.add(beacon);

      const topGlow = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.03, 8, 18), palette.edgeMat);
      topGlow.rotation.x = Math.PI / 2;
      topGlow.position.y = 0.44;
      configurePreviewMesh(topGlow);
      root.add(topGlow);
      break;
    }

    case 'shroud_marker': {
      // Omen C Shroud Step: ground landing ring + translucent agent hologram cylinder
      addGroundRing(root, spec.ringRadius ?? 0.72, palette, 0.05, 0.14);
      const silhouette = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.38, 1.72, 18, 1, true), palette.shellMat);
      silhouette.position.y = 0.86;
      configurePreviewMesh(silhouette);
      root.add(silhouette);

      const head = new THREE.Mesh(new THREE.SphereGeometry(0.22, 14, 12), palette.bodyMat);
      head.position.y = 1.62;
      configurePreviewMesh(head);
      root.add(head);
      break;
    }

    case 'viper_wall_line': {
      // Viper E Toxic Screen: forward emitter line (-Z) from player
      const len = Math.min(spec.maxRange || 26, 26);
      const strip = new THREE.Mesh(new THREE.PlaneGeometry(0.36, len), palette.edgeMat);
      strip.rotation.x = -Math.PI / 2;
      strip.position.set(0, 0.05, -len * 0.5);
      configurePreviewMesh(strip);
      root.add(strip);

      const wallGhost = new THREE.Mesh(new THREE.BoxGeometry(0.28, 2.2, len), palette.shellMat);
      wallGhost.position.set(0, 1.1, -len * 0.5);
      configurePreviewMesh(wallGhost);
      root.add(wallGhost);

      for (let d = 2; d <= len; d += 4) {
        const node = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.2, 0.14, 12), palette.bodyMat);
        node.position.set(0, 0.08, -d);
        configurePreviewMesh(node);
        root.add(node);
      }
      break;
    }

    case 'pit_zone': {
      // Viper X Viper's Pit: anchor + wide pit radius ring
      addLocalAnchorRing(root, 0.75, palette);
      addGroundRing(root, spec.ringRadius ?? 7.5, palette, 0.04, 0.2);
      const column = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.55, 1.5, 16, 1, true), palette.shellMat);
      column.position.y = 0.75;
      configurePreviewMesh(column);
      root.add(column);
      break;
    }
  }

  return {
    abilityId: spec.abilityId,
    spec,
    root,
    palette,
    tripwireParts,
  };
}

function disposePreviewHandle(handle: BuiltPreviewHandle, scene: THREE.Scene | null): void {
  if (scene) {
    scene.remove(handle.root);
  }
  handle.root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (mesh.geometry) {
      mesh.geometry.dispose();
    }
  });
  handle.palette.bodyMat.dispose();
  handle.palette.shellMat.dispose();
  handle.palette.edgeMat.dispose();
  handle.palette.ringFillMat.dispose();
}

const _upAxis = new THREE.Vector3(0, 1, 0);
const _zAxis = new THREE.Vector3(0, 0, 1);
const _tmpNormal = new THREE.Vector3();
const _tmpDelta = new THREE.Vector3();
const _tmpQuat = new THREE.Quaternion();

/**
 * Zero-allocation-per-frame translucent blue placement preview controller.
 * Caches one active hologram group for the currently armed deployable ability,
 * updates transform in-place every frame, and cleanly disposes GPU resources on switch/clear.
 */
export class PlacementPreviewController {
  private active: BuiltPreviewHandle | null = null;

  public getActiveAbilityId(): string | null {
    return this.active?.abilityId ?? null;
  }

  public getActiveRoot(): THREE.Group | null {
    return this.active?.root ?? null;
  }

  public setVisible(visible: boolean): void {
    if (this.active) {
      this.active.root.visible = visible;
    }
  }

  public update(scene: THREE.Scene, params: PlacementPreviewUpdateParams): boolean {
    const spec = getPlacementPreviewSpec(params.abilityId);
    if (!spec) {
      this.clear(scene);
      return false;
    }

    if (!this.active || this.active.abilityId !== spec.abilityId) {
      this.clear(scene);
      this.active = buildPlacementPreviewHandle(spec);
      scene.add(this.active.root);
    }

    const handle = this.active;
    handle.root.visible = true;
    handle.root.position.copy(params.position);

    // Subtle breathing hologram pulse + valid (blue) vs invalid (red) palette tint
    const isValid = params.valid !== false;
    const fillHex = isValid ? PLACEMENT_PREVIEW_BLUE : PLACEMENT_PREVIEW_INVALID_RED;
    const emissiveHex = isValid ? PLACEMENT_PREVIEW_EMISSIVE : PLACEMENT_PREVIEW_INVALID_EMISSIVE;
    const edgeHex = isValid ? PLACEMENT_PREVIEW_EDGE : PLACEMENT_PREVIEW_INVALID_EDGE;
    handle.palette.bodyMat.color.setHex(fillHex);
    handle.palette.bodyMat.emissive.setHex(emissiveHex);
    handle.palette.shellMat.color.setHex(fillHex);
    handle.palette.shellMat.emissive.setHex(fillHex);
    handle.palette.edgeMat.color.setHex(edgeHex);
    handle.palette.ringFillMat.color.setHex(fillHex);

    const t = params.elapsedSec ?? 0;
    const pulse = 0.5 + 0.5 * Math.sin(t * 4.6);
    handle.palette.bodyMat.opacity = 0.4 + pulse * 0.12;
    handle.palette.shellMat.opacity = 0.19 + pulse * 0.08;
    handle.palette.edgeMat.opacity = 0.78 + pulse * 0.16;

    if (handle.spec.shape === 'tripwire' && handle.tripwireParts) {
      // Tripwire spans world pA (root position) -> world pB (secondaryPosition)
      handle.root.rotation.set(0, 0, 0);
      if (params.secondaryPosition) {
        _tmpDelta.copy(params.secondaryPosition).sub(params.position);
      } else {
        _tmpDelta.set(Math.cos(params.yaw) * 3.6, 0, -Math.sin(params.yaw) * 3.6);
      }
      const len = Math.max(0.2, _tmpDelta.length());
      handle.tripwireParts.anchorB.position.copy(_tmpDelta);
      handle.tripwireParts.beam.position.copy(_tmpDelta).multiplyScalar(0.5);
      handle.tripwireParts.beam.scale.set(1, len, 1);
      _tmpDelta.normalize();
      _tmpQuat.setFromUnitVectors(_upAxis, _tmpDelta);
      handle.tripwireParts.beam.quaternion.copy(_tmpQuat);
    } else if (
      handle.spec.surface === 'wall' ||
      (handle.spec.surface === 'wall_or_floor' && params.surfaceNormal)
    ) {
      if (params.surfaceNormal && params.surfaceNormal.lengthSq() > 0.001) {
        _tmpNormal.copy(params.surfaceNormal).normalize();
        _tmpQuat.setFromUnitVectors(_zAxis, _tmpNormal);
        handle.root.quaternion.copy(_tmpQuat);
      } else {
        handle.root.rotation.set(0, params.yaw, 0);
      }
    } else {
      handle.root.rotation.set(0, params.yaw, 0);
    }

    return true;
  }

  public clear(scene: THREE.Scene | null): void {
    if (!this.active) return;
    disposePreviewHandle(this.active, scene);
    this.active = null;
  }

  public dispose(scene: THREE.Scene | null): void {
    this.clear(scene);
  }
}
