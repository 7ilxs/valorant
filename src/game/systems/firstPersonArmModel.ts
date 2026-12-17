import * as THREE from 'three';

export type FirstPersonArmArchetype = 'rifle' | 'pistol' | 'knife';

export interface FirstPersonArmMaterials {
  rightSleeveMat: THREE.Material;
  leftSleeveMat: THREE.Material;
  cuffMat: THREE.Material;
  gloveMat: THREE.Material;
  padMat: THREE.Material;
  knuckleTrimMat: THREE.Material;
  skinMat: THREE.Material;
  accessoryMat: THREE.Material;
  fingerlessGloves: boolean;
  bareKnifeLeftHand: boolean;
  shadowStraps?: boolean;
}

export interface BuildFirstPersonArmsOptions {
  archetype: FirstPersonArmArchetype;
  rightGripPos: readonly [number, number, number];
  leftSupportPos: readonly [number, number, number] | null;
  materials: FirstPersonArmMaterials;
}

export interface BuiltFirstPersonArms {
  rightArmGroup: THREE.Group;
  leftArmGroup: THREE.Group | null;
  proceduralRightParts: THREE.Object3D[];
  proceduralLeftParts: THREE.Object3D[];
  /** Rear-most local Z coordinate of the right sleeve (always far behind camera so no cutoff seam shows). */
  rightSleeveRearZ: number;
  /** Rear-most local Z coordinate of the left sleeve when present. */
  leftSleeveRearZ: number | null;
}

/**
 * Smooth anatomical forearm-to-upper-arm continuous sleeve geometry.
 * Local +Y runs from wrist (y = 0) straight back along the forearm & past the elbow (y = +length)
 * so that orienting local +Y along the wrist->shoulder vector anchors the wrist at the exact origin
 * and extends far behind the camera near-plane with ZERO visible rear cutoff seam.
 */
export function createContinuousForearmGeometry(
  wristRadius: number,
  midForearmRadius: number,
  elbowRadius: number,
  length: number
): THREE.BufferGeometry {
  const pts: THREE.Vector2[] = [
    new THREE.Vector2(wristRadius * 0.86, -0.014),
    new THREE.Vector2(wristRadius * 0.98, 0.0),
    new THREE.Vector2(wristRadius * 1.05, length * 0.07),
    new THREE.Vector2(THREE.MathUtils.lerp(wristRadius, midForearmRadius, 0.55), length * 0.19),
    new THREE.Vector2(midForearmRadius * 1.03, length * 0.34),
    new THREE.Vector2(THREE.MathUtils.lerp(midForearmRadius, elbowRadius, 0.65), length * 0.52),
    new THREE.Vector2(elbowRadius * 1.02, length * 0.72),
    new THREE.Vector2(elbowRadius * 1.08, length * 0.88),
    new THREE.Vector2(elbowRadius * 1.12, length),
    new THREE.Vector2(0.002, length),
  ];
  const geo = new THREE.LatheGeometry(pts, 20);
  // Subtle anatomical forearm oval cross-section (wider across radius/ulna than volar/dorsal)
  geo.scale(1.04, 1.0, 0.84);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds a sleek contoured palm mesh (trapezoidal metacarpal arch with beveled edges,
 * narrower at wrist and gently flared across the knuckle line) instead of a boxy pill.
 */
function createContouredPalmGeometry(width: number, length: number, thickness: number): THREE.BufferGeometry {
  const hwWrist = width * 0.39;
  const hwKnuckle = width * 0.52;
  const halfL = length * 0.5;
  const shape = new THREE.Shape();
  shape.moveTo(-hwWrist, -halfL);
  shape.quadraticCurveTo(-hwKnuckle * 1.04, 0, -hwKnuckle * 0.96, halfL * 0.88);
  shape.quadraticCurveTo(-hwKnuckle * 0.4, halfL * 1.04, 0, halfL * 1.02);
  shape.quadraticCurveTo(hwKnuckle * 0.45, halfL * 1.0, hwKnuckle * 0.94, halfL * 0.82);
  shape.quadraticCurveTo(hwKnuckle * 1.02, -halfL * 0.08, hwWrist, -halfL);
  shape.quadraticCurveTo(0, -halfL * 1.08, -hwWrist, -halfL);

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: thickness,
    bevelEnabled: true,
    bevelThickness: thickness * 0.44,
    bevelSize: width * 0.075,
    bevelSegments: 3,
    curveSegments: 8,
  });
  geo.center();
  // Map shape +Y (wrist -> knuckles) onto -Z (forward) and extrusion thickness onto Y (dorsal/volar)
  geo.rotateX(-Math.PI / 2);
  geo.computeVertexNormals();
  return geo;
}

interface FingerCurlSpec {
  xOffset: number;
  yOffset: number;
  zOffset: number;
  lengthScale: number;
  radius: number;
  splayY: number;
  rollZ: number;
  mcpPitch: number; // bend at knuckle (negative curls downward toward palm)
  pipPitch: number; // bend at middle joint
  dipPitch: number; // bend at fingertip joint
}

/**
 * Builds an articulated 3-phalanx anatomical finger (MCP knuckle -> proximal -> PIP -> middle -> DIP -> tapered fingertip).
 * Local forward axis of the extended finger is -Z; negative X rotation curls naturally downward into the palm.
 */
function buildArticulatedFinger(
  spec: FingerCurlSpec,
  baseMat: THREE.Material,
  midMat: THREE.Material,
  tipMat: THREE.Material,
  knuckleMat: THREE.Material
): THREE.Group {
  const r = spec.radius;
  const proxLen = 0.031 * spec.lengthScale;
  const midLen = 0.022 * spec.lengthScale;
  const distLen = 0.017 * spec.lengthScale;

  const root = new THREE.Group();
  root.position.set(spec.xOffset, spec.yOffset, spec.zOffset);
  root.rotation.order = 'YXZ';
  root.rotation.y = spec.splayY;
  root.rotation.z = spec.rollZ;

  // Rounded MCP knuckle dome seamlessly bridging palm to finger
  const mcpJoint = new THREE.Mesh(new THREE.SphereGeometry(r * 1.12, 10, 8), knuckleMat);
  root.add(mcpJoint);

  // Proximal phalanx pivot
  const proxPivot = new THREE.Group();
  proxPivot.rotation.x = spec.mcpPitch;
  root.add(proxPivot);

  const proxMesh = new THREE.Mesh(new THREE.CapsuleGeometry(r * 0.98, proxLen, 6, 10), baseMat);
  proxMesh.rotation.x = Math.PI / 2;
  proxMesh.position.z = -proxLen * 0.52;
  proxPivot.add(proxMesh);

  // PIP joint & middle phalanx
  const pipPivot = new THREE.Group();
  pipPivot.position.z = -proxLen * 1.02;
  pipPivot.rotation.x = spec.pipPitch;
  proxPivot.add(pipPivot);

  const pipJoint = new THREE.Mesh(new THREE.SphereGeometry(r * 0.94, 8, 8), midMat);
  pipPivot.add(pipJoint);

  const midMesh = new THREE.Mesh(new THREE.CapsuleGeometry(r * 0.88, midLen, 6, 10), midMat);
  midMesh.rotation.x = Math.PI / 2;
  midMesh.position.z = -midLen * 0.52;
  pipPivot.add(midMesh);

  // DIP joint & tapered fingertip
  const dipPivot = new THREE.Group();
  dipPivot.position.z = -midLen * 1.0;
  dipPivot.rotation.x = spec.dipPitch;
  pipPivot.add(dipPivot);

  const distMesh = new THREE.Mesh(new THREE.CapsuleGeometry(r * 0.78, distLen, 6, 10), tipMat);
  distMesh.rotation.x = Math.PI / 2;
  distMesh.position.z = -distLen * 0.48;
  dipPivot.add(distMesh);

  return root;
}

/**
 * Builds an articulated 2-segment opposable thumb with sculpted thenar muscle pad.
 */
function buildArticulatedThumb(
  side: 'left' | 'right',
  basePos: readonly [number, number, number],
  baseRot: readonly [number, number, number],
  ipBendX: number,
  ipBendY: number,
  baseMat: THREE.Material,
  tipMat: THREE.Material,
  scale = 1.0
): THREE.Group {
  const s = side === 'right' ? 1 : -1;
  const thumbRoot = new THREE.Group();
  thumbRoot.position.set(basePos[0], basePos[1], basePos[2]);
  thumbRoot.rotation.order = 'YXZ';
  thumbRoot.rotation.set(baseRot[0], baseRot[1], baseRot[2]);

  // Sculpted thenar muscle pad merging thumb smoothly into palm
  const thenar = new THREE.Mesh(new THREE.SphereGeometry(0.0175 * scale, 10, 8), baseMat);
  thenar.scale.set(0.95, 0.78, 1.35);
  thenar.position.set(s * 0.005 * scale, -0.004 * scale, 0.012 * scale);
  thumbRoot.add(thenar);

  const proxLen = 0.028 * scale;
  const prox = new THREE.Mesh(new THREE.CapsuleGeometry(0.0086 * scale, proxLen, 6, 10), baseMat);
  prox.rotation.x = Math.PI / 2;
  prox.position.z = -proxLen * 0.52;
  thumbRoot.add(prox);

  const ipPivot = new THREE.Group();
  ipPivot.position.z = -proxLen * 1.02;
  ipPivot.rotation.set(ipBendX, ipBendY, 0);
  thumbRoot.add(ipPivot);

  const ipJoint = new THREE.Mesh(new THREE.SphereGeometry(0.0082 * scale, 8, 8), tipMat);
  ipPivot.add(ipJoint);

  const distLen = 0.022 * scale;
  const dist = new THREE.Mesh(new THREE.CapsuleGeometry(0.0074 * scale, distLen, 6, 10), tipMat);
  dist.rotation.x = Math.PI / 2;
  dist.position.z = -distLen * 0.48;
  ipPivot.add(dist);

  return thumbRoot;
}

/**
 * Builds a seamless forearm + angled cuff + wrist joint anchored at `wristPos`
 * extending straight along `backDir` (normalized wrist -> shoulder vector) by `sleeveLength`.
 */
function buildSeamlessForearmAssembly(
  wristPos: THREE.Vector3,
  backDir: THREE.Vector3,
  sleeveLength: number,
  sleeveMat: THREE.Material,
  cuffMat: THREE.Material,
  wristMat: THREE.Material,
  accessoryMat: THREE.Material,
  opts?: {
    wristRadius?: number;
    midRadius?: number;
    elbowRadius?: number;
    showGauntletPlate?: boolean;
    shadowStraps?: boolean;
  }
): { group: THREE.Group; rearZ: number } {
  const armAssembly = new THREE.Group();
  const dir = backDir.clone().normalize();
  const wristR = opts?.wristRadius ?? 0.028;
  const midR = opts?.midRadius ?? 0.043;
  const elbowR = opts?.elbowRadius ?? 0.056;

  // Orient local +Y along `dir` (from wrist back toward elbow/shoulder behind camera)
  const quat = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
  armAssembly.position.copy(wristPos);
  armAssembly.quaternion.copy(quat);

  // 1. Overlapping rounded wrist bridge so palm-to-wrist joint NEVER exposes a seam
  const wristBridge = new THREE.Mesh(new THREE.SphereGeometry(wristR * 0.96, 12, 10), wristMat);
  wristBridge.scale.set(1.06, 1.0, 0.78);
  wristBridge.position.y = 0.004;
  armAssembly.add(wristBridge);

  // 2. Tapered glove/skin wrist collar
  const wristCollar = new THREE.Mesh(
    new THREE.CylinderGeometry(wristR * 1.04, wristR * 0.92, 0.058, 16),
    wristMat
  );
  wristCollar.scale.set(1.04, 1.0, 0.82);
  wristCollar.position.y = 0.028;
  armAssembly.add(wristCollar);

  // 3. Long continuous forearm + elbow + upper-arm sleeve (extends deep behind camera!)
  const forearmMesh = new THREE.Mesh(
    createContinuousForearmGeometry(wristR * 1.06, midR, elbowR, sleeveLength),
    sleeveMat
  );
  forearmMesh.position.y = 0.048;
  armAssembly.add(forearmMesh);

  // 4. Sculpted tactical cuff rim wrapping seamlessly over wrist-to-sleeve transition
  const cuffRing = new THREE.Mesh(
    new THREE.TorusGeometry(wristR * 1.12, 0.0068, 8, 20),
    cuffMat
  );
  cuffRing.rotation.x = Math.PI / 2;
  cuffRing.scale.set(1.06, 0.84, 1.0);
  cuffRing.position.y = 0.056;
  armAssembly.add(cuffRing);

  const cuffBand = new THREE.Mesh(
    new THREE.CylinderGeometry(wristR * 1.16, wristR * 1.08, 0.032, 18),
    cuffMat
  );
  cuffBand.scale.set(1.05, 1.0, 0.84);
  cuffBand.position.y = 0.068;
  armAssembly.add(cuffBand);

  // Optional VALORANT-style angled dorsal gauntlet armor plate (seen clearly in knife & rifle references)
  if (opts?.showGauntletPlate) {
    const plateShape = new THREE.Shape();
    plateShape.moveTo(0, 0.034);
    plateShape.lineTo(0.017, 0.010);
    plateShape.lineTo(0.012, -0.024);
    plateShape.lineTo(-0.012, -0.024);
    plateShape.lineTo(-0.017, 0.010);
    plateShape.closePath();
    const plateGeo = new THREE.ExtrudeGeometry(plateShape, {
      depth: 0.005,
      bevelEnabled: true,
      bevelThickness: 0.002,
      bevelSize: 0.002,
      bevelSegments: 2,
    });
    plateGeo.center();
    const plateMesh = new THREE.Mesh(plateGeo, accessoryMat);
    plateMesh.position.set(0, 0.062, wristR * 0.92);
    plateMesh.rotation.x = -0.14;
    armAssembly.add(plateMesh);
  }

  if (opts?.shadowStraps) {
    for (let s = 0; s < 3; s++) {
      const band = new THREE.Mesh(
        new THREE.TorusGeometry(wristR * (1.16 + s * 0.12), 0.0046, 6, 18),
        cuffMat
      );
      band.rotation.x = Math.PI / 2;
      band.scale.set(1.04, 0.84, 1.0);
      band.position.y = 0.095 + s * 0.058;
      armAssembly.add(band);
    }
  }

  const rearPoint = wristPos.clone().addScaledVector(dir, sleeveLength + 0.048);
  return { group: armAssembly, rearZ: rearPoint.z };
}

/**
 * Builds the Rifle / SMG / Shotgun / Sniper / Heavy LEFT support hand cradling the handguard
 * (matches Reference Image 1: thumb riding up the left side of the handguard, 4 fingers curled underneath).
 */
function buildRifleLeftHand(mats: FirstPersonArmMaterials): THREE.Group {
  const hand = new THREE.Group();
  const palmMat = mats.gloveMat;
  const fingerTipMat = mats.fingerlessGloves ? mats.skinMat : mats.padMat;
  const fingerMidMat = mats.fingerlessGloves ? mats.gloveMat : mats.gloveMat;

  // Palm cradles underside & left flank of handguard (tilted upward-inward)
  const palm = new THREE.Mesh(createContouredPalmGeometry(0.068, 0.072, 0.017), palmMat);
  palm.position.set(-0.010, -0.004, -0.010);
  palm.rotation.set(0.16, 0.12, -0.68);
  hand.add(palm);

  // Subtle dorsal knuckle pad
  const knuckleRidge = new THREE.Mesh(new THREE.CapsuleGeometry(0.0085, 0.044, 6, 10), mats.knuckleTrimMat);
  knuckleRidge.rotation.set(0.12, 0.14, Math.PI / 2 - 0.68);
  knuckleRidge.position.set(-0.022, -0.005, -0.036);
  hand.add(knuckleRidge);

  // 4 fingers curling cleanly underneath the handguard (+X/+Y side)
  const specs: FingerCurlSpec[] = [
    { xOffset: 0.002, yOffset: -0.016, zOffset: -0.036, lengthScale: 0.96, radius: 0.0076, splayY: -0.18, rollZ: 1.18, mcpPitch: -0.62, pipPitch: -0.78, dipPitch: -0.42 },
    { xOffset: 0.006, yOffset: -0.022, zOffset: -0.026, lengthScale: 1.04, radius: 0.0078, splayY: -0.14, rollZ: 1.24, mcpPitch: -0.68, pipPitch: -0.82, dipPitch: -0.46 },
    { xOffset: 0.007, yOffset: -0.026, zOffset: -0.015, lengthScale: 0.96, radius: 0.0072, splayY: -0.10, rollZ: 1.28, mcpPitch: -0.72, pipPitch: -0.85, dipPitch: -0.48 },
    { xOffset: 0.006, yOffset: -0.028, zOffset: -0.004, lengthScale: 0.80, radius: 0.0064, splayY: -0.05, rollZ: 1.32, mcpPitch: -0.76, pipPitch: -0.88, dipPitch: -0.45 },
  ];
  for (const sp of specs) {
    hand.add(buildArticulatedFinger(sp, palmMat, fingerMidMat, fingerTipMat, mats.knuckleTrimMat));
  }

  // Iconic Image-1 Left Thumb pressing upward & forward along the left side of the handguard!
  const thumb = buildArticulatedThumb(
    'left',
    [-0.014, 0.010, -0.004],
    [0.34, -0.14, -0.22],
    -0.22,
    -0.12,
    mats.fingerlessGloves ? mats.skinMat : palmMat,
    fingerTipMat,
    1.12
  );
  hand.add(thumb);

  return hand;
}

/**
 * Builds the Pistol two-handed thumbs-forward LEFT support hand
 * (matches Reference Image 2: gloved left hand cupped snugly around right hand,
 * left thumb riding forward & slightly up along the left side of the pistol frame).
 */
function buildPistolLeftSupportHand(mats: FirstPersonArmMaterials): THREE.Group {
  const hand = new THREE.Group();
  const palmMat = mats.gloveMat;
  const tipMat = mats.fingerlessGloves ? mats.skinMat : mats.padMat;

  // Cupped left palm hugging the left side of the pistol grip
  const palm = new THREE.Mesh(createContouredPalmGeometry(0.068, 0.072, 0.017), palmMat);
  palm.position.set(-0.010, -0.006, -0.004);
  palm.rotation.set(0.24, -0.18, -1.12);
  hand.add(palm);

  const knuckleBar = new THREE.Mesh(new THREE.CapsuleGeometry(0.009, 0.044, 6, 10), mats.knuckleTrimMat);
  knuckleBar.position.set(-0.014, -0.014, -0.032);
  knuckleBar.rotation.set(0.22, -0.12, 0.34);
  hand.add(knuckleBar);

  // 4 fingers wrapping cleanly across the front of the grip over the right hand
  const specs: FingerCurlSpec[] = [
    { xOffset: -0.006, yOffset: 0.006, zOffset: -0.034, lengthScale: 0.95, radius: 0.0076, splayY: -0.45, rollZ: 1.48, mcpPitch: -0.78, pipPitch: -0.82, dipPitch: -0.45 },
    { xOffset: -0.007, yOffset: -0.008, zOffset: -0.032, lengthScale: 1.03, radius: 0.0078, splayY: -0.44, rollZ: 1.48, mcpPitch: -0.82, pipPitch: -0.86, dipPitch: -0.48 },
    { xOffset: -0.007, yOffset: -0.021, zOffset: -0.028, lengthScale: 0.95, radius: 0.0072, splayY: -0.42, rollZ: 1.46, mcpPitch: -0.84, pipPitch: -0.88, dipPitch: -0.48 },
    { xOffset: -0.006, yOffset: -0.033, zOffset: -0.022, lengthScale: 0.80, radius: 0.0064, splayY: -0.38, rollZ: 1.44, mcpPitch: -0.86, pipPitch: -0.88, dipPitch: -0.46 },
  ];
  for (const sp of specs) {
    hand.add(buildArticulatedFinger(sp, palmMat, palmMat, tipMat, mats.knuckleTrimMat));
  }

  // Iconic Image-2 Forward Thumb along the left frame right below the slide!
  const thumb = buildArticulatedThumb(
    'left',
    [-0.008, 0.020, -0.002],
    [0.24, -0.10, -0.26],
    -0.14,
    -0.08,
    mats.fingerlessGloves ? mats.skinMat : palmMat,
    tipMat,
    1.14
  );
  hand.add(thumb);

  return hand;
}

/**
 * Builds the Right Firing Hand gripping a rifle or pistol grip cleanly.
 */
function buildRightGunGripHand(
  mats: FirstPersonArmMaterials,
  isPistol: boolean
): THREE.Group {
  const hand = new THREE.Group();
  const palmMat = mats.gloveMat;
  const tipMat = mats.fingerlessGloves ? mats.skinMat : mats.padMat;

  // Sculpted dorsal palm on the right flank of the pistol grip
  const palm = new THREE.Mesh(createContouredPalmGeometry(0.068, 0.072, 0.017), palmMat);
  palm.position.set(0.012, -0.004, -0.005);
  palm.rotation.set(isPistol ? 0.14 : 0.18, isPistol ? 0.16 : 0.12, isPistol ? 1.18 : 1.24);
  hand.add(palm);

  const knuckleBar = new THREE.Mesh(new THREE.CapsuleGeometry(0.009, 0.042, 6, 10), mats.knuckleTrimMat);
  knuckleBar.position.set(0.018, -0.006, -0.030);
  knuckleBar.rotation.set(0.18, 0.14, -0.28);
  hand.add(knuckleBar);

  // Trigger finger extended along receiver frame / trigger guard
  const triggerFinger = buildArticulatedFinger(
    {
      xOffset: 0.016,
      yOffset: 0.014,
      zOffset: -0.028,
      lengthScale: 0.96,
      radius: 0.0072,
      splayY: 0.24,
      rollZ: -1.12,
      mcpPitch: -0.18,
      pipPitch: -0.28,
      dipPitch: -0.22,
    },
    palmMat,
    palmMat,
    tipMat,
    mats.knuckleTrimMat
  );
  hand.add(triggerFinger);

  // 3 lower fingers wrapped around the grip
  const gripSpecs: FingerCurlSpec[] = [
    { xOffset: 0.012, yOffset: -0.004, zOffset: -0.030, lengthScale: 1.02, radius: 0.0076, splayY: 0.42, rollZ: -1.46, mcpPitch: -0.85, pipPitch: -0.92, dipPitch: -0.55 },
    { xOffset: 0.011, yOffset: -0.017, zOffset: -0.026, lengthScale: 0.94, radius: 0.0072, splayY: 0.40, rollZ: -1.44, mcpPitch: -0.88, pipPitch: -0.94, dipPitch: -0.55 },
    { xOffset: 0.010, yOffset: -0.029, zOffset: -0.020, lengthScale: 0.78, radius: 0.0064, splayY: 0.36, rollZ: -1.40, mcpPitch: -0.90, pipPitch: -0.94, dipPitch: -0.52 },
  ];
  for (const sp of gripSpecs) {
    hand.add(buildArticulatedFinger(sp, palmMat, palmMat, tipMat, mats.knuckleTrimMat));
  }

  // Right thumb seated high on rear-left tang
  const thumb = buildArticulatedThumb(
    'right',
    [-0.006, 0.018, 0.004],
    [0.14, 0.28, 0.38],
    -0.28,
    0.16,
    mats.fingerlessGloves ? mats.skinMat : palmMat,
    tipMat,
    1.08
  );
  hand.add(thumb);

  return hand;
}

/**
 * Builds the Knife LEFT Open/Relaxed Tactical Guard Hand
 * (directly modeled after Reference Image 3: sleek dorsal hand angling right-upward from bottom-left,
 * 4 graduated gently curved fingers with natural relaxation cascade, abducted curved thumb below,
 * optional metallic ring accent on index/middle finger).
 */
function buildKnifeOpenLeftHand(mats: FirstPersonArmMaterials): THREE.Group {
  const hand = new THREE.Group();
  const handMat = mats.bareKnifeLeftHand ? mats.skinMat : mats.gloveMat;
  const knuckleMat = mats.bareKnifeLeftHand ? mats.skinMat : mats.knuckleTrimMat;
  const tipMat = mats.bareKnifeLeftHand || mats.fingerlessGloves ? mats.skinMat : mats.padMat;

  // Sculpted anatomical dorsal palm facing upward-right like Reference Image 3
  const palm = new THREE.Mesh(createContouredPalmGeometry(0.074, 0.080, 0.017), handMat);
  palm.position.set(0.002, 0.002, -0.036);
  palm.rotation.set(0.04, 0.0, 0.0);
  hand.add(palm);

  // Subtle metacarpal arch cushion bridging wrist to palm
  const heelPad = new THREE.Mesh(new THREE.SphereGeometry(0.021, 10, 8), handMat);
  heelPad.scale.set(1.22, 0.62, 1.05);
  heelPad.position.set(0.004, -0.004, -0.008);
  hand.add(heelPad);

  // 4 gracefully graduated relaxed fingers (index slightly straighter & forward -> pinky curled more inward, exact Image 3 silhouette!)
  // Remember on LEFT hand with dorsal side facing +Y and fingertips toward -Z:
  //   +X is the thumb/index (radial) side, -X is the pinky (ulnar) side!
  const openSpecs: FingerCurlSpec[] = [
    // Index finger (+X side, closest to thumb & viewer's center)
    { xOffset: 0.027, yOffset: 0.003, zOffset: -0.072, lengthScale: 1.02, radius: 0.0076, splayY: -0.10, rollZ: -0.06, mcpPitch: -0.26, pipPitch: -0.44, dipPitch: -0.26 },
    // Middle finger
    { xOffset: 0.009, yOffset: 0.005, zOffset: -0.076, lengthScale: 1.10, radius: 0.0078, splayY: -0.04, rollZ: 0.0, mcpPitch: -0.34, pipPitch: -0.52, dipPitch: -0.32 },
    // Ring finger
    { xOffset: -0.009, yOffset: 0.003, zOffset: -0.072, lengthScale: 1.00, radius: 0.0072, splayY: 0.04, rollZ: 0.05, mcpPitch: -0.44, pipPitch: -0.62, dipPitch: -0.36 },
    // Pinky finger (-X outer edge)
    { xOffset: -0.025, yOffset: -0.001, zOffset: -0.064, lengthScale: 0.80, radius: 0.0063, splayY: 0.12, rollZ: 0.10, mcpPitch: -0.52, pipPitch: -0.68, dipPitch: -0.38 },
  ];

  openSpecs.forEach((sp, idx) => {
    const fGroup = buildArticulatedFinger(sp, handMat, handMat, tipMat, knuckleMat);
    // Subtle metallic tactical ring on the index finger (inspired by Image 3's crisp silhouette!)
    if (idx === 0) {
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.0084, 0.0019, 8, 16), mats.accessoryMat);
      ring.position.set(0, -0.004, -0.015);
      ring.rotation.x = -0.24;
      fGroup.add(ring);
    }
    hand.add(fGroup);
  });

  // Relaxed opposable thumb angling downward & inward on the +X radial side (exact Image 3 pose!)
  const thumb = buildArticulatedThumb(
    'left',
    [0.032, -0.006, -0.026],
    [-0.24, -0.54, -0.42],
    -0.28,
    0.26,
    handMat,
    tipMat,
    1.12
  );
  hand.add(thumb);

  return hand;
}

/**
 * Builds the Knife RIGHT Combat Fist gripping the knife handle tightly
 * (directly modeled after Reference Image 3: sculpted dorsal knuckles visible in bottom-right,
 * 4 curled fingers locked under handle, thumb locked over top of grip/index knuckle).
 */
function buildKnifeRightFistHand(mats: FirstPersonArmMaterials): THREE.Group {
  const hand = new THREE.Group();
  const handMat = mats.bareKnifeLeftHand ? mats.skinMat : mats.gloveMat;
  const knuckleMat = mats.bareKnifeLeftHand ? mats.skinMat : mats.knuckleTrimMat;
  const tipMat = mats.bareKnifeLeftHand || mats.fingerlessGloves ? mats.skinMat : mats.padMat;

  // Sculpted dorsal fist body angled slightly toward viewer-left
  const palm = new THREE.Mesh(createContouredPalmGeometry(0.074, 0.076, 0.020), handMat);
  palm.position.set(0.004, 0.002, -0.030);
  palm.rotation.set(0.08, 0.14, 0.36);
  hand.add(palm);

  // 4 curled fist fingers wrapping tightly around the combat knife handle
  // On RIGHT hand with dorsal facing +Y, -X is radial (index/thumb) and +X is ulnar (pinky)
  const fistSpecs: FingerCurlSpec[] = [
    { xOffset: -0.022, yOffset: 0.004, zOffset: -0.062, lengthScale: 0.98, radius: 0.0080, splayY: 0.14, rollZ: 0.32, mcpPitch: -1.12, pipPitch: -1.18, dipPitch: -0.68 },
    { xOffset: -0.006, yOffset: 0.005, zOffset: -0.066, lengthScale: 1.04, radius: 0.0082, splayY: 0.12, rollZ: 0.34, mcpPitch: -1.18, pipPitch: -1.20, dipPitch: -0.68 },
    { xOffset: 0.011, yOffset: 0.001, zOffset: -0.063, lengthScale: 0.96, radius: 0.0076, splayY: 0.10, rollZ: 0.36, mcpPitch: -1.22, pipPitch: -1.22, dipPitch: -0.66 },
    { xOffset: 0.026, yOffset: -0.005, zOffset: -0.056, lengthScale: 0.80, radius: 0.0068, splayY: 0.06, rollZ: 0.38, mcpPitch: -1.24, pipPitch: -1.22, dipPitch: -0.62 },
  ];
  for (const sp of fistSpecs) {
    hand.add(buildArticulatedFinger(sp, handMat, handMat, tipMat, knuckleMat));
  }

  // Right thumb bracing tightly along the upper-left side of the knife bolster/grip
  const thumb = buildArticulatedThumb(
    'right',
    [-0.026, -0.004, -0.024],
    [0.06, 0.42, 0.42],
    -0.46,
    -0.18,
    handMat,
    tipMat,
    1.14
  );
  hand.add(thumb);

  return hand;
}

/**
 * Builds complete, VALORANT-authentic first-person right & left arms + sculpted hands
 * tailored to the 3 weapon archetypes (rifle, pistol, knife) with extended rear sleeves
 * so NO wrist gaps or elbow cutoff seams ever appear even during aggressive knife slashes.
 */
export function buildValorantFirstPersonArms(opts: BuildFirstPersonArmsOptions): BuiltFirstPersonArms {
  const { archetype, rightGripPos, leftSupportPos, materials } = opts;
  const [rgX, rgY, rgZ] = rightGripPos;

  const rightArmGroup = new THREE.Group();
  rightArmGroup.name = 'fp_right_arm_group';
  const proceduralRightParts: THREE.Object3D[] = [];

  let rightSleeveRearZ = rgZ + 0.5;

  if (archetype === 'knife') {
    // Knife Right Hand matching reference screenshot: compact dorsal fist gripping knife handle in bottom-right
    const wristPos = new THREE.Vector3(rgX + 0.014, rgY - 0.008, rgZ + 0.014);
    const backDir = new THREE.Vector3(0.50, -0.36, 0.79).normalize();
    const { group: forearm, rearZ } = buildSeamlessForearmAssembly(
      wristPos,
      backDir,
      0.86,
      materials.rightSleeveMat,
      materials.cuffMat,
      materials.bareKnifeLeftHand ? materials.skinMat : materials.gloveMat,
      materials.accessoryMat,
      { wristRadius: 0.027, midRadius: 0.041, elbowRadius: 0.054, showGauntletPlate: true, shadowStraps: materials.shadowStraps }
    );
    rightSleeveRearZ = rearZ;

    const fist = buildKnifeRightFistHand(materials);
    fist.position.set(rgX + 0.008, rgY - 0.004, rgZ + 0.014);
    fist.rotation.order = 'YXZ';
    fist.rotation.set(0.20, 0.56, 0.10);

    proceduralRightParts.push(forearm, fist);
    rightArmGroup.add(forearm, fist);
  } else if (archetype === 'pistol') {
    // Reference Image 2 Right Hand: straight behind pistol grip, forearm angling cleanly down-right off screen
    const wristPos = new THREE.Vector3(rgX + 0.018, rgY - 0.012, rgZ + 0.032);
    const backDir = new THREE.Vector3(0.32, -0.30, 0.90).normalize();
    const { group: forearm, rearZ } = buildSeamlessForearmAssembly(
      wristPos,
      backDir,
      0.74,
      materials.rightSleeveMat,
      materials.cuffMat,
      materials.gloveMat,
      materials.accessoryMat,
      { wristRadius: 0.0275, midRadius: 0.042, elbowRadius: 0.055, showGauntletPlate: false, shadowStraps: materials.shadowStraps }
    );
    rightSleeveRearZ = rearZ;

    const hand = buildRightGunGripHand(materials, true);
    hand.position.set(rgX, rgY, rgZ);
    proceduralRightParts.push(forearm, hand);
    rightArmGroup.add(forearm, hand);
  } else {
    // Reference Image 1 Right Hand: seated cleanly behind rifle/SMG/sniper pistol grip
    const wristPos = new THREE.Vector3(rgX + 0.020, rgY - 0.014, rgZ + 0.034);
    const backDir = new THREE.Vector3(0.30, -0.28, 0.91).normalize();
    const { group: forearm, rearZ } = buildSeamlessForearmAssembly(
      wristPos,
      backDir,
      0.72,
      materials.rightSleeveMat,
      materials.cuffMat,
      materials.gloveMat,
      materials.accessoryMat,
      { wristRadius: 0.028, midRadius: 0.043, elbowRadius: 0.056, showGauntletPlate: false, shadowStraps: materials.shadowStraps }
    );
    rightSleeveRearZ = rearZ;

    const hand = buildRightGunGripHand(materials, false);
    hand.position.set(rgX, rgY, rgZ);
    proceduralRightParts.push(forearm, hand);
    rightArmGroup.add(forearm, hand);
  }

  rightArmGroup.traverse((o) => {
    o.userData.isHandPart = true;
    o.userData.isProceduralArmFallback = true;
  });
  rightArmGroup.userData.isHandPart = true;

  // Build Left Arm & Hand
  let leftArmGroup: THREE.Group | null = null;
  const proceduralLeftParts: THREE.Object3D[] = [];
  let leftSleeveRearZ: number | null = null;

  if (leftSupportPos) {
    const [lsX, lsY, lsZ] = leftSupportPos;
    leftArmGroup = new THREE.Group();
    leftArmGroup.name = 'fp_left_arm_group';

    if (archetype === 'knife') {
      // Knife Left Guard Arm matching reference screenshot: enters steeply up-right from bottom-left corner
      const wristPos = new THREE.Vector3(lsX - 0.004, lsY - 0.006, lsZ + 0.004);
      const backDir = new THREE.Vector3(-0.56, -0.52, 0.65).normalize();
      const { group: forearm, rearZ } = buildSeamlessForearmAssembly(
        wristPos,
        backDir,
        0.88,
        materials.leftSleeveMat,
        materials.cuffMat,
        materials.bareKnifeLeftHand ? materials.skinMat : materials.gloveMat,
        materials.accessoryMat,
        { wristRadius: 0.0265, midRadius: 0.040, elbowRadius: 0.054, showGauntletPlate: true, shadowStraps: materials.shadowStraps }
      );
      leftSleeveRearZ = rearZ;

      const openHand = buildKnifeOpenLeftHand(materials);
      openHand.position.set(lsX, lsY, lsZ);
      openHand.rotation.order = 'YXZ';
      // Angle back-of-hand toward camera/up-left with thumb on inner-right/bottom and 4 fingers arching forward-right
      openHand.rotation.set(0.36, -0.68, -0.66);

      proceduralLeftParts.push(forearm, openHand);
      leftArmGroup.add(forearm, openHand);
    } else if (archetype === 'pistol') {
      // Reference Image 2 Left Support Arm: cupped tightly over right hand, thumb extended along frame
      const wristPos = new THREE.Vector3(lsX - 0.022, lsY - 0.014, lsZ + 0.032);
      const backDir = new THREE.Vector3(-0.46, -0.34, 0.82).normalize();
      const { group: forearm, rearZ } = buildSeamlessForearmAssembly(
        wristPos,
        backDir,
        0.76,
        materials.leftSleeveMat,
        materials.cuffMat,
        materials.gloveMat,
        materials.accessoryMat,
        { wristRadius: 0.027, midRadius: 0.042, elbowRadius: 0.055, showGauntletPlate: true, shadowStraps: materials.shadowStraps }
      );
      leftSleeveRearZ = rearZ;

      const supportHand = buildPistolLeftSupportHand(materials);
      supportHand.position.set(lsX, lsY, lsZ);

      proceduralLeftParts.push(forearm, supportHand);
      leftArmGroup.add(forearm, supportHand);
    } else {
      // Reference Image 1 Left Support Arm: enters from bottom-center-left, cradling handguard underside with thumb up left side
      const wristPos = new THREE.Vector3(lsX - 0.032, lsY - 0.018, lsZ + 0.038);
      const backDir = new THREE.Vector3(-0.50, -0.34, 0.79).normalize();
      const { group: forearm, rearZ } = buildSeamlessForearmAssembly(
        wristPos,
        backDir,
        0.76,
        materials.leftSleeveMat,
        materials.cuffMat,
        materials.gloveMat,
        materials.accessoryMat,
        { wristRadius: 0.0275, midRadius: 0.043, elbowRadius: 0.056, showGauntletPlate: true, shadowStraps: materials.shadowStraps }
      );
      leftSleeveRearZ = rearZ;

      const cradleHand = buildRifleLeftHand(materials);
      cradleHand.position.set(lsX, lsY, lsZ);

      proceduralLeftParts.push(forearm, cradleHand);
      leftArmGroup.add(forearm, cradleHand);
    }

    leftArmGroup.traverse((o) => {
      o.userData.isHandPart = true;
      o.userData.isProceduralArmFallback = true;
    });
    leftArmGroup.userData.isHandPart = true;
  }

  return {
    rightArmGroup,
    leftArmGroup,
    proceduralRightParts,
    proceduralLeftParts,
    rightSleeveRearZ,
    leftSleeveRearZ,
  };
}
