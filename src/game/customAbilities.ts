import * as THREE from 'three';
import type { Team } from './types';

/**
 * Centralized tunable configuration for the 3 custom playable agents:
 * - OISHI (大石 有里 / Sentinel)
 * - ITO   (伊藤 晋平 / Initiator)
 * - UBE   (宇部     / Controller)
 * Separated from rendering so future 5v5 authoritative server can share exact rules.
 */
export const CUSTOM_ABILITY_CONFIG = {
  oishi: {
    ultMaxPoints: 7,
    bugTrap: { radius: 4.5, duration: 28, slowSec: 2.0, slowMult: 0.45, reconSec: 2.5 },
    firewall: { width: 7.4, height: 3.0, thickness: 0.35, hp: 350, duration: 14 },
    systemRecovery: { healHp: 60, healShield: 30, allyRange: 18 },
    happyCampus: {
      radius: 10.5,
      duration: 10,
      fireRateMult: 0.72,
      reloadMult: 0.65,
      moveSpeedMult: 1.24,
    },
  },
  ito: {
    ultMaxPoints: 8,
    solutionPitch: { speed: 24, radius: 22, blindSec: 2.4 },
    voiceSonar: { range: 26, halfAngleRad: 0.65, pulses: 2, pulseInterval: 1.4, reconSec: 2.8 },
    tailwindCheer: { length: 14, width: 3.4, duration: 9, moveSpeedMult: 1.38 },
    liveBroadcast: { radius: 13, duration: 10, vulnerableMult: 1.35 },
  },
  ube: {
    ultMaxPoints: 7,
    wideBlock: { width: 9.2, height: 3.3, thickness: 0.55, hp: 450, duration: 15 },
    intimidatingSmile: { speed: 22, radius: 5.2, debuffSec: 4.5, spreadMult: 2.4 },
    horizonSmoke: { count: 3, spacing: 4.4, radius: 2.7, duration: 10.5 },
    absoluteTpose: { radius: 9.5, duration: 11 },
  },
} as const;

export interface CustomActorRef {
  id: string;
  team: Team;
  alive: boolean;
  pos: THREE.Vector3;
  reconTimer: number;
  blindTimer: number;
  slowTimer?: number;
  spreadDebuffTimer?: number;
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

interface BugTrapNode {
  ownerTeam: Team;
  pos: THREE.Vector3;
  mesh: THREE.Group;
  life: number;
  triggered: boolean;
}

interface BarrierWallNode {
  kind: 'firewall' | 'wide_block';
  ownerTeam: Team;
  mesh: THREE.Mesh;
  center: THREE.Vector3;
  yaw: number;
  halfW: number;
  halfD: number;
  height: number;
  hp: number;
  life: number;
}

interface SupportFieldNode {
  ownerTeam: Team;
  pos: THREE.Vector3;
  radius: number;
  mesh: THREE.Group;
  life: number;
}

interface WindTunnelNode {
  ownerTeam: Team;
  origin: THREE.Vector3;
  dir: THREE.Vector3;
  length: number;
  halfWidth: number;
  mesh: THREE.Group;
  life: number;
}

interface BroadcastZoneNode {
  ownerTeam: Team;
  pos: THREE.Vector3;
  radius: number;
  mesh: THREE.Group;
  life: number;
}

interface TposeDomeNode {
  ownerTeam: Team;
  pos: THREE.Vector3;
  radius: number;
  mesh: THREE.Mesh;
  life: number;
}

interface SonarWaveNode {
  ownerTeam: Team;
  origin: THREE.Vector3;
  dir: THREE.Vector3;
  pulsesLeft: number;
  pulseCooldown: number;
  ringMesh: THREE.Mesh;
  ringRadius: number;
  life: number;
}

interface CustomProjectileNode {
  kind: 'solution_pitch' | 'intimidating_smile';
  ownerTeam: Team;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  mesh: THREE.Mesh;
  life: number;
}

// Module-level scratch vectors to guarantee ZERO per-frame allocations
const _vA = new THREE.Vector3();
const _vB = new THREE.Vector3();
const _rayLocal = new THREE.Vector3();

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

  // Player timed debuffs from custom abilities
  public playerSlowTimer = 0;
  public playerSpreadDebuffTimer = 0;

  constructor(scene: THREE.Scene) {
    this.scene = scene;
  }

  public spawnBugTrap(pos: THREE.Vector3, ownerTeam: Team): void {
    const g = new THREE.Group();
    const base = new THREE.Mesh(
      new THREE.CylinderGeometry(0.24, 0.3, 0.14, 12),
      new THREE.MeshStandardMaterial({ color: 0x0f172a, metalness: 0.7, roughness: 0.3 })
    );
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(0.32, 0.48, 18),
      new THREE.MeshBasicMaterial({
        color: 0x38bdf8,
        transparent: true,
        opacity: 0.75,
        side: THREE.DoubleSide,
      })
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.05;
    g.add(base, ring);
    g.position.set(pos.x, 0.07, pos.z);
    this.scene.add(g);
    this.bugTraps.push({
      ownerTeam,
      pos: new THREE.Vector3(pos.x, 0, pos.z),
      mesh: g,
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

    const geo = new THREE.BoxGeometry(cfg.width, cfg.height, cfg.thickness);
    const mat = new THREE.MeshStandardMaterial({
      color: kind === 'firewall' ? 0x22d3ee : 0x38bdf8,
      emissive: kind === 'firewall' ? 0x0891b2 : 0x1d4ed8,
      emissiveIntensity: 0.55,
      transparent: true,
      opacity: kind === 'firewall' ? 0.52 : 0.76,
      roughness: 0.25,
      metalness: 0.35,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(pos.x, cfg.height / 2, pos.z);
    mesh.rotation.y = yaw;
    mesh.userData.customBarrierKind = kind;
    this.scene.add(mesh);

    this.walls.push({
      kind,
      ownerTeam,
      mesh,
      center: new THREE.Vector3(pos.x, cfg.height / 2, pos.z),
      yaw,
      halfW: cfg.width / 2,
      halfD: cfg.thickness / 2,
      height: cfg.height,
      hp: cfg.hp,
      life: cfg.duration,
    });
  }

  public spawnHappyCampus(pos: THREE.Vector3, ownerTeam: Team): void {
    const r = CUSTOM_ABILITY_CONFIG.oishi.happyCampus.radius;
    const g = new THREE.Group();
    const disc = new THREE.Mesh(
      new THREE.CylinderGeometry(r, r, 0.06, 28),
      new THREE.MeshBasicMaterial({
        color: 0x34d399,
        transparent: true,
        opacity: 0.22,
        depthWrite: false,
      })
    );
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(r - 0.28, r, 32),
      new THREE.MeshBasicMaterial({
        color: 0x6ee7b7,
        transparent: true,
        opacity: 0.85,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.08;
    g.add(disc, ring);
    g.position.set(pos.x, 0.05, pos.z);
    this.scene.add(g);

    this.supportFields.push({
      ownerTeam,
      pos: new THREE.Vector3(pos.x, 0, pos.z),
      radius: r,
      mesh: g,
      life: CUSTOM_ABILITY_CONFIG.oishi.happyCampus.duration,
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

    const geo =
      kind === 'solution_pitch'
        ? new THREE.BoxGeometry(0.42, 0.28, 0.05)
        : new THREE.SphereGeometry(0.24, 12, 10);
    const mat = new THREE.MeshBasicMaterial({
      color: kind === 'solution_pitch' ? 0xfef08a : 0xf472b6,
      transparent: true,
      opacity: 0.9,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.copy(origin);
    this.scene.add(mesh);

    this.projectiles.push({
      kind,
      ownerTeam,
      pos: origin.clone(),
      vel: dir.clone().normalize().multiplyScalar(speed),
      mesh,
      life: 1.8,
    });
  }

  public spawnVoiceSonar(origin: THREE.Vector3, dir: THREE.Vector3, ownerTeam: Team): void {
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(0.6, 1.0, 24),
      new THREE.MeshBasicMaterial({
        color: 0x38bdf8,
        transparent: true,
        opacity: 0.78,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(origin.x, 1.1, origin.z);
    this.scene.add(ring);

    const flatDir = new THREE.Vector3(dir.x, 0, dir.z);
    if (flatDir.lengthSq() < 0.0001) flatDir.set(0, 0, -1);
    flatDir.normalize();

    this.sonarWaves.push({
      ownerTeam,
      origin: origin.clone(),
      dir: flatDir,
      pulsesLeft: CUSTOM_ABILITY_CONFIG.ito.voiceSonar.pulses,
      pulseCooldown: 0.05,
      ringMesh: ring,
      ringRadius: 1,
      life: 3.4,
    });
  }

  public spawnTailwindCheer(origin: THREE.Vector3, dir: THREE.Vector3, ownerTeam: Team): void {
    const cfg = CUSTOM_ABILITY_CONFIG.ito.tailwindCheer;
    const flatDir = new THREE.Vector3(dir.x, 0, dir.z);
    if (flatDir.lengthSq() < 0.0001) flatDir.set(0, 0, -1);
    flatDir.normalize();

    const g = new THREE.Group();
    const lane = new THREE.Mesh(
      new THREE.BoxGeometry(cfg.width, 0.14, cfg.length),
      new THREE.MeshBasicMaterial({
        color: 0x38bdf8,
        transparent: true,
        opacity: 0.34,
        depthWrite: false,
      })
    );
    lane.position.set(0, 0.08, -cfg.length / 2);
    g.add(lane);
    g.position.set(origin.x, 0, origin.z);
    g.rotation.y = Math.atan2(-flatDir.x, -flatDir.z);
    this.scene.add(g);

    this.windTunnels.push({
      ownerTeam,
      origin: new THREE.Vector3(origin.x, 0, origin.z),
      dir: flatDir,
      length: cfg.length,
      halfWidth: cfg.width / 2,
      mesh: g,
      life: cfg.duration,
    });
  }

  public spawnLiveBroadcast(pos: THREE.Vector3, ownerTeam: Team): void {
    const r = CUSTOM_ABILITY_CONFIG.ito.liveBroadcast.radius;
    const g = new THREE.Group();
    const cyl = new THREE.Mesh(
      new THREE.CylinderGeometry(r, r, 3.6, 28, 1, true),
      new THREE.MeshBasicMaterial({
        color: 0xf43f5e,
        transparent: true,
        opacity: 0.2,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    cyl.position.y = 1.8;
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(r - 0.3, r, 32),
      new THREE.MeshBasicMaterial({
        color: 0xfb7185,
        transparent: true,
        opacity: 0.85,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.08;
    g.add(cyl, ring);
    g.position.set(pos.x, 0, pos.z);
    this.scene.add(g);

    this.broadcastZones.push({
      ownerTeam,
      pos: new THREE.Vector3(pos.x, 0, pos.z),
      radius: r,
      mesh: g,
      life: CUSTOM_ABILITY_CONFIG.ito.liveBroadcast.duration,
    });
  }

  public spawnAbsoluteTpose(pos: THREE.Vector3, ownerTeam: Team): void {
    const r = CUSTOM_ABILITY_CONFIG.ube.absoluteTpose.radius;
    const mesh = new THREE.Mesh(
      new THREE.SphereGeometry(r, 24, 16),
      new THREE.MeshStandardMaterial({
        color: 0x312e81,
        emissive: 0x4f46e5,
        emissiveIntensity: 0.4,
        transparent: true,
        opacity: 0.62,
        side: THREE.DoubleSide,
        roughness: 0.35,
      })
    );
    mesh.position.set(pos.x, 1.4, pos.z);
    this.scene.add(mesh);

    this.tposeDomes.push({
      ownerTeam,
      pos: new THREE.Vector3(pos.x, 0, pos.z),
      radius: r,
      mesh,
      life: CUSTOM_ABILITY_CONFIG.ube.absoluteTpose.duration,
    });
  }

  /**
   * Check whether a bullet segment is blocked by any active Firewall or Wide Block.
   * Firewall lets ally bullets pass through freely while blocking & absorbing enemy bullets!
   */
  public checkBulletAgainstBarriers(
    origin: THREE.Vector3,
    dir: THREE.Vector3,
    maxDist: number,
    shooterTeam: Team,
    bulletDamage: number
  ): { blocked: boolean; hitPoint?: THREE.Vector3; dist?: number } {
    if (this.walls.length === 0) return { blocked: false };

    let closestDist = maxDist;
    let hitWall: BarrierWallNode | null = null;

    for (let i = 0; i < this.walls.length; i++) {
      const w = this.walls[i];
      // Firewall allows ally bullets to pass right through
      if (w.kind === 'firewall' && w.ownerTeam === shooterTeam) continue;

      // Transform ray into wall's local space (zero heap alloc)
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
      }
    }

    if (!hitWall) return { blocked: false };

    hitWall.hp -= Math.max(10, bulletDamage);
    if (hitWall.hp <= 0) {
      disposeGroupClean(this.scene, hitWall.mesh);
      const idx = this.walls.indexOf(hitWall);
      if (idx >= 0) this.walls.splice(idx, 1);
    }

    _rayLocal.copy(origin).addScaledVector(dir, closestDist);
    return { blocked: true, hitPoint: _rayLocal.clone(), dist: closestDist };
  }

  /**
   * Push entity out of solid Wide Block barriers (and enemy Firewalls).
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

    // 1. Oishi Happy Campus (ally buff + debuff immunity)
    for (let i = 0; i < this.supportFields.length; i++) {
      const f = this.supportFields[i];
      if (f.ownerTeam === team) {
        const dx = pos.x - f.pos.x;
        const dz = pos.z - f.pos.z;
        if (dx * dx + dz * dz <= f.radius * f.radius) {
          debuffImmune = true;
          moveSpeedMult = Math.max(moveSpeedMult, CUSTOM_ABILITY_CONFIG.oishi.happyCampus.moveSpeedMult);
          fireRateMult = Math.min(fireRateMult, CUSTOM_ABILITY_CONFIG.oishi.happyCampus.fireRateMult);
          reloadMult = Math.min(reloadMult, CUSTOM_ABILITY_CONFIG.oishi.happyCampus.reloadMult);
        }
      }
    }

    // 2. Ito Tailwind Cheer (ally wind corridor speed boost)
    for (let i = 0; i < this.windTunnels.length; i++) {
      const wt = this.windTunnels[i];
      if (wt.ownerTeam !== team) continue;
      const rx = pos.x - wt.origin.x;
      const rz = pos.z - wt.origin.z;
      const along = rx * wt.dir.x + rz * wt.dir.z;
      if (along >= -0.5 && along <= wt.length) {
        const perp = Math.abs(rx * -wt.dir.z + rz * wt.dir.x);
        if (perp <= wt.halfWidth) {
          moveSpeedMult = Math.max(moveSpeedMult, CUSTOM_ABILITY_CONFIG.ito.tailwindCheer.moveSpeedMult);
        }
      }
    }

    // 3. Ito Live Broadcast (enemy jamming + audio mask + vulnerable)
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

    // 4. Ube Absolute T-Pose dome (enemies inside forced to melee only)
    for (let i = 0; i < this.tposeDomes.length; i++) {
      const d = this.tposeDomes[i];
      if (d.ownerTeam !== team) {
        const dx = pos.x - d.pos.x;
        const dz = pos.z - d.pos.z;
        if (dx * dx + dz * dz <= d.radius * d.radius) {
          disarmedToMelee = true;
        }
      }
    }

    // 5. Timed debuffs (Bug Trap slow & Intimidating Smile spread)
    if (!debuffImmune) {
      if (isPlayer) {
        if (this.playerSlowTimer > 0) {
          moveSpeedMult *= CUSTOM_ABILITY_CONFIG.oishi.bugTrap.slowMult;
        }
        if (this.playerSpreadDebuffTimer > 0) {
          spreadMult *= CUSTOM_ABILITY_CONFIG.ube.intimidatingSmile.spreadMult;
        }
      } else if (actor) {
        if ((actor.slowTimer ?? 0) > 0) {
          moveSpeedMult *= CUSTOM_ABILITY_CONFIG.oishi.bugTrap.slowMult;
        }
        if ((actor.spreadDebuffTimer ?? 0) > 0) {
          spreadMult *= CUSTOM_ABILITY_CONFIG.ube.intimidatingSmile.spreadMult;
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
    callbacks: {
      onBugTrapAlert: () => void;
      onSolutionFlash: (pos: THREE.Vector3) => void;
      onSonarPulse: () => void;
      onSmileImpact: (pos: THREE.Vector3) => void;
    }
  ): void {
    if (this.playerSlowTimer > 0) this.playerSlowTimer = Math.max(0, this.playerSlowTimer - dt);
    if (this.playerSpreadDebuffTimer > 0) {
      this.playerSpreadDebuffTimer = Math.max(0, this.playerSpreadDebuffTimer - dt);
    }

    for (let i = 0; i < actors.length; i++) {
      const a = actors[i];
      if ((a.slowTimer ?? 0) > 0) a.slowTimer = Math.max(0, (a.slowTimer ?? 0) - dt);
      if ((a.spreadDebuffTimer ?? 0) > 0) {
        a.spreadDebuffTimer = Math.max(0, (a.spreadDebuffTimer ?? 0) - dt);
      }
    }

    // Bug Traps
    const trapCfg = CUSTOM_ABILITY_CONFIG.oishi.bugTrap;
    const trapRSq = trapCfg.radius * trapCfg.radius;
    for (let i = this.bugTraps.length - 1; i >= 0; i--) {
      const t = this.bugTraps[i];
      t.life -= dt;
      t.mesh.rotation.y += dt * 1.8;
      if (!t.triggered) {
        for (let j = 0; j < actors.length; j++) {
          const a = actors[j];
          if (!a.alive || a.team === t.ownerTeam) continue;
          const dx = a.pos.x - t.pos.x;
          const dz = a.pos.z - t.pos.z;
          if (dx * dx + dz * dz <= trapRSq) {
            t.triggered = true;
            t.life = Math.min(t.life, 0.8);
            a.slowTimer = Math.max(a.slowTimer ?? 0, trapCfg.slowSec);
            a.reconTimer = Math.max(a.reconTimer, trapCfg.reconSec);
            callbacks.onBugTrapAlert();
            break;
          }
        }
        if (!t.triggered && playerTeam !== t.ownerTeam) {
          const dx = playerPos.x - t.pos.x;
          const dz = playerPos.z - t.pos.z;
          if (dx * dx + dz * dz <= trapRSq) {
            t.triggered = true;
            t.life = Math.min(t.life, 0.8);
            this.playerSlowTimer = Math.max(this.playerSlowTimer, trapCfg.slowSec);
            callbacks.onBugTrapAlert();
          }
        }
      }
      if (t.life <= 0) {
        disposeGroupClean(this.scene, t.mesh);
        this.bugTraps.splice(i, 1);
      }
    }

    // Walls (Firewall & Wide Block)
    for (let i = this.walls.length - 1; i >= 0; i--) {
      const w = this.walls[i];
      w.life -= dt;
      if (w.life <= 0) {
        disposeGroupClean(this.scene, w.mesh);
        this.walls.splice(i, 1);
      }
    }

    // Happy Campus fields
    for (let i = this.supportFields.length - 1; i >= 0; i--) {
      const f = this.supportFields[i];
      f.life -= dt;
      f.mesh.rotation.y += dt * 0.6;
      if (f.life <= 0) {
        disposeGroupClean(this.scene, f.mesh);
        this.supportFields.splice(i, 1);
      }
    }

    // Tailwind Cheer tunnels
    for (let i = this.windTunnels.length - 1; i >= 0; i--) {
      const wt = this.windTunnels[i];
      wt.life -= dt;
      if (wt.life <= 0) {
        disposeGroupClean(this.scene, wt.mesh);
        this.windTunnels.splice(i, 1);
      }
    }

    // Live Broadcast zones
    for (let i = this.broadcastZones.length - 1; i >= 0; i--) {
      const bz = this.broadcastZones[i];
      bz.life -= dt;
      bz.mesh.rotation.y -= dt * 0.9;
      if (bz.life <= 0) {
        disposeGroupClean(this.scene, bz.mesh);
        this.broadcastZones.splice(i, 1);
      }
    }

    // Absolute T-Pose domes
    for (let i = this.tposeDomes.length - 1; i >= 0; i--) {
      const d = this.tposeDomes[i];
      d.life -= dt;
      d.mesh.rotation.y += dt * 0.35;
      if (d.life <= 0) {
        disposeGroupClean(this.scene, d.mesh);
        this.tposeDomes.splice(i, 1);
      }
    }

    // Voice Sonar (2-pulse wall-piercing directional scan)
    const sonarCfg = CUSTOM_ABILITY_CONFIG.ito.voiceSonar;
    const cosHalf = Math.cos(sonarCfg.halfAngleRad);
    for (let i = this.sonarWaves.length - 1; i >= 0; i--) {
      const s = this.sonarWaves[i];
      s.life -= dt;
      s.pulseCooldown -= dt;
      s.ringRadius += dt * 16;
      s.ringMesh.scale.setScalar(Math.min(sonarCfg.range, s.ringRadius));
      const mat = s.ringMesh.material as THREE.MeshBasicMaterial;
      mat.opacity = Math.max(0.05, 0.78 * (1 - s.ringRadius / (sonarCfg.range + 4)));

      if (s.pulsesLeft > 0 && s.pulseCooldown <= 0) {
        s.pulsesLeft -= 1;
        s.pulseCooldown = sonarCfg.pulseInterval;
        s.ringRadius = 1.0;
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
            }
          }
        }
      }

      if (s.life <= 0) {
        disposeGroupClean(this.scene, s.ringMesh);
        this.sonarWaves.splice(i, 1);
      }
    }

    // Projectiles (Solution Pitch & Intimidating Smile)
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const p = this.projectiles[i];
      p.life -= dt;
      p.vel.y -= 5.2 * dt;
      p.pos.addScaledVector(p.vel, dt);
      p.mesh.position.copy(p.pos);
      p.mesh.rotation.x += dt * 7;
      p.mesh.rotation.y += dt * 5;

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
          callbacks.onSolutionFlash(p.pos);
        } else {
          // Intimidating Smile AoE spread/recoil debuff
          const cfg = CUSTOM_ABILITY_CONFIG.ube.intimidatingSmile;
          const rSq = cfg.radius * cfg.radius;
          for (let j = 0; j < actors.length; j++) {
            const a = actors[j];
            if (!a.alive || a.team === p.ownerTeam) continue;
            const dx = a.pos.x - p.pos.x;
            const dz = a.pos.z - p.pos.z;
            if (dx * dx + dz * dz <= rSq) {
              a.spreadDebuffTimer = Math.max(a.spreadDebuffTimer ?? 0, cfg.debuffSec);
            }
          }
          if (playerTeam !== p.ownerTeam) {
            const dx = playerPos.x - p.pos.x;
            const dz = playerPos.z - p.pos.z;
            if (dx * dx + dz * dz <= rSq) {
              this.playerSpreadDebuffTimer = Math.max(this.playerSpreadDebuffTimer, cfg.debuffSec);
            }
          }
          callbacks.onSmileImpact(p.pos);
        }
        disposeGroupClean(this.scene, p.mesh);
        this.projectiles.splice(i, 1);
      }
    }
  }

  public clear(): void {
    this.playerSlowTimer = 0;
    this.playerSpreadDebuffTimer = 0;
    this.bugTraps.forEach((n) => disposeGroupClean(this.scene, n.mesh));
    this.walls.forEach((n) => disposeGroupClean(this.scene, n.mesh));
    this.supportFields.forEach((n) => disposeGroupClean(this.scene, n.mesh));
    this.windTunnels.forEach((n) => disposeGroupClean(this.scene, n.mesh));
    this.broadcastZones.forEach((n) => disposeGroupClean(this.scene, n.mesh));
    this.tposeDomes.forEach((n) => disposeGroupClean(this.scene, n.mesh));
    this.sonarWaves.forEach((n) => disposeGroupClean(this.scene, n.ringMesh));
    this.projectiles.forEach((n) => disposeGroupClean(this.scene, n.mesh));

    this.bugTraps = [];
    this.walls = [];
    this.supportFields = [];
    this.windTunnels = [];
    this.broadcastZones = [];
    this.tposeDomes = [];
    this.sonarWaves = [];
    this.projectiles = [];
  }

  public dispose(): void {
    this.clear();
  }
}
