import * as THREE from 'three';
import type { Team } from './types';
import {
  animateAbilityObject,
  buildAbilityWallModel,
  buildDeployableModel,
  orientAbilityProjectileAlongVelocity,
  setAbilityObjectOpacity,
} from './abilityModels';

/**
 * Centralized tunable configuration for the 3 custom playable agents:
 * - OISHI (ユリ     / Sentinel)
 * - ITO   (シンペイ / Initiator)
 * - UBE   (ウベ     / Controller)
 * Separated from rendering so future 5v5 authoritative server can share exact rules.
 */
export const CUSTOM_ABILITY_CONFIG = {
  oishi: {
    ultMaxPoints: 7,
    bugTrap: {
      radius: 4.8,
      stealthRadius: 4.2,
      hp: 60,
      damage: 25,
      duration: 40,
      slowSec: 3.0,
      slowMult: 0.48,
      reconSec: 3.0,
      vulnerableSec: 3.0,
      vulnerableMult: 1.25,
    },
    firewall: {
      width: 7.6,
      height: 3.1,
      thickness: 0.35,
      hp: 420,
      duration: 15,
      touchSlowSec: 1.0,
      touchReconSec: 1.4,
    },
    systemRecovery: { healHp: 70, healShield: 30, allyRange: 24, vfxDuration: 2.0 },
    happyCampus: {
      radius: 12.0,
      duration: 12,
      fireRateMult: 0.72,
      reloadMult: 0.65,
      moveSpeedMult: 1.24,
      regenPerSec: 15,
      enemySlowMult: 0.8,
      sweepInterval: 2.6,
      sweepReconSec: 2.2,
    },
  },
  ito: {
    ultMaxPoints: 8,
    solutionPitch: { speed: 26, radius: 24, fuseSec: 0.72, blindSec: 2.4, slowRadius: 8.5, slowSec: 1.2 },
    voiceSonar: { range: 30, halfAngleRad: 0.68, pulses: 3, pulseInterval: 1.25, reconSec: 3.0, slowSec: 1.4 },
    tailwindCheer: {
      length: 16,
      width: 3.8,
      duration: 10,
      moveSpeedMult: 1.38,
      fireRateMult: 0.84,
      reloadMult: 0.78,
    },
    liveBroadcast: {
      radius: 15,
      duration: 11,
      vulnerableMult: 1.45,
      sweepInterval: 3.2,
      sweepReconSec: 2.5,
    },
  },
  ube: {
    ultMaxPoints: 7,
    wideBlock: { width: 9.6, height: 3.4, thickness: 0.55, hp: 500, duration: 16, deploySlowRadius: 5.5, deploySlowSec: 1.2 },
    intimidatingSmile: {
      speed: 25,
      radius: 5.8,
      damage: 25,
      debuffSec: 5.0,
      slowSec: 2.0,
      spreadMult: 2.4,
    },
    horizonSmoke: { count: 3, spacing: 4.8, radius: 3.0, duration: 12.0 },
    absoluteTpose: {
      radius: 10.5,
      duration: 12,
      enemySlowMult: 0.82,
      allyMoveSpeedMult: 1.22,
      allyFireRateMult: 0.82,
    },
  },
} as const;

export interface CustomActorRef {
  id: string;
  team: Team;
  alive: boolean;
  pos: THREE.Vector3;
  hp?: number;
  maxHp?: number;
  reconTimer: number;
  blindTimer: number;
  slowTimer?: number;
  spreadDebuffTimer?: number;
  vulnerableTimer?: number;
}

export interface CustomEntityModifiers {
  moveSpeedMult: number;
  fireRateMult: number;
  reloadMult: number;
  spreadMult: number;
  incomingDamageMult: number;
  debuffImmune: boolean;
  minimapJammed: boolean;
  audioMasked: boolean;
  disarmedToMelee: boolean;
}

export interface CustomUpdateCallbacks {
  onBugTrapAlert: (pos: THREE.Vector3) => void;
  onSolutionFlash: (pos: THREE.Vector3) => void;
  onSonarPulse: () => void;
  onSmileImpact: (pos: THREE.Vector3) => void;
  onDamageActor?: (actor: CustomActorRef, amount: number, sourceName: string, ownerTeam: Team) => void;
  onDamagePlayer?: (amount: number, sourcePos: THREE.Vector3, sourceName: string) => void;
  onHealPlayer?: (amount: number) => void;
}

interface BugTrapNode {
  ownerTeam: Team;
  pos: THREE.Vector3;
  mesh: THREE.Group;
  hp: number;
  life: number;
  triggered: boolean;
}

interface BarrierWallNode {
  kind: 'firewall' | 'wide_block';
  ownerTeam: Team;
  mesh: THREE.Object3D;
  center: THREE.Vector3;
  baseY: number;
  yaw: number;
  halfW: number;
  halfD: number;
  height: number;
  hp: number;
  maxHp: number;
  life: number;
  maxLife: number;
  deployElapsed: number;
  hitFlashTimer: number;
}

interface SupportFieldNode {
  ownerTeam: Team;
  pos: THREE.Vector3;
  radius: number;
  mesh: THREE.Group;
  life: number;
  maxLife: number;
  sweepTimer: number;
  sweepProgress: number;
}

interface WindTunnelNode {
  ownerTeam: Team;
  origin: THREE.Vector3;
  dir: THREE.Vector3;
  length: number;
  halfWidth: number;
  mesh: THREE.Group;
  life: number;
  maxLife: number;
  scrollOffset: number;
}

interface BroadcastZoneNode {
  ownerTeam: Team;
  pos: THREE.Vector3;
  radius: number;
  mesh: THREE.Group;
  life: number;
  maxLife: number;
  sweepTimer: number;
  sweepProgress: number;
}

interface TposeDomeNode {
  ownerTeam: Team;
  pos: THREE.Vector3;
  radius: number;
  mesh: THREE.Object3D;
  life: number;
  maxLife: number;
}

interface SonarWaveNode {
  ownerTeam: Team;
  origin: THREE.Vector3;
  dir: THREE.Vector3;
  pulsesLeft: number;
  pulseCooldown: number;
  waveMesh: THREE.Group;
  ringRadius: number;
  life: number;
}

interface CustomProjectileNode {
  kind: 'solution_pitch' | 'intimidating_smile';
  ownerTeam: Team;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  mesh: THREE.Object3D;
  life: number;
  elapsed: number;
}

interface TransientBurstNode {
  kind: 'ring' | 'heal_ring' | 'beam';
  mesh: THREE.Object3D;
  life: number;
  maxLife: number;
  startScale: number;
  endScale: number;
  followActor?: CustomActorRef;
  followPlayer?: boolean;
}

// Module-level scratch vectors to guarantee ZERO per-frame allocations
const _vA = new THREE.Vector3();
const _vB = new THREE.Vector3();
const _rayLocal = new THREE.Vector3();
const _tmpColor = new THREE.Color();

function disposeGroupClean(scene: THREE.Scene, obj: THREE.Object3D): void {
  scene.remove(obj);
  obj.traverse((child) => {
    const m = child as THREE.Mesh;
    if (m.geometry) m.geometry.dispose();
    if (m.material) {
      if (Array.isArray(m.material)) m.material.forEach((mm) => mm.dispose());
      else m.material.dispose();
    }
  });
}

export class CustomAbilityManager {
  private scene: THREE.Scene;
  private bugTraps: BugTrapNode[] = [];
  private walls: BarrierWallNode[] = [];
  private supportFields: SupportFieldNode[] = [];
  private windTunnels: WindTunnelNode[] = [];
  private broadcastZones: BroadcastZoneNode[] = [];
  private tposeDomes: TposeDomeNode[] = [];
  private sonarWaves: SonarWaveNode[] = [];
  private projectiles: CustomProjectileNode[] = [];
  private transientBursts: TransientBurstNode[] = [];

  // Player timed debuffs from custom abilities
  public playerSlowTimer = 0;
  public playerSpreadDebuffTimer = 0;
  public playerVulnerableTimer = 0;

  constructor(scene: THREE.Scene) {
    this.scene = scene;
  }

  private spawnExpandingRing(
    pos: THREE.Vector3,
    color: number,
    endRadius: number,
    duration = 0.55,
    includePillar = false
  ): void {
    const grp = new THREE.Group();
    grp.position.set(pos.x, Math.max(0.06, pos.y + 0.06), pos.z);
    const ringMat = new THREE.MeshBasicMaterial({
      color,
      transparent: true,
      opacity: 0.85,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.74, 1.0, 32), ringMat);
    ring.rotation.x = -Math.PI / 2;
    grp.add(ring);

    const innerRingMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.6,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const innerRing = new THREE.Mesh(new THREE.RingGeometry(0.42, 0.54, 24), innerRingMat);
    innerRing.rotation.x = -Math.PI / 2;
    innerRing.position.y = 0.04;
    grp.add(innerRing);

    if (includePillar) {
      const pillarMat = new THREE.MeshBasicMaterial({
        color,
        transparent: true,
        opacity: 0.34,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      const pillar = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.55, 2.8, 16, 1, true), pillarMat);
      pillar.position.y = 1.4;
      grp.add(pillar);
    }

    this.scene.add(grp);
    this.transientBursts.push({
      kind: 'ring',
      mesh: grp,
      life: duration,
      maxLife: duration,
      startScale: 0.25,
      endScale: endRadius,
    });
  }

  public spawnSystemRecoveryVfx(
    targetPos: THREE.Vector3,
    casterPos?: THREE.Vector3,
    followActor?: CustomActorRef,
    followPlayer = false
  ): void {
    const dur = CUSTOM_ABILITY_CONFIG.oishi.systemRecovery.vfxDuration;
    const g = buildDeployableModel('custom_system_recovery', 0x34d399, 0x67e8f9);
    g.position.set(targetPos.x, Math.max(0, targetPos.y), targetPos.z);
    this.scene.add(g);
    this.transientBursts.push({
      kind: 'heal_ring',
      mesh: g,
      life: dur,
      maxLife: dur,
      startScale: 1,
      endScale: 1,
      followActor,
      followPlayer,
    });

    // Optional tethered emerald data-link beam when healing a teammate at range
    if (casterPos && casterPos.distanceToSquared(targetPos) > 1.2) {
      const from = _vA.set(casterPos.x, casterPos.y + 1.25, casterPos.z);
      const to = _vB.set(targetPos.x, targetPos.y + 1.15, targetPos.z);
      const dist = from.distanceTo(to);
      const beam = new THREE.Mesh(
        new THREE.CylinderGeometry(0.032, 0.032, dist, 8, 1, true),
        new THREE.MeshBasicMaterial({
          color: 0x34d399,
          transparent: true,
          opacity: 0.72,
          side: THREE.DoubleSide,
          depthWrite: false,
        })
      );
      beam.position.copy(from).add(to).multiplyScalar(0.5);
      beam.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), to.clone().sub(from).normalize());
      this.scene.add(beam);
      this.transientBursts.push({
        kind: 'beam',
        mesh: beam,
        life: 0.55,
        maxLife: 0.55,
        startScale: 1,
        endScale: 1,
      });
    }
  }

  public spawnBugTrap(pos: THREE.Vector3, ownerTeam: Team): void {
    const g = buildDeployableModel('custom_bug_trap', 0x22d3ee, 0x0891b2);
    g.position.set(pos.x, Math.max(0, pos.y), pos.z);
    this.scene.add(g);
    this.spawnExpandingRing(pos, 0x22d3ee, 1.35, 0.35);
    this.bugTraps.push({
      ownerTeam,
      pos: new THREE.Vector3(pos.x, Math.max(0, pos.y), pos.z),
      mesh: g,
      hp: CUSTOM_ABILITY_CONFIG.oishi.bugTrap.hp,
      life: CUSTOM_ABILITY_CONFIG.oishi.bugTrap.duration,
      triggered: false,
    });
  }

  public spawnWall(
    kind: 'firewall' | 'wide_block',
    pos: THREE.Vector3,
    yaw: number,
    ownerTeam: Team
  ): void {
    const cfg =
      kind === 'firewall'
        ? CUSTOM_ABILITY_CONFIG.oishi.firewall
        : CUSTOM_ABILITY_CONFIG.ube.wideBlock;

    const mesh = buildAbilityWallModel(
      kind === 'firewall' ? 'custom_firewall' : 'custom_wide_block',
      cfg.width,
      cfg.height,
      cfg.thickness,
      kind === 'firewall' ? 0x22d3ee : 0x6366f1,
      kind === 'firewall' ? 0x06b6d4 : 0x38bdf8
    );
    const baseY = Math.max(0, pos.y);
    mesh.position.set(pos.x, baseY + cfg.height * 0.05, pos.z);
    mesh.scale.set(1, 0.08, 1);
    mesh.rotation.y = yaw;
    mesh.userData.customBarrierKind = kind;
    this.scene.add(mesh);

    if (kind === 'wide_block') {
      this.spawnExpandingRing(pos, 0x818cf8, CUSTOM_ABILITY_CONFIG.ube.wideBlock.deploySlowRadius, 0.48);
    } else {
      this.spawnExpandingRing(pos, 0x22d3ee, 3.2, 0.38);
    }

    this.walls.push({
      kind,
      ownerTeam,
      mesh,
      center: new THREE.Vector3(pos.x, baseY + cfg.height / 2, pos.z),
      baseY,
      yaw,
      halfW: cfg.width / 2,
      halfD: cfg.thickness / 2,
      height: cfg.height,
      hp: cfg.hp,
      maxHp: cfg.hp,
      life: cfg.duration,
      maxLife: cfg.duration,
      deployElapsed: 0,
      hitFlashTimer: 0,
    });
  }

  public spawnHappyCampus(pos: THREE.Vector3, ownerTeam: Team): void {
    const cfg = CUSTOM_ABILITY_CONFIG.oishi.happyCampus;
    const r = cfg.radius;
    const g = buildDeployableModel('custom_happy_campus', 0x34d399, 0x22d3ee, undefined, { radius: r });
    g.position.set(pos.x, Math.max(0, pos.y), pos.z);
    this.scene.add(g);
    this.spawnExpandingRing(pos, 0x34d399, r, 0.65, true);

    this.supportFields.push({
      ownerTeam,
      pos: new THREE.Vector3(pos.x, Math.max(0, pos.y), pos.z),
      radius: r,
      mesh: g,
      life: cfg.duration,
      maxLife: cfg.duration,
      sweepTimer: 0.3,
      sweepProgress: 0,
    });
  }

  public spawnProjectile(
    kind: 'solution_pitch' | 'intimidating_smile',
    origin: THREE.Vector3,
    dir: THREE.Vector3,
    ownerTeam: Team
  ): void {
    const speed =
      kind === 'solution_pitch'
        ? CUSTOM_ABILITY_CONFIG.ito.solutionPitch.speed
        : CUSTOM_ABILITY_CONFIG.ube.intimidatingSmile.speed;

    const mesh = buildDeployableModel(
      kind === 'solution_pitch' ? 'custom_solution_pitch' : 'custom_intimidating_smile',
      kind === 'solution_pitch' ? 0xfef08a : 0xf472b6,
      kind === 'solution_pitch' ? 0x38bdf8 : 0x818cf8
    );
    mesh.position.copy(origin);
    this.scene.add(mesh);

    const vel = dir.clone().normalize().multiplyScalar(speed);
    orientAbilityProjectileAlongVelocity(mesh, origin, vel);

    this.projectiles.push({
      kind,
      ownerTeam,
      pos: origin.clone(),
      vel,
      mesh,
      life: kind === 'solution_pitch' ? CUSTOM_ABILITY_CONFIG.ito.solutionPitch.fuseSec : 1.75,
      elapsed: 0,
    });
  }

  public spawnVoiceSonar(origin: THREE.Vector3, dir: THREE.Vector3, ownerTeam: Team): void {
    const flatDir = new THREE.Vector3(dir.x, 0, dir.z);
    if (flatDir.lengthSq() < 0.0001) flatDir.set(0, 0, -1);
    flatDir.normalize();

    const waveMesh = buildDeployableModel('custom_voice_sonar', 0x38bdf8, 0xbae6fd);
    waveMesh.position.set(origin.x, Math.max(0, origin.y), origin.z);
    waveMesh.rotation.y = Math.atan2(-flatDir.x, -flatDir.z);
    this.scene.add(waveMesh);

    const sonarCfg = CUSTOM_ABILITY_CONFIG.ito.voiceSonar;
    this.sonarWaves.push({
      ownerTeam,
      origin: origin.clone(),
      dir: flatDir,
      pulsesLeft: sonarCfg.pulses,
      pulseCooldown: 0.04,
      waveMesh,
      ringRadius: 1.0,
      life: sonarCfg.pulses * sonarCfg.pulseInterval + 0.55,
    });
  }

  public spawnTailwindCheer(origin: THREE.Vector3, dir: THREE.Vector3, ownerTeam: Team): void {
    const cfg = CUSTOM_ABILITY_CONFIG.ito.tailwindCheer;
    const flatDir = new THREE.Vector3(dir.x, 0, dir.z);
    if (flatDir.lengthSq() < 0.0001) flatDir.set(0, 0, -1);
    flatDir.normalize();

    const g = buildDeployableModel('custom_tailwind_cheer', 0x38bdf8, 0xe0f2fe, undefined, {
      width: cfg.width,
      length: cfg.length,
    });
    g.position.set(origin.x, Math.max(0, origin.y), origin.z);
    g.rotation.y = Math.atan2(-flatDir.x, -flatDir.z);
    this.scene.add(g);

    this.windTunnels.push({
      ownerTeam,
      origin: new THREE.Vector3(origin.x, Math.max(0, origin.y), origin.z),
      dir: flatDir,
      length: cfg.length,
      halfWidth: cfg.width / 2,
      mesh: g,
      life: cfg.duration,
      maxLife: cfg.duration,
      scrollOffset: 0,
    });
  }

  public spawnLiveBroadcast(pos: THREE.Vector3, ownerTeam: Team): void {
    const cfg = CUSTOM_ABILITY_CONFIG.ito.liveBroadcast;
    const r = cfg.radius;
    const g = buildDeployableModel('custom_live_broadcast', 0xf43f5e, 0xfbbf24, undefined, { radius: r });
    g.position.set(pos.x, Math.max(0, pos.y), pos.z);
    this.scene.add(g);
    this.spawnExpandingRing(pos, 0xf43f5e, r, 0.7, true);

    this.broadcastZones.push({
      ownerTeam,
      pos: new THREE.Vector3(pos.x, Math.max(0, pos.y), pos.z),
      radius: r,
      mesh: g,
      life: cfg.duration,
      maxLife: cfg.duration,
      sweepTimer: 0.25,
      sweepProgress: 0,
    });
  }

  public spawnAbsoluteTpose(pos: THREE.Vector3, ownerTeam: Team): void {
    const cfg = CUSTOM_ABILITY_CONFIG.ube.absoluteTpose;
    const r = cfg.radius;
    const mesh = buildDeployableModel('custom_tpose_dome', 0x4f46e5, 0xa5b4fc, undefined, { radius: r });
    mesh.position.set(pos.x, Math.max(0, pos.y) + 1.2, pos.z);
    this.scene.add(mesh);
    this.spawnExpandingRing(pos, 0x818cf8, r, 0.75, true);

    this.tposeDomes.push({
      ownerTeam,
      pos: new THREE.Vector3(pos.x, Math.max(0, pos.y), pos.z),
      radius: r,
      mesh,
      life: cfg.duration,
      maxLife: cfg.duration,
    });
  }

  /**
   * Check whether a bullet segment hits an active Firewall, Wide Block, or enemy Bug Trap.
   * Firewall lets ally bullets pass through freely while blocking & absorbing enemy bullets!
   */
  public checkBulletAgainstBarriers(
    origin: THREE.Vector3,
    dir: THREE.Vector3,
    maxDist: number,
    shooterTeam: Team,
    bulletDamage: number
  ): { blocked: boolean; hitPoint?: THREE.Vector3; dist?: number; destroyed?: boolean; color?: number } {
    if (this.walls.length === 0 && this.bugTraps.length === 0) return { blocked: false };

    let closestDist = maxDist;
    let hitWall: BarrierWallNode | null = null;
    let hitTrap: BugTrapNode | null = null;

    for (let i = 0; i < this.walls.length; i++) {
      const w = this.walls[i];
      // Firewall allows ally bullets to pass right through
      if (w.kind === 'firewall' && w.ownerTeam === shooterTeam) continue;

      const cos = Math.cos(-w.yaw);
      const sin = Math.sin(-w.yaw);
      const ox = origin.x - w.center.x;
      const oy = origin.y - w.center.y;
      const oz = origin.z - w.center.z;

      const lox = ox * cos - oz * sin;
      const loz = ox * sin + oz * cos;
      const ldx = dir.x * cos - dir.z * sin;
      const ldz = dir.x * sin + dir.z * cos;

      if (Math.abs(ldz) < 0.0001) continue;
      const t = -loz / ldz;
      if (t <= 0.05 || t >= closestDist) continue;

      const hitX = lox + ldx * t;
      const hitY = oy + dir.y * t;
      if (Math.abs(hitX) <= w.halfW && Math.abs(hitY) <= w.height * 0.5) {
        closestDist = t;
        hitWall = w;
        hitTrap = null;
      }
    }

    // Enemy bullets can also shoot and destroy Bug Traps (sphere hit test r = 0.44m)
    const trapHitRadiusSq = 0.44 * 0.44;
    for (let i = 0; i < this.bugTraps.length; i++) {
      const tr = this.bugTraps[i];
      if (tr.ownerTeam === shooterTeam) continue;
      const tx = tr.pos.x - origin.x;
      const ty = tr.pos.y + 0.16 - origin.y;
      const tz = tr.pos.z - origin.z;
      const proj = tx * dir.x + ty * dir.y + tz * dir.z;
      if (proj <= 0.05 || proj >= closestDist) continue;
      const distSq = tx * tx + ty * ty + tz * tz - proj * proj;
      if (distSq <= trapHitRadiusSq) {
        closestDist = proj;
        hitTrap = tr;
        hitWall = null;
      }
    }

    if (hitTrap) {
      hitTrap.hp -= Math.max(15, bulletDamage);
      let destroyed = false;
      if (hitTrap.hp <= 0) {
        destroyed = true;
        this.spawnExpandingRing(hitTrap.pos, 0x22d3ee, 1.5, 0.32);
        disposeGroupClean(this.scene, hitTrap.mesh);
        const idx = this.bugTraps.indexOf(hitTrap);
        if (idx >= 0) this.bugTraps.splice(idx, 1);
      }
      _rayLocal.copy(origin).addScaledVector(dir, closestDist);
      return { blocked: true, hitPoint: _rayLocal.clone(), dist: closestDist, destroyed, color: 0x22d3ee };
    }

    if (!hitWall) return { blocked: false };

    hitWall.hp -= Math.max(10, bulletDamage);
    hitWall.hitFlashTimer = 0.15;
    let destroyed = false;
    const hitColor = hitWall.kind === 'firewall' ? 0x22d3ee : 0x818cf8;
    if (hitWall.hp <= 0) {
      destroyed = true;
      this.spawnExpandingRing(hitWall.center, hitColor, 3.8, 0.45);
      disposeGroupClean(this.scene, hitWall.mesh);
      const idx = this.walls.indexOf(hitWall);
      if (idx >= 0) this.walls.splice(idx, 1);
    }

    _rayLocal.copy(origin).addScaledVector(dir, closestDist);
    return { blocked: true, hitPoint: _rayLocal.clone(), dist: closestDist, destroyed, color: hitColor };
  }

  /**
   * Push entity out of solid Wide Block barriers.
   */
  public resolveWallCollision(pos: THREE.Vector3, radius: number): void {
    for (let i = 0; i < this.walls.length; i++) {
      const w = this.walls[i];
      if (w.kind !== 'wide_block') continue;
      const cos = Math.cos(-w.yaw);
      const sin = Math.sin(-w.yaw);
      const dx = pos.x - w.center.x;
      const dz = pos.z - w.center.z;
      const lx = dx * cos - dz * sin;
      const lz = dx * sin + dz * cos;
      const padW = w.halfW + radius;
      const padD = w.halfD + radius;
      if (Math.abs(lx) < padW && Math.abs(lz) < padD) {
        const pushZ = lz >= 0 ? padD - lz : -(padD + lz);
        const worldPushX = -Math.sin(-w.yaw) * pushZ;
        const worldPushZ = Math.cos(-w.yaw) * pushZ;
        pos.x += worldPushX;
        pos.z += worldPushZ;
      }
    }
  }

  public getEntityModifiers(
    pos: THREE.Vector3,
    team: Team,
    isPlayer: boolean,
    actor?: CustomActorRef
  ): CustomEntityModifiers {
    let moveSpeedMult = 1.0;
    let fireRateMult = 1.0;
    let reloadMult = 1.0;
    let spreadMult = 1.0;
    let incomingDamageMult = 1.0;
    let debuffImmune = false;
    let minimapJammed = false;
    let audioMasked = false;
    let disarmedToMelee = false;

    // 1. Yuri X (System Overdrive): Ally combat overdrive + debuff immunity; enemy slight slow
    const hcCfg = CUSTOM_ABILITY_CONFIG.oishi.happyCampus;
    for (let i = 0; i < this.supportFields.length; i++) {
      const f = this.supportFields[i];
      const dx = pos.x - f.pos.x;
      const dz = pos.z - f.pos.z;
      if (dx * dx + dz * dz <= f.radius * f.radius) {
        if (f.ownerTeam === team) {
          debuffImmune = true;
          moveSpeedMult = Math.max(moveSpeedMult, hcCfg.moveSpeedMult);
          fireRateMult = Math.min(fireRateMult, hcCfg.fireRateMult);
          reloadMult = Math.min(reloadMult, hcCfg.reloadMult);
        } else {
          moveSpeedMult *= hcCfg.enemySlowMult;
        }
      }
    }

    // 2. Shinpei E (Tailwind Boost): Ally wind corridor speed + fire rate + reload boost
    const twCfg = CUSTOM_ABILITY_CONFIG.ito.tailwindCheer;
    for (let i = 0; i < this.windTunnels.length; i++) {
      const wt = this.windTunnels[i];
      if (wt.ownerTeam !== team) continue;
      const rx = pos.x - wt.origin.x;
      const rz = pos.z - wt.origin.z;
      const along = rx * wt.dir.x + rz * wt.dir.z;
      if (along >= -0.6 && along <= wt.length + 0.4) {
        const perp = Math.abs(rx * -wt.dir.z + rz * wt.dir.x);
        if (perp <= wt.halfWidth) {
          moveSpeedMult = Math.max(moveSpeedMult, twCfg.moveSpeedMult);
          fireRateMult = Math.min(fireRateMult, twCfg.fireRateMult);
          reloadMult = Math.min(reloadMult, twCfg.reloadMult);
        }
      }
    }

    // 3. Shinpei X (Live Broadcast): Enemy jamming + audio mask + 1.45x vulnerable
    if (!debuffImmune) {
      for (let i = 0; i < this.broadcastZones.length; i++) {
        const bz = this.broadcastZones[i];
        if (bz.ownerTeam !== team) {
          const dx = pos.x - bz.pos.x;
          const dz = pos.z - bz.pos.z;
          if (dx * dx + dz * dz <= bz.radius * bz.radius) {
            minimapJammed = true;
            audioMasked = true;
            incomingDamageMult = Math.max(
              incomingDamageMult,
              CUSTOM_ABILITY_CONFIG.ito.liveBroadcast.vulnerableMult
            );
          }
        }
      }
    }

    // 4. Ube X (Absolute T-Pose): Enemies forced to melee & slowed; allies gain domain boost
    const tpCfg = CUSTOM_ABILITY_CONFIG.ube.absoluteTpose;
    for (let i = 0; i < this.tposeDomes.length; i++) {
      const d = this.tposeDomes[i];
      const dx = pos.x - d.pos.x;
      const dz = pos.z - d.pos.z;
      if (dx * dx + dz * dz <= d.radius * d.radius) {
        if (d.ownerTeam !== team) {
          disarmedToMelee = true;
          if (!debuffImmune) moveSpeedMult *= tpCfg.enemySlowMult;
        } else {
          moveSpeedMult = Math.max(moveSpeedMult, tpCfg.allyMoveSpeedMult);
          fireRateMult = Math.min(fireRateMult, tpCfg.allyFireRateMult);
        }
      }
    }

    // 5. Timed debuffs (Bug Trap slow/vulnerable & Pressure Smile spread)
    if (!debuffImmune) {
      if (isPlayer) {
        if (this.playerSlowTimer > 0) {
          moveSpeedMult *= CUSTOM_ABILITY_CONFIG.oishi.bugTrap.slowMult;
        }
        if (this.playerSpreadDebuffTimer > 0) {
          spreadMult *= CUSTOM_ABILITY_CONFIG.ube.intimidatingSmile.spreadMult;
        }
        if (this.playerVulnerableTimer > 0) {
          incomingDamageMult = Math.max(
            incomingDamageMult,
            CUSTOM_ABILITY_CONFIG.oishi.bugTrap.vulnerableMult
          );
        }
      } else if (actor) {
        if ((actor.slowTimer ?? 0) > 0) {
          moveSpeedMult *= CUSTOM_ABILITY_CONFIG.oishi.bugTrap.slowMult;
        }
        if ((actor.spreadDebuffTimer ?? 0) > 0) {
          spreadMult *= CUSTOM_ABILITY_CONFIG.ube.intimidatingSmile.spreadMult;
        }
        if ((actor.vulnerableTimer ?? 0) > 0) {
          incomingDamageMult = Math.max(
            incomingDamageMult,
            CUSTOM_ABILITY_CONFIG.oishi.bugTrap.vulnerableMult
          );
        }
      }
    }

    return {
      moveSpeedMult,
      fireRateMult,
      reloadMult,
      spreadMult,
      incomingDamageMult,
      debuffImmune,
      minimapJammed,
      audioMasked,
      disarmedToMelee,
    };
  }

  public update(
    dt: number,
    actors: CustomActorRef[],
    playerPos: THREE.Vector3,
    playerTeam: Team,
    callbacks: CustomUpdateCallbacks
  ): void {
    const elapsedSec = performance.now() * 0.001;

    if (this.playerSlowTimer > 0) this.playerSlowTimer = Math.max(0, this.playerSlowTimer - dt);
    if (this.playerSpreadDebuffTimer > 0) {
      this.playerSpreadDebuffTimer = Math.max(0, this.playerSpreadDebuffTimer - dt);
    }
    if (this.playerVulnerableTimer > 0) {
      this.playerVulnerableTimer = Math.max(0, this.playerVulnerableTimer - dt);
    }

    for (let i = 0; i < actors.length; i++) {
      const a = actors[i];
      if ((a.slowTimer ?? 0) > 0) a.slowTimer = Math.max(0, (a.slowTimer ?? 0) - dt);
      if ((a.spreadDebuffTimer ?? 0) > 0) {
        a.spreadDebuffTimer = Math.max(0, (a.spreadDebuffTimer ?? 0) - dt);
      }
      if ((a.vulnerableTimer ?? 0) > 0) {
        a.vulnerableTimer = Math.max(0, (a.vulnerableTimer ?? 0) - dt);
      }
    }

    // 1. Bug Traps (stealth to distant enemies, EMP glitch burst on trigger)
    const trapCfg = CUSTOM_ABILITY_CONFIG.oishi.bugTrap;
    const trapRSq = trapCfg.radius * trapCfg.radius;
    const stealthRSq = trapCfg.stealthRadius * trapCfg.stealthRadius;
    for (let i = this.bugTraps.length - 1; i >= 0; i--) {
      const t = this.bugTraps[i];
      t.life -= dt;
      animateAbilityObject(t.mesh, dt, elapsedSec);

      // Stealth visibility: enemies only see armed Bug Trap when within stealthRadius (or after trigger)
      if (playerTeam !== t.ownerTeam && !t.triggered) {
        const pdx = playerPos.x - t.pos.x;
        const pdz = playerPos.z - t.pos.z;
        t.mesh.visible = pdx * pdx + pdz * pdz <= stealthRSq;
      } else {
        t.mesh.visible = true;
      }

      if (!t.triggered) {
        let shouldTrigger = false;
        for (let j = 0; j < actors.length; j++) {
          const a = actors[j];
          if (!a.alive || a.team === t.ownerTeam) continue;
          const dx = a.pos.x - t.pos.x;
          const dz = a.pos.z - t.pos.z;
          if (dx * dx + dz * dz <= trapRSq) {
            shouldTrigger = true;
            break;
          }
        }
        if (!shouldTrigger && playerTeam !== t.ownerTeam) {
          const dx = playerPos.x - t.pos.x;
          const dz = playerPos.z - t.pos.z;
          if (dx * dx + dz * dz <= trapRSq) {
            shouldTrigger = true;
          }
        }

        if (shouldTrigger) {
          t.triggered = true;
          t.mesh.visible = true;
          t.life = Math.min(t.life, 0.65);
          this.spawnExpandingRing(t.pos, 0x22d3ee, trapCfg.radius, 0.55, true);
          this.spawnExpandingRing(t.pos, 0xf43f5e, trapCfg.radius * 0.72, 0.42);
          // Switch core to crimson alert glow
          t.mesh.traverse((child) => {
            if (child.userData?.isAlertCore) {
              const m = (child as THREE.Mesh).material as THREE.MeshStandardMaterial;
              if (m?.color) m.color.setHex(0xf43f5e);
              if (m?.emissive) m.emissive.setHex(0xf43f5e);
            }
          });
          // Apply AoE EMP damage + slow + reveal + vulnerable to all enemies in radius
          for (let j = 0; j < actors.length; j++) {
            const a = actors[j];
            if (!a.alive || a.team === t.ownerTeam) continue;
            const dx = a.pos.x - t.pos.x;
            const dz = a.pos.z - t.pos.z;
            if (dx * dx + dz * dz <= trapRSq) {
              a.slowTimer = Math.max(a.slowTimer ?? 0, trapCfg.slowSec);
              a.reconTimer = Math.max(a.reconTimer, trapCfg.reconSec);
              a.vulnerableTimer = Math.max(a.vulnerableTimer ?? 0, trapCfg.vulnerableSec);
              callbacks.onDamageActor?.(a, trapCfg.damage, 'バグトラップ', t.ownerTeam);
            }
          }
          if (playerTeam !== t.ownerTeam) {
            const dx = playerPos.x - t.pos.x;
            const dz = playerPos.z - t.pos.z;
            if (dx * dx + dz * dz <= trapRSq) {
              this.playerSlowTimer = Math.max(this.playerSlowTimer, trapCfg.slowSec);
              this.playerVulnerableTimer = Math.max(this.playerVulnerableTimer, trapCfg.vulnerableSec);
              callbacks.onDamagePlayer?.(trapCfg.damage, t.pos, 'バグトラップ');
            }
          }
          callbacks.onBugTrapAlert(t.pos);
        }
      }

      if (t.life <= 0) {
        disposeGroupClean(this.scene, t.mesh);
        this.bugTraps.splice(i, 1);
      }
    }

    // 2. Walls (Firewall & Wide Block): rising deploy animation, hit-flash & Firewall contact slow
    const fwCfg = CUSTOM_ABILITY_CONFIG.oishi.firewall;
    const wbCfg = CUSTOM_ABILITY_CONFIG.ube.wideBlock;
    for (let i = this.walls.length - 1; i >= 0; i--) {
      const w = this.walls[i];
      w.life -= dt;
      w.deployElapsed += dt;
      animateAbilityObject(w.mesh, dt, elapsedSec);

      // Smooth rising animation over first 0.24s
      const riseT = Math.min(1, w.deployElapsed / 0.24);
      const easedRise = 1 - Math.pow(1 - riseT, 3);
      w.mesh.scale.set(1, 0.08 + 0.92 * easedRise, 1);
      w.mesh.position.y = w.baseY + (w.height * (0.08 + 0.92 * easedRise)) * 0.5;

      // Wide Block deployment pulse slow (once right after deploy)
      if (w.kind === 'wide_block' && w.deployElapsed - dt < 0.08 && w.deployElapsed >= 0.08) {
        const rSq = wbCfg.deploySlowRadius * wbCfg.deploySlowRadius;
        for (let j = 0; j < actors.length; j++) {
          const a = actors[j];
          if (!a.alive || a.team === w.ownerTeam) continue;
          const dx = a.pos.x - w.center.x;
          const dz = a.pos.z - w.center.z;
          if (dx * dx + dz * dz <= rSq) {
            a.slowTimer = Math.max(a.slowTimer ?? 0, wbCfg.deploySlowSec);
          }
        }
        if (playerTeam !== w.ownerTeam) {
          const dx = playerPos.x - w.center.x;
          const dz = playerPos.z - w.center.z;
          if (dx * dx + dz * dz <= rSq) {
            this.playerSlowTimer = Math.max(this.playerSlowTimer, wbCfg.deploySlowSec);
          }
        }
      }

      // Firewall contact slow + ping for enemies crossing through it
      if (w.kind === 'firewall' && riseT > 0.6) {
        const cos = Math.cos(-w.yaw);
        const sin = Math.sin(-w.yaw);
        for (let j = 0; j < actors.length; j++) {
          const a = actors[j];
          if (!a.alive || a.team === w.ownerTeam) continue;
          const dx = a.pos.x - w.center.x;
          const dz = a.pos.z - w.center.z;
          const lx = dx * cos - dz * sin;
          const lz = dx * sin + dz * cos;
          if (Math.abs(lx) <= w.halfW && Math.abs(lz) <= w.halfD + 0.55) {
            a.slowTimer = Math.max(a.slowTimer ?? 0, fwCfg.touchSlowSec);
            a.reconTimer = Math.max(a.reconTimer, fwCfg.touchReconSec);
          }
        }
        if (playerTeam !== w.ownerTeam) {
          const dx = playerPos.x - w.center.x;
          const dz = playerPos.z - w.center.z;
          const lx = dx * cos - dz * sin;
          const lz = dx * sin + dz * cos;
          if (Math.abs(lx) <= w.halfW && Math.abs(lz) <= w.halfD + 0.55) {
            this.playerSlowTimer = Math.max(this.playerSlowTimer, fwCfg.touchSlowSec);
          }
        }
      }

      // Hit-flash + low-HP stress shimmer on barrier panels
      if (w.hitFlashTimer > 0) {
        w.hitFlashTimer = Math.max(0, w.hitFlashTimer - dt);
      }
      const hpRatio = THREE.MathUtils.clamp(w.hp / Math.max(1, w.maxHp), 0, 1);
      w.mesh.traverse((child) => {
        if (!child.userData?.barrierPanel) return;
        const m = (child as THREE.Mesh).material as THREE.MeshStandardMaterial;
        if (!m?.emissive) return;
        if (w.hitFlashTimer > 0) {
          m.emissive.setHex(0xffffff);
          m.emissiveIntensity = 1.45;
        } else {
          const baseHex = w.kind === 'firewall' ? 0x06b6d4 : 0x6366f1;
          const dmgHex = 0xf43f5e;
          _tmpColor.setHex(baseHex).lerp(new THREE.Color(dmgHex), (1 - hpRatio) * 0.55);
          m.emissive.copy(_tmpColor);
          m.emissiveIntensity = 0.55 + (1 - hpRatio) * 0.45;
        }
      });

      if (w.life < 0.75) {
        setAbilityObjectOpacity(w.mesh, Math.max(0, w.life / 0.75));
      }

      if (w.life <= 0) {
        disposeGroupClean(this.scene, w.mesh);
        this.walls.splice(i, 1);
      }
    }

    // 3. Yuri X (System Overdrive): Ally regen + periodic enemy scan sweep
    const hcCfg = CUSTOM_ABILITY_CONFIG.oishi.happyCampus;
    for (let i = this.supportFields.length - 1; i >= 0; i--) {
      const f = this.supportFields[i];
      f.life -= dt;
      f.sweepTimer -= dt;
      f.sweepProgress = Math.min(1, f.sweepProgress + dt * 1.15);
      animateAbilityObject(f.mesh, dt, elapsedSec);

      const rSq = f.radius * f.radius;
      // Ally continuous regeneration inside System Overdrive
      if (playerTeam === f.ownerTeam) {
        const pdx = playerPos.x - f.pos.x;
        const pdz = playerPos.z - f.pos.z;
        if (pdx * pdx + pdz * pdz <= rSq) {
          callbacks.onHealPlayer?.(hcCfg.regenPerSec * dt);
        }
      }
      for (let j = 0; j < actors.length; j++) {
        const a = actors[j];
        if (!a.alive || a.team !== f.ownerTeam) continue;
        const dx = a.pos.x - f.pos.x;
        const dz = a.pos.z - f.pos.z;
        if (dx * dx + dz * dz <= rSq && typeof a.hp === 'number' && typeof a.maxHp === 'number') {
          a.hp = Math.min(a.maxHp, a.hp + hcCfg.regenPerSec * dt);
        }
      }

      // Periodic data sweep reveals enemies inside the domain
      if (f.sweepTimer <= 0) {
        f.sweepTimer = hcCfg.sweepInterval;
        f.sweepProgress = 0;
        for (let j = 0; j < actors.length; j++) {
          const a = actors[j];
          if (!a.alive || a.team === f.ownerTeam) continue;
          const dx = a.pos.x - f.pos.x;
          const dz = a.pos.z - f.pos.z;
          if (dx * dx + dz * dz <= rSq) {
            a.reconTimer = Math.max(a.reconTimer, hcCfg.sweepReconSec);
          }
        }
      }

      // Animate expanding sweep ring child
      f.mesh.traverse((child) => {
        if (child.userData?.isOverdriveSweep) {
          const s = Math.max(0.5, f.sweepProgress * f.radius);
          child.scale.set(s, s, 1);
          const m = (child as THREE.Mesh).material as THREE.MeshStandardMaterial;
          if (m) m.opacity = Math.max(0, 0.58 * (1 - f.sweepProgress));
        }
      });

      if (f.life < 0.85) {
        setAbilityObjectOpacity(f.mesh, Math.max(0, f.life / 0.85));
      }
      if (f.life <= 0) {
        disposeGroupClean(this.scene, f.mesh);
        this.supportFields.splice(i, 1);
      }
    }

    // 4. Shinpei E (Tailwind Boost): Scroll chevrons forward smoothly along wind corridor
    for (let i = this.windTunnels.length - 1; i >= 0; i--) {
      const wt = this.windTunnels[i];
      wt.life -= dt;
      wt.scrollOffset = (wt.scrollOffset + dt * 9.5) % wt.length;
      animateAbilityObject(wt.mesh, dt, elapsedSec);

      wt.mesh.children.forEach((child) => {
        if (child.userData?.windChevronIndex !== undefined) {
          const idx = child.userData.windChevronIndex as number;
          const cnt = child.userData.windChevronCount as number;
          const len = child.userData.windTunnelLength as number;
          const rawZ = ((idx / cnt) * len + wt.scrollOffset) % len;
          child.position.z = -rawZ;
          child.position.y = 0.14 + Math.sin(elapsedSec * 7 + idx) * 0.04;
        }
      });

      if (wt.life < 0.8) {
        setAbilityObjectOpacity(wt.mesh, Math.max(0, wt.life / 0.8));
      }
      if (wt.life <= 0) {
        disposeGroupClean(this.scene, wt.mesh);
        this.windTunnels.splice(i, 1);
      }
    }

    // 5. Shinpei X (Live Broadcast): Radar sweeps reveal enemies inside zone
    const lbCfg = CUSTOM_ABILITY_CONFIG.ito.liveBroadcast;
    for (let i = this.broadcastZones.length - 1; i >= 0; i--) {
      const bz = this.broadcastZones[i];
      bz.life -= dt;
      bz.sweepTimer -= dt;
      bz.sweepProgress = Math.min(1, bz.sweepProgress + dt * 0.95);
      animateAbilityObject(bz.mesh, dt, elapsedSec);

      const rSq = bz.radius * bz.radius;
      if (bz.sweepTimer <= 0) {
        bz.sweepTimer = lbCfg.sweepInterval;
        bz.sweepProgress = 0;
        callbacks.onSonarPulse();
        for (let j = 0; j < actors.length; j++) {
          const a = actors[j];
          if (!a.alive || a.team === bz.ownerTeam) continue;
          const dx = a.pos.x - bz.pos.x;
          const dz = a.pos.z - bz.pos.z;
          if (dx * dx + dz * dz <= rSq) {
            a.reconTimer = Math.max(a.reconTimer, lbCfg.sweepReconSec);
          }
        }
      }

      bz.mesh.traverse((child) => {
        if (child.userData?.isBroadcastSweep) {
          const s = Math.max(0.6, bz.sweepProgress * bz.radius);
          child.scale.set(s, s, 1);
          const m = (child as THREE.Mesh).material as THREE.MeshStandardMaterial;
          if (m) m.opacity = Math.max(0, 0.65 * (1 - bz.sweepProgress));
        }
      });

      if (bz.life < 0.85) {
        setAbilityObjectOpacity(bz.mesh, Math.max(0, bz.life / 0.85));
      }
      if (bz.life <= 0) {
        disposeGroupClean(this.scene, bz.mesh);
        this.broadcastZones.splice(i, 1);
      }
    }

    // 6. Ube X (Absolute T-Pose): Hollow dome + animated crest & astral rings
    for (let i = this.tposeDomes.length - 1; i >= 0; i--) {
      const d = this.tposeDomes[i];
      d.life -= dt;
      animateAbilityObject(d.mesh, dt, elapsedSec);
      if (d.life < 0.9) {
        setAbilityObjectOpacity(d.mesh, Math.max(0, d.life / 0.9));
      }
      if (d.life <= 0) {
        disposeGroupClean(this.scene, d.mesh);
        this.tposeDomes.splice(i, 1);
      }
    }

    // 7. Shinpei Q (Voice Sonar): 3-pulse wall-piercing directional acoustic arc scan
    const sonarCfg = CUSTOM_ABILITY_CONFIG.ito.voiceSonar;
    const cosHalf = Math.cos(sonarCfg.halfAngleRad);
    for (let i = this.sonarWaves.length - 1; i >= 0; i--) {
      const s = this.sonarWaves[i];
      s.life -= dt;
      s.pulseCooldown -= dt;
      s.ringRadius += dt * 24;
      const clampedR = Math.min(sonarCfg.range, s.ringRadius);
      s.waveMesh.scale.set(clampedR, 1 + Math.min(0.6, clampedR * 0.025), clampedR);
      const fade = Math.max(0.02, 1 - s.ringRadius / (sonarCfg.range + 4));
      setAbilityObjectOpacity(s.waveMesh, fade);

      if (s.pulsesLeft > 0 && s.pulseCooldown <= 0) {
        s.pulsesLeft -= 1;
        s.pulseCooldown = sonarCfg.pulseInterval;
        s.ringRadius = 1.0;
        setAbilityObjectOpacity(s.waveMesh, 1.0);
        callbacks.onSonarPulse();

        for (let j = 0; j < actors.length; j++) {
          const a = actors[j];
          if (!a.alive || a.team === s.ownerTeam) continue;
          _vA.set(a.pos.x - s.origin.x, 0, a.pos.z - s.origin.z);
          const dist = _vA.length();
          if (dist <= sonarCfg.range && dist > 0.01) {
            _vA.divideScalar(dist);
            if (_vA.dot(s.dir) >= cosHalf) {
              a.reconTimer = Math.max(a.reconTimer, sonarCfg.reconSec);
              a.slowTimer = Math.max(a.slowTimer ?? 0, sonarCfg.slowSec);
            }
          }
        }
        if (playerTeam !== s.ownerTeam) {
          _vA.set(playerPos.x - s.origin.x, 0, playerPos.z - s.origin.z);
          const dist = _vA.length();
          if (dist <= sonarCfg.range && dist > 0.01) {
            _vA.divideScalar(dist);
            if (_vA.dot(s.dir) >= cosHalf) {
              this.playerSlowTimer = Math.max(this.playerSlowTimer, sonarCfg.slowSec);
            }
          }
        }
      }

      if (s.life <= 0) {
        disposeGroupClean(this.scene, s.waveMesh);
        this.sonarWaves.splice(i, 1);
      }
    }

    // 8. Projectiles (Flash Pitch & Pressure Smile)
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const p = this.projectiles[i];
      p.life -= dt;
      p.elapsed += dt;
      p.vel.y -= (p.kind === 'solution_pitch' ? 4.4 : 5.4) * dt;
      p.pos.addScaledVector(p.vel, dt);
      p.mesh.position.copy(p.pos);
      orientAbilityProjectileAlongVelocity(p.mesh, p.pos, p.vel);
      animateAbilityObject(p.mesh, dt, elapsedSec);

      const hitFloor = p.pos.y <= 0.25;
      let hitEnemy = false;
      for (let j = 0; j < actors.length; j++) {
        const a = actors[j];
        if (!a.alive || a.team === p.ownerTeam) continue;
        _vB.set(a.pos.x, a.pos.y + 1.0, a.pos.z);
        if (_vB.distanceToSquared(p.pos) <= 1.5 * 1.5) {
          hitEnemy = true;
          break;
        }
      }

      if (hitFloor || hitEnemy || p.life <= 0) {
        if (p.kind === 'solution_pitch') {
          const spCfg = CUSTOM_ABILITY_CONFIG.ito.solutionPitch;
          this.spawnExpandingRing(p.pos, 0xfef08a, 4.6, 0.36);
          const slowRSq = spCfg.slowRadius * spCfg.slowRadius;
          for (let j = 0; j < actors.length; j++) {
            const a = actors[j];
            if (!a.alive || a.team === p.ownerTeam) continue;
            const dx = a.pos.x - p.pos.x;
            const dz = a.pos.z - p.pos.z;
            if (dx * dx + dz * dz <= slowRSq) {
              a.slowTimer = Math.max(a.slowTimer ?? 0, spCfg.slowSec);
            }
          }
          if (playerTeam !== p.ownerTeam) {
            const dx = playerPos.x - p.pos.x;
            const dz = playerPos.z - p.pos.z;
            if (dx * dx + dz * dz <= slowRSq) {
              this.playerSlowTimer = Math.max(this.playerSlowTimer, spCfg.slowSec);
            }
          }
          callbacks.onSolutionFlash(p.pos);
        } else {
          // Pressure Smile AoE psychic shockwave: damage + spread/recoil distortion + slow
          const cfg = CUSTOM_ABILITY_CONFIG.ube.intimidatingSmile;
          this.spawnExpandingRing(p.pos, 0xf472b6, cfg.radius, 0.55, true);
          this.spawnExpandingRing(p.pos, 0x818cf8, cfg.radius * 0.72, 0.42);
          const rSq = cfg.radius * cfg.radius;
          for (let j = 0; j < actors.length; j++) {
            const a = actors[j];
            if (!a.alive || a.team === p.ownerTeam) continue;
            const dx = a.pos.x - p.pos.x;
            const dz = a.pos.z - p.pos.z;
            if (dx * dx + dz * dz <= rSq) {
              a.spreadDebuffTimer = Math.max(a.spreadDebuffTimer ?? 0, cfg.debuffSec);
              a.slowTimer = Math.max(a.slowTimer ?? 0, cfg.slowSec);
              callbacks.onDamageActor?.(a, cfg.damage, 'プレッシャー・スマイル', p.ownerTeam);
            }
          }
          if (playerTeam !== p.ownerTeam) {
            const dx = playerPos.x - p.pos.x;
            const dz = playerPos.z - p.pos.z;
            if (dx * dx + dz * dz <= rSq) {
              this.playerSpreadDebuffTimer = Math.max(this.playerSpreadDebuffTimer, cfg.debuffSec);
              this.playerSlowTimer = Math.max(this.playerSlowTimer, cfg.slowSec);
              callbacks.onDamagePlayer?.(cfg.damage, p.pos, 'プレッシャー・スマイル');
            }
          }
          callbacks.onSmileImpact(p.pos);
        }
        disposeGroupClean(this.scene, p.mesh);
        this.projectiles.splice(i, 1);
      }
    }

    // 9. Transient VFX Bursts (Expanding shockwaves, System Recovery heal rings, tether beams)
    for (let i = this.transientBursts.length - 1; i >= 0; i--) {
      const b = this.transientBursts[i];
      b.life -= dt;
      const t = 1 - Math.max(0, b.life / Math.max(0.01, b.maxLife));
      if (b.kind === 'ring') {
        const s = b.startScale + (b.endScale - b.startScale) * (1 - Math.pow(1 - t, 2));
        b.mesh.scale.set(s, 1, s);
        setAbilityObjectOpacity(b.mesh, Math.max(0, 1 - t));
      } else if (b.kind === 'heal_ring') {
        if (b.followPlayer) {
          b.mesh.position.set(playerPos.x, Math.max(0, playerPos.y), playerPos.z);
        } else if (b.followActor && b.followActor.alive) {
          b.mesh.position.set(b.followActor.pos.x, Math.max(0, b.followActor.pos.y), b.followActor.pos.z);
        }
        animateAbilityObject(b.mesh, dt, elapsedSec);
        if (t > 0.65) {
          setAbilityObjectOpacity(b.mesh, Math.max(0, (1 - t) / 0.35));
        }
      } else {
        setAbilityObjectOpacity(b.mesh, Math.max(0, 1 - t));
      }
      if (b.life <= 0) {
        disposeGroupClean(this.scene, b.mesh);
        this.transientBursts.splice(i, 1);
      }
    }
  }

  public clear(): void {
    this.playerSlowTimer = 0;
    this.playerSpreadDebuffTimer = 0;
    this.playerVulnerableTimer = 0;
    this.bugTraps.forEach((n) => disposeGroupClean(this.scene, n.mesh));
    this.walls.forEach((n) => disposeGroupClean(this.scene, n.mesh));
    this.supportFields.forEach((n) => disposeGroupClean(this.scene, n.mesh));
    this.windTunnels.forEach((n) => disposeGroupClean(this.scene, n.mesh));
    this.broadcastZones.forEach((n) => disposeGroupClean(this.scene, n.mesh));
    this.tposeDomes.forEach((n) => disposeGroupClean(this.scene, n.mesh));
    this.sonarWaves.forEach((n) => disposeGroupClean(this.scene, n.waveMesh));
    this.projectiles.forEach((n) => disposeGroupClean(this.scene, n.mesh));
    this.transientBursts.forEach((n) => disposeGroupClean(this.scene, n.mesh));

    this.bugTraps = [];
    this.walls = [];
    this.supportFields = [];
    this.windTunnels = [];
    this.broadcastZones = [];
    this.tposeDomes = [];
    this.sonarWaves = [];
    this.projectiles = [];
    this.transientBursts = [];
  }

  public dispose(): void {
    this.clear();
  }
}
