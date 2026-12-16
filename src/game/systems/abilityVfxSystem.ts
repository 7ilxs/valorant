import * as THREE from 'three';
import { buildProceduralKunaiMesh } from './jettBladeStormModel';

export type AbilityVfxCategory =
  | 'shock'
  | 'heal'
  | 'dash'
  | 'recon'
  | 'flash'
  | 'wall'
  | 'smoke'
  | 'ultimate';

export interface SkillBurstOptions {
  pos: THREE.Vector3;
  colorHex: number;
  secondaryHex?: number;
  category?: AbilityVfxCategory;
  radius?: number;
  durationSec?: number;
  dir?: THREE.Vector3;
}

export interface UltimateSpectacleOptions {
  pos: THREE.Vector3;
  colorHex: number;
  secondaryHex?: number;
  radius?: number;
  durationSec?: number;
  pillarHeight?: number;
  followPos?: () => THREE.Vector3 | null;
  isAlly?: boolean;
}

export interface EnergyBeamOptions {
  start: THREE.Vector3;
  end: THREE.Vector3;
  colorHex: number;
  secondaryHex?: number;
  isUltimate?: boolean;
  durationSec?: number;
  coreRadius?: number;
}

export interface ThrownKunaiOptions {
  start: THREE.Vector3;
  end: THREE.Vector3;
  colorHex?: number;
  secondaryHex?: number;
  hitWall?: boolean;
  hitActor?: boolean;
  isHeadshot?: boolean;
  isBurst?: boolean;
  flightSpeed?: number;
}

export const ABILITY_VFX_PRESETS: Record<
  AbilityVfxCategory,
  {
    defaultRadius: number;
    defaultDurationSec: number;
    pillarHeight: number;
    sparkCount: number;
    ringCount: number;
  }
> = {
  shock: { defaultRadius: 5.5, defaultDurationSec: 1.55, pillarHeight: 6.5, sparkCount: 14, ringCount: 3 },
  heal: { defaultRadius: 4.5, defaultDurationSec: 1.85, pillarHeight: 7.5, sparkCount: 12, ringCount: 3 },
  dash: { defaultRadius: 3.4, defaultDurationSec: 1.25, pillarHeight: 4.2, sparkCount: 10, ringCount: 2 },
  recon: { defaultRadius: 8.5, defaultDurationSec: 1.85, pillarHeight: 8.0, sparkCount: 10, ringCount: 3 },
  flash: { defaultRadius: 5.0, defaultDurationSec: 1.35, pillarHeight: 5.5, sparkCount: 14, ringCount: 2 },
  wall: { defaultRadius: 4.4, defaultDurationSec: 1.4, pillarHeight: 5.0, sparkCount: 10, ringCount: 2 },
  smoke: { defaultRadius: 4.6, defaultDurationSec: 1.35, pillarHeight: 4.8, sparkCount: 8, ringCount: 2 },
  ultimate: { defaultRadius: 9.2, defaultDurationSec: 4.8, pillarHeight: 34.0, sparkCount: 26, ringCount: 5 },
};

const _up = new THREE.Vector3(0, 1, 0);
const _negZ = new THREE.Vector3(0, 0, -1);
const _tmpDir = new THREE.Vector3();
const _tmpMid = new THREE.Vector3();
const _tmpQuat = new THREE.Quaternion();
const _tmpColor = new THREE.Color();
const _brightWhite = new THREE.Color(0xffffff);

interface SparkShard {
  mesh: THREE.Mesh;
  vx: number;
  vy: number;
  vz: number;
  spinX: number;
  spinY: number;
  gravity: number;
  baseScale: number;
}

interface RisingStreak {
  mesh: THREE.Mesh;
  angle: number;
  orbitRadius: number;
  orbitSpeed: number;
  riseSpeed: number;
  maxHeight: number;
  baseY: number;
}

interface ActiveBurstEffect {
  kind: 'skill' | 'ultimate';
  category: AbilityVfxCategory;
  root: THREE.Group;
  age: number;
  duration: number;
  radius: number;
  pillarHeight: number;
  coreMesh: THREE.Mesh;
  domeMesh: THREE.Mesh;
  groundRingPrimary: THREE.Mesh;
  groundRingSecondary: THREE.Mesh | null;
  aftershockRing: THREE.Mesh | null;
  pillarOuter: THREE.Mesh;
  pillarInner: THREE.Mesh | null;
  orbitalRings: Array<{ mesh: THREE.Mesh; spinX: number; spinY: number; spinZ: number; baseScale: number }>;
  mandalaGroup: THREE.Group | null;
  sparks: SparkShard[];
  risingStreaks: RisingStreak[];
  followPos?: () => THREE.Vector3 | null;
}

interface ActiveBeamEffect {
  root: THREE.Group;
  age: number;
  duration: number;
  isUltimate: boolean;
  coreMesh: THREE.Mesh;
  sheathMesh: THREE.Mesh;
  rings: Array<{ mesh: THREE.Mesh; baseScale: number; spin: number; phase: number }>;
}

interface ActiveThrownKunaiEffect {
  root: THREE.Group;
  age: number;
  flightDuration: number;
  trailDuration: number;
  totalDuration: number;
  start: THREE.Vector3;
  end: THREE.Vector3;
  hitWall: boolean;
  hitActor: boolean;
  kunaiPivot: THREE.Group;
  kunaiMesh: THREE.Group;
  kunaiAura: THREE.Mesh;
  trailCoreMesh: THREE.Mesh;
  trailSheathMesh: THREE.Mesh;
  launchRings: Array<{ mesh: THREE.Mesh; baseScale: number; maxScale: number; delay: number }>;
  impactGroup: THREE.Group;
  impactRing: THREE.Mesh;
  impactCore: THREE.Mesh;
  impactSparks: SparkShard[];
  impactTriggered: boolean;
}

interface DynamicLightSlot {
  light: THREE.PointLight;
  age: number;
  duration: number;
  peakIntensity: number;
}

function makeAdditiveMat(
  colorHex: number,
  opacity: number,
  side: THREE.Side = THREE.DoubleSide,
  wireframe = false
): THREE.MeshBasicMaterial {
  return new THREE.MeshBasicMaterial({
    color: colorHex,
    transparent: true,
    opacity,
    side,
    wireframe,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    fog: false,
  });
}

function brightenHex(colorHex: number, amount = 0.45): number {
  _tmpColor.setHex(colorHex).lerp(_brightWhite, amount);
  return _tmpColor.getHex();
}

function disposeHierarchy(obj: THREE.Object3D): void {
  obj.traverse((child) => {
    const mesh = child as THREE.Mesh;
    if (mesh.geometry) {
      mesh.geometry.dispose();
    }
    if (mesh.material) {
      const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      for (let i = 0; i < mats.length; i++) {
        mats[i].dispose();
      }
    }
  });
}

function setMeshOpacity(mesh: THREE.Mesh | null | undefined, opacity: number): void {
  if (!mesh) return;
  const mat = mesh.material as THREE.MeshBasicMaterial;
  if (mat && typeof mat.opacity === 'number') {
    mat.opacity = Math.max(0, Math.min(1, opacity));
  }
}

export class AbilityVfxManager {
  private readonly scene: THREE.Scene;
  private readonly isSoftwareGl: boolean;
  private readonly container: THREE.Group;
  private readonly bursts: ActiveBurstEffect[] = [];
  private readonly beams: ActiveBeamEffect[] = [];
  private readonly thrownKunais: ActiveThrownKunaiEffect[] = [];
  private readonly lights: DynamicLightSlot[] = [];
  private readonly maxBursts = 22;
  private readonly maxBeams = 14;
  private readonly maxThrownKunais = 24;
  private lightCursor = 0;

  constructor(scene: THREE.Scene, isSoftwareGl: boolean) {
    this.scene = scene;
    this.isSoftwareGl = isSoftwareGl;
    this.container = new THREE.Group();
    this.container.name = 'ability_vfx_container';
    this.scene.add(this.container);

    if (!this.isSoftwareGl) {
      for (let i = 0; i < 2; i++) {
        const light = new THREE.PointLight(0xffffff, 0, 22, 1.5);
        light.castShadow = false;
        this.container.add(light);
        this.lights.push({ light, age: 1, duration: 1, peakIntensity: 0 });
      }
    }
  }

  public getActiveCount(): { bursts: number; beams: number; thrownKunais: number } {
    return {
      bursts: this.bursts.length,
      beams: this.beams.length,
      thrownKunais: this.thrownKunais.length,
    };
  }

  public setVisible(visible: boolean): void {
    this.container.visible = visible;
  }

  private triggerFlashLight(
    pos: THREE.Vector3,
    colorHex: number,
    peakIntensity: number,
    distance: number,
    duration: number
  ): void {
    if (this.lights.length === 0) return;
    const slot = this.lights[this.lightCursor % this.lights.length];
    this.lightCursor++;
    slot.light.position.set(pos.x, pos.y + 1.2, pos.z);
    slot.light.color.setHex(colorHex);
    slot.light.distance = distance;
    slot.light.intensity = peakIntensity;
    slot.age = 0;
    slot.duration = duration;
    slot.peakIntensity = peakIntensity;
  }

  public spawnSkillBurst(opts: SkillBurstOptions): void {
    const category = opts.category ?? 'shock';
    const preset = ABILITY_VFX_PRESETS[category];
    const radius = Math.max(1.8, opts.radius ?? preset.defaultRadius);
    const duration = Math.max(0.85, opts.durationSec ?? preset.defaultDurationSec);
    const pillarHeight = preset.pillarHeight;
    const primaryHex = opts.colorHex;
    const secondaryHex = opts.secondaryHex ?? brightenHex(primaryHex, 0.5);
    const hotCoreHex = brightenHex(primaryHex, 0.78);

    if (this.bursts.length >= this.maxBursts) {
      const oldest = this.bursts.shift();
      if (oldest) {
        this.container.remove(oldest.root);
        disposeHierarchy(oldest.root);
      }
    }

    const root = new THREE.Group();
    root.position.copy(opts.pos);

    // 1. Bright energy flash core
    const coreMesh = new THREE.Mesh(
      new THREE.IcosahedronGeometry(0.55, 1),
      makeAdditiveMat(hotCoreHex, 0.95, THREE.FrontSide)
    );
    coreMesh.position.y = 0.55;
    coreMesh.renderOrder = 10;
    root.add(coreMesh);

    // 2. Expanding translucent energy shockwave dome
    const domeMesh = new THREE.Mesh(
      new THREE.SphereGeometry(1.0, 20, 14, 0, Math.PI * 2, 0, Math.PI * 0.62),
      makeAdditiveMat(primaryHex, category === 'recon' ? 0.34 : 0.44, THREE.DoubleSide)
    );
    domeMesh.position.y = 0.05;
    domeMesh.scale.setScalar(0.25);
    domeMesh.renderOrder = 9;
    root.add(domeMesh);

    // 3. Primary expanding ground shockwave ring
    const groundRingPrimary = new THREE.Mesh(
      new THREE.RingGeometry(0.72, 1.0, 36),
      makeAdditiveMat(hotCoreHex, 0.96, THREE.DoubleSide)
    );
    groundRingPrimary.rotation.x = -Math.PI / 2;
    groundRingPrimary.position.y = 0.08;
    groundRingPrimary.scale.setScalar(0.35);
    groundRingPrimary.renderOrder = 11;
    root.add(groundRingPrimary);

    // 4. Secondary crisp outer energy torus wave
    const groundRingSecondary = new THREE.Mesh(
      new THREE.TorusGeometry(0.92, 0.065, 8, 36),
      makeAdditiveMat(secondaryHex, 0.88, THREE.FrontSide)
    );
    groundRingSecondary.rotation.x = Math.PI / 2;
    groundRingSecondary.position.y = 0.24;
    groundRingSecondary.scale.setScalar(0.35);
    groundRingSecondary.renderOrder = 11;
    root.add(groundRingSecondary);

    // 5. Rising vertical energy column so effect reads clearly from across the site
    const pillarOuter = new THREE.Mesh(
      new THREE.CylinderGeometry(radius * 0.22, radius * 0.34, pillarHeight, 18, 1, true),
      makeAdditiveMat(primaryHex, 0.42, THREE.DoubleSide)
    );
    pillarOuter.position.y = pillarHeight * 0.5;
    pillarOuter.renderOrder = 8;
    root.add(pillarOuter);

    const pillarInner = new THREE.Mesh(
      new THREE.CylinderGeometry(radius * 0.08, radius * 0.14, pillarHeight * 1.08, 14, 1, true),
      makeAdditiveMat(hotCoreHex, 0.72, THREE.DoubleSide)
    );
    pillarInner.position.y = pillarHeight * 0.54;
    pillarInner.renderOrder = 9;
    root.add(pillarInner);

    // 6. Tilted orbiting kinetic rings for dynamic 3D silhouette
    const orbitalRings: ActiveBurstEffect['orbitalRings'] = [];
    for (let i = 0; i < Math.min(2, preset.ringCount); i++) {
      const rMesh = new THREE.Mesh(
        new THREE.TorusGeometry(radius * (0.34 + i * 0.14), 0.055, 8, 28),
        makeAdditiveMat(i === 0 ? secondaryHex : hotCoreHex, 0.78, THREE.FrontSide)
      );
      rMesh.position.y = 0.85 + i * 0.45;
      rMesh.rotation.set(i === 0 ? 0.55 : -0.65, i * 1.1, i === 0 ? 0.35 : -0.45);
      rMesh.renderOrder = 10;
      root.add(rMesh);
      orbitalRings.push({
        mesh: rMesh,
        spinX: (i === 0 ? 2.6 : -2.2),
        spinY: (i === 0 ? 4.2 : -3.6),
        spinZ: (i === 0 ? 1.8 : -2.4),
        baseScale: 0.45,
      });
    }

    // 7. Explosive outward/upward glowing spark shards
    const sparks: SparkShard[] = [];
    const sparkCount = preset.sparkCount;
    for (let i = 0; i < sparkCount; i++) {
      const angle = (i / sparkCount) * Math.PI * 2 + (Math.random() - 0.5) * 0.25;
      const spd = (radius * 1.15 + Math.random() * radius * 0.75);
      const isUpwardBias = category === 'heal' || category === 'dash';
      const shard = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.14 + Math.random() * 0.1, 0),
        makeAdditiveMat(i % 2 === 0 ? hotCoreHex : primaryHex, 0.95, THREE.FrontSide)
      );
      shard.scale.set(0.6, 2.2, 0.6);
      shard.position.set(Math.cos(angle) * 0.35, 0.45 + Math.random() * 0.4, Math.sin(angle) * 0.35);
      shard.renderOrder = 12;
      root.add(shard);
      sparks.push({
        mesh: shard,
        vx: Math.cos(angle) * spd * (isUpwardBias ? 0.48 : 0.85),
        vy: isUpwardBias ? 4.5 + Math.random() * 4.5 : 2.6 + Math.random() * 4.2,
        vz: Math.sin(angle) * spd * (isUpwardBias ? 0.48 : 0.85),
        spinX: (Math.random() - 0.5) * 11,
        spinY: (Math.random() - 0.5) * 11,
        gravity: isUpwardBias ? -2.2 : 8.8,
        baseScale: 0.9 + Math.random() * 0.55,
      });
    }

    // Optional directional sonic cone for dashes / blasts
    if (opts.dir && opts.dir.lengthSq() > 0.01) {
      const cone = new THREE.Mesh(
        new THREE.ConeGeometry(radius * 0.32, radius * 0.95, 14, 1, true),
        makeAdditiveMat(hotCoreHex, 0.52, THREE.DoubleSide)
      );
      _tmpDir.copy(opts.dir).normalize();
      _tmpQuat.setFromUnitVectors(_up, _tmpDir);
      cone.quaternion.copy(_tmpQuat);
      cone.position.y = 0.9;
      cone.renderOrder = 10;
      root.add(cone);
    }

    this.container.add(root);
    this.bursts.push({
      kind: 'skill',
      category,
      root,
      age: 0,
      duration,
      radius,
      pillarHeight,
      coreMesh,
      domeMesh,
      groundRingPrimary,
      groundRingSecondary,
      aftershockRing: null,
      pillarOuter,
      pillarInner,
      orbitalRings,
      mandalaGroup: null,
      sparks,
      risingStreaks: [],
    });

    this.triggerFlashLight(opts.pos, primaryHex, 8.5, Math.max(14, radius * 2.4), Math.min(0.85, duration * 0.55));
  }

  /**
   * Massive, unmistakable, multi-second 3D Ultimate Finisher Spectacle.
   * Renders a 34m sky-piercing energy pillar, rotating tactical ground mandala,
   * 3 inclined orbital energy halos, repeating shockwave pulses, rising light streaks,
   * and 26 erupting light shards lasting ~4.8 seconds!
   */
  public spawnUltimateSpectacle(opts: UltimateSpectacleOptions): void {
    const preset = ABILITY_VFX_PRESETS.ultimate;
    const radius = Math.max(6.2, opts.radius ?? preset.defaultRadius);
    const duration = Math.max(4.0, opts.durationSec ?? preset.defaultDurationSec);
    const pillarHeight = Math.max(24.0, opts.pillarHeight ?? preset.pillarHeight);
    const primaryHex = opts.colorHex;
    const secondaryHex = opts.secondaryHex ?? brightenHex(primaryHex, 0.45);
    const whiteGoldHex = brightenHex(primaryHex, 0.8);

    if (this.bursts.length >= this.maxBursts) {
      const oldest = this.bursts.shift();
      if (oldest) {
        this.container.remove(oldest.root);
        disposeHierarchy(oldest.root);
      }
    }

    const root = new THREE.Group();
    root.position.copy(opts.pos);

    // 1. Massive ignition nova core
    const coreMesh = new THREE.Mesh(
      new THREE.IcosahedronGeometry(1.15, 2),
      makeAdditiveMat(whiteGoldHex, 0.98, THREE.FrontSide)
    );
    coreMesh.position.y = 1.25;
    coreMesh.renderOrder = 12;
    root.add(coreMesh);

    // 2. Huge expanding Ultimate shockwave dome
    const domeMesh = new THREE.Mesh(
      new THREE.SphereGeometry(1.0, 26, 18, 0, Math.PI * 2, 0, Math.PI * 0.65),
      makeAdditiveMat(primaryHex, 0.46, THREE.DoubleSide)
    );
    domeMesh.position.y = 0.08;
    domeMesh.scale.setScalar(0.4);
    domeMesh.renderOrder = 10;
    root.add(domeMesh);

    // 3. Giant ground shockwave rings (Primary + Secondary + Repeating Aftershock Wave)
    const groundRingPrimary = new THREE.Mesh(
      new THREE.RingGeometry(0.76, 1.0, 48),
      makeAdditiveMat(whiteGoldHex, 0.98, THREE.DoubleSide)
    );
    groundRingPrimary.rotation.x = -Math.PI / 2;
    groundRingPrimary.position.y = 0.1;
    groundRingPrimary.scale.setScalar(0.5);
    groundRingPrimary.renderOrder = 12;
    root.add(groundRingPrimary);

    const groundRingSecondary = new THREE.Mesh(
      new THREE.TorusGeometry(0.95, 0.095, 10, 48),
      makeAdditiveMat(primaryHex, 0.92, THREE.FrontSide)
    );
    groundRingSecondary.rotation.x = Math.PI / 2;
    groundRingSecondary.position.y = 0.32;
    groundRingSecondary.scale.setScalar(0.5);
    groundRingSecondary.renderOrder = 12;
    root.add(groundRingSecondary);

    const aftershockRing = new THREE.Mesh(
      new THREE.RingGeometry(0.82, 1.0, 48),
      makeAdditiveMat(secondaryHex, 0.85, THREE.DoubleSide)
    );
    aftershockRing.rotation.x = -Math.PI / 2;
    aftershockRing.position.y = 0.14;
    aftershockRing.scale.setScalar(0.1);
    aftershockRing.renderOrder = 12;
    root.add(aftershockRing);

    // 4. Towering 34m dual-layer sky-piercing light pillar (visible from anywhere on the map!)
    const pillarOuter = new THREE.Mesh(
      new THREE.CylinderGeometry(radius * 0.24, radius * 0.42, pillarHeight, 24, 1, true),
      makeAdditiveMat(primaryHex, 0.44, THREE.DoubleSide)
    );
    pillarOuter.position.y = pillarHeight * 0.5;
    pillarOuter.renderOrder = 9;
    root.add(pillarOuter);

    const pillarInner = new THREE.Mesh(
      new THREE.CylinderGeometry(radius * 0.09, radius * 0.17, pillarHeight * 1.05, 18, 1, true),
      makeAdditiveMat(whiteGoldHex, 0.85, THREE.DoubleSide)
    );
    pillarInner.position.y = pillarHeight * 0.52;
    pillarInner.renderOrder = 10;
    root.add(pillarInner);

    // 5. Persistent Rotating Tactical Ground Mandala (concentric rune circles + 8 radial spokes)
    const mandalaGroup = new THREE.Group();
    mandalaGroup.position.y = 0.12;
    const mandalaOuter = new THREE.Mesh(
      new THREE.RingGeometry(radius * 0.62, radius * 0.68, 48),
      makeAdditiveMat(primaryHex, 0.78, THREE.DoubleSide)
    );
    mandalaOuter.rotation.x = -Math.PI / 2;
    const mandalaInner = new THREE.Mesh(
      new THREE.RingGeometry(radius * 0.34, radius * 0.4, 36),
      makeAdditiveMat(whiteGoldHex, 0.82, THREE.DoubleSide)
    );
    mandalaInner.rotation.x = -Math.PI / 2;
    mandalaGroup.add(mandalaOuter, mandalaInner);

    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      const spoke = new THREE.Mesh(
        new THREE.PlaneGeometry(0.16, radius * 0.64),
        makeAdditiveMat(i % 2 === 0 ? whiteGoldHex : secondaryHex, 0.72, THREE.DoubleSide)
      );
      spoke.rotation.x = -Math.PI / 2;
      spoke.rotation.z = -a;
      spoke.position.set(Math.sin(a) * radius * 0.34, 0.02, Math.cos(a) * radius * 0.34);
      mandalaGroup.add(spoke);
    }
    root.add(mandalaGroup);

    // 6. 3 Dramatic Inclined Orbital Energy Halo Rings spinning rapidly around the caster/site
    const orbitalRings: ActiveBurstEffect['orbitalRings'] = [];
    const ringConfigs = [
      { r: radius * 0.42, tube: 0.11, y: 1.5, rx: 0.58, rz: 0.32, sx: 2.8, sy: 5.4, sz: 2.1, hex: whiteGoldHex },
      { r: radius * 0.58, tube: 0.095, y: 2.4, rx: -0.68, rz: -0.45, sx: -2.3, sy: -4.2, sz: 2.7, hex: primaryHex },
      { r: radius * 0.72, tube: 0.085, y: 3.6, rx: 0.35, rz: -0.72, sx: 1.9, sy: 3.4, sz: -3.1, hex: secondaryHex },
    ];
    for (const rc of ringConfigs) {
      const rMesh = new THREE.Mesh(
        new THREE.TorusGeometry(rc.r, rc.tube, 10, 42),
        makeAdditiveMat(rc.hex, 0.88, THREE.FrontSide)
      );
      rMesh.position.y = rc.y;
      rMesh.rotation.set(rc.rx, 0, rc.rz);
      rMesh.renderOrder = 11;
      root.add(rMesh);
      orbitalRings.push({
        mesh: rMesh,
        spinX: rc.sx,
        spinY: rc.sy,
        spinZ: rc.sz,
        baseScale: 1.0,
      });
    }

    // 7. 26 Erupting Light Spears / Shards bursting outward & skyward
    const sparks: SparkShard[] = [];
    for (let i = 0; i < preset.sparkCount; i++) {
      const angle = (i / preset.sparkCount) * Math.PI * 2 + (Math.random() - 0.5) * 0.2;
      const speed = radius * (0.75 + Math.random() * 0.95);
      const shard = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.2 + Math.random() * 0.14, 0),
        makeAdditiveMat(i % 3 === 0 ? whiteGoldHex : i % 2 === 0 ? primaryHex : secondaryHex, 0.98, THREE.FrontSide)
      );
      shard.scale.set(0.65, 3.0, 0.65);
      shard.position.set(Math.cos(angle) * 0.6, 0.7 + Math.random() * 1.1, Math.sin(angle) * 0.6);
      shard.renderOrder = 13;
      root.add(shard);
      sparks.push({
        mesh: shard,
        vx: Math.cos(angle) * speed,
        vy: 5.5 + Math.random() * 8.5,
        vz: Math.sin(angle) * speed,
        spinX: (Math.random() - 0.5) * 10,
        spinY: (Math.random() - 0.5) * 10,
        gravity: 5.2,
        baseScale: 1.0 + Math.random() * 0.6,
      });
    }

    // 8. 14 Persistent Ascending Light Streaks orbiting & rising for the full 4.8s duration!
    const risingStreaks: RisingStreak[] = [];
    for (let i = 0; i < 14; i++) {
      const angle = (i / 14) * Math.PI * 2;
      const orbitRadius = radius * (0.28 + (i % 4) * 0.14);
      const streakH = 2.0 + (i % 3) * 1.3;
      const streak = new THREE.Mesh(
        new THREE.CylinderGeometry(0.055, 0.095, streakH, 6, 1, true),
        makeAdditiveMat(i % 2 === 0 ? whiteGoldHex : primaryHex, 0.85, THREE.DoubleSide)
      );
      const baseY = (i % 5) * 1.8;
      streak.position.set(Math.cos(angle) * orbitRadius, baseY + streakH * 0.5, Math.sin(angle) * orbitRadius);
      streak.renderOrder = 11;
      root.add(streak);
      risingStreaks.push({
        mesh: streak,
        angle,
        orbitRadius,
        orbitSpeed: (i % 2 === 0 ? 1 : -1) * (1.8 + (i % 3) * 0.6),
        riseSpeed: 4.8 + (i % 4) * 1.8,
        maxHeight: Math.min(20, pillarHeight * 0.62),
        baseY,
      });
    }

    this.container.add(root);
    this.bursts.push({
      kind: 'ultimate',
      category: 'ultimate',
      root,
      age: 0,
      duration,
      radius,
      pillarHeight,
      coreMesh,
      domeMesh,
      groundRingPrimary,
      groundRingSecondary,
      aftershockRing,
      pillarOuter,
      pillarInner,
      orbitalRings,
      mandalaGroup,
      sparks,
      risingStreaks,
      followPos: opts.followPos,
    });

    this.triggerFlashLight(opts.pos, primaryHex, 18.0, 32, Math.min(2.8, duration * 0.6));
  }

  /**
   * High-impact, persistent 3D Energy Beam with glowing inner core, wide plasma sheath,
   * and spinning accelerator rings spaced down the entire beam length.
   */
  public spawnEnergyBeam(opts: EnergyBeamOptions): void {
    const dist = opts.start.distanceTo(opts.end);
    if (dist < 0.6) return;

    const isUltimate = Boolean(opts.isUltimate);
    const duration = Math.max(0.75, opts.durationSec ?? (isUltimate ? 2.85 : 1.2));
    const coreRadius = opts.coreRadius ?? (isUltimate ? 0.34 : 0.13);
    const sheathRadius = coreRadius * (isUltimate ? 2.85 : 2.5);
    const primaryHex = opts.colorHex;
    const secondaryHex = opts.secondaryHex ?? brightenHex(primaryHex, 0.5);
    const whiteCoreHex = brightenHex(primaryHex, 0.85);

    if (this.beams.length >= this.maxBeams) {
      const oldest = this.beams.shift();
      if (oldest) {
        this.container.remove(oldest.root);
        disposeHierarchy(oldest.root);
      }
    }

    const root = new THREE.Group();
    _tmpMid.copy(opts.start).lerp(opts.end, 0.5);
    _tmpDir.copy(opts.end).sub(opts.start).normalize();
    _tmpQuat.setFromUnitVectors(_up, _tmpDir);
    root.position.copy(_tmpMid);
    root.quaternion.copy(_tmpQuat);

    // Inner blinding core cylinder
    const coreMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(coreRadius, coreRadius, dist, 14, 1, true),
      makeAdditiveMat(whiteCoreHex, 0.96, THREE.DoubleSide)
    );
    coreMesh.renderOrder = 12;
    root.add(coreMesh);

    // Outer plasma sheath cylinder
    const sheathMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(sheathRadius, sheathRadius * 1.15, dist, 16, 1, true),
      makeAdditiveMat(primaryHex, isUltimate ? 0.52 : 0.42, THREE.DoubleSide)
    );
    sheathMesh.renderOrder = 11;
    root.add(sheathMesh);

    // Accelerator energy rings along beam axis
    const rings: ActiveBeamEffect['rings'] = [];
    const ringCount = isUltimate ? Math.min(10, Math.max(5, Math.floor(dist / 5.0))) : Math.min(5, Math.max(2, Math.floor(dist / 7.5)));
    for (let i = 0; i < ringCount; i++) {
      const frac = ringCount === 1 ? 0 : i / (ringCount - 1) - 0.5;
      const rMesh = new THREE.Mesh(
        new THREE.TorusGeometry(sheathRadius * 1.35, isUltimate ? 0.085 : 0.045, 8, 24),
        makeAdditiveMat(i % 2 === 0 ? whiteCoreHex : secondaryHex, 0.88, THREE.FrontSide)
      );
      rMesh.rotation.x = Math.PI / 2;
      rMesh.position.y = frac * dist * 0.92;
      rMesh.renderOrder = 12;
      root.add(rMesh);
      rings.push({
        mesh: rMesh,
        baseScale: 0.75 + (i % 3) * 0.2,
        spin: (i % 2 === 0 ? 1 : -1) * (isUltimate ? 5.5 : 3.8),
        phase: i * 0.75,
      });
    }

    this.container.add(root);
    this.beams.push({
      root,
      age: 0,
      duration,
      isUltimate,
      coreMesh,
      sheathMesh,
      rings,
    });

    if (isUltimate) {
      this.triggerFlashLight(opts.start, primaryHex, 14.0, 26, 1.8);
    }
  }

  /**
   * High-clarity 3D Jett Blade Storm thrown kunai VFX:
   * - Rapidly spinning 3D procedural kunai blade streaking from launch origin to impact
   * - Glowing cyan-white tapered wind-slash ribbon tracing the throw arc
   * - Dual sonic launch wind-rings bursting near the throwing hand
   * - Impact wind-spark flash + brief vibrating kunai embedded in walls
   */
  public spawnThrownKunai(opts: ThrownKunaiOptions): void {
    const start = opts.start.clone();
    const end = opts.end.clone();
    const dist = start.distanceTo(end);
    if (dist < 0.15) return;

    const primaryHex = opts.colorHex ?? 0x38bdf8;
    const secondaryHex = opts.secondaryHex ?? 0xe0f2fe;
    const impactHex = opts.isHeadshot ? 0xff4655 : opts.hitActor ? 0x7dd3fc : primaryHex;
    const hitWall = Boolean(opts.hitWall);
    const hitActor = Boolean(opts.hitActor);
    const flightSpeed = Math.max(30, opts.flightSpeed ?? 88);
    const flightDuration = THREE.MathUtils.clamp(dist / flightSpeed, 0.085, 0.24);
    const trailDuration = opts.isBurst ? 0.46 : 0.40;
    const stickDuration = hitWall && !hitActor ? 1.15 : 0.0;
    const totalDuration = Math.max(trailDuration + 0.08, flightDuration + Math.max(0.32, stickDuration));

    if (this.thrownKunais.length >= this.maxThrownKunais) {
      const oldest = this.thrownKunais.shift();
      if (oldest) {
        this.container.remove(oldest.root);
        disposeHierarchy(oldest.root);
      }
    }

    const root = new THREE.Group();
    root.name = 'jett_thrown_kunai_vfx';
    const dir = end.clone().sub(start).normalize();

    // 1. Flying 3D kunai blade oriented so its local -Z razor tip points along `dir`
    const kunaiPivot = new THREE.Group();
    kunaiPivot.position.copy(start);
    _tmpQuat.setFromUnitVectors(_negZ, dir);
    kunaiPivot.quaternion.copy(_tmpQuat);

    const { group: kunaiMesh, auraMesh: kunaiAura } = buildProceduralKunaiMesh(opts.isBurst ? 1.38 : 1.52);
    kunaiPivot.add(kunaiMesh);
    root.add(kunaiPivot);

    // 2. Tapered luminous wind-slash ribbon tracing the full throw trajectory
    const trailGroup = new THREE.Group();
    _tmpMid.copy(start).lerp(end, 0.5);
    _tmpQuat.setFromUnitVectors(_up, dir);
    trailGroup.position.copy(_tmpMid);
    trailGroup.quaternion.copy(_tmpQuat);

    const trailCoreMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(0.018, 0.005, dist, 8, 1, true),
      makeAdditiveMat(secondaryHex, 0.96, THREE.DoubleSide)
    );
    trailCoreMesh.renderOrder = 13;
    trailGroup.add(trailCoreMesh);

    const trailSheathMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(0.056, 0.016, dist, 10, 1, true),
      makeAdditiveMat(primaryHex, 0.52, THREE.DoubleSide)
    );
    trailSheathMesh.renderOrder = 12;
    trailGroup.add(trailSheathMesh);
    root.add(trailGroup);

    // 3. Expanding sonic wind-rings right in front of the throw origin
    const launchRings: ActiveThrownKunaiEffect['launchRings'] = [];
    const ringOffsets = [Math.min(0.45, dist * 0.25), Math.min(1.25, dist * 0.55)];
    for (let r = 0; r < ringOffsets.length; r++) {
      const rMesh = new THREE.Mesh(
        new THREE.TorusGeometry(0.11 + r * 0.04, 0.015 - r * 0.003, 8, 22),
        makeAdditiveMat(r === 0 ? secondaryHex : primaryHex, 0.88, THREE.FrontSide)
      );
      rMesh.position.copy(start).addScaledVector(dir, ringOffsets[r]);
      _tmpQuat.setFromUnitVectors(new THREE.Vector3(0, 0, 1), dir);
      rMesh.quaternion.copy(_tmpQuat);
      rMesh.renderOrder = 13;
      root.add(rMesh);
      launchRings.push({
        mesh: rMesh,
        baseScale: 0.45 + r * 0.15,
        maxScale: (opts.isBurst ? 2.15 : 1.75) + r * 0.55,
        delay: r * 0.025,
      });
    }

    // 4. Impact wind-burst (hidden until the kunai reaches `end`)
    const impactGroup = new THREE.Group();
    impactGroup.position.copy(end).addScaledVector(dir, -0.04);
    impactGroup.visible = false;

    const impactRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.16, 0.02, 8, 20),
      makeAdditiveMat(impactHex, 0.92, THREE.FrontSide)
    );
    _tmpQuat.setFromUnitVectors(new THREE.Vector3(0, 0, 1), dir);
    impactRing.quaternion.copy(_tmpQuat);
    impactRing.renderOrder = 13;
    impactGroup.add(impactRing);

    const impactCore = new THREE.Mesh(
      new THREE.SphereGeometry(opts.isHeadshot ? 0.16 : 0.11, 10, 10),
      makeAdditiveMat(opts.isHeadshot ? 0xffe4e6 : secondaryHex, 0.95, THREE.FrontSide)
    );
    impactCore.renderOrder = 14;
    impactGroup.add(impactCore);

    const impactSparks: SparkShard[] = [];
    const sparkCount = opts.isHeadshot ? 8 : 6;
    for (let s = 0; s < sparkCount; s++) {
      const ang = (s / sparkCount) * Math.PI * 2 + (Math.random() - 0.5) * 0.35;
      const spd = 2.4 + Math.random() * 3.6;
      const spMesh = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.036, 0),
        makeAdditiveMat(s % 2 === 0 ? secondaryHex : impactHex, 0.94, THREE.FrontSide)
      );
      spMesh.renderOrder = 13;
      impactGroup.add(spMesh);
      impactSparks.push({
        mesh: spMesh,
        vx: Math.cos(ang) * spd - dir.x * 1.4,
        vy: 0.9 + Math.random() * 2.4 - dir.y * 0.8,
        vz: Math.sin(ang) * spd - dir.z * 1.4,
        spinX: (Math.random() - 0.5) * 14,
        spinY: (Math.random() - 0.5) * 14,
        gravity: 5.5,
        baseScale: opts.isHeadshot ? 1.25 : 0.95,
      });
    }
    root.add(impactGroup);

    this.container.add(root);
    this.thrownKunais.push({
      root,
      age: 0,
      flightDuration,
      trailDuration,
      totalDuration,
      start,
      end,
      hitWall,
      hitActor,
      kunaiPivot,
      kunaiMesh,
      kunaiAura,
      trailCoreMesh,
      trailSheathMesh,
      launchRings,
      impactGroup,
      impactRing,
      impactCore,
      impactSparks,
      impactTriggered: false,
    });

    this.triggerFlashLight(start, primaryHex, opts.isBurst ? 7.5 : 4.5, 9, 0.16);
  }

  public update(dt: number): void {
    const safeDt = Math.max(0, Math.min(0.1, dt));
    if (safeDt <= 0) return;

    // 1. Update pooled dynamic flash lights
    for (let i = 0; i < this.lights.length; i++) {
      const slot = this.lights[i];
      if (slot.age < slot.duration) {
        slot.age += safeDt;
        const rem = Math.max(0, 1 - slot.age / slot.duration);
        slot.light.intensity = slot.peakIntensity * rem * rem;
      } else if (slot.light.intensity > 0) {
        slot.light.intensity = 0;
      }
    }

    // 2. Update Skill & Ultimate 3D Bursts
    for (let i = this.bursts.length - 1; i >= 0; i--) {
      const b = this.bursts[i];
      b.age += safeDt;
      if (b.age >= b.duration) {
        this.container.remove(b.root);
        disposeHierarchy(b.root);
        this.bursts.splice(i, 1);
        continue;
      }

      if (b.followPos) {
        const nextPos = b.followPos();
        if (nextPos) {
          b.root.position.copy(nextPos);
        }
      }

      const t = b.age / b.duration;
      const isUlt = b.kind === 'ultimate';

      // Smooth fade-out envelope (Ultimates stay vivid & commanding for 72% of duration!)
      const fadeStart = isUlt ? 0.72 : 0.45;
      const env = t < fadeStart ? 1.0 : Math.max(0, 1 - (t - fadeStart) / (1 - fadeStart));
      const pulse = 0.86 + 0.14 * Math.sin(b.age * (isUlt ? 11.0 : 9.0));

      // Core ignition flash
      const coreT = Math.min(1, b.age / (isUlt ? 0.65 : 0.35));
      const coreScale = isUlt
        ? 0.6 + (1 - Math.pow(1 - coreT, 3)) * (b.radius * 0.38)
        : 0.45 + (1 - Math.pow(1 - coreT, 3)) * (b.radius * 0.28);
      b.coreMesh.scale.setScalar(coreScale * (0.95 + 0.08 * Math.sin(b.age * 16)));
      b.coreMesh.rotation.y += safeDt * 3.8;
      b.coreMesh.rotation.x += safeDt * 2.4;
      setMeshOpacity(b.coreMesh, (isUlt ? 0.9 : 0.85) * Math.max(0, 1 - coreT * (isUlt ? 0.68 : 0.92)) * env);

      // Shockwave dome sweep
      const domeT = Math.min(1, b.age / (isUlt ? 1.05 : 0.58));
      const domeScale = 0.25 + (1 - Math.pow(1 - domeT, 3)) * (b.radius * 1.05);
      b.domeMesh.scale.setScalar(domeScale);
      setMeshOpacity(b.domeMesh, (isUlt ? 0.42 : 0.38) * Math.max(0, 1 - domeT * 0.88) * env);

      // Ground shockwave rings
      const ringT = Math.min(1, b.age / (isUlt ? 1.2 : 0.65));
      const ringScale = 0.35 + (1 - Math.pow(1 - ringT, 3)) * (b.radius * 1.18);
      b.groundRingPrimary.scale.setScalar(ringScale);
      setMeshOpacity(b.groundRingPrimary, 0.95 * Math.max(0, 1 - ringT * 0.85) * env);

      if (b.groundRingSecondary) {
        const secT = Math.min(1, b.age / (isUlt ? 1.55 : 0.85));
        const secScale = 0.28 + (1 - Math.pow(1 - secT, 2.4)) * (b.radius * 1.1);
        b.groundRingSecondary.scale.setScalar(secScale);
        setMeshOpacity(b.groundRingSecondary, 0.85 * (1 - secT * 0.72) * env);
      }

      // Ultimate repeating aftershock waves every 1.15s!
      if (b.aftershockRing && isUlt) {
        const waveCycle = (b.age % 1.15) / 1.15;
        const waveScale = 0.25 + (1 - Math.pow(1 - waveCycle, 2.5)) * (b.radius * 1.25);
        b.aftershockRing.scale.setScalar(waveScale);
        setMeshOpacity(b.aftershockRing, 0.82 * (1 - waveCycle) * env);
      }

      // Vertical energy pillar (soars upward and pulses vividly)
      const pillarRise = Math.min(1, b.age / (isUlt ? 0.32 : 0.22));
      const pillarRadiusScale = isUlt
        ? (0.72 + 0.28 * pillarRise) * (0.94 + 0.1 * Math.sin(b.age * 9.5))
        : (0.65 + 0.45 * t);
      b.pillarOuter.scale.set(pillarRadiusScale, Math.max(0.08, pillarRise), pillarRadiusScale);
      b.pillarOuter.rotation.y += safeDt * (isUlt ? 2.4 : 1.6);
      setMeshOpacity(b.pillarOuter, (isUlt ? 0.44 : 0.36) * env * pulse);

      if (b.pillarInner) {
        const innerR = (0.85 + 0.15 * Math.sin(b.age * 14)) * (1 - t * 0.25);
        b.pillarInner.scale.set(innerR, Math.max(0.08, pillarRise), innerR);
        b.pillarInner.rotation.y -= safeDt * (isUlt ? 3.5 : 2.2);
        setMeshOpacity(b.pillarInner, (isUlt ? 0.82 : 0.65) * env * pulse);
      }

      // Rotating Ultimate ground mandala
      if (b.mandalaGroup) {
        const mGrow = Math.min(1, b.age / 0.38);
        const mScale = 0.35 + (1 - Math.pow(1 - mGrow, 3)) * 0.7;
        b.mandalaGroup.scale.setScalar(mScale);
        b.mandalaGroup.rotation.y += safeDt * 1.35;
        b.mandalaGroup.traverse((ch) => {
          const m = ch as THREE.Mesh;
          if (m.isMesh) setMeshOpacity(m, 0.78 * env * pulse);
        });
      }

      // Inclined orbital halos
      for (let r = 0; r < b.orbitalRings.length; r++) {
        const orb = b.orbitalRings[r];
        orb.mesh.rotation.x += orb.spinX * safeDt;
        orb.mesh.rotation.y += orb.spinY * safeDt;
        orb.mesh.rotation.z += orb.spinZ * safeDt;
        const orbScale = isUlt
          ? 0.45 + Math.min(1, b.age / 0.42) * 0.65 * (0.94 + 0.08 * Math.sin(b.age * 8 + r))
          : 0.4 + Math.min(1, b.age / 0.45) * 0.95;
        orb.mesh.scale.setScalar(orbScale);
        setMeshOpacity(orb.mesh, (isUlt ? 0.84 : 0.72) * env);
      }

      // Outward/upward erupting sparks
      const sparkFade = Math.max(0, 1 - Math.min(1, b.age / (isUlt ? Math.min(2.6, b.duration * 0.65) : b.duration)));
      for (let s = 0; s < b.sparks.length; s++) {
        const sp = b.sparks[s];
        const drag = Math.exp(-2.1 * safeDt);
        sp.vx *= drag;
        sp.vz *= drag;
        sp.vy -= sp.gravity * safeDt;
        sp.mesh.position.x += sp.vx * safeDt;
        sp.mesh.position.y = Math.max(0.08, sp.mesh.position.y + sp.vy * safeDt);
        sp.mesh.position.z += sp.vz * safeDt;
        sp.mesh.rotation.x += sp.spinX * safeDt;
        sp.mesh.rotation.y += sp.spinY * safeDt;
        const sc = sp.baseScale * (0.35 + sparkFade * 0.75);
        sp.mesh.scale.set(sc * 0.55, sc * (isUlt ? 2.8 : 2.0), sc * 0.55);
        setMeshOpacity(sp.mesh, sparkFade * 0.95);
      }

      // Rising Ultimate light streaks
      for (let k = 0; k < b.risingStreaks.length; k++) {
        const st = b.risingStreaks[k];
        st.angle += st.orbitSpeed * safeDt;
        const hPos = (st.baseY + b.age * st.riseSpeed) % st.maxHeight;
        st.mesh.position.set(
          Math.cos(st.angle) * st.orbitRadius,
          hPos + 1.0,
          Math.sin(st.angle) * st.orbitRadius
        );
        const hFade = Math.sin((hPos / st.maxHeight) * Math.PI);
        setMeshOpacity(st.mesh, 0.85 * hFade * env);
      }
    }

    // 3. Update Persistent 3D Energy Beams
    for (let i = this.beams.length - 1; i >= 0; i--) {
      const bm = this.beams[i];
      bm.age += safeDt;
      if (bm.age >= bm.duration) {
        this.container.remove(bm.root);
        disposeHierarchy(bm.root);
        this.beams.splice(i, 1);
        continue;
      }
      const t = bm.age / bm.duration;
      const env = t < 0.48 ? 1.0 : Math.max(0, 1 - (t - 0.48) / 0.52);
      const pulse = 0.88 + 0.22 * Math.sin(bm.age * (bm.isUltimate ? 24 : 18));
      const radScale = (0.65 + 0.55 * env) * pulse;
      bm.coreMesh.scale.set(radScale, 1, radScale);
      bm.sheathMesh.scale.set(radScale * (1 + t * 0.45), 1, radScale * (1 + t * 0.45));
      setMeshOpacity(bm.coreMesh, 0.96 * env);
      setMeshOpacity(bm.sheathMesh, (bm.isUltimate ? 0.56 : 0.44) * env);

      for (let r = 0; r < bm.rings.length; r++) {
        const rg = bm.rings[r];
        rg.mesh.rotation.z += rg.spin * safeDt;
        const rScale = rg.baseScale * (0.75 + t * (bm.isUltimate ? 1.65 : 1.15));
        rg.mesh.scale.setScalar(rScale);
        setMeshOpacity(rg.mesh, 0.86 * env);
      }
    }

    // 4. Update Thrown 3D Kunai Projectiles, Wind Ribbons, Launch Rings & Embedded Blades
    for (let i = this.thrownKunais.length - 1; i >= 0; i--) {
      const tk = this.thrownKunais[i];
      tk.age += safeDt;
      if (tk.age >= tk.totalDuration) {
        this.container.remove(tk.root);
        disposeHierarchy(tk.root);
        this.thrownKunais.splice(i, 1);
        continue;
      }

      // Flying phase -> impact / embedded wall phase
      const flightT = Math.min(1, tk.age / Math.max(0.001, tk.flightDuration));
      if (flightT < 1) {
        tk.kunaiPivot.position.lerpVectors(tk.start, tk.end, flightT);
        tk.kunaiMesh.rotation.z += safeDt * 26.0;
        const auraMat = tk.kunaiAura.material as THREE.MeshBasicMaterial;
        auraMat.opacity = 0.62 * (1 - flightT * 0.25);
      } else {
        if (!tk.impactTriggered) {
          tk.impactTriggered = true;
          tk.impactGroup.visible = true;
          tk.kunaiPivot.position.copy(tk.end);
        }
        const postAge = tk.age - tk.flightDuration;
        if (tk.hitWall && !tk.hitActor) {
          // Embedded kunai quivers slightly on impact then dissolves cleanly
          const stickRem = Math.max(0, tk.totalDuration - tk.age);
          const fadeScale = stickRem < 0.25 ? Math.max(0.01, stickRem / 0.25) : 1.0;
          const quiver = Math.exp(-postAge * 14) * Math.sin(postAge * 72) * 0.14;
          tk.kunaiMesh.rotation.x = quiver;
          tk.kunaiMesh.rotation.y = quiver * 0.6;
          tk.kunaiPivot.scale.setScalar(fadeScale);
          const auraMat = tk.kunaiAura.material as THREE.MeshBasicMaterial;
          auraMat.opacity = Math.max(0, 0.35 * Math.exp(-postAge * 3.5));
        } else {
          tk.kunaiPivot.visible = false;
        }

        // Impact ring + core + wind sparks
        const impT = Math.min(1, postAge / 0.32);
        const impEnv = Math.max(0, 1 - impT);
        tk.impactRing.scale.setScalar(0.55 + impT * 2.6);
        setMeshOpacity(tk.impactRing, 0.9 * impEnv);
        tk.impactCore.scale.setScalar(0.5 + impEnv * 1.15);
        setMeshOpacity(tk.impactCore, 0.95 * impEnv * impEnv);
        for (let s = 0; s < tk.impactSparks.length; s++) {
          const sp = tk.impactSparks[s];
          sp.vy -= sp.gravity * safeDt;
          sp.mesh.position.x += sp.vx * safeDt;
          sp.mesh.position.y += sp.vy * safeDt;
          sp.mesh.position.z += sp.vz * safeDt;
          sp.mesh.rotation.x += sp.spinX * safeDt;
          sp.mesh.rotation.y += sp.spinY * safeDt;
          const sc = sp.baseScale * (0.25 + impEnv * 0.85);
          sp.mesh.scale.set(sc * 0.6, sc * 2.0, sc * 0.6);
          setMeshOpacity(sp.mesh, impEnv * 0.92);
        }
      }

      // Luminous wind-slash ribbon fades smoothly after launch
      const trailT = Math.min(1, tk.age / Math.max(0.01, tk.trailDuration));
      const trailEnv = Math.max(0, 1 - trailT);
      const trailWidth = 0.35 + trailEnv * 0.95;
      tk.trailCoreMesh.scale.set(trailWidth, 1, trailWidth);
      tk.trailSheathMesh.scale.set(trailWidth * (1 + trailT * 0.55), 1, trailWidth * (1 + trailT * 0.55));
      setMeshOpacity(tk.trailCoreMesh, 0.94 * trailEnv * trailEnv);
      setMeshOpacity(tk.trailSheathMesh, 0.5 * trailEnv);

      // Sonic wind-rings burst outward near launch hand
      for (let r = 0; r < tk.launchRings.length; r++) {
        const lr = tk.launchRings[r];
        const ringAge = tk.age - lr.delay;
        if (ringAge <= 0) {
          lr.mesh.visible = false;
          continue;
        }
        const rt = Math.min(1, ringAge / 0.24);
        lr.mesh.visible = rt < 1;
        const sc = THREE.MathUtils.lerp(lr.baseScale, lr.maxScale, 1 - Math.pow(1 - rt, 2));
        lr.mesh.scale.setScalar(sc);
        setMeshOpacity(lr.mesh, 0.86 * (1 - rt));
      }
    }
  }

  public clear(): void {
    for (let i = 0; i < this.bursts.length; i++) {
      this.container.remove(this.bursts[i].root);
      disposeHierarchy(this.bursts[i].root);
    }
    this.bursts.length = 0;
    for (let i = 0; i < this.beams.length; i++) {
      this.container.remove(this.beams[i].root);
      disposeHierarchy(this.beams[i].root);
    }
    this.beams.length = 0;
    for (let i = 0; i < this.thrownKunais.length; i++) {
      this.container.remove(this.thrownKunais[i].root);
      disposeHierarchy(this.thrownKunais[i].root);
    }
    this.thrownKunais.length = 0;
    for (let i = 0; i < this.lights.length; i++) {
      this.lights[i].light.intensity = 0;
      this.lights[i].age = this.lights[i].duration;
    }
  }

  public dispose(): void {
    this.clear();
    this.scene.remove(this.container);
  }
}
