import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { describe, it } from 'node:test';
import * as THREE from 'three';
import { createConfiguredGltfLoaderAsync } from '../src/game/gltfLoaderFactory';
import {
  canConvertMatteStaticToLambert,
  checkStaticMeshMergeEligibility,
  freezeStaticMapSubtree,
  getGeometryAttributeSignature,
  getStaticOptimizationMetrics,
  mergeGuardedStaticMeshes,
  optimizeStaticMapMaterials,
  resetStaticOptimizationMetricsForTest,
} from '../src/game/staticMeshOptimizer';
import {
  computeDownscaledDimensions,
  getTextureOptimizerMetrics,
  optimizeTextureInPlace,
  resetTextureOptimizerMetricsForTest,
  resolveTextureResolutionCap,
} from '../src/game/textureOptimizer';

const MAP_GLBS = [
  'public/models/maps/drive_abyss.glb',
  'public/models/maps/drive_ascent.glb',
  'public/models/maps/drive_bind.glb',
  'public/models/maps/drive_breeze.glb',
  'public/models/maps/drive_fracture.glb',
  'public/models/maps/drive_haven.glb',
  'public/models/maps/drive_icebox.glb',
  'public/models/maps/drive_lotus.glb',
  'public/models/maps/drive_pearl.glb',
  'public/models/maps/drive_split.glb',
  'public/models/maps/drive_sunset.glb',
] as const;

const AGENT_GLBS = [
  'public/models/agents/ube.glb',
  'public/models/agents/ito.glb',
  'public/models/agents/oishi.glb',
] as const;

describe('Unified GLTF Loader Factory', () => {
  it('configures both DRACOLoader and MeshoptDecoder and disposes cleanly', async () => {
    const bundle = await createConfiguredGltfLoaderAsync();
    assert.ok(bundle.loader, 'GLTFLoader instance must be created');
    assert.ok(bundle.draco, 'DRACOLoader instance must be created');
    assert.equal(
      (bundle.loader as unknown as { dracoLoader?: unknown }).dracoLoader,
      bundle.draco,
      'DRACOLoader must be registered on GLTFLoader'
    );
    assert.ok(
      (bundle.loader as unknown as { meshoptDecoder?: unknown }).meshoptDecoder,
      'MeshoptDecoder must be registered on GLTFLoader'
    );
    bundle.dispose();
  });
});

describe('Texture Optimizer Resolution Caps & ColorSpace Guards', () => {
  it('enforces exact role-based resolution caps without upscaling', () => {
    assert.equal(resolveTextureResolutionCap('weapon_albedo'), 1024);
    assert.equal(resolveTextureResolutionCap('weapon_data'), 512);
    assert.equal(resolveTextureResolutionCap('char_face'), 1024);
    assert.equal(resolveTextureResolutionCap('char_body'), 1024);
    assert.equal(resolveTextureResolutionCap('char_data'), 512);
    assert.equal(resolveTextureResolutionCap('map'), 512);

    assert.deepEqual(computeDownscaledDimensions(2048, 1024, 1024), {
      width: 1024,
      height: 512,
      downscaled: true,
    });
    assert.deepEqual(computeDownscaledDimensions(512, 512, 1024), {
      width: 512,
      height: 512,
      downscaled: false,
    });
    assert.deepEqual(computeDownscaledDimensions(1024, 1024, 512), {
      width: 512,
      height: 512,
      downscaled: true,
    });
  });

  it('caps anisotropy <= 4 and preserves NoColorSpace on non-color data maps', () => {
    resetTextureOptimizerMetricsForTest();

    const albedo = new THREE.DataTexture(new Uint8Array(4 * 4 * 4), 4, 4);
    albedo.colorSpace = THREE.NoColorSpace;
    optimizeTextureInPlace(albedo, {
      role: 'weapon_albedo',
      isColorTexture: true,
      maxAnisotropy: 16,
    });
    assert.equal(albedo.colorSpace, THREE.SRGBColorSpace);
    assert.ok(albedo.anisotropy <= 4, `Expected anisotropy <= 4, got ${albedo.anisotropy}`);

    const normalMap = new THREE.DataTexture(new Uint8Array(4 * 4 * 4), 4, 4);
    normalMap.colorSpace = THREE.SRGBColorSpace;
    optimizeTextureInPlace(normalMap, {
      role: 'weapon_data',
      isColorTexture: false,
      maxAnisotropy: 16,
    });
    assert.equal(normalMap.colorSpace, THREE.NoColorSpace);
    assert.ok(normalMap.anisotropy <= 4);

    const metrics = getTextureOptimizerMetrics();
    assert.equal(metrics.downscaledCount, 0);
    albedo.dispose();
    normalMap.dispose();
  });
});

describe('Guarded Static Mesh Merging, Material Optimization & Matrix Freezing', () => {
  it('merges eligible static meshes within the same chunk and rejects mirrored, skinned, morph, and dynamic meshes', () => {
    resetStaticOptimizationMetricsForTest();

    const root = new THREE.Group();
    const sharedMat = new THREE.MeshStandardMaterial({ color: 0x8899aa, roughness: 0.9, metalness: 0.0 });

    const m1 = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), sharedMat);
    m1.position.set(1, 0, 1);
    const m2 = new THREE.Mesh(new THREE.BoxGeometry(1, 2, 1), sharedMat);
    m2.position.set(4, 0, 2);

    // Negative determinant (mirrored scale) must NEVER be merged (would invert winding)
    const mirrored = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), sharedMat);
    mirrored.position.set(2, 0, 2);
    mirrored.scale.set(-1, 1, 1);

    // Dynamic buy barrier must NEVER be merged
    const barrier = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), sharedMat);
    barrier.position.set(3, 0, 2);
    barrier.userData.isBuyBarrier = true;

    // Non-indexed geometry has a different attribute signature from indexed BoxGeometry
    const nonIndexed = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1).toNonIndexed(), sharedMat);
    nonIndexed.position.set(5, 0, 2);

    // Morph target mesh must NEVER be merged
    const morphGeo = new THREE.BoxGeometry(1, 1, 1);
    morphGeo.morphAttributes.position = [morphGeo.getAttribute('position').clone()];
    const morphMesh = new THREE.Mesh(morphGeo, sharedMat);
    morphMesh.position.set(6, 0, 2);

    root.add(m1, m2, mirrored, barrier, nonIndexed, morphMesh);
    root.updateMatrixWorld(true);

    assert.equal(checkStaticMeshMergeEligibility(m1, root).eligible, true);
    assert.equal(checkStaticMeshMergeEligibility(mirrored, root).eligible, false);
    assert.equal(checkStaticMeshMergeEligibility(barrier, root).eligible, false);
    assert.equal(checkStaticMeshMergeEligibility(morphMesh, root).eligible, false);
    assert.notEqual(
      getGeometryAttributeSignature(m1.geometry),
      getGeometryAttributeSignature(nonIndexed.geometry)
    );

    const result = mergeGuardedStaticMeshes(root, { chunkSize: 24 });
    assert.equal(result.mergedOutputMeshes, 1, 'm1 and m2 must merge into 1 static batch');
    assert.equal(result.drawCallsSaved, 1, 'Merging 2 meshes saves 1 draw call');
    assert.equal(result.skippedMirroredMeshes, 1, 'Mirrored mesh must be counted as skipped');
    assert.equal(mirrored.parent, root, 'Mirrored mesh must stay untouched');
    assert.equal(barrier.parent, root, 'Buy barrier must stay untouched');
    assert.equal(morphMesh.parent, root, 'Morph mesh must stay untouched');
    assert.equal(nonIndexed.parent, root, 'Non-indexed mesh must not merge into indexed batch');

    const metrics = getStaticOptimizationMetrics();
    assert.equal(metrics.drawCallsSaved, 1);
  });

  it('converts ONLY matte non-metallic albedo-only static MeshStandardMaterial to MeshLambertMaterial and guards PBR/metal/gloss/character materials', () => {
    const matteSolid = new THREE.MeshStandardMaterial({
      color: 0xccbbaa,
      roughness: 0.88,
      metalness: 0.0,
      side: THREE.DoubleSide,
    });
    const metalMat = new THREE.MeshStandardMaterial({
      color: 0x99aabb,
      roughness: 0.85,
      metalness: 0.35,
    });
    const glossyMat = new THREE.MeshStandardMaterial({
      color: 0xdddddd,
      roughness: 0.35,
      metalness: 0.0,
    });
    const normalMappedMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.9,
      metalness: 0.0,
      normalMap: new THREE.DataTexture(new Uint8Array(16), 2, 2),
    });
    const charMat = new THREE.MeshStandardMaterial({
      color: 0xffddcc,
      roughness: 0.9,
      metalness: 0.0,
    });
    charMat.userData.isCharacterMaterial = true;

    assert.equal(canConvertMatteStaticToLambert(matteSolid), true);
    assert.equal(canConvertMatteStaticToLambert(metalMat), false);
    assert.equal(canConvertMatteStaticToLambert(glossyMat), false);
    assert.equal(canConvertMatteStaticToLambert(normalMappedMat), false);
    assert.equal(canConvertMatteStaticToLambert(charMat), false);

    const group = new THREE.Group();
    const mMatte = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), matteSolid);
    const mMetal = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), metalMat);
    const mNorm = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), normalMappedMat);
    const mChar = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), charMat);
    group.add(mMatte, mMetal, mNorm, mChar);

    const summary = optimizeStaticMapMaterials(group);
    assert.equal(summary.convertedCount, 1);
    assert.ok(mMatte.material instanceof THREE.MeshLambertMaterial);
    assert.equal((mMatte.material as THREE.MeshLambertMaterial).side, THREE.DoubleSide);
    assert.ok(mMetal.material instanceof THREE.MeshStandardMaterial);
    assert.ok(mNorm.material instanceof THREE.MeshStandardMaterial);
    assert.ok(mChar.material instanceof THREE.MeshStandardMaterial);
  });

  it('freezes matrixAutoUpdate on static meshes while keeping SkinnedMesh and dynamic barriers mutable', () => {
    const root = new THREE.Group();
    const staticMesh = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshLambertMaterial());
    const barrier = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshLambertMaterial());
    barrier.userData.isBuyBarrier = true;
    const skinned = new THREE.SkinnedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial());

    root.add(staticMesh, barrier, skinned);
    const frozen = freezeStaticMapSubtree(root);
    assert.ok(frozen >= 1);
    assert.equal(staticMesh.matrixAutoUpdate, false);
    assert.equal(barrier.matrixAutoUpdate, true);
    assert.equal(skinned.matrixAutoUpdate, true);
  });
});

describe('Optimized GLB Asset Integrity (11 Maps + 3 Agents)', () => {
  it('verifies all 14 Meshopt-compressed GLBs decode cleanly, stay under 25 MiB, retain UVs, and keep map meta coords intact', async () => {
    const [{ NodeIO, Logger }, { ALL_EXTENSIONS }, { MeshoptDecoder }] = await Promise.all([
      import('@gltf-transform/core'),
      import('@gltf-transform/extensions'),
      import('meshoptimizer'),
    ]);
    await MeshoptDecoder.ready;
    const io = new NodeIO()
      .setLogger(new Logger(Logger.Verbosity.ERROR))
      .registerExtensions(ALL_EXTENSIONS)
      .registerDependencies({ 'meshopt.decoder': MeshoptDecoder });

    for (const rel of [...AGENT_GLBS, ...MAP_GLBS]) {
      const fullPath = path.resolve(process.cwd(), rel);
      assert.ok(fs.existsSync(fullPath), `${rel} must exist`);
      const stat = fs.statSync(fullPath);
      assert.ok(stat.size > 50_000, `${rel} must be non-empty`);
      assert.ok(stat.size < 25 * 1024 * 1024, `${rel} must stay under 25 MiB`);

      const doc = await io.read(fullPath);
      const root = doc.getRoot();
      const extNames = root.listExtensionsUsed().map((e) => e.extensionName);
      assert.ok(
        extNames.includes('EXT_meshopt_compression'),
        `${rel} must use EXT_meshopt_compression`
      );

      let uvPrims = 0;
      let totalPrims = 0;
      for (const mesh of root.listMeshes()) {
        for (const prim of mesh.listPrimitives()) {
          totalPrims++;
          if (prim.getAttribute('TEXCOORD_0')) uvPrims++;
        }
      }
      assert.ok(totalPrims > 0, `${rel} must contain geometry primitives`);
      assert.ok(uvPrims > 0, `${rel} must preserve TEXCOORD_0 UVs`);

      if (rel.startsWith('public/models/maps/')) {
        assert.ok(
          root.listNodes().length >= 3500,
          `${rel} must preserve full spatial node graph for chunk culling`
        );
        const metaPath = fullPath.replace(/\.glb$/, '.meta.json');
        assert.ok(fs.existsSync(metaPath), `${metaPath} must exist`);
        const meta = JSON.parse(fs.readFileSync(metaPath, 'utf8'));
        assert.ok(Array.isArray(meta.attackerSpawns) && meta.attackerSpawns.length > 0, `${rel} meta must keep attackerSpawns`);
        assert.ok(Array.isArray(meta.defenderSpawns) && meta.defenderSpawns.length > 0, `${rel} meta must keep defenderSpawns`);
        assert.ok(Array.isArray(meta.sites) && meta.sites.length >= 2, `${rel} meta must keep bomb sites`);
        assert.ok(Array.isArray(meta.waypoints) && meta.waypoints.length > 0, `${rel} meta must keep waypoints`);
      }
    }
  });
});
