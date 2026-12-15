import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import {
  ChasmZoneDef,
  MAP_BOUNDS,
  MAPS_DATA,
  MapDefinition,
  MapPropTheme,
  SiteZoneDef,
  TeleporterDef,
  WaypointDef,
} from './mapsData';
import { ProceduralTextureSet } from './textures';
import { MapId } from './types';
import { loadWeaponVmesh } from './vmeshLoader';
import { AssetPriority } from './assetManager';
import { disposeObject3D } from './webglUtils';
import {
  WorldBoxInput,
  applyWorldScaleBoxUVs,
  buildAimProBlockEdges,
  buildArchitectural3DDressing,
  buildBiomePbrMaterialSet,
  buildTacticalVisualGuides3D,
  createAtmosphericSkyDome,
} from './mapVisualUpgrade';
import {
  MapRopeDef,
  MapTraversalVisuals,
  buildMapTraversalVisuals,
  getProceduralMapRopes,
} from './mapTraversal';

export { MAP_BOUNDS };

export interface BoxCollider {
  id: string;
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  minZ: number;
  maxZ: number;
  cx?: number;
  cz?: number;
  halfW?: number;
  halfD?: number;
  rotY?: number;
  isBarrier?: boolean;
  isDynamicWall?: boolean;
  mesh?: THREE.Object3D;
  hp?: number;
}

export type SiteZone = SiteZoneDef;
export type WaypointNode = WaypointDef;

export interface MapBuildResult {
  mapId: MapId;
  definition: MapDefinition;
  group: THREE.Group;
  staticColliders: BoxCollider[];
  barrierColliders: BoxCollider[];
  raycastMeshes: THREE.Object3D[];
  sites: SiteZone[];
  waypoints: WaypointNode[];
  teleporters: TeleporterDef[];
  ropes: MapRopeDef[];
  traversalVisuals?: MapTraversalVisuals;
  chasmZones: ChasmZoneDef[];
  attackerSpawns: THREE.Vector3[];
  defenderSpawns: THREE.Vector3[];
  deathmatchSpawns: THREE.Vector3[];
  calloutAt: (x: number, z: number) => string;
  setVisualGuides?: (headLevelGuideLines: boolean, groundGridOverlay: boolean) => void;
  dispose: () => void;
}

export function disposeThreeGroup(group: THREE.Group) {
  disposeObject3D(group);
}

export function pointInPolygonXZ(
  x: number,
  z: number,
  poly: Array<{ x: number; z: number }>
): boolean {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const xi = poly[i].x;
    const zi = poly[i].z;
    const xj = poly[j].x;
    const zj = poly[j].z;
    const intersect = zi > z !== zj > z && x < ((xj - xi) * (z - zi)) / (zj - zi + 1e-9) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

export function isPointInPlayableProceduralMap(
  x: number,
  z: number,
  def?: {
    floorPolygon?: Array<{ x: number; z: number }>;
    floorHoles?: Array<Array<{ x: number; z: number }>>;
    chasms?: Array<{ x: number; z: number; w: number; d: number }>;
  } | null
): boolean {
  if (!def) return true;
  if (def.floorPolygon && def.floorPolygon.length >= 3) {
    if (!pointInPolygonXZ(x, z, def.floorPolygon)) return false;
  }
  if (def.floorHoles && def.floorHoles.length > 0) {
    const chasms = def.chasms ?? [];
    for (let i = 0; i < def.floorHoles.length; i++) {
      const hole = def.floorHoles[i];
      if (hole.length >= 3 && pointInPolygonXZ(x, z, hole)) {
        // Allow open chasm dropoffs where players can fall to their death
        const inChasm = chasms.some(
          (cz) => Math.abs(x - cz.x) <= cz.w * 0.5 + 0.5 && Math.abs(z - cz.z) <= cz.d * 0.5 + 0.5
        );
        if (!inChasm) return false;
      }
    }
  }
  return true;
}

function signedAreaShape(pts: Array<{ x: number; z: number }>): number {
  let area = 0;
  for (let i = 0; i < pts.length; i++) {
    const p1 = pts[i];
    const p2 = pts[(i + 1) % pts.length];
    area += p1.x * -p2.z - p2.x * -p1.z;
  }
  return area * 0.5;
}

function makeColliderBounds(
  id: string,
  x: number,
  z: number,
  w: number,
  d: number,
  minY: number,
  maxY: number,
  rotY = 0
): BoxCollider {
  const halfW = w / 2;
  const halfD = d / 2;
  if (!rotY) {
    return {
      id,
      minX: x - halfW,
      maxX: x + halfW,
      minY,
      maxY,
      minZ: z - halfD,
      maxZ: z + halfD,
    };
  }
  const c = Math.abs(Math.cos(rotY));
  const s = Math.abs(Math.sin(rotY));
  const extX = c * halfW + s * halfD;
  const extZ = s * halfW + c * halfD;
  return {
    id,
    minX: x - extX,
    maxX: x + extX,
    minY,
    maxY,
    minZ: z - extZ,
    maxZ: z + extZ,
    cx: x,
    cz: z,
    halfW,
    halfD,
    rotY,
  };
}

export function buildTacticalMap(
  mapId: MapId,
  textures: ProceduralTextureSet,
  isSoftwareGl: boolean
): MapBuildResult {
  const def = MAPS_DATA[mapId] || MAPS_DATA.ascent;
  const theme = def.theme;

  const group = new THREE.Group();
  const staticColliders: BoxCollider[] = [];
  const barrierColliders: BoxCollider[] = [];
  const raycastMeshes: THREE.Object3D[] = [];
  const worldBoxes: WorldBoxInput[] = [];

  // Biome-tailored 512px multi-channel PBR materials (sRGB albedo + tangent-space normalMap + roughnessMap)
  const biomeMats = buildBiomePbrMaterialSet(
    mapId,
    isSoftwareGl ? 2 : 16,
    isSoftwareGl
  );

  const floorMat = biomeMats.floor;
  const outerGroundMat = new THREE.MeshStandardMaterial({
    color: theme.outerGroundHex,
    map: biomeMats.floor.map,
    normalMap: biomeMats.floor.normalMap,
    normalScale: new THREE.Vector2(0.45, 0.45),
    roughness: 0.94,
    metalness: 0.04,
  });
  const wallMat = biomeMats.wall;
  const solidMat = biomeMats.solid;
  const slabEdgeMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(theme.wallHex).multiplyScalar(0.58),
    map: biomeMats.solid.map,
    normalMap: biomeMats.solid.normalMap,
    normalScale: new THREE.Vector2(0.8, 0.8),
    roughness: 0.9,
    metalness: 0.1,
  });
  const elevatedFloorMat = biomeMats.elevated;
  const trimMat = biomeMats.trim;
  const steelTrimMat = biomeMats.metal;
  const crateMat = biomeMats.cover;
  const radianiteCrateMat = biomeMats.radianite;
  const woodMat = biomeMats.wood;
  const crateAccentMat = biomeMats.accentGlow;

  // 1. Exterior Horizon Plane
  const outerGround = new THREE.Mesh(new THREE.PlaneGeometry(460, 460), outerGroundMat);
  outerGround.rotation.x = -Math.PI / 2;
  outerGround.position.y = mapId === 'abyss' ? -14.0 : -0.85;
  outerGround.receiveShadow = !isSoftwareGl;
  outerGround.userData.surf = 'floor';
  outerGround.userData.__isCollidable = false;
  group.add(outerGround);

  // 2. Shaped Arena Floor & Plinth from MapDefinition.floorPolygon (+ optional interior floorHoles)
  if (def.floorPolygon && def.floorPolygon.length >= 3) {
    const outerArea = signedAreaShape(def.floorPolygon);
    const outerPts = outerArea < 0 ? [...def.floorPolygon].reverse() : def.floorPolygon;
    const shape = new THREE.Shape();
    shape.moveTo(outerPts[0].x, -outerPts[0].z);
    for (let i = 1; i < outerPts.length; i++) {
      shape.lineTo(outerPts[i].x, -outerPts[i].z);
    }
    shape.closePath();

    if (def.floorHoles && def.floorHoles.length > 0) {
      for (const rawHole of def.floorHoles) {
        if (rawHole.length < 3) continue;
        const holeArea = signedAreaShape(rawHole);
        const holePts = holeArea > 0 ? [...rawHole].reverse() : rawHole;
        const holePath = new THREE.Path();
        holePath.moveTo(holePts[0].x, -holePts[0].z);
        for (let i = 1; i < holePts.length; i++) {
          holePath.lineTo(holePts[i].x, -holePts[i].z);
        }
        holePath.closePath();
        shape.holes.push(holePath);
      }
    }

    const floorGeo = new THREE.ShapeGeometry(shape);
    const uvAttr = floorGeo.attributes.uv;
    const posAttr = floorGeo.attributes.position;
    if (uvAttr && posAttr) {
      // True 1:1 world-meter tiling (3.2m per tile) so floor slabs are crisp and never stretched
      for (let i = 0; i < posAttr.count; i++) {
        const sx = posAttr.getX(i);
        const sy = posAttr.getY(i);
        uvAttr.setXY(i, sx / 3.2, sy / 3.2);
      }
      uvAttr.needsUpdate = true;
    }

    const arenaFloor = new THREE.Mesh(floorGeo, floorMat);
    arenaFloor.rotation.x = -Math.PI / 2;
    arenaFloor.position.y = 0;
    arenaFloor.receiveShadow = !isSoftwareGl;
    arenaFloor.userData.surf = 'floor';
    group.add(arenaFloor);
    raycastMeshes.push(arenaFloor);

    // Architectural Foundation Slab underneath shaped polygon (visible cliff/foundation edges)
    const plinthDepth = mapId === 'abyss' || mapId === 'summit' ? 5.5 : 0.9;
    const plinthGeo = new THREE.ExtrudeGeometry(shape, {
      depth: plinthDepth,
      bevelEnabled: false,
    });
    const plinth = new THREE.Mesh(plinthGeo, slabEdgeMat);
    plinth.rotation.x = -Math.PI / 2;
    plinth.position.y = -plinthDepth - 0.01;
    group.add(plinth);
  } else {
    const planeGeo = new THREE.PlaneGeometry(78, 66);
    const uvAttr = planeGeo.attributes.uv;
    if (uvAttr) {
      for (let i = 0; i < uvAttr.count; i++) {
        uvAttr.setXY(i, uvAttr.getX(i) * (78 / 3.2), uvAttr.getY(i) * (66 / 3.2));
      }
      uvAttr.needsUpdate = true;
    }
    const arenaFloor = new THREE.Mesh(planeGeo, floorMat);
    arenaFloor.rotation.x = -Math.PI / 2;
    arenaFloor.position.y = 0;
    arenaFloor.receiveShadow = !isSoftwareGl;
    arenaFloor.userData.surf = 'floor';
    group.add(arenaFloor);
    raycastMeshes.push(arenaFloor);
  }

  // 3. Site Floor Decals ('A', 'B', and 'C' for Haven/Lotus) + Crisp Tactical Site Borders
  def.sites.forEach((site) => {
    const tex =
      site.id === 'A'
        ? textures.siteATexture
        : site.id === 'B'
        ? textures.siteBTexture
        : textures.siteCTexture;
    const decalMat = new THREE.MeshStandardMaterial({
      map: tex,
      transparent: true,
      roughness: 0.8,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });
    const decal = new THREE.Mesh(new THREE.PlaneGeometry(11.2, 11.2), decalMat);
    decal.rotation.x = -Math.PI / 2;
    decal.position.set(site.x, 0.025, site.z);
    group.add(decal);
  });

  // 4. Chasm Void Zones (Abyss Void + Fracture Canyon Gorges)
  const chasms = def.chasmZones || [];
  if (chasms.length > 0) {
    const voidMat = new THREE.MeshBasicMaterial({ color: 0x020617 });
    const chasmWallMat = new THREE.MeshStandardMaterial({
      color: mapId === 'fracture' ? 0x5c2c1d : 0x0f172a,
      roughness: 0.92,
    });
    const hazardMat = new THREE.MeshStandardMaterial({
      color: 0xf97316,
      emissive: 0xea580c,
      emissiveIntensity: 0.55,
      roughness: 0.4,
    });
    chasms.forEach((cz) => {
      const voidPit = new THREE.Mesh(new THREE.BoxGeometry(cz.w, 0.16, cz.d), voidMat);
      voidPit.position.set(cz.x, -0.02, cz.z);
      group.add(voidPit);

      // Visual deep pit walls descending under the chasm
      const pitDepth = new THREE.Mesh(new THREE.BoxGeometry(cz.w + 0.1, 8.0, cz.d + 0.1), chasmWallMat);
      pitDepth.position.set(cz.x, -4.15, cz.z);
      group.add(pitDepth);

      const stripThickness = 0.22;
      const topStrip = new THREE.Mesh(new THREE.BoxGeometry(cz.w, 0.08, stripThickness), hazardMat);
      topStrip.position.set(cz.x, 0.04, cz.z - cz.d / 2);
      const botStrip = new THREE.Mesh(new THREE.BoxGeometry(cz.w, 0.08, stripThickness), hazardMat);
      botStrip.position.set(cz.x, 0.04, cz.z + cz.d / 2);
      const leftStrip = new THREE.Mesh(new THREE.BoxGeometry(stripThickness, 0.08, cz.d), hazardMat);
      leftStrip.position.set(cz.x - cz.w / 2, 0.04, cz.z);
      const rightStrip = new THREE.Mesh(new THREE.BoxGeometry(stripThickness, 0.08, cz.d), hazardMat);
      rightStrip.position.set(cz.x + cz.w / 2, 0.04, cz.z);
      group.add(topStrip, botStrip, leftStrip, rightStrip);
    });
  }

  // 5. Bind One-Way Teleporters (Brass Portal Booth + Glowing Portal Cylinder)
  const teleporters = def.teleporters || [];
  if (teleporters.length > 0) {
    const tpPadMat = new THREE.MeshStandardMaterial({
      color: 0x0f172a,
      roughness: 0.32,
      metalness: 0.82,
    });
    const brassMat = new THREE.MeshStandardMaterial({
      color: 0xd97706,
      roughness: 0.35,
      metalness: 0.72,
    });
    const tpGlowMat = new THREE.MeshBasicMaterial({
      color: 0x22d3ee,
      transparent: true,
      opacity: 0.76,
    });
    const tpBeamMat = new THREE.MeshBasicMaterial({
      color: 0x67e8f9,
      transparent: true,
      opacity: 0.22,
      side: THREE.DoubleSide,
      depthWrite: false,
    });

    teleporters.forEach((tp) => {
      const pad = new THREE.Mesh(new THREE.CylinderGeometry(tp.radius, tp.radius + 0.25, 0.14, 24), tpPadMat);
      pad.position.set(tp.fromX, 0.07, tp.fromZ);
      const ring = new THREE.Mesh(new THREE.TorusGeometry(tp.radius * 0.86, 0.09, 10, 28), tpGlowMat);
      ring.rotation.x = Math.PI / 2;
      ring.position.set(tp.fromX, 0.16, tp.fromZ);
      const overheadArch = new THREE.Mesh(new THREE.TorusGeometry(tp.radius * 0.92, 0.11, 8, 24, Math.PI), brassMat);
      overheadArch.position.set(tp.fromX, 2.8, tp.fromZ);
      const beam = new THREE.Mesh(
        new THREE.CylinderGeometry(tp.radius * 0.78, tp.radius * 0.78, 2.9, 20, 1, true),
        tpBeamMat
      );
      beam.position.set(tp.fromX, 1.5, tp.fromZ);
      group.add(pad, ring, overheadArch, beam);
    });
  }

  const addWall = (
    id: string,
    x: number,
    z: number,
    w: number,
    h: number,
    d: number,
    yBase = 0,
    useSolid = false,
    customColor?: number,
    rotY = 0
  ) => {
    const mat = customColor
      ? new THREE.MeshStandardMaterial({
          color: customColor,
          map: biomeMats.wall.map,
          normalMap: biomeMats.wall.normalMap,
          normalScale: new THREE.Vector2(0.85, 0.85),
          roughnessMap: biomeMats.wall.roughnessMap,
          roughness: 0.82,
          metalness: 0.12,
        })
      : useSolid
      ? solidMat
      : wallMat;

    const pivot = new THREE.Group();
    pivot.position.set(x, 0, z);
    pivot.rotation.y = rotY;

    const bodyGeo = new THREE.BoxGeometry(w, h, d);
    applyWorldScaleBoxUVs(bodyGeo, w, h, d, 3.2);
    const body = new THREE.Mesh(bodyGeo, mat);
    body.position.set(0, yBase + h / 2, 0);
    body.castShadow = !isSoftwareGl;
    body.receiveShadow = !isSoftwareGl;

    const capGeo = new THREE.BoxGeometry(w + 0.16, 0.22, d + 0.16);
    applyWorldScaleBoxUVs(capGeo, w + 0.16, 0.22, d + 0.16, 2.0);
    const cap = new THREE.Mesh(capGeo, trimMat);
    cap.position.set(0, yBase + h + 0.11, 0);
    cap.castShadow = !isSoftwareGl;

    // Architectural stone base plinth at foot of wall for VALORANT silhouette crispness
    if (yBase === 0 && h >= 2.2) {
      const baseGeo = new THREE.BoxGeometry(w + 0.12, 0.3, d + 0.12);
      applyWorldScaleBoxUVs(baseGeo, w + 0.12, 0.3, d + 0.12, 2.0);
      const basePlinth = new THREE.Mesh(baseGeo, steelTrimMat);
      basePlinth.position.set(0, 0.15, 0);
      pivot.add(basePlinth);
    }

    pivot.add(body, cap);
    group.add(pivot);
    raycastMeshes.push(body, cap);

    worldBoxes.push({
      minX: x - w * 0.5,
      maxX: x + w * 0.5,
      minY: yBase,
      maxY: yBase + h,
      minZ: z - d * 0.5,
      maxZ: z + d * 0.5,
      surf: 'wall',
      rotY,
    });

    const isBoundaryWall =
      id.startsWith('perim_') ||
      id.startsWith('hole_') ||
      id === 'wall_west' ||
      id === 'wall_east' ||
      id === 'wall_north' ||
      id === 'wall_south';
    const colliderTopY = isBoundaryWall ? Math.max(40, yBase + h + 0.22) : yBase + h + 0.22;
    staticColliders.push(makeColliderBounds(id, x, z, w, d, yBase, colliderTopY, rotY));
  };

  const addPlatform = (
    id: string,
    x: number,
    z: number,
    w: number,
    topY: number,
    d: number
  ) => {
    const platGeo = new THREE.BoxGeometry(w, topY, d);
    applyWorldScaleBoxUVs(platGeo, w, topY, d, 3.0);
    const mesh = new THREE.Mesh(platGeo, elevatedFloorMat);
    mesh.position.set(x, topY / 2, z);
    mesh.castShadow = !isSoftwareGl;
    mesh.receiveShadow = !isSoftwareGl;
    group.add(mesh);
    raycastMeshes.push(mesh);

    const lipGeo = new THREE.BoxGeometry(w + 0.1, 0.12, d + 0.1);
    applyWorldScaleBoxUVs(lipGeo, w + 0.1, 0.12, d + 0.1, 2.0);
    const lip = new THREE.Mesh(lipGeo, steelTrimMat);
    lip.position.set(x, topY - 0.06, z);
    group.add(lip);

    if (w >= 1.5 && d >= 1.5) {
      worldBoxes.push({
        minX: x - w * 0.5,
        maxX: x + w * 0.5,
        minY: 0,
        maxY: topY,
        minZ: z - d * 0.5,
        maxZ: z + d * 0.5,
        surf: 'elevated',
      });
    }

    staticColliders.push(makeColliderBounds(id, x, z, w, d, 0, topY, 0));
  };

  const addCoverBox = (
    id: string,
    x: number,
    z: number,
    w: number,
    d: number,
    h: number,
    isWood: boolean,
    customColor?: number,
    rotY = 0,
    useRadianite = false
  ) => {
    const mat = customColor
      ? new THREE.MeshStandardMaterial({
          map: isWood ? biomeMats.wood.map : biomeMats.cover.map,
          normalMap: isWood ? biomeMats.wood.normalMap : biomeMats.cover.normalMap,
          normalScale: new THREE.Vector2(0.95, 0.95),
          roughnessMap: isWood ? biomeMats.wood.roughnessMap : biomeMats.cover.roughnessMap,
          color: customColor,
          roughness: isWood ? 0.78 : 0.52,
          metalness: isWood ? 0.14 : 0.48,
        })
      : isWood
      ? woodMat
      : useRadianite
      ? radianiteCrateMat
      : crateMat;

    const pivot = new THREE.Group();
    pivot.position.set(x, 0, z);
    pivot.rotation.y = rotY;

    const boxGeo = new THREE.BoxGeometry(w, h, d);
    applyWorldScaleBoxUVs(boxGeo, w, h, d, 1.5);
    const mesh = new THREE.Mesh(boxGeo, mat);
    mesh.position.set(0, h / 2, 0);
    mesh.castShadow = !isSoftwareGl;
    mesh.receiveShadow = !isSoftwareGl;
    pivot.add(mesh);
    raycastMeshes.push(mesh);

    if (!isWood && !customColor) {
      const collar = new THREE.Mesh(
        new THREE.BoxGeometry(w + 0.08, h * 0.13, d + 0.08),
        steelTrimMat
      );
      collar.position.set(0, h - h * 0.065, 0);
      const baseFoot = new THREE.Mesh(
        new THREE.BoxGeometry(w + 0.08, h * 0.1, d + 0.08),
        steelTrimMat
      );
      baseFoot.position.set(0, h * 0.05, 0);
      const strip = new THREE.Mesh(
        new THREE.BoxGeometry(w + 0.04, h * 0.07, d + 0.04),
        useRadianite
          ? new THREE.MeshStandardMaterial({
              color: 0x10b981,
              emissive: 0x10b981,
              emissiveIntensity: 0.72,
            })
          : crateAccentMat
      );
      strip.position.set(0, h * 0.5, 0);
      pivot.add(collar, baseFoot, strip);
      raycastMeshes.push(collar);
    }

    worldBoxes.push({
      minX: x - w * 0.5,
      maxX: x + w * 0.5,
      minY: 0,
      maxY: h,
      minZ: z - d * 0.5,
      maxZ: z + d * 0.5,
      surf: isWood ? 'wood' : 'cover',
      rotY,
    });

    group.add(pivot);
    staticColliders.push(makeColliderBounds(id, x, z, w, d, 0, h, rotY));
  };

  // Perimeter Boundary Walls following floorPolygon silhouette (or fallback rectangle)
  if (def.floorPolygon && def.floorPolygon.length >= 3) {
    const poly = def.floorPolygon;
    for (let i = 0; i < poly.length; i++) {
      const p1 = poly[i];
      const p2 = poly[(i + 1) % poly.length];
      const dx = p2.x - p1.x;
      const dz = p2.z - p1.z;
      const len = Math.hypot(dx, dz);
      if (len < 0.5) continue;

      const mx = (p1.x + p2.x) / 2;
      const mz = (p1.z + p2.z) / 2;

      // Outward unit normal in XZ
      let nx = -dz / len;
      let nz = dx / len;
      if (pointInPolygonXZ(mx + nx * 0.5, mz + nz * 0.5, poly)) {
        nx = -nx;
        nz = -nz;
      }

      // Skip tall wall directly on Abyss open cliff edges so players see the void dropoff cleanly
      const isAbyssDropoffEdge =
        mapId === 'abyss' && Math.abs(mx) > 36.5 && Math.abs(mz) < 16;
      if (isAbyssDropoffEdge) {
        continue;
      }

      const wallThick = 1.0;
      const cx = mx + nx * (wallThick * 0.52);
      const cz = mz + nz * (wallThick * 0.52);
      const rotY = Math.atan2(-dz, dx);

      addWall(`perim_${i}`, cx, cz, len + 0.4, 5.8, wallThick, 0, true, undefined, rotY);
    }
  } else {
    addWall('wall_west', -38.5, 0, 1, 6.2, 64);
    addWall('wall_east', 38.5, 0, 1, 6.2, 64);
    addWall('wall_north', 0, -32.5, 78, 6.2, 1);
    addWall('wall_south', 0, 32.5, 78, 6.2, 1);
  }

  // Interior Building Hole Perimeter Walls (skip edges abutting open Chasm/Gorge dropoffs)
  if (def.floorHoles && def.floorHoles.length > 0) {
    def.floorHoles.forEach((hole, hIdx) => {
      if (hole.length < 3) return;
      for (let i = 0; i < hole.length; i++) {
        const p1 = hole[i];
        const p2 = hole[(i + 1) % hole.length];
        const dx = p2.x - p1.x;
        const dz = p2.z - p1.z;
        const len = Math.hypot(dx, dz);
        if (len < 0.5) continue;

        const mx = (p1.x + p2.x) / 2;
        const mz = (p1.z + p2.z) / 2;
        const isChasmEdge = chasms.some(
          (cz) => Math.abs(mx - cz.x) <= cz.w / 2 + 0.65 && Math.abs(mz - cz.z) <= cz.d / 2 + 0.65
        );
        if (isChasmEdge) continue;

        let nx = -dz / len;
        let nz = dx / len;
        if (!pointInPolygonXZ(mx + nx * 0.45, mz + nz * 0.45, hole)) {
          nx = -nx;
          nz = -nz;
        }
        const wallThick = 1.0;
        const cx = mx + nx * (wallThick * 0.52);
        const cz = mz + nz * (wallThick * 0.52);
        const rotY = Math.atan2(-dz, dx);
        addWall(`hole_${hIdx}_${i}`, cx, cz, len + 0.25, 5.8, wallThick, 0, true, undefined, rotY);
      }
    });
  }

  // Build All Map Architecture from MapDefinition (supporting rotY angled walls & Radianite crates)
  def.rects.forEach((r, idx) => {
    const rotY = r.rotY ?? 0;
    if (r.kind === 'window') {
      addWall(`rect_${idx}_sill`, r.x, r.z, r.w, 0.95, r.d, 0, false, r.color, rotY);
      addWall(`rect_${idx}_lintel`, r.x, r.z, r.w, 1.4, r.d, 3.4, false, r.color, rotY);
    } else if (r.kind === 'cover') {
      const h = r.h ?? Math.min(2.3, Math.max(1.35, (r.w + r.d) * 0.36));
      const useRadianite = idx % 2 === 0 && !r.color;
      addCoverBox(`cover_${idx}`, r.x, r.z, r.w, r.d, h, false, r.color, rotY, useRadianite);
    } else if (r.kind === 'wood') {
      addCoverBox(`wood_${idx}`, r.x, r.z, r.w, r.d, r.h ?? 1.55, true, r.color, rotY, false);
    } else if (r.kind === 'solid') {
      addWall(`solid_${idx}`, r.x, r.z, r.w, r.h ?? 5.4, r.d, 0, true, r.color, rotY);
    } else {
      addWall(`wall_${idx}`, r.x, r.z, r.w, r.h ?? 4.8, r.d, 0, false, r.color, rotY);
    }
  });

  // Build Elevated Platforms & Walkable Stairs
  def.elevated.forEach((ez, idx) => {
    addPlatform(`elev_${idx}`, ez.x, ez.z, ez.w, ez.topY, ez.d);
    const steps = 6;
    const stepH = ez.topY / steps;
    for (let s = 0; s < steps; s++) {
      const h = (s + 1) * stepH;
      if (ez.stairDir === 'east') {
        const sx = ez.x + ez.w / 2 + (steps - s) * 0.75 - 0.35;
        addPlatform(`elev_${idx}_s_${s}`, sx, ez.z, 0.78, h, Math.min(3.8, ez.d * 0.8));
      } else if (ez.stairDir === 'west') {
        const sx = ez.x - ez.w / 2 - (steps - s) * 0.75 + 0.35;
        addPlatform(`elev_${idx}_s_${s}`, sx, ez.z, 0.78, h, Math.min(3.8, ez.d * 0.8));
      } else if (ez.stairDir === 'north') {
        const sz = ez.z - ez.d / 2 - (steps - s) * 0.75 + 0.35;
        addPlatform(`elev_${idx}_s_${s}`, ez.x, sz, Math.min(3.8, ez.w * 0.8), h, 0.78);
      } else {
        const sz = ez.z + ez.d / 2 + (steps - s) * 0.75 - 0.35;
        addPlatform(`elev_${idx}_s_${s}`, ez.x, sz, Math.min(3.8, ez.w * 0.8), h, 0.78);
      }
    }
  });

  // Buy-Phase Translucent Energy Barriers (VALORANT Spawn Barrier with Emitter Rails)
  const barrierMat = new THREE.MeshBasicMaterial({
    color: 0x38bdf8,
    transparent: true,
    opacity: 0.28,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const barrierEdgeMat = new THREE.MeshBasicMaterial({
    color: 0x7dd3fc,
    transparent: true,
    opacity: 0.78,
  });
  const barrierBaseMat = new THREE.MeshStandardMaterial({
    color: 0x0f172a,
    metalness: 0.75,
    roughness: 0.3,
  });
  def.barriers.forEach((b) => {
    const h = 4.8;
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(b.w, h, b.d), barrierMat);
    mesh.position.set(b.x, h / 2, b.z);

    // Glowing bottom emitter rail, mid laser line & top emitter crown
    const bottomRail = new THREE.Mesh(
      new THREE.BoxGeometry(b.w + 0.06, 0.14, b.d + 0.06),
      barrierEdgeMat
    );
    bottomRail.position.set(0, -h / 2 + 0.08, 0);
    const midLine = new THREE.Mesh(
      new THREE.BoxGeometry(b.w + 0.02, 0.05, b.d + 0.02),
      barrierEdgeMat
    );
    midLine.position.set(0, -h * 0.12, 0);
    const topRail = new THREE.Mesh(
      new THREE.BoxGeometry(b.w + 0.04, 0.1, b.d + 0.04),
      barrierEdgeMat
    );
    topRail.position.set(0, h / 2 - 0.06, 0);
    const baseEmitter = new THREE.Mesh(
      new THREE.BoxGeometry(b.w + 0.12, 0.08, b.d + 0.12),
      barrierBaseMat
    );
    baseEmitter.position.set(0, -h / 2 + 0.04, 0);
    mesh.add(bottomRail, midLine, topRail, baseEmitter);

    group.add(mesh);
    barrierColliders.push({
      id: b.id,
      minX: b.x - b.w / 2,
      maxX: b.x + b.w / 2,
      minY: 0,
      maxY: h,
      minZ: b.z - b.d / 2,
      maxZ: b.z + b.d / 2,
      isBarrier: true,
      mesh,
    });
  });

  // Optional Landmark Tree
  if (def.hasTreeMarker) {
    const trunkMat = new THREE.MeshStandardMaterial({ color: 0x5c4033, roughness: 0.9 });
    const leafMat = new THREE.MeshStandardMaterial({
      color: mapId === 'sunset' ? 0xea580c : 0x2d6a4f,
      roughness: 0.82,
    });
    const tree = new THREE.Group();
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.28, 1.8, 8), trunkMat);
    trunk.position.y = 0.9;
    const cone1 = new THREE.Mesh(new THREE.ConeGeometry(1.15, 3.2, 8), leafMat);
    cone1.position.y = 2.8;
    const cone2 = new THREE.Mesh(new THREE.ConeGeometry(0.85, 2.2, 8), leafMat);
    cone2.position.y = 3.8;
    tree.add(trunk, cone1, cone2);
    tree.position.set(def.hasTreeMarker.x, 0, def.hasTreeMarker.z);
    group.add(tree);
    staticColliders.push({
      id: 'garden_tree',
      minX: def.hasTreeMarker.x - 0.35,
      maxX: def.hasTreeMarker.x + 0.35,
      minY: 0,
      maxY: 2.2,
      minZ: def.hasTreeMarker.z - 0.35,
      maxZ: def.hasTreeMarker.z + 0.35,
    });
  }

  // 6. Map-Specific Iconic VALORANT 3D Landmarks
  addMapSpecificLandmarks(def, group, theme.accentHex, theme.trimHex);

  // 7. Batched 3D Architectural Dressing (pilasters, framed windows, roofs, crate steel frames, 360° skyline)
  const dressing = buildArchitectural3DDressing(
    worldBoxes,
    mapId,
    biomeMats,
    isSoftwareGl,
    {
      minX: MAP_BOUNDS.minX,
      maxX: MAP_BOUNDS.maxX,
      minZ: MAP_BOUNDS.minZ,
      maxZ: MAP_BOUNDS.maxZ,
      floorY: 0,
    }
  );
  group.add(dressing);

  // 7.5 AimPro Crisp Block Silhouette Edges around walls, crates & platforms
  const blockEdges = !isSoftwareGl
    ? buildAimProBlockEdges(group, { colorHex: 0x0d1116, opacity: 0.5, thresholdAngle: 22 })
    : null;
  if (blockEdges) {
    group.add(blockEdges.group);
  }

  // 7.6 Toggleable AimPro 3D Tactical Visual Guides (Cyan head-level wall guide + 1m/4m ground grid)
  const tacticalGuides = buildTacticalVisualGuides3D(worldBoxes, {
    minX: MAP_BOUNDS.minX,
    maxX: MAP_BOUNDS.maxX,
    minZ: MAP_BOUNDS.minZ,
    maxZ: MAP_BOUNDS.maxZ,
    floorY: 0,
  });
  group.add(tacticalGuides.group);

  // 8. Distant Horizon Foliage & Atmospheric 3D Sky Dome
  addThemedSkylineProps(group, theme.propTheme, theme.skylineHex, theme.accentHex);
  const skyDome = createAtmosphericSkyDome(mapId, 215);
  if (skyDome) {
    group.add(skyDome);
  }

  const attackerSpawns = def.attackerSpawns.map((s) => new THREE.Vector3(s.x, s.y, s.z));
  const defenderSpawns = def.defenderSpawns.map((s) => new THREE.Vector3(s.x, s.y, s.z));
  const deathmatchSpawns = def.deathmatchSpawns.map((s) => new THREE.Vector3(s.x, s.y, s.z));

  const calloutAt = (x: number, z: number): string => {
    for (const s of def.sites) {
      if (Math.hypot(x - s.x, z - s.z) <= s.radius) {
        return s.name;
      }
    }
    let best = def.nameJa;
    let bestDist = 14;
    for (const c of def.callouts) {
      const d = Math.hypot(x - c.x, z - c.z);
      if (d < bestDist) {
        bestDist = d;
        best = c.labelJa;
      }
    }
    return best;
  };

  // Freeze & spatially batch static map geometry (skip dynamic barriers, guides, edges & skyDome)
  const barrierMeshSet = new Set<THREE.Object3D>();
  barrierColliders.forEach((b) => {
    if (b.mesh) {
      b.mesh.traverse((child) => barrierMeshSet.add(child));
    }
  });
  const skipMergeSet = new Set<THREE.Object3D>(barrierMeshSet);
  const markSkipSubtree = (rootObj: THREE.Object3D | null | undefined) => {
    if (!rootObj) return;
    rootObj.traverse((child) => skipMergeSet.add(child));
  };
  markSkipSubtree(tacticalGuides.group);
  markSkipSubtree(blockEdges?.group);
  markSkipSubtree(skyDome);

  group.updateMatrixWorld(true);
  mergeStaticMapMeshesSpatially(group, raycastMeshes, skipMergeSet);

  group.updateMatrixWorld(true);
  group.traverse((obj) => {
    if (obj !== group && !barrierMeshSet.has(obj)) {
      obj.matrixAutoUpdate = false;
      obj.updateMatrix();
    }
  });

  // Mount interactive yellow ropes, Fracture ziplines & teleporter portals AFTER static freeze so doors/portals animate
  const ropes = getProceduralMapRopes(def.id);
  const traversalVisuals = buildMapTraversalVisuals(ropes, teleporters, isSoftwareGl);
  group.add(traversalVisuals.group);

  return {
    mapId: def.id,
    definition: def,
    group,
    staticColliders,
    barrierColliders,
    raycastMeshes,
    sites: def.sites,
    waypoints: def.waypoints,
    teleporters,
    ropes,
    traversalVisuals,
    chasmZones: chasms,
    attackerSpawns,
    defenderSpawns,
    deathmatchSpawns,
    calloutAt,
    setVisualGuides: (headLevelGuideLines: boolean, groundGridOverlay: boolean) => {
      tacticalGuides.setVisibility(headLevelGuideLines, groundGridOverlay);
    },
    dispose: () => {
      traversalVisuals.dispose();
      tacticalGuides.dispose();
      blockEdges?.dispose();
      biomeMats.dispose();
      disposeThreeGroup(group);
    },
  };
}

function addMapSpecificLandmarks(
  def: MapDefinition,
  group: THREE.Group,
  accentHex: number,
  trimHex: number
) {
  const stoneMat = new THREE.MeshStandardMaterial({ color: def.theme.wallHex, roughness: 0.78 });
  const darkMetalMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.4, metalness: 0.72 });
  const accentGlowMat = new THREE.MeshStandardMaterial({
    color: accentHex,
    emissive: accentHex,
    emissiveIntensity: 0.75,
    roughness: 0.28,
  });
  const trimMat = new THREE.MeshStandardMaterial({ color: trimHex, roughness: 0.48, metalness: 0.25 });

  if (def.id === 'ascent') {
    // Venetian Mid Market Archway & Suspended Canal Gondola Lanterns
    const archLeft = new THREE.Mesh(new THREE.BoxGeometry(0.8, 5.2, 1.0), stoneMat);
    archLeft.position.set(-4.5, 2.6, -12.0);
    const archRight = new THREE.Mesh(new THREE.BoxGeometry(0.8, 5.2, 1.0), stoneMat);
    archRight.position.set(4.5, 2.6, -12.0);
    const archTop = new THREE.Mesh(new THREE.BoxGeometry(9.8, 1.2, 1.1), trimMat);
    archTop.position.set(0, 5.4, -12.0);
    group.add(archLeft, archRight, archTop);
  } else if (def.id === 'bind') {
    // Moroccan Brass Spire above Mid Market + Overhead Cloth Canopies
    const awningA = new THREE.Mesh(new THREE.PlaneGeometry(10, 4), new THREE.MeshStandardMaterial({
      color: 0xd97706, side: THREE.DoubleSide, roughness: 0.9,
    }));
    awningA.rotation.x = Math.PI / 2 - 0.14;
    awningA.position.set(-24.5, 4.6, 5.0);
    const awningB = awningA.clone();
    awningB.position.set(24.5, 4.6, 5.0);
    group.add(awningA, awningB);
  } else if (def.id === 'haven' || def.id === 'lotus') {
    // Pagoda / Temple Overhead Carved Beam Gate across Mid
    const pillarL = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.38, 5.2, 10), trimMat);
    pillarL.position.set(-4.2, 2.6, -11.0);
    const pillarR = pillarL.clone();
    pillarR.position.set(4.2, 2.6, -11.0);
    const crossBeam = new THREE.Mesh(new THREE.BoxGeometry(10.6, 0.7, 0.8), darkMetalMat);
    crossBeam.position.set(0, 5.3, -11.0);
    group.add(pillarL, pillarR, crossBeam);

    if (def.id === 'lotus') {
      // C-Site Cascading Waterfall Panel
      const waterMat = new THREE.MeshStandardMaterial({
        color: 0x38bdf8,
        emissive: 0x0284c7,
        emissiveIntensity: 0.45,
        transparent: true,
        opacity: 0.78,
      });
      const falls = new THREE.Mesh(new THREE.BoxGeometry(5.6, 5.2, 0.28), waterMat);
      falls.position.set(27.0, 2.6, -32.2);
      group.add(falls);
    }
  } else if (def.id === 'split') {
    // Tokyo Glowing Vertical Kanji Neon Billboards
    const neonColors = [0xff4655, 0x38bdf8, 0xc084fc];
    [-25, 0, 25].forEach((nx, i) => {
      const sign = new THREE.Mesh(
        new THREE.BoxGeometry(2.6, 4.2, 0.24),
        new THREE.MeshStandardMaterial({
          color: neonColors[i],
          emissive: neonColors[i],
          emissiveIntensity: 0.8,
        })
      );
      sign.position.set(nx, 6.2, -32.2);
      group.add(sign);
    });
  } else if (def.id === 'icebox') {
    // Arctic Yellow Harbor Crane Boom Overhead & Suspended Boiler Pipe
    const craneMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.45, metalness: 0.45 });
    const craneTower = new THREE.Mesh(new THREE.BoxGeometry(1.4, 14, 1.4), craneMat);
    craneTower.position.set(36.0, 7.0, -18.0);
    const craneBoom = new THREE.Mesh(new THREE.BoxGeometry(16, 1.1, 1.1), craneMat);
    craneBoom.position.set(29.0, 12.6, -15.0);
    craneBoom.rotation.y = 0.35;
    const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.45, 22, 12), darkMetalMat);
    pipe.rotation.z = Math.PI / 2;
    pipe.position.set(0, 5.8, -6.0);
    group.add(craneTower, craneBoom, pipe);
  } else if (def.id === 'breeze') {
    // Stepped Pyramid Caps on Site A Pyramids
    [-22.0, -30.0].forEach((px) => {
      const pyrTip = new THREE.Mesh(
        new THREE.ConeGeometry(2.2, 2.2, 4),
        new THREE.MeshStandardMaterial({ color: 0xd4a373, roughness: 0.78 })
      );
      pyrTip.position.set(px, 6.4, -5.8);
      pyrTip.rotation.y = Math.PI / 4;
      group.add(pyrTip);
    });
  } else if (def.id === 'fracture') {
    // Kingdom Dish Radome at A Drop + Overhead Zipline Cables Spanning Both Canyon Gorges
    const dish = new THREE.Mesh(
      new THREE.CylinderGeometry(3.4, 0.8, 1.8, 18, 1, true),
      new THREE.MeshStandardMaterial({ color: 0xe2e8f0, side: THREE.DoubleSide, roughness: 0.4 })
    );
    dish.position.set(-24.5, 6.2, -12.0);
    dish.rotation.x = 0.45;
    group.add(dish);

    [-17.5, 17.5].forEach((gz) => {
      const zipRail = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 28, 8), accentGlowMat);
      zipRail.rotation.z = Math.PI / 2;
      zipRail.position.set(0, 4.4, gz);
      group.add(zipRail);
    });
  } else if (def.id === 'pearl') {
    // Underwater Geo-Dome Overhead Rib Arches
    [-16, 0, 16].forEach((az) => {
      const rib = new THREE.Mesh(
        new THREE.TorusGeometry(32, 0.35, 8, 36, Math.PI),
        new THREE.MeshStandardMaterial({ color: 0x0284c7, emissive: 0x0369a1, emissiveIntensity: 0.4 })
      );
      rib.position.set(0, 0, az);
      group.add(rib);
    });
  } else if (def.id === 'abyss') {
    // Glowing Radianite Void Crystals + Steel Bridge Suspension Trusses
    [-35.0, 35.0].forEach((cx) => {
      const crystal = new THREE.Mesh(new THREE.OctahedronGeometry(1.4, 0), accentGlowMat);
      crystal.position.set(cx, 2.2, -5.5);
      crystal.scale.set(0.8, 2.0, 0.8);
      group.add(crystal);
    });
  } else if (def.id === 'corrode') {
    // Medieval Castle Battlement Merlons & Glowing Salt Crystals
    for (let x = -18; x <= 18; x += 6) {
      const merlon = new THREE.Mesh(new THREE.BoxGeometry(1.6, 1.4, 1.1), stoneMat);
      merlon.position.set(x, 6.5, -32.0);
      group.add(merlon);
    }
    const saltCrystal = new THREE.Mesh(new THREE.OctahedronGeometry(1.1, 0), accentGlowMat);
    saltCrystal.position.set(0, 6.2, -3.0);
    saltCrystal.scale.set(0.7, 1.6, 0.7);
    group.add(saltCrystal);
  } else if (def.id === 'summit') {
    // Helipad 'H' Circle on A Overlook + Radar Dish on Mid Bastion
    const heliRing = new THREE.Mesh(
      new THREE.RingGeometry(2.4, 2.8, 24),
      new THREE.MeshStandardMaterial({ color: 0xfacc15, side: THREE.DoubleSide })
    );
    heliRing.rotation.x = -Math.PI / 2;
    heliRing.position.set(-24.0, 1.44, -15.5);
    const radarMast = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.24, 3.0, 10), darkMetalMat);
    radarMast.position.set(0, 6.9, -1.5);
    const radarCup = new THREE.Mesh(new THREE.SphereGeometry(1.3, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.45), accentGlowMat);
    radarCup.position.set(0, 8.2, -1.5);
    radarCup.rotation.x = Math.PI * 0.72;
    group.add(heliRing, radarMast, radarCup);
  } else if (def.id === 'sunset') {
    // LA Dusk Overhead String Bulb Garland + Neon Bistro Frame
    const beam = new THREE.Mesh(new THREE.BoxGeometry(24, 0.25, 0.25), darkMetalMat);
    beam.position.set(0, 5.4, 1.0);
    group.add(beam);
    for (let bx = -10; bx <= 10; bx += 4) {
      const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.22, 8, 6), accentGlowMat);
      bulb.position.set(bx, 5.15, 1.0);
      group.add(bulb);
    }
  }

  // Mount real 3D Sandbag barricades & Geodome props from Google Drive Building DAE Pack (P2 decorative)
  if (typeof window !== 'undefined') {
    loadWeaponVmesh('sandbag_prop', AssetPriority.NORMAL).then((sbGeo) => {
      if (!sbGeo || group.userData.disposed) return;
      const sbMat = new THREE.MeshStandardMaterial({
        color: 0x8b7355,
        roughness: 0.86,
        metalness: 0.06,
      });
      for (const site of def.sites) {
        const sb = new THREE.Mesh(sbGeo, sbMat);
        sb.position.set(site.x + 2.8, 0.42, site.z - 2.4);
        sb.castShadow = true;
        sb.receiveShadow = true;
        sb.matrixAutoUpdate = false;
        sb.updateMatrix();
        group.add(sb);
      }
    });

    if (def.id === 'fracture' || def.id === 'breeze' || def.id === 'pearl' || def.id === 'summit') {
      loadWeaponVmesh('dome_prop', AssetPriority.NORMAL).then((domeGeo) => {
        if (!domeGeo || group.userData.disposed) return;
        const domeMesh = new THREE.Mesh(domeGeo, darkMetalMat);
        domeMesh.position.set(-34, 8.5, -28);
        domeMesh.scale.set(2.2, 2.2, 2.2);
        domeMesh.matrixAutoUpdate = false;
        domeMesh.updateMatrix();
        group.add(domeMesh);
      });
    }
  }
}

function addThemedSkylineProps(
  group: THREE.Group,
  propTheme: MapPropTheme,
  _skylineHex: number,
  _accentHex: number
) {
  // Architectural skyline towers & mountain peaks are now rendered via instanced PBR buildArchitectural3DDressing.
  // Keep perimeter biome trees for lush Mediterranean / Tropical / Jungle silhouettes.
  if (propTheme === 'tropical' || propTheme === 'jungle' || propTheme === 'venetian') {
    const trunkMat = new THREE.MeshStandardMaterial({ color: 0x5c4033, roughness: 0.9 });
    const leafMat = new THREE.MeshStandardMaterial({
      color: propTheme === 'tropical' ? 0x16a34a : 0x2d6a4f,
      roughness: 0.82,
    });
    const outerTrees: [number, number][] = [
      [-45, -24],
      [-45, 6],
      [45, -22],
      [45, 10],
      [-24, -44],
      [24, -44],
      [-24, 44],
      [24, 44],
    ];
    outerTrees.forEach(([tx, tz]) => {
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.38, 3.0, 7), trunkMat);
      trunk.position.set(tx, 1.5, tz);
      const canopy = new THREE.Mesh(new THREE.ConeGeometry(1.9, 5.2, 7), leafMat);
      canopy.position.set(tx, 4.8, tz);
      group.add(trunk, canopy);
    });
  }
}

const PROCEDURAL_MERGE_CELL_M = 28;
const PROCEDURAL_MERGE_MAX_VERTS = 50000;

function mergeStaticMapMeshesSpatially(
  rootGroup: THREE.Group,
  raycastMeshes: THREE.Object3D[],
  skipSet: Set<THREE.Object3D>
): void {
  const raycastSet = new Set<THREE.Object3D>(raycastMeshes);
  const candidates: THREE.Mesh[] = [];

  rootGroup.traverse((obj) => {
    if (skipSet.has(obj)) return;
    if (!(obj instanceof THREE.Mesh)) return;
    if (obj instanceof THREE.InstancedMesh || (obj as THREE.SkinnedMesh).isSkinnedMesh) return;
    if (Array.isArray(obj.material) || !obj.material) return;
    const geo = obj.geometry;
    if (!geo || !geo.attributes?.position || !geo.attributes?.normal) return;
    if (geo.morphAttributes && Object.keys(geo.morphAttributes).length > 0) return;
    candidates.push(obj);
  });

  if (candidates.length < 2) return;

  interface Bucket {
    material: THREE.Material;
    isRaycast: boolean;
    castShadow: boolean;
    receiveShadow: boolean;
    surf: unknown;
    isCollidable: unknown;
    hasUv: boolean;
    meshes: THREE.Mesh[];
  }

  const buckets = new Map<string, Bucket>();
  const tmpBox = new THREE.Box3();
  const tmpCenter = new THREE.Vector3();

  for (const mesh of candidates) {
    const geo = mesh.geometry;
    if (!geo.boundingBox) geo.computeBoundingBox();
    if (!geo.boundingBox || geo.boundingBox.isEmpty()) continue;

    tmpBox.copy(geo.boundingBox).applyMatrix4(mesh.matrixWorld);
    tmpBox.getCenter(tmpCenter);

    const cx = Math.floor(tmpCenter.x / PROCEDURAL_MERGE_CELL_M);
    const cz = Math.floor(tmpCenter.z / PROCEDURAL_MERGE_CELL_M);
    const mat = mesh.material as THREE.Material;
    const isRaycast = raycastSet.has(mesh);
    const hasUv = Boolean(geo.attributes.uv);
    const surf = mesh.userData.surf;
    const isCollidable = mesh.userData.__isCollidable;

    const key = `${mat.uuid}|${isRaycast ? 1 : 0}|${mesh.castShadow ? 1 : 0}|${
      mesh.receiveShadow ? 1 : 0
    }|${String(surf ?? '')}|${String(isCollidable ?? '')}|${hasUv ? 1 : 0}|${cx},${cz}`;

    let bucket = buckets.get(key);
    if (!bucket) {
      bucket = {
        material: mat,
        isRaycast,
        castShadow: mesh.castShadow,
        receiveShadow: mesh.receiveShadow,
        surf,
        isCollidable,
        hasUv,
        meshes: [],
      };
      buckets.set(key, bucket);
    }
    bucket.meshes.push(mesh);
  }

  const removedRaycast = new Set<THREE.Object3D>();
  const addedRaycast: THREE.Object3D[] = [];

  const bakeForMerge = (mesh: THREE.Mesh, keepUv: boolean): THREE.BufferGeometry | null => {
    const src = mesh.geometry;
    const base = src.index ? src.toNonIndexed() : src.clone();
    const kept = keepUv ? ['position', 'normal', 'uv'] : ['position', 'normal'];

    for (const attrName of Object.keys(base.attributes)) {
      if (!kept.includes(attrName)) {
        base.deleteAttribute(attrName);
      }
    }
    if (!base.attributes.position || !base.attributes.normal) {
      base.dispose();
      return null;
    }
    if (keepUv && !base.attributes.uv) {
      base.dispose();
      return null;
    }

    // De-interleave any interleaved buffer attributes before baking
    for (const attrName of kept) {
      const attr = base.attributes[attrName];
      if (attr && (attr as THREE.InterleavedBufferAttribute).isInterleavedBufferAttribute) {
        const count = attr.count;
        const itemSize = attr.itemSize;
        const arr = new Float32Array(count * itemSize);
        for (let i = 0; i < count; i++) {
          arr[i * itemSize] = attr.getX(i);
          if (itemSize > 1) arr[i * itemSize + 1] = attr.getY(i);
          if (itemSize > 2) arr[i * itemSize + 2] = attr.getZ(i);
          if (itemSize > 3) arr[i * itemSize + 3] = attr.getW(i);
        }
        base.setAttribute(attrName, new THREE.BufferAttribute(arr, itemSize));
      }
    }

    base.applyMatrix4(mesh.matrixWorld);

    // Flip triangle winding if negative scale mirror transform is present
    if (mesh.matrixWorld.determinant() < 0) {
      for (const attrName of kept) {
        const attr = base.attributes[attrName] as THREE.BufferAttribute;
        if (!attr) continue;
        const arr = attr.array as Float32Array;
        const itemSize = attr.itemSize;
        const triCount = Math.floor(attr.count / 3);
        for (let t = 0; t < triCount; t++) {
          const i1 = (t * 3 + 1) * itemSize;
          const i2 = (t * 3 + 2) * itemSize;
          for (let k = 0; k < itemSize; k++) {
            const tmp = arr[i1 + k];
            arr[i1 + k] = arr[i2 + k];
            arr[i2 + k] = tmp;
          }
        }
        attr.needsUpdate = true;
      }
    }

    return base;
  };

  for (const bucket of buckets.values()) {
    if (bucket.meshes.length < 2) continue;

    let chunkGeos: THREE.BufferGeometry[] = [];
    let chunkMeshes: THREE.Mesh[] = [];
    let chunkVerts = 0;

    const flushChunk = () => {
      if (chunkGeos.length < 2) {
        for (const g of chunkGeos) g.dispose();
        chunkGeos = [];
        chunkMeshes = [];
        chunkVerts = 0;
        return;
      }
      const mergedGeo = mergeGeometries(chunkGeos, false);
      for (const g of chunkGeos) g.dispose();

      if (mergedGeo) {
        mergedGeo.computeBoundingBox();
        mergedGeo.computeBoundingSphere();
        const mergedMesh = new THREE.Mesh(mergedGeo, bucket.material);
        mergedMesh.name = 'static_map_merged_chunk';
        mergedMesh.castShadow = bucket.castShadow;
        mergedMesh.receiveShadow = bucket.receiveShadow;
        mergedMesh.frustumCulled = true;
        mergedMesh.userData.isMergedStaticChunk = true;
        if (bucket.surf !== undefined) mergedMesh.userData.surf = bucket.surf;
        if (bucket.isCollidable !== undefined) {
          mergedMesh.userData.__isCollidable = bucket.isCollidable;
        }
        rootGroup.add(mergedMesh);

        for (const srcMesh of chunkMeshes) {
          srcMesh.parent?.remove(srcMesh);
          if (srcMesh.geometry && !srcMesh.geometry.userData?.sharedVmesh) {
            srcMesh.geometry.dispose();
          }
          if (bucket.isRaycast) removedRaycast.add(srcMesh);
        }
        if (bucket.isRaycast) addedRaycast.push(mergedMesh);
      }

      chunkGeos = [];
      chunkMeshes = [];
      chunkVerts = 0;
    };

    for (const mesh of bucket.meshes) {
      const baked = bakeForMerge(mesh, bucket.hasUv);
      if (!baked) continue;
      const vCount = baked.attributes.position.count;
      if (chunkGeos.length > 0 && chunkVerts + vCount > PROCEDURAL_MERGE_MAX_VERTS) {
        flushChunk();
      }
      chunkGeos.push(baked);
      chunkMeshes.push(mesh);
      chunkVerts += vCount;
    }
    flushChunk();
  }

  if (removedRaycast.size > 0) {
    let writeIdx = 0;
    for (let i = 0; i < raycastMeshes.length; i++) {
      if (!removedRaycast.has(raycastMeshes[i])) {
        raycastMeshes[writeIdx++] = raycastMeshes[i];
      }
    }
    raycastMeshes.length = writeIdx;
    for (const m of addedRaycast) {
      raycastMeshes.push(m);
    }
  }
}

