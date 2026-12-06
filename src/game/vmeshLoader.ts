import * as THREE from 'three';
import { STLLoader } from 'three/addons/loaders/STLLoader.js';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';
import { assetManager, AssetPriority, resolvePublicAssetUrl } from './assetManager';

export interface VmeshData {
  fullGeometry: THREE.BufferGeometry;
  headGeometry: THREE.BufferGeometry;
  torsoGeometry: THREE.BufferGeometry;
  leftLegGeometry: THREE.BufferGeometry;
  rightLegGeometry: THREE.BufferGeometry;
  vertexCount: number;
  triangleCount: number;
}

export interface WeaponGlbMetadata {
  pos?: [number, number, number];
  rot?: [number, number, number];
  scale?: number | [number, number, number];
  adsPos?: [number, number, number];
  adsRot?: [number, number, number];
  tpPos?: [number, number, number];
  tpRot?: [number, number, number];
  tpScale?: number;
  muzzleTip?: [number, number, number];
  forwardAxis?: '+x' | '-x' | '+z' | '-z' | '+y' | '-y';
}

export interface WeaponGlbAsset {
  scene: THREE.Group;
  boundingBox?: THREE.Box3;
  animations?: THREE.AnimationClip[];
  slug?: string;
  metadata?: WeaponGlbMetadata | null;
  muzzleTipLocal?: THREE.Vector3;
  hasSkinnedMesh?: boolean;
  normalizedSize?: THREE.Vector3;
}

export interface OptionalAgentGlbAsset {
  scene: THREE.Group;
  animations: THREE.AnimationClip[];
  hasSkinnedMesh?: boolean;
  boundingBox?: THREE.Box3;
  normalizedHeight?: number;
}

const agentVmeshResolved = new Map<string, VmeshData>();
const agentGlbResolved = new Map<string, OptionalAgentGlbAsset>();
const agentGlbUnavailable = new Set<string>();
const weaponVmeshResolved = new Map<string, THREE.BufferGeometry>();
const weaponGlbResolved = new Map<string, WeaponGlbAsset>();
const weaponGlbUnavailable = new Set<string>();
const weaponGlbMetaResolved = new Map<string, WeaponGlbMetadata | null>();
const weaponGlbMetaUnavailable = new Set<string>();
const stlCache = new Map<string, Promise<THREE.BufferGeometry | null>>();

export const WEAPON_TARGET_LENGTH_M: Record<string, number> = {
  knife: 0.32,
  classic: 0.22,
  shorty: 0.42,
  frenzy: 0.24,
  ghost: 0.30,
  sheriff: 0.29,
  stinger: 0.48,
  spectre: 0.58,
  bucky: 0.82,
  judge: 0.78,
  bulldog: 0.70,
  guardian: 0.94,
  phantom: 0.84,
  vandal: 0.82,
  marshal: 1.04,
  outlaw: 1.02,
  operator: 1.18,
  ares: 0.92,
  odin: 1.00,
};

function applyPbrTextureDefaults(mat: THREE.Material, anisotropy = 8): void {
  if (
    mat instanceof THREE.MeshStandardMaterial ||
    mat instanceof THREE.MeshPhysicalMaterial
  ) {
    if (mat.map) {
      mat.map.colorSpace = THREE.SRGBColorSpace;
      mat.map.anisotropy = Math.max(mat.map.anisotropy || 1, anisotropy);
      mat.map.userData.sharedCache = true;
      mat.map.needsUpdate = true;
    }
    if (mat.emissiveMap) {
      mat.emissiveMap.colorSpace = THREE.SRGBColorSpace;
      mat.emissiveMap.anisotropy = Math.max(mat.emissiveMap.anisotropy || 1, anisotropy);
      mat.emissiveMap.userData.sharedCache = true;
      mat.emissiveMap.needsUpdate = true;
    }
    const dataMaps = [mat.normalMap, mat.roughnessMap, mat.metalnessMap, mat.aoMap];
    for (const dm of dataMaps) {
      if (dm) {
        dm.colorSpace = THREE.NoColorSpace;
        dm.anisotropy = Math.max(dm.anisotropy || 1, anisotropy);
        dm.userData.sharedCache = true;
        dm.needsUpdate = true;
      }
    }
    if (!Number.isFinite(mat.envMapIntensity) || mat.envMapIntensity < 0.1) {
      mat.envMapIntensity = 0.86;
    }
  } else if (mat instanceof THREE.MeshBasicMaterial && mat.map) {
    mat.map.colorSpace = THREE.SRGBColorSpace;
    mat.map.anisotropy = Math.max(mat.map.anisotropy || 1, anisotropy);
    mat.map.userData.sharedCache = true;
    mat.map.needsUpdate = true;
  }
}

export function resolveOptionalAgentGlbSlug(agentId: string): string {
  const norm = agentId.toLowerCase().trim();
  if (norm === 'training_bot' || norm === 'trainingbot' || norm === 'training-bot') {
    return 'training_bot';
  }
  return getAgentVmeshSlug(agentId);
}

export function getCachedOptionalAgentGlbSync(agentId: string): OptionalAgentGlbAsset | null {
  const slug = resolveOptionalAgentGlbSlug(agentId);
  return (
    agentGlbResolved.get(slug) ??
    assetManager.getCachedSync<OptionalAgentGlbAsset>(`agent:opt-glb:${slug}`) ??
    null
  );
}

export function isOptionalAgentGlbKnownUnavailable(agentId: string): boolean {
  return agentGlbUnavailable.has(resolveOptionalAgentGlbSlug(agentId));
}

export function registerOptionalAgentGlbAsset(
  agentId: string,
  asset: OptionalAgentGlbAsset | null
): void {
  const slug = resolveOptionalAgentGlbSlug(agentId);
  if (asset) {
    agentGlbUnavailable.delete(slug);
    let hasSkinned = Boolean(asset.hasSkinnedMesh);
    asset.scene.traverse((obj) => {
      if ((obj as THREE.SkinnedMesh).isSkinnedMesh) hasSkinned = true;
      if (obj instanceof THREE.Mesh) {
        if (Array.isArray(obj.material)) {
          obj.material.forEach((m) => applyPbrTextureDefaults(m, 8));
        } else if (obj.material) {
          applyPbrTextureDefaults(obj.material, 8);
        }
      }
    });
    const norm = asset.scene.userData?.agentGlbNormalized
      ? null
      : normalizeAgentGlbScene(asset.scene);
    const finalScene = norm ? norm.group : asset.scene;
    finalScene.userData.agentGlbNormalized = true;
    const finalBox = norm
      ? norm.boundingBox
      : asset.boundingBox ?? new THREE.Box3().setFromObject(finalScene);
    agentGlbResolved.set(slug, {
      ...asset,
      scene: finalScene,
      hasSkinnedMesh: hasSkinned,
      boundingBox: finalBox,
      normalizedHeight: norm ? norm.normalizedHeight : asset.normalizedHeight ?? 1.75,
    });
  } else {
    agentGlbResolved.delete(slug);
    agentGlbUnavailable.add(slug);
  }
}

export function cloneOptionalAgentGlbScene(asset: OptionalAgentGlbAsset): THREE.Group {
  const cloned = (
    asset.hasSkinnedMesh ? SkeletonUtils.clone(asset.scene) : asset.scene.clone(true)
  ) as THREE.Group;
  cloned.traverse((obj) => {
    if (obj instanceof THREE.Mesh) {
      if (obj.geometry) {
        obj.geometry.userData.sharedVmesh = true;
      }
      if (Array.isArray(obj.material)) {
        obj.material = obj.material.map((m) => m.clone());
      } else if (obj.material) {
        obj.material = obj.material.clone();
      }
    }
  });
  return cloned;
}

export function resolveWeaponGlbSlug(meshSlug: string): string {
  return meshSlug
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9_-]/g, '') || 'vandal';
}

export function getWeaponGlbPrioritySlugs(
  weaponId: string,
  skinId?: string,
  customMeshOverrideSlug?: string
): string[] {
  const baseSlug = resolveWeaponGlbSlug(weaponId);
  const candidates: string[] = [];
  const normSkin = (skinId ? resolveWeaponGlbSlug(skinId) : '').split('__chroma_')[0];
  if (normSkin && normSkin !== 'standard') {
    candidates.push(`${baseSlug}_${normSkin}`);
    const shortSkin = normSkin.split('_')[0];
    if (shortSkin && shortSkin !== normSkin && shortSkin !== 'standard') {
      const shortCandidate = `${baseSlug}_${shortSkin}`;
      if (!candidates.includes(shortCandidate)) {
        candidates.push(shortCandidate);
      }
    }
  }
  if (customMeshOverrideSlug) {
    const customNorm = resolveWeaponGlbSlug(customMeshOverrideSlug);
    if (customNorm && customNorm !== baseSlug && !candidates.includes(customNorm)) {
      candidates.push(customNorm);
    }
  }
  if (!candidates.includes(baseSlug)) {
    candidates.push(baseSlug);
  }
  return candidates;
}

export function getCachedWeaponGlbSync(meshSlug: string): WeaponGlbAsset | null {
  const normalized = resolveWeaponGlbSlug(meshSlug);
  const resolvedSlug = weaponGlbResolved.has(normalized)
    ? normalized
    : resolveWeaponVmeshSlug(meshSlug);
  return (
    weaponGlbResolved.get(normalized) ??
    weaponGlbResolved.get(resolvedSlug) ??
    assetManager.getCachedSync<WeaponGlbAsset>(`weapon:glb:${normalized}`) ??
    assetManager.getCachedSync<WeaponGlbAsset>(`weapon:glb:${resolvedSlug}`) ??
    null
  );
}

export function getCachedWeaponGlbForSkinSync(
  weaponId: string,
  skinId?: string,
  customMeshOverrideSlug?: string
): WeaponGlbAsset | null {
  const slugs = getWeaponGlbPrioritySlugs(weaponId, skinId, customMeshOverrideSlug);
  for (const slug of slugs) {
    const hit = getCachedWeaponGlbSync(slug);
    if (hit) return hit;
  }
  return null;
}

export function isWeaponGlbKnownUnavailable(meshSlug: string): boolean {
  const normalized = resolveWeaponGlbSlug(meshSlug);
  return weaponGlbUnavailable.has(normalized);
}

export function isWeaponGlbAllCandidatesUnavailable(
  weaponId: string,
  skinId?: string,
  customMeshOverrideSlug?: string
): boolean {
  const slugs = getWeaponGlbPrioritySlugs(weaponId, skinId, customMeshOverrideSlug);
  return slugs.every((s) => weaponGlbUnavailable.has(s));
}

export function registerWeaponGlbAsset(
  meshSlug: string,
  asset: WeaponGlbAsset | null
): void {
  const resolvedSlug = resolveWeaponGlbSlug(meshSlug);
  if (asset) {
    weaponGlbUnavailable.delete(resolvedSlug);
    let hasSkinned = Boolean(asset.hasSkinnedMesh);
    asset.scene.traverse((obj) => {
      if ((obj as THREE.SkinnedMesh).isSkinnedMesh) hasSkinned = true;
      if (obj instanceof THREE.Mesh) {
        if (Array.isArray(obj.material)) {
          obj.material.forEach((m) => applyPbrTextureDefaults(m, 8));
        } else if (obj.material) {
          applyPbrTextureDefaults(obj.material, 8);
        }
      }
    });
    const baseWeaponId = resolvedSlug.split('_')[0] || 'vandal';
    const norm = asset.scene.userData?.weaponGlbNormalized
      ? null
      : normalizeWeaponGlbScene(asset.scene, baseWeaponId, asset.metadata);
    const finalScene = norm ? norm.group : asset.scene;
    finalScene.userData.weaponGlbNormalized = true;
    const bb = norm
      ? norm.boundingBox
      : asset.boundingBox
      ? asset.boundingBox.clone()
      : new THREE.Box3().setFromObject(finalScene);
    const sz = norm ? norm.normalizedSize : new THREE.Vector3();
    if (!norm) bb.getSize(sz);
    const defaultMuzzle =
      asset.muzzleTipLocal ??
      norm?.muzzleTipLocal ??
      new THREE.Vector3(0, bb.min.y + sz.y * 0.62, bb.min.z - 0.02);
    const enriched: WeaponGlbAsset = {
      ...asset,
      scene: finalScene,
      slug: asset.slug ?? resolvedSlug,
      boundingBox: bb,
      animations: asset.animations ?? [],
      hasSkinnedMesh: hasSkinned,
      normalizedSize: asset.normalizedSize ?? sz,
      muzzleTipLocal: defaultMuzzle,
    };
    weaponGlbResolved.set(resolvedSlug, enriched);
  } else {
    weaponGlbResolved.delete(resolvedSlug);
    weaponGlbUnavailable.add(resolvedSlug);
  }
}

export function cloneWeaponGlbScene(asset: WeaponGlbAsset): THREE.Group {
  const cloned = (
    asset.hasSkinnedMesh ? SkeletonUtils.clone(asset.scene) : asset.scene.clone(true)
  ) as THREE.Group;
  cloned.traverse((obj) => {
    if (obj instanceof THREE.Mesh) {
      if (obj.geometry) {
        obj.geometry.userData.sharedVmesh = true;
      }
      if (Array.isArray(obj.material)) {
        obj.material = obj.material.map((m) => m.clone());
      } else if (obj.material) {
        obj.material = obj.material.clone();
      }
    }
  });
  return cloned;
}

export function getCachedAgentVmeshSync(agentId: string): VmeshData | null {
  const slug = getAgentVmeshSlug(agentId);
  return (
    agentVmeshResolved.get(slug) ??
    assetManager.getCachedSync<VmeshData>(`agent:vmesh:${slug}`) ??
    null
  );
}

const WEAPON_VMESH_ALIAS: Record<string, string> = {
  ares: 'odin',
};

export function resolveWeaponVmeshSlug(meshSlug: string): string {
  const normalized = meshSlug.toLowerCase().trim();
  return WEAPON_VMESH_ALIAS[normalized] || normalized || 'vandal';
}

export function getCachedWeaponVmeshSync(meshSlug: string): THREE.BufferGeometry | null {
  const resolvedSlug = resolveWeaponVmeshSlug(meshSlug);
  return (
    weaponVmeshResolved.get(resolvedSlug) ??
    assetManager.getCachedSync<THREE.BufferGeometry>(`weapon:vmesh:${resolvedSlug}`) ??
    null
  );
}

/**
 * Maps any agent ID to its primary compiled .vmesh file in /models/agents/<slug>.vmesh
 */
export function getAgentVmeshSlug(agentId: string): string {
  const id = agentId.toLowerCase().replace(/[^a-z0-9]/g, '');
  const directMap: Record<string, string> = {
    jett: 'jett',
    sova: 'sova',
    sage: 'sage',
    omen: 'omen',
    phoenix: 'phoenix',
    reyna: 'reyna',
    raze: 'raze',
    breach: 'breach',
    brimstone: 'brimstone',
    cypher: 'cypher',
    viper: 'viper',
    killjoy: 'killjoy',
    skye: 'skye',
    yoru: 'yoru',
    astra: 'astra',
    kayo: 'kayo',
    chamber: 'chamber',
    neon: 'neon',
    fade: 'fade',
    harbor: 'harbor',
    gekko: 'gekko',
    deadlock: 'deadlock',
    iso: 'iso',
    clove: 'clove',
    vyse: 'vyse',
    tejo: 'tejo',
    waylay: 'waylay',
    veto: 'veto',
    miks: 'miks',
    hush: 'hush',
  };
  return directMap[id] || 'jett';
}

export function isNativeExactUvAgent(agentId: string): boolean {
  const id = agentId.toLowerCase().replace(/[^a-z0-9]/g, '');
  return [
    'jett', 'sova', 'sage', 'omen', 'phoenix', 'reyna', 'raze', 'breach',
    'brimstone', 'cypher', 'viper', 'killjoy', 'skye', 'yoru', 'astra', 'kayo',
    'chamber', 'neon', 'fade', 'harbor', 'gekko', 'deadlock', 'iso', 'clove',
    'vyse', 'tejo', 'waylay', 'veto', 'miks', 'hush'
  ].includes(id);
}

function parseVmeshBuffer(buf: ArrayBuffer, buildSplitRig: boolean): VmeshData | null {
  if (buf.byteLength < 16) return null;
  const view = new DataView(buf);
  const magic = String.fromCharCode(
    view.getUint8(0),
    view.getUint8(1),
    view.getUint8(2),
    view.getUint8(3)
  );
  if (magic !== 'VMES') return null;

  const vertexCount = view.getUint32(4, true);
  const indexCount = view.getUint32(8, true);
  const groupCount = view.getUint32(12, true);

  const groups: { start: number; count: number; matCategory: number }[] = [];
  let off = 16;
  for (let i = 0; i < groupCount; i++) {
    groups.push({
      start: view.getUint32(off, true),
      count: view.getUint32(off + 4, true),
      matCategory: view.getUint32(off + 8, true),
    });
    off += 12;
  }

  const posFloats = vertexCount * 3;
  const normFloats = vertexCount * 3;
  const uvFloats = vertexCount * 2;

  const rawPositions = new Float32Array(buf, off, posFloats);
  off += posFloats * 4;
  const rawNormals = new Float32Array(buf, off, normFloats);
  off += normFloats * 4;
  // Copy UV slice so the original ArrayBuffer can be garbage-collected immediately
  const uvs = new Float32Array(new Float32Array(buf, off, uvFloats));
  off += uvFloats * 4;
  const rawIndices = new Uint32Array(buf, off, indexCount);

  // Rotate 180 deg around +Y so characters & weapon barrels face -Z (Three.js forward convention)
  const positions = new Float32Array(posFloats);
  const normals = new Float32Array(normFloats);
  for (let i = 0; i < posFloats; i += 3) {
    positions[i] = -rawPositions[i];
    positions[i + 1] = rawPositions[i + 1];
    positions[i + 2] = -rawPositions[i + 2];
    normals[i] = -rawNormals[i];
    normals[i + 1] = rawNormals[i + 1];
    normals[i + 2] = -rawNormals[i + 2];
  }

  // Copy indices and automatically correct any globally inverted (clockwise) triangle winding
  const indices = new Uint32Array(rawIndices);
  let invCount = 0;
  let totalTris = 0;
  for (let i = 0; i < indexCount; i += 3) {
    const a = indices[i] * 3;
    const b = indices[i + 1] * 3;
    const c = indices[i + 2] * 3;
    const e1x = positions[b] - positions[a];
    const e1y = positions[b + 1] - positions[a + 1];
    const e1z = positions[b + 2] - positions[a + 2];
    const e2x = positions[c] - positions[a];
    const e2y = positions[c + 1] - positions[a + 1];
    const e2z = positions[c + 2] - positions[a + 2];
    const fx = e1y * e2z - e1z * e2y;
    const fy = e1z * e2x - e1x * e2z;
    const fz = e1x * e2y - e1y * e2x;
    const dot =
      fx * (normals[a] + normals[b] + normals[c]) +
      fy * (normals[a + 1] + normals[b + 1] + normals[c + 1]) +
      fz * (normals[a + 2] + normals[b + 2] + normals[c + 2]);
    if (dot < 0) invCount++;
    totalTris++;
  }
  if (totalTris > 0 && invCount > totalTris * 0.5) {
    for (let i = 0; i < indexCount; i += 3) {
      const tmp = indices[i + 1];
      indices[i + 1] = indices[i + 2];
      indices[i + 2] = tmp;
    }
  }

  const fullGeometry = new THREE.BufferGeometry();
  fullGeometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  fullGeometry.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  fullGeometry.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  fullGeometry.setAttribute('uv1', new THREE.BufferAttribute(uvs, 2));
  fullGeometry.setAttribute('uv2', new THREE.BufferAttribute(uvs, 2));
  fullGeometry.setIndex(new THREE.BufferAttribute(indices, 1));
  fullGeometry.userData.sharedVmesh = true;

  for (const g of groups) {
    fullGeometry.addGroup(g.start, g.count, g.matCategory);
  }
  fullGeometry.computeBoundingBox();
  fullGeometry.computeBoundingSphere();

  if (!buildSplitRig) {
    return {
      fullGeometry,
      headGeometry: fullGeometry,
      torsoGeometry: fullGeometry,
      leftLegGeometry: fullGeometry,
      rightLegGeometry: fullGeometry,
      vertexCount,
      triangleCount: indexCount / 3,
    };
  }

  // Lazily split triangles into 4 rig hit-proxy geometries ONLY on first access (in matches).
  // Lobby & Agent Select showcases only render fullGeometry, saving ~5x CPU parse time & RAM!
  let splitCache: {
    headGeometry: THREE.BufferGeometry;
    torsoGeometry: THREE.BufferGeometry;
    leftLegGeometry: THREE.BufferGeometry;
    rightLegGeometry: THREE.BufferGeometry;
  } | null = null;

  const ensureSplitRig = () => {
    if (splitCache) return splitCache;

    const headPivot = { x: 0, y: 1.56, z: 0 };
    const torsoPivot = { x: 0, y: 1.15, z: 0 };
    const leftLegPivot = { x: -0.105, y: 0.82, z: 0 };
    const rightLegPivot = { x: 0.105, y: 0.82, z: 0 };

    const buildPartGeometry = (
      partTris: { matCategory: number; indices: number[] }[],
      pivot: { x: number; y: number; z: number }
    ): THREE.BufferGeometry => {
      const partGeo = new THREE.BufferGeometry();
      const shiftedPos = new Float32Array(positions.length);
      for (let i = 0; i < vertexCount; i++) {
        const idx = i * 3;
        shiftedPos[idx] = positions[idx] - pivot.x;
        shiftedPos[idx + 1] = positions[idx + 1] - pivot.y;
        shiftedPos[idx + 2] = positions[idx + 2] - pivot.z;
      }
      partGeo.setAttribute('position', new THREE.BufferAttribute(shiftedPos, 3));
      partGeo.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
      partGeo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
      partGeo.setAttribute('uv1', new THREE.BufferAttribute(uvs, 2));
      partGeo.setAttribute('uv2', new THREE.BufferAttribute(uvs, 2));
      partGeo.userData.sharedVmesh = true;

      const totalIdx = partTris.reduce((acc, g) => acc + g.indices.length, 0);
      const partIndices = new Uint32Array(totalIdx);
      let writeOff = 0;
      for (const g of partTris) {
        const start = writeOff;
        for (let k = 0; k < g.indices.length; k++) {
          partIndices[writeOff++] = g.indices[k];
        }
        if (g.indices.length > 0) {
          partGeo.addGroup(start, g.indices.length, g.matCategory);
        }
      }
      partGeo.setIndex(new THREE.BufferAttribute(partIndices, 1));
      partGeo.computeBoundingBox();
      partGeo.computeBoundingSphere();
      return partGeo;
    };

    const headBuckets: { matCategory: number; indices: number[] }[] = [];
    const torsoBuckets: { matCategory: number; indices: number[] }[] = [];
    const leftLegBuckets: { matCategory: number; indices: number[] }[] = [];
    const rightLegBuckets: { matCategory: number; indices: number[] }[] = [];

    for (const g of groups) {
      const hB = { matCategory: g.matCategory, indices: [] as number[] };
      const tB = { matCategory: g.matCategory, indices: [] as number[] };
      const lB = { matCategory: g.matCategory, indices: [] as number[] };
      const rB = { matCategory: g.matCategory, indices: [] as number[] };

      const end = g.start + g.count;
      for (let i = g.start; i < end; i += 3) {
        const i0 = indices[i];
        const i1 = indices[i + 1];
        const i2 = indices[i + 2];

        const y0 = positions[i0 * 3 + 1];
        const y1 = positions[i1 * 3 + 1];
        const y2 = positions[i2 * 3 + 1];
        const avgY = (y0 + y1 + y2) / 3;

        const x0 = positions[i0 * 3];
        const x1 = positions[i1 * 3];
        const x2 = positions[i2 * 3];
        const avgX = (x0 + x1 + x2) / 3;

        const isBackProp = g.matCategory === 5 || g.matCategory === 6;
        const isSmallGlassesSlot = g.matCategory === 4 && g.count / 3 <= 600;
        if (
          g.matCategory === 1 ||
          g.matCategory === 2 ||
          g.matCategory === 3 ||
          (isSmallGlassesSlot && avgY >= 1.45) ||
          (!isBackProp && g.matCategory !== 4 && avgY >= 1.50)
        ) {
          hB.indices.push(i0, i1, i2);
        } else if (avgY < 0.80 && g.matCategory === 0) {
          if (avgX < 0) {
            lB.indices.push(i0, i1, i2);
          } else {
            rB.indices.push(i0, i1, i2);
          }
        } else {
          tB.indices.push(i0, i1, i2);
        }
      }

      if (hB.indices.length > 0) headBuckets.push(hB);
      if (tB.indices.length > 0) torsoBuckets.push(tB);
      if (lB.indices.length > 0) leftLegBuckets.push(lB);
      if (rB.indices.length > 0) rightLegBuckets.push(rB);
    }

    splitCache = {
      headGeometry: buildPartGeometry(headBuckets, headPivot),
      torsoGeometry: buildPartGeometry(torsoBuckets, torsoPivot),
      leftLegGeometry: buildPartGeometry(leftLegBuckets, leftLegPivot),
      rightLegGeometry: buildPartGeometry(rightLegBuckets, rightLegPivot),
    };
    return splitCache;
  };

  return {
    fullGeometry,
    get headGeometry() {
      return ensureSplitRig().headGeometry;
    },
    get torsoGeometry() {
      return ensureSplitRig().torsoGeometry;
    },
    get leftLegGeometry() {
      return ensureSplitRig().leftLegGeometry;
    },
    get rightLegGeometry() {
      return ensureSplitRig().rightLegGeometry;
    },
    vertexCount,
    triangleCount: indexCount / 3,
  };
}

export function loadAgentVmesh(
  agentId: string,
  priority: AssetPriority = AssetPriority.HIGH,
  signal?: AbortSignal
): Promise<VmeshData | null> {
  const slug = getAgentVmeshSlug(agentId);
  const resolved = agentVmeshResolved.get(slug);
  if (resolved) return Promise.resolve(resolved);

  return assetManager.load<VmeshData>({
    key: `agent:vmesh:${slug}`,
    kind: 'agent-vmesh',
    priority,
    estimatedBytes: 2.2 * 1024 * 1024,
    signal,
    cancelInFlightOnLastWaiter: Boolean(signal),
    loader: async (taskSignal) => {
      const res = await fetch(resolvePublicAssetUrl(`/models/agents/${slug}.vmesh`), {
        signal: taskSignal,
      });
      if (!res.ok || taskSignal.aborted) return null;
      const buf = await res.arrayBuffer();
      if (taskSignal.aborted) return null;
      const parsed = parseVmeshBuffer(buf, true);
      if (parsed) {
        agentVmeshResolved.set(slug, parsed);
      }
      return parsed;
    },
  });
}

export function normalizeAgentGlbScene(
  rawScene: THREE.Object3D,
  targetHeight = 1.75
): {
  group: THREE.Group;
  boundingBox: THREE.Box3;
  hasSkinnedMesh: boolean;
  normalizedHeight: number;
} {
  const wrapper = new THREE.Group();
  rawScene.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(rawScene);
  const size = new THREE.Vector3();
  box.getSize(size);

  // Auto-correct Z-up character exports (e.g. Blender Z-up -> Three.js Y-up)
  if (size.z > size.y * 1.4 && size.z > size.x * 1.2) {
    rawScene.rotation.x -= Math.PI / 2;
    rawScene.updateMatrixWorld(true);
    box.setFromObject(rawScene);
    box.getSize(size);
  }

  const maxDim = Math.max(size.y, size.x, size.z, 0.05);
  const height = Math.max(size.y, maxDim * 0.5, 0.05);
  const scale = targetHeight / height;
  rawScene.scale.multiplyScalar(scale);
  rawScene.updateMatrixWorld(true);
  box.setFromObject(rawScene);
  const center = new THREE.Vector3();
  box.getCenter(center);
  rawScene.position.x -= center.x;
  rawScene.position.z -= center.z;
  rawScene.position.y -= box.min.y;
  rawScene.updateMatrixWorld(true);

  let hasSkinnedMesh = false;
  rawScene.traverse((obj) => {
    if (obj instanceof THREE.Mesh) {
      if ((obj as THREE.SkinnedMesh).isSkinnedMesh) {
        hasSkinnedMesh = true;
      }
      obj.castShadow = true;
      obj.receiveShadow = true;
      obj.frustumCulled = false;
      if (obj.geometry) {
        if (!obj.geometry.attributes.normal) {
          obj.geometry.computeVertexNormals();
        }
        obj.geometry.userData.sharedVmesh = true;
      }
      const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
      for (const m of mats) {
        if (!m) continue;
        if (
          m instanceof THREE.MeshStandardMaterial ||
          m instanceof THREE.MeshPhysicalMaterial
        ) {
          m.side = THREE.DoubleSide;
        }
        applyPbrTextureDefaults(m, 8);
      }
    }
  });

  wrapper.add(rawScene);
  wrapper.updateMatrixWorld(true);
  const normalizedBox = new THREE.Box3().setFromObject(wrapper);
  const normalizedSize = new THREE.Vector3();
  normalizedBox.getSize(normalizedSize);
  return {
    group: wrapper,
    boundingBox: normalizedBox,
    hasSkinnedMesh,
    normalizedHeight: normalizedSize.y,
  };
}

/**
 * Probes and loads an optional rigged .glb agent from /models/agents/<slug>.glb.
 * Supports explicit 'training_bot' slug as well as standard agent IDs.
 * When present, preserves SkinnedMesh, PBR textures, and embedded AnimationClips.
 * When absent, negative-caches safely and returns null so the caller uses fallback geometry.
 */
export function loadOptionalAgentGlb(
  agentId: string,
  priority: AssetPriority = AssetPriority.HIGH,
  signal?: AbortSignal
): Promise<OptionalAgentGlbAsset | null> {
  if (typeof window === 'undefined') return Promise.resolve(null);
  const slug = resolveOptionalAgentGlbSlug(agentId);
  const resolved = getCachedOptionalAgentGlbSync(agentId);
  if (resolved) return Promise.resolve(resolved);
  if (agentGlbUnavailable.has(slug)) return Promise.resolve(null);

  return assetManager.load<OptionalAgentGlbAsset>({
    key: `agent:opt-glb:${slug}`,
    kind: 'agent-glb',
    priority,
    estimatedBytes: 4.5 * 1024 * 1024,
    signal,
    cancelInFlightOnLastWaiter: Boolean(signal),
    loader: async (taskSignal) => {
      if (agentGlbUnavailable.has(slug)) return null;
      const res = await fetch(resolvePublicAssetUrl(`/models/agents/${slug}.glb`), {
        signal: taskSignal,
      });
      if (!res.ok || taskSignal.aborted) {
        if (res.status === 404) agentGlbUnavailable.add(slug);
        return null;
      }
      const ctype = (res.headers.get('content-type') || '').toLowerCase();
      if (ctype.includes('text/html') || ctype.includes('text/plain')) {
        agentGlbUnavailable.add(slug);
        return null;
      }
      const buf = await res.arrayBuffer();
      if (taskSignal.aborted || buf.byteLength < 12) return null;
      const header = new Uint8Array(buf, 0, 4);
      const isGlb =
        header[0] === 0x67 &&
        header[1] === 0x6c &&
        header[2] === 0x54 &&
        header[3] === 0x46;
      if (!isGlb) {
        agentGlbUnavailable.add(slug);
        return null;
      }

      const [{ GLTFLoader }, { DRACOLoader }, { MeshoptDecoder }] = await Promise.all([
        import('three/addons/loaders/GLTFLoader.js'),
        import('three/addons/loaders/DRACOLoader.js'),
        import('three/addons/libs/meshopt_decoder.module.js'),
      ]);
      if (taskSignal.aborted) return null;

      await MeshoptDecoder.ready;
      const loader = new GLTFLoader();
      const draco = new DRACOLoader();
      draco.setDecoderPath('https://www.gstatic.com/draco/versioned/decoders/1.5.7/');
      loader.setDRACOLoader(draco);
      loader.setMeshoptDecoder(MeshoptDecoder);

      try {
        const gltf = await loader.parseAsync(buf, '');
        if (taskSignal.aborted) return null;

        const norm = normalizeAgentGlbScene(gltf.scene, 1.75);
        const asset: OptionalAgentGlbAsset = {
          scene: norm.group,
          animations: gltf.animations || [],
          hasSkinnedMesh: norm.hasSkinnedMesh,
          boundingBox: norm.boundingBox,
          normalizedHeight: norm.normalizedHeight,
        };
        agentGlbResolved.set(slug, asset);
        return asset;
      } catch {
        agentGlbUnavailable.add(slug);
        return null;
      } finally {
        draco.dispose();
      }
    },
  });
}

export function loadWeaponVmesh(
  meshSlug: string,
  priority: AssetPriority = AssetPriority.CRITICAL,
  signal?: AbortSignal
): Promise<THREE.BufferGeometry | null> {
  const resolvedSlug = resolveWeaponVmeshSlug(meshSlug);
  const resolved = weaponVmeshResolved.get(resolvedSlug);
  if (resolved) return Promise.resolve(resolved);

  // Weapons are foreground hero geometry (~200-600KB) — never let NORMAL/LOW queue caps drop them
  const effectivePriority =
    priority > AssetPriority.HIGH ? AssetPriority.HIGH : priority;

  return assetManager.load<THREE.BufferGeometry>({
    key: `weapon:vmesh:${resolvedSlug}`,
    kind: 'weapon-vmesh',
    priority: effectivePriority,
    estimatedBytes: 750 * 1024,
    signal,
    cancelInFlightOnLastWaiter: Boolean(signal),
    loader: async (taskSignal) => {
      const res = await fetch(resolvePublicAssetUrl(`/models/weapons/${resolvedSlug}.vmesh`), {
        signal: taskSignal,
      });
      if (!res.ok || taskSignal.aborted) return null;
      const buf = await res.arrayBuffer();
      if (taskSignal.aborted) return null;
      const parsed = parseVmeshBuffer(buf, false);
      const geo = parsed ? parsed.fullGeometry : null;
      if (geo) {
        weaponVmeshResolved.set(resolvedSlug, geo);
      }
      return geo;
    },
  });
}

function measureZEndRadius(obj: THREE.Object3D, minZ: number, maxZ: number): {
  frontSpread: number;
  rearSpread: number;
} {
  const span = Math.max(1e-4, maxZ - minZ);
  const frontCut = minZ + span * 0.22;
  const rearCut = maxZ - span * 0.22;
  const v = new THREE.Vector3();
  const frontBox = new THREE.Box3();
  const rearBox = new THREE.Box3();
  let frontCount = 0;
  let rearCount = 0;

  obj.updateMatrixWorld(true);
  obj.traverse((child) => {
    if (!(child instanceof THREE.Mesh) || !child.geometry) return;
    const pos = child.geometry.attributes.position;
    if (!pos) return;
    const step = Math.max(1, Math.floor(pos.count / 240));
    for (let i = 0; i < pos.count; i += step) {
      v.fromBufferAttribute(pos, i).applyMatrix4(child.matrixWorld);
      if (v.z <= frontCut) {
        frontBox.expandByPoint(v);
        frontCount++;
      } else if (v.z >= rearCut) {
        rearBox.expandByPoint(v);
        rearCount++;
      }
    }
  });

  const fSize = new THREE.Vector3();
  const rSize = new THREE.Vector3();
  if (frontCount > 0) frontBox.getSize(fSize);
  if (rearCount > 0) rearBox.getSize(rSize);
  return {
    frontSpread: fSize.x * fSize.x + fSize.y * fSize.y,
    rearSpread: rSize.x * rSize.x + rSize.y * rSize.y,
  };
}

/**
 * Normalizes any imported weapon GLB hierarchy (Blender/Sketchfab Z-up, +X/+Z/+Y exports, cm/mm/m scales)
 * so barrel faces -Z, top sight faces +Y, length matches real meters, pistol grip rests near (0,0,0),
 * and original node/bone hierarchy for embedded AnimationClips is preserved intact inside wrapper.
 */
export function normalizeWeaponGlbScene(
  rawScene: THREE.Object3D,
  weaponId: string,
  metadata?: WeaponGlbMetadata | null
): {
  group: THREE.Group;
  boundingBox: THREE.Box3;
  muzzleTipLocal: THREE.Vector3;
  hasSkinnedMesh: boolean;
  normalizedSize: THREE.Vector3;
} {
  const wrapper = new THREE.Group();
  wrapper.add(rawScene);
  wrapper.updateMatrixWorld(true);

  const box = new THREE.Box3().setFromObject(wrapper);
  const size = new THREE.Vector3();
  box.getSize(size);

  if (metadata?.forwardAxis) {
    switch (metadata.forwardAxis) {
      case '+x':
        rawScene.rotation.y += Math.PI / 2;
        break;
      case '-x':
        rawScene.rotation.y -= Math.PI / 2;
        break;
      case '+z':
        rawScene.rotation.y += Math.PI;
        break;
      case '-z':
        break;
      case '+y':
        rawScene.rotation.x -= Math.PI / 2;
        break;
      case '-y':
        rawScene.rotation.x += Math.PI / 2;
        break;
    }
    wrapper.updateMatrixWorld(true);
    box.setFromObject(wrapper);
    box.getSize(size);
  } else {
    // Auto-orient longest axis along -Z and upright vertical along +Y
    if (size.x > size.z * 1.15 && size.x >= size.y * 1.05) {
      rawScene.rotation.y += Math.PI / 2;
      wrapper.updateMatrixWorld(true);
      box.setFromObject(wrapper);
      box.getSize(size);
    } else if (size.y > size.z * 1.15 && size.y > size.x * 1.15) {
      rawScene.rotation.x -= Math.PI / 2;
      wrapper.updateMatrixWorld(true);
      box.setFromObject(wrapper);
      box.getSize(size);
    }

    // If weapon is lying flat on its side (width >> height), stand it upright
    if (size.x > size.y * 1.45 && size.z >= size.x) {
      rawScene.rotation.z += Math.PI / 2;
      wrapper.updateMatrixWorld(true);
      box.setFromObject(wrapper);
      box.getSize(size);
    }

    // Check front (-Z) vs rear (+Z) profile: barrel tip is narrower than receiver/stock
    const { frontSpread, rearSpread } = measureZEndRadius(wrapper, box.min.z, box.max.z);
    if (rearSpread > 1e-6 && frontSpread > rearSpread * 1.22) {
      rawScene.rotation.y += Math.PI;
      wrapper.updateMatrixWorld(true);
      box.setFromObject(wrapper);
      box.getSize(size);
    }
  }

  const baseTargetLen = WEAPON_TARGET_LENGTH_M[weaponId.toLowerCase()] ?? 0.78;
  const currentMaxLen = Math.max(size.z, size.x, size.y, 0.01);
  const autoScale = baseTargetLen / currentMaxLen;
  if (Array.isArray(metadata?.scale)) {
    rawScene.scale.multiply(
      new THREE.Vector3(metadata.scale[0], metadata.scale[1], metadata.scale[2])
    );
  } else if (typeof metadata?.scale === 'number' && Number.isFinite(metadata.scale)) {
    rawScene.scale.multiplyScalar(autoScale * metadata.scale);
  } else {
    rawScene.scale.multiplyScalar(autoScale);
  }

  wrapper.updateMatrixWorld(true);
  box.setFromObject(wrapper);
  box.getSize(size);
  const center = new THREE.Vector3();
  box.getCenter(center);

  // Align pistol grip / trigger area cleanly near (0, 0, 0) while barrel extends along -Z
  const lowerId = weaponId.toLowerCase();
  const gripZFrac =
    lowerId === 'knife'
      ? 0.34
      : lowerId === 'classic' || lowerId === 'frenzy' || lowerId === 'ghost' || lowerId === 'sheriff'
      ? 0.22
      : 0.28;
  const desiredGripZ = box.max.z - size.z * gripZFrac;
  const desiredGripY = box.min.y + Math.min(0.085, size.y * 0.36);

  rawScene.position.x -= center.x;
  rawScene.position.y -= desiredGripY;
  rawScene.position.z -= desiredGripZ;
  wrapper.updateMatrixWorld(true);
  box.setFromObject(wrapper);
  box.getSize(size);

  let hasSkinnedMesh = false;
  wrapper.traverse((obj) => {
    if (obj instanceof THREE.Mesh) {
      if ((obj as THREE.SkinnedMesh).isSkinnedMesh) hasSkinnedMesh = true;
      obj.castShadow = true;
      obj.receiveShadow = true;
      obj.frustumCulled = false;
      if (obj.geometry) {
        if (!obj.geometry.attributes.normal) {
          obj.geometry.computeVertexNormals();
        }
        obj.geometry.userData.sharedVmesh = true;
      }
      const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
      for (const m of mats) {
        if (m) applyPbrTextureDefaults(m, 8);
      }
    }
  });

  const muzzleTipLocal = metadata?.muzzleTip
    ? new THREE.Vector3(metadata.muzzleTip[0], metadata.muzzleTip[1], metadata.muzzleTip[2])
    : new THREE.Vector3(0, box.min.y + size.y * 0.62, box.min.z - 0.02);

  return {
    group: wrapper,
    boundingBox: box,
    muzzleTipLocal,
    hasSkinnedMesh,
    normalizedSize: size,
  };
}

async function loadOptionalWeaponGlbMetadata(
  slug: string,
  signal?: AbortSignal
): Promise<WeaponGlbMetadata | null> {
  if (typeof window === 'undefined') return null;
  if (weaponGlbMetaResolved.has(slug)) return weaponGlbMetaResolved.get(slug) ?? null;
  if (weaponGlbMetaUnavailable.has(slug)) return null;
  try {
    const res = await fetch(resolvePublicAssetUrl(`/models/weapons/${slug}.json`), { signal });
    if (!res.ok) {
      if (res.status === 404) weaponGlbMetaUnavailable.add(slug);
      return null;
    }
    const ctype = (res.headers.get('content-type') || '').toLowerCase();
    if (!ctype.includes('json')) {
      weaponGlbMetaUnavailable.add(slug);
      return null;
    }
    const json = (await res.json()) as WeaponGlbMetadata;
    weaponGlbMetaResolved.set(slug, json);
    return json;
  } catch {
    weaponGlbMetaUnavailable.add(slug);
    return null;
  }
}

/**
 * Loads optional custom GLB weapon asset from /models/weapons/<slug>.glb.
 * Safely ignores missing assets (including Vite SPA HTML fallbacks) via negative caching
 * and GLB binary magic header check ('glTF'), normalizing scale & -Z forward axis.
 */
export function loadWeaponGlb(
  meshSlug: string,
  priority: AssetPriority = AssetPriority.HIGH,
  signal?: AbortSignal,
  weaponIdForScale?: string
): Promise<WeaponGlbAsset | null> {
  if (typeof window === 'undefined') return Promise.resolve(null);
  const resolvedSlug = resolveWeaponGlbSlug(meshSlug);
  const resolved = weaponGlbResolved.get(resolvedSlug);
  if (resolved) return Promise.resolve(resolved);
  if (weaponGlbUnavailable.has(resolvedSlug)) return Promise.resolve(null);

  const effectivePriority =
    priority > AssetPriority.HIGH ? AssetPriority.HIGH : priority;

  return assetManager.load<WeaponGlbAsset>({
    key: `weapon:glb:${resolvedSlug}`,
    kind: 'weapon-vmesh',
    priority: effectivePriority,
    estimatedBytes: 1.5 * 1024 * 1024,
    signal,
    cancelInFlightOnLastWaiter: Boolean(signal),
    loader: async (taskSignal) => {
      if (weaponGlbUnavailable.has(resolvedSlug)) return null;
      const res = await fetch(resolvePublicAssetUrl(`/models/weapons/${resolvedSlug}.glb`), {
        signal: taskSignal,
      });
      if (!res.ok || taskSignal.aborted) {
        if (res.status === 404) weaponGlbUnavailable.add(resolvedSlug);
        return null;
      }
      const ctype = (res.headers.get('content-type') || '').toLowerCase();
      if (ctype.includes('text/html') || ctype.includes('text/plain')) {
        weaponGlbUnavailable.add(resolvedSlug);
        return null;
      }
      const buf = await res.arrayBuffer();
      if (taskSignal.aborted || buf.byteLength < 12) return null;
      const header = new Uint8Array(buf, 0, 4);
      // Standard GLB binary magic: 0x67 0x6C 0x54 0x46 ('glTF')
      const isGlb =
        header[0] === 0x67 &&
        header[1] === 0x6c &&
        header[2] === 0x54 &&
        header[3] === 0x46;
      if (!isGlb) {
        weaponGlbUnavailable.add(resolvedSlug);
        return null;
      }

      const [{ GLTFLoader }, { DRACOLoader }, { MeshoptDecoder }, metadata] = await Promise.all([
        import('three/addons/loaders/GLTFLoader.js'),
        import('three/addons/loaders/DRACOLoader.js'),
        import('three/addons/libs/meshopt_decoder.module.js'),
        loadOptionalWeaponGlbMetadata(resolvedSlug, taskSignal),
      ]);
      if (taskSignal.aborted) return null;

      await MeshoptDecoder.ready;
      const loader = new GLTFLoader();
      const draco = new DRACOLoader();
      draco.setDecoderPath('https://www.gstatic.com/draco/versioned/decoders/1.5.7/');
      loader.setDRACOLoader(draco);
      loader.setMeshoptDecoder(MeshoptDecoder);

      try {
        const gltf = await loader.parseAsync(buf, '');
        if (taskSignal.aborted) return null;
        const baseWeaponId =
          weaponIdForScale || resolvedSlug.split('_')[0] || 'vandal';
        const norm = normalizeWeaponGlbScene(gltf.scene, baseWeaponId, metadata);
        const asset: WeaponGlbAsset = {
          scene: norm.group,
          boundingBox: norm.boundingBox,
          animations: gltf.animations || [],
          slug: resolvedSlug,
          metadata,
          muzzleTipLocal: norm.muzzleTipLocal,
          hasSkinnedMesh: norm.hasSkinnedMesh,
          normalizedSize: norm.normalizedSize,
        };
        weaponGlbResolved.set(resolvedSlug, asset);
        return asset;
      } catch {
        weaponGlbUnavailable.add(resolvedSlug);
        return null;
      } finally {
        draco.dispose();
      }
    },
  });
}

/**
 * Probes weapon GLBs in strict skin-override priority order:
 * 1) /models/weapons/<weaponId>_<skinId>.glb
 * 2) /models/weapons/<customOverrideSlug>.glb
 * 3) /models/weapons/<weaponId>.glb
 */
export async function loadWeaponGlbWithSkinPriority(
  weaponId: string,
  skinId?: string,
  customMeshOverrideSlug?: string,
  priority: AssetPriority = AssetPriority.HIGH,
  signal?: AbortSignal
): Promise<WeaponGlbAsset | null> {
  if (typeof window === 'undefined') return null;
  const slugs = getWeaponGlbPrioritySlugs(weaponId, skinId, customMeshOverrideSlug);
  for (const slug of slugs) {
    if (signal?.aborted) return null;
    if (weaponGlbUnavailable.has(slug)) continue;
    const loaded = await loadWeaponGlb(slug, priority, signal, weaponId);
    if (loaded) return loaded;
  }
  return null;
}

export function loadStlGeometry(url: string): Promise<THREE.BufferGeometry | null> {
  const cached = stlCache.get(url);
  if (cached) return cached;

  const loader = new STLLoader();
  const promise = new Promise<THREE.BufferGeometry | null>((resolve) => {
    loader.load(
      url,
      (geometry) => {
        geometry.computeVertexNormals();
        geometry.computeBoundingBox();
        geometry.userData.sharedVmesh = true;
        resolve(geometry);
      },
      undefined,
      () => {
        stlCache.delete(url);
        resolve(null);
      }
    );
  });

  stlCache.set(url, promise);
  return promise;
}
