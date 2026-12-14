import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {
  SceneVisibilityCuller,
  buildSpatialChunkKey,
  hasProceduralColliderOcclusion,
  pointToBox3DistSq,
  type AabbColliderLike,
  type OcclusionRayTestFn,
} from '../src/game/sceneVisibilityCuller';

describe('Scene Visibility & Occlusion Culling', () => {
  it('partitions instanced mesh buckets cleanly into 22m XZ spatial cells', () => {
    const k1 = buildSpatialChunkKey('geo1_mat1_c', 5, 10, 22);
    const k2 = buildSpatialChunkKey('geo1_mat1_c', 18, 21, 22);
    const k3 = buildSpatialChunkKey('geo1_mat1_c', 30, 10, 22);
    const k4 = buildSpatialChunkKey('geo1_mat1_c', -5, -5, 22);

    assert.equal(k1, k2, 'positions inside same 22m cell should batch together');
    assert.notEqual(k1, k3, 'positions in adjacent cells should separate into distinct chunks');
    assert.notEqual(k1, k4, 'negative coordinates should map to distinct cell keys');
  });

  it('performs accurate zero-GC ray-AABB and rotated OBB occlusion checks', () => {
    const wall: AabbColliderLike = {
      minX: -5,
      maxX: 5,
      minY: 0,
      maxY: 4,
      minZ: -11,
      maxZ: -9,
    };

    // Ray straight through wall -> occluded
    assert.equal(hasProceduralColliderOcclusion([wall], 0, 1.5, 0, 0, 0, -1, 20), true);
    // Ray stops before wall (maxDist = 8 < 9) -> not occluded
    assert.equal(hasProceduralColliderOcclusion([wall], 0, 1.5, 0, 0, 0, -1, 8), false);
    // Ray passes above wall (y = 5 > 4) -> not occluded
    assert.equal(hasProceduralColliderOcclusion([wall], 0, 5, 0, 0, 0, -1, 20), false);
    // Ray passes beside wall (x = 8 > 5) -> not occluded
    assert.equal(hasProceduralColliderOcclusion([wall], 8, 1.5, 0, 0, 0, -1, 20), false);

    // Rotated 45-degree OBB pillar centered at (0, -10), halfW=1, halfD=4
    const rotY = Math.PI / 4;
    const ext = Math.SQRT1_2 * (1 + 4);
    const obb: AabbColliderLike = {
      minX: -ext,
      maxX: ext,
      minY: 0,
      maxY: 4,
      minZ: -10 - ext,
      maxZ: -10 + ext,
      cx: 0,
      cz: -10,
      halfW: 1,
      halfD: 4,
      rotY,
    };
    assert.equal(hasProceduralColliderOcclusion([obb], 0, 1.5, 0, 0, 0, -1, 20), true);
    // Ray passing through the AABB corner (enters AABB at t=6.46) but stopping at maxDist=10.5
    // before reaching the 45-deg rotated OBB face (which lies further back at t~11.4) must NOT falsely occlude
    assert.equal(hasProceduralColliderOcclusion([obb], 2.8, 1.5, 0, 0, 0, -1, 10.5), false);
  });

  it('culls out-of-frustum meshes (including negative-scale) and distant small decor', () => {
    const root = new THREE.Group();
    const boxGeo = new THREE.BoxGeometry(2, 2, 2);
    const smallGeo = new THREE.BoxGeometry(0.6, 0.6, 0.6);
    const mat = new THREE.MeshBasicMaterial();

    // Mesh in front of camera at z = -15
    const frontMesh = new THREE.Mesh(boxGeo, mat);
    frontMesh.position.set(0, 1, -15);
    frontMesh.userData.__isCollidable = true;
    root.add(frontMesh);

    // Negative-scale mesh behind camera at z = +15 (frustumCulled = false on Three.js side)
    const behindNegMesh = new THREE.Mesh(boxGeo, mat);
    behindNegMesh.position.set(0, 1, 15);
    behindNegMesh.scale.set(-1, 1, 1);
    behindNegMesh.frustumCulled = false;
    behindNegMesh.userData.__isCollidable = true;
    root.add(behindNegMesh);

    // Small non-collidable prop far ahead at z = -40 (beyond low-quality 24m decor cap)
    const farSmallDecor = new THREE.Mesh(smallGeo, mat);
    farSmallDecor.position.set(0, 1, -40);
    farSmallDecor.userData.__isCollidable = false;
    root.add(farSmallDecor);

    const cam = new THREE.PerspectiveCamera(75, 16 / 9, 0.1, 200);
    cam.position.set(0, 1.6, 0);
    cam.lookAt(0, 1.6, -10);
    cam.updateMatrixWorld(true);

    const culler = new SceneVisibilityCuller();
    culler.rebuildFromRoot(root);
    const ctx = culler.beginFrame(cam);
    culler.cullStaticMap({
      camX: ctx.camX,
      camY: ctx.camY,
      camZ: ctx.camZ,
      cameraMoved: ctx.cameraMoved,
      qualityLevel: 0, // very_low -> small decor cap = 24m
      shadowsUpdatingThisFrame: false,
      hasOcclusionHit: null,
    });

    assert.equal(frontMesh.visible, true, 'in-frustum structural mesh must stay visible');
    assert.equal(behindNegMesh.visible, false, 'behind-camera negative-scale mesh must be frustum-culled');
    assert.equal(farSmallDecor.visible, false, 'distant small decor prop must be distance-culled');
    assert.equal(culler.getStats().culledFrustum, 1);
    assert.equal(culler.getStats().culledDistance, 1);
  });

  it('culls meshes and bots behind solid walls conservatively and reveals instantly when peeking', () => {
    const root = new THREE.Group();
    const boxGeo = new THREE.BoxGeometry(2, 2, 2);
    const mat = new THREE.MeshBasicMaterial();

    // Target crate at z = -22 behind a giant wall at z = -10
    const hiddenCrate = new THREE.Mesh(boxGeo, mat);
    hiddenCrate.position.set(0, 1, -22);
    hiddenCrate.userData.__isCollidable = true;
    root.add(hiddenCrate);

    const wall: AabbColliderLike = {
      minX: -12,
      maxX: 12,
      minY: -2,
      maxY: 12,
      minZ: -11,
      maxZ: -9,
    };
    const occFn: OcclusionRayTestFn = (ox, oy, oz, dx, dy, dz, maxDist) =>
      hasProceduralColliderOcclusion([wall], ox, oy, oz, dx, dy, dz, maxDist);

    const cam = new THREE.PerspectiveCamera(75, 16 / 9, 0.1, 200);
    cam.position.set(0, 1.6, 0);
    cam.lookAt(0, 1.6, -20);
    cam.updateMatrixWorld(true);

    const culler = new SceneVisibilityCuller();
    culler.rebuildFromRoot(root);

    // Frame 1: hysteresis keeps newly occluded mesh visible for 1 frame
    let ctx = culler.beginFrame(cam);
    culler.cullStaticMap({
      ...ctx,
      qualityLevel: 3,
      shadowsUpdatingThisFrame: false,
      hasOcclusionHit: occFn,
    });
    assert.equal(hiddenCrate.visible, true);

    // Frame 2: confirmed occluded on 2 consecutive frames -> hidden!
    ctx = culler.beginFrame(cam);
    culler.cullStaticMap({
      ...ctx,
      qualityLevel: 3,
      shadowsUpdatingThisFrame: false,
      hasOcclusionHit: occFn,
    });
    assert.equal(hiddenCrate.visible, false, 'mesh completely behind wall must be occlusion-culled');

    // Bot completely behind the wall -> occluded
    const occludedBot = culler.evaluateBotVisibility({
      camX: ctx.camX,
      camY: ctx.camY,
      camZ: ctx.camZ,
      botX: 0,
      botY: 0,
      botZ: -20,
      forceVisible: false,
      hasOcclusionHit: occFn,
    });
    assert.equal(occludedBot.inFrustum, true);
    assert.equal(occludedBot.occluded, true);
    assert.equal(occludedBot.visible, false);

    // Wall front-right corner is (12, -9), so the sightline from (0, 0) reaches x = 12 * 20 / 9 = 26.67 at z = -20.
    // A bot at x = 26.2, z = -20 has its center still behind the wall (11.79 < 12 at z=-9),
    // while its expanded right shoulder probe clears x = 12 cleanly -> must reveal BEFORE center clears!
    cam.lookAt(14, 1.6, -15);
    cam.updateMatrixWorld(true);
    ctx = culler.beginFrame(cam);
    const peekingBot = culler.evaluateBotVisibility({
      camX: ctx.camX,
      camY: ctx.camY,
      camZ: ctx.camZ,
      botX: 26.2,
      botY: 0,
      botZ: -20,
      forceVisible: false,
      hasOcclusionHit: occFn,
    });
    assert.equal(peekingBot.visible, true, 'peeking bot must reveal BEFORE center clears wall');

    // Force-visible bot (recon / X-ray) behind wall -> always visible
    const reconBot = culler.evaluateBotVisibility({
      camX: ctx.camX,
      camY: ctx.camY,
      camZ: ctx.camZ,
      botX: 0,
      botY: 0,
      botZ: -20,
      forceVisible: true,
      hasOcclusionHit: occFn,
    });
    assert.equal(reconBot.visible, true);

    // Bot behind camera -> frustum-culled
    const behindBot = culler.evaluateBotVisibility({
      camX: ctx.camX,
      camY: ctx.camY,
      camZ: ctx.camZ,
      botX: 0,
      botY: 0,
      botZ: 12,
      forceVisible: false,
      hasOcclusionHit: occFn,
    });
    assert.equal(behindBot.inFrustum, false);
    assert.equal(behindBot.visible, false);

    // pointToBox3DistSq sanity check
    const box = new THREE.Box3(new THREE.Vector3(-1, 0, -1), new THREE.Vector3(1, 2, 1));
    assert.equal(pointToBox3DistSq(0, 1, 0, box), 0);
    assert.equal(pointToBox3DistSq(4, 1, 0, box), 9);
  });
});
