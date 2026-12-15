import * as THREE from 'three';

interface PendingDeathMarker {
  actorId: string;
  position: THREE.Vector3;
  colorHex: number;
  remainingSec: number;
}

interface ActiveDeathMarker {
  actorId: string;
  group: THREE.Group;
  tagRig: THREE.Group;
  outerPillar: THREE.Mesh;
  corePillar: THREE.Mesh;
  groundRing: THREE.Mesh;
  materials: THREE.Material[];
  ageSec: number;
  phaseOffset: number;
}

const MAX_ACTIVE_DEATH_MARKERS = 16;

function createPillarGradientTexture(): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = 32;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  const grad = ctx.createLinearGradient(0, 128, 0, 0);
  grad.addColorStop(0.0, 'rgba(255,255,255,0.92)');
  grad.addColorStop(0.14, 'rgba(255,255,255,0.68)');
  grad.addColorStop(0.52, 'rgba(255,255,255,0.22)');
  grad.addColorStop(0.86, 'rgba(255,255,255,0.04)');
  grad.addColorStop(1.0, 'rgba(255,255,255,0.0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 32, 128);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.needsUpdate = true;
  return tex;
}

function createDogTagGeometry(): THREE.ExtrudeGeometry {
  const w = 0.085;
  const h = 0.14;
  const r = 0.022;
  const shape = new THREE.Shape();
  shape.moveTo(-w + r, -h);
  shape.lineTo(w - r, -h);
  shape.quadraticCurveTo(w, -h, w, -h + r);
  shape.lineTo(w, h - r);
  shape.quadraticCurveTo(w, h, w - r, h);
  shape.lineTo(-w + r, h);
  shape.quadraticCurveTo(-w, h, -w, h - r);
  // Subtle military notch on left edge
  shape.lineTo(-w, 0.018);
  shape.lineTo(-w + 0.014, 0.0);
  shape.lineTo(-w, -0.018);
  shape.lineTo(-w, -h + r);
  shape.quadraticCurveTo(-w, -h, -w + r, -h);

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.012,
    bevelEnabled: true,
    bevelThickness: 0.004,
    bevelSize: 0.004,
    bevelSegments: 2,
  });
  geo.center();
  return geo;
}

/**
 * Manages ground Dog Tag + Vertical Light Pillar markers spawned ~2 seconds after
 * an actor elimination, with shared geometries and strict disposal on respawn,
 * round start, mode switch, and engine teardown.
 */
export class DeathMarkerManager {
  private readonly scene: THREE.Scene;
  private enabled = true;
  private renderVisible = true;
  private pending: PendingDeathMarker[] = [];
  private active: ActiveDeathMarker[] = [];

  // Shared GPU resources created once and disposed on teardown
  private readonly tagGeo: THREE.ExtrudeGeometry;
  private readonly stripeGeo: THREE.BoxGeometry;
  private readonly chainRingGeo: THREE.TorusGeometry;
  private readonly groundRingGeo: THREE.RingGeometry;
  private readonly groundDiscGeo: THREE.CircleGeometry;
  private readonly pillarOuterGeo: THREE.CylinderGeometry;
  private readonly pillarCoreGeo: THREE.CylinderGeometry;
  private readonly pillarAlphaTex: THREE.CanvasTexture | null;

  constructor(scene: THREE.Scene, enabled = true) {
    this.scene = scene;
    this.enabled = enabled;

    this.tagGeo = createDogTagGeometry();
    this.stripeGeo = new THREE.BoxGeometry(0.115, 0.022, 0.022);
    this.chainRingGeo = new THREE.TorusGeometry(0.032, 0.005, 8, 16);
    this.groundRingGeo = new THREE.RingGeometry(0.24, 0.36, 28);
    this.groundRingGeo.rotateX(-Math.PI / 2);
    this.groundDiscGeo = new THREE.CircleGeometry(0.24, 24);
    this.groundDiscGeo.rotateX(-Math.PI / 2);

    this.pillarOuterGeo = new THREE.CylinderGeometry(0.16, 0.30, 4.1, 18, 1, true);
    this.pillarOuterGeo.translate(0, 2.05, 0);
    this.pillarCoreGeo = new THREE.CylinderGeometry(0.035, 0.07, 3.6, 12, 1, true);
    this.pillarCoreGeo.translate(0, 1.8, 0);

    this.pillarAlphaTex = createPillarGradientTexture();
  }

  public isEnabled(): boolean {
    return this.enabled;
  }

  public setRenderVisible(visible: boolean): void {
    if (this.renderVisible === visible) return;
    this.renderVisible = visible;
    for (let i = 0; i < this.active.length; i++) {
      this.active[i].group.visible = visible;
    }
  }

  public setEnabled(enabled: boolean): void {
    this.enabled = enabled;
    if (!enabled) {
      this.clearAll();
    }
  }

  public getPendingCount(): number {
    return this.pending.length;
  }

  public getActiveCount(): number {
    return this.active.length;
  }

  /**
   * Schedules a dog-tag + light-pillar marker at the elimination location after `delaySec` (default 2.0s).
   * Cancels any older pending/active marker for the same actorId first so duplicates never accumulate.
   */
  public scheduleMarker(
    actorId: string,
    worldPos: { x: number; y: number; z: number },
    colorHex: number | string,
    delaySec = 2.0
  ): void {
    if (!this.enabled) return;
    this.removeForActor(actorId);
    const resolvedHex =
      typeof colorHex === 'number' ? colorHex : new THREE.Color(colorHex || '#ff4655').getHex();
    this.pending.push({
      actorId,
      position: new THREE.Vector3(worldPos.x, worldPos.y, worldPos.z),
      colorHex: resolvedHex,
      remainingSec: Math.max(0, delaySec),
    });
  }

  public removeForActor(actorId: string): void {
    this.pending = this.pending.filter((p) => p.actorId !== actorId);
    for (let i = this.active.length - 1; i >= 0; i--) {
      if (this.active[i].actorId === actorId) {
        this.disposeMarkerInstance(this.active[i]);
        this.active.splice(i, 1);
      }
    }
  }

  public clearAll(): void {
    this.pending.length = 0;
    for (let i = this.active.length - 1; i >= 0; i--) {
      this.disposeMarkerInstance(this.active[i]);
    }
    this.active.length = 0;
  }

  public update(dt: number): void {
    const safeDt = Math.max(0, Math.min(dt, 0.1));
    if (!this.enabled) return;

    // 1. Advance pending 2-second spawn timers
    for (let i = this.pending.length - 1; i >= 0; i--) {
      const p = this.pending[i];
      p.remainingSec -= safeDt;
      if (p.remainingSec <= 0) {
        this.pending.splice(i, 1);
        this.spawnMarkerNow(p.actorId, p.position, p.colorHex);
      }
    }

    // 2. Animate active markers (gentle spin, vertical hover, smooth fade-in)
    for (let i = 0; i < this.active.length; i++) {
      const m = this.active[i];
      m.ageSec += safeDt;
      const fadeIn = Math.min(1, m.ageSec / 0.35);
      const t = m.ageSec + m.phaseOffset;

      m.tagRig.position.y = 0.34 + Math.sin(t * 2.4) * 0.045;
      m.tagRig.rotation.y = t * 1.35;

      const shimmer = 0.88 + Math.sin(t * 3.6) * 0.12;
      const outerMat = m.outerPillar.material as THREE.MeshBasicMaterial;
      const coreMat = m.corePillar.material as THREE.MeshBasicMaterial;
      const ringMat = m.groundRing.material as THREE.MeshBasicMaterial;
      outerMat.opacity = 0.34 * fadeIn * shimmer;
      coreMat.opacity = 0.56 * fadeIn * shimmer;
      ringMat.opacity = 0.72 * fadeIn;

      const pillarScaleY = 0.25 + 0.75 * fadeIn;
      m.outerPillar.scale.set(1, pillarScaleY, 1);
      m.corePillar.scale.set(1, pillarScaleY, 1);
    }
  }

  private spawnMarkerNow(actorId: string, pos: THREE.Vector3, colorHex: number): void {
    // Enforce cap by recycling oldest marker cleanly
    while (this.active.length >= MAX_ACTIVE_DEATH_MARKERS) {
      const oldest = this.active.shift();
      if (oldest) this.disposeMarkerInstance(oldest);
    }

    const group = new THREE.Group();
    group.name = `deathMarker_${actorId}`;
    group.position.set(pos.x, pos.y, pos.z);

    const materials: THREE.Material[] = [];

    // 1. Ground holo-ring + subtle core disc (offset +0.024m above ground + polygonOffset to prevent Z-fighting)
    const groundRingMat = new THREE.MeshBasicMaterial({
      color: colorHex,
      transparent: true,
      opacity: 0.0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    });
    const groundDiscMat = new THREE.MeshBasicMaterial({
      color: colorHex,
      transparent: true,
      opacity: 0.18,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });
    materials.push(groundRingMat, groundDiscMat);

    const groundRing = new THREE.Mesh(this.groundRingGeo, groundRingMat);
    groundRing.position.y = 0.025;
    groundRing.raycast = () => {};
    const groundDisc = new THREE.Mesh(this.groundDiscGeo, groundDiscMat);
    groundDisc.position.y = 0.022;
    groundDisc.raycast = () => {};

    // 2. Vertical translucent Light Pillar + bright inner core beam
    const outerPillarMat = new THREE.MeshBasicMaterial({
      color: colorHex,
      map: this.pillarAlphaTex,
      transparent: true,
      opacity: 0.0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const corePillarMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      map: this.pillarAlphaTex,
      transparent: true,
      opacity: 0.0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    materials.push(outerPillarMat, corePillarMat);

    const outerPillar = new THREE.Mesh(this.pillarOuterGeo, outerPillarMat);
    outerPillar.position.y = 0.02;
    outerPillar.raycast = () => {};
    const corePillar = new THREE.Mesh(this.pillarCoreGeo, corePillarMat);
    corePillar.position.y = 0.02;
    corePillar.raycast = () => {};

    // 3. Composite metallic Dog Tag pair + steel ring + glowing accent stripe
    const tagRig = new THREE.Group();
    tagRig.position.set(0, 0.34, 0);

    const primaryTagMat = new THREE.MeshStandardMaterial({
      color: 0xd8e0ea,
      metalness: 0.88,
      roughness: 0.24,
      emissive: colorHex,
      emissiveIntensity: 0.18,
    });
    const secondaryTagMat = new THREE.MeshStandardMaterial({
      color: 0x263242,
      metalness: 0.72,
      roughness: 0.44,
    });
    const chainMat = new THREE.MeshStandardMaterial({
      color: 0xe2e8f0,
      metalness: 0.92,
      roughness: 0.18,
    });
    const stripeMat = new THREE.MeshStandardMaterial({
      color: colorHex,
      emissive: colorHex,
      emissiveIntensity: 1.35,
      metalness: 0.2,
      roughness: 0.3,
    });
    materials.push(primaryTagMat, secondaryTagMat, chainMat, stripeMat);

    const tagFront = new THREE.Mesh(this.tagGeo, primaryTagMat);
    tagFront.rotation.set(0.14, 0.06, 0.12);
    tagFront.position.set(-0.018, 0, 0.016);
    tagFront.raycast = () => {};

    const tagBack = new THREE.Mesh(this.tagGeo, secondaryTagMat);
    tagBack.rotation.set(-0.1, -0.22, -0.18);
    tagBack.position.set(0.024, -0.012, -0.018);
    tagBack.raycast = () => {};

    const tagStripe = new THREE.Mesh(this.stripeGeo, stripeMat);
    tagStripe.position.set(-0.018, -0.028, 0.024);
    tagStripe.rotation.copy(tagFront.rotation);
    tagStripe.raycast = () => {};

    const chainRing = new THREE.Mesh(this.chainRingGeo, chainMat);
    chainRing.position.set(0, 0.148, 0);
    chainRing.rotation.y = Math.PI * 0.25;
    chainRing.raycast = () => {};

    tagRig.add(tagFront, tagBack, tagStripe, chainRing);
    group.add(groundDisc, groundRing, outerPillar, corePillar, tagRig);
    group.visible = this.renderVisible;
    this.scene.add(group);

    this.active.push({
      actorId,
      group,
      tagRig,
      outerPillar,
      corePillar,
      groundRing,
      materials,
      ageSec: 0,
      phaseOffset: Math.random() * Math.PI * 2,
    });
  }

  private disposeMarkerInstance(marker: ActiveDeathMarker): void {
    this.scene.remove(marker.group);
    for (const mat of marker.materials) {
      try {
        mat.dispose();
      } catch {
        // ignore disposal errors
      }
    }
  }

  public dispose(): void {
    this.clearAll();
    this.tagGeo.dispose();
    this.stripeGeo.dispose();
    this.chainRingGeo.dispose();
    this.groundRingGeo.dispose();
    this.groundDiscGeo.dispose();
    this.pillarOuterGeo.dispose();
    this.pillarCoreGeo.dispose();
    this.pillarAlphaTex?.dispose();
  }
}
