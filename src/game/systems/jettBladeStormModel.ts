import * as THREE from 'three';
import type { WeaponViewModel } from '../models';

export const JETT_BLADE_STORM_MAX_KNIVES = 5;

/**
 * Slot order left-to-right:
 *   0: far-left, 1: mid-left, 2: center, 3: mid-right, 4: far-right.
 * Thresholds define the minimum remaining knives required for each slot to stay visible:
 *   5 knives -> [0, 1, 2, 3, 4]
 *   4 knives -> [1, 2, 3, 4]   (slot 0 far-left thrown)
 *   3 knives -> [1, 2, 3]      (slot 4 far-right thrown -> balanced symmetric trio)
 *   2 knives -> [2, 3]         (slot 1 mid-left thrown)
 *   1 knife  -> [2]            (slot 3 mid-right thrown -> final center blade)
 *   0 knives -> []
 */
export const JETT_KUNAI_SLOT_THRESHOLDS: readonly number[] = [5, 3, 1, 2, 4];

/** Base floating offsets in 1P viewmodel space (lower-mid arc framing the crosshair cleanly). */
export const JETT_KUNAI_SLOT_REST_OFFSETS: ReadonlyArray<{
  pos: readonly [number, number, number];
  rot: readonly [number, number, number];
  hand: 'left' | 'right';
}> = [
  { pos: [-0.215, 0.045, -0.05], rot: [0.06, -0.22, 0.24], hand: 'left' },
  { pos: [-0.112, 0.008, -0.085], rot: [0.04, -0.11, 0.12], hand: 'left' },
  { pos: [0.0, -0.015, -0.105], rot: [0.02, 0.0, 0.0], hand: 'right' },
  { pos: [0.112, 0.008, -0.085], rot: [0.04, 0.11, -0.12], hand: 'right' },
  { pos: [0.215, 0.045, -0.05], rot: [0.06, 0.22, -0.24], hand: 'right' },
];

export function getVisibleKunaiSlotIndices(knivesRemaining: number): number[] {
  const clamped = Math.max(0, Math.min(JETT_BLADE_STORM_MAX_KNIVES, Math.floor(knivesRemaining)));
  const visible: number[] = [];
  for (let i = 0; i < JETT_KUNAI_SLOT_THRESHOLDS.length; i++) {
    if (clamped >= JETT_KUNAI_SLOT_THRESHOLDS[i]) {
      visible.push(i);
    }
  }
  return visible;
}

/**
 * Returns the slot index (0..4) consumed when throwing a single knife from `prevRemaining` -> `prevRemaining - 1`.
 */
export function getConsumedKunaiSlotIndex(prevRemaining: number): number {
  const clamped = Math.max(1, Math.min(JETT_BLADE_STORM_MAX_KNIVES, Math.floor(prevRemaining)));
  const idx = JETT_KUNAI_SLOT_THRESHOLDS.indexOf(clamped);
  return idx >= 0 ? idx : 2;
}

export interface JettBladeStormRigData {
  kunaiSlots: THREE.Group[];
  kunaiScales: number[];
  kunaiAuras: THREE.Mesh[];
  leftWristRing: THREE.Mesh;
  rightWristRing: THREE.Mesh;
  launchFlashMesh: THREE.Mesh;
  launchFlashMat: THREE.MeshBasicMaterial;
  leftArmRestPos: THREE.Vector3;
  rightArmRestPos: THREE.Vector3;
  leftArmRestRot: THREE.Euler;
  rightArmRestRot: THREE.Euler;
}

export interface JettBladeStormAnimState {
  knivesRemaining: number;
  dt: number;
  timeSec: number;
  throwProgress: number; // 1 -> 0 over throw duration
  throwHand: 'left' | 'right' | 'both';
  refillPulse: number; // 1 -> 0 when kill refills knives to 5
}

/**
 * Builds a single high-craft multi-part procedural kunai blade (5 distinct PBR/emissive parts):
 * 1. Beveled diamond-leaf extruded titanium blade
 * 2. Glowing cyan wind-channel fuller along the spine
 * 3. Tapered dark-slate metallic bolster/collar
 * 4. Matte tactical wrapped grip handle
 * 5. Brushed steel circular pommel ring
 * Plus an additive cyan aerodynamic slipstream sheath.
 */
export function buildProceduralKunaiMesh(scale = 1.0): {
  group: THREE.Group;
  auraMesh: THREE.Mesh;
} {
  const group = new THREE.Group();
  group.name = 'jett_kunai_blade';

  const steelMat = new THREE.MeshStandardMaterial({
    color: 0xdbeafe,
    metalness: 0.92,
    roughness: 0.16,
    emissive: 0x1d4ed8,
    emissiveIntensity: 0.16,
  });
  const edgeGlowMat = new THREE.MeshStandardMaterial({
    color: 0xe0f2fe,
    emissive: 0x38bdf8,
    emissiveIntensity: 1.9,
    metalness: 0.2,
    roughness: 0.2,
  });
  const collarMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    metalness: 0.72,
    roughness: 0.36,
  });
  const gripMat = new THREE.MeshStandardMaterial({
    color: 0x0f172a,
    metalness: 0.12,
    roughness: 0.82,
  });
  const ringMat = new THREE.MeshStandardMaterial({
    color: 0x93c5fd,
    metalness: 0.88,
    roughness: 0.22,
    emissive: 0x0284c7,
    emissiveIntensity: 0.35,
  });

  // 1. Sculpted diamond-leaf kunai blade (points along -Z forward)
  const bladeShape = new THREE.Shape();
  bladeShape.moveTo(0, 0.135); // Razor tip
  bladeShape.lineTo(0.022, 0.032); // Right shoulder
  bladeShape.lineTo(0.0085, 0.0); // Right tang
  bladeShape.lineTo(-0.0085, 0.0); // Left tang
  bladeShape.lineTo(-0.022, 0.032); // Left shoulder
  bladeShape.closePath();

  const bladeGeo = new THREE.ExtrudeGeometry(bladeShape, {
    depth: 0.004,
    bevelEnabled: true,
    bevelThickness: 0.0028,
    bevelSize: 0.0024,
    bevelSegments: 2,
  });
  bladeGeo.center();
  const bladeMesh = new THREE.Mesh(bladeGeo, steelMat);
  // Orient flat blade pointing forward along -Z
  bladeMesh.rotation.x = -Math.PI / 2;
  bladeMesh.position.set(0, 0, -0.068);
  group.add(bladeMesh);

  // 2. Luminous cyan wind-channel core spine running down the blade center
  const coreGeo = new THREE.ConeGeometry(0.0052, 0.115, 4);
  const coreMesh = new THREE.Mesh(coreGeo, edgeGlowMat);
  coreMesh.rotation.x = -Math.PI / 2;
  coreMesh.scale.set(1.15, 1.0, 0.45);
  coreMesh.position.set(0, 0.001, -0.072);
  group.add(coreMesh);

  // 3. Tapered metallic bolster/guard separating blade & handle
  const collarGeo = new THREE.CylinderGeometry(0.009, 0.0072, 0.018, 8);
  const collarMesh = new THREE.Mesh(collarGeo, collarMat);
  collarMesh.rotation.x = Math.PI / 2;
  collarMesh.position.set(0, 0, 0.004);
  group.add(collarMesh);

  // 4. Wrapped tactical grip handle
  const gripGeo = new THREE.CylinderGeometry(0.0062, 0.0055, 0.062, 8);
  const gripMesh = new THREE.Mesh(gripGeo, gripMat);
  gripMesh.rotation.x = Math.PI / 2;
  gripMesh.position.set(0, 0, 0.044);
  group.add(gripMesh);

  // 5. Iconic circular kunai pommel ring
  const pommelGeo = new THREE.TorusGeometry(0.0125, 0.0026, 8, 18);
  const pommelMesh = new THREE.Mesh(pommelGeo, ringMat);
  pommelMesh.position.set(0, 0, 0.084);
  group.add(pommelMesh);

  // 6. Subtle translucent wind-slipstream aura cone around the blade
  const auraGeo = new THREE.ConeGeometry(0.026, 0.19, 10, 1, true);
  const auraMat = new THREE.MeshBasicMaterial({
    color: 0x38bdf8,
    transparent: true,
    opacity: 0.24,
    side: THREE.DoubleSide,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    fog: false,
  });
  const auraMesh = new THREE.Mesh(auraGeo, auraMat);
  auraMesh.rotation.x = -Math.PI / 2;
  auraMesh.position.set(0, 0, -0.042);
  group.add(auraMesh);

  if (scale !== 1.0) {
    group.scale.setScalar(scale);
  }
  return { group, auraMesh };
}

function buildJettArm(side: 'left' | 'right'): {
  armGroup: THREE.Group;
  wristRing: THREE.Mesh;
} {
  const s = side === 'right' ? 1 : -1;
  const armGroup = new THREE.Group();
  armGroup.name = `jett_bs_${side}_arm`;

  const sleeveMat = new THREE.MeshStandardMaterial({
    color: 0x2563eb,
    metalness: 0.14,
    roughness: 0.62,
  });
  const cuffTrimMat = new THREE.MeshStandardMaterial({
    color: 0xe2e8f0,
    metalness: 0.25,
    roughness: 0.42,
  });
  const wrapMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    metalness: 0.15,
    roughness: 0.78,
  });
  const skinMat = new THREE.MeshStandardMaterial({
    color: 0xf1c7a6,
    metalness: 0.04,
    roughness: 0.68,
  });

  // Forearm sleeve
  const forearm = new THREE.Mesh(new THREE.CylinderGeometry(0.044, 0.052, 0.34, 12), sleeveMat);
  forearm.rotation.x = Math.PI / 2 - 0.18;
  forearm.rotation.z = s * 0.18;
  forearm.position.set(s * 0.045, -0.055, 0.16);
  armGroup.add(forearm);

  // Crisp white aerodynamic cuff band
  const cuff = new THREE.Mesh(new THREE.CylinderGeometry(0.046, 0.046, 0.036, 12), cuffTrimMat);
  cuff.rotation.x = Math.PI / 2 - 0.18;
  cuff.rotation.z = s * 0.18;
  cuff.position.set(s * 0.02, -0.026, 0.025);
  armGroup.add(cuff);

  // Tactical wrist wrap & palm
  const glove = new THREE.Mesh(new THREE.BoxGeometry(0.068, 0.034, 0.086), wrapMat);
  glove.position.set(0, -0.008, -0.048);
  glove.rotation.set(-0.14, -s * 0.24, s * 0.22);
  armGroup.add(glove);

  // Slender outstretched fingers poised to flick kunai
  for (let f = 0; f < 4; f++) {
    const fingerOffset = (f - 1.5) * 0.0145;
    const fingerLen = f === 1 || f === 2 ? 0.058 : 0.048;
    const finger = new THREE.Mesh(new THREE.CapsuleGeometry(0.0062, fingerLen, 4, 6), skinMat);
    finger.rotation.x = Math.PI / 2 + 0.16;
    finger.rotation.z = -s * 0.12;
    finger.position.set(fingerOffset * 0.92, 0.002 + (f === 1 ? 0.003 : 0), -0.105 - (f === 1 || f === 2 ? 0.006 : 0));
    armGroup.add(finger);
  }
  // Thumb
  const thumb = new THREE.Mesh(new THREE.CapsuleGeometry(0.0068, 0.038, 4, 6), skinMat);
  thumb.rotation.set(Math.PI / 2 + 0.1, 0, s * 0.55);
  thumb.position.set(-s * 0.036, 0.006, -0.068);
  armGroup.add(thumb);

  // Subtle swirling wind ring circling the wrist
  const wristRingGeo = new THREE.TorusGeometry(0.062, 0.0034, 8, 24);
  const wristRingMat = new THREE.MeshBasicMaterial({
    color: 0x38bdf8,
    transparent: true,
    opacity: 0.42,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    fog: false,
  });
  const wristRing = new THREE.Mesh(wristRingGeo, wristRingMat);
  wristRing.position.set(s * 0.012, -0.015, -0.012);
  armGroup.add(wristRing);

  return { armGroup, wristRing };
}

/**
 * Builds Jett's dedicated Blade Storm (X) 1P viewmodel with both hands raised
 * and 5 hovering multi-part kunai blades in her signature arc formation.
 */
export function buildJettBladeStormViewModel(): WeaponViewModel {
  const group = new THREE.Group();
  group.name = 'jett_blade_storm_vm';

  const weaponBodyGroup = new THREE.Group();
  const magazineGroup = new THREE.Group();
  const boltGroup = new THREE.Group();
  weaponBodyGroup.add(magazineGroup, boltGroup);
  group.add(weaponBodyGroup);

  const leftBuilt = buildJettArm('left');
  const rightBuilt = buildJettArm('right');

  // Position both arms cleanly in lower-left / lower-right viewport
  leftBuilt.armGroup.position.set(-0.225, -0.135, 0.075);
  leftBuilt.armGroup.rotation.set(0.18, 0.24, -0.16);
  rightBuilt.armGroup.position.set(0.225, -0.135, 0.075);
  rightBuilt.armGroup.rotation.set(0.18, -0.24, 0.16);

  group.add(leftBuilt.armGroup, rightBuilt.armGroup);

  const kunaiSlots: THREE.Group[] = [];
  const kunaiAuras: THREE.Mesh[] = [];
  const kunaiScales: number[] = [];

  for (let i = 0; i < JETT_BLADE_STORM_MAX_KNIVES; i++) {
    const slotCfg = JETT_KUNAI_SLOT_REST_OFFSETS[i];
    const { group: kunaiGroup, auraMesh } = buildProceduralKunaiMesh(1.06);
    kunaiGroup.name = `jett_kunai_slot_${i}`;
    kunaiGroup.position.set(slotCfg.pos[0], slotCfg.pos[1], slotCfg.pos[2]);
    kunaiGroup.rotation.set(slotCfg.rot[0], slotCfg.rot[1], slotCfg.rot[2]);
    weaponBodyGroup.add(kunaiGroup);
    kunaiSlots.push(kunaiGroup);
    kunaiAuras.push(auraMesh);
    kunaiScales.push(1.0);
  }

  // Wind-burst flash ring right in front of hands when launching a kunai
  const launchFlashGeo = new THREE.RingGeometry(0.032, 0.088, 24);
  const launchFlashMat = new THREE.MeshBasicMaterial({
    color: 0x7dd3fc,
    transparent: true,
    opacity: 0,
    side: THREE.DoubleSide,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    fog: false,
  });
  const launchFlashMesh = new THREE.Mesh(launchFlashGeo, launchFlashMat);
  launchFlashMesh.position.set(0, 0.01, -0.22);
  launchFlashMesh.visible = false;
  weaponBodyGroup.add(launchFlashMesh);

  // Dummy hidden muzzleFlash mesh required by WeaponViewModel interface
  const muzzleFlash = new THREE.Mesh(
    new THREE.BufferGeometry(),
    new THREE.MeshBasicMaterial({ visible: false })
  );
  muzzleFlash.visible = false;
  weaponBodyGroup.add(muzzleFlash);

  const rigData: JettBladeStormRigData = {
    kunaiSlots,
    kunaiScales,
    kunaiAuras,
    leftWristRing: leftBuilt.wristRing,
    rightWristRing: rightBuilt.wristRing,
    launchFlashMesh,
    launchFlashMat,
    leftArmRestPos: leftBuilt.armGroup.position.clone(),
    rightArmRestPos: rightBuilt.armGroup.position.clone(),
    leftArmRestRot: leftBuilt.armGroup.rotation.clone(),
    rightArmRestRot: rightBuilt.armGroup.rotation.clone(),
  };
  group.userData.jettBladeStormRig = rigData;

  // Centered viewmodel frame so the 5-kunai arc symmetrically cradles the crosshair
  const restPos: [number, number, number] = [0.0, -0.075, -0.34];
  const restRot: [number, number, number] = [0.0, 0.0, 0.0];

  return {
    group,
    muzzleFlash,
    weaponBodyGroup,
    rightArmGroup: rightBuilt.armGroup,
    leftArmGroup: leftBuilt.armGroup,
    magazineGroup,
    boltGroup,
    weaponCategory: 'melee',
    skinId: 'jett_blade_storm',
    skinPattern: 'kuronami',
    skinCacheKey: 'jett_blade_storm_v1',
    restPos,
    restRot,
    adsPos: restPos,
    adsRot: restRot,
    leftArmBasePos: leftBuilt.armGroup.position.clone(),
    rightArmBasePos: rightBuilt.armGroup.position.clone(),
    hasRealVmesh: true,
    hasRealGlb: false,
  };
}

/**
 * Updates the 5 hovering kunai slots (visible count 0..5), levitation shimmer,
 * hand-flick throwing motion, launch wind-ring flash, and kill-refill pop-in!
 */
export function updateJettBladeStormViewModel(
  vm: WeaponViewModel | null,
  state: JettBladeStormAnimState
): void {
  if (!vm) return;
  const rig = vm.group.userData.jettBladeStormRig as JettBladeStormRigData | undefined;
  if (!rig) return;

  const clampedCount = Math.max(
    0,
    Math.min(JETT_BLADE_STORM_MAX_KNIVES, Math.floor(state.knivesRemaining))
  );
  const dt = Math.max(0.001, Math.min(0.05, state.dt));
  const t = state.timeSec;
  const throwEnv = Math.sin(Math.max(0, Math.min(1, state.throwProgress)) * Math.PI);
  const refillEnv = Math.max(0, Math.min(1, state.refillPulse));

  // Animate each of the 5 floating kunai slots according to remaining count
  for (let i = 0; i < rig.kunaiSlots.length; i++) {
    const slot = rig.kunaiSlots[i];
    const cfg = JETT_KUNAI_SLOT_REST_OFFSETS[i];
    const shouldBeVisible = clampedCount >= JETT_KUNAI_SLOT_THRESHOLDS[i];

    slot.visible = shouldBeVisible;
    if (!shouldBeVisible) {
      rig.kunaiScales[i] = 0.01;
      continue;
    }

    // Crisp spring-in when activating X or refilling to 5 on kill
    const targetScale = 1.06 + refillEnv * 0.24;
    rig.kunaiScales[i] = THREE.MathUtils.damp(rig.kunaiScales[i], targetScale, 20, dt);
    slot.scale.setScalar(rig.kunaiScales[i]);

    const phase = t * 3.4 + i * 1.15;
    const hoverY = Math.sin(phase) * 0.0095;
    const hoverX = Math.cos(phase * 0.72) * 0.0045;
    const hoverRoll = Math.sin(phase * 0.9) * 0.085;
    const refillSpin = refillEnv * Math.PI * 1.8 * (i % 2 === 0 ? 1 : -1);
    const throwForwardZ = throwEnv * -0.022;

    slot.position.set(
      cfg.pos[0] + hoverX,
      cfg.pos[1] + hoverY + refillEnv * 0.025,
      cfg.pos[2] + throwForwardZ
    );
    slot.rotation.set(
      cfg.rot[0] + Math.sin(phase * 0.6) * 0.035 - throwEnv * 0.08,
      cfg.rot[1],
      cfg.rot[2] + hoverRoll + refillSpin
    );

    const aura = rig.kunaiAuras[i];
    if (aura) {
      aura.rotation.y = t * 5.2 + i * 1.4;
      const mat = aura.material as THREE.MeshBasicMaterial;
      mat.opacity = 0.2 + Math.sin(phase * 1.3) * 0.06 + refillEnv * 0.35 + throwEnv * 0.2;
    }
  }

  // Hand flick / thrust choreography on LMB single throw or RMB all-knives burst
  const leftThrow =
    state.throwHand === 'left' || state.throwHand === 'both' ? throwEnv : 0;
  const rightThrow =
    state.throwHand === 'right' || state.throwHand === 'both' ? throwEnv : 0;
  const burstMult = state.throwHand === 'both' ? 1.45 : 1.0;

  if (vm.leftArmGroup) {
    vm.leftArmGroup.position.set(
      rig.leftArmRestPos.x + leftThrow * 0.048 * burstMult,
      rig.leftArmRestPos.y + leftThrow * 0.045 * burstMult + Math.sin(t * 2.4) * 0.003,
      rig.leftArmRestPos.z - leftThrow * 0.135 * burstMult
    );
    vm.leftArmGroup.rotation.set(
      rig.leftArmRestRot.x - leftThrow * 0.42 * burstMult,
      rig.leftArmRestRot.y - leftThrow * 0.24 * burstMult,
      rig.leftArmRestRot.z + leftThrow * 0.28 * burstMult
    );
  }
  if (vm.rightArmGroup) {
    vm.rightArmGroup.position.set(
      rig.rightArmRestPos.x - rightThrow * 0.048 * burstMult,
      rig.rightArmRestPos.y + rightThrow * 0.045 * burstMult + Math.sin(t * 2.4 + 1.2) * 0.003,
      rig.rightArmRestPos.z - rightThrow * 0.135 * burstMult
    );
    vm.rightArmGroup.rotation.set(
      rig.rightArmRestRot.x - rightThrow * 0.42 * burstMult,
      rig.rightArmRestRot.y + rightThrow * 0.24 * burstMult,
      rig.rightArmRestRot.z - rightThrow * 0.28 * burstMult
    );
  }

  // Spin wrist wind-aura rings continuously (faster during throw or refill!)
  const ringSpinBoost = 1 + throwEnv * 4.0 + refillEnv * 3.5;
  rig.leftWristRing.rotation.z += dt * 3.8 * ringSpinBoost;
  rig.rightWristRing.rotation.z -= dt * 3.8 * ringSpinBoost;
  const ringOpacity = 0.36 + throwEnv * 0.4 + refillEnv * 0.42;
  (rig.leftWristRing.material as THREE.MeshBasicMaterial).opacity = ringOpacity;
  (rig.rightWristRing.material as THREE.MeshBasicMaterial).opacity = ringOpacity;

  // Brief cyan wind-burst ring flash right at launch point
  if (throwEnv > 0.04) {
    rig.launchFlashMesh.visible = true;
    const flashX =
      state.throwHand === 'left' ? -0.11 : state.throwHand === 'right' ? 0.11 : 0.0;
    rig.launchFlashMesh.position.set(flashX, 0.015, -0.22 - (1 - state.throwProgress) * 0.14);
    const s = (0.7 + (1 - state.throwProgress) * 1.45) * (state.throwHand === 'both' ? 1.55 : 1.0);
    rig.launchFlashMesh.scale.setScalar(s);
    rig.launchFlashMesh.rotation.z = t * 10.0;
    rig.launchFlashMat.opacity = Math.min(0.88, throwEnv * 0.85);
  } else {
    rig.launchFlashMesh.visible = false;
    rig.launchFlashMat.opacity = 0;
  }
}
