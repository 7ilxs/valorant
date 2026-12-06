import * as THREE from 'three';
import { WEAPONS } from './constants';
import type {
  BulletImpactStyle,
  HitEffectMode,
  ResolvedGraphicsQuality,
  WeaponId,
} from './types';

export type ImpactMaterialKind = 'concrete' | 'wood' | 'metal' | 'flesh';

export interface ImpactVfxSettings {
  style?: BulletImpactStyle;
  scale?: number;
  durationSec?: number;
  hitEffectMode?: HitEffectMode;
}

export interface WeaponMuzzleFlashProfile {
  silenced: boolean;
  scale: number;
  durationSec: number;
  lightIntensity: number;
  lightDistance: number;
  flashColorHex: number;
  lightColorHex: number;
  coreColorHex: number;
  coreOpacity: number;
}

/**
 * Per-weapon volumetric muzzle flash & dynamic short point-light profile:
 * - Silenced (Phantom / Ghost / Spectre): subtle compact cool flash & dim light
 * - Snipers (Operator / Outlaw / Marshal): intense blinding plume & wide light
 * - Heavy / Shotguns (Odin / Ares / Judge / Bucky / Shorty): broad fiery blast
 * - Rifles & High-caliber (Vandal / Guardian / Bulldog / Sheriff): crisp punchy gold-amber flash
 * - SMGs / Light sidearms (Stinger / Frenzy / Classic): compact rapid flash
 * - Melee (Knife): disabled
 */
export function getWeaponMuzzleFlashProfile(weaponId: WeaponId): WeaponMuzzleFlashProfile {
  const cfg = WEAPONS[weaponId];
  if (!cfg || cfg.category === 'melee') {
    return {
      silenced: false,
      scale: 0,
      durationSec: 0,
      lightIntensity: 0,
      lightDistance: 0,
      flashColorHex: 0xfff5d6,
      lightColorHex: 0xffb454,
      coreColorHex: 0xffffff,
      coreOpacity: 0,
    };
  }
  if (cfg.silenced) {
    return {
      silenced: true,
      scale: weaponId === 'ghost' ? 0.54 : 0.64,
      durationSec: 0.035,
      lightIntensity: weaponId === 'ghost' ? 0.68 : 0.85,
      lightDistance: 3.8,
      flashColorHex: 0xdbeafe,
      lightColorHex: 0xcbe7ff,
      coreColorHex: 0xf0f9ff,
      coreOpacity: 0.64,
    };
  }
  if (cfg.category === 'sniper') {
    const isOp = weaponId === 'operator';
    return {
      silenced: false,
      scale: isOp ? 1.66 : 1.46,
      durationSec: isOp ? 0.055 : 0.05,
      lightIntensity: isOp ? 4.6 : 3.9,
      lightDistance: isOp ? 9.5 : 8.2,
      flashColorHex: 0xfff8de,
      lightColorHex: 0xffc971,
      coreColorHex: 0xffffff,
      coreOpacity: 1.0,
    };
  }
  if (cfg.category === 'heavy' || cfg.category === 'shotgun') {
    return {
      silenced: false,
      scale: cfg.category === 'shotgun' ? 1.42 : 1.28,
      durationSec: 0.048,
      lightIntensity: cfg.category === 'shotgun' ? 3.6 : 3.2,
      lightDistance: 7.8,
      flashColorHex: 0xffdf99,
      lightColorHex: 0xffa940,
      coreColorHex: 0xfffbeb,
      coreOpacity: 0.98,
    };
  }
  if (cfg.category === 'rifle' || weaponId === 'sheriff') {
    return {
      silenced: false,
      scale: weaponId === 'sheriff' ? 1.24 : 1.18,
      durationSec: 0.044,
      lightIntensity: weaponId === 'sheriff' ? 3.3 : 3.1,
      lightDistance: 6.8,
      flashColorHex: 0xfff0c2,
      lightColorHex: 0xffb854,
      coreColorHex: 0xffffff,
      coreOpacity: 0.96,
    };
  }
  return {
    silenced: false,
    scale: 0.9,
    durationSec: 0.038,
    lightIntensity: 2.25,
    lightDistance: 5.2,
    flashColorHex: 0xffe9b5,
    lightColorHex: 0xffb85c,
    coreColorHex: 0xfffdf2,
    coreOpacity: 0.88,
  };
}

interface ShellCasing {
  mesh: THREE.Mesh;
  vel: THREE.Vector3;
  rotVel: THREE.Vector3;
  life: number;
  bounced: boolean;
}

type ParticleKind = 'spark' | 'dust' | 'blood_mist' | 'crit_ring';

interface ImpactSpark {
  mesh: THREE.Mesh;
  vel: THREE.Vector3;
  life: number;
  maxLife: number;
  kind: ParticleKind;
  baseScale: number;
}

interface BulletDecal {
  mesh: THREE.Mesh;
  createdAt: number;
  life: number;
  maxLife: number;
  baseScale: number;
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

/** High-contrast AimPro-style vibrant recoil & spray-pattern bullet impact marker */
function createVibrantImpactTexture(): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const cx = size / 2;
  const cy = size / 2;

  ctx.clearRect(0, 0, size, size);

  // Outer luminous cyan-magenta glow halo
  const halo = ctx.createRadialGradient(cx, cy, 10, cx, cy, 58);
  halo.addColorStop(0.0, 'rgba(0, 245, 212, 0.95)');
  halo.addColorStop(0.42, 'rgba(0, 245, 212, 0.45)');
  halo.addColorStop(0.75, 'rgba(255, 42, 164, 0.22)');
  halo.addColorStop(1.0, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = halo;
  ctx.beginPath();
  ctx.arc(cx, cy, 58, 0, Math.PI * 2);
  ctx.fill();

  // Dark contrast ring for crisp legibility on bright sunlit walls
  ctx.strokeStyle = 'rgba(8, 13, 22, 0.92)';
  ctx.lineWidth = 10;
  ctx.beginPath();
  ctx.arc(cx, cy, 34, 0, Math.PI * 2);
  ctx.stroke();

  // Bright neon cyan outer ring
  ctx.strokeStyle = '#00f5d4';
  ctx.lineWidth = 5.5;
  ctx.beginPath();
  ctx.arc(cx, cy, 34, 0, Math.PI * 2);
  ctx.stroke();

  // Inner vivid magenta bullseye dot + crisp white pinpoint center
  ctx.fillStyle = '#ff2a85';
  ctx.beginPath();
  ctx.arc(cx, cy, 17, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(cx, cy, 7.5, 0, Math.PI * 2);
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

function createBloodMistTexture(): THREE.CanvasTexture {
  const size = 64;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const g = ctx.createRadialGradient(32, 32, 3, 32, 32, 30);
  g.addColorStop(0, 'rgba(220, 26, 44, 0.92)');
  g.addColorStop(0.42, 'rgba(160, 16, 30, 0.58)');
  g.addColorStop(0.75, 'rgba(95, 10, 18, 0.22)');
  g.addColorStop(1, 'rgba(60, 0, 0, 0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function createCritRingTexture(): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const cx = 64;
  const cy = 64;
  ctx.clearRect(0, 0, size, size);

  // Expanding critical-hit energy ring
  const ringGrad = ctx.createRadialGradient(cx, cy, 24, cx, cy, 58);
  ringGrad.addColorStop(0.0, 'rgba(255, 255, 255, 0)');
  ringGrad.addColorStop(0.55, 'rgba(255, 250, 220, 0.95)');
  ringGrad.addColorStop(0.74, 'rgba(255, 180, 72, 0.72)');
  ringGrad.addColorStop(1.0, 'rgba(255, 70, 85, 0)');
  ctx.fillStyle = ringGrad;
  ctx.beginPath();
  ctx.arc(cx, cy, 58, 0, Math.PI * 2);
  ctx.fill();

  // Sharp 4-point headshot star cross
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.95)';
  ctx.lineWidth = 4;
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * 14, cy + Math.sin(a) * 14);
    ctx.lineTo(cx + Math.cos(a) * 56, cy + Math.sin(a) * 56);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Strictly pooled ballistic VFX manager (gleaming brass shell casings, textured
 * bullet craters & vibrant recoil markers, directional incandescent spark streaks,
 * impact dust puffs, and configurable Blood / No Blood / Off hit feedback).
 */
export class BallisticEffectsManager {
  private scene: THREE.Scene;
  private shellGeo: THREE.CylinderGeometry;
  private shellMat: THREE.MeshStandardMaterial;
  private sparkGeo: THREE.BoxGeometry;
  private dustGeo: THREE.PlaneGeometry;
  private dustTex: THREE.CanvasTexture;
  private dustMat: THREE.MeshBasicMaterial;
  private bloodMistTex: THREE.CanvasTexture;
  private bloodMistMat: THREE.MeshBasicMaterial;
  private critRingGeo: THREE.PlaneGeometry;
  private critRingTex: THREE.CanvasTexture;
  private critRingMatBlood: THREE.MeshBasicMaterial;
  private critRingMatNoBlood: THREE.MeshBasicMaterial;
  private decalGeo: THREE.PlaneGeometry;
  private decalTexConcrete: THREE.CanvasTexture;
  private decalTexWood: THREE.CanvasTexture;
  private decalTexMetal: THREE.CanvasTexture;
  private decalTexVibrant: THREE.CanvasTexture;
  private decalMatConcrete: THREE.MeshBasicMaterial;
  private decalMatWood: THREE.MeshBasicMaterial;
  private decalMatMetal: THREE.MeshBasicMaterial;
  private decalMatVibrant: THREE.MeshBasicMaterial;
  private sparkMats: Record<ImpactMaterialKind, THREE.MeshBasicMaterial>;
  private bloodDropMat: THREE.MeshBasicMaterial;
  private noBloodSparkCyanMat: THREE.MeshBasicMaterial;
  private noBloodSparkGoldMat: THREE.MeshBasicMaterial;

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

  // Phase 5 configurable impact & hit-feedback state
  private impactStyle: BulletImpactStyle = 'default';
  private impactScale = 1.0;
  private impactDurationSec = 12;
  private hitEffectMode: HitEffectMode = 'blood';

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

    this.bloodDropMat = new THREE.MeshBasicMaterial({
      color: 0xd91c34,
      transparent: true,
      opacity: 0.95,
      depthWrite: false,
    });
    this.noBloodSparkCyanMat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.96,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.noBloodSparkGoldMat = new THREE.MeshBasicMaterial({
      color: 0xfde047,
      transparent: true,
      opacity: 0.98,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });

    this.dustGeo = new THREE.PlaneGeometry(0.28, 0.28);
    this.dustTex = createDustPuffTexture();
    this.dustMat = new THREE.MeshBasicMaterial({
      map: this.dustTex,
      transparent: true,
      opacity: 0.55,
      depthWrite: false,
      side: THREE.DoubleSide,
    });

    this.bloodMistTex = createBloodMistTexture();
    this.bloodMistMat = new THREE.MeshBasicMaterial({
      map: this.bloodMistTex,
      transparent: true,
      opacity: 0.82,
      depthWrite: false,
      side: THREE.DoubleSide,
    });

    this.critRingGeo = new THREE.PlaneGeometry(0.52, 0.52);
    this.critRingTex = createCritRingTexture();
    this.critRingMatBlood = new THREE.MeshBasicMaterial({
      map: this.critRingTex,
      color: 0xffb830,
      transparent: true,
      opacity: 0.98,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    this.critRingMatNoBlood = new THREE.MeshBasicMaterial({
      map: this.critRingTex,
      color: 0xfff07a,
      transparent: true,
      opacity: 0.98,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });

    // Realistic textured bullet holes (crater + radial cracks + scorch ring) & Vibrant AimPro marker
    this.decalGeo = new THREE.PlaneGeometry(0.15, 0.15);
    this.decalTexConcrete = createBulletHoleTexture('concrete');
    this.decalTexWood = createBulletHoleTexture('wood');
    this.decalTexMetal = createBulletHoleTexture('metal');
    this.decalTexVibrant = createVibrantImpactTexture();

    this.decalMatConcrete = new THREE.MeshBasicMaterial({
      map: this.decalTexConcrete,
      transparent: true,
      opacity: 0.94,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -4,
      polygonOffsetUnits: -4,
    });
    this.decalMatWood = new THREE.MeshBasicMaterial({
      map: this.decalTexWood,
      transparent: true,
      opacity: 0.94,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -4,
      polygonOffsetUnits: -4,
    });
    this.decalMatMetal = new THREE.MeshBasicMaterial({
      map: this.decalTexMetal,
      transparent: true,
      opacity: 0.96,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -4,
      polygonOffsetUnits: -4,
    });
    this.decalMatVibrant = new THREE.MeshBasicMaterial({
      map: this.decalTexVibrant,
      transparent: true,
      opacity: 0.98,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -5,
      polygonOffsetUnits: -5,
    });
  }

  public setImpactSettings(cfg: ImpactVfxSettings): void {
    const prevStyle = this.impactStyle;
    const prevScale = this.impactScale;

    if (cfg.style === 'off' || cfg.style === 'default' || cfg.style === 'vibrant') {
      this.impactStyle = cfg.style;
    }
    if (typeof cfg.scale === 'number' && Number.isFinite(cfg.scale)) {
      this.impactScale = THREE.MathUtils.clamp(cfg.scale, 0.5, 2.0);
    }
    if (typeof cfg.durationSec === 'number' && Number.isFinite(cfg.durationSec)) {
      this.impactDurationSec = THREE.MathUtils.clamp(cfg.durationSec, 2, 30);
    }
    if (cfg.hitEffectMode === 'blood' || cfg.hitEffectMode === 'no_blood' || cfg.hitEffectMode === 'off') {
      this.hitEffectMode = cfg.hitEffectMode;
    }

    if (this.impactStyle === 'off') {
      this.clearDecalsOnly();
    } else {
      if (this.impactStyle !== prevStyle) {
        for (const d of this.activeDecals) {
          d.mesh.material =
            this.impactStyle === 'vibrant' ? this.decalMatVibrant : this.decalMatConcrete;
        }
      }
      if (Math.abs(this.impactScale - prevScale) > 0.001) {
        for (const d of this.activeDecals) {
          d.mesh.scale.setScalar(d.baseScale * this.impactScale);
        }
      }
    }
  }

  public applyQuality(quality: ResolvedGraphicsQuality, maxImpactsCap?: number): void {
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
    if (typeof maxImpactsCap === 'number' && Number.isFinite(maxImpactsCap) && quality !== 'very_low') {
      // Scale decal ceiling in sync with quality preset maxImpacts (minimum 12 for recoil practice readability)
      this.maxDecals = Math.min(this.maxDecals, Math.max(12, Math.round(maxImpactsCap * 3.2)));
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

    if (material === 'flesh') {
      this.spawnHitEffect(pos, normal, cameraPos, false);
      return;
    }

    if (
      placeDecal &&
      this.impactStyle !== 'off' &&
      normal &&
      this.maxDecals > 0
    ) {
      this.spawnDecal(pos, normal, material);
    }

    if (this.maxParticles <= 0 || this.particlesPerImpact <= 0) return;

    // When bullet impact style is 'off', keep only minimal crisp sparks; in 'default'/'vibrant', spawn full material burst
    const count =
      this.impactStyle === 'off'
        ? Math.max(1, Math.floor(this.particlesPerImpact * 0.35))
        : material === 'metal'
          ? this.particlesPerImpact + 3
          : this.particlesPerImpact;
    const sparkMat =
      this.impactStyle === 'vibrant' ? this.noBloodSparkCyanMat : this.sparkMats[material];
    const nx = normal ? normal.x : 0;
    const ny = normal ? normal.y : 1;
    const nz = normal ? normal.z : 0;

    // 1) Crisp incandescent spark streaks
    for (let i = 0; i < count; i++) {
      const p = this.acquireParticle('spark', sparkMat);
      p.mesh.position.copy(pos);
      const spd = material === 'metal' ? 7.2 : 4.8;
      p.vel.set(
        nx * spd * (0.55 + Math.random() * 0.7) + (Math.random() - 0.5) * spd * 1.15,
        ny * spd * (0.55 + Math.random() * 0.7) + Math.random() * spd * 0.65,
        nz * spd * (0.55 + Math.random() * 0.7) + (Math.random() - 0.5) * spd * 1.15
      );
      _velDir.copy(p.vel).normalize();
      p.mesh.lookAt(pos.x + _velDir.x, pos.y + _velDir.y, pos.z + _velDir.z);
      const lenScale =
        material === 'metal' ? 0.95 + Math.random() * 0.85 : 0.65 + Math.random() * 0.6;
      p.baseScale = lenScale;
      p.mesh.scale.set(0.8, 0.8, lenScale);
      p.maxLife = material === 'metal' ? 0.22 : 0.19;
      p.life = p.maxLife;
      this.activeParticles.push(p);
    }

    // 2) Subtle impact dust puff on concrete/wood (realistic VALORANT wall-shot feedback)
    if (
      this.impactStyle === 'default' &&
      (material === 'concrete' || material === 'wood')
    ) {
      const dustCount = 2;
      for (let i = 0; i < dustCount; i++) {
        const d = this.acquireParticle('dust', this.dustMat);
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
        d.baseScale = 0.55 + Math.random() * 0.35;
        d.mesh.scale.setScalar(d.baseScale);
        d.maxLife = 0.36;
        d.life = d.maxLife;
        this.activeParticles.push(d);
      }
    }
  }

  /**
   * Configurable character hit feedback supporting:
   * - 'blood': Crimson blood droplets + mist on body; dramatic crimson-gold starburst + critical ring on headshot
   * - 'no_blood': Clean competitive cyan/gold sparks on body; radiant gold-white starburst + critical ring on headshot
   * - 'off': No flesh hit particles (crosshair hitmarker & sound remain active)
   */
  public spawnHitEffect(
    pos: THREE.Vector3,
    normal: THREE.Vector3 | null,
    cameraPos: THREE.Vector3,
    headshot: boolean
  ): void {
    if (this.hitEffectMode === 'off' || this.maxParticles <= 0) return;
    const distSq = pos.distanceToSquared(cameraPos);
    if (distSq > this.maxFxDistanceSq) return;

    const nx = normal ? normal.x : 0;
    const ny = normal ? normal.y : 0.45;
    const nz = normal ? normal.z : 0;

    if (this.hitEffectMode === 'blood') {
      const count = headshot
        ? Math.min(22, this.particlesPerImpact + 14)
        : Math.max(4, this.particlesPerImpact);
      for (let i = 0; i < count; i++) {
        const mat = headshot
          ? i % 5 === 0
            ? this.noBloodSparkGoldMat
            : i % 5 === 1
              ? this.sparkMats.concrete
              : i % 5 === 2
                ? this.sparkMats.metal
                : i % 5 === 3
                  ? this.sparkMats.flesh
                  : this.bloodDropMat
          : i % 2 === 0
            ? this.bloodDropMat
            : this.sparkMats.flesh;
        const p = this.acquireParticle('spark', mat);
        p.mesh.position.copy(pos);
        const angle = (i / count) * Math.PI * 2 + Math.random() * 0.4;
        const elev = (Math.random() - 0.2) * Math.PI * (headshot ? 0.8 : 0.55);
        const spd = headshot ? 7.2 + Math.random() * 5.8 : 4.2 + Math.random() * 2.8;
        p.vel.set(
          nx * spd * 0.4 + Math.cos(angle) * Math.cos(elev) * spd,
          ny * spd * 0.4 + Math.sin(elev) * spd + (headshot ? 2.2 : 0.9),
          nz * spd * 0.4 + Math.sin(angle) * Math.cos(elev) * spd
        );
        _velDir.copy(p.vel).normalize();
        p.mesh.lookAt(pos.x + _velDir.x, pos.y + _velDir.y, pos.z + _velDir.z);
        const w = headshot ? 1.48 : 0.92;
        const l = headshot ? 1.65 + Math.random() * 1.0 : 0.65 + Math.random() * 0.55;
        p.baseScale = l;
        p.mesh.scale.set(w, w, l);
        p.maxLife = headshot ? 0.3 : 0.22;
        p.life = p.maxLife;
        this.activeParticles.push(p);
      }

      // Crimson blood mist puff(s)
      const mistCount = headshot ? 3 : 2;
      for (let i = 0; i < mistCount; i++) {
        const m = this.acquireParticle('blood_mist', this.bloodMistMat);
        m.mesh.position.set(
          pos.x + (Math.random() - 0.5) * 0.1,
          pos.y + (Math.random() - 0.5) * 0.1,
          pos.z + (Math.random() - 0.5) * 0.1
        );
        m.mesh.lookAt(cameraPos);
        m.mesh.rotateZ(Math.random() * Math.PI * 2);
        m.vel.set(
          nx * 1.1 + (Math.random() - 0.5) * 1.1,
          0.35 + Math.random() * 0.65,
          nz * 1.1 + (Math.random() - 0.5) * 1.1
        );
        m.baseScale = headshot ? 0.85 + Math.random() * 0.4 : 0.55 + Math.random() * 0.28;
        m.mesh.scale.setScalar(m.baseScale);
        m.maxLife = headshot ? 0.34 : 0.26;
        m.life = m.maxLife;
        this.activeParticles.push(m);
      }

      if (headshot) {
        this.spawnCriticalRing(pos, cameraPos, true);
      }
      return;
    }

    // 'no_blood' competitive high-visibility spark mode (vivid yellow/orange starburst on headshot)
    const count = headshot
      ? Math.min(22, this.particlesPerImpact + 14)
      : Math.max(4, this.particlesPerImpact);
    for (let i = 0; i < count; i++) {
      const mat = headshot
        ? i % 3 === 0
          ? this.noBloodSparkGoldMat
          : i % 3 === 1
            ? this.sparkMats.concrete
            : this.sparkMats.metal
        : i % 2 === 0
          ? this.noBloodSparkCyanMat
          : this.noBloodSparkGoldMat;
      const p = this.acquireParticle('spark', mat);
      p.mesh.position.copy(pos);
      const angle = (i / count) * Math.PI * 2 + Math.random() * 0.35;
      const elev = (Math.random() - 0.18) * Math.PI * (headshot ? 0.82 : 0.55);
      const spd = headshot ? 7.6 + Math.random() * 5.4 : 4.8 + Math.random() * 3.0;
      p.vel.set(
        nx * spd * 0.38 + Math.cos(angle) * Math.cos(elev) * spd,
        ny * spd * 0.38 + Math.sin(elev) * spd + (headshot ? 2.1 : 0.9),
        nz * spd * 0.38 + Math.sin(angle) * Math.cos(elev) * spd
      );
      _velDir.copy(p.vel).normalize();
      p.mesh.lookAt(pos.x + _velDir.x, pos.y + _velDir.y, pos.z + _velDir.z);
      const w = headshot ? 1.5 : 0.9;
      const l = headshot ? 1.7 + Math.random() * 1.0 : 0.78 + Math.random() * 0.55;
      p.baseScale = l;
      p.mesh.scale.set(w, w, l);
      p.maxLife = headshot ? 0.3 : 0.2;
      p.life = p.maxLife;
      this.activeParticles.push(p);
    }

    if (headshot) {
      this.spawnCriticalRing(pos, cameraPos, false);
    }
  }

  private spawnCriticalRing(pos: THREE.Vector3, cameraPos: THREE.Vector3, bloodMode: boolean): void {
    const ring = this.acquireParticle(
      'crit_ring',
      bloodMode ? this.critRingMatBlood : this.critRingMatNoBlood
    );
    ring.mesh.position.copy(pos);
    ring.mesh.lookAt(cameraPos);
    ring.mesh.rotateZ(Math.random() * Math.PI);
    ring.vel.set(0, 0, 0);
    ring.baseScale = 0.68;
    ring.mesh.scale.setScalar(ring.baseScale);
    ring.maxLife = 0.19;
    ring.life = ring.maxLife;
    this.activeParticles.push(ring);
  }

  public spawnMuzzleSmokePuff(
    muzzleWorldPos: THREE.Vector3,
    forwardDir: THREE.Vector3,
    cameraPos: THREE.Vector3
  ): void {
    if (this.maxParticles <= 0) return;
    for (let i = 0; i < 2; i++) {
      const d = this.acquireParticle('dust', this.dustMat);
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
      d.baseScale = 0.26 + Math.random() * 0.16;
      d.mesh.scale.setScalar(d.baseScale);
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
    this.spawnHitEffect(pos, normal, cameraPos, true);
  }

  private acquireParticle(kind: ParticleKind, mat: THREE.MeshBasicMaterial): ImpactSpark {
    if (this.maxParticles > 0 && this.activeParticles.length >= this.maxParticles) {
      const oldest = this.activeParticles.shift();
      if (oldest) {
        oldest.mesh.visible = false;
        this.particlePool.push(oldest);
      }
    }
    const targetGeo =
      kind === 'crit_ring'
        ? this.critRingGeo
        : kind === 'dust' || kind === 'blood_mist'
          ? this.dustGeo
          : this.sparkGeo;

    let p = this.particlePool.pop();
    if (!p) {
      const mesh = new THREE.Mesh(targetGeo, mat);
      mesh.frustumCulled = true;
      this.scene.add(mesh);
      p = { mesh, vel: new THREE.Vector3(), life: 0, maxLife: 0.25, kind, baseScale: 1 };
    } else {
      p.kind = kind;
      p.mesh.geometry = targetGeo;
      p.mesh.material = mat;
      p.mesh.visible = true;
    }
    return p;
  }

  private spawnDecal(
    pos: THREE.Vector3,
    normal: THREE.Vector3,
    material: 'concrete' | 'wood' | 'metal'
  ): void {
    if (this.maxDecals <= 0 || this.impactStyle === 'off') return;
    if (this.activeDecals.length >= this.maxDecals) {
      const oldest = this.activeDecals.shift();
      if (oldest) {
        oldest.mesh.visible = false;
        this.decalPool.push(oldest.mesh);
      }
    }

    const mat =
      this.impactStyle === 'vibrant'
        ? this.decalMatVibrant
        : material === 'wood'
          ? this.decalMatWood
          : material === 'metal'
            ? this.decalMatMetal
            : this.decalMatConcrete;

    let mesh = this.decalPool.pop();
    if (!mesh) {
      mesh = new THREE.Mesh(this.decalGeo, mat);
      mesh.frustumCulled = true;
      mesh.renderOrder = 2;
      this.scene.add(mesh);
    } else {
      mesh.material = mat;
      mesh.visible = true;
    }

    _offset.copy(normal).normalize();
    mesh.position.copy(pos).addScaledVector(_offset, 0.022);
    _quat.setFromUnitVectors(_up, _offset);
    mesh.quaternion.copy(_quat);
    if (this.impactStyle !== 'vibrant') {
      mesh.rotateZ(Math.random() * Math.PI * 2);
    }
    const baseScale =
      this.impactStyle === 'vibrant' ? 1.05 : 0.78 + Math.random() * 0.42;
    mesh.scale.setScalar(baseScale * this.impactScale);

    const maxLife = this.impactDurationSec;
    this.activeDecals.push({
      mesh,
      createdAt: performance.now(),
      life: maxLife,
      maxLife,
      baseScale,
    });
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

    // Update impact sparks, blood mist, dust puffs, and headshot critical rings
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
      if (p.kind === 'crit_ring') {
        const expand = p.baseScale * (0.85 + (1 - ratio) * 2.55);
        p.mesh.scale.setScalar(expand);
      } else if (p.kind === 'dust' || p.kind === 'blood_mist') {
        p.vel.multiplyScalar(Math.max(0, 1 - dt * 3.5));
        p.mesh.position.addScaledVector(p.vel, dt);
        const expand = p.baseScale * (0.8 + (1 - ratio) * 1.4);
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
        p.mesh.scale.set(
          ratio * 0.85,
          ratio * 0.85,
          Math.max(0.25, ratio * p.baseScale)
        );
      }
    }

    // Auto-expire bullet decals after configured duration (smooth shrink over final 0.35s)
    for (let i = this.activeDecals.length - 1; i >= 0; i--) {
      const d = this.activeDecals[i];
      d.life -= dt;
      if (d.life <= 0) {
        d.mesh.visible = false;
        this.decalPool.push(d.mesh);
        this.activeDecals.splice(i, 1);
      } else if (d.life < 0.35) {
        const fadeScale = Math.max(0.05, d.life / 0.35);
        d.mesh.scale.setScalar(d.baseScale * this.impactScale * fadeScale);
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
    this.bloodMistTex.dispose();
    this.bloodMistMat.dispose();
    this.critRingGeo.dispose();
    this.critRingTex.dispose();
    this.critRingMatBlood.dispose();
    this.critRingMatNoBlood.dispose();
    this.decalGeo.dispose();
    this.decalTexConcrete.dispose();
    this.decalTexWood.dispose();
    this.decalTexMetal.dispose();
    this.decalTexVibrant.dispose();
    this.decalMatConcrete.dispose();
    this.decalMatWood.dispose();
    this.decalMatMetal.dispose();
    this.decalMatVibrant.dispose();
    this.bloodDropMat.dispose();
    this.noBloodSparkCyanMat.dispose();
    this.noBloodSparkGoldMat.dispose();
    Object.values(this.sparkMats).forEach((m) => m.dispose());
  }
}
