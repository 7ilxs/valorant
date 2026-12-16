import * as THREE from 'three';
import type { WeaponViewModel } from '../models';

export type ChamberSkillWeaponKind = 'headhunter' | 'tour_de_force';

interface ChamberPalette {
  champagneGold: THREE.MeshStandardMaterial;
  mirrorGold: THREE.MeshStandardMaterial;
  obsidianCarbon: THREE.MeshStandardMaterial;
  porcelainIvory: THREE.MeshStandardMaterial;
  radianiteGlow: THREE.MeshStandardMaterial;
  holoGlass: THREE.MeshStandardMaterial;
  holoReticle: THREE.MeshBasicMaterial;
  sleeveMat: THREE.MeshStandardMaterial;
  cuffGoldMat: THREE.MeshStandardMaterial;
  gloveMat: THREE.MeshStandardMaterial;
  knuckleMat: THREE.MeshStandardMaterial;
}

export interface ChamberAdsSightHandle {
  sightGroup: THREE.Group;
  leftWing: THREE.Group;
  rightWing: THREE.Group;
  holoGlassMat: THREE.MeshStandardMaterial;
  holoReticleMat: THREE.MeshBasicMaterial;
  reticleGroup: THREE.Group;
}

function createChamberPalette(): ChamberPalette {
  return {
    // Brushed 18k satin champagne gold for primary chamfered luxury chassis
    champagneGold: new THREE.MeshStandardMaterial({
      color: 0xeac25a,
      roughness: 0.2,
      metalness: 0.92,
      emissive: 0x5c420b,
      emissiveIntensity: 0.26,
    }),
    // Mirror-polished bright gold for beveled edges, filigree spines, sight rails, and muzzle teeth
    mirrorGold: new THREE.MeshStandardMaterial({
      color: 0xffe48a,
      roughness: 0.1,
      metalness: 0.96,
      emissive: 0x7c5a12,
      emissiveIntensity: 0.34,
    }),
    // Deep satin obsidian carbon alloy for sleek recessed channels and structural skeleton
    obsidianCarbon: new THREE.MeshStandardMaterial({
      color: 0x11151f,
      roughness: 0.46,
      metalness: 0.52,
      emissive: 0x090c14,
      emissiveIntensity: 0.18,
    }),
    // Architectural porcelain-ivory side armor inlays (signature Chamber haute-couture contrast)
    porcelainIvory: new THREE.MeshStandardMaterial({
      color: 0xf4f6fa,
      roughness: 0.28,
      metalness: 0.14,
      emissive: 0x262c38,
      emissiveIntensity: 0.14,
    }),
    // Luminous warm golden-amber Radianite energy slits & sight accents
    radianiteGlow: new THREE.MeshStandardMaterial({
      color: 0xfef08a,
      roughness: 0.14,
      metalness: 0.35,
      emissive: 0xf59e0b,
      emissiveIntensity: 1.5,
    }),
    // Translucent golden-tinted holographic optic glass pane (fades in smoothly during Headhunter ADS)
    holoGlass: new THREE.MeshStandardMaterial({
      color: 0xfef3c7,
      emissive: 0xf59e0b,
      emissiveIntensity: 0.45,
      roughness: 0.06,
      metalness: 0.15,
      transparent: true,
      opacity: 0.0,
      depthWrite: false,
      side: THREE.DoubleSide,
    }),
    // Razor-sharp glowing golden holographic sight reticle (activated on Headhunter ADS)
    holoReticle: new THREE.MeshBasicMaterial({
      color: 0xfde047,
      transparent: true,
      opacity: 0.0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
      fog: false,
    }),
    // Tailored French navy suit sleeve
    sleeveMat: new THREE.MeshStandardMaterial({
      color: 0x18223a,
      roughness: 0.64,
      metalness: 0.16,
      emissive: 0x0a0f1d,
      emissiveIntensity: 0.16,
    }),
    // Luxury timepiece cuff & gold sleeve trim
    cuffGoldMat: new THREE.MeshStandardMaterial({
      color: 0xf5c84c,
      roughness: 0.18,
      metalness: 0.92,
      emissive: 0x6b4d0e,
      emissiveIntensity: 0.3,
    }),
    // Tailored charcoal leather tactical glove
    gloveMat: new THREE.MeshStandardMaterial({
      color: 0x141923,
      roughness: 0.5,
      metalness: 0.26,
      emissive: 0x090c12,
      emissiveIntensity: 0.14,
    }),
    knuckleMat: new THREE.MeshStandardMaterial({
      color: 0x3b4456,
      roughness: 0.3,
      metalness: 0.64,
    }),
  };
}

function createGoldenMuzzleFlash(scale: number): THREE.Mesh {
  const outer = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.062 * scale, 0),
    new THREE.MeshBasicMaterial({
      color: 0xfacc15,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      fog: false,
    })
  );
  outer.scale.set(1.0, 1.0, 2.35);
  outer.visible = false;

  const core = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.034 * scale, 0),
    new THREE.MeshBasicMaterial({
      color: 0xfffbeb,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      fog: false,
    })
  );
  core.scale.set(1.0, 1.0, 1.9);
  core.visible = false;
  outer.add(core);
  outer.userData.coreMesh = core;

  return outer;
}

function addBox(
  parent: THREE.Object3D,
  w: number,
  h: number,
  d: number,
  mat: THREE.Material,
  x: number,
  y: number,
  z: number,
  rx = 0,
  ry = 0,
  rz = 0
): THREE.Mesh {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  mesh.position.set(x, y, z);
  if (rx !== 0 || ry !== 0 || rz !== 0) {
    mesh.rotation.set(rx, ry, rz);
  }
  parent.add(mesh);
  return mesh;
}

/**
 * Adds a sleek chamfered (octagonal-profile) angular bar along the Z axis by layering
 * a core beam with 45°-beveled corner strips — gives a luxury sculpted CNC-milled look
 * instead of plain boxy primitives.
 */
function addChamferedBarZ(
  parent: THREE.Object3D,
  w: number,
  h: number,
  d: number,
  chamfer: number,
  mat: THREE.Material,
  x: number,
  y: number,
  z: number
): void {
  const c = Math.min(chamfer, w * 0.35, h * 0.35);
  // Horizontal wide slab + vertical tall slab
  addBox(parent, w, h - c * 2, d, mat, x, y, z);
  addBox(parent, w - c * 2, h, d, mat, x, y, z);
  // 4 beveled 45-degree edge strips
  const diag = c * Math.SQRT2;
  const ox = w * 0.5 - c * 0.5;
  const oy = h * 0.5 - c * 0.5;
  for (const sx of [-1, 1] as const) {
    for (const sy of [-1, 1] as const) {
      addBox(
        parent,
        diag,
        c * 0.65,
        d,
        mat,
        x + sx * ox,
        y + sy * oy,
        z,
        0,
        0,
        sx * sy * (-Math.PI / 4)
      );
    }
  }
}

function buildChamberArmPair(
  kind: ChamberSkillWeaponKind,
  pal: ChamberPalette
): { rightArmGroup: THREE.Group; leftArmGroup: THREE.Group } {
  const isPistol = kind === 'headhunter';

  // Right trigger-hand forearm + luxury gold cuff + sculpted glove
  const rightArmGroup = new THREE.Group();
  const rgX = isPistol ? 0.008 : 0.01;
  const rgY = isPistol ? -0.068 : -0.072;
  const rgZ = isPistol ? -0.018 : -0.025;

  const rightForearm = new THREE.Mesh(
    new THREE.CylinderGeometry(0.027, 0.04, 0.34, 10),
    pal.sleeveMat
  );
  rightForearm.rotation.set(Math.PI / 2 - 0.16, 0, -0.22);
  rightForearm.position.set(rgX + 0.052, rgY - 0.048, rgZ + 0.165);
  rightArmGroup.add(rightForearm);

  const rightCuff = new THREE.Mesh(
    new THREE.CylinderGeometry(0.0295, 0.0315, 0.02, 10),
    pal.cuffGoldMat
  );
  rightCuff.rotation.copy(rightForearm.rotation);
  rightCuff.position.set(rgX + 0.021, rgY - 0.022, rgZ + 0.052);
  rightArmGroup.add(rightCuff);

  // Subtle gold French cufflink stripe & luxury watch bezel
  addBox(rightArmGroup, 0.044, 0.054, 0.06, pal.gloveMat, rgX, rgY, rgZ, 0.24, 0, 0);
  addBox(rightArmGroup, 0.047, 0.014, 0.036, pal.knuckleMat, rgX, rgY + 0.018, rgZ - 0.014, 0.24, 0, 0);
  addBox(rightArmGroup, 0.012, 0.012, 0.04, pal.cuffGoldMat, rgX + 0.02, rgY + 0.011, rgZ + 0.032);

  rightArmGroup.traverse((o) => {
    o.userData.isHandPart = true;
  });
  rightArmGroup.userData.isHandPart = true;

  // Left support arm
  const leftArmGroup = new THREE.Group();
  const lsX = isPistol ? -0.022 : -0.032;
  const lsY = isPistol ? -0.078 : -0.056;
  const lsZ = isPistol ? -0.048 : -0.34;

  const leftForearm = new THREE.Mesh(
    new THREE.CylinderGeometry(0.026, 0.039, 0.38, 10),
    pal.sleeveMat
  );
  if (isPistol) {
    leftForearm.rotation.set(Math.PI / 2 - 0.15, 0, 0.42);
    leftForearm.position.set(lsX - 0.085, lsY - 0.045, lsZ + 0.16);
  } else {
    leftForearm.rotation.set(Math.PI / 2 - 0.08, 0, 0.52);
    leftForearm.position.set(lsX - 0.125, lsY - 0.058, lsZ + 0.19);
  }
  leftArmGroup.add(leftForearm);

  const leftCuff = new THREE.Mesh(
    new THREE.CylinderGeometry(0.0285, 0.0305, 0.02, 10),
    pal.cuffGoldMat
  );
  leftCuff.rotation.copy(leftForearm.rotation);
  leftCuff.position.set(
    isPistol ? lsX - 0.036 : lsX - 0.056,
    isPistol ? lsY - 0.02 : lsY - 0.026,
    isPistol ? lsZ + 0.062 : lsZ + 0.072
  );
  leftArmGroup.add(leftCuff);

  addBox(leftArmGroup, 0.044, 0.046, 0.062, pal.gloveMat, lsX, lsY, lsZ, 0.12, 0.18, 0);
  addBox(leftArmGroup, 0.046, 0.014, 0.034, pal.knuckleMat, lsX - 0.004, lsY + 0.016, lsZ - 0.012);

  leftArmGroup.traverse((o) => {
    o.userData.isHandPart = true;
  });
  leftArmGroup.userData.isHandPart = true;

  return { rightArmGroup, leftArmGroup };
}

/**
 * Builds Headhunter's signature unfolding 3D holographic reflex sight mounted on the top rail.
 * Remains sleekly folded during hip-fire and smoothly opens + illuminates its golden holo reticle
 * whenever the player aims down sights (RMB).
 */
function buildHeadhunterAdsSight(
  weaponBodyGroup: THREE.Group,
  pal: ChamberPalette
): ChamberAdsSightHandle {
  const sightGroup = new THREE.Group();
  sightGroup.name = 'chamber_headhunter_ads_sight';
  // Positioned right on top of the rear-mid rail so ADS centers cleanly through the glass
  sightGroup.position.set(0, 0.068, -0.135);
  weaponBodyGroup.add(sightGroup);

  // Sleek low-profile obsidian & mirror-gold rail mount base
  addBox(sightGroup, 0.038, 0.008, 0.054, pal.obsidianCarbon, 0, 0.004, 0);
  addBox(sightGroup, 0.042, 0.004, 0.048, pal.mirrorGold, 0, 0.009, 0);

  // Twin unfolding angled luxury gold optic wings (left & right)
  const leftWing = new THREE.Group();
  leftWing.position.set(-0.02, 0.01, 0);
  addBox(leftWing, 0.0045, 0.026, 0.036, pal.mirrorGold, 0, 0.013, 0, 0, 0, 0.14);
  addBox(leftWing, 0.006, 0.012, 0.028, pal.obsidianCarbon, -0.001, 0.007, 0, 0, 0, 0.14);
  // Top chamfered corner return
  addBox(leftWing, 0.014, 0.004, 0.032, pal.mirrorGold, 0.0045, 0.026, 0, 0, 0, -0.32);
  sightGroup.add(leftWing);

  const rightWing = new THREE.Group();
  rightWing.position.set(0.02, 0.01, 0);
  addBox(rightWing, 0.0045, 0.026, 0.036, pal.mirrorGold, 0, 0.013, 0, 0, 0, -0.14);
  addBox(rightWing, 0.006, 0.012, 0.028, pal.obsidianCarbon, 0.001, 0.007, 0, 0, 0, -0.14);
  addBox(rightWing, 0.014, 0.004, 0.032, pal.mirrorGold, -0.0045, 0.026, 0, 0, 0, 0.32);
  sightGroup.add(rightWing);

  // Translucent golden holographic glass pane spanning the optic aperture
  const glassPane = new THREE.Mesh(new THREE.PlaneGeometry(0.036, 0.025), pal.holoGlass);
  glassPane.position.set(0, 0.024, -0.002);
  glassPane.renderOrder = 18;
  sightGroup.add(glassPane);

  // Floating golden holographic reticle projected inside the glass
  const reticleGroup = new THREE.Group();
  reticleGroup.position.set(0, 0.024, -0.003);

  // Crisp center golden dot
  const dot = new THREE.Mesh(new THREE.CircleGeometry(0.0017, 12), pal.holoReticle);
  dot.renderOrder = 19;
  reticleGroup.add(dot);

  // Faceted octagonal golden halo ring around dot
  const halo = new THREE.Mesh(new THREE.RingGeometry(0.0068, 0.0078, 8), pal.holoReticle);
  halo.rotation.z = Math.PI / 8;
  halo.renderOrder = 19;
  reticleGroup.add(halo);

  // Precision left/right micro-stadia ticks
  for (const sx of [-1, 1] as const) {
    const tick = new THREE.Mesh(new THREE.PlaneGeometry(0.0055, 0.0011), pal.holoReticle);
    tick.position.set(sx * 0.011, 0, 0);
    tick.renderOrder = 19;
    reticleGroup.add(tick);
  }
  const bottomTick = new THREE.Mesh(new THREE.PlaneGeometry(0.0011, 0.0045), pal.holoReticle);
  bottomTick.position.set(0, -0.0098, 0);
  bottomTick.renderOrder = 19;
  reticleGroup.add(bottomTick);

  sightGroup.add(reticleGroup);

  const handle: ChamberAdsSightHandle = {
    sightGroup,
    leftWing,
    rightWing,
    holoGlassMat: pal.holoGlass,
    holoReticleMat: pal.holoReticle,
    reticleGroup,
  };

  // Start folded cleanly for hip-fire
  applyAdsSightState(handle, 0, 0);
  return handle;
}

function applyAdsSightState(
  handle: ChamberAdsSightHandle,
  adsAlpha: number,
  elapsedSec: number
): void {
  const a = THREE.MathUtils.clamp(adsAlpha, 0, 1);
  // Fold wings sleekly down when hip-firing; snap crisply open when ADS
  const foldAngle = (1 - a) * 1.12;
  handle.leftWing.rotation.z = foldAngle === 0 ? 0 : -foldAngle;
  handle.rightWing.rotation.z = foldAngle;
  handle.leftWing.scale.y = 0.42 + a * 0.58;
  handle.rightWing.scale.y = 0.42 + a * 0.58;

  const pulse = 0.92 + 0.08 * Math.sin(elapsedSec * 7.5);
  handle.holoGlassMat.opacity = a * 0.17;
  handle.holoReticleMat.opacity = a > 0.04 ? Math.pow(a, 1.35) * 0.95 * pulse : 0;
  handle.reticleGroup.visible = a > 0.04;
  const reticleScale = 0.65 + a * 0.35;
  handle.reticleGroup.scale.set(reticleScale, reticleScale, 1);
}

/**
 * Updates Chamber Headhunter's unfolding 3D holographic ADS sight cleanly each frame.
 */
export function updateChamberAdsSight(
  vm: WeaponViewModel | null | undefined,
  adsAlpha: number,
  elapsedSec = 0
): void {
  const handle = vm?.group.userData?.chamberAdsSight as ChamberAdsSightHandle | undefined;
  if (!handle) return;
  applyAdsSightState(handle, adsAlpha, elapsedSec);
}

/**
 * Headhunter (Q): Sleek haute-couture angular golden magnum pistol.
 * Refined CNC-chamfered octagonal barrel shroud, floating mirror-gold top rib,
 * ventilated Radianite energy core, porcelain-ivory diamond-cut flank inlays,
 * fluted hexagonal golden cylinder, sculpted angular compensator, and pop-up 3D holographic sight.
 */
function buildHeadhunterGeometry(
  weaponBodyGroup: THREE.Group,
  magazineGroup: THREE.Group,
  boltGroup: THREE.Group,
  pal: ChamberPalette
): { muzzleY: number; muzzleZ: number; adsSight: ChamberAdsSightHandle } {
  // 1. Sleek chamfered champagne-gold upper barrel shroud (slim, tailored proportions)
  addChamferedBarZ(weaponBodyGroup, 0.046, 0.058, 0.27, 0.0085, pal.champagneGold, 0, 0.025, -0.268);

  // Floating razor-crisp mirror-gold top spine rail with recessed obsidian groove
  addBox(weaponBodyGroup, 0.026, 0.009, 0.345, pal.obsidianCarbon, 0, 0.056, -0.228);
  addBox(weaponBodyGroup, 0.032, 0.007, 0.335, pal.mirrorGold, 0, 0.062, -0.232);
  // Angled forward-sloping nose bevel on top rail
  addBox(weaponBodyGroup, 0.031, 0.007, 0.032, pal.mirrorGold, 0, 0.055, -0.405, 0.38, 0, 0);

  // Sculpted obsidian-carbon underlug with recessed Radianite glowing spine & gold edge trim
  addChamferedBarZ(weaponBodyGroup, 0.036, 0.024, 0.245, 0.005, pal.obsidianCarbon, 0, -0.012, -0.258);
  addBox(weaponBodyGroup, 0.04, 0.0055, 0.23, pal.mirrorGold, 0, -0.024, -0.258);
  // Slanted aggressive front underlug chin bevel
  addBox(weaponBodyGroup, 0.036, 0.022, 0.028, pal.obsidianCarbon, 0, -0.006, -0.386, -0.46, 0, 0);

  // 2. Sculpted Dual-Port Angular Luxury Compensator / Muzzle Crown
  addChamferedBarZ(weaponBodyGroup, 0.052, 0.064, 0.052, 0.009, pal.mirrorGold, 0, 0.025, -0.422);
  // Recessed twin side blast-port slots + subtle golden amber core glow
  addBox(weaponBodyGroup, 0.055, 0.014, 0.018, pal.obsidianCarbon, 0, 0.035, -0.418);
  addBox(weaponBodyGroup, 0.054, 0.0045, 0.014, pal.radianiteGlow, 0, 0.015, -0.418);
  // Clean angular square bore aperture
  addBox(weaponBodyGroup, 0.024, 0.026, 0.014, pal.obsidianCarbon, 0, 0.028, -0.446);
  addBox(weaponBodyGroup, 0.016, 0.016, 0.006, pal.radianiteGlow, 0, 0.028, -0.44);

  // 3. Haute-Couture Flank Panels: Porcelain-Ivory inlays + angled gold chevron filigree + vent cuts
  for (const side of [-1, 1] as const) {
    // Sleek recessed dark side vent channel
    addBox(weaponBodyGroup, 0.005, 0.012, 0.185, pal.obsidianCarbon, side * 0.023, 0.042, -0.268);
    // Porcelain-ivory diamond-cut cheek panel
    addBox(weaponBodyGroup, 0.0055, 0.024, 0.165, pal.porcelainIvory, side * 0.0235, 0.022, -0.268);
    // Razor-thin mirror-gold pinstripe & amber energy slit
    addBox(weaponBodyGroup, 0.0065, 0.0038, 0.15, pal.mirrorGold, side * 0.0242, 0.034, -0.268);
    addBox(weaponBodyGroup, 0.006, 0.0038, 0.115, pal.radianiteGlow, side * 0.024, 0.008, -0.268);
    // 3 diagonal CNC cooling cuts along forward barrel flank
    for (let i = 0; i < 3; i++) {
      addBox(
        weaponBodyGroup,
        0.0068,
        0.015,
        0.006,
        pal.obsidianCarbon,
        side * 0.0244,
        0.024,
        -0.315 - i * 0.022,
        0.35,
        0,
        0
      );
    }
  }

  // 4. Tailored Rear Receiver Bridge & Fluted Hexagonal Magnum Cylinder (magazineGroup)
  addChamferedBarZ(weaponBodyGroup, 0.046, 0.064, 0.095, 0.008, pal.champagneGold, 0, 0.02, -0.068);
  addBox(weaponBodyGroup, 0.05, 0.016, 0.082, pal.obsidianCarbon, 0, 0.048, -0.068);
  // Elegant sweeping rear beaver-tail extension
  addBox(weaponBodyGroup, 0.036, 0.016, 0.038, pal.mirrorGold, 0, 0.028, -0.012, -0.25, 0, 0);

  // Precision fluted 6-sided golden magnum cylinder inside open frame window
  const hexCylinder = new THREE.Mesh(
    new THREE.CylinderGeometry(0.028, 0.028, 0.072, 6),
    pal.mirrorGold
  );
  hexCylinder.rotation.x = Math.PI / 2;
  hexCylinder.position.set(0, 0.022, -0.118);
  magazineGroup.add(hexCylinder);

  const hexInner = new THREE.Mesh(
    new THREE.CylinderGeometry(0.021, 0.021, 0.076, 6),
    pal.obsidianCarbon
  );
  hexInner.rotation.x = Math.PI / 2;
  hexInner.position.set(0, 0.022, -0.118);
  magazineGroup.add(hexInner);

  // 6 tiny glowing golden chamber accents around cylinder face
  for (let i = 0; i < 6; i++) {
    const ang = (i * Math.PI) / 3;
    const chamberPin = new THREE.Mesh(
      new THREE.CylinderGeometry(0.0038, 0.0038, 0.078, 6),
      pal.radianiteGlow
    );
    chamberPin.rotation.x = Math.PI / 2;
    chamberPin.position.set(Math.cos(ang) * 0.017, 0.022 + Math.sin(ang) * 0.017, -0.118);
    magazineGroup.add(chamberPin);
  }

  // Skeletonized swept golden hammer (boltGroup)
  addBox(boltGroup, 0.012, 0.024, 0.026, pal.mirrorGold, 0, 0.052, -0.014, -0.42, 0, 0);
  addBox(boltGroup, 0.016, 0.007, 0.014, pal.obsidianCarbon, 0, 0.063, -0.006, -0.42, 0, 0);

  // 5. Crisp Angled Trigger Guard & Match-Grade Gold Trigger
  addBox(weaponBodyGroup, 0.018, 0.0065, 0.07, pal.obsidianCarbon, 0, -0.044, -0.09);
  addBox(weaponBodyGroup, 0.018, 0.032, 0.0075, pal.obsidianCarbon, 0, -0.029, -0.123, -0.18, 0, 0);
  addBox(weaponBodyGroup, 0.018, 0.028, 0.0075, pal.obsidianCarbon, 0, -0.029, -0.055);
  addBox(weaponBodyGroup, 0.0055, 0.022, 0.008, pal.mirrorGold, 0, -0.026, -0.084, 0.3, 0, 0);

  // 6. Sculpted Swept Ergonomic Grip: Obsidian Core + Porcelain-Ivory Scales + Gold Pommel
  addBox(weaponBodyGroup, 0.038, 0.122, 0.048, pal.obsidianCarbon, 0, -0.066, -0.024, 0.3, 0, 0);
  addBox(weaponBodyGroup, 0.042, 0.086, 0.03, pal.porcelainIvory, 0, -0.064, -0.023, 0.3, 0, 0);
  // Gold grip backstrap accent & faceted luxury pommel
  addBox(weaponBodyGroup, 0.022, 0.092, 0.008, pal.mirrorGold, 0, -0.062, 0.001, 0.3, 0, 0);
  addBox(weaponBodyGroup, 0.043, 0.015, 0.055, pal.mirrorGold, 0, -0.123, -0.004, 0.3, 0, 0);

  // 7. Sleek Low-Profile Front Blade Sight + Unfolding 3D Holographic ADS Sight
  addBox(weaponBodyGroup, 0.008, 0.015, 0.022, pal.mirrorGold, 0, 0.073, -0.402);
  addBox(weaponBodyGroup, 0.0045, 0.007, 0.007, pal.radianiteGlow, 0, 0.079, -0.398);

  const adsSight = buildHeadhunterAdsSight(weaponBodyGroup, pal);

  return { muzzleY: 0.028, muzzleZ: -0.468, adsSight };
}

/**
 * Tour De Force (X): Sleek haute-couture angular golden anti-materiel sniper rifle
 * with sculpted chamfered armor plates, floating ventilated rail, glowing Radianite core,
 * faceted golden luxury scope, skeletonized stock, and signature thick angular muzzle brake.
 */
function buildTourDeForceGeometry(
  weaponBodyGroup: THREE.Group,
  magazineGroup: THREE.Group,
  boltGroup: THREE.Group,
  pal: ChamberPalette
): { muzzleY: number; muzzleZ: number } {
  // 1. Sculpted Chamfered Champagne-Gold Main Receiver
  addChamferedBarZ(weaponBodyGroup, 0.064, 0.082, 0.36, 0.011, pal.champagneGold, 0, 0.018, -0.165);
  // Floating precision mirror-gold top Picatinny/monolithic rail
  addBox(weaponBodyGroup, 0.038, 0.01, 0.64, pal.obsidianCarbon, 0, 0.061, -0.335);
  addBox(weaponBodyGroup, 0.044, 0.008, 0.63, pal.mirrorGold, 0, 0.068, -0.335);
  // Deep obsidian structural lower chassis
  addChamferedBarZ(weaponBodyGroup, 0.054, 0.03, 0.43, 0.006, pal.obsidianCarbon, 0, -0.029, -0.205);

  // Haute-couture angled porcelain-ivory flank armor & golden chevron filigree on receiver
  for (const side of [-1, 1] as const) {
    addBox(weaponBodyGroup, 0.007, 0.042, 0.25, pal.porcelainIvory, side * 0.033, 0.02, -0.165);
    addBox(weaponBodyGroup, 0.0085, 0.0055, 0.24, pal.mirrorGold, side * 0.0338, 0.04, -0.165);
    addBox(weaponBodyGroup, 0.008, 0.0065, 0.215, pal.radianiteGlow, side * 0.0335, 0.002, -0.165);
    // Diagonal sculpted armor accent chevrons
    addBox(weaponBodyGroup, 0.009, 0.026, 0.012, pal.obsidianCarbon, side * 0.0342, 0.02, -0.085, 0.45, 0, 0);
    addBox(weaponBodyGroup, 0.009, 0.026, 0.012, pal.obsidianCarbon, side * 0.0342, 0.02, -0.245, 0.45, 0, 0);
  }

  // 2. Ventilated Angular Forend Shroud & Heavy Anti-Materiel Barrel Assembly
  addChamferedBarZ(weaponBodyGroup, 0.072, 0.076, 0.3, 0.012, pal.champagneGold, 0, 0.022, -0.495);
  // Recessed cooling gills + luminous golden energy channel visible inside the forend
  for (let i = 0; i < 5; i++) {
    const vz = -0.375 - i * 0.056;
    addBox(weaponBodyGroup, 0.076, 0.019, 0.018, pal.obsidianCarbon, 0, 0.026, vz, 0.28, 0, 0);
    addBox(weaponBodyGroup, 0.075, 0.0055, 0.014, pal.radianiteGlow, 0, 0.005, vz);
  }
  // Mirror-gold sculpted side wing blades along forend
  for (const side of [-1, 1] as const) {
    addBox(weaponBodyGroup, 0.006, 0.012, 0.28, pal.mirrorGold, side * 0.037, 0.044, -0.495);
    addBox(weaponBodyGroup, 0.006, 0.012, 0.26, pal.porcelainIvory, side * 0.037, -0.002, -0.495);
  }

  // Thick, unmistakable heavy anti-materiel octagonal golden barrel extending forward
  addChamferedBarZ(weaponBodyGroup, 0.068, 0.072, 0.22, 0.011, pal.mirrorGold, 0, 0.026, -0.735);
  addBox(weaponBodyGroup, 0.048, 0.082, 0.2, pal.obsidianCarbon, 0, 0.026, -0.735);
  addBox(weaponBodyGroup, 0.072, 0.007, 0.19, pal.radianiteGlow, 0, 0.026, -0.735);

  // 3. SIGNATURE OVERSIZED THICK ANGULAR MUZZLE BRAKE (Sculpted luxury anti-materiel silhouette)
  addChamferedBarZ(weaponBodyGroup, 0.106, 0.11, 0.175, 0.016, pal.champagneGold, 0, 0.026, -0.92);
  // Mirror-gold top & bottom stepped armor crown ribs
  addBox(weaponBodyGroup, 0.096, 0.016, 0.182, pal.mirrorGold, 0, 0.08, -0.92);
  addBox(weaponBodyGroup, 0.096, 0.016, 0.182, pal.mirrorGold, 0, -0.028, -0.92);
  // Twin diagonal blast-port louvers with glowing golden-amber baffles
  for (const bz of [-0.875, -0.945]) {
    addBox(weaponBodyGroup, 0.112, 0.042, 0.028, pal.obsidianCarbon, 0, 0.026, bz, 0.22, 0, 0);
    addBox(weaponBodyGroup, 0.11, 0.009, 0.018, pal.radianiteGlow, 0, 0.026, bz, 0.22, 0, 0);
  }
  // Massive armored angular square bore mouth
  addBox(weaponBodyGroup, 0.058, 0.06, 0.024, pal.obsidianCarbon, 0, 0.026, -1.002);
  addBox(weaponBodyGroup, 0.044, 0.046, 0.01, pal.radianiteGlow, 0, 0.026, -0.99);

  // 4. Sleek Faceted Haute-Couture Sniper Optic (chamfered octagonal scope housing)
  // Twin angled cantilever mounts
  addBox(weaponBodyGroup, 0.038, 0.022, 0.032, pal.obsidianCarbon, 0, 0.082, -0.145, -0.18, 0, 0);
  addBox(weaponBodyGroup, 0.038, 0.022, 0.032, pal.obsidianCarbon, 0, 0.082, -0.325, 0.18, 0, 0);
  addBox(weaponBodyGroup, 0.042, 0.006, 0.21, pal.mirrorGold, 0, 0.074, -0.235);

  // Main chamfered obsidian & gold scope tube
  addChamferedBarZ(weaponBodyGroup, 0.05, 0.052, 0.29, 0.009, pal.obsidianCarbon, 0, 0.118, -0.235);
  addBox(weaponBodyGroup, 0.042, 0.009, 0.295, pal.mirrorGold, 0, 0.146, -0.235);
  addBox(weaponBodyGroup, 0.042, 0.008, 0.26, pal.champagneGold, 0, 0.092, -0.235);

  // Tapered angled front objective sunshade hood with mirror-gold collar ring
  addChamferedBarZ(weaponBodyGroup, 0.068, 0.068, 0.1, 0.012, pal.champagneGold, 0, 0.118, -0.415);
  addBox(weaponBodyGroup, 0.056, 0.011, 0.104, pal.mirrorGold, 0, 0.154, -0.415);
  addBox(weaponBodyGroup, 0.072, 0.072, 0.012, pal.mirrorGold, 0, 0.118, -0.365);

  // Glowing golden-amber optical lenses (front & eyepiece)
  addBox(weaponBodyGroup, 0.05, 0.05, 0.008, pal.radianiteGlow, 0, 0.118, -0.464);
  addBox(weaponBodyGroup, 0.036, 0.036, 0.008, pal.radianiteGlow, 0, 0.118, -0.09);

  // Low-profile chamfered gold elevation & windage turrets
  addBox(weaponBodyGroup, 0.02, 0.018, 0.02, pal.mirrorGold, 0, 0.16, -0.235);
  addBox(weaponBodyGroup, 0.016, 0.018, 0.018, pal.mirrorGold, 0.031, 0.118, -0.235);

  // 5. Precision Swept Golden Bolt-Action Assembly (boltGroup)
  addBox(boltGroup, 0.024, 0.02, 0.088, pal.mirrorGold, 0.03, 0.036, -0.108);
  addBox(boltGroup, 0.044, 0.011, 0.012, pal.obsidianCarbon, 0.052, 0.03, -0.078, 0, 0, -0.38);
  const boltKnob = new THREE.Mesh(new THREE.OctahedronGeometry(0.014, 0), pal.mirrorGold);
  boltKnob.position.set(0.076, 0.02, -0.078);
  boltGroup.add(boltKnob);

  // 6. Sculpted Chamfered Golden-Trimmed Sniper Magazine (magazineGroup)
  addBox(magazineGroup, 0.046, 0.128, 0.09, pal.obsidianCarbon, 0, -0.092, -0.22, -0.08, 0, 0);
  addBox(magazineGroup, 0.05, 0.018, 0.098, pal.mirrorGold, 0, -0.152, -0.214, -0.08, 0, 0);
  addBox(magazineGroup, 0.049, 0.048, 0.012, pal.radianiteGlow, 0, -0.094, -0.22, -0.08, 0, 0);
  addBox(magazineGroup, 0.049, 0.014, 0.082, pal.porcelainIvory, 0, -0.062, -0.22, -0.08, 0, 0);

  // 7. Sleek Angular Trigger Guard, Sculpted Grip & Architectural Skeletonized Stock
  addBox(weaponBodyGroup, 0.022, 0.008, 0.074, pal.obsidianCarbon, 0, -0.049, -0.096);
  addBox(weaponBodyGroup, 0.022, 0.032, 0.008, pal.obsidianCarbon, 0, -0.034, -0.132, -0.16, 0, 0);
  addBox(weaponBodyGroup, 0.04, 0.118, 0.048, pal.obsidianCarbon, 0, -0.072, -0.028, 0.3, 0, 0);
  addBox(weaponBodyGroup, 0.044, 0.078, 0.03, pal.porcelainIvory, 0, -0.07, -0.027, 0.3, 0, 0);
  addBox(weaponBodyGroup, 0.044, 0.014, 0.054, pal.mirrorGold, 0, -0.126, -0.008, 0.3, 0, 0);

  // Architectural skeletonized golden sniper stock with porcelain cheek rest
  addChamferedBarZ(weaponBodyGroup, 0.042, 0.03, 0.23, 0.006, pal.champagneGold, 0, 0.024, 0.115);
  addBox(weaponBodyGroup, 0.036, 0.018, 0.21, pal.obsidianCarbon, 0, -0.036, 0.11, 0.12, 0, 0);
  // Diagonal structural gold strut bridging upper and lower stock rails
  addBox(weaponBodyGroup, 0.038, 0.058, 0.014, pal.mirrorGold, 0, -0.006, 0.135, 0.32, 0, 0);
  // Floating sculpted porcelain cheek rest
  addBox(weaponBodyGroup, 0.046, 0.016, 0.125, pal.porcelainIvory, 0, 0.05, 0.098);
  addBox(weaponBodyGroup, 0.048, 0.005, 0.118, pal.mirrorGold, 0, 0.042, 0.098);
  // Tailored beveled buttpad
  addBox(weaponBodyGroup, 0.048, 0.106, 0.028, pal.obsidianCarbon, 0, -0.004, 0.222);
  addBox(weaponBodyGroup, 0.052, 0.11, 0.01, pal.mirrorGold, 0, -0.004, 0.207);

  return { muzzleY: 0.026, muzzleZ: -1.032 };
}

/**
 * Builds Chamber's dedicated custom skill first-person weapon viewmodel:
 * - `'headhunter'` (Q): Sleek haute-couture angular golden magnum pistol + unfolding 3D holographic ADS sight
 * - `'tour_de_force'` (X): Sleek angular golden sniper rifle with signature oversized thick muzzle
 */
export function buildChamberSkillViewModel(
  kind: ChamberSkillWeaponKind
): WeaponViewModel {
  const group = new THREE.Group();
  group.name = `chamber_skill_${kind}`;

  const pal = createChamberPalette();
  const weaponBodyGroup = new THREE.Group();
  const magazineGroup = new THREE.Group();
  const boltGroup = new THREE.Group();
  weaponBodyGroup.add(magazineGroup, boltGroup);
  group.add(weaponBodyGroup);

  const { rightArmGroup, leftArmGroup } = buildChamberArmPair(kind, pal);
  group.add(rightArmGroup, leftArmGroup);

  let muzzleY: number;
  let muzzleZ: number;
  if (kind === 'headhunter') {
    const built = buildHeadhunterGeometry(weaponBodyGroup, magazineGroup, boltGroup, pal);
    muzzleY = built.muzzleY;
    muzzleZ = built.muzzleZ;
    group.userData.chamberAdsSight = built.adsSight;
  } else {
    const built = buildTourDeForceGeometry(weaponBodyGroup, magazineGroup, boltGroup, pal);
    muzzleY = built.muzzleY;
    muzzleZ = built.muzzleZ;
  }

  const muzzleFlash = createGoldenMuzzleFlash(kind === 'tour_de_force' ? 1.55 : 1.05);
  muzzleFlash.position.set(0, muzzleY, muzzleZ);
  weaponBodyGroup.add(muzzleFlash);

  const isPistol = kind === 'headhunter';
  const restPos: [number, number, number] = isPistol
    ? [0.182, -0.068, -0.44]
    : [0.212, -0.082, -0.43];
  const restRot: [number, number, number] = isPistol
    ? [0.012, 0.032, -0.015]
    : [0.01, 0.024, -0.012];
  // Aligned so Headhunter's unfolding 3D holo sight (y = 0.068 + 0.024 = 0.092) sits dead-center at y = 0 in ADS!
  const adsPos: [number, number, number] = isPistol
    ? [0.0, -0.092, -0.235]
    : [0.0, -0.118, -0.24];
  const adsRot: [number, number, number] = [0, 0, 0];

  return {
    group,
    muzzleFlash,
    weaponBodyGroup,
    rightArmGroup,
    leftArmGroup,
    magazineGroup,
    boltGroup,
    weaponCategory: isPistol ? 'sidearm' : 'sniper',
    skinId: `chamber_${kind}`,
    skinPattern: 'luxury_gold',
    skinCacheKey: `chamber_${kind}_gold_v2`,
    restPos,
    restRot,
    adsPos,
    adsRot,
    leftArmBasePos: leftArmGroup.position.clone(),
    rightArmBasePos: rightArmGroup.position.clone(),
    hasRealVmesh: true,
    hasRealGlb: false,
  };
}
