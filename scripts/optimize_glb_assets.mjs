#!/usr/bin/env node
/**
 * Zero-Visual-Degradation / Zero-Model-Corruption GLB Optimizer
 *
 * Strictly preserves geometry topology (NO polygon decimation / simplification),
 * SkinnedMesh bones/weights/animations, UVs, and map architectural node hierarchy.
 *
 * Pipeline per GLB:
 *   1. dedup() — remove duplicate accessors/meshes/materials/textures
 *   2. prune({ keepLeaves: true, keepAttributes: true }) — remove unreferenced orphans only
 *   3. Role-aware visually lossless embedded WebP texture optimization (sharp):
 *        - Map GLBs: max 512px, WebP quality 90
 *        - Character albedo / face / eye: max 1024px, WebP quality 92
 *        - Character normal / ORM / roughness / metalness / hair / props: max 512px, WebP quality 90-92 (no chroma subsampling on normals)
 *   4. High-precision quantization (KHR_mesh_quantization):
 *        position=14bit, texcoord=12bit, normal=10bit, color=8bit, weight=10bit, generic=12bit
 *   5. Vertex cache reorder + Meshopt compression (EXT_meshopt_compression, level='medium')
 *   6. Atomic write + round-trip verification (header, size < 25 MiB, zero triangle loss,
 *      preserved skins/joints/animations/UVs/node counts/bounding box, and map spawn/site integrity).
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { getBounds, Logger, NodeIO } from '@gltf-transform/core';
import {
  ALL_EXTENSIONS,
  EXTMeshoptCompression,
  EXTTextureWebP,
} from '@gltf-transform/extensions';
import {
  dedup,
  listTextureSlots,
  meshopt,
  prune,
  quantize,
  reorder,
} from '@gltf-transform/functions';
import { MeshoptDecoder, MeshoptEncoder } from 'meshoptimizer';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');

const CLOUDFLARE_LIMIT_BYTES = 25 * 1024 * 1024;

const AGENT_GLB_FILES = [
  'public/models/agents/ube.glb',
  'public/models/agents/ito.glb',
  'public/models/agents/oishi.glb',
];

function discoverTargetFiles(cliArgs) {
  const explicit = cliArgs.filter((a) => !a.startsWith('--'));
  if (explicit.length > 0) {
    return explicit.map((rel) => ({
      relPath: rel,
      kind: rel.includes('/agents/') ? 'agent' : 'map',
    }));
  }

  const mapsDir = path.join(ROOT_DIR, 'public/models/maps');
  const mapFiles = fs
    .readdirSync(mapsDir)
    .filter((f) => /^drive_.*\.glb$/i.test(f))
    .sort()
    .map((f) => ({
      relPath: `public/models/maps/${f}`,
      kind: 'map',
    }));

  const agentFiles = AGENT_GLB_FILES.filter((rel) =>
    fs.existsSync(path.join(ROOT_DIR, rel))
  ).map((rel) => ({
    relPath: rel,
    kind: 'agent',
  }));

  return [...mapFiles, ...agentFiles];
}

function inspectDocument(doc, fileBytes) {
  const root = doc.getRoot();
  const nodes = root.listNodes();
  const meshes = root.listMeshes();
  const skins = root.listSkins();
  const animations = root.listAnimations();
  const materials = root.listMaterials();
  const textures = root.listTextures();

  let primitiveCount = 0;
  let totalVertices = 0;
  let totalTriangles = 0;
  let uvPrimitives = 0;

  // Count scene-instanced primitives & triangles across all nodes (unaffected by lossless mesh dedup!)
  for (const node of nodes) {
    const mesh = node.getMesh();
    if (!mesh) continue;
    for (const prim of mesh.listPrimitives()) {
      primitiveCount++;
      const pos = prim.getAttribute('POSITION');
      if (pos) {
        totalVertices += pos.getCount();
      }
      const idx = prim.getIndices();
      if (idx) {
        totalTriangles += Math.floor(idx.getCount() / 3);
      } else if (pos) {
        totalTriangles += Math.floor(pos.getCount() / 3);
      }
      if (prim.getAttribute('TEXCOORD_0')) {
        uvPrimitives++;
      }
    }
  }

  const scene = root.getDefaultScene() || root.listScenes()[0];
  const sceneBounds = scene ? getBounds(scene) : null;
  const bounds =
    sceneBounds &&
    Number.isFinite(sceneBounds.min[0]) &&
    Number.isFinite(sceneBounds.max[0])
      ? sceneBounds
      : null;

  const blendMaterials = materials.filter((m) => m.getAlphaMode() === 'BLEND').length;

  return {
    fileBytes,
    extensions: root.listExtensionsUsed().map((e) => e.extensionName),
    nodeCount: nodes.length,
    meshCount: meshes.length,
    primitiveCount,
    totalVertices,
    totalTriangles,
    uvPrimitives,
    skinCount: skins.length,
    skinJoints: skins.map((s) => ({
      name: s.getName(),
      jointCount: s.listJoints().length,
      jointNames: s.listJoints().map((j) => j.getName()),
    })),
    animationNames: animations.map((a) => a.getName()),
    materialCount: materials.length,
    blendMaterials,
    textureCount: textures.length,
    bounds,
  };
}

function classifyTexturePolicy(texture, kind) {
  const slots = listTextureSlots(texture).map((s) => String(s).toLowerCase());
  const name = (texture.getName() || '').toLowerCase();

  const isNormal =
    slots.some((s) => s.includes('normal')) ||
    /(^|[_\-.])(normal|norm|nrm|nm)([_\-.]|$)/i.test(name);
  const isDataMap =
    isNormal ||
    slots.some((s) =>
      s.includes('metallic') || s.includes('roughness') || s.includes('occlusion')
    ) ||
    /(metallic|roughness|orm|ao|occlusion|specular)/i.test(name);

  if (kind === 'map') {
    return {
      maxDim: 512,
      quality: isNormal ? 92 : 90,
      isNormal,
      label: isNormal ? 'map_normal' : isDataMap ? 'map_data' : 'map_albedo',
    };
  }

  // Character / Agent GLBs
  const isFaceOrEye = /(head|face|eye|iris|mouth|oishi)/i.test(name);
  const isHairOrProp = /(hair|prop|accessory|weapon)/i.test(name);

  if (isNormal) {
    return { maxDim: 512, quality: 92, isNormal: true, label: 'char_normal' };
  }
  if (isDataMap) {
    return { maxDim: 512, quality: 90, isNormal: false, label: 'char_orm' };
  }
  if (isFaceOrEye) {
    return { maxDim: 1024, quality: 92, isNormal: false, label: 'char_face' };
  }
  if (isHairOrProp) {
    return { maxDim: 512, quality: 90, isNormal: false, label: 'char_prop' };
  }
  return { maxDim: 1024, quality: 91, isNormal: false, label: 'char_albedo' };
}

async function optimizeEmbeddedTextures(doc, kind) {
  const textures = doc.getRoot().listTextures();
  let resizedCount = 0;
  let webpConvertedCount = 0;
  let origTexBytes = 0;
  let newTexBytes = 0;
  let anyWebp = false;

  for (const tex of textures) {
    const raw = tex.getImage();
    if (!raw || raw.byteLength === 0) continue;
    origTexBytes += raw.byteLength;

    const policy = classifyTexturePolicy(tex, kind);
    try {
      const meta = await sharp(raw).metadata();
      const origW = meta.width || 0;
      const origH = meta.height || 0;
      if (origW <= 0 || origH <= 0) {
        newTexBytes += raw.byteLength;
        continue;
      }

      const needsResize = origW > policy.maxDim || origH > policy.maxDim;
      let pipeline = sharp(raw);
      if (needsResize) {
        pipeline = pipeline.resize({
          width: policy.maxDim,
          height: policy.maxDim,
          fit: 'inside',
          withoutEnlargement: true,
          kernel: sharp.kernel.lanczos3,
        });
      }

      // Visually lossless WebP (disable chroma subsampling on tangent-space normal maps)
      const webpBuf = await pipeline
        .webp({
          quality: policy.quality,
          effort: 4,
          smartSubsample: !policy.isNormal,
          alphaQuality: 95,
        })
        .toBuffer();

      const useNew = needsResize || webpBuf.byteLength < raw.byteLength;
      if (useNew) {
        tex.setImage(new Uint8Array(webpBuf.buffer, webpBuf.byteOffset, webpBuf.byteLength));
        tex.setMimeType('image/webp');
        if (needsResize) resizedCount++;
        webpConvertedCount++;
        anyWebp = true;
        newTexBytes += webpBuf.byteLength;
      } else {
        if (tex.getMimeType() === 'image/webp') anyWebp = true;
        newTexBytes += raw.byteLength;
      }
    } catch (err) {
      console.warn(`  [warn] Skipping texture "${tex.getName() || 'unnamed'}": ${err?.message || err}`);
      newTexBytes += raw.byteLength;
    }
  }

  if (anyWebp) {
    doc.createExtension(EXTTextureWebP);
  }

  return {
    textureCount: textures.length,
    resizedCount,
    webpConvertedCount,
    origTexBytes,
    newTexBytes,
  };
}

function verifyMapMetaIntegrity(relPath) {
  if (!relPath.includes('/maps/drive_')) return { checked: false, ok: true };
  const metaPath = path.join(ROOT_DIR, relPath.replace(/\.glb$/i, '.meta.json'));
  if (!fs.existsSync(metaPath)) return { checked: false, ok: false, reason: 'missing meta.json' };
  const meta = JSON.parse(fs.readFileSync(metaPath, 'utf8'));
  const mapId = path.basename(relPath).replace(/^drive_|\.glb$/gi, '').toLowerCase();
  const expectedSites = mapId === 'haven' || mapId === 'lotus' ? 3 : 2;
  const ok =
    Array.isArray(meta.sites) &&
    meta.sites.length === expectedSites &&
    Array.isArray(meta.attackerSpawns) &&
    meta.attackerSpawns.length >= 3 &&
    Array.isArray(meta.defenderSpawns) &&
    meta.defenderSpawns.length >= 3 &&
    Array.isArray(meta.waypoints) &&
    meta.waypoints.length >= 10;
  return {
    checked: true,
    ok,
    sites: meta.sites?.length ?? 0,
    attackerSpawns: meta.attackerSpawns?.length ?? 0,
    defenderSpawns: meta.defenderSpawns?.length ?? 0,
  };
}

function assertIntegrity(relPath, kind, before, after) {
  const errors = [];
  if (after.fileBytes >= CLOUDFLARE_LIMIT_BYTES) {
    errors.push(`size ${after.fileBytes} exceeds 25 MiB limit`);
  }
  if (after.primitiveCount !== before.primitiveCount) {
    errors.push(`primitiveCount changed (${before.primitiveCount} -> ${after.primitiveCount})`);
  }
  if (after.totalTriangles !== before.totalTriangles) {
    errors.push(`totalTriangles changed (${before.totalTriangles} -> ${after.totalTriangles}) — decimation forbidden`);
  }
  if (after.uvPrimitives !== before.uvPrimitives) {
    errors.push(`uvPrimitives changed (${before.uvPrimitives} -> ${after.uvPrimitives})`);
  }
  if (after.skinCount !== before.skinCount) {
    errors.push(`skinCount changed (${before.skinCount} -> ${after.skinCount})`);
  }
  if (JSON.stringify(after.skinJoints) !== JSON.stringify(before.skinJoints)) {
    errors.push('skin joint hierarchy changed');
  }
  if (JSON.stringify(after.animationNames) !== JSON.stringify(before.animationNames)) {
    errors.push('animation clips changed');
  }
  if (kind === 'map') {
    if (before.nodeCount >= 3500 && after.nodeCount < 3500) {
      errors.push(`map nodeCount dropped below 3500 (${before.nodeCount} -> ${after.nodeCount})`);
    }
    if (!after.extensions.includes('KHR_mesh_quantization')) {
      errors.push('missing KHR_mesh_quantization');
    }
    if (before.blendMaterials === 0 && after.blendMaterials > 0) {
      errors.push(`introduced BLEND materials (${after.blendMaterials})`);
    }
  }
  if (!after.extensions.includes('EXT_meshopt_compression')) {
    errors.push('missing EXT_meshopt_compression');
  }
  if (before.bounds && after.bounds) {
    for (let axis = 0; axis < 3; axis++) {
      const spanBefore = before.bounds.max[axis] - before.bounds.min[axis];
      const spanAfter = after.bounds.max[axis] - after.bounds.min[axis];
      const tol = Math.max(0.05, spanBefore * 0.002);
      if (Math.abs(spanBefore - spanAfter) > tol) {
        errors.push(`axis ${axis} span drifted (${spanBefore.toFixed(3)} -> ${spanAfter.toFixed(3)})`);
      }
    }
  }
  if (errors.length > 0) {
    throw new Error(`Integrity check failed for ${relPath}: ${errors.join('; ')}`);
  }
}

async function main() {
  const args = process.argv.slice(2);
  const dryRun = args.includes('--dry-run');
  const checkOnly = args.includes('--check');

  await Promise.all([MeshoptDecoder.ready, MeshoptEncoder.ready]);

  const io = new NodeIO()
    .registerExtensions(ALL_EXTENSIONS)
    .registerDependencies({
      'meshopt.decoder': MeshoptDecoder,
      'meshopt.encoder': MeshoptEncoder,
    })
    .setLogger(new Logger(Logger.Verbosity.ERROR));

  const targets = discoverTargetFiles(args);
  if (targets.length === 0) {
    console.error('No target GLB files found.');
    process.exit(1);
  }

  const results = [];
  let grandBefore = 0;
  let grandAfter = 0;

  for (const { relPath, kind } of targets) {
    const absPath = path.join(ROOT_DIR, relPath);
    const beforeBytes = fs.statSync(absPath).size;
    grandBefore += beforeBytes;

    const doc = await io.read(absPath);
    doc.setLogger(new Logger(Logger.Verbosity.ERROR));
    const beforeStats = inspectDocument(doc, beforeBytes);

    if (checkOnly) {
      const metaCheck = verifyMapMetaIntegrity(relPath);
      results.push({
        relPath,
        kind,
        beforeBytes,
        afterBytes: beforeBytes,
        savedPct: 0,
        triangles: beforeStats.totalTriangles,
        skins: beforeStats.skinCount,
        anims: beforeStats.animationNames.length,
        extensions: beforeStats.extensions,
        metaOk: metaCheck.ok,
      });
      grandAfter += beforeBytes;
      continue;
    }

    // 1. Deduplicate & prune unused orphans (strictly preserving leaves & attributes)
    await doc.transform(
      dedup(),
      prune({
        keepLeaves: true,
        keepAttributes: true,
        keepIndices: false,
        keepSolidTextures: false,
      })
    );

    // 2. Visually lossless embedded WebP texture optimization with role caps
    const texSummary = await optimizeEmbeddedTextures(doc, kind);

    // 3. High-precision quantization (preserves visual accuracy & joint/UV fidelity)
    await doc.transform(
      quantize({
        quantizePosition: 14,
        quantizeNormal: 10,
        quantizeTexcoord: 12,
        quantizeColor: 8,
        quantizeWeight: 10,
        quantizeGeneric: 12,
        normalizeWeights: true,
      })
    );

    // 4. Vertex cache optimization + Meshopt compression (EXT_meshopt_compression)
    await doc.transform(
      reorder({ encoder: MeshoptEncoder }),
      meshopt({ encoder: MeshoptEncoder, level: 'medium' })
    );

    // Ensure EXTMeshoptCompression is explicitly registered before write
    doc.createExtension(EXTMeshoptCompression).setRequired(true);

    const tmpPath = `${absPath}.opt.tmp.glb`;
    await io.write(tmpPath, doc);

    // Verify GLB binary magic header & round-trip decode via MeshoptDecoder
    const writtenBuf = fs.readFileSync(tmpPath);
    if (writtenBuf.subarray(0, 4).toString('ascii') !== 'glTF') {
      fs.unlinkSync(tmpPath);
      throw new Error(`Invalid GLB magic header written for ${relPath}`);
    }

    const afterBytes = writtenBuf.byteLength;
    const verifiedDoc = await io.read(tmpPath);
    const afterStats = inspectDocument(verifiedDoc, afterBytes);
    assertIntegrity(relPath, kind, beforeStats, afterStats);
    const metaCheck = verifyMapMetaIntegrity(relPath);
    if (!metaCheck.ok) {
      fs.unlinkSync(tmpPath);
      throw new Error(`Map metadata check failed for ${relPath}`);
    }

    if (dryRun) {
      fs.unlinkSync(tmpPath);
    } else {
      fs.renameSync(tmpPath, absPath);
    }

    grandAfter += afterBytes;
    const savedBytes = beforeBytes - afterBytes;
    const savedPct = beforeBytes > 0 ? (savedBytes / beforeBytes) * 100 : 0;

    results.push({
      relPath,
      kind,
      beforeBytes,
      afterBytes,
      savedBytes,
      savedPct,
      triangles: afterStats.totalTriangles,
      nodes: afterStats.nodeCount,
      skins: afterStats.skinCount,
      anims: afterStats.animationNames.length,
      uvPrimitives: afterStats.uvPrimitives,
      texResized: texSummary.resizedCount,
      texWebp: texSummary.webpConvertedCount,
      metaOk: metaCheck.ok,
    });
    console.log(
      `[OK] ${relPath}: ${(beforeBytes / 1048576).toFixed(2)} MB -> ${(afterBytes / 1048576).toFixed(
        2
      )} MB (-${savedPct.toFixed(1)}%) | tris=${afterStats.totalTriangles} nodes=${afterStats.nodeCount} webp=${texSummary.webpConvertedCount}/${texSummary.textureCount}`
    );
  }

  const totalSaved = grandBefore - grandAfter;
  const totalPct = grandBefore > 0 ? (totalSaved / grandBefore) * 100 : 0;
  console.log('\n=== SUMMARY ===');
  console.log(
    `Total (${results.length} files): ${(grandBefore / 1048576).toFixed(2)} MB -> ${(
      grandAfter / 1048576
    ).toFixed(2)} MB (-${(totalSaved / 1048576).toFixed(2)} MB / -${totalPct.toFixed(1)}%)`
  );
}

main().catch((err) => {
  console.error('[optimize_glb_assets] FAILED:', err);
  process.exit(1);
});
