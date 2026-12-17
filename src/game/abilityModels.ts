import * as THREE from 'three';
import type { AbilitySpec } from './abilityCatalog';
import type { ControlledDroneKind } from './dronePhysics';

export type SeekerVisualKind =
  | 'raze_boombot'
  | 'fade_prowler'
  | 'gekko_wingman'
  | 'skye_seeker'
  | 'yoru_dormant'
  | 'generic';

export type DeployableVisualKind =
  | 'cypher_spycam'
  | 'cypher_cage'
  | 'killjoy_turret'
  | 'killjoy_alarmbot'
  | 'killjoy_nanoswarm'
  | 'killjoy_lockdown'
  | 'chamber_trademark'
  | 'chamber_rendezvous'
  | 'deadlock_sonic_sensor'
  | 'deadlock_barrier_mesh'
  | 'deadlock_cocoon'
  | 'vyse_arc_rose'
  | 'vyse_shear'
  | 'vyse_razorvine'
  | 'vyse_steel_garden'
  | 'veto_vortex'
  | 'veto_chokehold'
  | 'veto_interceptor'
  | 'brimstone_stim'
  | 'controller_beacon'
  | 'astra_star'
  | 'viper_orb'
  | 'viper_wall_node'
  | 'phoenix_return'
  | 'anchor_beacon'
  | 'yoru_gatecrash'
  | 'reyna_soul_orb'
  | 'reyna_leer'
  | 'iso_orb'
  | 'hush_standby'
  | 'gekko_orb'
  | 'miks_pulse'
  | 'generic_turret'
  | 'generic_deployable'
  | 'recon_wave'
  | 'harbor_cove_shield'
  | 'custom_bug_trap'
  | 'custom_happy_campus'
  | 'custom_tailwind_cheer'
  | 'custom_live_broadcast'
  | 'custom_tpose_dome';

export type AbilityWallVisualKind =
  | 'sage_ice'
  | 'phoenix_blaze'
  | 'viper_toxic'
  | 'neon_lane'
  | 'harbor_tide'
  | 'astra_divide'
  | 'vyse_shear_wall'
  | 'custom_firewall'
  | 'custom_wide_block'
  | 'generic_curtain';

// Pre-allocated scratch helpers (zero GC in render/animation loop)
const _animTargetPos = new THREE.Vector3();

function darkMetalMat(color = 0x1e293b, roughness = 0.42, metalness = 0.72): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({ color, roughness, metalness });
}

function matteChassisMat(color: number, roughness = 0.52, metalness = 0.25): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({ color, roughness, metalness });
}

function glowMat(
  color: number,
  emissiveIntensity = 0.85,
  opacity = 1.0,
  side: THREE.Side = THREE.FrontSide
): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({
    color,
    emissive: color,
    emissiveIntensity,
    roughness: 0.18,
    metalness: 0.15,
    transparent: opacity < 1,
    opacity,
    side,
    depthWrite: opacity >= 0.9,
  });
}

function crystalMat(
  color: number,
  emissive: number,
  opacity = 0.88,
  emissiveIntensity = 0.55
): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({
    color,
    emissive,
    emissiveIntensity,
    roughness: 0.16,
    metalness: 0.18,
    transparent: opacity < 1,
    opacity,
  });
}

export function tagDeployableId(root: THREE.Object3D, key: string, id?: string): void {
  if (!id) return;
  root.userData[key] = id;
  root.traverse((obj) => {
    obj.userData[key] = id;
  });
}

/**
 * Recursively updates material opacity across a composite ability Group (for fade-outs).
 */
export function setAbilityObjectOpacity(root: THREE.Object3D, factor: number): void {
  const clamped = THREE.MathUtils.clamp(factor, 0, 1);
  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh || !mesh.material) return;
    const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    for (let i = 0; i < mats.length; i++) {
      const m = mats[i] as THREE.Material & { opacity?: number; transparent?: boolean; userData?: any };
      if (typeof m.opacity !== 'number') continue;
      if (m.userData && m.userData._baseOpacity === undefined) {
        m.userData._baseOpacity = m.opacity;
      }
      const baseOp = m.userData?._baseOpacity ?? 1;
      m.transparent = true;
      m.opacity = baseOp * clamped;
    }
  });
}

/**
 * Zero-GC per-frame micro-animation for composite 3D ability models
 * (spinning drone rotors, rotating rings, pulsing crystals, wagging tails).
 */
export function animateAbilityObject(root: THREE.Object3D, dt: number, elapsed: number): void {
  root.traverse((child) => {
    const ud = child.userData;
    if (!ud) return;
    if (ud.animSpinY) child.rotation.y += ud.animSpinY * dt;
    if (ud.animSpinX) child.rotation.x += ud.animSpinX * dt;
    if (ud.animSpinZ) child.rotation.z += ud.animSpinZ * dt;
    if (ud.animWiggleY) {
      child.rotation.y = Math.sin(elapsed * ud.animWiggleY + (ud.animPhase || 0)) * (ud.animAmp || 0.35);
    }
    if (ud.animBobY) {
      if (ud.animBaseY === undefined) ud.animBaseY = child.position.y;
      child.position.y = ud.animBaseY + Math.sin(elapsed * ud.animBobY + (ud.animPhase || 0)) * (ud.animAmp || 0.05);
    }
    if (ud.animPulseScale) {
      const s = 1 + Math.sin(elapsed * ud.animPulseScale + (ud.animPhase || 0)) * (ud.animAmp || 0.12);
      child.scale.setScalar(s);
    }
  });
}

/**
 * Orients a projectile model cleanly so its -Z nose points along its velocity vector.
 */
export function orientAbilityProjectileAlongVelocity(
  obj: THREE.Object3D,
  pos: THREE.Vector3,
  vel: THREE.Vector3
): void {
  if (vel.lengthSq() < 0.0004) return;
  _animTargetPos.copy(pos).add(vel);
  obj.lookAt(_animTargetPos);
}

// ============================================================================
// 1. CONTROLLED DRONES & CREATURES (Sova Owl, Tejo Stealth, Skye Tiger, Gekko Thrash)
// ============================================================================

export function buildControlledDroneModel(
  kind: ControlledDroneKind,
  deployableId?: string
): THREE.Group {
  const root = new THREE.Group();
  root.name = `ability_drone_${kind}`;

  if (kind === 'sova_c') {
    // Sova Owl Drone: sculpted owl-head fuselage, swept wings, dual spinning ducted rotors, optical visor, dart pod
    const hullMat = matteChassisMat(0xdbeafe, 0.44, 0.28);
    const frameMat = darkMetalMat(0x1e3a5f, 0.35, 0.72);
    const cyanGlow = glowMat(0x38bdf8, 1.0);
    const rotorMat = darkMetalMat(0x0f172a, 0.3, 0.8);

    const fuselage = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.16, 0.58), hullMat);
    const nose = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.24, 6), hullMat);
    nose.rotation.x = -Math.PI / 2;
    nose.position.set(0, 0, -0.38);

    // Owl brow crest + glowing cyan camera visor
    const visor = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.075, 0.12), cyanGlow);
    visor.position.set(0, 0.02, -0.30);
    const eyeRingL = new THREE.Mesh(new THREE.TorusGeometry(0.042, 0.012, 8, 14), cyanGlow);
    eyeRingL.position.set(-0.075, 0.02, -0.35);
    const eyeRingR = eyeRingL.clone();
    eyeRingR.position.x = 0.075;

    // Dual swept carbon wings + shrouded ducted rotors
    const wingShape = new THREE.Shape();
    wingShape.moveTo(0, 0);
    wingShape.lineTo(0.46, -0.14);
    wingShape.lineTo(0.42, -0.26);
    wingShape.lineTo(0, -0.18);
    wingShape.closePath();
    const wingGeo = new THREE.ExtrudeGeometry(wingShape, { depth: 0.032, bevelEnabled: true, bevelThickness: 0.008, bevelSize: 0.008, bevelSegments: 1 });
    wingGeo.rotateX(Math.PI / 2);

    const wingR = new THREE.Mesh(wingGeo, frameMat);
    wingR.position.set(0.12, 0.03, -0.06);
    const wingL = new THREE.Mesh(wingGeo, frameMat);
    wingL.scale.x = -1;
    wingL.position.set(-0.12, 0.03, -0.06);

    for (const side of [-1, 1]) {
      const shroud = new THREE.Mesh(new THREE.TorusGeometry(0.18, 0.024, 8, 18), frameMat);
      shroud.rotation.x = Math.PI / 2;
      shroud.position.set(side * 0.42, 0.04, -0.02);
      const rotorHub = new THREE.Group();
      rotorHub.position.set(side * 0.42, 0.05, -0.02);
      rotorHub.userData.animSpinY = side * 26;
      const blade1 = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.01, 0.042), rotorMat);
      const blade2 = new THREE.Mesh(new THREE.BoxGeometry(0.042, 0.01, 0.32), rotorMat);
      const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.04, 10), cyanGlow);
      rotorHub.add(blade1, blade2, cap);
      root.add(shroud, rotorHub);
    }

    // Tail stabilizer V-fins & underside dart launcher pod
    const tailL = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.14, 0.22), frameMat);
    tailL.position.set(-0.08, 0.06, 0.32);
    tailL.rotation.z = 0.45;
    const tailR = tailL.clone();
    tailR.position.x = 0.08;
    tailR.rotation.z = -0.45;

    const dartPod = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.038, 0.26, 10), frameMat);
    dartPod.rotation.x = Math.PI / 2;
    dartPod.position.set(0, -0.11, -0.14);

    root.add(fuselage, nose, visor, eyeRingL, eyeRingR, wingL, wingR, tailL, tailR, dartPod);
  } else if (kind === 'tejo_c') {
    // Tejo Stealth Drone: matte-obsidian delta stealth quad-rotor + amber LIDAR visor + EMP pulse core
    const stealthMat = darkMetalMat(0x18181b, 0.32, 0.78);
    const trimMat = matteChassisMat(0x3f3f46, 0.48, 0.55);
    const amberGlow = glowMat(0xf59e0b, 1.05);

    const deltaShape = new THREE.Shape();
    deltaShape.moveTo(0, 0.42);
    deltaShape.lineTo(0.46, -0.28);
    deltaShape.lineTo(0.16, -0.34);
    deltaShape.lineTo(0, -0.22);
    deltaShape.lineTo(-0.16, -0.34);
    deltaShape.lineTo(-0.46, -0.28);
    deltaShape.closePath();
    const bodyGeo = new THREE.ExtrudeGeometry(deltaShape, { depth: 0.12, bevelEnabled: true, bevelThickness: 0.025, bevelSize: 0.02, bevelSegments: 1 });
    bodyGeo.rotateX(-Math.PI / 2);
    bodyGeo.translate(0, -0.06, 0);
    const body = new THREE.Mesh(bodyGeo, stealthMat);

    const visor = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.045, 0.08), amberGlow);
    visor.position.set(0, 0.02, -0.35);

    const empCore = new THREE.Mesh(new THREE.OctahedronGeometry(0.11, 0), amberGlow);
    empCore.position.set(0, -0.09, 0.02);
    empCore.userData.animSpinY = 5.0;

    const rotorCoords: Array<[number, number]> = [
      [-0.36, -0.16],
      [0.36, -0.16],
      [-0.32, 0.24],
      [0.32, 0.24],
    ];
    for (let i = 0; i < rotorCoords.length; i++) {
      const [rx, rz] = rotorCoords[i];
      const duct = new THREE.Mesh(new THREE.TorusGeometry(0.125, 0.02, 8, 14), trimMat);
      duct.rotation.x = Math.PI / 2;
      duct.position.set(rx, 0.04, rz);
      const bladeGrp = new THREE.Group();
      bladeGrp.position.set(rx, 0.05, rz);
      bladeGrp.userData.animSpinY = (i % 2 === 0 ? 1 : -1) * 28;
      const b1 = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.008, 0.03), amberGlow);
      const b2 = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.008, 0.22), amberGlow);
      bladeGrp.add(b1, b2);
      root.add(duct, bladeGrp);
    }

    root.add(body, visor, empCore);
  } else if (kind === 'skye_q') {
    // Skye Trailblazer: sculpted jade-emerald crystalline Tasmanian tiger
    const jadeMat = crystalMat(0x22c55e, 0x15803d, 0.92, 0.6);
    const brightJade = glowMat(0x86efac, 0.95);
    const darkEmerald = matteChassisMat(0x065f46, 0.35, 0.25);

    const torso = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.32, 0.72), jadeMat);
    torso.position.set(0, 0.04, 0.05);
    const chest = new THREE.Mesh(new THREE.DodecahedronGeometry(0.24, 0), jadeMat);
    chest.position.set(0, 0.08, -0.24);
    const head = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.24, 0.32), jadeMat);
    head.position.set(0, 0.16, -0.48);
    const snout = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.22, 5), darkEmerald);
    snout.rotation.x = -Math.PI / 2;
    snout.position.set(0, 0.12, -0.68);

    const earL = new THREE.Mesh(new THREE.ConeGeometry(0.055, 0.14, 4), brightJade);
    earL.position.set(-0.11, 0.31, -0.44);
    const earR = earL.clone();
    earR.position.x = 0.11;

    const eyeL = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.04, 0.04), brightJade);
    eyeL.position.set(-0.08, 0.19, -0.63);
    const eyeR = eyeL.clone();
    eyeR.position.x = 0.08;

    // Crystal spine ridge
    for (let i = 0; i < 3; i++) {
      const spike = new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.14, 4), brightJade);
      spike.position.set(0, 0.25 - i * 0.02, -0.18 + i * 0.22);
      spike.rotation.x = -0.35;
      root.add(spike);
    }

    // 4 legs
    const legPos: Array<[number, number]> = [
      [-0.16, -0.22],
      [0.16, -0.22],
      [-0.16, 0.28],
      [0.16, 0.28],
    ];
    for (const [lx, lz] of legPos) {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.042, 0.38, 6), darkEmerald);
      leg.position.set(lx, -0.22, lz);
      root.add(leg);
    }

    const tail = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.42, 5), jadeMat);
    tail.rotation.x = Math.PI * 0.42;
    tail.position.set(0, 0.08, 0.56);
    tail.userData.animWiggleY = 9.0;
    tail.userData.animAmp = 0.28;

    root.add(torso, chest, head, snout, earL, earR, eyeL, eyeR, tail);
  } else {
    // Gekko Thrash (gekko_x): bioluminescent lime-cyan shark radivore creature
    const bodyMat = crystalMat(0xa3e635, 0x65a30d, 0.94, 0.55);
    const bellyMat = matteChassisMat(0x22d3ee, 0.35, 0.15);
    const glowAccent = glowMat(0xd9f99d, 1.0);
    const darkVisor = darkMetalMat(0x0f172a, 0.2, 0.6);

    const torso = new THREE.Mesh(new THREE.SphereGeometry(0.32, 12, 10), bodyMat);
    torso.scale.set(0.95, 0.78, 1.55);
    const snout = new THREE.Mesh(new THREE.ConeGeometry(0.24, 0.38, 8), bodyMat);
    snout.rotation.x = -Math.PI / 2;
    snout.position.set(0, -0.02, -0.52);

    const mouthVisor = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.08, 0.14), darkVisor);
    mouthVisor.position.set(0, -0.06, -0.44);
    const eyeL = new THREE.Mesh(new THREE.SphereGeometry(0.052, 8, 8), glowAccent);
    eyeL.position.set(-0.16, 0.09, -0.34);
    const eyeR = eyeL.clone();
    eyeR.position.x = 0.16;

    const dorsal = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.32, 4), bellyMat);
    dorsal.position.set(0, 0.28, 0.04);
    dorsal.rotation.x = -0.38;

    const finL = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.04, 0.18), bellyMat);
    finL.position.set(-0.32, -0.06, -0.04);
    finL.rotation.z = 0.25;
    finL.rotation.y = 0.3;
    const finR = finL.clone();
    finR.position.x = 0.32;
    finR.rotation.z = -0.25;
    finR.rotation.y = -0.3;

    const tailGrp = new THREE.Group();
    tailGrp.position.set(0, 0, 0.44);
    tailGrp.userData.animWiggleY = 12.0;
    tailGrp.userData.animAmp = 0.42;
    const tailStem = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.34, 6), bodyMat);
    tailStem.rotation.x = Math.PI / 2;
    tailStem.position.z = 0.16;
    const tailFin = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.34, 0.18), glowAccent);
    tailFin.position.z = 0.34;
    tailGrp.add(tailStem, tailFin);

    root.add(torso, snout, mouthVisor, eyeL, eyeR, dorsal, finL, finR, tailGrp);
  }

  tagDeployableId(root, 'deployableId', deployableId);
  return root;
}

// ============================================================================
// 2. PROJECTILES (Arrows, Knives, Birds, Flashes, Grenades, Rockets, Waves, Orbs)
// ============================================================================

export function buildAbilityProjectileModel(
  kind: string,
  abilityId: string | undefined,
  spec: AbilitySpec
): THREE.Group {
  const root = new THREE.Group();
  const id = (abilityId || '').toLowerCase();
  const primary = spec.color || 0x38bdf8;
  const secondary = spec.secondaryColor || primary;
  root.name = `ability_proj_${id || kind}`;

  // --- Sova Recon Bolt / Shock Bolt Arrows ---
  if (id === 'sova_e' || id === 'sova_q' || kind === 'recon' || kind === 'shock') {
    if (id === 'kayo_e') {
      // KAY/O ZERO/point Suppression Knife
      const blade = new THREE.Mesh(new THREE.ConeGeometry(0.065, 0.38, 4), glowMat(0x6366f1, 1.0));
      blade.rotation.x = -Math.PI / 2;
      blade.position.z = -0.18;
      const hilt = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.045, 0.22, 8), darkMetalMat(0x1e293b));
      hilt.rotation.x = Math.PI / 2;
      hilt.position.z = 0.1;
      const guard = new THREE.Mesh(new THREE.TorusGeometry(0.09, 0.02, 8, 14), glowMat(0x818cf8, 0.95));
      guard.position.z = -0.01;
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.055, 0.014, 6, 12), darkMetalMat(0x475569));
      ring.position.z = 0.24;
      root.add(blade, hilt, guard, ring);
      return root;
    }
    if (id === 'neon_q') {
      // Neon Relay Bolt electric plasma bolt
      const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.14, 0), glowMat(0x38bdf8, 1.2));
      core.scale.set(0.8, 0.8, 2.0);
      const ring1 = new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.022, 8, 16), glowMat(0xfef08a, 1.0));
      ring1.userData.animSpinZ = 14;
      const ring2 = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.018, 8, 14), glowMat(0x38bdf8, 1.0));
      ring2.rotation.x = Math.PI / 2;
      ring2.userData.animSpinY = -12;
      root.add(core, ring1, ring2);
      return root;
    }
    if (id === 'tejo_e') {
      // Tejo Guided Salvo micro-missile
      const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.075, 0.56, 10), darkMetalMat(0x27272a));
      tube.rotation.x = Math.PI / 2;
      const nose = new THREE.Mesh(new THREE.ConeGeometry(0.072, 0.2, 10), glowMat(0xf59e0b, 1.0));
      nose.rotation.x = -Math.PI / 2;
      nose.position.z = -0.38;
      const thruster = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.16, 8), glowMat(0xfef08a, 1.3));
      thruster.rotation.x = Math.PI / 2;
      thruster.position.z = 0.36;
      for (let i = 0; i < 4; i++) {
        const fin = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.015, 0.14), matteChassisMat(0xf59e0b));
        fin.rotation.z = (i * Math.PI) / 2;
        fin.position.z = 0.2;
        root.add(fin);
      }
      root.add(tube, nose, thruster);
      return root;
    }
    if (id === 'fade_e' || id === 'fade_q') {
      // Fade Haunt / Seize nightmare eye relic
      const knot = new THREE.Mesh(new THREE.DodecahedronGeometry(0.17, 0), darkMetalMat(0x0f172a, 0.25, 0.5));
      knot.userData.animSpinY = 8;
      const iris = new THREE.Mesh(new THREE.OctahedronGeometry(0.12, 0), glowMat(primary, 1.15));
      const halo = new THREE.Mesh(new THREE.TorusGeometry(0.23, 0.022, 8, 16), glowMat(secondary, 0.95));
      halo.userData.animSpinX = 9;
      for (let i = 0; i < 4; i++) {
        const barb = new THREE.Mesh(new THREE.ConeGeometry(0.035, 0.2, 4), darkMetalMat(0x1e1b4b));
        const a = (i * Math.PI) / 2;
        barb.position.set(Math.cos(a) * 0.18, Math.sin(a) * 0.18, 0.08);
        barb.rotation.z = a - Math.PI / 2;
        root.add(barb);
      }
      root.add(knot, iris, halo);
      return root;
    }

    // Default Arrow (Sova Recon / Shock Bolt)
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.024, 0.72, 8), darkMetalMat(0x1e3a5f));
    shaft.rotation.x = Math.PI / 2;
    const tip = new THREE.Mesh(new THREE.ConeGeometry(0.068, 0.22, 6), glowMat(primary, 1.1));
    tip.rotation.x = -Math.PI / 2;
    tip.position.z = -0.44;
    const collar = new THREE.Mesh(new THREE.TorusGeometry(0.06, 0.015, 6, 12), glowMat(secondary, 1.0));
    collar.position.z = -0.22;
    collar.userData.animSpinZ = 10;
    for (let i = 0; i < 3; i++) {
      const vane = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.012, 0.16), glowMat(primary, 0.75));
      vane.rotation.z = (i * Math.PI * 2) / 3;
      vane.position.z = 0.28;
      root.add(vane);
    }
    root.add(shaft, tip, collar);
    return root;
  }

  // --- Raze Showstopper Rocket ---
  if (kind === 'rocket' || id === 'raze_x') {
    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.12, 0.72, 12), matteChassisMat(0xf97316, 0.4, 0.35));
    body.rotation.x = Math.PI / 2;
    const warhead = new THREE.Mesh(new THREE.ConeGeometry(0.125, 0.32, 12), darkMetalMat(0x1e293b));
    warhead.rotation.x = -Math.PI / 2;
    warhead.position.z = -0.5;
    const stripe = new THREE.Mesh(new THREE.CylinderGeometry(0.118, 0.118, 0.12, 12), glowMat(0xfef08a, 0.9));
    stripe.rotation.x = Math.PI / 2;
    stripe.position.z = -0.18;
    const flame = new THREE.Mesh(new THREE.ConeGeometry(0.1, 0.36, 8), glowMat(0xfacc15, 1.4));
    flame.rotation.x = Math.PI / 2;
    flame.position.z = 0.52;
    flame.userData.animPulseScale = 24;
    for (let i = 0; i < 4; i++) {
      const fin = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.022, 0.2), darkMetalMat(0x334155));
      fin.rotation.z = (i * Math.PI) / 2;
      fin.position.z = 0.26;
      root.add(fin);
    }
    root.add(body, warhead, stripe, flame);
    return root;
  }

  // --- Flashes (Skye Hawk, Phoenix Curveball, Yoru Blindside, Gekko Dizzy, Breach/KAYO Canister, Hush Valve) ---
  if (kind === 'flash') {
    if (id === 'skye_e') {
      // Skye Guiding Light: emerald crystalline hawk bird with swept wings
      const jade = crystalMat(0x22c55e, 0x16a34a, 0.94, 0.75);
      const glow = glowMat(0x86efac, 1.15);
      const body = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.46, 6), jade);
      body.rotation.x = -Math.PI / 2;
      const beak = new THREE.Mesh(new THREE.ConeGeometry(0.045, 0.14, 4), glow);
      beak.rotation.x = -Math.PI / 2;
      beak.position.z = -0.28;
      const wingL = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.028, 0.2), jade);
      wingL.position.set(-0.24, 0.04, 0.02);
      wingL.rotation.z = 0.25;
      wingL.rotation.y = 0.22;
      const wingR = wingL.clone();
      wingR.position.x = 0.24;
      wingR.rotation.z = -0.25;
      wingR.rotation.y = -0.22;
      const tail = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.022, 0.16), glow);
      tail.position.set(0, 0.02, 0.26);
      root.add(body, beak, wingL, wingR, tail);
      return root;
    }
    if (id === 'gekko_e') {
      // Gekko Dizzy: floating blue-violet squid/jellyfish creature
      const head = new THREE.Mesh(new THREE.SphereGeometry(0.2, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.65), crystalMat(0x38bdf8, 0x2563eb, 0.94, 0.7));
      head.position.y = 0.04;
      const visor = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.065, 0.08), glowMat(0xfef08a, 1.1));
      visor.position.set(0, 0.06, -0.17);
      for (let i = 0; i < 4; i++) {
        const a = (i * Math.PI) / 2 + Math.PI / 4;
        const tentacle = new THREE.Mesh(new THREE.ConeGeometry(0.042, 0.26, 6), glowMat(0x818cf8, 0.85));
        tentacle.rotation.x = Math.PI;
        tentacle.position.set(Math.cos(a) * 0.1, -0.12, Math.sin(a) * 0.1);
        root.add(tentacle);
      }
      root.add(head, visor);
      return root;
    }
    if (id === 'phoenix_e') {
      // Phoenix Curveball: blazing molten solar flare orb with orbiting flame rings
      const core = new THREE.Mesh(new THREE.IcosahedronGeometry(0.16, 1), glowMat(0xfef08a, 1.35));
      const r1 = new THREE.Mesh(new THREE.TorusGeometry(0.23, 0.028, 8, 18), glowMat(0xf97316, 1.1));
      r1.userData.animSpinY = 12;
      r1.userData.animSpinX = 6;
      const r2 = new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.022, 8, 16), glowMat(0xef4444, 1.0));
      r2.rotation.x = Math.PI / 2;
      r2.userData.animSpinZ = -14;
      root.add(core, r1, r2);
      return root;
    }
    if (id === 'yoru_q') {
      // Yoru Blindside: dimensional cobalt rift shard prism
      const shard = new THREE.Mesh(new THREE.OctahedronGeometry(0.18, 0), crystalMat(0x3b82f6, 0x1d4ed8, 0.94, 0.95));
      shard.userData.animSpinY = 10;
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.024, 8, 16), glowMat(0x93c5fd, 1.1));
      ring.userData.animSpinX = 11;
      const mini1 = new THREE.Mesh(new THREE.TetrahedronGeometry(0.075), glowMat(0x60a5fa, 1.0));
      mini1.position.set(0.22, 0.08, 0);
      const mini2 = mini1.clone();
      mini2.position.set(-0.22, -0.08, 0);
      root.add(shard, ring, mini1, mini2);
      return root;
    }
    if (id === 'hush_q') {
      // Hush Flash Valve: rose-magenta crystal orb in brass gimbal ring
      const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.16, 1), glowMat(0xf472b6, 1.2));
      const gimbal = new THREE.Mesh(new THREE.TorusGeometry(0.23, 0.024, 8, 18), darkMetalMat(0xfbbf24, 0.25, 0.85));
      gimbal.userData.animSpinY = 12;
      const band = new THREE.Mesh(new THREE.TorusGeometry(0.19, 0.016, 8, 16), glowMat(0xf9a8d4, 1.0));
      band.rotation.x = Math.PI / 2;
      band.userData.animSpinZ = -9;
      root.add(core, gimbal, band);
      return root;
    }
    // Tactical Flashbang Canister (KAY/O Q, Breach Q, generic flash)
    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.085, 0.28, 12), darkMetalMat(0x334155, 0.35, 0.72));
    const capTop = new THREE.Mesh(new THREE.CylinderGeometry(0.092, 0.092, 0.045, 12), darkMetalMat(0x0f172a));
    capTop.position.y = 0.14;
    const capBot = capTop.clone();
    capBot.position.y = -0.14;
    const band = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.1, 12), glowMat(primary, 1.15));
    const lever = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.22, 0.045), darkMetalMat(0x94a3b8));
    lever.position.set(0.095, 0.03, 0);
    const pin = new THREE.Mesh(new THREE.TorusGeometry(0.045, 0.01, 6, 10), glowMat(0xfef08a, 0.9));
    pin.position.set(-0.08, 0.16, 0);
    root.userData.animSpinX = 8;
    root.add(body, capTop, capBot, band, lever, pin);
    return root;
  }

  // --- Wave Blind / Phantom Waves (Omen Paranoia, Fade Nightfall, Iso Undercut) ---
  if (kind === 'wave_blind') {
    if (id === 'fade_x') {
      // Fade Nightfall: wide nightmare wave crest
      const crest = new THREE.Mesh(new THREE.BoxGeometry(7.2, 1.35, 0.55), crystalMat(0x1e1b4b, 0x7c3aed, 0.85, 0.7));
      const rib = new THREE.Mesh(new THREE.BoxGeometry(7.5, 0.24, 0.75), glowMat(0xc084fc, 1.0, 0.88));
      rib.position.y = 0.55;
      for (let i = -3; i <= 3; i++) {
        const spike = new THREE.Mesh(new THREE.ConeGeometry(0.24, 1.1, 4), darkMetalMat(0x09090b, 0.3, 0.4));
        spike.position.set(i * 1.05, 0.75, 0);
        root.add(spike);
      }
      root.add(crest, rib);
      return root;
    }
    if (id === 'iso_q') {
      // Iso Undercut: wide purple geometric energy chevron wave
      const bar = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.75, 0.26), crystalMat(0xa855f7, 0x7e22ce, 0.88, 0.95));
      const edge = new THREE.Mesh(new THREE.BoxGeometry(2.72, 0.14, 0.32), glowMat(0xe879f9, 1.2));
      edge.position.y = 0.36;
      const edgeB = edge.clone();
      edgeB.position.y = -0.36;
      root.add(bar, edge, edgeB);
      return root;
    }
    // Omen Paranoia / default phantom shadow wave
    const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.36, 1), darkMetalMat(0x1e1b4b, 0.25, 0.4));
    const eye = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.048, 8, 18), glowMat(primary, 1.15));
    eye.userData.animSpinZ = 9;
    const wingL = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.22, 0.45), crystalMat(primary, secondary, 0.75, 0.85));
    wingL.position.set(-0.62, 0, 0.12);
    wingL.rotation.y = 0.35;
    const wingR = wingL.clone();
    wingR.position.x = 0.62;
    wingR.rotation.y = -0.35;
    root.add(core, eye, wingL, wingR);
    return root;
  }

  // --- Raze Blast Pack C4 Satchel ---
  if (id === 'raze_q' || kind === 'satchel') {
    const pack = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.14, 0.24), matteChassisMat(0xf97316, 0.45, 0.25));
    const plate = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.04, 0.18), darkMetalMat(0x1e293b));
    plate.position.y = 0.08;
    const led = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.04, 10), glowMat(0x38bdf8, 1.25));
    led.position.y = 0.11;
    led.userData.animPulseScale = 12;
    const strapL = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.16, 0.26), darkMetalMat(0x0f172a));
    strapL.position.x = -0.09;
    const strapR = strapL.clone();
    strapR.position.x = 0.09;
    root.add(pack, plate, led, strapL, strapR);
    return root;
  }

  // --- Smoke Projectiles (Jett Cloudburst, Harbor Cove, Viper Poison Cloud) ---
  if (kind === 'smoke') {
    if (id === 'viper_q') {
      const can = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.16, 0.2, 8), darkMetalMat(0x1e293b));
      const vial = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.14, 8), glowMat(0x22c55e, 1.1));
      const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.13, 0.06, 8), darkMetalMat(0x334155));
      cap.position.y = 0.12;
      root.add(can, vial, cap);
      return root;
    }
    const core = new THREE.Mesh(new THREE.IcosahedronGeometry(0.16, 1), crystalMat(primary, secondary, 0.9, 0.7));
    const swirl1 = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.025, 8, 18), glowMat(0xe0f2fe, 0.95));
    swirl1.userData.animSpinY = 12;
    const swirl2 = new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.02, 8, 16), glowMat(primary, 0.9));
    swirl2.rotation.x = Math.PI / 2;
    swirl2.userData.animSpinX = -10;
    root.add(core, swirl1, swirl2);
    return root;
  }

  // --- Levitate / Vortex / Waylay / Hush Prismatic Orbs ---
  if (kind === 'levitate_orb' || kind === 'vortex_pull' || id === 'waylay_q' || id === 'hush_e' || id === 'hush_x') {
    const r = kind === 'levitate_orb' ? 0.24 : 0.17;
    const crystal = new THREE.Mesh(new THREE.OctahedronGeometry(r, 0), crystalMat(primary, secondary, 0.94, 1.0));
    crystal.userData.animSpinY = 9;
    const ringA = new THREE.Mesh(new THREE.TorusGeometry(r * 1.45, 0.026, 8, 18), glowMat(secondary, 1.05));
    ringA.userData.animSpinX = 10;
    const ringB = new THREE.Mesh(new THREE.TorusGeometry(r * 1.25, 0.02, 8, 16), glowMat(0xfef08a, 0.95));
    ringB.rotation.y = Math.PI / 2;
    ringB.userData.animSpinZ = -8;
    root.add(crystal, ringA, ringB);
    return root;
  }

  // --- Slow Orbs & Frost / Nanowire Pods (Sage Q, Deadlock C) ---
  if (kind === 'slow') {
    const crystal = new THREE.Mesh(new THREE.IcosahedronGeometry(0.17, 0), crystalMat(primary, secondary, 0.9, 0.85));
    crystal.userData.animSpinY = 8;
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.23, 0.02, 6, 14), glowMat(0x99f6e4, 0.95));
    ring.userData.animSpinX = 9;
    root.add(crystal, ring);
    return root;
  }

  // --- Grenades / Mollies / Cluster Shells (Raze E, Brimstone Q, Phoenix Q, Viper C, KAY/O C, Gekko C) ---
  if (id === 'gekko_c') {
    // Gekko Mosh Pit: chunky green radivore slime creature
    const blob = new THREE.Mesh(new THREE.SphereGeometry(0.18, 10, 8), crystalMat(0xa3e635, 0x65a30d, 0.94, 0.7));
    blob.scale.set(1.15, 0.88, 1.0);
    const eyes = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.055, 0.06), glowMat(0xfef08a, 1.1));
    eyes.position.set(0, 0.04, -0.16);
    const armL = new THREE.Mesh(new THREE.SphereGeometry(0.06, 6, 6), crystalMat(0x84cc16, 0x4d7c0f, 0.95, 0.5));
    armL.position.set(-0.2, -0.02, -0.04);
    const armR = armL.clone();
    armR.position.x = 0.2;
    root.add(blob, eyes, armL, armR);
    return root;
  }
  if (id === 'phoenix_q') {
    // Phoenix Hot Hands fireball
    const core = new THREE.Mesh(new THREE.DodecahedronGeometry(0.17, 0), glowMat(0xfef08a, 1.25));
    const aura = new THREE.Mesh(new THREE.IcosahedronGeometry(0.22, 0), crystalMat(0xf97316, 0xdc2626, 0.72, 1.0));
    aura.userData.animSpinY = 12;
    aura.userData.animSpinX = 8;
    root.add(core, aura);
    return root;
  }
  // Tactical Grenade / Molly Canister (Raze Paint Shells, Brimstone Incendiary, Viper Snake Bite, KAY/O Frag)
  const shell = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.24, 10), matteChassisMat(primary, 0.42, 0.35));
  const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.06, 10), darkMetalMat(0x1e293b));
  collar.position.y = 0.08;
  const fuse = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.055, 0.07, 8), darkMetalMat(0x475569));
  fuse.position.y = 0.145;
  const coreBand = new THREE.Mesh(new THREE.CylinderGeometry(0.105, 0.105, 0.06, 10), glowMat(secondary, 1.05));
  coreBand.position.y = -0.02;
  const lever = new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.2, 0.04), darkMetalMat(0x94a3b8));
  lever.position.set(0.105, 0.02, 0);
  root.userData.animSpinX = 9;
  root.add(shell, collar, fuse, coreBand, lever);
  return root;
}

// ============================================================================
// 3. AUTONOMOUS SEEKERS (Boom Bot, Fade Prowler, Gekko Wingman, Skye Seekers, Yoru Dormant)
// ============================================================================

export function buildSeekerModel(
  kind: SeekerVisualKind,
  color: number,
  deployableId?: string
): THREE.Group {
  const root = new THREE.Group();
  root.name = `ability_seeker_${kind}`;

  if (kind === 'raze_boombot') {
    // Raze Boom Bot: wheeled orange armored bot with scanning visor, twin antennae & treads
    const orangeMat = matteChassisMat(0xf97316, 0.4, 0.3);
    const steelMat = darkMetalMat(0x1e293b, 0.45, 0.72);
    const rubberMat = matteChassisMat(0x0f172a, 0.85, 0.05);
    const visorGlow = glowMat(0xfef08a, 1.15);

    const chassis = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.28, 0.56), orangeMat);
    chassis.position.y = 0.26;
    const topCap = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.1, 0.36), steelMat);
    topCap.position.set(0, 0.44, 0.04);
    const visor = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.11, 0.08), visorGlow);
    visor.position.set(0, 0.3, -0.28);
    const bumper = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.08, 0.1), steelMat);
    bumper.position.set(0, 0.14, -0.3);

    for (const side of [-1, 1]) {
      const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.15, 0.09, 14), rubberMat);
      wheel.rotation.z = Math.PI / 2;
      wheel.position.set(side * 0.27, 0.16, 0);
      wheel.userData.animSpinX = 14;
      const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.065, 0.105, 8), orangeMat);
      hub.rotation.z = Math.PI / 2;
      hub.position.set(side * 0.27, 0.16, 0);
      const ant = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.016, 0.26, 6), steelMat);
      ant.position.set(side * 0.14, 0.58, 0.14);
      ant.rotation.z = side * 0.18;
      root.add(wheel, hub, ant);
    }

    root.add(chassis, topCap, visor, bumper);
  } else if (kind === 'fade_prowler') {
    // Fade Prowler: floating nightmare shadow hound with jagged silhouette & glowing eyes
    const shadowMat = darkMetalMat(0x0f172a, 0.35, 0.35);
    const mistMat = crystalMat(0x312e81, 0x6d28d9, 0.84, 0.7);
    const eyeGlow = glowMat(0x2dd4bf, 1.25);

    const head = new THREE.Mesh(new THREE.DodecahedronGeometry(0.24, 0), shadowMat);
    head.position.set(0, 0.56, -0.22);
    head.scale.set(1.0, 0.85, 1.3);
    const jaw = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.28, 5), shadowMat);
    jaw.rotation.x = -Math.PI / 2;
    jaw.position.set(0, 0.5, -0.46);
    const eyeL = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.036, 0.04), eyeGlow);
    eyeL.position.set(-0.1, 0.6, -0.42);
    const eyeR = eyeL.clone();
    eyeR.position.x = 0.1;
    const body = new THREE.Mesh(new THREE.ConeGeometry(0.26, 0.72, 6), mistMat);
    body.rotation.x = Math.PI / 2;
    body.position.set(0, 0.52, 0.22);
    body.userData.animWiggleY = 10;
    body.userData.animAmp = 0.25;
    const crest = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.22, 0.42), glowMat(0xc084fc, 0.9));
    crest.position.set(0, 0.72, 0.02);
    root.add(head, jaw, eyeL, eyeR, body, crest);
  } else if (kind === 'gekko_wingman') {
    // Gekko Wingman: yellow-green bipedal radivore buddy
    const yellowMat = matteChassisMat(0xfacc15, 0.42, 0.12);
    const limeMat = matteChassisMat(0xa3e635, 0.45, 0.1);
    const visorMat = darkMetalMat(0x0f172a, 0.2, 0.6);
    const eyeGlow = glowMat(0x38bdf8, 1.15);

    const torso = new THREE.Mesh(new THREE.SphereGeometry(0.26, 12, 10), yellowMat);
    torso.scale.set(1.0, 1.18, 0.92);
    torso.position.y = 0.46;
    const visor = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.11, 0.12), visorMat);
    visor.position.set(0, 0.56, -0.2);
    const eyeL = new THREE.Mesh(new THREE.SphereGeometry(0.04, 8, 8), eyeGlow);
    eyeL.position.set(-0.08, 0.56, -0.25);
    const eyeR = eyeL.clone();
    eyeR.position.x = 0.08;
    const crest = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.2, 5), limeMat);
    crest.position.set(0, 0.8, -0.02);
    crest.rotation.x = -0.25;
    for (const side of [-1, 1]) {
      const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.045, 0.26, 8), limeMat);
      arm.position.set(side * 0.28, 0.44, -0.04);
      arm.rotation.z = side * 0.5;
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.055, 0.24, 8), yellowMat);
      leg.position.set(side * 0.11, 0.14, 0);
      root.add(arm, leg);
    }
    root.userData.animBobY = 12;
    root.userData.animAmp = 0.045;
    root.add(torso, visor, eyeL, eyeR, crest);
  } else if (kind === 'skye_seeker') {
    // Skye Seekers: floating bioluminescent emerald petal-pod spirit
    const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.22, 1), glowMat(0x86efac, 1.1));
    core.position.y = 0.75;
    core.userData.animSpinY = 4;
    const shroud = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.045, 8, 16), crystalMat(0x22c55e, 0x15803d, 0.9, 0.75));
    shroud.position.y = 0.75;
    shroud.rotation.x = Math.PI / 2;
    shroud.userData.animSpinZ = 6;
    for (let i = 0; i < 4; i++) {
      const a = (i * Math.PI) / 2;
      const petal = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.34, 4), crystalMat(0x16a34a, 0x14532d, 0.85, 0.5));
      petal.position.set(Math.cos(a) * 0.2, 0.68, Math.sin(a) * 0.2);
      petal.rotation.z = Math.cos(a) * 0.45;
      petal.rotation.x = -Math.sin(a) * 0.45;
      root.add(petal);
    }
    root.add(core, shroud);
  } else if (kind === 'yoru_dormant') {
    // Yoru Dormant Fakeout Anchor: dimensional sapphire portal ring & floating rift shard
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.042, 10, 20), glowMat(0x3b82f6, 1.0));
    ring.rotation.x = Math.PI / 2;
    ring.position.y = 0.14;
    ring.userData.animSpinZ = 4.5;
    const shard = new THREE.Mesh(new THREE.OctahedronGeometry(0.18, 0), crystalMat(0x60a5fa, 0x1d4ed8, 0.92, 0.95));
    shard.position.y = 0.46;
    shard.userData.animSpinY = 5.5;
    shard.userData.animBobY = 4.0;
    const halo = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.018, 8, 16), glowMat(0x93c5fd, 1.1));
    halo.position.y = 0.46;
    halo.userData.animSpinX = 6.5;
    root.add(ring, shard, halo);
  } else {
    // Generic seeker drone-orb with orbital fin ring
    const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.24, 1), crystalMat(color, color, 0.95, 0.75));
    core.position.y = 0.52;
    core.userData.animSpinY = 6;
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.34, 0.032, 8, 18), glowMat(color, 1.0));
    ring.position.y = 0.52;
    ring.rotation.x = Math.PI / 2;
    ring.userData.animSpinZ = 8;
    const tail = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.34, 6), glowMat(color, 0.9, 0.8));
    tail.rotation.x = Math.PI / 2;
    tail.position.set(0, 0.52, 0.32);
    root.add(core, ring, tail);
  }

  tagDeployableId(root, 'deployableId', deployableId);
  return root;
}

// ============================================================================
// 4. DEPLOYABLES, GADGETS, TURRETS, TRAPS, BEACONS, ORBS & STARS
// ============================================================================

export function buildCypherTripwireModel(
  posA: THREE.Vector3,
  posB: THREE.Vector3,
  deployableId?: string
): THREE.Group {
  const root = new THREE.Group();
  root.name = 'ability_cypher_tripwire';
  const mid = posA.clone().add(posB).multiplyScalar(0.5);
  const len = Math.max(0.2, posA.distanceTo(posB));
  root.position.copy(mid);
  root.lookAt(posB);

  const wire = new THREE.Mesh(
    new THREE.CylinderGeometry(0.014, 0.014, len, 8),
    glowMat(0x38bdf8, 1.0, 0.62)
  );
  wire.rotation.x = Math.PI / 2;

  const metal = darkMetalMat(0x1e293b);
  const nodeGlow = glowMat(0x38bdf8, 1.1);
  for (const s of [-1, 1]) {
    const z = s * (len * 0.5);
    const mount = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.095, 0.08, 10), metal);
    mount.rotation.x = Math.PI / 2;
    mount.position.z = z;
    const lens = new THREE.Mesh(new THREE.SphereGeometry(0.042, 8, 8), nodeGlow);
    lens.position.z = z - s * 0.045;
    root.add(mount, lens);
  }
  root.add(wire);
  tagDeployableId(root, 'deployableId', deployableId);
  return root;
}

export function buildDeployableModel(
  kind: DeployableVisualKind,
  color = 0x38bdf8,
  secondaryColor?: number,
  deployableId?: string,
  opts?: { radius?: number; ringRadius?: number; length?: number; width?: number }
): THREE.Group {
  const root = new THREE.Group();
  root.name = `ability_dep_${kind}`;
  const accent = secondaryColor ?? color;
  const steel = darkMetalMat(0x1e293b, 0.4, 0.72);
  const slate = matteChassisMat(0x334155, 0.5, 0.45);

  switch (kind) {
    case 'cypher_spycam': {
      const mount = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.11, 0.07, 10), steel);
      mount.rotation.x = Math.PI / 2;
      mount.position.z = 0.14;
      const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.12, 8), slate);
      neck.rotation.x = Math.PI / 2;
      neck.position.z = 0.06;
      const housing = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.16, 0.22), matteChassisMat(0xe2e8f0, 0.35, 0.2));
      const lensRing = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.072, 0.06, 12), steel);
      lensRing.rotation.x = Math.PI / 2;
      lensRing.position.z = -0.12;
      const optic = new THREE.Mesh(new THREE.SphereGeometry(0.048, 10, 8), glowMat(0x38bdf8, 1.25));
      optic.position.z = -0.14;
      const recLed = new THREE.Mesh(new THREE.SphereGeometry(0.02, 6, 6), glowMat(0xef4444, 1.3));
      recLed.position.set(0.07, 0.05, -0.11);
      root.add(mount, neck, housing, lensRing, optic, recLed);
      break;
    }

    case 'cypher_cage': {
      const base = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.28, 0.09, 8), matteChassisMat(0xe2e8f0, 0.38, 0.35));
      base.position.y = 0.045;
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.026, 8, 16), glowMat(0x38bdf8, 1.0));
      ring.rotation.x = Math.PI / 2;
      ring.position.y = 0.08;
      const emitter = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.12, 0.06, 8), glowMat(0xf8fafc, 0.9));
      emitter.position.y = 0.1;
      root.add(base, ring, emitter);
      break;
    }

    case 'killjoy_turret':
    case 'generic_turret': {
      const yellow = matteChassisMat(color, 0.38, 0.28);
      // 3 tripod legs
      for (let i = 0; i < 3; i++) {
        const a = (i * Math.PI * 2) / 3;
        const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.038, 0.56, 8), steel);
        leg.position.set(Math.sin(a) * 0.22, 0.24, Math.cos(a) * 0.22);
        leg.rotation.z = -Math.sin(a) * 0.42;
        leg.rotation.x = Math.cos(a) * 0.42;
        root.add(leg);
      }
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.12, 0.42, 10), slate);
      post.position.y = 0.46;
      const head = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.24, 0.44), yellow);
      head.position.set(0, 0.72, 0.02);
      const barrelL = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.42, 8), steel);
      barrelL.rotation.x = Math.PI / 2;
      barrelL.position.set(-0.075, 0.7, -0.34);
      const barrelR = barrelL.clone();
      barrelR.position.x = 0.075;
      const optic = new THREE.Mesh(new THREE.SphereGeometry(0.065, 10, 8), glowMat(0x38bdf8, 1.2));
      optic.position.set(0, 0.85, -0.14);
      const pack = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.18, 0.16), steel);
      pack.position.set(0, 0.72, 0.28);
      root.add(post, head, barrelL, barrelR, optic, pack);
      break;
    }

    case 'killjoy_alarmbot': {
      const yellow = matteChassisMat(0xfacc15, 0.36, 0.25);
      const dome = new THREE.Mesh(new THREE.SphereGeometry(0.2, 12, 10), yellow);
      dome.scale.set(1.0, 0.72, 1.0);
      dome.position.y = 0.22;
      const lens = new THREE.Mesh(new THREE.SphereGeometry(0.075, 10, 8), glowMat(0x38bdf8, 1.2));
      lens.position.set(0, 0.24, -0.17);
      for (let i = 0; i < 3; i++) {
        const a = (i * Math.PI * 2) / 3;
        const leg = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.18, 0.14), steel);
        leg.position.set(Math.sin(a) * 0.2, 0.1, Math.cos(a) * 0.2);
        leg.rotation.y = a;
        root.add(leg);
      }
      const halo = new THREE.Mesh(new THREE.RingGeometry(0.28, 0.36, 20), glowMat(0xfacc15, 0.9, 0.55, THREE.DoubleSide));
      halo.rotation.x = -Math.PI / 2;
      halo.position.y = 0.03;
      root.add(dome, lens, halo);
      break;
    }

    case 'killjoy_nanoswarm': {
      const disc = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.24, 0.08, 12), steel);
      disc.position.y = 0.04;
      const core = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.11, 10), glowMat(0xfacc15, 1.15));
      core.position.y = 0.06;
      for (let i = 0; i < 3; i++) {
        const a = (i * Math.PI * 2) / 3;
        const prong = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.06, 0.14), matteChassisMat(0xfacc15));
        prong.position.set(Math.sin(a) * 0.18, 0.08, Math.cos(a) * 0.18);
        prong.rotation.y = a;
        root.add(prong);
      }
      root.add(disc, core);
      break;
    }

    case 'killjoy_lockdown': {
      const r = opts?.ringRadius ?? 28;
      const yellow = matteChassisMat(0xfacc15, 0.35, 0.3);
      for (let i = 0; i < 3; i++) {
        const a = (i * Math.PI * 2) / 3;
        const leg = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.55, 0.26), steel);
        leg.position.set(Math.sin(a) * 0.36, 0.24, Math.cos(a) * 0.36);
        leg.rotation.y = a;
        leg.rotation.x = 0.45;
        root.add(leg);
      }
      const drum = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.38, 0.72, 12), yellow);
      drum.position.y = 0.56;
      const core = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 0.98, 12), glowMat(0xfef08a, 1.25));
      core.position.y = 0.68;
      const ring1 = new THREE.Mesh(new THREE.TorusGeometry(0.46, 0.036, 8, 20), glowMat(0xfacc15, 1.0));
      ring1.rotation.x = Math.PI / 2;
      ring1.position.y = 0.95;
      ring1.userData.animSpinZ = 4.0;
      const domeRing = new THREE.Mesh(
        new THREE.RingGeometry(Math.max(1, r - 0.28), r, 48),
        glowMat(0xfacc15, 0.9, 0.55, THREE.DoubleSide)
      );
      domeRing.rotation.x = -Math.PI / 2;
      domeRing.position.y = 0.06;
      root.add(drum, core, ring1, domeRing);
      break;
    }

    case 'chamber_trademark': {
      const gold = darkMetalMat(0xf59e0b, 0.22, 0.85);
      const base = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.3, 0.1, 6), steel);
      base.position.y = 0.05;
      const rim = new THREE.Mesh(new THREE.TorusGeometry(0.28, 0.028, 8, 18), gold);
      rim.rotation.x = Math.PI / 2;
      rim.position.y = 0.08;
      const prism = new THREE.Mesh(new THREE.OctahedronGeometry(0.14, 0), glowMat(0xfef08a, 1.2));
      prism.position.y = 0.3;
      prism.userData.animSpinY = 4.5;
      prism.userData.animBobY = 3.5;
      root.add(base, rim, prism);
      break;
    }

    case 'chamber_rendezvous': {
      const r = opts?.ringRadius ?? 13;
      const gold = darkMetalMat(0xf59e0b, 0.22, 0.88);
      const base = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.36, 0.12, 3), steel);
      base.position.y = 0.06;
      const card = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.44, 0.05), gold);
      card.position.y = 0.42;
      card.userData.animSpinY = 2.6;
      const spire = new THREE.Mesh(new THREE.OctahedronGeometry(0.12, 0), glowMat(0xfef08a, 1.2));
      spire.position.y = 0.78;
      spire.userData.animBobY = 3.2;
      const ring = new THREE.Mesh(
        new THREE.RingGeometry(Math.max(0.5, r - 0.18), r, 48),
        glowMat(0xfacc15, 0.85, 0.42, THREE.DoubleSide)
      );
      ring.rotation.x = -Math.PI / 2;
      ring.position.y = 0.05;
      root.add(base, card, spire, ring);
      break;
    }

    case 'deadlock_sonic_sensor': {
      const plate = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.26, 0.08, 8), steel);
      plate.rotation.x = Math.PI / 2;
      const dish = new THREE.Mesh(new THREE.TorusGeometry(0.18, 0.032, 8, 16), matteChassisMat(0xcbd5e1, 0.3, 0.65));
      dish.position.z = -0.04;
      const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.09, 0), glowMat(0x38bdf8, 1.2));
      core.position.z = -0.06;
      core.userData.animSpinZ = 5.0;
      const wingL = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.05, 0.06), slate);
      wingL.position.set(-0.24, 0, 0);
      const wingR = wingL.clone();
      wingR.position.x = 0.24;
      root.add(plate, dish, core, wingL, wingR);
      break;
    }

    case 'deadlock_barrier_mesh': {
      const wireMat = crystalMat(0x38bdf8, 0x0284c7, 0.38, 0.6);
      const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.38, 2.35, 6), steel);
      hub.position.y = 1.18;
      const hubCore = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 2.48, 6), glowMat(0x38bdf8, 1.15));
      hubCore.position.y = 1.24;
      root.add(hub, hubCore);
      for (let i = 0; i < 4; i++) {
        const a = (i * Math.PI) / 2;
        const arm = new THREE.Group();
        arm.rotation.y = a;
        const panel = new THREE.Mesh(new THREE.BoxGeometry(3.3, 2.2, 0.12), wireMat);
        panel.position.set(1.75, 1.1, 0);
        const topBar = new THREE.Mesh(new THREE.BoxGeometry(3.35, 0.08, 0.16), glowMat(0x7dd3fc, 1.0));
        topBar.position.set(1.75, 2.2, 0);
        const pylon = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.2, 2.25, 6), steel);
        pylon.position.set(3.4, 1.12, 0);
        const pylonCap = new THREE.Mesh(new THREE.OctahedronGeometry(0.16, 0), glowMat(0x38bdf8, 1.1));
        pylonCap.position.set(3.4, 2.32, 0);
        arm.add(panel, topBar, pylon, pylonCap);
        root.add(arm);
      }
      break;
    }

    case 'deadlock_cocoon': {
      const shell = new THREE.Mesh(new THREE.CapsuleGeometry(0.46, 1.05, 8, 16), crystalMat(0x38bdf8, 0x0284c7, 0.72, 0.75));
      for (let i = -2; i <= 2; i++) {
        const band = new THREE.Mesh(new THREE.TorusGeometry(0.5 - Math.abs(i) * 0.04, 0.028, 6, 16), darkMetalMat(0x94a3b8, 0.25, 0.85));
        band.rotation.x = Math.PI / 2 + i * 0.12;
        band.position.y = i * 0.28;
        band.userData.animSpinZ = (i % 2 === 0 ? 1 : -1) * 3.5;
        root.add(band);
      }
      root.add(shell);
      break;
    }

    case 'vyse_arc_rose': {
      const metalPurple = darkMetalMat(0x581c87, 0.22, 0.88);
      const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.14, 0), glowMat(0xf0abfc, 1.3));
      core.userData.animSpinY = 5.0;
      for (let i = 0; i < 5; i++) {
        const a = (i * Math.PI * 2) / 5;
        const petal = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.26, 4), metalPurple);
        petal.position.set(Math.cos(a) * 0.14, Math.sin(a) * 0.14, -0.02);
        petal.rotation.z = a - Math.PI / 2;
        petal.rotation.x = 0.4;
        root.add(petal);
      }
      root.add(core);
      break;
    }

    case 'vyse_shear': {
      const bar = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.07, 0.22), darkMetalMat(0x3b0764, 0.25, 0.85));
      bar.position.y = 0.035;
      const seam = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.04, 0.06), glowMat(0xc084fc, 1.15));
      seam.position.y = 0.065;
      root.add(bar, seam);
      break;
    }

    case 'vyse_razorvine': {
      const base = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.04, 8, 16), darkMetalMat(0x4c1d95, 0.25, 0.85));
      base.rotation.x = Math.PI / 2;
      base.position.y = 0.05;
      const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.12, 0), glowMat(0xd8b4fe, 1.1));
      core.position.y = 0.08;
      for (let i = 0; i < 6; i++) {
        const a = (i * Math.PI * 2) / 6;
        const thorn = new THREE.Mesh(new THREE.ConeGeometry(0.035, 0.18, 4), darkMetalMat(0x7e22ce, 0.2, 0.9));
        thorn.position.set(Math.cos(a) * 0.24, 0.09, Math.sin(a) * 0.24);
        thorn.rotation.z = -Math.cos(a) * 0.6;
        thorn.rotation.x = Math.sin(a) * 0.6;
        root.add(thorn);
      }
      root.add(base, core);
      break;
    }

    case 'vyse_steel_garden': {
      const r = opts?.ringRadius ?? 28;
      const ring = new THREE.Mesh(
        new THREE.RingGeometry(Math.max(1, r - 0.35), r, 52),
        glowMat(0xc084fc, 1.0, 0.68, THREE.DoubleSide)
      );
      ring.rotation.x = -Math.PI / 2;
      ring.position.y = 0.08;
      root.add(ring);
      for (let i = 0; i < 12; i++) {
        const a = (i * Math.PI * 2) / 12;
        const spire = new THREE.Mesh(new THREE.ConeGeometry(0.18, 1.45, 4), darkMetalMat(0x6b21a8, 0.2, 0.88));
        spire.position.set(Math.cos(a) * (r * 0.95), 0.72, Math.sin(a) * (r * 0.95));
        root.add(spire);
      }
      break;
    }

    case 'veto_vortex': {
      const outer = new THREE.Mesh(new THREE.TorusGeometry(0.52, 0.065, 10, 24), glowMat(0x38bdf8, 1.05));
      outer.rotation.x = Math.PI / 2;
      outer.position.y = 0.1;
      outer.userData.animSpinZ = 4.2;
      const inner = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.045, 8, 18), glowMat(0x818cf8, 1.15));
      inner.rotation.x = Math.PI / 2;
      inner.position.y = 0.14;
      inner.userData.animSpinZ = -6.5;
      const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.14, 0), crystalMat(0x0284c7, 0x38bdf8, 0.92, 1.1));
      core.position.y = 0.32;
      core.userData.animBobY = 4.0;
      root.add(outer, inner, core);
      break;
    }

    case 'veto_chokehold': {
      const base = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.42, 0.12, 8), darkMetalMat(0x312e81, 0.35, 0.6));
      base.position.y = 0.06;
      const core = new THREE.Mesh(new THREE.SphereGeometry(0.16, 10, 8), glowMat(0x6366f1, 1.15));
      core.position.y = 0.14;
      for (let i = 0; i < 4; i++) {
        const a = (i * Math.PI) / 2;
        const jaw = new THREE.Mesh(new THREE.ConeGeometry(0.07, 0.28, 4), darkMetalMat(0x4338ca, 0.3, 0.7));
        jaw.position.set(Math.cos(a) * 0.26, 0.18, Math.sin(a) * 0.26);
        jaw.rotation.z = Math.cos(a) * 0.55;
        jaw.rotation.x = -Math.sin(a) * 0.55;
        root.add(jaw);
      }
      root.add(base, core);
      break;
    }

    case 'veto_interceptor': {
      for (let i = 0; i < 3; i++) {
        const a = (i * Math.PI * 2) / 3;
        const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.032, 0.52, 6), steel);
        leg.position.set(Math.sin(a) * 0.2, 0.22, Math.cos(a) * 0.2);
        leg.rotation.z = -Math.sin(a) * 0.38;
        leg.rotation.x = Math.cos(a) * 0.38;
        root.add(leg);
      }
      const pylon = new THREE.Mesh(new THREE.OctahedronGeometry(0.24, 0), crystalMat(0x22d3ee, 0x0891b2, 0.94, 1.0));
      pylon.position.y = 0.78;
      pylon.userData.animSpinY = 5.0;
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.38, 0.03, 8, 20), glowMat(0x67e8f9, 1.1));
      ring.position.y = 0.78;
      ring.rotation.x = Math.PI / 2;
      ring.userData.animSpinZ = -7.0;
      root.add(pylon, ring);
      break;
    }

    case 'brimstone_stim':
    case 'controller_beacon': {
      const r = opts?.ringRadius ?? 0;
      const base = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.32, 0.32, 10), steel);
      base.position.y = 0.16;
      const emitter = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.18, 0.44, 10), glowMat(color, 1.05));
      emitter.position.y = 0.26;
      for (let i = 0; i < 4; i++) {
        const a = (i * Math.PI) / 2;
        const fin = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.24, 0.18), matteChassisMat(accent));
        fin.position.set(Math.sin(a) * 0.26, 0.14, Math.cos(a) * 0.26);
        fin.rotation.y = a;
        root.add(fin);
      }
      const halo = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.025, 8, 18), glowMat(color, 1.1));
      halo.rotation.x = Math.PI / 2;
      halo.position.y = 0.46;
      halo.userData.animSpinZ = 4.0;
      root.add(base, emitter, halo);
      if (r > 0.5) {
        const ring = new THREE.Mesh(
          new THREE.RingGeometry(Math.max(0.3, r * 0.88), r, 36),
          glowMat(color, 0.85, 0.62, THREE.DoubleSide)
        );
        ring.rotation.x = -Math.PI / 2;
        ring.position.y = 0.08;
        root.add(ring);
      }
      break;
    }

    case 'astra_star': {
      const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.32, 0), glowMat(0xe879f9, 1.25));
      core.position.y = 0.42;
      core.userData.animSpinY = 3.2;
      core.userData.animBobY = 2.8;
      const ring1 = new THREE.Mesh(new THREE.TorusGeometry(0.52, 0.032, 8, 22), darkMetalMat(0xfbbf24, 0.2, 0.88));
      ring1.position.y = 0.42;
      ring1.rotation.x = Math.PI * 0.35;
      ring1.userData.animSpinZ = 3.5;
      const ring2 = new THREE.Mesh(new THREE.TorusGeometry(0.44, 0.024, 8, 20), glowMat(0xc084fc, 1.1));
      ring2.position.y = 0.42;
      ring2.rotation.y = Math.PI * 0.4;
      ring2.userData.animSpinX = -4.2;
      const floorRing = new THREE.Mesh(new THREE.RingGeometry(0.46, 0.62, 24), glowMat(0xa855f7, 0.9, 0.65, THREE.DoubleSide));
      floorRing.rotation.x = -Math.PI / 2;
      floorRing.position.y = 0.05;
      root.add(core, ring1, ring2, floorRing);
      break;
    }

    case 'viper_orb':
    case 'viper_wall_node': {
      const scale = kind === 'viper_wall_node' ? 0.72 : 1.0;
      const body = new THREE.Mesh(new THREE.CylinderGeometry(0.2 * scale, 0.26 * scale, 0.16 * scale, 8), steel);
      body.position.y = 0.08 * scale;
      const nozzle = new THREE.Mesh(new THREE.CylinderGeometry(0.1 * scale, 0.14 * scale, 0.12 * scale, 8), glowMat(0x22c55e, 1.15));
      nozzle.position.y = 0.18 * scale;
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.23 * scale, 0.024 * scale, 6, 14), glowMat(0x4ade80, 1.0));
      ring.rotation.x = Math.PI / 2;
      ring.position.y = 0.12 * scale;
      root.add(body, nozzle, ring);
      break;
    }

    case 'phoenix_return': {
      const base = new THREE.Mesh(new THREE.TorusGeometry(0.68, 0.07, 10, 24), glowMat(0xf97316, 1.15));
      base.rotation.x = Math.PI / 2;
      base.position.y = 0.09;
      const inner = new THREE.Mesh(new THREE.RingGeometry(0.28, 0.56, 20), glowMat(0xfef08a, 1.0, 0.72, THREE.DoubleSide));
      inner.rotation.x = -Math.PI / 2;
      inner.position.y = 0.06;
      for (let i = 0; i < 6; i++) {
        const a = (i * Math.PI * 2) / 6;
        const tongue = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.48, 4), glowMat(i % 2 === 0 ? 0xf97316 : 0xfef08a, 1.2, 0.88));
        tongue.position.set(Math.cos(a) * 0.56, 0.26, Math.sin(a) * 0.56);
        root.add(tongue);
      }
      root.add(base, inner);
      break;
    }

    case 'anchor_beacon':
    case 'yoru_gatecrash': {
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.055, 10, 22), glowMat(color, 1.1));
      ring.rotation.x = Math.PI / 2;
      ring.position.y = 0.1;
      ring.userData.animSpinZ = 4.0;
      const crystal = new THREE.Mesh(new THREE.OctahedronGeometry(0.19, 0), crystalMat(color, accent, 0.92, 1.0));
      crystal.position.y = 0.44;
      crystal.userData.animSpinY = 5.5;
      crystal.userData.animBobY = 3.8;
      const orbit = new THREE.Mesh(new THREE.TorusGeometry(0.3, 0.02, 8, 16), glowMat(0xe0f2fe, 1.0));
      orbit.position.y = 0.44;
      orbit.userData.animSpinX = 6.0;
      root.add(ring, crystal, orbit);
      break;
    }

    case 'reyna_soul_orb': {
      const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.26, 1), glowMat(0xd8b4fe, 1.25));
      core.userData.animSpinY = 5.0;
      const halo1 = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.032, 8, 20), glowMat(0xa855f7, 1.05, 0.88));
      halo1.userData.animSpinX = 5.5;
      const halo2 = new THREE.Mesh(new THREE.TorusGeometry(0.36, 0.022, 8, 18), glowMat(0xf0abfc, 0.95, 0.8));
      halo2.rotation.y = Math.PI / 2;
      halo2.userData.animSpinZ = -6.5;
      root.add(core, halo1, halo2);
      break;
    }

    case 'reyna_leer': {
      // Iconic Reyna floating eldritch violet Eye!
      const sclera = new THREE.Mesh(new THREE.OctahedronGeometry(0.42, 1), crystalMat(0x9333ea, 0x581c87, 0.95, 0.85));
      const pupil = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.46, 0.48), darkMetalMat(0x09090b, 0.1, 0.3));
      const irisRing = new THREE.Mesh(new THREE.TorusGeometry(0.56, 0.045, 8, 20), glowMat(0xd8b4fe, 1.15));
      irisRing.userData.animSpinZ = 4.0;
      for (let i = 0; i < 6; i++) {
        const a = (i * Math.PI * 2) / 6;
        const tendril = new THREE.Mesh(new THREE.ConeGeometry(0.075, 0.38, 4), glowMat(0xc084fc, 0.95));
        tendril.position.set(Math.cos(a) * 0.56, Math.sin(a) * 0.56, 0);
        tendril.rotation.z = a - Math.PI / 2;
        root.add(tendril);
      }
      root.userData.animBobY = 3.2;
      root.add(sclera, pupil, irisRing);
      break;
    }

    case 'iso_orb': {
      const diamond = new THREE.Mesh(new THREE.OctahedronGeometry(0.32, 0), crystalMat(0xa855f7, 0x7e22ce, 0.94, 1.1));
      diamond.userData.animSpinY = 5.5;
      const frame1 = new THREE.Mesh(new THREE.TorusGeometry(0.46, 0.028, 6, 4), glowMat(0xe879f9, 1.2));
      frame1.userData.animSpinZ = 4.0;
      const frame2 = new THREE.Mesh(new THREE.TorusGeometry(0.46, 0.022, 6, 4), glowMat(0xc084fc, 1.05));
      frame2.rotation.y = Math.PI / 2;
      frame2.userData.animSpinX = -4.5;
      root.add(diamond, frame1, frame2);
      break;
    }

    case 'hush_standby': {
      const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.16, 0), glowMat(color, 1.2));
      core.userData.animSpinY = 6.0;
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.022, 8, 16), darkMetalMat(0xfbbf24, 0.2, 0.85));
      ring.userData.animSpinX = 7.0;
      root.add(core, ring);
      break;
    }

    case 'gekko_orb': {
      const bubble = new THREE.Mesh(new THREE.IcosahedronGeometry(0.32, 1), crystalMat(0xa3e635, 0x65a30d, 0.65, 0.8));
      const inner = new THREE.Mesh(new THREE.OctahedronGeometry(0.16, 0), glowMat(0xd9f99d, 1.25));
      inner.userData.animSpinY = 5.5;
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.38, 0.022, 8, 18), glowMat(0x22d3ee, 1.0));
      ring.rotation.x = Math.PI / 2;
      ring.userData.animSpinZ = 4.0;
      root.userData.animBobY = 3.5;
      root.add(bubble, inner, ring);
      break;
    }

    case 'miks_pulse': {
      for (let i = 0; i < 3; i++) {
        const a = (i * Math.PI * 2) / 3;
        const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.036, 0.36, 6), steel);
        leg.position.set(Math.sin(a) * 0.22, 0.16, Math.cos(a) * 0.22);
        leg.rotation.z = -Math.sin(a) * 0.45;
        leg.rotation.x = Math.cos(a) * 0.45;
        root.add(leg);
      }
      const speaker = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.28, 0.34, 12), steel);
      speaker.position.y = 0.4;
      const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.2, 0), glowMat(color, 1.2));
      core.position.y = 0.72;
      core.userData.animSpinY = 6.0;
      const wave = new THREE.Mesh(new THREE.TorusGeometry(0.38, 0.026, 8, 20), glowMat(color, 1.1));
      wave.rotation.x = Math.PI / 2;
      wave.position.y = 0.68;
      wave.userData.animPulseScale = 7.0;
      root.add(speaker, core, wave);
      break;
    }

    case 'recon_wave': {
      // Multi-ring layered tactical sonar pulse (replaces plain wireframe sphere)
      const mainRing = new THREE.Mesh(new THREE.TorusGeometry(1.0, 0.035, 8, 36), glowMat(color, 1.2, 0.78));
      mainRing.rotation.x = Math.PI / 2;
      const upperRing = new THREE.Mesh(new THREE.TorusGeometry(0.84, 0.02, 8, 32), glowMat(color, 1.0, 0.52));
      upperRing.rotation.x = Math.PI / 2;
      upperRing.position.y = 0.18;
      const shell = new THREE.Mesh(new THREE.IcosahedronGeometry(1.0, 1), glowMat(color, 0.9, 0.16, THREE.DoubleSide));
      shell.material.wireframe = true;
      root.add(mainRing, upperRing, shell);
      break;
    }

    case 'harbor_cove_shield': {
      const r = opts?.radius ?? 3.8;
      const dome = new THREE.Mesh(
        new THREE.IcosahedronGeometry(r, 2),
        crystalMat(0x5eead4, 0x0d9488, 0.32, 0.65)
      );
      const frame = new THREE.Mesh(
        new THREE.IcosahedronGeometry(r * 1.005, 1),
        glowMat(0x99f6e4, 1.0, 0.72)
      );
      frame.material.wireframe = true;
      const equator = new THREE.Mesh(
        new THREE.TorusGeometry(r * 0.99, 0.08, 8, 36),
        darkMetalMat(0xd97706, 0.25, 0.85)
      );
      equator.rotation.x = Math.PI / 2;
      root.add(dome, frame, equator);
      break;
    }

    case 'custom_bug_trap': {
      const hex = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.3, 0.12, 6), steel);
      hex.position.y = 0.06;
      const chip = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.08, 0.18), glowMat(0x38bdf8, 1.1));
      chip.position.y = 0.13;
      for (let i = 0; i < 6; i++) {
        const a = (i * Math.PI * 2) / 6;
        const leg = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.04, 0.18), slate);
        leg.position.set(Math.sin(a) * 0.28, 0.05, Math.cos(a) * 0.28);
        leg.rotation.y = a;
        root.add(leg);
      }
      const scanRing = new THREE.Mesh(new THREE.RingGeometry(0.36, 0.48, 24), glowMat(0x38bdf8, 0.95, 0.72, THREE.DoubleSide));
      scanRing.rotation.x = -Math.PI / 2;
      scanRing.position.y = 0.03;
      root.add(hex, chip, scanRing);
      break;
    }

    case 'custom_happy_campus': {
      const r = opts?.radius ?? 5;
      const disc = new THREE.Mesh(new THREE.CylinderGeometry(r, r, 0.04, 32), crystalMat(0x34d399, 0x059669, 0.2, 0.55));
      disc.position.y = 0.02;
      const ring = new THREE.Mesh(new THREE.RingGeometry(r - 0.25, r, 36), glowMat(0x6ee7b7, 1.0, 0.85, THREE.DoubleSide));
      ring.rotation.x = -Math.PI / 2;
      ring.position.y = 0.06;
      const pylon = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.22, 0.45, 8), steel);
      pylon.position.y = 0.22;
      const crystal = new THREE.Mesh(new THREE.OctahedronGeometry(0.22, 0), glowMat(0x34d399, 1.2));
      crystal.position.y = 0.68;
      crystal.userData.animSpinY = 3.5;
      crystal.userData.animBobY = 3.0;
      root.add(disc, ring, pylon, crystal);
      break;
    }

    case 'custom_tailwind_cheer': {
      const w = opts?.width ?? 4;
      const l = opts?.length ?? 14;
      const lane = new THREE.Mesh(new THREE.BoxGeometry(w, 0.05, l), crystalMat(0x38bdf8, 0x0284c7, 0.28, 0.7));
      lane.position.set(0, 0.04, -l / 2);
      root.add(lane);
      for (const side of [-1, 1]) {
        const rail = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.16, l), glowMat(0x7dd3fc, 1.0, 0.82));
        rail.position.set(side * (w * 0.5), 0.1, -l / 2);
        root.add(rail);
      }
      const chevCount = Math.max(3, Math.floor(l / 2.8));
      for (let i = 0; i < chevCount; i++) {
        const cz = -1.4 - i * (l / chevCount);
        const chevL = new THREE.Mesh(new THREE.BoxGeometry(w * 0.36, 0.08, 0.18), glowMat(0xe0f2fe, 1.15, 0.85));
        chevL.position.set(-w * 0.15, 0.12, cz);
        chevL.rotation.y = 0.45;
        const chevR = chevL.clone();
        chevR.position.x = w * 0.15;
        chevR.rotation.y = -0.45;
        root.add(chevL, chevR);
      }
      break;
    }

    case 'custom_live_broadcast': {
      const r = opts?.radius ?? 6;
      const cyl = new THREE.Mesh(new THREE.CylinderGeometry(r, r, 3.4, 32, 1, true), crystalMat(0xf43f5e, 0xe11d48, 0.18, 0.75));
      cyl.position.y = 1.7;
      const ring = new THREE.Mesh(new THREE.RingGeometry(r - 0.28, r, 36), glowMat(0xfb7185, 1.05, 0.85, THREE.DoubleSide));
      ring.rotation.x = -Math.PI / 2;
      ring.position.y = 0.06;
      const tower = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.22, 1.1, 8), steel);
      tower.position.y = 0.55;
      const dish = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.04, 8, 18), glowMat(0xf43f5e, 1.2));
      dish.position.y = 1.22;
      dish.rotation.x = Math.PI / 2;
      dish.userData.animPulseScale = 6.0;
      root.add(cyl, ring, tower, dish);
      break;
    }

    case 'custom_tpose_dome': {
      const r = opts?.radius ?? 5;
      const dome = new THREE.Mesh(new THREE.IcosahedronGeometry(r, 2), crystalMat(0x312e81, 0x4f46e5, 1.0, 0.65));
      dome.material.side = THREE.DoubleSide;
      const cage = new THREE.Mesh(new THREE.IcosahedronGeometry(r * 1.01, 1), glowMat(0x818cf8, 1.05, 0.75));
      cage.material.wireframe = true;
      const ring = new THREE.Mesh(new THREE.TorusGeometry(r, 0.09, 8, 36), glowMat(0xa5b4fc, 1.1));
      ring.rotation.x = Math.PI / 2;
      ring.position.y = -1.2;
      root.add(dome, cage, ring);
      break;
    }

    default: {
      // Generic tactical beacon/deployable pylon
      const base = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.32, 0.28, 8), steel);
      base.position.y = 0.14;
      const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.22, 0), glowMat(color, 1.05));
      core.position.y = 0.44;
      core.userData.animSpinY = 4.5;
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.026, 8, 16), glowMat(accent, 1.0));
      ring.rotation.x = Math.PI / 2;
      ring.position.y = 0.28;
      root.add(base, core, ring);
      break;
    }
  }

  tagDeployableId(root, 'deployableId', deployableId);
  return root;
}

// ============================================================================
// 5. ABILITY WALLS (Sage Ice Crystals, Phoenix Blaze, Viper Screen, Neon, Harbor, Astra, Vyse)
// ============================================================================

export function buildAbilityWallModel(
  kind: AbilityWallVisualKind,
  length: number,
  height: number,
  thickness: number,
  color: number,
  secondaryColor?: number,
  isPreview = false
): THREE.Group {
  const root = new THREE.Group();
  root.name = `ability_wall_${kind}`;
  const accent = secondaryColor ?? color;

  if (kind === 'sage_ice') {
    // 4 segmented faceted light-blue to deep-blue ice crystal blocks with beveled caps & frost trim
    const segCount = Math.max(2, Math.min(5, Math.round(length / 2.2)));
    const segW = length / segCount;
    const iceMat = crystalMat(
      color,
      accent,
      isPreview ? 0.36 : 0.96,
      isPreview ? 0.35 : 0.28
    );
    const capMat = glowMat(0xe0f2fe, isPreview ? 0.4 : 0.55, isPreview ? 0.35 : 0.9);
    const baseMat = matteChassisMat(0x0369a1, 0.38, 0.25);

    for (let i = 0; i < segCount; i++) {
      const sx = -length * 0.5 + segW * (i + 0.5);
      const hVar = height * (0.94 + (i % 2 === 0 ? 0.06 : 0.01));
      const block = new THREE.Mesh(
        new THREE.BoxGeometry(segW * 0.94, hVar * 0.88, thickness),
        iceMat
      );
      block.position.set(sx, hVar * 0.44 - height * 0.5, 0);
      const crystalCap = new THREE.Mesh(
        new THREE.ConeGeometry(Math.min(segW, thickness) * 0.62, hVar * 0.16, 4),
        capMat
      );
      crystalCap.rotation.y = Math.PI / 4;
      crystalCap.position.set(sx, hVar * 0.94 - height * 0.5, 0);
      const plinth = new THREE.Mesh(
        new THREE.BoxGeometry(segW * 0.97, 0.22, thickness * 1.1),
        baseMat
      );
      plinth.position.set(sx, 0.11 - height * 0.5, 0);
      root.add(block, crystalCap, plinth);
    }
    return root;
  }

  if (kind === 'vyse_shear_wall') {
    // Indestructible silver-purple liquid-metal thorn barrier
    const liquidMat = darkMetalMat(0x64748b, 0.14, 0.92);
    const purpleMat = darkMetalMat(0x581c87, 0.2, 0.86);
    const core = new THREE.Mesh(new THREE.BoxGeometry(length, height * 0.88, thickness * 0.72), liquidMat);
    core.position.y = -height * 0.06;
    const vein = new THREE.Mesh(new THREE.BoxGeometry(length * 0.98, 0.16, thickness * 0.85), glowMat(0xa855f7, 0.9));
    const thornCount = Math.max(4, Math.floor(length / 0.85));
    for (let i = 0; i < thornCount; i++) {
      const tx = -length * 0.46 + (i / Math.max(1, thornCount - 1)) * (length * 0.92);
      const thorn = new THREE.Mesh(
        new THREE.ConeGeometry(0.24, height * 0.34, 4),
        i % 2 === 0 ? liquidMat : purpleMat
      );
      thorn.position.set(tx, height * 0.45, 0);
      root.add(thorn);
    }
    root.add(core, vein);
    return root;
  }

  if (kind === 'custom_firewall' || kind === 'custom_wide_block') {
    const steel = darkMetalMat(0x1e293b);
    const panel = new THREE.Mesh(
      new THREE.BoxGeometry(length, height, thickness),
      crystalMat(color, accent, kind === 'custom_firewall' ? 0.52 : 0.78, 0.6)
    );
    const topRail = new THREE.Mesh(new THREE.BoxGeometry(length + 0.1, 0.14, thickness + 0.08), glowMat(color, 1.1));
    topRail.position.y = height * 0.5;
    const botRail = topRail.clone();
    botRail.position.y = -height * 0.5;
    for (const s of [-1, 1]) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.15, height + 0.16, 8), steel);
      post.position.x = s * (length * 0.5);
      root.add(post);
    }
    root.add(panel, topRail, botRail);
    return root;
  }

  // Energy / Flame / Toxic / Water / Cosmic Curtain Walls (opaque sight blockers)
  const opacity = 1.0;
  const curtain = new THREE.Mesh(
    new THREE.BoxGeometry(length, height, thickness),
    crystalMat(color, accent, opacity, 0.68)
  );
  const groundStrip = new THREE.Mesh(
    new THREE.BoxGeometry(length, 0.22, thickness * 1.35),
    glowMat(accent, 1.15, 0.92)
  );
  groundStrip.position.y = -height * 0.5 + 0.11;

  const topCrest = new THREE.Mesh(
    new THREE.BoxGeometry(length, 0.16, thickness * 1.15),
    glowMat(kind === 'phoenix_blaze' ? 0xfef08a : color, 1.1, 0.82)
  );
  topCrest.position.y = height * 0.5 - 0.04;

  // Periodic vertical energy ribs / flame tongues / water columns
  const ribCount = Math.max(2, Math.min(8, Math.floor(length / 2.2)));
  for (let i = 0; i < ribCount; i++) {
    const rx = ribCount === 1 ? 0 : -length * 0.44 + (i / (ribCount - 1)) * (length * 0.88);
    if (kind === 'phoenix_blaze') {
      const flame = new THREE.Mesh(
        new THREE.ConeGeometry(0.28, 0.65, 4),
        glowMat(0xfef08a, 1.25, 0.86)
      );
      flame.position.set(rx, height * 0.5 + 0.24, 0);
      root.add(flame);
    } else {
      const rib = new THREE.Mesh(
        new THREE.BoxGeometry(0.14, height * 0.96, thickness * 1.18),
        glowMat(accent, 0.95, 0.65)
      );
      rib.position.set(rx, 0, 0);
      root.add(rib);
    }
  }

  root.add(curtain, groundStrip, topCrest);
  return root;
}

// ============================================================================
// 6. GROUND ZONES & ORBITAL BEAMS (Slow Fields, Mollies, Nanoswarm, Orbital Strike)
// ============================================================================

export function buildAbilityZoneModel(
  kind: 'slow_field' | 'dot_pool' | 'orbital_beam',
  radius: number,
  color: number
): THREE.Group {
  const root = new THREE.Group();
  root.name = `ability_zone_${kind}`;

  if (kind === 'orbital_beam') {
    const h = 34.0;
    const outer = new THREE.Mesh(
      new THREE.CylinderGeometry(radius * 1.02, radius * 1.08, h, 32, 1, true),
      glowMat(color, 1.1, 0.28, THREE.DoubleSide)
    );
    outer.position.y = h * 0.5;
    const midSheath = new THREE.Mesh(
      new THREE.CylinderGeometry(radius * 0.68, radius * 0.78, h, 24, 1, true),
      glowMat(color, 1.3, 0.4, THREE.DoubleSide)
    );
    midSheath.position.y = h * 0.5;
    const inner = new THREE.Mesh(
      new THREE.CylinderGeometry(radius * 0.38, radius * 0.48, h, 20, 1, true),
      glowMat(0xfef9c3, 1.6, 0.66, THREE.DoubleSide)
    );
    inner.position.y = h * 0.5;
    const scorch = new THREE.Mesh(
      new THREE.RingGeometry(radius * 0.86, radius * 1.08, 40),
      glowMat(color, 1.25, 0.82, THREE.DoubleSide)
    );
    scorch.rotation.x = -Math.PI / 2;
    scorch.position.y = 0.08;
    const scorchOuter = new THREE.Mesh(
      new THREE.RingGeometry(radius * 1.1, radius * 1.22, 40),
      glowMat(0xfef08a, 1.1, 0.48, THREE.DoubleSide)
    );
    scorchOuter.rotation.x = -Math.PI / 2;
    scorchOuter.position.y = 0.09;

    const haloHeights = [0.65, 5.5, 12.0];
    const halos = haloHeights.map((hy, idx) => {
      const ring = new THREE.Mesh(
        new THREE.TorusGeometry(radius * (1.0 - idx * 0.08), 0.12 - idx * 0.015, 10, 36),
        glowMat(idx === 1 ? color : 0xfef08a, 1.2, 0.68)
      );
      ring.rotation.x = Math.PI / 2;
      ring.position.y = hy;
      ring.userData.animSpinZ = (idx % 2 === 0 ? 1 : -1) * (3.0 + idx * 0.8);
      ring.userData.animBobY = 2.8 + idx * 0.7;
      ring.userData.animAmp = 0.28;
      ring.userData.animPhase = idx * 1.6;
      return ring;
    });
    root.add(outer, midSheath, inner, scorch, scorchOuter, ...halos);
    return root;
  }

  if (kind === 'slow_field') {
    const disc = new THREE.Mesh(
      new THREE.CylinderGeometry(radius, radius, 0.05, 28),
      crystalMat(color, color, 0.44, 0.45)
    );
    disc.position.y = 0.025;
    const rim = new THREE.Mesh(
      new THREE.RingGeometry(Math.max(0.2, radius - 0.28), radius + 0.04, 36),
      glowMat(color, 0.95, 0.72, THREE.DoubleSide)
    );
    rim.rotation.x = -Math.PI / 2;
    rim.position.y = 0.06;
    // Low, subtle translucent rim so hazard boundary is clear without obstructing sightlines
    const auraWall = new THREE.Mesh(
      new THREE.CylinderGeometry(radius, radius * 0.98, 0.36, 32, 1, true),
      glowMat(color, 0.8, 0.14, THREE.DoubleSide)
    );
    auraWall.position.y = 0.19;
    const topRing = new THREE.Mesh(
      new THREE.TorusGeometry(radius, 0.036, 8, 36),
      glowMat(0xe0f2fe, 0.95, 0.46)
    );
    topRing.rotation.x = Math.PI / 2;
    topRing.position.y = 0.35;
    topRing.userData.animSpinZ = 1.4;
    // Low glittering frost/energy shards along the floor
    const shardCount = Math.min(10, Math.max(6, Math.round(radius * 1.9)));
    for (let i = 0; i < shardCount; i++) {
      const a = (i * Math.PI * 2) / shardCount + 0.25;
      const dist = radius * (0.45 + (i % 3) * 0.22);
      const shard = new THREE.Mesh(
        new THREE.ConeGeometry(0.14, 0.34, 4),
        crystalMat(color, 0xe0f2fe, 0.72, 0.5)
      );
      shard.position.set(Math.cos(a) * dist, 0.17, Math.sin(a) * dist);
      shard.rotation.z = (i % 2 === 0 ? 1 : -1) * 0.22;
      root.add(shard);
    }
    root.add(disc, rim, auraWall, topRing);
    return root;
  }

  // Dot pool (Phoenix Hot Hands, Brimstone Incendiary, Viper Snake Bite, Killjoy Nanoswarm, Vyse Razorvine)
  const disc = new THREE.Mesh(
    new THREE.CylinderGeometry(radius, radius, 0.06, 28),
    crystalMat(color, color, 0.56, 0.78)
  );
  disc.position.y = 0.03;
  const rim = new THREE.Mesh(
    new THREE.RingGeometry(Math.max(0.2, radius - 0.3), radius + 0.06, 36),
    glowMat(color, 1.05, 0.78, THREE.DoubleSide)
  );
  rim.rotation.x = -Math.PI / 2;
  rim.position.y = 0.07;
  const auraWall = new THREE.Mesh(
    new THREE.CylinderGeometry(radius * 1.01, radius, 0.48, 32, 1, true),
    glowMat(color, 0.9, 0.16, THREE.DoubleSide)
  );
  auraWall.position.y = 0.25;
  const heatRing = new THREE.Mesh(
    new THREE.TorusGeometry(radius * 0.96, 0.042, 8, 36),
    glowMat(0xfef08a, 1.0, 0.48)
  );
  heatRing.rotation.x = Math.PI / 2;
  heatRing.position.y = 0.46;
  heatRing.userData.animSpinZ = -1.8;
  const accentCount = Math.min(10, Math.max(6, Math.round(radius * 2.0)));
  for (let i = 0; i < accentCount; i++) {
    const a = (i * Math.PI * 2) / accentCount;
    const dist = radius * (0.35 + (i % 3) * 0.24);
    const ember = new THREE.Mesh(
      new THREE.ConeGeometry(0.13, 0.44, 4),
      glowMat(color, 1.1, 0.68)
    );
    ember.position.set(Math.cos(a) * dist, 0.22, Math.sin(a) * dist);
    ember.userData.animBobY = 6.5 + (i % 3) * 1.8;
    ember.userData.animAmp = 0.1;
    ember.userData.animPhase = i * 1.1;
    root.add(ember);
  }
  root.add(disc, rim, auraWall, heatRing);
  return root;
}
