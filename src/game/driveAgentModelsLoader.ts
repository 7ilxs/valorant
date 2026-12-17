import * as THREE from 'three';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';
import { AgentId } from './types';
import { AGENT_IDS } from './agentsData';
import { getDriveAccessToken, googleSignInForDrive } from './driveTerrainLoader';
import { optimizeTextureInPlace } from './textureOptimizer';
import { recordStaticOptimizationMetrics } from './staticMeshOptimizer';

export const DRIVE_CUSTOM_MODELS_FOLDER_ID = '1EF7NxU5cV86oSHhLKCf3OMxJ7TSjxZNt';
export const DRIVE_CUSTOM_MODELS_FOLDER_URL =
  'https://drive.google.com/drive/folders/1EF7NxU5cV86oSHhLKCf3OMxJ7TSjxZNt?usp=sharing';

export type DriveTextureRole = 'face' | 'eye' | 'hair' | 'body' | 'normal' | 'other';

export interface DriveImageAsset {
  fileId: string;
  name: string;
  parentFolderId: string;
  parentFolderName: string;
  mimeType: string;
  objectUrl: string;
  role: DriveTextureRole;
  matchedAgentId: AgentId | null;
}

export interface DriveCustomModelEntry {
  fileId: string;
  name: string;
  displayName: string;
  ext: string;
  parentFolderId: string;
  parentFolderName: string;
  sizeBytes?: number;
  templateGroup: THREE.Group;
  animations: THREE.AnimationClip[];
  hasSkinnedMesh: boolean;
  triangleCount: number;
  appliedFaceImageId: string | null;
  appliedBodyImageId: string | null;
  matchedAgentId: AgentId | null;
  flipY: boolean;
}

interface RawDriveFile {
  id: string;
  name: string;
  mimeType: string;
  size?: string;
  parents?: string[];
}

const MODEL_EXTS = new Set(['glb', 'gltf', 'fbx', 'obj', 'dae', 'stl', 'vrm']);
const IMAGE_EXTS = new Set(['png', 'jpg', 'jpeg', 'webp']);

// Runtime registries for imported Google Drive 3D models & repaired face textures
const loadedDriveModels: DriveCustomModelEntry[] = [];
const loadedDriveImages: DriveImageAsset[] = [];
const agentModelOverrides = new Map<AgentId, string>(); // agentId -> driveModel.fileId
const agentFaceOverrides = new Map<AgentId, string>(); // agentId -> image.objectUrl

function notifyDriveModelsChanged() {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('val-drive-models-updated'));
  }
}

export function getLoadedDriveModels(): DriveCustomModelEntry[] {
  return loadedDriveModels;
}

export function getLoadedDriveImages(): DriveImageAsset[] {
  return loadedDriveImages;
}

export function getAgentDriveModelOverride(agentId: AgentId): DriveCustomModelEntry | null {
  const fileId = agentModelOverrides.get(agentId);
  if (!fileId) return null;
  return loadedDriveModels.find((m) => m.fileId === fileId) || null;
}

export function setAgentDriveModelOverride(agentId: AgentId, fileId: string | null) {
  if (!fileId) {
    agentModelOverrides.delete(agentId);
  } else {
    agentModelOverrides.set(agentId, fileId);
  }
  notifyDriveModelsChanged();
}

export function getAgentFaceTextureOverride(agentId: AgentId): string | null {
  return agentFaceOverrides.get(agentId) || null;
}

export function setAgentFaceTextureOverride(agentId: AgentId, objectUrl: string | null) {
  if (!objectUrl) {
    agentFaceOverrides.delete(agentId);
  } else {
    agentFaceOverrides.set(agentId, objectUrl);
  }
  notifyDriveModelsChanged();
}

function getFileExt(name: string): string {
  const parts = name.toLowerCase().split('.');
  return parts.length > 1 ? parts[parts.length - 1] : '';
}

function stripExt(name: string): string {
  return name.replace(/\.[^.]+$/, '');
}

function inferAgentIdFromName(name: string, folderName: string): AgentId | null {
  const combined = `${folderName} ${name}`.toLowerCase().replace(/[^a-z0-9]/g, '');
  // Match longer IDs first to avoid partial collisions
  const sorted = [...AGENT_IDS].sort((a, b) => b.length - a.length);
  for (const id of sorted) {
    if (combined.includes(id)) return id;
  }
  if (combined.includes('kayo') || combined.includes('grenadier')) return 'kayo';
  if (combined.includes('wushu')) return 'jett';
  if (combined.includes('hunter')) return 'sova';
  if (combined.includes('thorne')) return 'sage';
  if (combined.includes('wraith')) return 'omen';
  if (combined.includes('vampire')) return 'reyna';
  if (combined.includes('clay')) return 'raze';
  if (combined.includes('sarge')) return 'brimstone';
  if (combined.includes('gumshoe')) return 'cypher';
  if (combined.includes('pandemic')) return 'viper';
  if (combined.includes('guide')) return 'skye';
  if (combined.includes('stealth')) return 'yoru';
  return null;
}

function classifyImageRole(name: string): DriveTextureRole {
  const n = name.toLowerCase();
  if (n.includes('_nm') || n.includes('normal') || n.includes('bump')) return 'normal';
  if (n.includes('eye') || n.includes('iris') || n.includes('cornea') || n.includes('目')) {
    return 'eye';
  }
  if (n.includes('hair') || n.includes('髪')) return 'hair';
  if (
    n.includes('face') ||
    n.includes('head') ||
    n.includes('kao') ||
    n.includes('skin') ||
    n.includes('portrait') ||
    n.includes('顔')
  ) {
    return 'face';
  }
  if (
    n.includes('body') ||
    n.includes('_df') ||
    n.includes('diffuse') ||
    n.includes('albedo') ||
    n.includes('basecolor') ||
    n.includes('color') ||
    n.includes('tex')
  ) {
    return 'body';
  }
  return 'other';
}

const driveUrlTextureCache = new Map<string, THREE.Texture>();

function makeTextureFromUrl(url: string, isSrgb: boolean, flipY: boolean): THREE.Texture {
  const cacheKey = `${url}|${isSrgb ? 'srgb' : 'lin'}|${flipY ? 1 : 0}`;
  const cached = driveUrlTextureCache.get(cacheKey);
  if (cached) return cached;

  const tex = new THREE.Texture();
  tex.name = url;
  tex.colorSpace = isSrgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.flipY = flipY;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 4;
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.userData.sharedCache = true;
  driveUrlTextureCache.set(cacheKey, tex);

  const img = new Image();
  img.crossOrigin = 'anonymous';
  img.onload = () => {
    tex.image = img;
    optimizeTextureInPlace(tex, {
      role: isSrgb ? 'char_body' : 'char_data',
      nameOrUrl: url,
      isColorTexture: isSrgb,
      maxAnisotropy: 4,
    });
  };
  img.src = url;
  return tex;
}

async function listFolderRecursive(
  folderId: string,
  folderName: string,
  accessToken: string,
  depth = 0
): Promise<Array<RawDriveFile & { parentFolderId: string; parentFolderName: string }>> {
  if (depth > 3) return [];
  const q = encodeURIComponent(`'${folderId}' in parents and trashed = false`);
  const fields = encodeURIComponent('files(id,name,mimeType,size,parents)');
  const url = `https://www.googleapis.com/drive/v3/files?q=${q}&fields=${fields}&pageSize=100&supportsAllDrives=true&includeItemsFromAllDrives=true`;
  const res = await fetch(url, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  if (!res.ok) {
    throw new Error(`Google Drive フォルダの読み込みに失敗しました (HTTP ${res.status})`);
  }
  const data = (await res.json()) as { files?: RawDriveFile[] };
  const items = data.files || [];

  const collected: Array<RawDriveFile & { parentFolderId: string; parentFolderName: string }> = [];
  for (const item of items) {
    if (item.mimeType === 'application/vnd.google-apps.folder') {
      const sub = await listFolderRecursive(item.id, item.name, accessToken, depth + 1);
      collected.push(...sub);
    } else {
      collected.push({
        ...item,
        parentFolderId: folderId,
        parentFolderName: folderName,
      });
    }
  }
  return collected;
}

async function downloadDriveBinary(fileId: string, accessToken: string): Promise<ArrayBuffer> {
  const url = `https://www.googleapis.com/drive/v3/files/${fileId}?alt=media&supportsAllDrives=true`;
  const res = await fetch(url, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  if (!res.ok) {
    throw new Error(`ファイルのダウンロードに失敗しました (${fileId}: HTTP ${res.status})`);
  }
  return res.arrayBuffer();
}

function normalizeCharacterGroup(rawObj: THREE.Object3D): {
  group: THREE.Group;
  triangleCount: number;
  hasSkinnedMesh: boolean;
} {
  const wrapper = new THREE.Group();
  rawObj.updateMatrixWorld(true);

  const box = new THREE.Box3().setFromObject(rawObj);
  const size = new THREE.Vector3();
  const center = new THREE.Vector3();
  box.getSize(size);
  box.getCenter(center);

  const maxDim = Math.max(size.y, size.x, size.z, 0.001);
  // If Y height is tiny compared to Z (Z-up export), rotate -90 deg around X
  if (size.z > size.y * 1.4 && size.z > size.x * 1.2) {
    rawObj.rotation.x = -Math.PI / 2;
    rawObj.updateMatrixWorld(true);
    box.setFromObject(rawObj);
    box.getSize(size);
    box.getCenter(center);
  }

  const height = Math.max(size.y, maxDim * 0.5, 0.01);
  const scale = 1.78 / height;
  rawObj.scale.multiplyScalar(scale);
  rawObj.updateMatrixWorld(true);

  box.setFromObject(rawObj);
  box.getCenter(center);
  rawObj.position.x -= center.x;
  rawObj.position.z -= center.z;
  rawObj.position.y -= box.min.y;
  // Standard Three.js in-match forward faces -Z
  rawObj.rotation.y += Math.PI;
  rawObj.updateMatrixWorld(true);

  let triangleCount = 0;
  let hasSkinnedMesh = false;
  // Shared material cache per model prevents redundant material clones & duplicate shader programs
  const upgradedMatCache = new Map<THREE.Material, THREE.MeshStandardMaterial>();
  let sharedFallbackMat: THREE.MeshStandardMaterial | null = null;

  const upgradeMat = (m: THREE.Material): THREE.MeshStandardMaterial => {
    const cached = upgradedMatCache.get(m);
    if (cached) {
      recordStaticOptimizationMetrics({ dedupedMaterialsCount: 1 });
      return cached;
    }
    const std =
      m instanceof THREE.MeshStandardMaterial
        ? m.clone()
        : new THREE.MeshStandardMaterial({
            name: m.name,
            color: 0xffffff,
            map: (m as THREE.MeshBasicMaterial).map || null,
          });
    std.side = THREE.DoubleSide;
    std.color.setHex(0xffffff);
    std.userData.isCharacterMaterial = true;
    const matHint = std.name || m.name || '';
    if (std.map) {
      optimizeTextureInPlace(std.map, {
        role: 'char_body',
        nameOrUrl: `${matHint} ${std.map.name || ''}`,
        isColorTexture: true,
        maxAnisotropy: 4,
      });
    }
    if (std.emissiveMap) {
      optimizeTextureInPlace(std.emissiveMap, {
        role: 'char_body',
        nameOrUrl: `${matHint} ${std.emissiveMap.name || ''}`,
        isColorTexture: true,
        maxAnisotropy: 4,
      });
    }
    for (const dm of [std.normalMap, std.roughnessMap, std.metalnessMap, std.aoMap]) {
      if (dm) {
        optimizeTextureInPlace(dm, {
          role: 'char_data',
          nameOrUrl: `${matHint} ${dm.name || ''} normal`,
          isColorTexture: false,
          maxAnisotropy: 4,
        });
      }
    }
    if (!std.roughnessMap) {
      std.roughness = Math.max(0.55, Math.min(0.92, std.roughness || 0.78));
    }
    if (!std.metalnessMap) {
      std.metalness = Math.min(0.25, std.metalness || 0.05);
    }
    std.envMapIntensity = 0.56;
    std.needsUpdate = true;
    upgradedMatCache.set(m, std);
    return std;
  };

  rawObj.traverse((child) => {
    if (child instanceof THREE.Mesh) {
      if ((child as THREE.SkinnedMesh).isSkinnedMesh) {
        hasSkinnedMesh = true;
      }
      child.castShadow = true;
      child.receiveShadow = true;
      const geo = child.geometry;
      if (geo) {
        if (!geo.attributes.normal) {
          geo.computeVertexNormals();
        }
        triangleCount += geo.index
          ? Math.floor(geo.index.count / 3)
          : Math.floor((geo.attributes.position?.count || 0) / 3);
      }

      if (Array.isArray(child.material)) {
        child.material = child.material.map(upgradeMat);
      } else if (child.material) {
        child.material = upgradeMat(child.material);
      } else {
        if (!sharedFallbackMat) {
          sharedFallbackMat = new THREE.MeshStandardMaterial({
            color: 0xe2e8f0,
            roughness: 0.78,
            metalness: 0.05,
            side: THREE.DoubleSide,
            envMapIntensity: 0.34,
          });
          sharedFallbackMat.userData.isCharacterMaterial = true;
        }
        child.material = sharedFallbackMat;
      }
    }
  });

  wrapper.add(rawObj);
  return { group: wrapper, triangleCount, hasSkinnedMesh };
}

/**
 * Applies a face / body / hair / eye texture from Google Drive directly onto matching materials
 * of a loaded 3D model, repairing missing or unloaded face textures.
 */
export function applyTexturesToDriveModel(
  model: DriveCustomModelEntry,
  faceImage: DriveImageAsset | null,
  bodyImage: DriveImageAsset | null,
  hairImage: DriveImageAsset | null = null,
  eyeImage: DriveImageAsset | null = null
) {
  const faceTex = faceImage ? makeTextureFromUrl(faceImage.objectUrl, true, model.flipY) : null;
  const bodyTex = bodyImage ? makeTextureFromUrl(bodyImage.objectUrl, true, model.flipY) : null;
  const hairTex = hairImage ? makeTextureFromUrl(hairImage.objectUrl, true, model.flipY) : null;
  const eyeTex = eyeImage ? makeTextureFromUrl(eyeImage.objectUrl, true, model.flipY) : null;

  let matchedFaceMaterial = false;
  const allStdMats: Array<{ mat: THREE.MeshStandardMaterial; meshName: string }> = [];

  model.templateGroup.traverse((child) => {
    if (!(child instanceof THREE.Mesh)) return;
    const mats = Array.isArray(child.material) ? child.material : [child.material];
    for (const m of mats) {
      if (!(m instanceof THREE.MeshStandardMaterial)) continue;
      allStdMats.push({ mat: m, meshName: child.name || '' });
      const key = `${m.name || ''} ${child.name || ''}`.toLowerCase();

      if (
        faceTex &&
        (key.includes('face') ||
          key.includes('head') ||
          key.includes('kao') ||
          key.includes('skin') ||
          key.includes('顔'))
      ) {
        m.map = faceTex;
        m.color.setHex(0xffffff);
        m.roughness = 0.74;
        m.metalness = 0.02;
        m.needsUpdate = true;
        matchedFaceMaterial = true;
      } else if (eyeTex && (key.includes('eye') || key.includes('iris') || key.includes('目'))) {
        m.map = eyeTex;
        m.color.setHex(0xffffff);
        m.roughness = 0.28;
        m.metalness = 0.02;
        m.needsUpdate = true;
      } else if (hairTex && (key.includes('hair') || key.includes('髪'))) {
        m.map = hairTex;
        m.color.setHex(0xffffff);
        m.roughness = 0.8;
        m.metalness = 0.02;
        m.needsUpdate = true;
      } else if (bodyTex && !m.map) {
        m.map = bodyTex;
        m.color.setHex(0xffffff);
        m.needsUpdate = true;
      }
    }
  });

  // If no material was explicitly named "face"/"head", bind faceTex to any untextured material or upper head mesh
  if (faceTex && !matchedFaceMaterial) {
    let applied = false;
    for (const { mat } of allStdMats) {
      if (!mat.map) {
        mat.map = faceTex;
        mat.color.setHex(0xffffff);
        mat.needsUpdate = true;
        applied = true;
      }
    }
    if (!applied && allStdMats.length > 0) {
      // Fall back to applying faceTex onto the primary material when the model is single-atlas
      allStdMats[0].mat.map = faceTex;
      allStdMats[0].mat.color.setHex(0xffffff);
      allStdMats[0].mat.needsUpdate = true;
    }
  }

  model.appliedFaceImageId = faceImage?.fileId ?? null;
  model.appliedBodyImageId = bodyImage?.fileId ?? null;
  notifyDriveModelsChanged();
}

async function parseModelBuffer(
  buffer: ArrayBuffer,
  ext: string
): Promise<{ object: THREE.Object3D; flipY: boolean; animations: THREE.AnimationClip[] }> {
  if (ext === 'glb' || ext === 'gltf' || ext === 'vrm') {
    const { createConfiguredGltfLoaderAsync } = await import('./gltfLoaderFactory');
    const { loader, dispose: disposeLoader } = await createConfiguredGltfLoaderAsync();
    try {
      const gltf = await loader.parseAsync(buffer, '');
      return { object: gltf.scene, flipY: false, animations: gltf.animations ?? [] };
    } finally {
      disposeLoader();
    }
  }
  if (ext === 'fbx') {
    const { FBXLoader } = await import('three/addons/loaders/FBXLoader.js');
    const loader = new FBXLoader();
    const group = loader.parse(buffer, '');
    const clips = Array.isArray((group as THREE.Group & { animations?: THREE.AnimationClip[] }).animations)
      ? ((group as THREE.Group & { animations?: THREE.AnimationClip[] }).animations ?? [])
      : [];
    return { object: group, flipY: true, animations: clips };
  }
  if (ext === 'obj') {
    const { OBJLoader } = await import('three/addons/loaders/OBJLoader.js');
    const loader = new OBJLoader();
    const text = new TextDecoder('utf-8').decode(buffer);
    const group = loader.parse(text);
    return { object: group, flipY: true, animations: [] };
  }
  if (ext === 'dae') {
    const { ColladaLoader } = await import('three/addons/loaders/ColladaLoader.js');
    const loader = new ColladaLoader();
    const text = new TextDecoder('utf-8').decode(buffer);
    const collada = loader.parse(text, '');
    if (!collada?.scene) {
      throw new Error('Collada (.dae) シーンの解析に失敗しました');
    }
    const clips = Array.isArray(
      (collada.scene as THREE.Object3D & { animations?: THREE.AnimationClip[] }).animations
    )
      ? ((collada.scene as THREE.Object3D & { animations?: THREE.AnimationClip[] }).animations ?? [])
      : [];
    return { object: collada.scene, flipY: true, animations: clips };
  }
  if (ext === 'stl') {
    const { STLLoader } = await import('three/addons/loaders/STLLoader.js');
    const loader = new STLLoader();
    const geo = loader.parse(buffer);
    const mesh = new THREE.Mesh(
      geo,
      new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.72, metalness: 0.08 })
    );
    return { object: mesh, flipY: true, animations: [] };
  }
  throw new Error(`未対応の3Dモデル形式です: .${ext}`);
}

export interface DriveCustomModelsSyncResult {
  modelsCount: number;
  imagesCount: number;
  autoRepairedFaces: number;
  folderUrl: string;
}

/**
 * Signs in with Google Drive (reusing the configured drive.readonly OAuth) if needed,
 * loads the 3D models and image textures from folder 1EF7NxU5cV86oSHhLKCf3OMxJ7TSjxZNt,
 * and automatically repairs missing/broken face textures from the images inside the folder.
 */
export async function syncCustomModelsFromDriveFolder(
  folderId: string = DRIVE_CUSTOM_MODELS_FOLDER_ID,
  onProgress?: (msg: string) => void
): Promise<DriveCustomModelsSyncResult> {
  let token = getDriveAccessToken();
  if (!token) {
    onProgress?.('Google Drive にサインイン中...');
    const authRes = await googleSignInForDrive();
    if (!authRes?.accessToken) {
      throw new Error('Google Drive の認証がキャンセルされました');
    }
    token = authRes.accessToken;
  }

  onProgress?.('Google Drive フォルダ内の3Dモデルと画像をスキャン中...');
  const rawFiles = await listFolderRecursive(folderId, 'Custom 3D Models', token);

  const modelFiles = rawFiles.filter((f) => MODEL_EXTS.has(getFileExt(f.name)));
  const imageFiles = rawFiles.filter(
    (f) => IMAGE_EXTS.has(getFileExt(f.name)) || f.mimeType.startsWith('image/')
  );

  // Revoke previous ObjectURLs cleanly
  for (const prev of loadedDriveImages) {
    try {
      URL.revokeObjectURL(prev.objectUrl);
    } catch {
      // ignore
    }
  }
  loadedDriveImages.length = 0;
  loadedDriveModels.length = 0;

  // 1. Download all images via authenticated Drive API so images never fail to load
  let imgIdx = 0;
  for (const f of imageFiles) {
    imgIdx++;
    onProgress?.(`画像テクスチャを読み込み中 (${imgIdx}/${imageFiles.length}): ${f.name}`);
    try {
      const buf = await downloadDriveBinary(f.id, token);
      const blob = new Blob([buf], { type: f.mimeType || 'image/png' });
      const objectUrl = URL.createObjectURL(blob);
      const role = classifyImageRole(f.name);
      const matchedAgentId = inferAgentIdFromName(f.name, f.parentFolderName);
      loadedDriveImages.push({
        fileId: f.id,
        name: f.name,
        parentFolderId: f.parentFolderId,
        parentFolderName: f.parentFolderName,
        mimeType: f.mimeType || 'image/png',
        objectUrl,
        role,
        matchedAgentId,
      });

      // Automatically apply matched face images to existing VALORANT agents if explicitly named
      if (matchedAgentId && (role === 'face' || role === 'other')) {
        agentFaceOverrides.set(matchedAgentId, objectUrl);
      }
    } catch (err) {
      console.warn('[driveAgentModels] image load skipped:', f.name, err);
    }
  }

  // 2. Download & parse the 3D models (up to 6, prioritizing the 3 models in the folder)
  let autoRepairedFaces = 0;
  let mIdx = 0;
  const targets = modelFiles.slice(0, 6);
  for (const mf of targets) {
    mIdx++;
    const ext = getFileExt(mf.name);
    onProgress?.(`3Dモデルを構築中 (${mIdx}/${targets.length}): ${mf.name}`);
    try {
      const buf = await downloadDriveBinary(mf.id, token);
      const parsed = await parseModelBuffer(buf, ext);
      const { group, triangleCount, hasSkinnedMesh } = normalizeCharacterGroup(parsed.object);
      const matchedAgentId = inferAgentIdFromName(mf.name, mf.parentFolderName);
      const entry: DriveCustomModelEntry = {
        fileId: mf.id,
        name: mf.name,
        displayName: stripExt(mf.name),
        ext,
        parentFolderId: mf.parentFolderId,
        parentFolderName: mf.parentFolderName,
        sizeBytes: mf.size ? Number(mf.size) : undefined,
        templateGroup: group,
        animations: parsed.animations,
        hasSkinnedMesh,
        triangleCount,
        appliedFaceImageId: null,
        appliedBodyImageId: null,
        matchedAgentId,
        flipY: parsed.flipY,
      };

      // Pick best matching face/body/hair/eye textures from the same subfolder or matching stem
      const stem = stripExt(mf.name).toLowerCase().replace(/[^a-z0-9]/g, '');
      const sameFolderImgs = loadedDriveImages.filter(
        (im) => im.parentFolderId === mf.parentFolderId
      );
      const stemMatchedImgs = loadedDriveImages.filter((im) => {
        const imKey = `${im.parentFolderName} ${im.name}`.toLowerCase().replace(/[^a-z0-9]/g, '');
        return stem.length >= 3 && imKey.includes(stem);
      });
      const pool =
        stemMatchedImgs.length > 0
          ? stemMatchedImgs
          : sameFolderImgs.length > 0
            ? sameFolderImgs
            : loadedDriveImages;

      const faceImg =
        pool.find((im) => im.role === 'face') ||
        pool.find((im) => im.role === 'other') ||
        pool[0] ||
        null;
      const bodyImg =
        pool.find((im) => im.role === 'body') ||
        pool.find((im) => im !== faceImg && im.role === 'other') ||
        null;
      const hairImg = pool.find((im) => im.role === 'hair') || null;
      const eyeImg = pool.find((im) => im.role === 'eye') || null;

      if (faceImg || bodyImg || hairImg || eyeImg) {
        applyTexturesToDriveModel(entry, faceImg, bodyImg, hairImg, eyeImg);
        if (faceImg) autoRepairedFaces++;
      }

      loadedDriveModels.push(entry);

      // Auto-bind to matching VALORANT agent if the filename matches an agent ID
      if (matchedAgentId) {
        agentModelOverrides.set(matchedAgentId, entry.fileId);
      }
    } catch (err) {
      console.warn('[driveAgentModels] model load failed:', mf.name, err);
    }
  }

  notifyDriveModelsChanged();
  return {
    modelsCount: loadedDriveModels.length,
    imagesCount: loadedDriveImages.length,
    autoRepairedFaces,
    folderUrl: DRIVE_CUSTOM_MODELS_FOLDER_URL,
  };
}

/**
 * Clones a loaded Drive 3D model template cleanly for either ModelPreview3D or in-match rendering
 */
export function cloneDriveModelForScene(entry: DriveCustomModelEntry): THREE.Group {
  const clone = (
    entry.hasSkinnedMesh ? SkeletonUtils.clone(entry.templateGroup) : entry.templateGroup.clone(true)
  ) as THREE.Group;
  clone.traverse((child) => {
    if (child instanceof THREE.Mesh) {
      child.castShadow = true;
      child.receiveShadow = true;
    }
  });
  return clone;
}
