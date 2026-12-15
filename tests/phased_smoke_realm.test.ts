import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import {
  buildSmokePlacementMarker,
  computePhasedSmokeCameraPosition,
  PhasedSmokeRealmController,
} from '../src/game/systems/phasedSmokeRealm';

test('PhasedSmokeRealmController converts walls/buildings/floors into untextured translucent silhouettes and cleanly restores on exit', () => {
  const scene = new THREE.Scene();
  const origBg = new THREE.Color(0x88bbff);
  const origFog = new THREE.FogExp2(0x88bbff, 0.003);
  scene.background = origBg;
  scene.fog = origFog;

  const mapRoot = new THREE.Group();
  const wallTex = new THREE.DataTexture(new Uint8Array([255, 0, 0, 255]), 1, 1);
  const origWallMat = new THREE.MeshStandardMaterial({ map: wallTex, roughness: 0.7 });
  const origFloorMat = new THREE.MeshStandardMaterial({ map: wallTex, roughness: 0.9 });

  const wallMesh: THREE.Mesh = new THREE.Mesh(new THREE.BoxGeometry(4, 4, 0.5), origWallMat);
  wallMesh.name = 'site_a_wall';
  wallMesh.castShadow = true;
  wallMesh.receiveShadow = true;

  const floorMesh: THREE.Mesh = new THREE.Mesh(new THREE.BoxGeometry(20, 0.2, 20), origFloorMat);
  floorMesh.name = 'main_floor';
  floorMesh.receiveShadow = true;

  const skyMesh = new THREE.Mesh(new THREE.SphereGeometry(100, 8, 8), new THREE.MeshBasicMaterial());
  skyMesh.name = 'skyDome';

  mapRoot.add(wallMesh, floorMesh, skyMesh);
  scene.add(mapRoot);

  const ctrl = new PhasedSmokeRealmController();

  // Enter Omen phased realm
  ctrl.enter(scene, mapRoot, 'omen');
  assert.equal(ctrl.isActive(), true);
  assert.equal(ctrl.getActiveAgent(), 'omen');
  assert.notEqual(scene.background, origBg);
  assert.notEqual(scene.fog, origFog);
  assert.equal(skyMesh.visible, false);

  // Wall & floor should now use untextured translucent silhouette materials
  const phasedWallMat = wallMesh.material as THREE.MeshLambertMaterial;
  const phasedFloorMat = floorMesh.material as THREE.MeshLambertMaterial;
  assert.notEqual(phasedWallMat, origWallMat);
  assert.notEqual(phasedFloorMat, origFloorMat);
  assert.equal(phasedWallMat.map, null);
  assert.equal(phasedWallMat.transparent, true);
  assert.ok(phasedWallMat.opacity > 0 && phasedWallMat.opacity < 0.6);
  assert.equal(phasedWallMat.depthWrite, false);
  assert.equal(wallMesh.castShadow, false);
  assert.equal(phasedFloorMat.map, null);
  assert.equal(phasedFloorMat.transparent, true);

  // Switch to Harbor phased realm seamlessly
  ctrl.enter(scene, mapRoot, 'harbor');
  assert.equal(ctrl.getActiveAgent(), 'harbor');
  const harborWallMat = wallMesh.material as THREE.MeshLambertMaterial;
  assert.notEqual(harborWallMat, phasedWallMat);
  assert.equal(harborWallMat.map, null);
  assert.equal(harborWallMat.transparent, true);

  // Exit phased realm -> 100% restored to original textured materials, sky, background, fog, shadows
  ctrl.exit(scene);
  assert.equal(ctrl.isActive(), false);
  assert.equal(ctrl.getActiveAgent(), null);
  assert.equal(wallMesh.material, origWallMat);
  assert.equal(floorMesh.material, origFloorMat);
  assert.equal(wallMesh.castShadow, true);
  assert.equal(wallMesh.receiveShadow, true);
  assert.equal(skyMesh.visible, true);
  assert.equal(scene.background, origBg);
  assert.equal(scene.fog, origFog);

  ctrl.dispose(scene);
  wallTex.dispose();
  origWallMat.dispose();
  origFloorMat.dispose();
});

test('computePhasedSmokeCameraPosition follows smoke marker at exact distance regardless of player standing position', () => {
  const markerPos = { x: 42.5, y: 3.0, z: -61.0 };
  const yaw = 0.6;
  const pitch = -0.15;
  const backDist = 11.5;

  const cam = computePhasedSmokeCameraPosition(markerPos, yaw, pitch, backDist);
  const look = new THREE.Vector3(0, 0, -1).applyEuler(new THREE.Euler(pitch, yaw, 0, 'YXZ')).normalize();

  // Camera + look * backDist must land directly on markerPos
  const aimPoint = cam.clone().addScaledVector(look, backDist);
  assert.ok(Math.abs(aimPoint.x - markerPos.x) < 1e-5);
  assert.ok(Math.abs(aimPoint.y - markerPos.y) < 1e-5);
  assert.ok(Math.abs(aimPoint.z - markerPos.z) < 1e-5);
});

test('buildSmokePlacementMarker builds a multi-part composite marker group for both Omen and Harbor', () => {
  const omenMarker = buildSmokePlacementMarker(4.0, 'omen');
  const harborMarker = buildSmokePlacementMarker(4.0, 'harbor');
  assert.ok(omenMarker instanceof THREE.Group);
  assert.ok(harborMarker instanceof THREE.Group);
  assert.ok(omenMarker.children.length >= 3);
  assert.ok(harborMarker.children.length >= 3);
});
