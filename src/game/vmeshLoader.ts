import * as THREE from 'three';
import { STLLoader } from 'three/addons/loaders/STLLoader.js';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';
import { assetManager, AssetPriority, resolvePublicAssetUrl } from './assetManager';
import { optimizeTextureInPlace } from './textureOptimizer';

export interface VmeshData {
  fullGeometry: THREE.BufferGeometry;
  ultOverlayGeometry?: THREE.BufferGeometry | null;
  headGeometry: THREE.BufferGeometry;
  torsoGeometry: THREE.BufferGeometry;
  leftLegGeometry: THREE.BufferGeometry;
  rightLegGeometry: THREE.BufferGeometry;
  leftArmGeometry: THREE.BufferGeometry | null;
  rightArmGeometry: THREE.BufferGeometry | null;
  vertexCount: number;
  triangleCount: number;
}

export interface ExtractedGlbArmPart {
  geometry: THREE.BufferGeometry;
  material: THREE.Material | THREE.Material[];
}

export interface ExtractedGlbArms {
  left: ExtractedGlbArmPart | null;
  right: ExtractedGlbArmPart | null;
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

function applyPbrTextureDefaults(
  mat: THREE.Material,
  anisotropy = 4,
  isWeapon = false
): void {
  const colorRole = isWeapon ? 'weapon_albedo' : 'char_body';
  const dataRole = isWeapon ? 'weapon_data' : 'char_data';
  const boundedAniso = Math.min(4, Math.max(1, anisotropy));

  if (
    mat instanceof THREE.MeshStandardMaterial ||
    mat instanceof THREE.MeshPhysicalMaterial
  ) {
    if (mat.map) {
      optimizeTextureInPlace(mat.map, {
        role: colorRole,
        nameOrUrl: `${mat.name || ''} ${mat.map.name || ''}`,
        isColorTexture: true,
        maxAnisotropy: boundedAniso,
      });
      mat.map.userData.sharedCache = true;
    }
    if (mat.emissiveMap) {
      optimizeTextureInPlace(mat.emissiveMap, {
        role: colorRole,
        nameOrUrl: `${mat.name || ''} ${mat.emissiveMap.name || ''}`,
        isColorTexture: true,
        maxAnisotropy: boundedAniso,
      });
      mat.emissiveMap.userData.sharedCache = true;
    }
    const dataMaps = [mat.normalMap, mat.roughnessMap, mat.metalnessMap, mat.aoMap];
    for (const dm of dataMaps) {
      if (dm) {
        optimizeTextureInPlace(dm, {
          role: dataRole,
          nameOrUrl: `${mat.name || ''} ${dm.name || ''} normal`,
          isColorTexture: false,
          maxAnisotropy: boundedAniso,
        });
        dm.userData.sharedCache = true;
      }
    }
    if (!Number.isFinite(mat.envMapIntensity) || mat.envMapIntensity < 0.1) {
      mat.envMapIntensity = 0.86;
    }
  } else if (mat instanceof THREE.MeshBasicMaterial && mat.map) {
    optimizeTextureInPlace(mat.map, {
      role: colorRole,
      nameOrUrl: `${mat.name || ''} ${mat.map.name || ''}`,
      isColorTexture: true,
      maxAnisotropy: boundedAniso,
    });
    mat.map.userData.sharedCache = true;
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

const VIPER_HEAD_BLOCK_START = 55000;
const VETO_NORMAL_ARM_VERT_END = 22581;

/**
 * Classifies Viper's disjoint head/mask sub-mesh vertices (55,000+) into welded position+UV islands
 * so her lower mouth respirator mask and normal emerald-green eyes remain permanently in fullGeometry,
 * while only her upper Viper's Pit helmet/goggles and glowing yellow ULT eye slits go into ultOverlayGeometry.
 */
function buildViperUpperUltVertexMask(
  vertexCount: number,
  positions: Float32Array,
  uvs: Float32Array,
  indices: Uint32Array,
  start: number,
  count: number
): Uint8Array {
  const headVerts = Math.max(1, vertexCount - VIPER_HEAD_BLOCK_START);
  const parent = new Int32Array(headVerts);
  for (let i = 0; i < headVerts; i++) parent[i] = i;

  const find = (x: number): number => {
    let cur = x;
    while (parent[cur] !== cur) {
      parent[cur] = parent[parent[cur]];
      cur = parent[cur];
    }
    return cur;
  };
  const union = (a: number, b: number) => {
    const ra = find(a);
    const rb = find(b);
    if (ra !== rb) parent[rb] = ra;
  };

  const puvMap = new Map<string, number>();
  const end = start + count;
  for (let i = start; i + 2 < end; i += 3) {
    const i0 = indices[i];
    const i1 = indices[i + 1];
    const i2 = indices[i + 2];
    if (i0 < VIPER_HEAD_BLOCK_START || i1 < VIPER_HEAD_BLOCK_START || i2 < VIPER_HEAD_BLOCK_START) {
      continue;
    }
    const local = [i0, i1, i2];
    for (let m = 0; m < 3; m++) {
      const vi = local[m];
      const li = vi - VIPER_HEAD_BLOCK_START;
      const pk = `${Math.round(positions[vi * 3] * 500)},${Math.round(positions[vi * 3 + 1] * 500)},${Math.round(positions[vi * 3 + 2] * 500)}|${Math.round(uvs[vi * 2] * 200)},${Math.round(uvs[vi * 2 + 1] * 200)}`;
      const rep = puvMap.get(pk);
      if (rep === undefined) {
        puvMap.set(pk, li);
      } else {
        union(rep, li);
      }
    }
    union(i0 - VIPER_HEAD_BLOCK_START, i1 - VIPER_HEAD_BLOCK_START);
    union(i1 - VIPER_HEAD_BLOCK_START, i2 - VIPER_HEAD_BLOCK_START);
  }

  const minViByRoot = new Map<number, number>();
  const maxViByRoot = new Map<number, number>();
  for (let i = start; i + 2 < end; i += 3) {
    const i0 = indices[i];
    const i1 = indices[i + 1];
    const i2 = indices[i + 2];
    if (i0 < VIPER_HEAD_BLOCK_START || i1 < VIPER_HEAD_BLOCK_START || i2 < VIPER_HEAD_BLOCK_START) {
      continue;
    }
    for (const vi of [i0, i1, i2]) {
      const r = find(vi - VIPER_HEAD_BLOCK_START);
      const prevMin = minViByRoot.get(r);
      if (prevMin === undefined || vi < prevMin) minViByRoot.set(r, vi);
      const prevMax = maxViByRoot.get(r);
      if (prevMax === undefined || vi > prevMax) maxViByRoot.set(r, vi);
    }
  }

  const upperUltVertMask = new Uint8Array(vertexCount);
  for (let i = start; i + 2 < end; i += 3) {
    const i0 = indices[i];
    const i1 = indices[i + 1];
    const i2 = indices[i + 2];
    if (i0 < VIPER_HEAD_BLOCK_START || i1 < VIPER_HEAD_BLOCK_START || i2 < VIPER_HEAD_BLOCK_START) {
      continue;
    }
    const r = find(i0 - VIPER_HEAD_BLOCK_START);
    const minVi = minViByRoot.get(r) ?? i0;
    const maxVi = maxViByRoot.get(r) ?? i0;
    const isUpperUlt =
      minVi < 57926 || // upper ULT helmet, goggles, brow armor
      minVi === 58748 ||
      minVi === 58763 || // upper visor ear studs
      (minVi >= 88002 && maxVi <= 88065); // glowing yellow ULT eye-slit lenses
    if (isUpperUlt) {
      upperUltVertMask[i0] = 1;
      upperUltVertMask[i1] = 1;
      upperUltVertMask[i2] = 1;
    }
  }
  return upperUltVertMask;
}

export function parseVmeshBuffer(
  buf: ArrayBuffer,
  buildSplitRig: boolean,
  agentSlug?: string
): VmeshData | null {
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

  const normalizedSlug = (agentSlug || '').toLowerCase().replace(/[^a-z0-9]/g, '');
  const hasUltShellFilter =
    normalizedSlug === 'veto' || normalizedSlug === 'yoru' || normalizedSlug === 'viper';

  let activeIndices = indices;
  let activeGroups = groups;
  let ultOverlayGeometry: THREE.BufferGeometry | null = null;

  if (hasUltShellFilter) {
    const normalGroupLists: { matCategory: number; indices: number[] }[] = [];
    const ultGroupLists: { matCategory: number; indices: number[] }[] = [];

    for (const g of groups) {
      const isWholeGroupUlt =
        (normalizedSlug === 'veto' && g.matCategory === 6) ||
        (normalizedSlug === 'yoru' && g.matCategory === 5);

      if (isWholeGroupUlt) {
        const uList: number[] = [];
        const end = g.start + g.count;
        for (let i = g.start; i < end; i++) {
          uList.push(indices[i]);
        }
        if (uList.length > 0) {
          ultGroupLists.push({ matCategory: g.matCategory, indices: uList });
        }
        continue;
      }

      if (normalizedSlug === 'veto' && g.matCategory === 5) {
        const nList: number[] = [];
        const uList: number[] = [];
        const end = g.start + g.count;
        for (let i = g.start; i + 2 < end; i += 3) {
          const i0 = indices[i];
          const i1 = indices[i + 1];
          const i2 = indices[i + 2];
          const maxVi = Math.max(i0, i1, i2);
          const cx = (positions[i0 * 3] + positions[i1 * 3] + positions[i2 * 3]) / 3;
          // Preserve Veto's permanent corrupted -X arm (viewer's right from front) in normal form;
          // move his ULT Oni mask, chest carapace, +X arm, and ULT carapace layer to ultOverlayGeometry.
          if (maxVi < VETO_NORMAL_ARM_VERT_END && cx < -0.15) {
            nList.push(i0, i1, i2);
          } else {
            uList.push(i0, i1, i2);
          }
        }
        if (nList.length > 0) {
          normalGroupLists.push({ matCategory: g.matCategory, indices: nList });
        }
        if (uList.length > 0) {
          ultGroupLists.push({ matCategory: g.matCategory, indices: uList });
        }
        continue;
      }

      // Viper's true green-iris eyeballs live in matCategory === 0 (88,398..88,759);
      // omitting matCategory === 3 prevents opaque grey/black ka_core_eye_df from occluding her pupils.
      if (normalizedSlug === 'viper' && g.matCategory === 3) {
        continue;
      }

      if (normalizedSlug === 'viper' && g.matCategory === 0) {
        const upperUltMask = buildViperUpperUltVertexMask(
          vertexCount,
          positions,
          uvs,
          indices,
          g.start,
          g.count
        );
        const nList: number[] = [];
        const uList: number[] = [];
        const end = g.start + g.count;
        for (let i = g.start; i + 2 < end; i += 3) {
          const i0 = indices[i];
          const i1 = indices[i + 1];
          const i2 = indices[i + 2];
          if (upperUltMask[i0] && upperUltMask[i1] && upperUltMask[i2]) {
            uList.push(i0, i1, i2);
          } else {
            nList.push(i0, i1, i2);
          }
        }
        if (nList.length > 0) {
          normalGroupLists.push({ matCategory: g.matCategory, indices: nList });
        }
        if (uList.length > 0) {
          ultGroupLists.push({ matCategory: g.matCategory, indices: uList });
        }
        continue;
      }

      const nList: number[] = [];
      const end = g.start + g.count;
      for (let i = g.start; i < end; i++) {
        nList.push(indices[i]);
      }
      if (nList.length > 0) {
        normalGroupLists.push({ matCategory: g.matCategory, indices: nList });
      }
    }

    const totalUltIdx = ultGroupLists.reduce((acc, g) => acc + g.indices.length, 0);
    if (totalUltIdx > 0) {
      const totalNormalIdx = normalGroupLists.reduce((acc, g) => acc + g.indices.length, 0);
      const nextNormalIndices = new Uint32Array(totalNormalIdx);
      const nextNormalGroups: { start: number; count: number; matCategory: number }[] = [];
      let writeOff = 0;
      for (const g of normalGroupLists) {
        const start = writeOff;
        for (let k = 0; k < g.indices.length; k++) {
          nextNormalIndices[writeOff++] = g.indices[k];
        }
        nextNormalGroups.push({ start, count: g.indices.length, matCategory: g.matCategory });
      }
      activeIndices = nextNormalIndices;
      activeGroups = nextNormalGroups;

      const ultIndices = new Uint32Array(totalUltIdx);
      const ultGeo = new THREE.BufferGeometry();
      ultGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
      ultGeo.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
      ultGeo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
      ultGeo.setAttribute('uv1', new THREE.BufferAttribute(uvs, 2));
      ultGeo.setAttribute('uv2', new THREE.BufferAttribute(uvs, 2));
      let ultOff = 0;
      for (const g of ultGroupLists) {
        const start = ultOff;
        for (let k = 0; k < g.indices.length; k++) {
          ultIndices[ultOff++] = g.indices[k];
        }
        ultGeo.addGroup(start, g.indices.length, g.matCategory);
      }
      ultGeo.setIndex(new THREE.BufferAttribute(ultIndices, 1));
      ultGeo.userData.sharedVmesh = true;
      ultGeo.userData.isUltOverlay = true;
      ultGeo.computeBoundingBox();
      ultGeo.computeBoundingSphere();
      ultOverlayGeometry = ultGeo;
    }
  }

  const fullGeometry = new THREE.BufferGeometry();
  fullGeometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  fullGeometry.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  fullGeometry.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  fullGeometry.setAttribute('uv1', new THREE.BufferAttribute(uvs, 2));
  fullGeometry.setAttribute('uv2', new THREE.BufferAttribute(uvs, 2));
  fullGeometry.setIndex(new THREE.BufferAttribute(activeIndices, 1));
  fullGeometry.userData.sharedVmesh = true;

  for (const g of activeGroups) {
    fullGeometry.addGroup(g.start, g.count, g.matCategory);
  }
  fullGeometry.computeBoundingBox();
  fullGeometry.computeBoundingSphere();

  if (!buildSplitRig) {
    return {
      fullGeometry,
      ultOverlayGeometry,
      headGeometry: fullGeometry,
      torsoGeometry: fullGeometry,
      leftLegGeometry: fullGeometry,
      rightLegGeometry: fullGeometry,
      leftArmGeometry: null,
      rightArmGeometry: null,
      vertexCount,
      triangleCount: activeIndices.length / 3,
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

    for (const g of activeGroups) {
      const hB = { matCategory: g.matCategory, indices: [] as number[] };
      const tB = { matCategory: g.matCategory, indices: [] as number[] };
      const lB = { matCategory: g.matCategory, indices: [] as number[] };
      const rB = { matCategory: g.matCategory, indices: [] as number[] };

      const end = g.start + g.count;
      for (let i = g.start; i < end; i += 3) {
        const i0 = activeIndices[i];
        const i1 = activeIndices[i + 1];
        const i2 = activeIndices[i + 2];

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

  let armCache: {
    leftArmGeometry: THREE.BufferGeometry | null;
    rightArmGeometry: THREE.BufferGeometry | null;
  } | null = null;

  const ensureArmRig = () => {
    if (armCache) return armCache;
    armCache = {
      leftArmGeometry: extractNormalizedArmGeometry(fullGeometry, 'left'),
      rightArmGeometry: extractNormalizedArmGeometry(fullGeometry, 'right'),
    };
    return armCache;
  };

  return {
    fullGeometry,
    ultOverlayGeometry,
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
    get leftArmGeometry() {
      return ensureArmRig().leftArmGeometry;
    },
    get rightArmGeometry() {
      return ensureArmRig().rightArmGeometry;
    },
    vertexCount,
    triangleCount: activeIndices.length / 3,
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
      const parsed = parseVmeshBuffer(buf, true, slug);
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

      const { createConfiguredGltfLoaderAsync } = await import('./gltfLoaderFactory');
      if (taskSignal.aborted) return null;

      const { loader, dispose: disposeLoader } = await createConfiguredGltfLoaderAsync();
      if (taskSignal.aborted) {
        disposeLoader();
        return null;
      }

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
        disposeLoader();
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

      const [{ createConfiguredGltfLoaderAsync }, metadata] = await Promise.all([
        import('./gltfLoaderFactory'),
        loadOptionalWeaponGlbMetadata(resolvedSlug, taskSignal),
      ]);
      if (taskSignal.aborted) return null;

      const { loader, dispose: disposeLoader } = await createConfiguredGltfLoaderAsync();
      if (taskSignal.aborted) {
        disposeLoader();
        return null;
      }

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
        disposeLoader();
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

/**
 * Extracts ONLY the 3D forearm + cuff + hand/glove triangles of a single side ('left' | 'right')
 * from a normalized standing humanoid BufferGeometry (height ~1.75–1.80m, centered X=0, facing -Z).
 * Re-orients the extracted arm into canonical first-person weapon-grip space:
 *   - Origin (0, 0, 0) = palm / wrist grip anchor
 *   - +Z = forearm extending back toward elbow / camera
 *   - +Y = thumb / top edge of hand
 *   - +X = outer side of right hand (palm faces -X onto weapon) / inner side of left hand (palm faces +X)
 * Preserves original UVs and material groups so the selected agent's authentic PBR textures render directly.
 */
export function extractNormalizedArmGeometry(
  sourceGeo: THREE.BufferGeometry,
  side: 'left' | 'right',
  options?: { allowedVertexMask?: Uint8Array | null }
): THREE.BufferGeometry | null {
  const posAttr = sourceGeo.getAttribute('position');
  if (!posAttr || posAttr.count < 24) return null;

  const normAttr = sourceGeo.getAttribute('normal');
  const uvAttr = sourceGeo.getAttribute('uv');
  const indexAttr = sourceGeo.getIndex();
  const sideSign = side === 'right' ? 1 : -1;
  const vCount = posAttr.count;
  const allowedMask = options?.allowedVertexMask ?? null;

  // Step 1: Dynamically locate the torso-to-arm gap valley along |x| in the forearm/hip band
  const bins = new Int32Array(24); // 0.00m .. 0.48m in 0.02m bins
  for (let i = 0; i < vCount; i++) {
    const sx = sideSign * posAttr.getX(i);
    const y = posAttr.getY(i);
    if (sx > 0 && y >= 0.74 && y <= 1.24) {
      const b = Math.min(23, Math.floor(sx / 0.02));
      bins[b]++;
    }
  }
  let gapBin = 10; // default 0.20m
  let minBinCount = Number.POSITIVE_INFINITY;
  for (let b = 8; b <= 13; b++) {
    if (bins[b] < minBinCount) {
      minBinCount = bins[b];
      gapBin = b;
    }
  }
  const gapX = THREE.MathUtils.clamp(gapBin * 0.02 + 0.008, 0.185, 0.255);

  // Determine which material groups belong to the body/arms (exclude head/hair/eye/back-props)
  const rawGroups =
    sourceGeo.groups && sourceGeo.groups.length > 0
      ? sourceGeo.groups
      : [
          {
            start: 0,
            count: indexAttr ? indexAttr.count : vCount,
            materialIndex: 0,
          },
        ];

  const isArmGroup = (matIdx: number, count: number): boolean => {
    if (sourceGeo.groups.length === 0) return true;
    // Exclude head (1), hair (2), eyes (3), and small eyewear/glasses (4 with <=600 tris)
    if (matIdx === 1 || matIdx === 2 || matIdx === 3) return false;
    if (matIdx === 4 && count / 3 <= 600) return false;
    return true;
  };

  // Step 2: Gather candidate outer-arm vertices to measure hand/elbow endpoints & axis
  let minArmY = Number.POSITIVE_INFINITY;
  let maxArmY = Number.NEGATIVE_INFINITY;
  const armVertIndices: number[] = [];
  const seenVert = new Uint8Array(vCount);

  for (const g of rawGroups) {
    const matIdx = g.materialIndex ?? 0;
    if (!isArmGroup(matIdx, g.count)) continue;
    const end = g.start + g.count;
    for (let k = g.start; k < end; k++) {
      const vi = indexAttr ? indexAttr.getX(k) : k;
      if (vi >= vCount || seenVert[vi]) continue;
      seenVert[vi] = 1;
      if (allowedMask && !allowedMask[vi]) continue;
      const sx = sideSign * posAttr.getX(vi);
      const y = posAttr.getY(vi);
      const z = posAttr.getZ(vi);
      if (y < 0.72 || y > 1.38) continue;
      const torsoCutoff = allowedMask ? 0.10 : gapX + Math.max(0, (y - 1.04) * 0.22);
      if (sx < torsoCutoff || z > 0.17) continue;
      armVertIndices.push(vi);
      if (y < minArmY) minArmY = y;
      if (y > maxArmY) maxArmY = y;
    }
  }

  if (armVertIndices.length < 18 || !Number.isFinite(minArmY) || maxArmY - minArmY < 0.10) {
    return null;
  }

  const armSpanY = maxArmY - minArmY;
  const handBandTop = minArmY + armSpanY * 0.26;
  const elbowBandBot = minArmY + armSpanY * 0.74;

  const handCenter = new THREE.Vector3();
  let handCnt = 0;
  const elbowCenter = new THREE.Vector3();
  let elbowCnt = 0;

  for (let i = 0; i < armVertIndices.length; i++) {
    const vi = armVertIndices[i];
    const x = posAttr.getX(vi);
    const y = posAttr.getY(vi);
    const z = posAttr.getZ(vi);
    if (y <= handBandTop) {
      handCenter.x += x;
      handCenter.y += y;
      handCenter.z += z;
      handCnt++;
    } else if (y >= elbowBandBot) {
      elbowCenter.x += x;
      elbowCenter.y += y;
      elbowCenter.z += z;
      elbowCnt++;
    }
  }
  if (handCnt < 3 || elbowCnt < 3) return null;
  handCenter.divideScalar(handCnt);
  elbowCenter.divideScalar(elbowCnt);

  const armVec = elbowCenter.clone().sub(handCenter);
  const armLength = armVec.length();
  if (armLength < 0.12) return null;

  // Orthonormal First-Person Grip Basis:
  // basisZ (+Z local) = hand -> elbow (forearm extends back toward camera)
  // basisY (+Y local) = character forward (-Z = thumb edge of hand in A-pose)
  // basisX (+X local) = cross(basisY, basisZ) (back of right hand / palm of left hand)
  const basisZ = armVec.clone().normalize();
  const thumbRef = new THREE.Vector3(0, 0, -1);
  const basisY = thumbRef.clone().addScaledVector(basisZ, -thumbRef.dot(basisZ));
  if (basisY.lengthSq() < 1e-4) {
    basisY.set(0, 1, 0);
  } else {
    basisY.normalize();
  }
  const basisX = new THREE.Vector3().crossVectors(basisY, basisZ).normalize();
  // Ensure strict right-handedness (det = +1)
  basisY.crossVectors(basisZ, basisX).normalize();

  // Anchor origin right at the palm/metacarpal grip point (~16% up from fingertips toward wrist)
  const gripOrigin = handCenter.clone().addScaledVector(basisZ, armLength * 0.16);

  // Step 3: Filter triangles strictly belonging to the forearm + cuff + hand + lower bicep cylinder
  const maxPerpRadius = 0.112;
  const maxBackZ = Math.min(0.48, armLength + 0.15);
  const minForwardZ = -0.14;

  const retainedGroups: Array<{ materialIndex: number; indices: number[] }> = [];
  const oldToNew = new Int32Array(vCount);
  oldToNew.fill(-1);
  const newVerts: number[] = [];

  const getIndexAt = (k: number) => (indexAttr ? indexAttr.getX(k) : k);
  const dxVec = new THREE.Vector3();

  for (const g of rawGroups) {
    const matIdx = g.materialIndex ?? 0;
    if (!isArmGroup(matIdx, g.count)) continue;
    const outIndices: number[] = [];
    const end = g.start + g.count;

    for (let k = g.start; k + 2 < end; k += 3) {
      const i0 = getIndexAt(k);
      const i1 = getIndexAt(k + 1);
      const i2 = getIndexAt(k + 2);
      if (i0 >= vCount || i1 >= vCount || i2 >= vCount) continue;

      if (allowedMask && !(allowedMask[i0] && allowedMask[i1] && allowedMask[i2])) {
        continue;
      }

      const x0 = posAttr.getX(i0), y0 = posAttr.getY(i0), z0 = posAttr.getZ(i0);
      const x1 = posAttr.getX(i1), y1 = posAttr.getY(i1), z1 = posAttr.getZ(i1);
      const x2 = posAttr.getX(i2), y2 = posAttr.getY(i2), z2 = posAttr.getZ(i2);

      const cx = (x0 + x1 + x2) / 3;
      const cy = (y0 + y1 + y2) / 3;
      const cz = (z0 + z1 + z2) / 3;

      if (!allowedMask) {
        if (cy < 0.70 || cy > 1.40 || cz > 0.18) continue;
        const torsoCutoff = gapX + Math.max(0, (cy - 1.04) * 0.22);
        if (sideSign * cx < torsoCutoff) continue;
        // Reject long bridging triangles reaching back into torso
        const minSideV = Math.min(sideSign * x0, sideSign * x1, sideSign * x2);
        if (minSideV < gapX - 0.032) continue;
      }

      // Check axial & radial bounds relative to the forearm axis
      dxVec.set(cx - gripOrigin.x, cy - gripOrigin.y, cz - gripOrigin.z);
      const alongZ = dxVec.dot(basisZ);
      if (alongZ < minForwardZ || alongZ > maxBackZ) continue;
      const lx = dxVec.dot(basisX);
      const ly = dxVec.dot(basisY);
      if (lx * lx + ly * ly > maxPerpRadius * maxPerpRadius) continue;

      const tri = [i0, i1, i2];
      for (let t = 0; t < 3; t++) {
        const oldIdx = tri[t];
        let mapped = oldToNew[oldIdx];
        if (mapped === -1) {
          mapped = newVerts.length;
          oldToNew[oldIdx] = mapped;
          newVerts.push(oldIdx);
        }
        outIndices.push(mapped);
      }
    }

    if (outIndices.length > 0) {
      retainedGroups.push({ materialIndex: matIdx, indices: outIndices });
    }
  }

  const totalIndices = retainedGroups.reduce((acc, g) => acc + g.indices.length, 0);
  if (newVerts.length < 18 || totalIndices < 36) return null;

  // Step 4: Build compact transformed BufferGeometry in FP grip space
  const outPos = new Float32Array(newVerts.length * 3);
  const outNorm = new Float32Array(newVerts.length * 3);
  const outUv = uvAttr ? new Float32Array(newVerts.length * 2) : null;

  for (let i = 0; i < newVerts.length; i++) {
    const oldIdx = newVerts[i];
    const px = posAttr.getX(oldIdx) - gripOrigin.x;
    const py = posAttr.getY(oldIdx) - gripOrigin.y;
    const pz = posAttr.getZ(oldIdx) - gripOrigin.z;

    outPos[i * 3] = px * basisX.x + py * basisX.y + pz * basisX.z;
    outPos[i * 3 + 1] = px * basisY.x + py * basisY.y + pz * basisY.z;
    outPos[i * 3 + 2] = px * basisZ.x + py * basisZ.y + pz * basisZ.z;

    if (normAttr) {
      const nx = normAttr.getX(oldIdx);
      const ny = normAttr.getY(oldIdx);
      const nz = normAttr.getZ(oldIdx);
      const lnx = nx * basisX.x + ny * basisX.y + nz * basisX.z;
      const lny = nx * basisY.x + ny * basisY.y + nz * basisY.z;
      const lnz = nx * basisZ.x + ny * basisZ.y + nz * basisZ.z;
      const len = Math.hypot(lnx, lny, lnz) || 1;
      outNorm[i * 3] = lnx / len;
      outNorm[i * 3 + 1] = lny / len;
      outNorm[i * 3 + 2] = lnz / len;
    }

    if (outUv && uvAttr) {
      outUv[i * 2] = uvAttr.getX(oldIdx);
      outUv[i * 2 + 1] = uvAttr.getY(oldIdx);
    }
  }

  // Step 4b: Seamlessly continue the rear sleeve ring back to targetRearZ (behind camera)
  // using a median-clamped, circularly smoothed anatomical forearm cross-section tucked cleanly
  // inside the real sleeve opening so ZERO stretched spikes/wedges ever protrude!
  let maxOutZ = -Infinity;
  for (let i = 0; i < newVerts.length; i++) {
    const zVal = outPos[i * 3 + 2];
    if (zVal > maxOutZ) maxOutZ = zVal;
  }
  const targetRearZ = Math.max(maxOutZ + 0.44, 0.84);
  const rearBandMinZ = maxOutZ - 0.060;
  let rearCx = 0;
  let rearCy = 0;
  let rearCount = 0;
  for (let i = 0; i < newVerts.length; i++) {
    if (outPos[i * 3 + 2] >= rearBandMinZ) {
      rearCx += outPos[i * 3];
      rearCy += outPos[i * 3 + 1];
      rearCount++;
    }
  }
  const ringSegments = 24;
  let extVertCount = 0;
  let extPos: Float32Array | null = null;
  let extNorm: Float32Array | null = null;
  let extUv: Float32Array | null = null;
  let extIndices: number[] = [];
  let extMatIndex = retainedGroups[0]?.materialIndex ?? 0;

  if (rearCount >= 6) {
    rearCx /= rearCount;
    rearCy /= rearCount;

    // Pick dominant material index in rear band (typically body/sleeve slot 0)
    const matVotes = new Map<number, number>();
    for (const g of retainedGroups) {
      let hits = 0;
      for (let k = 0; k < g.indices.length; k++) {
        if (outPos[g.indices[k] * 3 + 2] >= rearBandMinZ) hits++;
      }
      if (hits > 0) {
        matVotes.set(g.materialIndex, (matVotes.get(g.materialIndex) ?? 0) + hits);
      }
    }
    let bestVote = -1;
    matVotes.forEach((votes, mIdx) => {
      if (votes > bestVote) {
        bestVote = votes;
        extMatIndex = mIdx;
      }
    });

    // Compute robust median forearm radius in the rear band so jacket flaps/armor spikes cannot stretch the tube
    const bandRadii: number[] = [];
    for (let i = 0; i < newVerts.length; i++) {
      if (outPos[i * 3 + 2] < rearBandMinZ) continue;
      const r = Math.hypot(outPos[i * 3] - rearCx, outPos[i * 3 + 1] - rearCy);
      if (r >= 0.016 && r <= 0.095) bandRadii.push(r);
    }
    bandRadii.sort((a, b) => a - b);
    const rawMedR = bandRadii.length > 0 ? bandRadii[Math.floor(bandRadii.length * 0.5)] : 0.044;
    const medR = THREE.MathUtils.clamp(rawMedR, 0.030, 0.056);

    interface RingSample {
      r: number;
      u: number;
      v: number;
      err: number;
    }
    const sectors: Array<RingSample | null> = new Array(ringSegments).fill(null);
    for (let i = 0; i < newVerts.length; i++) {
      const zVal = outPos[i * 3 + 2];
      if (zVal < rearBandMinZ) continue;
      const rx = outPos[i * 3] - rearCx;
      const ry = outPos[i * 3 + 1] - rearCy;
      const r = Math.hypot(rx, ry);
      if (r < medR * 0.55 || r > medR * 1.38) continue;
      let ang = Math.atan2(ry, rx);
      if (ang < 0) ang += Math.PI * 2;
      const bin = Math.min(ringSegments - 1, Math.floor((ang / (Math.PI * 2)) * ringSegments));
      // Prefer vertices closest to the anatomical median sleeve contour near maxOutZ
      const err = Math.abs(r - medR) + (maxOutZ - zVal) * 0.4;
      const cur = sectors[bin];
      if (!cur || err < cur.err) {
        sectors[bin] = {
          r: THREE.MathUtils.clamp(r, medR * 0.80, medR * 1.15),
          u: outUv ? outUv[i * 2] : 0.5,
          v: outUv ? outUv[i * 2 + 1] : 0.5,
          err,
        };
      }
    }

    // Fill any sparse angular bin from nearest populated neighbor
    const populatedIndices: number[] = [];
    for (let b = 0; b < ringSegments; b++) {
      if (sectors[b]) populatedIndices.push(b);
    }
    if (populatedIndices.length >= 4) {
      const radii = new Float32Array(ringSegments);
      const uArr = new Float32Array(ringSegments);
      const vArr = new Float32Array(ringSegments);

      for (let b = 0; b < ringSegments; b++) {
        let s = sectors[b];
        if (!s) {
          let bestDist = ringSegments;
          for (const bi of populatedIndices) {
            const d = Math.min(Math.abs(b - bi), ringSegments - Math.abs(b - bi));
            if (d < bestDist) {
              bestDist = d;
              s = sectors[bi];
            }
          }
        }
        radii[b] = s ? s.r : medR;
        uArr[b] = s ? s.u : 0.5;
        vArr[b] = s ? s.v : 0.5;
      }

      // Circular Laplacian smoothing (3 passes) so the sleeve extension is a clean anatomical cylinder
      for (let pass = 0; pass < 3; pass++) {
        const prevR = radii.slice();
        for (let b = 0; b < ringSegments; b++) {
          const bPrev = (b + ringSegments - 1) % ringSegments;
          const bNext = (b + 1) % ringSegments;
          radii[b] = prevR[bPrev] * 0.25 + prevR[b] * 0.5 + prevR[bNext] * 0.25;
        }
      }

      // Build 4 smooth rings with a uniform Z start tucked cleanly inside the rear sleeve opening
      const ringZFracs = [0.0, 0.14, 0.52, 1.0];
      const ringRadMults = [0.92, 0.99, 1.05, 1.10];
      const ringStartZ = maxOutZ - 0.022;
      const ringCount = ringZFracs.length;
      extVertCount = ringSegments * ringCount;
      extPos = new Float32Array(extVertCount * 3);
      extNorm = new Float32Array(extVertCount * 3);
      extUv = outUv ? new Float32Array(extVertCount * 2) : null;
      const baseV = newVerts.length;

      for (let rIdx = 0; rIdx < ringCount; rIdx++) {
        const zCur = THREE.MathUtils.lerp(ringStartZ, targetRearZ, ringZFracs[rIdx]);
        const radMult = ringRadMults[rIdx];
        for (let b = 0; b < ringSegments; b++) {
          const ang = ((b + 0.5) / ringSegments) * Math.PI * 2;
          const ca = Math.cos(ang);
          const sa = Math.sin(ang);
          const rr = radii[b] * radMult;
          const vIdx = rIdx * ringSegments + b;
          extPos[vIdx * 3] = rearCx + ca * rr;
          extPos[vIdx * 3 + 1] = rearCy + sa * rr;
          extPos[vIdx * 3 + 2] = zCur;
          extNorm[vIdx * 3] = ca;
          extNorm[vIdx * 3 + 1] = sa;
          extNorm[vIdx * 3 + 2] = 0.06;
          if (extUv) {
            extUv[vIdx * 2] = uArr[b];
            extUv[vIdx * 2 + 1] = vArr[b];
          }
        }
      }

      extIndices = [];
      for (let rIdx = 0; rIdx < ringCount - 1; rIdx++) {
        for (let b = 0; b < ringSegments; b++) {
          const bNext = (b + 1) % ringSegments;
          const a = baseV + rIdx * ringSegments + b;
          const c = baseV + rIdx * ringSegments + bNext;
          const d = baseV + (rIdx + 1) * ringSegments + bNext;
          const e = baseV + (rIdx + 1) * ringSegments + b;
          extIndices.push(a, e, c, c, e, d);
        }
      }
    }
  }

  const finalVertCount = newVerts.length + extVertCount;
  const finalPos = new Float32Array(finalVertCount * 3);
  finalPos.set(outPos, 0);
  if (extPos) finalPos.set(extPos, newVerts.length * 3);

  const finalNorm = normAttr ? new Float32Array(finalVertCount * 3) : null;
  if (finalNorm) {
    finalNorm.set(outNorm, 0);
    if (extNorm) finalNorm.set(extNorm, newVerts.length * 3);
  }

  const finalUv = outUv ? new Float32Array(finalVertCount * 2) : null;
  if (finalUv && outUv) {
    finalUv.set(outUv, 0);
    if (extUv) finalUv.set(extUv, newVerts.length * 2);
  }

  if (extIndices.length > 0) {
    const existingGroup = retainedGroups.find((g) => g.materialIndex === extMatIndex);
    if (existingGroup) {
      for (let k = 0; k < extIndices.length; k++) {
        existingGroup.indices.push(extIndices[k]);
      }
    } else {
      retainedGroups.push({ materialIndex: extMatIndex, indices: extIndices });
    }
  }

  const finalTotalIndices = retainedGroups.reduce((acc, g) => acc + g.indices.length, 0);
  const flatIndices = new Uint32Array(finalTotalIndices);
  let writeOff = 0;
  const armGeo = new THREE.BufferGeometry();
  armGeo.setAttribute('position', new THREE.BufferAttribute(finalPos, 3));
  if (finalNorm) {
    armGeo.setAttribute('normal', new THREE.BufferAttribute(finalNorm, 3));
  }
  if (finalUv) {
    armGeo.setAttribute('uv', new THREE.BufferAttribute(finalUv, 2));
    armGeo.setAttribute('uv1', new THREE.BufferAttribute(finalUv, 2));
    armGeo.setAttribute('uv2', new THREE.BufferAttribute(finalUv, 2));
  }
  for (const g of retainedGroups) {
    const start = writeOff;
    for (let k = 0; k < g.indices.length; k++) {
      flatIndices[writeOff++] = g.indices[k];
    }
    armGeo.addGroup(start, g.indices.length, g.materialIndex);
  }
  armGeo.setIndex(new THREE.BufferAttribute(flatIndices, 1));
  if (!finalNorm) {
    armGeo.computeVertexNormals();
  }
  armGeo.computeBoundingBox();
  armGeo.computeBoundingSphere();
  armGeo.userData.sharedVmesh = true;
  armGeo.userData.isExtractedArm = true;
  armGeo.userData.armLength = armLength;
  armGeo.userData.armSide = side;
  armGeo.userData.sleeveRearZ = armGeo.boundingBox ? armGeo.boundingBox.max.z : targetRearZ;
  return armGeo;
}

const glbArmCache = new WeakMap<THREE.Object3D, ExtractedGlbArms>();

/**
 * Extracts ONLY the left & right 3D arms (forearm + cuff + hand) from a normalized custom or optional .glb character.
 * Supports both rigged SkinnedMesh (using forearm/hand bone weights when present) and static GLB meshes
 * (such as oishi.glb, ube.glb, ito.glb) while preserving their authentic PBR materials & textures.
 */
export function extractAgentGlbArmParts(scene: THREE.Object3D): ExtractedGlbArms {
  const cached = glbArmCache.get(scene);
  if (cached) return cached;

  scene.updateMatrixWorld(true);
  const rootInv = scene.matrixWorld.clone().invert();
  const rootBox = new THREE.Box3().setFromObject(scene);
  const rootSize = new THREE.Vector3();
  const rootCenter = new THREE.Vector3();
  rootBox.getSize(rootSize);
  rootBox.getCenter(rootCenter);
  const normScale = rootSize.y > 0.05 ? 1.78 / rootSize.y : 1;

  // Build normalized character-space geometry per mesh and pick the richest valid left/right arm
  const best: {
    left: { part: ExtractedGlbArmPart; verts: number } | null;
    right: { part: ExtractedGlbArmPart; verts: number } | null;
  } = { left: null, right: null };

  const isSideArmBone = (boneName: string, side: 'left' | 'right'): boolean => {
    const n = boneName.toLowerCase();
    const isSide =
      side === 'right'
        ? n.includes('right') || n.endsWith('_r') || n.endsWith('.r') || n.includes('r_')
        : n.includes('left') || n.endsWith('_l') || n.endsWith('.l') || n.includes('l_');
    if (!isSide) return false;
    return (
      n.includes('forearm') ||
      n.includes('lowerarm') ||
      n.includes('wrist') ||
      n.includes('hand') ||
      n.includes('finger') ||
      n.includes('thumb') ||
      n.includes('index') ||
      n.includes('middle') ||
      n.includes('ring') ||
      n.includes('pinky')
    );
  };

  scene.traverse((obj) => {
    if (!(obj instanceof THREE.Mesh) || !obj.geometry) return;
    const srcGeo = obj.geometry;
    const posAttr = srcGeo.getAttribute('position');
    if (!posAttr || posAttr.count < 24) return;

    const toRoot = new THREE.Matrix4().multiplyMatrices(rootInv, obj.matrixWorld);
    const normalMat = new THREE.Matrix3().getNormalMatrix(toRoot);
    const normGeo = new THREE.BufferGeometry();
    const vCount = posAttr.count;
    const normPos = new Float32Array(vCount * 3);
    const v = new THREE.Vector3();
    for (let i = 0; i < vCount; i++) {
      v.fromBufferAttribute(posAttr, i).applyMatrix4(toRoot);
      normPos[i * 3] = (v.x - rootCenter.x) * normScale;
      normPos[i * 3 + 1] = (v.y - rootBox.min.y) * normScale;
      normPos[i * 3 + 2] = (v.z - rootCenter.z) * normScale;
    }
    normGeo.setAttribute('position', new THREE.BufferAttribute(normPos, 3));

    const srcNorm = srcGeo.getAttribute('normal');
    if (srcNorm) {
      const outN = new Float32Array(vCount * 3);
      for (let i = 0; i < vCount; i++) {
        v.fromBufferAttribute(srcNorm, i).applyMatrix3(normalMat).normalize();
        outN[i * 3] = v.x;
        outN[i * 3 + 1] = v.y;
        outN[i * 3 + 2] = v.z;
      }
      normGeo.setAttribute('normal', new THREE.BufferAttribute(outN, 3));
    }
    const srcUv = srcGeo.getAttribute('uv');
    if (srcUv) normGeo.setAttribute('uv', srcUv.clone());
    const srcIdx = srcGeo.getIndex();
    if (srcIdx) normGeo.setIndex(srcIdx.clone());
    for (const g of srcGeo.groups) {
      normGeo.addGroup(g.start, g.count, g.materialIndex ?? 0);
    }

    // Check optional SkinnedMesh forearm/hand bone masks
    let leftMask: Uint8Array | null = null;
    let rightMask: Uint8Array | null = null;
    const skinned = obj as THREE.SkinnedMesh;
    if (skinned.isSkinnedMesh && skinned.skeleton && srcGeo.getAttribute('skinIndex') && srcGeo.getAttribute('skinWeight')) {
      const sIdx = srcGeo.getAttribute('skinIndex');
      const sWgt = srcGeo.getAttribute('skinWeight');
      const bones = skinned.skeleton.bones;
      const lBones = new Set<number>();
      const rBones = new Set<number>();
      for (let b = 0; b < bones.length; b++) {
        if (isSideArmBone(bones[b].name || '', 'left')) lBones.add(b);
        if (isSideArmBone(bones[b].name || '', 'right')) rBones.add(b);
      }
      if (lBones.size > 0) {
        leftMask = new Uint8Array(vCount);
        for (let i = 0; i < vCount; i++) {
          let w = 0;
          if (lBones.has(sIdx.getX(i))) w += sWgt.getX(i);
          if (lBones.has(sIdx.getY(i))) w += sWgt.getY(i);
          if (lBones.has(sIdx.getZ(i))) w += sWgt.getZ(i);
          if (lBones.has(sIdx.getW(i))) w += sWgt.getW(i);
          if (w >= 0.45) leftMask[i] = 1;
        }
      }
      if (rBones.size > 0) {
        rightMask = new Uint8Array(vCount);
        for (let i = 0; i < vCount; i++) {
          let w = 0;
          if (rBones.has(sIdx.getX(i))) w += sWgt.getX(i);
          if (rBones.has(sIdx.getY(i))) w += sWgt.getY(i);
          if (rBones.has(sIdx.getZ(i))) w += sWgt.getZ(i);
          if (rBones.has(sIdx.getW(i))) w += sWgt.getW(i);
          if (w >= 0.45) rightMask[i] = 1;
        }
      }
    }

    const leftGeo =
      (leftMask ? extractNormalizedArmGeometry(normGeo, 'left', { allowedVertexMask: leftMask }) : null) ||
      extractNormalizedArmGeometry(normGeo, 'left');
    const rightGeo =
      (rightMask ? extractNormalizedArmGeometry(normGeo, 'right', { allowedVertexMask: rightMask }) : null) ||
      extractNormalizedArmGeometry(normGeo, 'right');

    const mat = obj.material;
    if (leftGeo) {
      const cnt = leftGeo.getAttribute('position').count;
      if (!best.left || cnt > best.left.verts) {
        best.left = { part: { geometry: leftGeo, material: mat }, verts: cnt };
      }
    }
    if (rightGeo) {
      const cnt = rightGeo.getAttribute('position').count;
      if (!best.right || cnt > best.right.verts) {
        best.right = { part: { geometry: rightGeo, material: mat }, verts: cnt };
      }
    }
    normGeo.dispose();
  });

  const result: ExtractedGlbArms = {
    left: best.left?.part ?? null,
    right: best.right?.part ?? null,
  };
  glbArmCache.set(scene, result);
  return result;
}

