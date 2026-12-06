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

export interface WeaponGlbAsset {
  scene: THREE.Group;
  boundingBox: THREE.Box3;
}

export interface OptionalAgentGlbAsset {
  scene: THREE.Group;
  animations: THREE.AnimationClip[];
  hasSkinnedMesh: boolean;
}

const agentVmeshResolved = new Map<string, VmeshData>();
const agentGlbResolved = new Map<string, OptionalAgentGlbAsset>();
const agentGlbUnavailable = new Set<string>();
const weaponVmeshResolved = new Map<string, THREE.BufferGeometry>();
const weaponGlbResolved = new Map<string, WeaponGlbAsset>();
const weaponGlbUnavailable = new Set<string>();
const stlCache = new Map<string, Promise<THREE.BufferGeometry | null>>();

export function getCachedOptionalAgentGlbSync(agentId: string): OptionalAgentGlbAsset | null {
  const slug = getAgentVmeshSlug(agentId);
  return (
    agentGlbResolved.get(slug) ??
    assetManager.getCachedSync<OptionalAgentGlbAsset>(`agent:opt-glb:${slug}`) ??
    null
  );
}

export function isOptionalAgentGlbKnownUnavailable(agentId: string): boolean {
  return agentGlbUnavailable.has(getAgentVmeshSlug(agentId));
}

export function registerOptionalAgentGlbAsset(
  agentId: string,
  asset: OptionalAgentGlbAsset | null
): void {
  const slug = getAgentVmeshSlug(agentId);
  if (asset) {
    agentGlbUnavailable.delete(slug);
    agentGlbResolved.set(slug, asset);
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

export function getCachedWeaponGlbSync(meshSlug: string): WeaponGlbAsset | null {
  const resolvedSlug = resolveWeaponVmeshSlug(meshSlug);
  return (
    weaponGlbResolved.get(resolvedSlug) ??
    assetManager.getCachedSync<WeaponGlbAsset>(`weapon:glb:${resolvedSlug}`) ??
    null
  );
}

export function isWeaponGlbKnownUnavailable(meshSlug: string): boolean {
  return weaponGlbUnavailable.has(resolveWeaponVmeshSlug(meshSlug));
}

export function registerWeaponGlbAsset(
  meshSlug: string,
  asset: WeaponGlbAsset | null
): void {
  const resolvedSlug = resolveWeaponVmeshSlug(meshSlug);
  if (asset) {
    weaponGlbUnavailable.delete(resolvedSlug);
    weaponGlbResolved.set(resolvedSlug, asset);
  } else {
    weaponGlbResolved.delete(resolvedSlug);
    weaponGlbUnavailable.add(resolvedSlug);
  }
}

export function cloneWeaponGlbScene(asset: WeaponGlbAsset): THREE.Group {
  const cloned = asset.scene.clone(true);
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

/**
 * Probes and loads an optional rigged .glb agent from /models/agents/<slug>.glb.
 * When present (e.g. a rigged SkinnedMesh + AnimationClip GLB), allows CharacterAnimationController
 * to drive skeletal/mixer animation in Tier 1/2 priority. When absent, negative-caches safely and
 * returns null so the caller seamlessly uses the standard .vmesh pipeline.
 */
export function loadOptionalAgentGlb(
  agentId: string,
  priority: AssetPriority = AssetPriority.HIGH,
  signal?: AbortSignal
): Promise<OptionalAgentGlbAsset | null> {
  if (typeof window === 'undefined') return Promise.resolve(null);
  const slug = getAgentVmeshSlug(agentId);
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

        const wrapper = new THREE.Group();
        const rawScene = gltf.scene;
        rawScene.updateMatrixWorld(true);
        const box = new THREE.Box3().setFromObject(rawScene);
        const size = new THREE.Vector3();
        box.getSize(size);
        const scale = size.y > 0.05 ? 1.75 / size.y : 1.0;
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
              if (m instanceof THREE.MeshStandardMaterial) {
                m.side = THREE.DoubleSide;
                m.envMapIntensity = 0.86;
                if (m.map) {
                  m.map.colorSpace = THREE.SRGBColorSpace;
                  m.map.userData.sharedCache = true;
                  m.map.needsUpdate = true;
                }
                if (m.emissiveMap) {
                  m.emissiveMap.colorSpace = THREE.SRGBColorSpace;
                  m.emissiveMap.userData.sharedCache = true;
                  m.emissiveMap.needsUpdate = true;
                }
              }
            }
          }
        });

        wrapper.add(rawScene);
        const asset: OptionalAgentGlbAsset = {
          scene: wrapper,
          animations: gltf.animations || [],
          hasSkinnedMesh,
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

/**
 * Loads optional custom GLB weapon asset from /models/weapons/<slug>.glb.
 * Safely ignores missing assets (including Vite SPA HTML fallbacks) via negative caching
 * and GLB binary magic header check ('glTF').
 */
export function loadWeaponGlb(
  meshSlug: string,
  priority: AssetPriority = AssetPriority.HIGH,
  signal?: AbortSignal
): Promise<WeaponGlbAsset | null> {
  if (typeof window === 'undefined') return Promise.resolve(null);
  const resolvedSlug = resolveWeaponVmeshSlug(meshSlug);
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
        gltf.scene.traverse((obj) => {
          if (obj instanceof THREE.Mesh && obj.geometry) {
            obj.geometry.userData.sharedVmesh = true;
          }
        });
        const boundingBox = new THREE.Box3().setFromObject(gltf.scene);
        const asset: WeaponGlbAsset = { scene: gltf.scene, boundingBox };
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
