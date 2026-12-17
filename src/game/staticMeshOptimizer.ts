import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { buildSpatialChunkKey } from './sceneVisibilityCuller';

export interface StaticOptimizationMetrics {
  mergedSourceMeshes: number;
  mergedOutputMeshes: number;
  drawCallsSaved: number;
  skippedMirroredMeshes: number;
  skippedDynamicOrSpecialMeshes: number;
  dedupedMaterialsCount: number;
  convertedLambertMaterialsCount: number;
  frozenStaticMeshesCount: number;
}

const metricsState: StaticOptimizationMetrics = {
  mergedSourceMeshes: 0,
  mergedOutputMeshes: 0,
  drawCallsSaved: 0,
  skippedMirroredMeshes: 0,
  skippedDynamicOrSpecialMeshes: 0,
  dedupedMaterialsCount: 0,
  convertedLambertMaterialsCount: 0,
  frozenStaticMeshesCount: 0,
};

export function recordStaticOptimizationMetrics(
  delta: Partial<StaticOptimizationMetrics>
): void {
  if (delta.mergedSourceMeshes) metricsState.mergedSourceMeshes += delta.mergedSourceMeshes;
  if (delta.mergedOutputMeshes) metricsState.mergedOutputMeshes += delta.mergedOutputMeshes;
  if (delta.drawCallsSaved) metricsState.drawCallsSaved += delta.drawCallsSaved;
  if (delta.skippedMirroredMeshes) metricsState.skippedMirroredMeshes += delta.skippedMirroredMeshes;
  if (delta.skippedDynamicOrSpecialMeshes) {
    metricsState.skippedDynamicOrSpecialMeshes += delta.skippedDynamicOrSpecialMeshes;
  }
  if (delta.dedupedMaterialsCount) metricsState.dedupedMaterialsCount += delta.dedupedMaterialsCount;
  if (delta.convertedLambertMaterialsCount) {
    metricsState.convertedLambertMaterialsCount += delta.convertedLambertMaterialsCount;
  }
  if (delta.frozenStaticMeshesCount) {
    metricsState.frozenStaticMeshesCount += delta.frozenStaticMeshesCount;
  }
}

export function getStaticOptimizationMetrics(): StaticOptimizationMetrics {
  return { ...metricsState };
}

export function resetStaticOptimizationMetricsForTest(): void {
  metricsState.mergedSourceMeshes = 0;
  metricsState.mergedOutputMeshes = 0;
  metricsState.drawCallsSaved = 0;
  metricsState.skippedMirroredMeshes = 0;
  metricsState.skippedDynamicOrSpecialMeshes = 0;
  metricsState.dedupedMaterialsCount = 0;
  metricsState.convertedLambertMaterialsCount = 0;
  metricsState.frozenStaticMeshesCount = 0;
}

const DYNAMIC_OR_SKIP_NAME_RE =
  /(sky|dome|backdrop|horizon|cloud|barrier|headline|groundgrid|visualguide|sitemarker|teleporter|rope|zline|door|shutter|portal|animated)/i;

const TRACKED_ATTR_NAMES = ['position', 'normal', 'uv', 'uv1', 'color', 'tangent'] as const;

/**
 * Computes a strict vertex attribute + index signature so only 100% attribute-compatible
 * geometries are ever merged together.
 */
export function getGeometryAttributeSignature(geo: THREE.BufferGeometry): string {
  const parts: string[] = [geo.index ? 'idx:1' : 'idx:0'];
  for (const name of TRACKED_ATTR_NAMES) {
    const attr = geo.attributes[name];
    if (attr) {
      parts.push(`${name}:${attr.itemSize}:${attr.normalized ? 1 : 0}`);
    }
  }
  // Include any custom extra attribute names to guarantee strict signature equality
  for (const name of Object.keys(geo.attributes).sort()) {
    if (!(TRACKED_ATTR_NAMES as readonly string[]).includes(name)) {
      const attr = geo.attributes[name];
      parts.push(`${name}:${attr.itemSize}:${attr.normalized ? 1 : 0}`);
    }
  }
  return parts.join('|');
}

function hasDynamicOrSkippedAncestor(
  obj: THREE.Object3D,
  root: THREE.Object3D,
  skipSet?: Set<THREE.Object3D>
): boolean {
  let cur: THREE.Object3D | null = obj;
  while (cur) {
    if (skipSet?.has(cur)) return true;
    if (
      cur.userData?.isBuyBarrier ||
      cur.userData?.__skipVisibilityCull ||
      cur.userData?.isDynamic ||
      cur.userData?.isAnimated
    ) {
      return true;
    }
    if (cur !== root && cur.name && DYNAMIC_OR_SKIP_NAME_RE.test(cur.name)) {
      return true;
    }
    if (cur === root) break;
    cur = cur.parent;
  }
  return false;
}

export type MergeGuardRejection =
  | 'not_mesh'
  | 'instanced'
  | 'skinned'
  | 'multi_material'
  | 'missing_geometry'
  | 'morph_targets'
  | 'dynamic_or_skipped'
  | 'negative_scale_mirrored';

/**
 * Whitelist guard validating whether a mesh can be safely merged into a spatial static chunk
 * without risking flipped normals, broken skinning/morphs, or broken dynamic objects.
 */
export function checkStaticMeshMergeEligibility(
  obj: THREE.Object3D,
  root: THREE.Object3D,
  skipSet?: Set<THREE.Object3D>
): { eligible: true } | { eligible: false; reason: MergeGuardRejection } {
  if (!(obj instanceof THREE.Mesh)) return { eligible: false, reason: 'not_mesh' };
  if (obj instanceof THREE.InstancedMesh) return { eligible: false, reason: 'instanced' };
  if ((obj as THREE.SkinnedMesh).isSkinnedMesh) return { eligible: false, reason: 'skinned' };
  if (Array.isArray(obj.material) || !obj.material) {
    return { eligible: false, reason: 'multi_material' };
  }
  const geo = obj.geometry;
  if (!geo || !geo.attributes?.position || geo.attributes.position.count === 0) {
    return { eligible: false, reason: 'missing_geometry' };
  }
  if (
    (obj.morphTargetInfluences && obj.morphTargetInfluences.length > 0) ||
    (geo.morphAttributes && Object.keys(geo.morphAttributes).length > 0)
  ) {
    return { eligible: false, reason: 'morph_targets' };
  }
  if (hasDynamicOrSkippedAncestor(obj, root, skipSet)) {
    return { eligible: false, reason: 'dynamic_or_skipped' };
  }
  // Never merge mirrored meshes (negative determinant flips winding/normals)
  if (obj.matrixWorld.determinant() < 0) {
    return { eligible: false, reason: 'negative_scale_mirrored' };
  }
  return { eligible: true };
}

function deinterleaveAndBakeWorld(
  geo: THREE.BufferGeometry,
  worldMat: THREE.Matrix4
): THREE.BufferGeometry {
  const cloned = geo.clone();
  for (const attrName of Object.keys(cloned.attributes)) {
    const attr = cloned.attributes[attrName];
    if (
      attr &&
      (attr as unknown as { isInterleavedBufferAttribute?: boolean })
        .isInterleavedBufferAttribute
    ) {
      const count = attr.count;
      const itemSize = attr.itemSize;
      const arr = new Float32Array(count * itemSize);
      for (let i = 0; i < count; i++) {
        arr[i * itemSize] = attr.getX(i);
        if (itemSize > 1) arr[i * itemSize + 1] = attr.getY(i);
        if (itemSize > 2) arr[i * itemSize + 2] = attr.getZ(i);
        if (itemSize > 3) arr[i * itemSize + 3] = attr.getW(i);
      }
      cloned.setAttribute(attrName, new THREE.BufferAttribute(arr, itemSize));
    }
  }
  cloned.applyMatrix4(worldMat);
  return cloned;
}

export interface MergeStaticChunksOptions {
  chunkSize?: number;
  maxVertsPerChunk?: number;
  raycastMeshes?: THREE.Object3D[];
  skipSet?: Set<THREE.Object3D>;
}

export interface MergeStaticChunksResult {
  mergedSourceMeshes: number;
  mergedOutputMeshes: number;
  drawCallsSaved: number;
  skippedMirroredMeshes: number;
  skippedDynamicOrSpecialMeshes: number;
}

/**
 * Guarded runtime static mesh merger partitioned by:
 *   spatial chunk cell (22m–28m) × material × shadow flags × vertex attribute signature × index presence.
 *
 * Strictly excludes SkinnedMesh, morph targets, dynamic/barrier/culled-skip objects, and
 * negative-scale mirrored meshes (det < 0). Recomputes bounding boxes/spheres and disposes
 * superseded geometries cleanly.
 */
export function mergeGuardedStaticMeshes(
  rootGroup: THREE.Group,
  options: MergeStaticChunksOptions = {}
): MergeStaticChunksResult {
  const chunkSize = options.chunkSize ?? 28;
  const maxVertsPerChunk = options.maxVertsPerChunk ?? 50000;
  const raycastMeshes = options.raycastMeshes;
  const skipSet = options.skipSet;

  rootGroup.updateMatrixWorld(true);
  const raycastSet = raycastMeshes ? new Set<THREE.Object3D>(raycastMeshes) : null;

  const candidates: THREE.Mesh[] = [];
  let skippedMirrored = 0;
  let skippedDynamicOrSpecial = 0;

  rootGroup.traverse((obj) => {
    if (!(obj instanceof THREE.Mesh)) return;
    const verdict = checkStaticMeshMergeEligibility(obj, rootGroup, skipSet);
    if (!verdict.eligible) {
      if (verdict.reason === 'negative_scale_mirrored') {
        skippedMirrored++;
      } else if (
        verdict.reason === 'skinned' ||
        verdict.reason === 'morph_targets' ||
        verdict.reason === 'dynamic_or_skipped'
      ) {
        skippedDynamicOrSpecial++;
      }
      return;
    }
    candidates.push(obj);
  });

  if (candidates.length < 2) {
    recordStaticOptimizationMetrics({
      skippedMirroredMeshes: skippedMirrored,
      skippedDynamicOrSpecialMeshes: skippedDynamicOrSpecial,
    });
    return {
      mergedSourceMeshes: 0,
      mergedOutputMeshes: 0,
      drawCallsSaved: 0,
      skippedMirroredMeshes: skippedMirrored,
      skippedDynamicOrSpecialMeshes: skippedDynamicOrSpecial,
    };
  }

  interface MergeBucket {
    material: THREE.Material;
    castShadow: boolean;
    receiveShadow: boolean;
    isRaycast: boolean;
    surf: unknown;
    isCollidable: unknown;
    meshes: THREE.Mesh[];
  }

  const buckets = new Map<string, MergeBucket>();
  const tmpBox = new THREE.Box3();
  const tmpCenter = new THREE.Vector3();

  for (const mesh of candidates) {
    const geo = mesh.geometry;
    if (!geo.boundingBox) geo.computeBoundingBox();
    if (!geo.boundingBox || geo.boundingBox.isEmpty()) continue;

    tmpBox.copy(geo.boundingBox).applyMatrix4(mesh.matrixWorld);
    tmpBox.getCenter(tmpCenter);

    const mat = mesh.material as THREE.Material;
    const isRaycast = raycastSet ? raycastSet.has(mesh) : false;
    const attrSig = getGeometryAttributeSignature(geo);
    const surf = mesh.userData?.surf;
    const isCollidable = mesh.userData?.__isCollidable;

    const baseKey = `${mat.uuid}|${mesh.castShadow ? 1 : 0}|${mesh.receiveShadow ? 1 : 0}|${
      isRaycast ? 1 : 0
    }|${String(surf ?? '')}|${String(isCollidable ?? '')}|${attrSig}`;
    const bucketKey = buildSpatialChunkKey(baseKey, tmpCenter.x, tmpCenter.z, chunkSize);

    let bucket = buckets.get(bucketKey);
    if (!bucket) {
      bucket = {
        material: mat,
        castShadow: mesh.castShadow,
        receiveShadow: mesh.receiveShadow,
        isRaycast,
        surf,
        isCollidable,
        meshes: [],
      };
      buckets.set(bucketKey, bucket);
    }
    bucket.meshes.push(mesh);
  }

  let mergedSourceMeshes = 0;
  let mergedOutputMeshes = 0;
  const removedRaycast = new Set<THREE.Object3D>();
  const addedRaycast: THREE.Object3D[] = [];

  for (const bucket of buckets.values()) {
    if (bucket.meshes.length < 2) continue;

    let chunkGeos: THREE.BufferGeometry[] = [];
    let chunkMeshes: THREE.Mesh[] = [];
    let chunkVerts = 0;

    const flush = () => {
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
        mergedMesh.matrixAutoUpdate = false;
        mergedMesh.updateMatrix();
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

        mergedSourceMeshes += chunkMeshes.length;
        mergedOutputMeshes += 1;
      }

      chunkGeos = [];
      chunkMeshes = [];
      chunkVerts = 0;
    };

    for (const mesh of bucket.meshes) {
      const baked = deinterleaveAndBakeWorld(mesh.geometry, mesh.matrixWorld);
      const vCount = baked.attributes.position.count;
      if (chunkGeos.length > 0 && chunkVerts + vCount > maxVertsPerChunk) {
        flush();
      }
      chunkGeos.push(baked);
      chunkMeshes.push(mesh);
      chunkVerts += vCount;
    }
    flush();
  }

  if (raycastMeshes && removedRaycast.size > 0) {
    let writeIdx = 0;
    for (let i = 0; i < raycastMeshes.length; i++) {
      if (!removedRaycast.has(raycastMeshes[i])) {
        raycastMeshes[writeIdx++] = raycastMeshes[i];
      }
    }
    raycastMeshes.length = writeIdx;
    for (const added of addedRaycast) {
      raycastMeshes.push(added);
    }
  }

  const drawCallsSaved = Math.max(0, mergedSourceMeshes - mergedOutputMeshes);
  recordStaticOptimizationMetrics({
    mergedSourceMeshes,
    mergedOutputMeshes,
    drawCallsSaved,
    skippedMirroredMeshes: skippedMirrored,
    skippedDynamicOrSpecialMeshes: skippedDynamicOrSpecial,
  });

  return {
    mergedSourceMeshes,
    mergedOutputMeshes,
    drawCallsSaved,
    skippedMirroredMeshes: skippedMirrored,
    skippedDynamicOrSpecialMeshes: skippedDynamicOrSpecial,
  };
}

/**
 * Strictly checks whether a static map MeshStandardMaterial is a pure matte non-metallic
 * surface with zero PBR detail maps, making MeshLambertMaterial visually equivalent while
 * eliminating per-fragment PBR specular/IBL shader work.
 *
 * NEVER returns true for MeshPhysicalMaterial, metals (metalness > 0.05), glossy surfaces
 * (roughness < 0.75), or materials using normalMap/roughnessMap/metalnessMap/aoMap/bumpMap.
 */
export function canConvertMatteStaticToLambert(mat: THREE.Material): mat is THREE.MeshStandardMaterial {
  if (!(mat instanceof THREE.MeshStandardMaterial)) return false;
  // Never downgrade MeshPhysicalMaterial (clearcoat, transmission, sheen, etc.)
  if (mat instanceof THREE.MeshPhysicalMaterial) return false;
  // Preserve any material explicitly marked as character/weapon/pbr-locked
  if (mat.userData?.preservePbr || mat.userData?.isCharacterMaterial) return false;
  // Preserve any material with PBR micro-surface detail maps
  if (
    mat.normalMap ||
    mat.roughnessMap ||
    mat.metalnessMap ||
    mat.aoMap ||
    mat.bumpMap ||
    mat.displacementMap ||
    mat.envMap
  ) {
    return false;
  }
  // Preserve metallic or glossy surfaces
  const metalness = Number.isFinite(mat.metalness) ? mat.metalness : 0;
  const roughness = Number.isFinite(mat.roughness) ? mat.roughness : 1;
  if (metalness > 0.05 || roughness < 0.75) return false;
  return true;
}

/**
 * Converts a qualifying matte non-metallic static map MeshStandardMaterial to an equivalent
 * MeshLambertMaterial, preserving every visual property (color, map, emissive, side, alphaTest,
 * transparent, opacity, vertexColors, toneMapped, depthWrite, fog) and deduplicating via cache.
 */
export function convertMatteStandardToLambert(
  mat: THREE.MeshStandardMaterial,
  cache?: Map<THREE.Material, THREE.MeshLambertMaterial>
): THREE.MeshLambertMaterial {
  if (cache) {
    const existing = cache.get(mat);
    if (existing) {
      recordStaticOptimizationMetrics({ dedupedMaterialsCount: 1 });
      return existing;
    }
  }

  const lambert = new THREE.MeshLambertMaterial({
    name: mat.name,
    color: mat.color.clone(),
    map: mat.map ?? null,
    emissive: mat.emissive.clone(),
    emissiveMap: mat.emissiveMap ?? null,
    emissiveIntensity: mat.emissiveIntensity,
    side: mat.side,
    alphaTest: mat.alphaTest,
    transparent: mat.transparent,
    opacity: mat.opacity,
    depthWrite: mat.depthWrite,
    vertexColors: mat.vertexColors,
    toneMapped: mat.toneMapped,
    fog: mat.fog,
  });
  lambert.polygonOffset = mat.polygonOffset;
  lambert.polygonOffsetFactor = mat.polygonOffsetFactor;
  lambert.polygonOffsetUnits = mat.polygonOffsetUnits;
  lambert.userData = { ...mat.userData, __convertedFromMatteStandard: true };

  if (cache) {
    cache.set(mat, lambert);
  }
  recordStaticOptimizationMetrics({ convertedLambertMaterialsCount: 1 });
  return lambert;
}

/**
 * Walks a static map Object3D and replaces qualifying matte non-metallic MeshStandardMaterials
 * (no normal/roughness/metalness/ao maps, metalness <= 0.05, roughness >= 0.75) with shared
 * MeshLambertMaterials, disposing superseded materials when requested.
 */
export function optimizeStaticMapMaterials(
  root: THREE.Object3D,
  options: { disposeReplaced?: boolean } = {}
): { convertedCount: number; dedupedCount: number } {
  const { disposeReplaced = true } = options;
  const cache = new Map<THREE.Material, THREE.MeshLambertMaterial>();
  const replaced = new Set<THREE.MeshStandardMaterial>();
  let convertedCount = 0;
  let dedupedCount = 0;

  const swapMaterial = (m: THREE.Material): THREE.Material => {
    if (!canConvertMatteStaticToLambert(m)) return m;
    const hit = cache.has(m);
    const out = convertMatteStandardToLambert(m, cache);
    if (hit) {
      dedupedCount++;
    } else {
      convertedCount++;
      replaced.add(m);
    }
    return out;
  };

  root.traverse((obj) => {
    if (!(obj instanceof THREE.Mesh) || !obj.material) return;
    if ((obj as THREE.SkinnedMesh).isSkinnedMesh) return;
    if (obj.userData?.isBuyBarrier || obj.userData?.isDynamic) return;

    if (Array.isArray(obj.material)) {
      let changed = false;
      const next = obj.material.map((m) => {
        const swapped = swapMaterial(m);
        if (swapped !== m) changed = true;
        return swapped;
      });
      if (changed) obj.material = next;
    } else {
      const swapped = swapMaterial(obj.material);
      if (swapped !== obj.material) obj.material = swapped;
    }
  });

  if (disposeReplaced) {
    for (const oldMat of replaced) {
      oldMat.dispose();
    }
  }

  return { convertedCount, dedupedCount };
}

/**
 * Freezes world/local transform updates (`updateMatrix(); matrixAutoUpdate = false`) on all
 * static meshes and InstancedMeshes under a map root, skipping dynamic/barrier/skinned objects.
 */
export function freezeStaticMapSubtree(
  root: THREE.Object3D,
  excludeSet?: Set<THREE.Object3D>
): number {
  let frozen = 0;
  root.updateMatrixWorld(true);
  root.traverse((obj) => {
    if (obj === root) return;
    if (excludeSet?.has(obj)) return;
    if ((obj as THREE.SkinnedMesh).isSkinnedMesh) return;
    if (
      obj.userData?.isBuyBarrier ||
      obj.userData?.isDynamic ||
      obj.userData?.isAnimated
    ) {
      return;
    }
    if (obj instanceof THREE.Mesh || obj instanceof THREE.InstancedMesh) {
      if (obj.matrixAutoUpdate) {
        obj.updateMatrix();
        obj.matrixAutoUpdate = false;
        frozen++;
      }
    }
  });
  if (frozen > 0) {
    recordStaticOptimizationMetrics({ frozenStaticMeshesCount: frozen });
  }
  return frozen;
}
