import * as THREE from 'three';

/**
 * Zero-GC camera frustum + conservative 3D wall-occlusion visibility culler.
 *
 * Ensures ONLY objects actually visible inside the camera frustum and unoccluded
 * by solid architecture are rendered each frame:
 * - Properly culls Blender negative-scale meshes and spatial InstancedMesh chunks
 *   via precomputed world-space AABBs (avoiding Three.js bounding-sphere blind spots).
 * - Distance-culls tiny non-structural decorative props cleanly by quality tier.
 * - Uses conservative multi-point silhouette occlusion probes with 2-frame hide
 *   hysteresis and 0-frame instant reveal so peeking enemies or corners NEVER pop or flicker.
 */

export type OcclusionRayTestFn = (
  ox: number,
  oy: number,
  oz: number,
  dx: number,
  dy: number,
  dz: number,
  maxDist: number
) => boolean;

export interface StaticMeshCullEntry {
  mesh: THREE.Object3D;
  worldBox: THREE.Box3;
  cx: number;
  cy: number;
  cz: number;
  hx: number;
  hy: number;
  hz: number;
  radius: number;
  maxDim: number;
  isSmallDecor: boolean;
  isHugeStructural: boolean;
  origVisible: boolean;
  origCastShadow: boolean;
  occludedFrames: number;
  wasInFrustum: boolean;
  lastTestedFrame: number;
}

export interface VisibilityCullStats {
  totalTracked: number;
  visibleMeshes: number;
  culledFrustum: number;
  culledDistance: number;
  culledOccluded: number;
  visibleBots: number;
  culledBots: number;
}

export interface BotVisibilityEvalResult {
  visible: boolean;
  inFrustum: boolean;
  occluded: boolean;
  distSq: number;
}

export interface AabbColliderLike {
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
}

const SKIP_NAME_RE =
  /(sky|dome|backdrop|horizon|cloud|barrier|headline|groundgrid|visualguide|sitemarker|teleporter|rope|zline|chasm)/i;

// Pre-allocated scratch math objects (zero per-frame GC)
const _projScreenMatrix = new THREE.Matrix4();
const _frustum = new THREE.Frustum();
const _tmpBox = new THREE.Box3();
const _tmpSphere = new THREE.Sphere();
const _tmpSize = new THREE.Vector3();
const _tmpCenter = new THREE.Vector3();
const _camForward = new THREE.Vector3();
const _camRight = new THREE.Vector3();
const _camUp = new THREE.Vector3();
const _botBox = new THREE.Box3();

/**
 * Spatial chunk key helper used when partitioning large InstancedMesh buckets
 * into local frustum-cullable world cells (e.g. 22m x 22m XZ tiles).
 */
export function buildSpatialChunkKey(
  baseKey: string,
  cx: number,
  cz: number,
  cellSize = 22
): string {
  const gx = Math.floor(cx / cellSize);
  const gz = Math.floor(cz / cellSize);
  return `${baseKey}@${gx},${gz}`;
}

/**
 * Fast zero-allocation 3D Ray-AABB / OBB intersection test against procedural map colliders.
 * Early-exits on the first solid hit strictly within (0.04, maxDist).
 */
export function hasProceduralColliderOcclusion(
  colliders: readonly AabbColliderLike[],
  ox: number,
  oy: number,
  oz: number,
  dx: number,
  dy: number,
  dz: number,
  maxDist: number
): boolean {
  if (maxDist <= 0.05 || colliders.length === 0) return false;
  const invDx = Math.abs(dx) > 1e-7 ? 1 / dx : 0;
  const invDy = Math.abs(dy) > 1e-7 ? 1 / dy : 0;
  const invDz = Math.abs(dz) > 1e-7 ? 1 / dz : 0;

  for (let i = 0; i < colliders.length; i++) {
    const c = colliders[i];

    // Broad-phase AABB slab test (always valid, even for rotated OBBs because min/max enclose OBB)
    let tmin = 0.04;
    let tmax = maxDist;

    if (invDx !== 0) {
      let t1 = (c.minX - ox) * invDx;
      let t2 = (c.maxX - ox) * invDx;
      if (t1 > t2) {
        const tmp = t1;
        t1 = t2;
        t2 = tmp;
      }
      if (t1 > tmin) tmin = t1;
      if (t2 < tmax) tmax = t2;
      if (tmin > tmax) continue;
    } else if (ox < c.minX || ox > c.maxX) {
      continue;
    }

    if (invDy !== 0) {
      let t1 = (c.minY - oy) * invDy;
      let t2 = (c.maxY - oy) * invDy;
      if (t1 > t2) {
        const tmp = t1;
        t1 = t2;
        t2 = tmp;
      }
      if (t1 > tmin) tmin = t1;
      if (t2 < tmax) tmax = t2;
      if (tmin > tmax) continue;
    } else if (oy < c.minY || oy > c.maxY) {
      continue;
    }

    if (invDz !== 0) {
      let t1 = (c.minZ - oz) * invDz;
      let t2 = (c.maxZ - oz) * invDz;
      if (t1 > t2) {
        const tmp = t1;
        t1 = t2;
        t2 = tmp;
      }
      if (t1 > tmin) tmin = t1;
      if (t2 < tmax) tmax = t2;
      if (tmin > tmax) continue;
    } else if (oz < c.minZ || oz > c.maxZ) {
      continue;
    }

    // Exact local-space OBB slab refinement when collider is rotated on Y
    if (c.rotY && c.cx !== undefined && c.cz !== undefined && c.halfW !== undefined && c.halfD !== undefined) {
      const cosR = Math.cos(-c.rotY);
      const sinR = Math.sin(-c.rotY);
      const relOx = ox - c.cx;
      const relOz = oz - c.cz;
      const lox = relOx * cosR - relOz * sinR;
      const loz = relOx * sinR + relOz * cosR;
      const ldx = dx * cosR - dz * sinR;
      const ldz = dx * sinR + dz * cosR;

      let otmin = tmin;
      let otmax = tmax;
      if (Math.abs(ldx) > 1e-7) {
        let t1 = (-c.halfW - lox) / ldx;
        let t2 = (c.halfW - lox) / ldx;
        if (t1 > t2) {
          const tmp = t1;
          t1 = t2;
          t2 = tmp;
        }
        if (t1 > otmin) otmin = t1;
        if (t2 < otmax) otmax = t2;
        if (otmin > otmax) continue;
      } else if (lox < -c.halfW || lox > c.halfW) {
        continue;
      }

      if (Math.abs(ldz) > 1e-7) {
        let t1 = (-c.halfD - loz) / ldz;
        let t2 = (c.halfD - loz) / ldz;
        if (t1 > t2) {
          const tmp = t1;
          t1 = t2;
          t2 = tmp;
        }
        if (t1 > otmin) otmin = t1;
        if (t2 < otmax) otmax = t2;
        if (otmin > otmax) continue;
      } else if (loz < -c.halfD || loz > c.halfD) {
        continue;
      }
      if (otmax >= otmin && otmin < maxDist) return true;
      continue;
    }

    if (tmax >= tmin && tmin < maxDist) {
      return true;
    }
  }

  return false;
}

/**
 * Computes squared Euclidean distance from a point (px, py, pz) to the closest point on a Box3.
 */
export function pointToBox3DistSq(
  px: number,
  py: number,
  pz: number,
  box: THREE.Box3
): number {
  const dx = px < box.min.x ? box.min.x - px : px > box.max.x ? px - box.max.x : 0;
  const dy = py < box.min.y ? box.min.y - py : py > box.max.y ? py - box.max.y : 0;
  const dz = pz < box.min.z ? box.min.z - pz : pz > box.max.z ? pz - box.max.z : 0;
  return dx * dx + dy * dy + dz * dz;
}

/**
 * Pure conservative 5-point silhouette occlusion test for a world-space AABB.
 * Returns true ONLY if all 5 expanded silhouette probes hit a solid occluder strictly
 * in front of the box (never falsely occludes peeking edges).
 */
export function isBoxConservativelyOccluded(
  camX: number,
  camY: number,
  camZ: number,
  rightX: number,
  rightY: number,
  rightZ: number,
  upX: number,
  upY: number,
  upZ: number,
  entry: Pick<StaticMeshCullEntry, 'cx' | 'cy' | 'cz' | 'hx' | 'hy' | 'hz' | 'radius'>,
  hasOcclusionHit: OcclusionRayTestFn,
  marginMeters = 0.85
): boolean {
  const toX = entry.cx - camX;
  const toY = entry.cy - camY;
  const toZ = entry.cz - camZ;
  const centerDist = Math.hypot(toX, toY, toZ);
  if (centerDist <= entry.radius + marginMeters + 1.5) return false;

  // Projected half-extents along camera right & up axes (expanded slightly by +0.35m for safety)
  const projR =
    Math.abs(rightX) * entry.hx +
    Math.abs(rightY) * entry.hy +
    Math.abs(rightZ) * entry.hz +
    0.35;
  const projU =
    Math.abs(upX) * entry.hx +
    Math.abs(upY) * entry.hy +
    Math.abs(upZ) * entry.hz +
    0.35;
  // Pull test target slightly toward camera front face so we don't raycast into the mesh itself
  const invC = 1 / centerDist;
  const dirCX = toX * invC;
  const dirCY = toY * invC;
  const dirCZ = toZ * invC;
  const frontShift =
    Math.abs(dirCX) * entry.hx +
    Math.abs(dirCY) * entry.hy +
    Math.abs(dirCZ) * entry.hz;

  const baseTx = entry.cx - dirCX * frontShift;
  const baseTy = entry.cy - dirCY * frontShift;
  const baseTz = entry.cz - dirCZ * frontShift;

  // Probe 0: front-center; Probes 1..4: 4 expanded silhouette corners
  for (let p = 0; p < 5; p++) {
    let sx = 0;
    let sy = 0;
    if (p === 1) {
      sx = -projR;
      sy = projU;
    } else if (p === 2) {
      sx = projR;
      sy = projU;
    } else if (p === 3) {
      sx = -projR;
      sy = -projU;
    } else if (p === 4) {
      sx = projR;
      sy = -projU;
    }
    const tx = baseTx + rightX * sx + upX * sy;
    const ty = baseTy + rightY * sx + upY * sy;
    const tz = baseTz + rightZ * sx + upZ * sy;
    const vx = tx - camX;
    const vy = ty - camY;
    const vz = tz - camZ;
    const len = Math.hypot(vx, vy, vz);
    const maxRay = len - marginMeters;
    if (maxRay <= 0.5) return false;
    const invLen = 1 / len;
    const blocked = hasOcclusionHit(
      camX,
      camY,
      camZ,
      vx * invLen,
      vy * invLen,
      vz * invLen,
      maxRay
    );
    if (!blocked) {
      // Even 1 visible corner means the object is visible (conservative early-out!)
      return false;
    }
  }
  return true;
}

export class SceneVisibilityCuller {
  private entries: StaticMeshCullEntry[] = [];
  private activeRoot: THREE.Object3D | null = null;
  private frameCounter = 0;
  private occlusionCursor = 0;
  private lastCamX = Number.NaN;
  private lastCamY = Number.NaN;
  private lastCamZ = Number.NaN;
  private lastCamFwdX = 0;
  private lastCamFwdY = 0;
  private lastCamFwdZ = -1;
  private stats: VisibilityCullStats = {
    totalTracked: 0,
    visibleMeshes: 0,
    culledFrustum: 0,
    culledDistance: 0,
    culledOccluded: 0,
    visibleBots: 0,
    culledBots: 0,
  };

  public getStats(): VisibilityCullStats {
    return this.stats;
  }

  public getActiveRoot(): THREE.Object3D | null {
    return this.activeRoot;
  }

  public clear(): void {
    this.restoreAll();
    this.entries.length = 0;
    this.activeRoot = null;
    this.occlusionCursor = 0;
    this.stats.totalTracked = 0;
    this.stats.visibleMeshes = 0;
    this.stats.culledFrustum = 0;
    this.stats.culledDistance = 0;
    this.stats.culledOccluded = 0;
  }

  public restoreAll(): void {
    for (let i = 0; i < this.entries.length; i++) {
      const e = this.entries[i];
      e.mesh.visible = e.origVisible;
      e.mesh.castShadow = e.origCastShadow;
      e.occludedFrames = 0;
      e.wasInFrustum = true;
    }
  }

  /**
   * Indexes all static meshes and InstancedMesh chunks under the active map root
   * with exact precomputed world-space AABBs.
   */
  public rebuildFromRoot(root: THREE.Object3D | null): void {
    this.clear();
    if (!root) return;
    this.activeRoot = root;
    root.updateMatrixWorld(true);

    const list: StaticMeshCullEntry[] = [];

    const hasSkippedAncestor = (obj: THREE.Object3D): boolean => {
      let cur: THREE.Object3D | null = obj;
      while (cur && cur !== root) {
        if (cur.userData?.__skipVisibilityCull || cur.userData?.isBuyBarrier) return true;
        if (cur.name && SKIP_NAME_RE.test(cur.name)) return true;
        cur = cur.parent;
      }
      return false;
    };

    root.traverse((obj) => {
      if (!(obj instanceof THREE.Mesh) || !obj.geometry) return;
      if (hasSkippedAncestor(obj)) return;
      // Only track meshes that start visible (do not touch hidden guide/barrier meshes)
      let cur: THREE.Object3D | null = obj;
      while (cur && cur !== root) {
        if (cur.visible === false) return;
        cur = cur.parent;
      }

      if (obj instanceof THREE.InstancedMesh) {
        if (obj.count <= 0) return;
        if (!obj.boundingBox) obj.computeBoundingBox();
        if (!obj.boundingBox || obj.boundingBox.isEmpty()) return;
        _tmpBox.copy(obj.boundingBox).applyMatrix4(obj.matrixWorld);
      } else {
        if (!obj.geometry.boundingBox) obj.geometry.computeBoundingBox();
        if (!obj.geometry.boundingBox || obj.geometry.boundingBox.isEmpty()) return;
        _tmpBox.copy(obj.geometry.boundingBox).applyMatrix4(obj.matrixWorld);
      }

      if (
        !Number.isFinite(_tmpBox.min.x) ||
        !Number.isFinite(_tmpBox.max.x) ||
        _tmpBox.isEmpty()
      ) {
        return;
      }

      _tmpBox.getSize(_tmpSize);
      const maxDim = Math.max(_tmpSize.x, _tmpSize.y, _tmpSize.z);
      // Skip gigantic sky domes / outer horizon backdrops
      if (maxDim > 210) return;

      const worldBox = _tmpBox.clone();
      // Slightly inflate bounds by 0.12m to guarantee zero edge clipping at screen borders
      worldBox.expandByScalar(0.12);
      worldBox.getCenter(_tmpCenter);
      worldBox.getSize(_tmpSize);

      const hx = _tmpSize.x * 0.5;
      const hy = _tmpSize.y * 0.5;
      const hz = _tmpSize.z * 0.5;
      const radius = Math.hypot(hx, hy, hz);
      const isCollidable = obj.userData?.__isCollidable !== false;
      const isSmallDecor = !isCollidable && maxDim < 2.2;
      const isHugeStructural = maxDim >= 36.0;

      list.push({
        mesh: obj,
        worldBox,
        cx: _tmpCenter.x,
        cy: _tmpCenter.y,
        cz: _tmpCenter.z,
        hx,
        hy,
        hz,
        radius,
        maxDim,
        isSmallDecor,
        isHugeStructural,
        origVisible: obj.visible,
        origCastShadow: obj.castShadow,
        occludedFrames: 0,
        wasInFrustum: true,
        lastTestedFrame: -999,
      });
    });

    this.entries = list;
    this.stats.totalTracked = list.length;
    this.stats.visibleMeshes = list.length;
    this.lastCamX = Number.NaN;
  }

  /**
   * Prepares the camera frustum & basis vectors once per frame before culling map + dynamic entities.
   */
  public beginFrame(camera: THREE.PerspectiveCamera): {
    camX: number;
    camY: number;
    camZ: number;
    cameraMoved: boolean;
  } {
    this.frameCounter++;
    camera.updateMatrixWorld();
    _projScreenMatrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    _frustum.setFromProjectionMatrix(_projScreenMatrix);

    const camPos = camera.position;
    _camForward.set(0, 0, -1).applyQuaternion(camera.quaternion).normalize();
    _camRight.set(1, 0, 0).applyQuaternion(camera.quaternion).normalize();
    _camUp.set(0, 1, 0).applyQuaternion(camera.quaternion).normalize();

    const movedSq =
      Number.isFinite(this.lastCamX)
        ? (camPos.x - this.lastCamX) * (camPos.x - this.lastCamX) +
          (camPos.y - this.lastCamY) * (camPos.y - this.lastCamY) +
          (camPos.z - this.lastCamZ) * (camPos.z - this.lastCamZ)
        : 999;
    const fwdDot =
      _camForward.x * this.lastCamFwdX +
      _camForward.y * this.lastCamFwdY +
      _camForward.z * this.lastCamFwdZ;
    const cameraMoved = movedSq > 0.09 || fwdDot < 0.998; // > 0.30m or > ~3.6 deg turn

    if (cameraMoved) {
      this.lastCamX = camPos.x;
      this.lastCamY = camPos.y;
      this.lastCamZ = camPos.z;
      this.lastCamFwdX = _camForward.x;
      this.lastCamFwdY = _camForward.y;
      this.lastCamFwdZ = _camForward.z;
    }

    this.stats.visibleBots = 0;
    this.stats.culledBots = 0;

    return {
      camX: camPos.x,
      camY: camPos.y,
      camZ: camPos.z,
      cameraMoved,
    };
  }

  /**
   * Culls all indexed static map meshes/chunks by camera frustum, small-prop distance LOD,
   * and conservative wall occlusion.
   */
  public cullStaticMap(params: {
    camX: number;
    camY: number;
    camZ: number;
    cameraMoved: boolean;
    qualityLevel: number;
    shadowsUpdatingThisFrame: boolean;
    hasOcclusionHit: OcclusionRayTestFn | null;
  }): void {
    const entries = this.entries;
    const count = entries.length;
    if (count === 0) {
      this.stats.visibleMeshes = 0;
      this.stats.culledFrustum = 0;
      this.stats.culledDistance = 0;
      this.stats.culledOccluded = 0;
      return;
    }

    const { camX, camY, camZ, cameraMoved, qualityLevel, shadowsUpdatingThisFrame, hasOcclusionHit } =
      params;

    const smallCullDist =
      qualityLevel <= 0
        ? 24
        : qualityLevel === 1
        ? 32
        : qualityLevel === 2
        ? 44
        : qualityLevel === 3
        ? 56
        : 72;
    const smallCullDistSq = smallCullDist * smallCullDist;
    const shadowCastMaxDistSq = qualityLevel >= 4 ? 1296 : 900; // 36m ultra / 30m high

    // Bounded per-frame occlusion probe budget so culling stays < 0.35ms even on huge GLB maps
    const maxOcclusionChecks = hasOcclusionHit ? (cameraMoved ? 68 : 34) : 0;
    let occlusionChecksUsed = 0;

    let visibleCount = 0;
    let culledFrustum = 0;
    let culledDistance = 0;
    let culledOccluded = 0;

    // Start round-robin occlusion scan from cursor so all frustum meshes refresh smoothly
    const startIdx = this.occlusionCursor % count;

    for (let step = 0; step < count; step++) {
      const idx = (startIdx + step) % count;
      const e = entries[idx];
      if (!e.origVisible) continue;

      const distSq = pointToBox3DistSq(camX, camY, camZ, e.worldBox);

      // Always keep immediate surroundings (< 3.5m) visible
      if (distSq < 12.25) {
        e.mesh.visible = true;
        e.mesh.castShadow = e.origCastShadow;
        e.occludedFrames = 0;
        e.wasInFrustum = true;
        visibleCount++;
        continue;
      }

      // 1. Strict camera frustum culling (handles negative-scale meshes & InstancedMesh chunks!)
      const inFrustum = _frustum.intersectsBox(e.worldBox);
      if (!inFrustum) {
        e.wasInFrustum = false;
        e.occludedFrames = 0;
        // Preserve nearby shadow casters only on frames where the shadow map is actually re-rendered
        if (shadowsUpdatingThisFrame && e.origCastShadow && distSq < 484) {
          e.mesh.visible = true;
          e.mesh.castShadow = true;
          visibleCount++;
        } else {
          e.mesh.visible = false;
          culledFrustum++;
        }
        continue;
      }

      // Just entered frustum -> guarantee immediate visibility (zero pop-in on fast flick turns!)
      const justEntered = !e.wasInFrustum;
      e.wasInFrustum = true;
      if (justEntered) {
        e.occludedFrames = 0;
      }

      // 2. Small non-structural decor distance culling
      if (e.isSmallDecor && distSq > smallCullDistSq) {
        e.mesh.visible = false;
        culledDistance++;
        continue;
      }

      // 3. Conservative multi-point 3D wall occlusion culling for mid/far frustum meshes
      if (hasOcclusionHit && !e.isHugeStructural && distSq > 100) {
        const shouldRetest =
          occlusionChecksUsed < maxOcclusionChecks &&
          (justEntered ||
            e.occludedFrames > 0 ||
            cameraMoved ||
            this.frameCounter - e.lastTestedFrame >= 12);

        if (shouldRetest) {
          occlusionChecksUsed++;
          e.lastTestedFrame = this.frameCounter;
          const occluded = isBoxConservativelyOccluded(
            camX,
            camY,
            camZ,
            _camRight.x,
            _camRight.y,
            _camRight.z,
            _camUp.x,
            _camUp.y,
            _camUp.z,
            e,
            hasOcclusionHit,
            0.9
          );
          if (occluded) {
            e.occludedFrames = Math.min(3, e.occludedFrames + 1);
          } else {
            e.occludedFrames = 0;
          }
        }

        if (e.occludedFrames >= 2) {
          e.mesh.visible = false;
          culledOccluded++;
          continue;
        }
      } else {
        e.occludedFrames = 0;
      }

      e.mesh.visible = true;
      if (e.origCastShadow) {
        e.mesh.castShadow = distSq <= shadowCastMaxDistSq;
      }
      visibleCount++;
    }

    this.occlusionCursor = (startIdx + Math.max(1, occlusionChecksUsed * 2)) % count;
    this.stats.visibleMeshes = visibleCount;
    this.stats.culledFrustum = culledFrustum;
    this.stats.culledDistance = culledDistance;
    this.stats.culledOccluded = culledOccluded;
  }

  /**
   * Fast zero-GC bounding sphere frustum check for dynamic objects (smokes, deployables,
   * dropped weapons, dot pools, slow fields, death markers).
   */
  public isSphereInFrustum(x: number, y: number, z: number, radius: number): boolean {
    _tmpSphere.center.set(x, y, z);
    _tmpSphere.radius = radius;
    return _frustum.intersectsSphere(_tmpSphere);
  }

  /**
   * Evaluates whether a character/bot at (bx, by, bz) is visible inside the camera frustum
   * and unoccluded by solid map walls using a generous 5-point peeking-safe envelope.
   */
  public evaluateBotVisibility(params: {
    camX: number;
    camY: number;
    camZ: number;
    botX: number;
    botY: number;
    botZ: number;
    forceVisible: boolean;
    hasOcclusionHit: OcclusionRayTestFn | null;
  }): BotVisibilityEvalResult {
    const { camX, camY, camZ, botX, botY, botZ, forceVisible, hasOcclusionHit } = params;
    const dx = botX - camX;
    const dy = botY + 1.0 - camY;
    const dz = botZ - camZ;
    const distSq = dx * dx + dy * dy + dz * dz;

    if (forceVisible) {
      this.stats.visibleBots++;
      return { visible: true, inFrustum: true, occluded: false, distSq };
    }

    // Generous expanded bot bounds so weapons, elbows, and shadows near screen edge never clip
    _botBox.min.set(botX - 1.3, botY - 0.15, botZ - 1.3);
    _botBox.max.set(botX + 1.3, botY + 2.3, botZ + 1.3);

    const inFrustum = _frustum.intersectsBox(_botBox);
    if (!inFrustum) {
      this.stats.culledBots++;
      return { visible: false, inFrustum: false, occluded: false, distSq };
    }

    // Close range (< 5.5m) or no occlusion backend -> always visible
    if (!hasOcclusionHit || distSq < 30.25) {
      this.stats.visibleBots++;
      return { visible: true, inFrustum: true, occluded: false, distSq };
    }

    // Conservative 5-point envelope around bot (expanded ±0.95m horizontally so peeking shoulders
    // are always rendered BEFORE a single pixel rounds a corner)
    const rx = _camRight.x * 0.95;
    const rz = _camRight.z * 0.95;
    let allBlocked = true;
    for (let p = 0; p < 5; p++) {
      let tx = botX;
      let ty = botY + 1.55;
      let tz = botZ;
      if (p === 1) {
        tx = botX - rx;
        ty = botY + 1.42;
        tz = botZ - rz;
      } else if (p === 2) {
        tx = botX + rx;
        ty = botY + 1.42;
        tz = botZ + rz;
      } else if (p === 3) {
        tx = botX;
        ty = botY + 2.08;
        tz = botZ;
      } else if (p === 4) {
        tx = botX;
        ty = botY + 0.8;
        tz = botZ;
      }
      const vx = tx - camX;
      const vy = ty - camY;
      const vz = tz - camZ;
      const len = Math.hypot(vx, vy, vz);
      const maxRay = len - 1.25;
      if (maxRay <= 0.6) {
        allBlocked = false;
        break;
      }
      const invLen = 1 / len;
      if (!hasOcclusionHit(camX, camY, camZ, vx * invLen, vy * invLen, vz * invLen, maxRay)) {
        allBlocked = false;
        break;
      }
    }

    if (allBlocked) {
      this.stats.culledBots++;
      return { visible: false, inFrustum: true, occluded: true, distSq };
    }

    this.stats.visibleBots++;
    return { visible: true, inFrustum: true, occluded: false, distSq };
  }
}
