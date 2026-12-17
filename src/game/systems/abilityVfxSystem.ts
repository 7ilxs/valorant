import * as THREE from 'three';
import { buildProceduralKunaiMesh } from './jettBladeStormModel';
import { getAgentAbilityVfxProfile } from './agentVfxProfiles';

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
  /** True when triggered at the local player's position so VFX stay strictly clear of the first-person crosshair. */
  isLocalCaster?: boolean;
  /** Optional ability ID (e.g. 'jett_q', 'sova_e') to resolve canonical Patch 13.11 colors & pillar rules. */
  abilityId?: string;
  /** Explicit override to show a subtle vertical pillar on a world impact (defaults to false for normal skills). */
  showPillar?: boolean;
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
  /** True when the ultimate VFX is anchored to the local caster (suppresses eye-level glare/pillar). */
  isLocalCaster?: boolean;
  /** Optional ability ID (e.g. 'brimstone_x', 'jett_x') to resolve canonical Patch 13.11 pillar & color rules. */
  abilityId?: string;
  /** Explicit override to display a world-space vertical pillar (auto-resolved from agent profile when omitted). */
  showPillar?: boolean;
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
  isLocalCaster: boolean;
  showPillar: boolean;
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
    const profile = opts.abilityId ? getAgentAbilityVfxProfile(opts.abilityId) : undefined;
    const isLocalCaster = Boolean(opts.isLocalCaster);
    const showPillar = !isLocalCaster && Boolean(opts.showPillar);
    const radius = Math.max(1.5, opts.radius ?? preset.defaultRadius);
    const duration = Math.max(
      0.55,
      opts.durationSec ?? (isLocalCaster ? Math.min(0.9, preset.defaultDurationSec * 0.65) : preset.defaultDurationSec)
    );
    const pillarHeight = showPillar ? Math.min(3.2, preset.pillarHeight * 0.45) : 0.8;
    const primaryHex = profile?.primaryHex ?? opts.colorHex;
    const secondaryHex = profile?.secondaryHex ?? opts.secondaryHex ?? brightenHex(primaryHex, 0.42);
    const hotCoreHex = brightenHex(primaryHex, 0.62);

    if (this.bursts.length >= this.maxBursts) {
      const oldest = this.bursts.shift();
      if (oldest) {
        this.container.remove(oldest.root);
        disposeHierarchy(oldest.root);
      }
    }

    const root = new THREE.Group();
    root.position.copy(opts.pos);
    // Keep local-caster bursts anchored cleanly at floor height so they never sit at eye level
    if (isLocalCaster) {
      root.position.y = Math.max(0.02, opts.pos.y - 0.85);
    }

    // 1. Compact localized flash core (hidden for local caster to keep center viewport 100% clear)
    const coreMesh = new THREE.Mesh(
      new THREE.IcosahedronGeometry(isLocalCaster ? 0.08 : 0.24, 1),
      makeAdditiveMat(hotCoreHex, isLocalCaster ? 0.0 : 0.56, THREE.FrontSide)
    );
    coreMesh.position.y = 0.35;
    coreMesh.visible = !isLocalCaster;
    coreMesh.renderOrder = 10;
    root.add(coreMesh);

    // 2. Subtle translucent shockwave dome (only on remote impacts, low glare)
    const domeOpacity = isLocalCaster ? 0.0 : category === 'recon' ? 0.16 : 0.2;
    const domeMesh = new THREE.Mesh(
      new THREE.SphereGeometry(1.0, 20, 14, 0, Math.PI * 2, 0, Math.PI * 0.58),
      makeAdditiveMat(primaryHex, domeOpacity, THREE.DoubleSide)
    );
    domeMesh.position.y = 0.05;
    domeMesh.scale.setScalar(0.22);
    domeMesh.visible = !isLocalCaster;
    domeMesh.renderOrder = 9;
    root.add(domeMesh);

    // 3. Primary expanding ground shockwave ring (crisp, readable, low glare)
    const groundRingPrimary = new THREE.Mesh(
      new THREE.RingGeometry(0.82, 1.0, 36),
      makeAdditiveMat(hotCoreHex, isLocalCaster ? 0.32 : 0.62, THREE.DoubleSide)
    );
    groundRingPrimary.rotation.x = -Math.PI / 2;
    groundRingPrimary.position.y = 0.06;
    groundRingPrimary.scale.setScalar(0.35);
    groundRingPrimary.renderOrder = 11;
    root.add(groundRingPrimary);

    // 4. Secondary crisp outer energy torus wave
    const groundRingSecondary = new THREE.Mesh(
      new THREE.TorusGeometry(0.94, 0.032, 8, 36),
      makeAdditiveMat(secondaryHex, isLocalCaster ? 0.24 : 0.5, THREE.FrontSide)
    );
    groundRingSecondary.rotation.x = Math.PI / 2;
    groundRingSecondary.position.y = 0.14;
    groundRingSecondary.scale.setScalar(0.35);
    groundRingSecondary.renderOrder = 11;
    root.add(groundRingSecondary);

    // 5. Optional subtle vertical accent (disabled by default on normal skills to avoid blinding pillars)
    const pillarOuter = new THREE.Mesh(
      new THREE.CylinderGeometry(radius * 0.14, radius * 0.22, pillarHeight, 16, 1, true),
      makeAdditiveMat(primaryHex, showPillar ? 0.16 : 0.0, THREE.DoubleSide)
    );
    pillarOuter.position.y = pillarHeight * 0.5;
    pillarOuter.visible = showPillar;
    pillarOuter.renderOrder = 8;
    root.add(pillarOuter);

    const pillarInner = new THREE.Mesh(
      new THREE.CylinderGeometry(radius * 0.05, radius * 0.09, pillarHeight, 12, 1, true),
      makeAdditiveMat(hotCoreHex, showPillar ? 0.24 : 0.0, THREE.DoubleSide)
    );
    pillarInner.position.y = pillarHeight * 0.5;
    pillarInner.visible = showPillar;
    pillarInner.renderOrder = 9;
    root.add(pillarInner);

    // 6. Subtle orbital kinetic ring ONLY on remote recon/heal/flash detonations (never blocking local caster)
    const orbitalRings: ActiveBurstEffect['orbitalRings'] = [];
    if (!isLocalCaster && (category === 'recon' || category === 'heal' || category === 'flash')) {
      const rMesh = new THREE.Mesh(
        new THREE.TorusGeometry(radius * 0.28, 0.028, 8, 28),
        makeAdditiveMat(secondaryHex, 0.34, THREE.FrontSide)
      );
      rMesh.position.y = 0.42;
      rMesh.rotation.set(0.45, 0.7, 0.25);
      rMesh.renderOrder = 10;
      root.add(rMesh);
      orbitalRings.push({
        mesh: rMesh,
        spinX: 2.2,
        spinY: 3.6,
        spinZ: 1.5,
        baseScale: 0.45,
      });
    }

    // 7. Crisp, fine spark particles (kept low & peripheral on local caster)
    const sparks: SparkShard[] = [];
    const sparkCount = isLocalCaster ? Math.min(6, Math.ceil(preset.sparkCount * 0.45)) : Math.min(10, preset.sparkCount);
    for (let i = 0; i < sparkCount; i++) {
      const angle = (i / sparkCount) * Math.PI * 2 + (Math.random() - 0.5) * 0.25;
      const spd = radius * (isLocalCaster ? 0.75 : 0.95) + Math.random() * radius * 0.45;
      const isUpwardBias = category === 'heal' || category === 'dash';
      const shard = new THREE.Mesh(
        new THREE.OctahedronGeometry(isLocalCaster ? 0.055 : 0.08 + Math.random() * 0.04, 0),
        makeAdditiveMat(i % 2 === 0 ? hotCoreHex : primaryHex, isLocalCaster ? 0.44 : 0.68, THREE.FrontSide)
      );
      shard.scale.set(0.5, 1.5, 0.5);
      const startDist = isLocalCaster ? 0.85 : 0.3;
      shard.position.set(
        Math.cos(angle) * startDist,
        isLocalCaster ? 0.14 + Math.random() * 0.14 : 0.32 + Math.random() * 0.28,
        Math.sin(angle) * startDist
      );
      shard.renderOrder = 12;
      root.add(shard);
      sparks.push({
        mesh: shard,
        vx: Math.cos(angle) * spd * (isUpwardBias ? 0.45 : 0.75),
        vy: isLocalCaster ? 0.9 + Math.random() * 1.1 : isUpwardBias ? 2.6 + Math.random() * 2.4 : 1.8 + Math.random() * 2.4,
        vz: Math.sin(angle) * spd * (isUpwardBias ? 0.45 : 0.75),
        spinX: (Math.random() - 0.5) * 9,
        spinY: (Math.random() - 0.5) * 9,
        gravity: isUpwardBias ? -1.4 : 8.5,
        baseScale: isLocalCaster ? 0.65 : 0.8 + Math.random() * 0.3,
      });
    }

    // Optional subtle directional wind/dash streak (never solid opaque cone covering camera)
    if (opts.dir && opts.dir.lengthSq() > 0.01 && !isLocalCaster) {
      const cone = new THREE.Mesh(
        new THREE.ConeGeometry(radius * 0.18, radius * 0.6, 12, 1, true),
        makeAdditiveMat(hotCoreHex, 0.24, THREE.DoubleSide)
      );
      _tmpDir.copy(opts.dir).normalize();
      _tmpQuat.setFromUnitVectors(_up, _tmpDir);
      cone.quaternion.copy(_tmpQuat);
      cone.position.y = 0.55;
      cone.renderOrder = 10;
      root.add(cone);
    }

    this.container.add(root);
    this.bursts.push({
      kind: 'skill',
      category,
      isLocalCaster,
      showPillar,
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

    this.triggerFlashLight(
      opts.pos,
      primaryHex,
      isLocalCaster ? 1.5 : 3.2,
      Math.max(8, radius * 1.6),
      Math.min(0.4, duration * 0.4)
    );
  }

  /**
   * Unmistakable, readable 3D Ultimate VFX.
   * - For local casters (`isLocalCaster` or `followPos` tracking local view): suppresses eye-level
   *   cores, domes, and sky-pillars so the player's crosshair stays 100% crisp, rendering a clean
   *   foot-level mandala ring + peripheral rising wisps instead.
   * - For world-targeted or remote ultimates: renders clean, balanced VALORANT-faithful pillars &
   *   shockwaves without screen-blinding additive whiteout.
   */
  public spawnUltimateSpectacle(opts: UltimateSpectacleOptions): void {
    const preset = ABILITY_VFX_PRESETS.ultimate;
    const profile = opts.abilityId ? getAgentAbilityVfxProfile(opts.abilityId) : undefined;
    const isLocalCaster = Boolean(opts.isLocalCaster || (opts.followPos && opts.isLocalCaster !== false));
    const showPillar =
      !isLocalCaster &&
      (opts.showPillar !== undefined
        ? opts.showPillar
        : profile
          ? Boolean(profile.worldPillarOnUlt)
          : true);

    const radius = Math.max(6.2, opts.radius ?? preset.defaultRadius);
    const duration = Math.max(4.0, opts.durationSec ?? preset.defaultDurationSec);
    const pillarHeight = Math.max(24.0, opts.pillarHeight ?? preset.pillarHeight);
    const primaryHex = profile?.primaryHex ?? opts.colorHex;
    const secondaryHex = profile?.secondaryHex ?? opts.secondaryHex ?? brightenHex(primaryHex, 0.4);
    const whiteGoldHex = brightenHex(primaryHex, 0.65);

    if (this.bursts.length >= this.maxBursts) {
      const oldest = this.bursts.shift();
      if (oldest) {
        this.container.remove(oldest.root);
        disposeHierarchy(oldest.root);
      }
    }

    const root = new THREE.Group();
    root.position.copy(opts.pos);

    // 1. Ignition core (strictly hidden on local caster so it never blocks first-person aiming!)
    const coreMesh = new THREE.Mesh(
      new THREE.IcosahedronGeometry(0.48, 2),
      makeAdditiveMat(whiteGoldHex, isLocalCaster ? 0.0 : 0.52, THREE.FrontSide)
    );
    coreMesh.position.y = 1.05;
    coreMesh.visible = !isLocalCaster;
    coreMesh.renderOrder = 12;
    root.add(coreMesh);

    // 2. Subtle expanding Ultimate shockwave dome (hidden on local caster, gentle opacity on world targets)
    const domeMesh = new THREE.Mesh(
      new THREE.SphereGeometry(1.0, 24, 16, 0, Math.PI * 2, 0, Math.PI * 0.6),
      makeAdditiveMat(primaryHex, isLocalCaster ? 0.0 : 0.16, THREE.DoubleSide)
    );
    domeMesh.position.y = 0.06;
    domeMesh.scale.setScalar(0.35);
    domeMesh.visible = !isLocalCaster;
    domeMesh.renderOrder = 10;
    root.add(domeMesh);

    // 3. Clean ground shockwave rings (crisp floor presence without eye-level glare)
    const ringOp = isLocalCaster ? 0.36 : 0.62;
    const groundRingPrimary = new THREE.Mesh(
      new THREE.RingGeometry(0.84, 1.0, 48),
      makeAdditiveMat(whiteGoldHex, ringOp, THREE.DoubleSide)
    );
    groundRingPrimary.rotation.x = -Math.PI / 2;
    groundRingPrimary.position.y = 0.07;
    groundRingPrimary.scale.setScalar(0.45);
    groundRingPrimary.renderOrder = 12;
    root.add(groundRingPrimary);

    const groundRingSecondary = new THREE.Mesh(
      new THREE.TorusGeometry(0.95, 0.055, 8, 48),
      makeAdditiveMat(primaryHex, isLocalCaster ? 0.28 : 0.52, THREE.FrontSide)
    );
    groundRingSecondary.rotation.x = Math.PI / 2;
    groundRingSecondary.position.y = 0.16;
    groundRingSecondary.scale.setScalar(0.45);
    groundRingSecondary.renderOrder = 12;
    root.add(groundRingSecondary);

    const aftershockRing = new THREE.Mesh(
      new THREE.RingGeometry(0.88, 1.0, 48),
      makeAdditiveMat(secondaryHex, isLocalCaster ? 0.26 : 0.48, THREE.DoubleSide)
    );
    aftershockRing.rotation.x = -Math.PI / 2;
    aftershockRing.position.y = 0.09;
    aftershockRing.scale.setScalar(0.1);
    aftershockRing.renderOrder = 12;
    root.add(aftershockRing);

    // 4. World-space sky pillar ONLY for canonical world-pillar ultimates & never on local caster camera
    const pillarOuter = new THREE.Mesh(
      new THREE.CylinderGeometry(radius * 0.18, radius * 0.3, pillarHeight, 22, 1, true),
      makeAdditiveMat(primaryHex, showPillar ? 0.22 : 0.0, THREE.DoubleSide)
    );
    pillarOuter.position.y = pillarHeight * 0.5;
    pillarOuter.visible = showPillar;
    pillarOuter.renderOrder = 9;
    root.add(pillarOuter);

    const pillarInner = new THREE.Mesh(
      new THREE.CylinderGeometry(radius * 0.06, radius * 0.11, pillarHeight * 1.02, 16, 1, true),
      makeAdditiveMat(whiteGoldHex, showPillar ? 0.36 : 0.0, THREE.DoubleSide)
    );
    pillarInner.position.y = pillarHeight * 0.51;
    pillarInner.visible = showPillar;
    pillarInner.renderOrder = 10;
    root.add(pillarInner);

    // 5. Crisp floor-level rotating tactical ground mandala (unobstructive at foot height)
    const mandalaGroup = new THREE.Group();
    mandalaGroup.position.y = 0.08;
    const mandalaOp = isLocalCaster ? 0.3 : 0.48;
    const mandalaOuter = new THREE.Mesh(
      new THREE.RingGeometry(radius * 0.56, radius * 0.6, 48),
      makeAdditiveMat(primaryHex, mandalaOp, THREE.DoubleSide)
    );
    mandalaOuter.rotation.x = -Math.PI / 2;
    const mandalaInner = new THREE.Mesh(
      new THREE.RingGeometry(radius * 0.32, radius * 0.35, 36),
      makeAdditiveMat(whiteGoldHex, mandalaOp, THREE.DoubleSide)
    );
    mandalaInner.rotation.x = -Math.PI / 2;
    mandalaGroup.add(mandalaOuter, mandalaInner);

    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const spoke = new THREE.Mesh(
        new THREE.PlaneGeometry(0.1, radius * 0.54),
        makeAdditiveMat(i % 2 === 0 ? whiteGoldHex : secondaryHex, mandalaOp * 0.85, THREE.DoubleSide)
      );
      spoke.rotation.x = -Math.PI / 2;
      spoke.rotation.z = -a;
      spoke.position.set(Math.sin(a) * radius * 0.3, 0.015, Math.cos(a) * radius * 0.3);
      mandalaGroup.add(spoke);
    }
    root.add(mandalaGroup);

    // 6. Inclined orbital halos ONLY on remote world-pillar ultimates (never slicing across local player's eyes)
    const orbitalRings: ActiveBurstEffect['orbitalRings'] = [];
    if (showPillar) {
      const ringConfigs = [
        { r: radius * 0.34, tube: 0.06, y: 1.8, rx: 0.55, rz: 0.3, sx: 2.2, sy: 4.0, sz: 1.6, hex: whiteGoldHex },
        { r: radius * 0.48, tube: 0.05, y: 3.1, rx: -0.62, rz: -0.4, sx: -1.8, sy: -3.2, sz: 2.0, hex: primaryHex },
      ];
      for (const rc of ringConfigs) {
        const rMesh = new THREE.Mesh(
          new THREE.TorusGeometry(rc.r, rc.tube, 8, 36),
          makeAdditiveMat(rc.hex, 0.34, THREE.FrontSide)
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
    }

    // 7. Sleek outer-perimeter sparks (spawn away from camera core on local caster)
    const sparks: SparkShard[] = [];
    const sparkTotal = isLocalCaster ? 12 : Math.min(18, preset.sparkCount);
    for (let i = 0; i < sparkTotal; i++) {
      const angle = (i / sparkTotal) * Math.PI * 2 + (Math.random() - 0.5) * 0.2;
      const speed = radius * (isLocalCaster ? 0.55 : 0.7) + Math.random() * radius * 0.4;
      const shard = new THREE.Mesh(
        new THREE.OctahedronGeometry(isLocalCaster ? 0.07 : 0.1 + Math.random() * 0.06, 0),
        makeAdditiveMat(
          i % 3 === 0 ? whiteGoldHex : i % 2 === 0 ? primaryHex : secondaryHex,
          isLocalCaster ? 0.42 : 0.65,
          THREE.FrontSide
        )
      );
      shard.scale.set(0.5, 1.8, 0.5);
      const startR = isLocalCaster ? 1.5 : 0.6;
      shard.position.set(
        Math.cos(angle) * startR,
        isLocalCaster ? 0.16 + Math.random() * 0.22 : 0.55 + Math.random() * 0.75,
        Math.sin(angle) * startR
      );
      shard.renderOrder = 13;
      root.add(shard);
      sparks.push({
        mesh: shard,
        vx: Math.cos(angle) * speed,
        vy: isLocalCaster ? 1.4 + Math.random() * 1.8 : 3.2 + Math.random() * 4.5,
        vz: Math.sin(angle) * speed,
        spinX: (Math.random() - 0.5) * 8,
        spinY: (Math.random() - 0.5) * 8,
        gravity: 5.8,
        baseScale: isLocalCaster ? 0.7 : 0.85 + Math.random() * 0.35,
      });
    }

    // 8. Slender rising peripheral streaks (orbiting well clear of the camera on local caster)
    const risingStreaks: RisingStreak[] = [];
    const streakCount = isLocalCaster ? 6 : showPillar ? 10 : 6;
    for (let i = 0; i < streakCount; i++) {
      const angle = (i / streakCount) * Math.PI * 2;
      const orbitRadius = isLocalCaster
        ? Math.max(2.6, radius * (0.36 + (i % 3) * 0.12))
        : radius * (0.26 + (i % 4) * 0.12);
      const streakH = isLocalCaster ? 1.1 + (i % 2) * 0.5 : 1.6 + (i % 3) * 0.9;
      const streak = new THREE.Mesh(
        new THREE.CylinderGeometry(0.028, 0.048, streakH, 6, 1, true),
        makeAdditiveMat(i % 2 === 0 ? whiteGoldHex : primaryHex, isLocalCaster ? 0.26 : 0.42, THREE.DoubleSide)
      );
      const baseY = (i % 4) * 1.1;
      streak.position.set(Math.cos(angle) * orbitRadius, baseY + streakH * 0.5, Math.sin(angle) * orbitRadius);
      streak.renderOrder = 11;
      root.add(streak);
      risingStreaks.push({
        mesh: streak,
        angle,
        orbitRadius,
        orbitSpeed: (i % 2 === 0 ? 1 : -1) * (1.4 + (i % 3) * 0.45),
        riseSpeed: isLocalCaster ? 2.4 + (i % 3) * 0.8 : 3.8 + (i % 4) * 1.4,
        maxHeight: isLocalCaster ? 4.2 : showPillar ? Math.min(18, pillarHeight * 0.55) : 5.0,
        baseY,
      });
    }

    this.container.add(root);
    this.bursts.push({
      kind: 'ultimate',
      category: 'ultimate',
      isLocalCaster,
      showPillar,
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

    this.triggerFlashLight(
      opts.pos,
      primaryHex,
      isLocalCaster ? 2.2 : showPillar ? 6.5 : 3.5,
      isLocalCaster ? 12 : 22,
      Math.min(1.4, duration * 0.35)
    );
  }

  /**
   * High-impact, persistent 3D Energy Beam with crisp core, balanced plasma sheath,
   * and spinning accelerator rings spaced down the beam length without screen whiteout.
   */
  public spawnEnergyBeam(opts: EnergyBeamOptions): void {
    const dist = opts.start.distanceTo(opts.end);
    if (dist < 0.6) return;

    const isUltimate = Boolean(opts.isUltimate);
    const duration = Math.max(0.75, opts.durationSec ?? (isUltimate ? 2.2 : 1.0));
    const coreRadius = opts.coreRadius ?? (isUltimate ? 0.22 : 0.09);
    const sheathRadius = coreRadius * (isUltimate ? 2.35 : 2.1);
    const primaryHex = opts.colorHex;
    const secondaryHex = opts.secondaryHex ?? brightenHex(primaryHex, 0.45);
    const whiteCoreHex = brightenHex(primaryHex, 0.78);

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

    // Crisp inner core cylinder
    const coreMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(coreRadius, coreRadius, dist, 14, 1, true),
      makeAdditiveMat(whiteCoreHex, 0.78, THREE.DoubleSide)
    );
    coreMesh.renderOrder = 12;
    root.add(coreMesh);

    // Balanced outer plasma sheath cylinder
    const sheathMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(sheathRadius, sheathRadius * 1.12, dist, 16, 1, true),
      makeAdditiveMat(primaryHex, isUltimate ? 0.3 : 0.24, THREE.DoubleSide)
    );
    sheathMesh.renderOrder = 11;
    root.add(sheathMesh);

    // Accelerator energy rings along beam axis
    const rings: ActiveBeamEffect['rings'] = [];
    const ringCount = isUltimate ? Math.min(8, Math.max(4, Math.floor(dist / 6.0))) : Math.min(4, Math.max(2, Math.floor(dist / 8.0)));
    for (let i = 0; i < ringCount; i++) {
      const frac = ringCount === 1 ? 0 : i / (ringCount - 1) - 0.5;
      const rMesh = new THREE.Mesh(
        new THREE.TorusGeometry(sheathRadius * 1.25, isUltimate ? 0.055 : 0.032, 8, 22),
        makeAdditiveMat(i % 2 === 0 ? whiteCoreHex : secondaryHex, 0.52, THREE.FrontSide)
      );
      rMesh.rotation.x = Math.PI / 2;
      rMesh.position.y = frac * dist * 0.9;
      rMesh.renderOrder = 12;
      root.add(rMesh);
      rings.push({
        mesh: rMesh,
        baseScale: 0.75 + (i % 3) * 0.18,
        spin: (i % 2 === 0 ? 1 : -1) * (isUltimate ? 4.8 : 3.2),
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
      const localDamp = b.isLocalCaster ? 0.45 : 1.0;

      // Smooth fade-out envelope
      const fadeStart = isUlt ? 0.68 : 0.4;
      const env = t < fadeStart ? 1.0 : Math.max(0, 1 - (t - fadeStart) / (1 - fadeStart));
      const pulse = 0.88 + 0.12 * Math.sin(b.age * (isUlt ? 10.0 : 8.5));

      // Core ignition flash (strictly hidden on local casters; compact & fast-fading on remote impacts)
      if (b.coreMesh.visible) {
        const coreT = Math.min(1, b.age / (isUlt ? 0.48 : 0.26));
        const coreScale = isUlt
          ? 0.55 + (1 - Math.pow(1 - coreT, 3)) * (b.radius * 0.16)
          : 0.4 + (1 - Math.pow(1 - coreT, 3)) * (b.radius * 0.12);
        b.coreMesh.scale.setScalar(coreScale);
        b.coreMesh.rotation.y += safeDt * 3.4;
        b.coreMesh.rotation.x += safeDt * 2.0;
        setMeshOpacity(b.coreMesh, (isUlt ? 0.52 : 0.5) * Math.max(0, 1 - coreT * 0.92) * env);
      }

      // Shockwave dome sweep (hidden on local casters; subtle translucent shell on remote impacts)
      if (b.domeMesh.visible) {
        const domeT = Math.min(1, b.age / (isUlt ? 0.95 : 0.52));
        const domeScale = 0.22 + (1 - Math.pow(1 - domeT, 3)) * (b.radius * 0.98);
        b.domeMesh.scale.setScalar(domeScale);
        setMeshOpacity(b.domeMesh, (isUlt ? 0.16 : 0.18) * Math.max(0, 1 - domeT * 0.92) * env);
      }

      // Ground shockwave rings
      const ringT = Math.min(1, b.age / (isUlt ? 1.1 : 0.58));
      const ringScale = 0.35 + (1 - Math.pow(1 - ringT, 3)) * (b.radius * 1.08);
      b.groundRingPrimary.scale.setScalar(ringScale);
      setMeshOpacity(b.groundRingPrimary, (isUlt ? 0.6 : 0.58) * localDamp * Math.max(0, 1 - ringT * 0.88) * env);

      if (b.groundRingSecondary) {
        const secT = Math.min(1, b.age / (isUlt ? 1.45 : 0.78));
        const secScale = 0.28 + (1 - Math.pow(1 - secT, 2.4)) * (b.radius * 1.02);
        b.groundRingSecondary.scale.setScalar(secScale);
        setMeshOpacity(b.groundRingSecondary, (isUlt ? 0.5 : 0.46) * localDamp * (1 - secT * 0.78) * env);
      }

      // Ultimate repeating ground aftershock waves
      if (b.aftershockRing && isUlt) {
        const waveCycle = (b.age % 1.25) / 1.25;
        const waveScale = 0.28 + (1 - Math.pow(1 - waveCycle, 2.4)) * (b.radius * 1.12);
        b.aftershockRing.scale.setScalar(waveScale);
        setMeshOpacity(b.aftershockRing, 0.44 * localDamp * (1 - waveCycle) * env);
      }

      // Vertical energy pillar (ONLY when showPillar is explicitly enabled for world targets)
      if (b.showPillar && b.pillarOuter.visible) {
        const pillarRise = Math.min(1, b.age / (isUlt ? 0.32 : 0.22));
        const pillarRadiusScale = isUlt
          ? (0.76 + 0.24 * pillarRise) * (0.95 + 0.08 * Math.sin(b.age * 8.5))
          : (0.65 + 0.35 * t);
        b.pillarOuter.scale.set(pillarRadiusScale, Math.max(0.08, pillarRise), pillarRadiusScale);
        b.pillarOuter.rotation.y += safeDt * (isUlt ? 2.0 : 1.4);
        setMeshOpacity(b.pillarOuter, (isUlt ? 0.22 : 0.16) * env * pulse);

        if (b.pillarInner && b.pillarInner.visible) {
          const innerR = (0.88 + 0.12 * Math.sin(b.age * 12)) * (1 - t * 0.25);
          b.pillarInner.scale.set(innerR, Math.max(0.08, pillarRise), innerR);
          b.pillarInner.rotation.y -= safeDt * (isUlt ? 2.8 : 1.8);
          setMeshOpacity(b.pillarInner, (isUlt ? 0.36 : 0.24) * env * pulse);
        }
      }

      // Rotating Ultimate ground mandala (floor-level)
      if (b.mandalaGroup) {
        const mGrow = Math.min(1, b.age / 0.38);
        const mScale = 0.38 + (1 - Math.pow(1 - mGrow, 3)) * 0.65;
        b.mandalaGroup.scale.setScalar(mScale);
        b.mandalaGroup.rotation.y += safeDt * 1.15;
        b.mandalaGroup.traverse((ch) => {
          const m = ch as THREE.Mesh;
          if (m.isMesh) setMeshOpacity(m, (b.isLocalCaster ? 0.28 : 0.46) * env * pulse);
        });
      }

      // Inclined orbital halos (only present on remote impacts/world-pillar ults)
      for (let r = 0; r < b.orbitalRings.length; r++) {
        const orb = b.orbitalRings[r];
        orb.mesh.rotation.x += orb.spinX * safeDt;
        orb.mesh.rotation.y += orb.spinY * safeDt;
        orb.mesh.rotation.z += orb.spinZ * safeDt;
        const orbScale = isUlt
          ? 0.48 + Math.min(1, b.age / 0.42) * 0.58 * (0.95 + 0.06 * Math.sin(b.age * 7 + r))
          : 0.4 + Math.min(1, b.age / 0.45) * 0.85;
        orb.mesh.scale.setScalar(orbScale);
        setMeshOpacity(orb.mesh, 0.32 * env);
      }

      // Outward/upward sparks
      const sparkFade = Math.max(0, 1 - Math.min(1, b.age / (isUlt ? Math.min(2.2, b.duration * 0.55) : b.duration)));
      for (let s = 0; s < b.sparks.length; s++) {
        const sp = b.sparks[s];
        const drag = Math.exp(-2.3 * safeDt);
        sp.vx *= drag;
        sp.vz *= drag;
        sp.vy -= sp.gravity * safeDt;
        sp.mesh.position.x += sp.vx * safeDt;
        sp.mesh.position.y = Math.max(0.06, sp.mesh.position.y + sp.vy * safeDt);
        sp.mesh.position.z += sp.vz * safeDt;
        sp.mesh.rotation.x += sp.spinX * safeDt;
        sp.mesh.rotation.y += sp.spinY * safeDt;
        const sc = sp.baseScale * (0.35 + sparkFade * 0.68);
        sp.mesh.scale.set(sc * 0.5, sc * (isUlt ? 1.8 : 1.45), sc * 0.5);
        setMeshOpacity(sp.mesh, sparkFade * (b.isLocalCaster ? 0.42 : 0.65));
      }

      // Rising peripheral light streaks
      for (let k = 0; k < b.risingStreaks.length; k++) {
        const st = b.risingStreaks[k];
        st.angle += st.orbitSpeed * safeDt;
        const hPos = (st.baseY + b.age * st.riseSpeed) % st.maxHeight;
        st.mesh.position.set(
          Math.cos(st.angle) * st.orbitRadius,
          hPos + 0.6,
          Math.sin(st.angle) * st.orbitRadius
        );
        const hFade = Math.sin((hPos / st.maxHeight) * Math.PI);
        setMeshOpacity(st.mesh, (b.isLocalCaster ? 0.24 : 0.42) * hFade * env);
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
