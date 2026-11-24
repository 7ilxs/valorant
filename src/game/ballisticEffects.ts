import * as THREE from 'three';
import type { ResolvedGraphicsQuality } from './types';

export type ImpactMaterialKind = 'concrete' | 'wood' | 'metal' | 'flesh';

interface ShellCasing {
  mesh: THREE.Mesh;
  vel: THREE.Vector3;
  rotVel: THREE.Vector3;
  life: number;
  bounced: boolean;
}

interface ImpactSpark {
  mesh: THREE.Mesh;
  vel: THREE.Vector3;
  life: number;
  maxLife: number;
  isDust: boolean;
}

interface BulletDecal {
  mesh: THREE.Mesh;
  createdAt: number;
}

// Reusable module-level scratch math (zero per-frame heap allocations)
const _up = new THREE.Vector3(0, 0, 1);
const _quat = new THREE.Quaternion();
const _offset = new THREE.Vector3();
const _velDir = new THREE.Vector3();

function createBulletHoleTexture(kind: 'concrete' | 'wood' | 'metal'): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const cx = size / 2;
  const cy = size / 2;

  ctx.clearRect(0, 0, size, size);

  // Outer scorch / dust halo
  const halo = ctx.createRadialGradient(cx, cy, 8, cx, cy, 56);
  if (kind === 'metal') {
    halo.addColorStop(0, 'rgba(15, 20, 28, 0.96)');
    halo.addColorStop(0.28, 'rgba(180, 195, 210, 0.55)');
    halo.addColorStop(0.55, 'rgba(20, 26, 36, 0.35)');
    halo.addColorStop(1, 'rgba(0, 0, 0, 0)');
  } else if (kind === 'wood') {
    halo.addColorStop(0, 'rgba(28, 14, 6, 0.96)');
    halo.addColorStop(0.32, 'rgba(115, 68, 32, 0.65)');
    halo.addColorStop(0.62, 'rgba(65, 36, 16, 0.28)');
    halo.addColorStop(1, 'rgba(0, 0, 0, 0)');
  } else {
    halo.addColorStop(0, 'rgba(12, 14, 18, 0.95)');
    halo.addColorStop(0.28, 'rgba(55, 58, 64, 0.72)');
    halo.addColorStop(0.62, 'rgba(120, 122, 126, 0.25)');
    halo.addColorStop(1, 'rgba(0, 0, 0, 0)');
  }
  ctx.fillStyle = halo;
  ctx.beginPath();
  ctx.arc(cx, cy, 56, 0, Math.PI * 2);
  ctx.fill();

  // Radial micro-cracks / splinters
  ctx.strokeStyle =
    kind === 'metal'
      ? 'rgba(220, 232, 245, 0.55)'
      : kind === 'wood'
      ? 'rgba(42, 20, 8, 0.8)'
      : 'rgba(18, 20, 24, 0.75)';
  ctx.lineWidth = kind === 'wood' ? 2.4 : 1.5;
  const crackCount = kind === 'wood' ? 6 : 9;
  for (let i = 0; i < crackCount; i++) {
    const ang = (i / crackCount) * Math.PI * 2 + (i % 2) * 0.25;
    const len = 24 + ((i * 19) % 24);
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(ang) * 9, cy + Math.sin(ang) * 9);
    ctx.lineTo(
      cx + Math.cos(ang + 0.08) * (len * 0.55),
      cy + Math.sin(ang + 0.08) * (len * 0.55)
    );
    ctx.lineTo(cx + Math.cos(ang) * len, cy + Math.sin(ang) * len);
    ctx.stroke();
  }

  // Deep dark jagged bullet entry hole
  ctx.fillStyle = kind === 'wood' ? '#160b04' : '#090b0f';
  ctx.beginPath();
  for (let i = 0; i < 12; i++) {
    const ang = (i / 12) * Math.PI * 2;
    const r = 12 + ((i * 7) % 5);
    const px = cx + Math.cos(ang) * r;
    const py = cy + Math.sin(ang) * r;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fill();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function createDustPuffTexture(): THREE.CanvasTexture {
  const size = 64;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const g = ctx.createRadialGradient(32, 32, 2, 32, 32, 30);
  g.addColorStop(0, 'rgba(235, 232, 226, 0.85)');
  g.addColorStop(0.45, 'rgba(195, 190, 182, 0.42)');
  g.addColorStop(1, 'rgba(160, 155, 148, 0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Strictly pooled ballistic VFX manager (gleaming brass shell casings, textured
 * bullet craters, directional incandescent spark streaks, and impact dust puffs).
 */
export class BallisticEffectsManager {
  private scene: THREE.Scene;
  private shellGeo: THREE.CylinderGeometry;
  private shellMat: THREE.MeshStandardMaterial;
  private sparkGeo: THREE.BoxGeometry;
  private dustGeo: THREE.PlaneGeometry;
  private dustTex: THREE.CanvasTexture;
  private dustMat: THREE.MeshBasicMaterial;
  private decalGeo: THREE.PlaneGeometry;
  private decalTexConcrete: THREE.CanvasTexture;
  private decalTexWood: THREE.CanvasTexture;
  private decalTexMetal: THREE.CanvasTexture;
  private decalMatConcrete: THREE.MeshBasicMaterial;
  private decalMatWood: THREE.MeshBasicMaterial;
  private decalMatMetal: THREE.MeshBasicMaterial;
  private sparkMats: Record<ImpactMaterialKind, THREE.MeshBasicMaterial>;

  private activeShells: ShellCasing[] = [];
  private shellPool: ShellCasing[] = [];

  private activeParticles: ImpactSpark[] = [];
  private particlePool: ImpactSpark[] = [];

  private activeDecals: BulletDecal[] = [];
  private decalPool: THREE.Mesh[] = [];

  private maxShells = 28;
  private maxParticles = 76;
  private maxDecals = 72;
  private particlesPerImpact = 7;
  private maxFxDistanceSq = 82 * 82;

  constructor(scene: THREE.Scene) {
    this.scene = scene;

    // Realistic 5.56/7.62 gleaming brass shell casing
    this.shellGeo = new THREE.CylinderGeometry(0.0065, 0.0075, 0.038, 8);
    this.shellMat = new THREE.MeshStandardMaterial({
      color: 0xdca93a,
      emissive: 0x3b2605,
      emissiveIntensity: 0.25,
      metalness: 0.92,
      roughness: 0.18,
    });

    // Elongated razor-thin spark streak (aligned along Z, oriented along velocity each frame)
    this.sparkGeo = new THREE.BoxGeometry(0.009, 0.009, 0.13);
    this.sparkMats = {
      concrete: new THREE.MeshBasicMaterial({
        color: 0xfff3c4,
        transparent: true,
        opacity: 0.92,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
      wood: new THREE.MeshBasicMaterial({
        color: 0xd99b52,
        transparent: true,
        opacity: 0.9,
      }),
      metal: new THREE.MeshBasicMaterial({
        color: 0xfffbeb,
        transparent: true,
        opacity: 0.98,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
      flesh: new THREE.MeshBasicMaterial({
        color: 0xff4655,
        transparent: true,
        opacity: 0.95,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    };

    this.dustGeo = new THREE.PlaneGeometry(0.28, 0.28);
    this.dustTex = createDustPuffTexture();
    this.dustMat = new THREE.MeshBasicMaterial({
      map: this.dustTex,
      transparent: true,
      opacity: 0.55,
      depthWrite: false,
      side: THREE.DoubleSide,
    });

    // Realistic textured bullet holes (crater + radial cracks + scorch ring)
    this.decalGeo = new THREE.PlaneGeometry(0.15, 0.15);
    this.decalTexConcrete = createBulletHoleTexture('concrete');
    this.decalTexWood = createBulletHoleTexture('wood');
    this.decalTexMetal = createBulletHoleTexture('metal');

    this.decalMatConcrete = new THREE.MeshBasicMaterial({
      map: this.decalTexConcrete,
      transparent: true,
      opacity: 0.92,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
    });
    this.decalMatWood = new THREE.MeshBasicMaterial({
      map: this.decalTexWood,
      transparent: true,
      opacity: 0.92,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
    });
    this.decalMatMetal = new THREE.MeshBasicMaterial({
      map: this.decalTexMetal,
      transparent: true,
      opacity: 0.95,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
    });
  }

  public applyQuality(quality: ResolvedGraphicsQuality): void {
    switch (quality) {
      case 'very_low':
        // Emergency lightweight mode: disable decorative shells/particles/decals while keeping combat gameplay intact
        this.maxShells = 0;
        this.maxParticles = 0;
        this.maxDecals = 0;
        this.particlesPerImpact = 0;
        this.maxFxDistanceSq = 24 * 24;
        break;
      case 'low':
        this.maxShells = 6;
        this.maxParticles = 14;
        this.maxDecals = 18;
        this.particlesPerImpact = 2;
        this.maxFxDistanceSq = 40 * 40;
        break;
      case 'medium':
        this.maxShells = 16;
        this.maxParticles = 40;
        this.maxDecals = 42;
        this.particlesPerImpact = 5;
        this.maxFxDistanceSq = 62 * 62;
        break;
      case 'ultra':
        this.maxShells = 36;
        this.maxParticles = 96;
        this.maxDecals = 88;
        this.particlesPerImpact = 9;
        this.maxFxDistanceSq = 100 * 100;
        break;
      case 'high':
      default:
        this.maxShells = 26;
        this.maxParticles = 68;
        this.maxDecals = 64;
        this.particlesPerImpact = 7;
        this.maxFxDistanceSq = 82 * 82;
        break;
    }
    this.trimToCaps();
  }

  private trimToCaps(): void {
    while (this.activeShells.length > this.maxShells) {
      const s = this.activeShells.shift();
      if (s) {
        s.mesh.visible = false;
        this.shellPool.push(s);
      }
    }
    while (this.activeParticles.length > this.maxParticles) {
      const p = this.activeParticles.shift();
      if (p) {
        p.mesh.visible = false;
        this.particlePool.push(p);
      }
    }
    while (this.activeDecals.length > this.maxDecals) {
      const d = this.activeDecals.shift();
      if (d) {
        d.mesh.visible = false;
        this.decalPool.push(d.mesh);
      }
    }
  }

  public spawnShellCasing(origin: THREE.Vector3, rightDir: THREE.Vector3, upDir: THREE.Vector3): void {
    if (this.maxShells <= 0) return;
    if (this.activeShells.length >= this.maxShells) {
      const oldest = this.activeShells.shift();
      if (oldest) {
        oldest.mesh.visible = false;
        this.shellPool.push(oldest);
      }
    }

    let item = this.shellPool.pop();
    if (!item) {
      const mesh = new THREE.Mesh(this.shellGeo, this.shellMat);
      mesh.frustumCulled = true;
      this.scene.add(mesh);
      item = {
        mesh,
        vel: new THREE.Vector3(),
        rotVel: new THREE.Vector3(),
        life: 0,
        bounced: false,
      };
    }

    item.mesh.position.copy(origin);
    item.mesh.rotation.set(Math.random() * 3, Math.random() * 3, Math.random() * 3);
    item.mesh.visible = true;
    const speedRight = 1.85 + Math.random() * 0.95;
    const speedUp = 1.25 + Math.random() * 0.65;
    item.vel
      .copy(rightDir)
      .multiplyScalar(speedRight)
      .addScaledVector(upDir, speedUp);
    item.rotVel.set(
      (Math.random() - 0.5) * 22,
      (Math.random() - 0.5) * 22,
      (Math.random() - 0.5) * 22
    );
    item.life = 1.5;
    item.bounced = false;
    this.activeShells.push(item);
  }

  public spawnMaterialImpact(
    pos: THREE.Vector3,
    normal: THREE.Vector3 | null,
    material: ImpactMaterialKind,
    cameraPos: THREE.Vector3,
    placeDecal = true
  ): void {
    const distSq = pos.distanceToSquared(cameraPos);
    if (distSq > this.maxFxDistanceSq) return;

    if (placeDecal && material !== 'flesh' && normal && this.maxDecals > 0) {
      this.spawnDecal(pos, normal, material);
    }

    if (this.maxParticles <= 0 || this.particlesPerImpact <= 0) return;

    const count = material === 'metal' ? this.particlesPerImpact + 3 : this.particlesPerImpact;
    const sparkMat = this.sparkMats[material];
    const nx = normal ? normal.x : 0;
    const ny = normal ? normal.y : 1;
    const nz = normal ? normal.z : 0;

    // 1) Crisp incandescent spark streaks / blood hit sparks
    for (let i = 0; i < count; i++) {
      const p = this.acquireParticle(false, sparkMat);
      p.mesh.position.copy(pos);
      const spd = material === 'metal' ? 7.2 : material === 'flesh' ? 5.6 : 4.8;
      p.vel.set(
        nx * spd * (0.55 + Math.random() * 0.7) + (Math.random() - 0.5) * spd * 1.15,
        ny * spd * (0.55 + Math.random() * 0.7) + Math.random() * spd * 0.65,
        nz * spd * (0.55 + Math.random() * 0.7) + (Math.random() - 0.5) * spd * 1.15
      );
      _velDir.copy(p.vel).normalize();
      p.mesh.lookAt(pos.x + _velDir.x, pos.y + _velDir.y, pos.z + _velDir.z);
      const lenScale = material === 'metal' ? 0.95 + Math.random() * 0.85 : 0.65 + Math.random() * 0.6;
      p.mesh.scale.set(0.8, 0.8, lenScale);
      p.maxLife = material === 'metal' ? 0.22 : 0.19;
      p.life = p.maxLife;
      this.activeParticles.push(p);
    }

    // 2) Subtle impact dust puff on concrete/wood (realistic VALORANT wall-shot feedback)
    if (material === 'concrete' || material === 'wood') {
      const dustCount = 2;
      for (let i = 0; i < dustCount; i++) {
        const d = this.acquireParticle(true, this.dustMat);
        d.mesh.position.set(
          pos.x + nx * 0.08 + (Math.random() - 0.5) * 0.08,
          pos.y + ny * 0.08 + (Math.random() - 0.5) * 0.08,
          pos.z + nz * 0.08 + (Math.random() - 0.5) * 0.08
        );
        d.mesh.lookAt(cameraPos);
        d.mesh.rotateZ(Math.random() * Math.PI * 2);
        d.vel.set(
          nx * 0.7 + (Math.random() - 0.5) * 0.6,
          0.45 + Math.random() * 0.45,
          nz * 0.7 + (Math.random() - 0.5) * 0.6
        );
        d.mesh.scale.setScalar(0.55 + Math.random() * 0.35);
        d.maxLife = 0.36;
        d.life = d.maxLife;
        this.activeParticles.push(d);
      }
    }
  }

  public spawnMuzzleSmokePuff(
    muzzleWorldPos: THREE.Vector3,
    forwardDir: THREE.Vector3,
    cameraPos: THREE.Vector3
  ): void {
    if (this.maxParticles <= 0) return;
    for (let i = 0; i < 2; i++) {
      const d = this.acquireParticle(true, this.dustMat);
      d.mesh.position.set(
        muzzleWorldPos.x + (Math.random() - 0.5) * 0.05,
        muzzleWorldPos.y + (Math.random() - 0.5) * 0.05,
        muzzleWorldPos.z + (Math.random() - 0.5) * 0.05
      );
      d.mesh.lookAt(cameraPos);
      d.mesh.rotateZ(Math.random() * Math.PI * 2);
      d.vel.set(
        forwardDir.x * (0.9 + Math.random() * 0.6) + (Math.random() - 0.5) * 0.35,
        0.55 + Math.random() * 0.45,
        forwardDir.z * (0.9 + Math.random() * 0.6) + (Math.random() - 0.5) * 0.35
      );
      d.mesh.scale.setScalar(0.26 + Math.random() * 0.16);
      d.maxLife = 0.34;
      d.life = d.maxLife;
      this.activeParticles.push(d);
    }
  }

  public spawnHeadshotBurst(
    pos: THREE.Vector3,
    normal: THREE.Vector3 | null,
    cameraPos: THREE.Vector3
  ): void {
    if (this.maxParticles <= 0) return;
    const distSq = pos.distanceToSquared(cameraPos);
    if (distSq > this.maxFxDistanceSq) return;
    const nx = normal ? normal.x : 0;
    const ny = normal ? normal.y : 0.4;
    const nz = normal ? normal.z : 0;
    // Authentic VALORANT high-contrast golden-white & crimson headshot critical spark starburst
    const count = Math.min(18, this.particlesPerImpact + 10);
    for (let i = 0; i < count; i++) {
      const mat =
        i % 3 === 0
          ? this.sparkMats.metal
          : i % 3 === 1
          ? this.sparkMats.concrete
          : this.sparkMats.flesh;
      const p = this.acquireParticle(false, mat);
      p.mesh.position.copy(pos);
      const angle = (i / count) * Math.PI * 2 + Math.random() * 0.35;
      const elev = (Math.random() - 0.15) * Math.PI * 0.75;
      const spd = 6.8 + Math.random() * 5.2;
      p.vel.set(
        nx * spd * 0.35 + Math.cos(angle) * Math.cos(elev) * spd,
        ny * spd * 0.35 + Math.sin(elev) * spd + 1.8,
        nz * spd * 0.35 + Math.sin(angle) * Math.cos(elev) * spd
      );
      _velDir.copy(p.vel).normalize();
      p.mesh.lookAt(pos.x + _velDir.x, pos.y + _velDir.y, pos.z + _velDir.z);
      p.mesh.scale.set(1.35, 1.35, 1.45 + Math.random() * 0.95);
      p.maxLife = 0.29;
      p.life = p.maxLife;
      this.activeParticles.push(p);
    }
  }

  private acquireParticle(isDust: boolean, mat: THREE.MeshBasicMaterial): ImpactSpark {
    if (this.maxParticles > 0 && this.activeParticles.length >= this.maxParticles) {
      const oldest = this.activeParticles.shift();
      if (oldest) {
        oldest.mesh.visible = false;
        this.particlePool.push(oldest);
      }
    }
    let p = this.particlePool.pop();
    if (!p) {
      const mesh = new THREE.Mesh(isDust ? this.dustGeo : this.sparkGeo, mat);
      mesh.frustumCulled = true;
      this.scene.add(mesh);
      p = { mesh, vel: new THREE.Vector3(), life: 0, maxLife: 0.25, isDust };
    } else {
      p.isDust = isDust;
      p.mesh.geometry = isDust ? this.dustGeo : this.sparkGeo;
      p.mesh.material = mat;
      p.mesh.visible = true;
    }
    return p;
  }

  private spawnDecal(pos: THREE.Vector3, normal: THREE.Vector3, material: 'concrete' | 'wood' | 'metal'): void {
    if (this.maxDecals <= 0) return;
    if (this.activeDecals.length >= this.maxDecals) {
      const oldest = this.activeDecals.shift();
      if (oldest) {
        oldest.mesh.visible = false;
        this.decalPool.push(oldest.mesh);
      }
    }

    const mat =
      material === 'wood'
        ? this.decalMatWood
        : material === 'metal'
        ? this.decalMatMetal
        : this.decalMatConcrete;

    let mesh = this.decalPool.pop();
    if (!mesh) {
      mesh = new THREE.Mesh(this.decalGeo, mat);
      mesh.frustumCulled = true;
      this.scene.add(mesh);
    } else {
      mesh.material = mat;
      mesh.visible = true;
    }

    _offset.copy(normal).normalize();
    mesh.position.copy(pos).addScaledVector(_offset, 0.014);
    _quat.setFromUnitVectors(_up, _offset);
    mesh.quaternion.copy(_quat);
    mesh.rotateZ(Math.random() * Math.PI * 2);
    const s = 0.75 + Math.random() * 0.45;
    mesh.scale.setScalar(s);

    this.activeDecals.push({ mesh, createdAt: performance.now() });
  }

  public update(dt: number, onShellBounce?: () => void): void {
    // Update brass shells
    for (let i = this.activeShells.length - 1; i >= 0; i--) {
      const s = this.activeShells[i];
      s.life -= dt;
      if (s.life <= 0) {
        s.mesh.visible = false;
        this.shellPool.push(s);
        this.activeShells.splice(i, 1);
        continue;
      }
      s.vel.y -= 9.8 * dt;
      s.mesh.position.addScaledVector(s.vel, dt);
      s.mesh.rotation.x += s.rotVel.x * dt;
      s.mesh.rotation.y += s.rotVel.y * dt;
      s.mesh.rotation.z += s.rotVel.z * dt;
      if (s.mesh.position.y < 0.02) {
        s.mesh.position.y = 0.02;
        s.vel.y = Math.abs(s.vel.y) * 0.35;
        s.vel.x *= 0.65;
        s.vel.z *= 0.65;
        if (!s.bounced) {
          s.bounced = true;
          onShellBounce?.();
        }
      }
    }

    // Update impact sparks & rising dust puffs
    for (let i = this.activeParticles.length - 1; i >= 0; i--) {
      const p = this.activeParticles[i];
      p.life -= dt;
      if (p.life <= 0) {
        p.mesh.visible = false;
        this.particlePool.push(p);
        this.activeParticles.splice(i, 1);
        continue;
      }
      const ratio = Math.max(0.05, p.life / p.maxLife);
      if (p.isDust) {
        p.vel.multiplyScalar(Math.max(0, 1 - dt * 3.5));
        p.mesh.position.addScaledVector(p.vel, dt);
        const expand = 0.75 + (1 - ratio) * 1.45;
        p.mesh.scale.setScalar(expand);
      } else {
        p.vel.y -= 13.5 * dt;
        p.mesh.position.addScaledVector(p.vel, dt);
        if (p.vel.lengthSq() > 0.05) {
          _velDir.copy(p.vel).normalize();
          p.mesh.lookAt(
            p.mesh.position.x + _velDir.x,
            p.mesh.position.y + _velDir.y,
            p.mesh.position.z + _velDir.z
          );
        }
        p.mesh.scale.set(ratio * 0.85, ratio * 0.85, Math.max(0.25, ratio * 1.1));
      }
    }
  }

  public clearRound(): void {
    for (const s of this.activeShells) {
      s.mesh.visible = false;
      this.shellPool.push(s);
    }
    this.activeShells.length = 0;

    for (const p of this.activeParticles) {
      p.mesh.visible = false;
      this.particlePool.push(p);
    }
    this.activeParticles.length = 0;

    for (const d of this.activeDecals) {
      d.mesh.visible = false;
      this.decalPool.push(d.mesh);
    }
    this.activeDecals.length = 0;
  }

  public clearDecalsOnly(): void {
    for (const d of this.activeDecals) {
      d.mesh.visible = false;
      this.decalPool.push(d.mesh);
    }
    this.activeDecals.length = 0;
  }

  public getActiveCount(): number {
    return this.activeShells.length + this.activeParticles.length + this.activeDecals.length;
  }

  public dispose(): void {
    const removeMesh = (m: THREE.Mesh) => {
      this.scene.remove(m);
    };
    this.activeShells.forEach((s) => removeMesh(s.mesh));
    this.shellPool.forEach((s) => removeMesh(s.mesh));
    this.activeParticles.forEach((p) => removeMesh(p.mesh));
    this.particlePool.forEach((p) => removeMesh(p.mesh));
    this.activeDecals.forEach((d) => removeMesh(d.mesh));
    this.decalPool.forEach((m) => removeMesh(m));

    this.activeShells = [];
    this.shellPool = [];
    this.activeParticles = [];
    this.particlePool = [];
    this.activeDecals = [];
    this.decalPool = [];

    this.shellGeo.dispose();
    this.shellMat.dispose();
    this.sparkGeo.dispose();
    this.dustGeo.dispose();
    this.dustTex.dispose();
    this.dustMat.dispose();
    this.decalGeo.dispose();
    this.decalTexConcrete.dispose();
    this.decalTexWood.dispose();
    this.decalTexMetal.dispose();
    this.decalMatConcrete.dispose();
    this.decalMatWood.dispose();
    this.decalMatMetal.dispose();
    Object.values(this.sparkMats).forEach((m) => m.dispose());
  }
}
