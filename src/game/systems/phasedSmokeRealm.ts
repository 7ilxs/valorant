import * as THREE from 'three';

export type PhasedSmokeAgent = 'omen' | 'harbor';

export interface Vec3Like {
  x: number;
  y: number;
  z: number;
}

const _tmpEuler = new THREE.Euler(0, 0, 0, 'YXZ');
const _tmpLookDir = new THREE.Vector3();
const _tmpBoxSize = new THREE.Vector3();

/**
 * Computes the phased smoke-realm camera position that tracks directly behind
 * the 3D smoke marker along the player's look vector, completely independent
 * of the player's standing position.
 *
 * When `camera.quaternion` is oriented by `(pitch, yaw)` in `'YXZ'` order,
 * the smoke marker remains locked at the center of the screen at `followBackDist` meters.
 */
export function computePhasedSmokeCameraPosition(
  markerPos: Vec3Like,
  yaw: number,
  pitch: number,
  followBackDist: number = 11.5,
  out: THREE.Vector3 = new THREE.Vector3()
): THREE.Vector3 {
  _tmpEuler.set(pitch, yaw, 0, 'YXZ');
  _tmpLookDir.set(0, 0, -1).applyEuler(_tmpEuler).normalize();
  const camX = markerPos.x - _tmpLookDir.x * followBackDist;
  const camY = Math.max(markerPos.y - 3.5, markerPos.y - _tmpLookDir.y * followBackDist);
  const camZ = markerPos.z - _tmpLookDir.z * followBackDist;
  return out.set(camX, camY, camZ);
}

/**
 * Builds a composite 3-part 3D smoke placement preview marker (translucent volume sphere,
 * crisp wireframe shell + equator ring, and vertical floor-drop alignment guide).
 */
export function buildSmokePlacementMarker(
  radius: number,
  agent: PhasedSmokeAgent
): THREE.Group {
  const group = new THREE.Group();
  group.name = `smoke3d_marker_${agent}`;

  const primaryHex = agent === 'omen' ? 0x818cf8 : 0x2dd4bf;
  const coreHex = agent === 'omen' ? 0x4f46e5 : 0x0d9488;
  const accentHex = agent === 'omen' ? 0xc7d2fe : 0x99f6e4;

  // 1. Primary translucent smoke volume preview
  const coreSphere = new THREE.Mesh(
    new THREE.SphereGeometry(radius, 24, 18),
    new THREE.MeshBasicMaterial({
      color: coreHex,
      transparent: true,
      opacity: 0.24,
      depthWrite: false,
      side: THREE.DoubleSide,
      fog: false,
    })
  );
  coreSphere.renderOrder = 20;
  group.add(coreSphere);

  // 2. Crisp wireframe latitude/longitude boundary + bright horizontal equator ring
  const wireShell = new THREE.Mesh(
    new THREE.SphereGeometry(radius * 1.008, 16, 12),
    new THREE.MeshBasicMaterial({
      color: primaryHex,
      wireframe: true,
      transparent: true,
      opacity: 0.62,
      depthWrite: false,
      fog: false,
    })
  );
  wireShell.renderOrder = 21;
  group.add(wireShell);

  const equatorRing = new THREE.Mesh(
    new THREE.TorusGeometry(radius, 0.065, 8, 48),
    new THREE.MeshBasicMaterial({
      color: accentHex,
      transparent: true,
      opacity: 0.9,
      depthWrite: false,
      fog: false,
    })
  );
  equatorRing.rotation.x = Math.PI / 2;
  equatorRing.renderOrder = 22;
  group.add(equatorRing);

  // 3. Floor alignment plumb line + ground footprint ring
  const plumbLine = new THREE.Mesh(
    new THREE.CylinderGeometry(0.045, 0.045, 1.55, 8),
    new THREE.MeshBasicMaterial({
      color: accentHex,
      transparent: true,
      opacity: 0.8,
      depthWrite: false,
      fog: false,
    })
  );
  plumbLine.position.y = -0.75;
  plumbLine.renderOrder = 22;
  group.add(plumbLine);

  const groundRing = new THREE.Mesh(
    new THREE.RingGeometry(Math.max(0.4, radius * 0.28), Math.max(0.6, radius * 0.34), 32),
    new THREE.MeshBasicMaterial({
      color: accentHex,
      transparent: true,
      opacity: 0.85,
      side: THREE.DoubleSide,
      depthWrite: false,
      fog: false,
    })
  );
  groundRing.rotation.x = -Math.PI / 2;
  groundRing.position.y = -1.42;
  groundRing.renderOrder = 22;
  group.add(groundRing);

  return group;
}

interface SavedMeshVisual {
  material: THREE.Material | THREE.Material[];
  castShadow: boolean;
  receiveShadow: boolean;
}

interface RealmPalette {
  bg: THREE.Color;
  fog: THREE.FogExp2;
  wallMat: THREE.MeshLambertMaterial;
  floorMat: THREE.MeshLambertMaterial;
}

function isSkyLikeMesh(obj: THREE.Object3D): boolean {
  const n = obj.name || '';
  return /sky|cloud|dome|sun|horizon/i.test(n);
}

function isFloorLikeMesh(mesh: THREE.Mesh): boolean {
  const n = mesh.name || '';
  if (/floor|ground|terrain|road|tile|pave|slab/i.test(n)) return true;
  if (/wall|pillar|crate|box|building|arch|door|cover|roof/i.test(n)) return false;

  const geo = mesh.geometry;
  if (!geo) return false;
  if (!geo.boundingBox) {
    geo.computeBoundingBox();
  }
  if (!geo.boundingBox) return false;
  geo.boundingBox.getSize(_tmpBoxSize);
  const worldY = _tmpBoxSize.y * Math.abs(mesh.scale.y);
  const worldSpan = Math.max(
    _tmpBoxSize.x * Math.abs(mesh.scale.x),
    _tmpBoxSize.z * Math.abs(mesh.scale.z)
  );
  return worldY > 0 && worldY <= 0.65 && worldSpan >= 3.0;
}

/**
 * Transforms the active map root into an untextured, translucent architectural
 * silhouette space (Shadow Realm for Omen, Abyssal Water Realm for Harbor),
 * and cleanly restores every original material, shadow flag, sky, fog, and
 * environment map on exit.
 */
export class PhasedSmokeRealmController {
  private active = false;
  private activeAgent: PhasedSmokeAgent | null = null;
  private activeMapRoot: THREE.Object3D | null = null;

  private savedMeshVisuals = new Map<THREE.Mesh, SavedMeshVisual>();
  private savedSkyVisibility = new Map<THREE.Object3D, boolean>();
  private savedBackground: THREE.Color | THREE.Texture | THREE.CubeTexture | null = null;
  private savedFog: THREE.Fog | THREE.FogExp2 | null = null;
  private savedEnvironment: THREE.Texture | null = null;

  private palettes: Record<PhasedSmokeAgent, RealmPalette>;

  constructor() {
    this.palettes = {
      omen: this.createPalette({
        bgHex: 0x05040f,
        fogHex: 0x09071c,
        wallColor: 0x43388f,
        wallEmissive: 0x1e194f,
        floorColor: 0x221d52,
        floorEmissive: 0x110e30,
      }),
      harbor: this.createPalette({
        bgHex: 0x030e16,
        fogHex: 0x051a26,
        wallColor: 0x1d6c87,
        wallEmissive: 0x0c3447,
        floorColor: 0x0f3b4f,
        floorEmissive: 0x07212e,
      }),
    };
  }

  private createPalette(cfg: {
    bgHex: number;
    fogHex: number;
    wallColor: number;
    wallEmissive: number;
    floorColor: number;
    floorEmissive: number;
  }): RealmPalette {
    // Untextured (map: null), flat-shaded translucent silhouette materials
    // compatible with both THREE.Mesh and THREE.InstancedMesh.
    const wallMat = new THREE.MeshLambertMaterial({
      color: cfg.wallColor,
      emissive: cfg.wallEmissive,
      emissiveIntensity: 0.72,
      transparent: true,
      opacity: 0.3,
      depthWrite: false,
      side: THREE.DoubleSide,
      flatShading: true,
      vertexColors: false,
      fog: true,
    });
    const floorMat = new THREE.MeshLambertMaterial({
      color: cfg.floorColor,
      emissive: cfg.floorEmissive,
      emissiveIntensity: 0.58,
      transparent: true,
      opacity: 0.5,
      depthWrite: false,
      side: THREE.DoubleSide,
      flatShading: true,
      vertexColors: false,
      fog: true,
    });
    return {
      bg: new THREE.Color(cfg.bgHex),
      fog: new THREE.FogExp2(cfg.fogHex, 0.0052),
      wallMat,
      floorMat,
    };
  }

  public isActive(): boolean {
    return this.active;
  }

  public getActiveAgent(): PhasedSmokeAgent | null {
    return this.activeAgent;
  }

  public enter(
    scene: THREE.Scene,
    mapRoot: THREE.Object3D | null,
    agent: PhasedSmokeAgent
  ): void {
    if (this.active && this.activeAgent === agent && this.activeMapRoot === mapRoot) {
      return;
    }
    if (this.active) {
      this.exit(scene);
    }

    const palette = this.palettes[agent];
    this.savedBackground = scene.background;
    this.savedFog = scene.fog;
    this.savedEnvironment = scene.environment;

    scene.background = palette.bg;
    scene.fog = palette.fog;
    scene.environment = null;

    if (mapRoot) {
      mapRoot.traverse((obj) => {
        if (isSkyLikeMesh(obj)) {
          this.savedSkyVisibility.set(obj, obj.visible);
          obj.visible = false;
          return;
        }
        if (obj instanceof THREE.Mesh) {
          this.savedMeshVisuals.set(obj, {
            material: obj.material,
            castShadow: obj.castShadow,
            receiveShadow: obj.receiveShadow,
          });
          obj.material = isFloorLikeMesh(obj) ? palette.floorMat : palette.wallMat;
          obj.castShadow = false;
          obj.receiveShadow = false;
        }
      });
    }

    this.active = true;
    this.activeAgent = agent;
    this.activeMapRoot = mapRoot;
  }

  public exit(scene: THREE.Scene | null): void {
    if (!this.active) return;

    this.savedMeshVisuals.forEach((saved, mesh) => {
      mesh.material = saved.material;
      mesh.castShadow = saved.castShadow;
      mesh.receiveShadow = saved.receiveShadow;
    });
    this.savedMeshVisuals.clear();

    this.savedSkyVisibility.forEach((wasVisible, obj) => {
      obj.visible = wasVisible;
    });
    this.savedSkyVisibility.clear();

    if (scene) {
      scene.background = this.savedBackground;
      scene.fog = this.savedFog;
      scene.environment = this.savedEnvironment;
    }

    this.savedBackground = null;
    this.savedFog = null;
    this.savedEnvironment = null;
    this.active = false;
    this.activeAgent = null;
    this.activeMapRoot = null;
  }

  public dispose(scene?: THREE.Scene | null): void {
    this.exit(scene ?? null);
    for (const key of ['omen', 'harbor'] as const) {
      this.palettes[key].wallMat.dispose();
      this.palettes[key].floorMat.dispose();
    }
  }
}
