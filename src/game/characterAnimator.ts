import * as THREE from 'three';

export type CharacterAnimState =
  | 'idle'
  | 'walk'
  | 'run'
  | 'jump'
  | 'fall'
  | 'action'
  | 'damage';

export type CharacterActionKind = 'shoot' | 'ability' | 'inspect';

export interface CharacterAnimInput {
  walkPhase: number;
  speedRatio: number;
  localMoveX: number;
  localMoveZ: number;
  idleTime: number;
  dt: number;
  isAirborne?: boolean;
  velY?: number;
  isRunning?: boolean;
  isCrouching?: boolean;
  /** 0..1 normalized pulse intensity for shoot / ability / inspect actions */
  actionPulse?: number;
  actionKind?: CharacterActionKind;
  /** 0..1 normalized pulse intensity for hit / damage flinch */
  damagePulse?: number;
  /** -1 or +1 lateral recoil twist direction on hit */
  damageDir?: number;
  /** Optional explicit state override (for showcase / testing) */
  forceState?: CharacterAnimState;
}

export interface CharacterLocomotionUniforms {
  uRpWalkPhase: { value: number };
  uRpWalkAmp: { value: number };
  uRpMoveX: { value: number };
  uRpMoveZ: { value: number };
  uRpIdleTime: { value: number };
  /** 0..1: 1 = relaxed arms folded smoothly down out of A-pose, 0 = raw bind / spread */
  uRpRelaxArm: { value: number };
  /** Per-model calibrated shoulder adduction angle in radians (~0.24 for .vmesh, ~0.38 for wide A-pose GLBs) */
  uRpArmRelaxAngle: { value: number };
  /** 0..1: smooth blend from Walk (0) to Run/Sprint (1) */
  uRpRunWeight: { value: number };
  /** 0..1: smooth airborne blend for Jump / Fall */
  uRpAirWeight: { value: number };
  /** -1..+1: normalized vertical velocity while airborne (+ ascending jump, - descending fall) */
  uRpAirVelY: { value: number };
  /** 0..1: smooth action intensity (shoot / ability / inspect) */
  uRpActionWeight: { value: number };
  /** 0 = shoot, 1 = ability, 2 = inspect */
  uRpActionKind: { value: number };
  /** 0..1: smooth damage / hit-flinch reaction weight */
  uRpDamageWeight: { value: number };
  /** -1..+1: damage twist side */
  uRpDamageDir: { value: number };
}

export const CHARACTER_IDENTITY_MAT4 = new THREE.Matrix4();

export function createCharacterLocomotionUniforms(): CharacterLocomotionUniforms {
  return {
    uRpWalkPhase: { value: 0 },
    uRpWalkAmp: { value: 0 },
    uRpMoveX: { value: 0 },
    uRpMoveZ: { value: -1 },
    uRpIdleTime: { value: Math.random() * 10 },
    uRpRelaxArm: { value: 1 },
    uRpArmRelaxAngle: { value: 0.24 },
    uRpRunWeight: { value: 0 },
    uRpAirWeight: { value: 0 },
    uRpAirVelY: { value: 0 },
    uRpActionWeight: { value: 0 },
    uRpActionKind: { value: 0 },
    uRpDamageWeight: { value: 0 },
    uRpDamageDir: { value: 1 },
  };
}

/**
 * Computes the local transform matrix from `obj` up to `root` purely from local `.matrix`
 * properties without mutating `root` or relying on `root.parent.matrixWorld`.
 */
function computeLocalToCharMatrix(
  root: THREE.Group,
  obj: THREE.Object3D,
  target: THREE.Matrix4
): THREE.Matrix4 {
  const chain: THREE.Object3D[] = [];
  let cur: THREE.Object3D | null = obj;
  while (cur && cur !== root) {
    cur.updateMatrix();
    chain.push(cur);
    cur = cur.parent;
  }
  target.identity();
  for (let i = chain.length - 1; i >= 0; i--) {
    target.multiply(chain[i].matrix);
  }
  return target;
}

/**
 * Empirically measures the normalized character half-width at arm/hand height (y in [0.72, 1.36])
 * so every static A-pose model (.vmesh or GLB) receives the exact shoulder adduction angle
 * needed to hang arms naturally at the sides without clipping into the torso/hips.
 */
export function measureModelArmRelaxAngle(
  root: THREE.Group,
  visualGroup: THREE.Object3D
): number {
  const toChar = new THREE.Matrix4();
  const v = new THREE.Vector3();

  let maxArmHalfWidth = 0;
  visualGroup.traverse((obj) => {
    if (!(obj instanceof THREE.Mesh) || !obj.geometry) return;
    const posAttr = obj.geometry.getAttribute('position');
    if (!posAttr || posAttr.count === 0) return;
    computeLocalToCharMatrix(root, obj, toChar);
    const step = Math.max(1, Math.floor(posAttr.count / 2400));
    for (let i = 0; i < posAttr.count; i += step) {
      v.fromBufferAttribute(posAttr, i).applyMatrix4(toChar);
      if (!Number.isFinite(v.x) || !Number.isFinite(v.y)) continue;
      if (v.y >= 0.72 && v.y <= 1.38) {
        const ax = Math.abs(v.x);
        if (ax > maxArmHalfWidth && ax < 1.35) {
          maxArmHalfWidth = ax;
        }
      }
    }
  });

  if (!Number.isFinite(maxArmHalfWidth) || maxArmHalfWidth <= 0.24) return 0.16;
  // Shoulder pivot sits around |x| = 0.168, y = 1.40; hand sits around y = 0.85 (dy ≈ 0.55).
  // Target relaxed hand |x| ≈ 0.235..0.255 (natural athletic clearance beside hips/holsters).
  const currentAngle = Math.atan2(Math.max(0, maxArmHalfWidth - 0.168), 0.55);
  const desiredRelaxedAngle = Math.atan2(0.245 - 0.168, 0.55); // ~0.139 rad
  return THREE.MathUtils.clamp(currentAngle - desiredRelaxedAngle, 0.16, 0.52);
}

/**
 * Injects the GPU Character Animation State Machine vertex shader into any MeshStandard/Physical material.
 * Preserves any existing onBeforeCompile hook (such as high-res frontal face projection on custom GLBs).
 */
export function attachCharacterAnimShaderToMaterial(
  mat: THREE.Material,
  sharedUniforms: CharacterLocomotionUniforms,
  toCharMat: THREE.Matrix4,
  fromCharMat: THREE.Matrix4
): void {
  if (mat.userData.__rpAnimShaderAttached) return;
  mat.userData.__rpAnimShaderAttached = true;

  const hasOwnCompile = Object.prototype.hasOwnProperty.call(mat, 'onBeforeCompile');
  const prevCompile = hasOwnCompile ? mat.onBeforeCompile : null;
  const hasOwnCacheKey = Object.prototype.hasOwnProperty.call(mat, 'customProgramCacheKey');
  const prevCacheKey = hasOwnCacheKey ? mat.customProgramCacheKey.bind(mat) : null;

  const safeToChar =
    Math.abs(toCharMat.determinant()) > 1e-8 ? toCharMat.clone() : new THREE.Matrix4();
  const safeFromChar =
    Math.abs(fromCharMat.determinant()) > 1e-8
      ? fromCharMat.clone()
      : safeToChar.clone().invert();
  const toCharUniform = { value: safeToChar };
  const fromCharUniform = { value: safeFromChar };

  mat.customProgramCacheKey = () => {
    const base = prevCacheKey ? prevCacheKey() : '';
    return base ? `${base}_rp_anim_v4` : 'rp_anim_v4';
  };

  mat.onBeforeCompile = (shader, renderer) => {
    if (prevCompile) {
      prevCompile.call(mat, shader, renderer);
    }

    shader.uniforms.uRpWalkPhase = sharedUniforms.uRpWalkPhase;
    shader.uniforms.uRpWalkAmp = sharedUniforms.uRpWalkAmp;
    shader.uniforms.uRpMoveX = sharedUniforms.uRpMoveX;
    shader.uniforms.uRpMoveZ = sharedUniforms.uRpMoveZ;
    shader.uniforms.uRpIdleTime = sharedUniforms.uRpIdleTime;
    shader.uniforms.uRpRelaxArm = sharedUniforms.uRpRelaxArm;
    shader.uniforms.uRpArmRelaxAngle = sharedUniforms.uRpArmRelaxAngle;
    shader.uniforms.uRpRunWeight = sharedUniforms.uRpRunWeight;
    shader.uniforms.uRpAirWeight = sharedUniforms.uRpAirWeight;
    shader.uniforms.uRpAirVelY = sharedUniforms.uRpAirVelY;
    shader.uniforms.uRpActionWeight = sharedUniforms.uRpActionWeight;
    shader.uniforms.uRpActionKind = sharedUniforms.uRpActionKind;
    shader.uniforms.uRpDamageWeight = sharedUniforms.uRpDamageWeight;
    shader.uniforms.uRpDamageDir = sharedUniforms.uRpDamageDir;
    shader.uniforms.uRpToChar = toCharUniform;
    shader.uniforms.uRpFromChar = fromCharUniform;

    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
uniform float uRpWalkPhase;
uniform float uRpWalkAmp;
uniform float uRpMoveX;
uniform float uRpMoveZ;
uniform float uRpIdleTime;
uniform float uRpRelaxArm;
uniform float uRpArmRelaxAngle;
uniform float uRpRunWeight;
uniform float uRpAirWeight;
uniform float uRpAirVelY;
uniform float uRpActionWeight;
uniform float uRpActionKind;
uniform float uRpDamageWeight;
uniform float uRpDamageDir;
uniform mat4 uRpToChar;
uniform mat4 uRpFromChar;
float rpSmoothRev(float hi, float lo, float x) {
  return 1.0 - smoothstep(lo, hi, x);
}`
      )
      .replace(
        '#include <project_vertex>',
        `{
  vec3 rpP = (uRpToChar * vec4(transformed, 1.0)).xyz;
  float rpAmp = clamp(uRpWalkAmp, 0.0, 1.35);
  float rpRun = clamp(uRpRunWeight, 0.0, 1.0);
  float rpAir = clamp(uRpAirWeight, 0.0, 1.0);
  float rpAct = clamp(uRpActionWeight, 0.0, 1.0);
  float rpDmg = clamp(uRpDamageWeight, 0.0, 1.0);
  float rpGrounded = 1.0 - rpAir;

  float rpFwdSign = (uRpMoveZ <= 0.15) ? 1.0 : -1.0;
  float rpMoveLen = max(0.001, length(vec2(uRpMoveX, uRpMoveZ)));
  float rpFwdRatio = abs(uRpMoveZ) / rpMoveLen;
  float rpStrafeRatio = abs(uRpMoveX) / rpMoveLen;
  float rpStrafeSign = (uRpMoveX >= 0.0) ? 1.0 : -1.0;

  // Smooth left/right body side weights (strictly edge0 < edge1 for GLSL ES 3.00 compliance)
  float rpWL = rpSmoothRev(0.03, -0.09, rpP.x);
  float rpWR = smoothstep(-0.03, 0.09, rpP.x);
  float rpSide = clamp(rpP.x / 0.06, -1.0, 1.0);

  // Anatomical masks computed from bind-pose rpP BEFORE limb rotations
  float rpAbsX = abs(rpP.x);
  float rpTorsoEdge = mix(0.222, 0.168, smoothstep(0.74, 1.36, rpP.y));
  float rpArmX = smoothstep(rpTorsoEdge, rpTorsoEdge + 0.068, rpAbsX);
  float rpArmY = smoothstep(0.62, 0.78, rpP.y) * rpSmoothRev(1.52, 1.37, rpP.y);
  float rpArmW = rpArmX * rpArmY;
  float rpForearmW = rpSmoothRev(1.18, 0.90, rpP.y) * rpArmW;
  float rpRightArmW = rpArmW * rpWR;
  float rpLeftArmW = rpArmW * rpWL;

  float rpHipY = 0.86;
  float rpLegW = rpSmoothRev(0.92, 0.62, rpP.y) * (1.0 - rpArmW * 0.85);
  float rpKneeW = rpSmoothRev(0.56, 0.16, rpP.y) * (1.0 - rpArmW * 0.85);
  float rpFootW = rpSmoothRev(0.42, 0.04, rpP.y) * (1.0 - rpArmW * 0.85);
  float rpUpperW = smoothstep(0.86, 1.32, rpP.y);
  float rpHeadW = smoothstep(1.46, 1.62, rpP.y);
  float rpAboveHip = max(0.0, rpP.y - rpHipY);

  // =========================================================================
  // 1) A-POSE RELEASE & NATURAL ARM POSE (Idle relax vs Jump balance spread)
  // =========================================================================
  float rpBreath = sin(uRpIdleTime * 2.15);
  float rpIdleSway = sin(uRpIdleTime * 0.95);
  float rpBreathArm = sin(uRpIdleTime * 2.15 - 0.6) * 0.018 * (1.0 - rpAmp * 0.6);

  // Positive rpAdduct folds A-pose arms smoothly DOWN toward sides; negative lifts arms out for mid-air balance
  float rpAdduct = uRpArmRelaxAngle * uRpRelaxArm - rpAir * 0.24 + rpBreathArm;
  // Slightly tighter athletic elbow tuck during Run
  rpAdduct += rpRun * 0.04 * rpGrounded;
  // Subtle outward flinch on damage
  rpAdduct -= rpDmg * 0.12;

  if (rpArmW > 0.001) {
    float rpShoulderX = rpSide * 0.168;
    float rpShoulderY = 1.40;
    vec2 rpArmRel = vec2(rpP.x - rpShoulderX, rpP.y - rpShoulderY);
    float rpAng = -rpAdduct * rpSide * rpArmW;
    float rpCA = cos(rpAng);
    float rpSA = sin(rpAng);
    vec2 rpArmRot = vec2(
      rpArmRel.x * rpCA - rpArmRel.y * rpSA,
      rpArmRel.x * rpSA + rpArmRel.y * rpCA
    );
    rpP.x = rpShoulderX + rpArmRot.x;
    rpP.y = rpShoulderY + rpArmRot.y;

    // Natural subtle forward elbow curl so relaxed arms look organic, deepening during Run
    float rpElbowBendZ = (-0.042 * uRpRelaxArm - 0.055 * rpRun * rpGrounded - 0.05 * rpAir);
    rpP.z += rpElbowBendZ * rpForearmW;
    rpP.y += (0.018 * rpRun * rpGrounded + 0.035 * rpAir) * rpForearmW;
  }

  // =========================================================================
  // 2) WALK & RUN LOCOMOTION (alternating leg stride, knee lift, arm swing)
  // =========================================================================
  float rpSL = sin(uRpWalkPhase);
  float rpCL = cos(uRpWalkPhase);
  float rpSR = -rpSL;
  float rpCR = -rpCL;

  float rpGaitAmp = rpAmp * rpGrounded;
  float rpStrideMult = mix(1.0, 1.42, rpRun);
  float rpDy = min(0.0, rpP.y - rpHipY);

  float rpSwingAmt = (rpWL * rpSL + rpWR * rpSR);
  float rpForwardStepZ = rpSwingAmt * (-0.40 * rpStrideMult) * rpFwdSign * (0.48 + 0.52 * rpFwdRatio) * rpLegW * (-rpDy) * rpGaitAmp;
  float rpStrafeStepX = rpSwingAmt * 0.25 * rpStrafeRatio * rpStrafeSign * rpLegW * (-rpDy) * rpGaitAmp;

  float rpLiftPhase = (rpWL * max(0.0, rpCL * rpFwdSign) + rpWR * max(0.0, rpCR * rpFwdSign));
  float rpFootLiftY = rpLiftPhase * (0.105 + 0.065 * rpRun) * rpFootW * rpGaitAmp;
  float rpKneeBendZ = rpLiftPhase * (0.145 + 0.095 * rpRun) * rpKneeW * rpGaitAmp;

  rpP.z += rpForwardStepZ + rpKneeBendZ;
  rpP.x += rpStrafeStepX;
  rpP.y += rpFootLiftY;

  // Pelvis vertical stride bounce & lateral weight shift (bigger bounce on Run)
  float rpGroundPin = smoothstep(0.05, 0.30, rpP.y);
  float rpBobY = (abs(rpCL) - 0.45) * (0.048 + 0.042 * rpRun) * rpGaitAmp * rpGroundPin;
  float rpMidW = smoothstep(0.24, 0.85, rpP.y);
  float rpHipSwayX = rpSL * (0.024 + 0.014 * rpRun) * rpGaitAmp * rpMidW;
  rpP.y += rpBobY;
  rpP.x += rpHipSwayX;

  // Arm counter-swing opposite to legs (wider & punchier in Run)
  float rpArmSwingMult = mix(0.165, 0.285, rpRun);
  rpP.z += rpSwingAmt * rpArmSwingMult * rpFwdSign * rpArmW * rpGaitAmp;
  rpP.y += abs(rpSL) * (0.018 + 0.032 * rpRun) * rpArmW * rpGaitAmp;

  // =========================================================================
  // 3) JUMP / FALL AIRBORNE POSE (tucked bent knees + balancing spread arms)
  // =========================================================================
  if (rpAir > 0.001) {
    float rpAscend = clamp(uRpAirVelY, -1.0, 1.0);
    // Asymmetric dynamic leg tuck: lead knee slightly higher during jump ascent, landing brace on fall
    float rpTuckL = mix(0.14, 0.21, smoothstep(-0.3, 0.6, rpAscend));
    float rpTuckR = mix(0.11, 0.13, smoothstep(-0.3, 0.6, rpAscend));
    float rpSideTuck = rpWL * rpTuckL + rpWR * rpTuckR;
    // Bend knees backward (+Z) and lift calves/feet (+Y)
    rpP.y += rpSideTuck * rpFootW * rpAir;
    rpP.z += (0.16 + 0.05 * max(0.0, rpAscend)) * rpKneeW * rpAir;
    // Slight knee forward drive on lead thigh
    float rpThighBand = rpSmoothRev(0.88, 0.62, rpP.y) * smoothstep(0.32, 0.56, rpP.y) * (1.0 - rpArmW * 0.85);
    rpP.z -= (0.08 * rpWL + 0.04 * rpWR) * rpThighBand * rpAir;
    // Slight upward torso pitch when rising, landing lean forward when falling
    rpP.z += (-0.06 + 0.05 * rpAscend) * rpAboveHip * rpUpperW * rpAir;
  }

  // =========================================================================
  // 4) UPPER-BODY COUNTER-TWIST, FORWARD LEAN & IDLE BREATHING
  // =========================================================================
  float rpTwistAng = rpSL * (0.11 + 0.075 * rpRun) * rpGaitAmp * rpFwdSign * rpUpperW;

  // Action & Damage twists layered cleanly
  float rpIsAbility = smoothstep(0.35, 0.65, uRpActionKind) * (1.0 - smoothstep(1.35, 1.65, uRpActionKind));
  float rpIsInspect = smoothstep(1.35, 1.65, uRpActionKind);
  float rpIsShoot = 1.0 - max(rpIsAbility, rpIsInspect);

  // Shoot: right-shoulder recoil twist; Ability: forward cast twist; Inspect: confident micro-turn
  rpTwistAng += rpAct * rpUpperW * (rpIsShoot * 0.14 + rpIsAbility * (-0.28) + rpIsInspect * 0.16);
  // Damage: sharp hit-flinch upper-body snap twist
  rpTwistAng += rpDmg * rpUpperW * (0.30 * uRpDamageDir);

  if (abs(rpTwistAng) > 0.0001) {
    float rpCT = cos(rpTwistAng);
    float rpST = sin(rpTwistAng);
    float rpRx = rpP.x * rpCT - rpP.z * rpST;
    float rpRz = rpP.x * rpST + rpP.z * rpCT;
    rpP.x = rpRx;
    rpP.z = rpRz;
  }

  // Walk / Run directional forward lean (deeper athletic sprint lean during Run)
  float rpLeanZ = mix(0.085, 0.185, rpRun);
  float rpLeanX = mix(0.068, 0.105, rpRun);
  rpP.z += uRpMoveZ * rpLeanZ * rpGaitAmp * rpAboveHip * rpUpperW;
  rpP.x += uRpMoveX * rpLeanX * rpGaitAmp * rpAboveHip * rpUpperW;

  // Action body & arm gestures
  if (rpAct > 0.001) {
    // Shoot recoil: slight torso kickback (+Z) + weapon-side shoulder/arm recoil up & back
    rpP.z += rpAct * rpIsShoot * (0.055 * rpAboveHip * rpUpperW + 0.065 * rpRightArmW);
    rpP.y += rpAct * rpIsShoot * (0.045 * rpRightArmW);

    // Ability cast: forward arm thrust (-Z) & upward cast lift + subtle torso lunge
    rpP.z -= rpAct * rpIsAbility * (0.20 * rpLeftArmW + 0.08 * rpRightArmW + 0.05 * rpAboveHip * rpUpperW);
    rpP.y += rpAct * rpIsAbility * (0.14 * rpLeftArmW + 0.05 * rpRightArmW);

    // Inspect / Agent Select ready flourish: crisp shoulder lift & poised stance
    rpP.y += rpAct * rpIsInspect * (0.018 * rpUpperW + 0.03 * rpArmW);
    rpP.z -= rpAct * rpIsInspect * (0.035 * rpForearmW);
  }

  // Damage flinch: backward recoil lean + head snap back + slight protective drop
  if (rpDmg > 0.001) {
    rpP.z += rpDmg * (0.18 * rpAboveHip * rpUpperW + 0.065 * rpHeadW);
    rpP.y -= rpDmg * 0.035 * rpUpperW;
  }

  // Idle breathing & subtle living micro-sway
  float rpBreathScale = 1.0 - rpAmp * 0.35;
  rpP.y += rpBreath * 0.010 * rpUpperW * rpBreathScale;
  rpP.x += rpIdleSway * 0.009 * rpUpperW * (1.0 - rpAmp * 0.85) * rpGrounded;
  float rpChestBand = smoothstep(0.98, 1.32, rpP.y) * rpSmoothRev(1.56, 1.32, rpP.y);
  rpP.z -= rpBreath * 0.007 * rpChestBand * rpBreathScale;

  // Keep grounded feet cleanly on the floor without crushing lifted airborne feet
  rpP.y = max(rpP.y, -0.02 * rpAir);

  transformed = (uRpFromChar * vec4(rpP, 1.0)).xyz;
}
#include <project_vertex>`
      );
  };

  mat.needsUpdate = true;
}

export function attachCharacterAnimShaderToHierarchy(
  root: THREE.Group,
  visualGroup: THREE.Object3D,
  sharedUniforms: CharacterLocomotionUniforms
): void {
  const toChar = new THREE.Matrix4();
  const fromChar = new THREE.Matrix4();

  visualGroup.traverse((obj) => {
    if (!(obj instanceof THREE.Mesh)) return;
    obj.frustumCulled = false;
    computeLocalToCharMatrix(root, obj, toChar);
    if (Math.abs(toChar.determinant()) <= 1e-8) {
      toChar.identity();
      fromChar.identity();
    } else {
      fromChar.copy(toChar).invert();
    }
    const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
    for (const m of mats) {
      if (m) attachCharacterAnimShaderToMaterial(m, sharedUniforms, toChar, fromChar);
    }
  });
}

// ============================================================================
// VALORANT-Style GPU Fresnel Enemy Highlight Shader (Zero Extra Draw Calls)
// ============================================================================

export interface EnemyHighlightUniforms {
  uRpHighlightColor: { value: THREE.Color };
  /** 0.0 = disabled (ally / self / showcase), 1.0 = active enemy contour highlight */
  uRpHighlightStrength: { value: number };
}

export function createEnemyHighlightUniforms(
  enabled: boolean,
  colorHex = '#ff2a2a'
): EnemyHighlightUniforms {
  return {
    uRpHighlightColor: { value: new THREE.Color(colorHex) },
    uRpHighlightStrength: { value: enabled ? 1.0 : 0.0 },
  };
}

/**
 * Injects a lightweight, depth-tested VALORANT-style Fresnel contour rim shader into any
 * MeshStandardMaterial / MeshPhysicalMaterial via onBeforeCompile.
 * - Preserves original character albedo/textures in the center of the silhouette
 * - Crisp glowing contour on the silhouette edge with distance compensation so far enemies stay visible
 * - Respects normal depth testing (never leaks through walls; recon scan remains independent)
 * - Chains cleanly with existing onBeforeCompile hooks (character anim shader, custom face projection)
 * - Supports instant real-time color & team switching via uniform updates (zero shader recompiles)
 */
export function attachEnemyHighlightShaderToMaterial(
  mat: THREE.Material,
  highlightUniforms: EnemyHighlightUniforms
): void {
  if (mat.userData.__rpEnemyHighlightAttached) return;
  if (!(mat instanceof THREE.MeshStandardMaterial) && !(mat instanceof THREE.MeshPhysicalMaterial)) {
    return;
  }
  mat.userData.__rpEnemyHighlightAttached = true;

  const hasOwnCompile = Object.prototype.hasOwnProperty.call(mat, 'onBeforeCompile');
  const prevCompile = hasOwnCompile ? mat.onBeforeCompile : null;
  const hasOwnCacheKey = Object.prototype.hasOwnProperty.call(mat, 'customProgramCacheKey');
  const prevCacheKey = hasOwnCacheKey ? mat.customProgramCacheKey.bind(mat) : null;

  mat.customProgramCacheKey = () => {
    const base = prevCacheKey ? prevCacheKey() : '';
    return base ? `${base}_rp_enemy_hl_v1` : 'rp_enemy_hl_v1';
  };

  mat.onBeforeCompile = (shader, renderer) => {
    if (prevCompile) {
      prevCompile.call(mat, shader, renderer);
    }

    if (
      !shader.fragmentShader.includes('#include <emissivemap_fragment>') ||
      !shader.fragmentShader.includes('vViewPosition')
    ) {
      return;
    }

    shader.uniforms.uRpHighlightColor = highlightUniforms.uRpHighlightColor;
    shader.uniforms.uRpHighlightStrength = highlightUniforms.uRpHighlightStrength;

    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
uniform vec3 uRpHighlightColor;
uniform float uRpHighlightStrength;`
      )
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
if (uRpHighlightStrength > 0.001) {
  vec3 rpHlViewDir = normalize(vViewPosition);
  vec3 rpHlN = normalize(normal);
  float rpHlNdotV = clamp(abs(dot(rpHlN, rpHlViewDir)), 0.0, 1.0);
  float rpHlFresnel = 1.0 - rpHlNdotV;
  // Distance compensation: gently widens the glowing contour at long range (6m -> 42m) so far enemies never fade out
  float rpHlDist = length(vViewPosition);
  float rpHlDistBoost = clamp((rpHlDist - 6.0) / 36.0, 0.0, 1.0);
  // Crisp VALORANT outer rim + tight inner edge bloom; center stays 100% clear original character texture
  float rpHlOuter = smoothstep(mix(0.60, 0.42, rpHlDistBoost), mix(0.84, 0.70, rpHlDistBoost), rpHlFresnel);
  float rpHlInner = pow(rpHlFresnel, mix(3.8, 2.3, rpHlDistBoost)) * 0.34;
  float rpHlMask = clamp(rpHlOuter * 1.28 + rpHlInner, 0.0, 1.55) * uRpHighlightStrength;
  totalEmissiveRadiance += uRpHighlightColor * rpHlMask * mix(1.45, 2.10, rpHlDistBoost);
}`
      );
  };

  mat.needsUpdate = true;
}

export function attachEnemyHighlightShaderToHierarchy(
  visualGroup: THREE.Object3D,
  highlightUniforms: EnemyHighlightUniforms
): void {
  visualGroup.traverse((obj) => {
    if (!(obj instanceof THREE.Mesh)) return;
    const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
    for (const m of mats) {
      if (m) attachEnemyHighlightShaderToMaterial(m, highlightUniforms);
    }
  });
}

// ============================================================================
// Skeletal Bone Map (Tier 2: Procedural Humanoid Bone Rig for Rigged GLB/FBX)
// ============================================================================

type HumanoidBoneSlot =
  | 'hips'
  | 'spine'
  | 'chest'
  | 'neck'
  | 'head'
  | 'leftUpperArm'
  | 'rightUpperArm'
  | 'leftLowerArm'
  | 'rightLowerArm'
  | 'leftUpperLeg'
  | 'rightUpperLeg'
  | 'leftLowerLeg'
  | 'rightLowerLeg';

interface CapturedBone {
  bone: THREE.Bone;
  restQuat: THREE.Quaternion;
  restPos: THREE.Vector3;
}

const BONE_PATTERNS: Array<{ slot: HumanoidBoneSlot; regex: RegExp }> = [
  { slot: 'hips', regex: /(hips|pelvis|root_?hip|bip01_?pelvis)/i },
  { slot: 'chest', regex: /(chest|upper_?chest|spine2|spine_02|spine_03|torso)/i },
  { slot: 'spine', regex: /(spine1|spine_01|^spine$|abdomen|waist)/i },
  { slot: 'neck', regex: /neck/i },
  { slot: 'head', regex: /head/i },
  { slot: 'leftUpperArm', regex: /(left|l_|_l\.|\.l).*(upper_?arm|arm|shoulder_?upper|humerus)|(upper_?arm|arm).*(left|_l$|\.l$)/i },
  { slot: 'rightUpperArm', regex: /(right|r_|_r\.|\.r).*(upper_?arm|arm|shoulder_?upper|humerus)|(upper_?arm|arm).*(right|_r$|\.r$)/i },
  { slot: 'leftLowerArm', regex: /(left|l_|_l\.|\.l).*(fore_?arm|lower_?arm|elbow)|(fore_?arm|lower_?arm).*(left|_l$|\.l$)/i },
  { slot: 'rightLowerArm', regex: /(right|r_|_r\.|\.r).*(fore_?arm|lower_?arm|elbow)|(fore_?arm|lower_?arm).*(right|_r$|\.r$)/i },
  { slot: 'leftUpperLeg', regex: /(left|l_|_l\.|\.l).*(up_?leg|upper_?leg|thigh)|(up_?leg|upper_?leg|thigh).*(left|_l$|\.l$)/i },
  { slot: 'rightUpperLeg', regex: /(right|r_|_r\.|\.r).*(up_?leg|upper_?leg|thigh)|(up_?leg|upper_?leg|thigh).*(right|_r$|\.r$)/i },
  { slot: 'leftLowerLeg', regex: /(left|l_|_l\.|\.l).*(shin|calf|lower_?leg|knee|^leg$)|(shin|calf|lower_?leg).*(left|_l$|\.l$)/i },
  { slot: 'rightLowerLeg', regex: /(right|r_|_r\.|\.r).*(shin|calf|lower_?leg|knee|^leg$)|(shin|calf|lower_?leg).*(right|_r$|\.r$)/i },
];

function extractHumanoidBones(root: THREE.Object3D): Partial<Record<HumanoidBoneSlot, CapturedBone>> {
  const found: Partial<Record<HumanoidBoneSlot, CapturedBone>> = {};
  root.traverse((obj) => {
    if (!(obj instanceof THREE.Bone)) return;
    const rawName = (obj.name || '').toLowerCase();
    // Skip clavicle/collarbones & fingers so upperArm/lowerArm match actual limbs
    if (/finger|thumb|index|middle|ring|pinky|toe|clavicle|collar/.test(rawName)) return;
    // Ensure forearm doesn't get captured as upperArm
    const isLowerArmName = /fore_?arm|lower_?arm|elbow/.test(rawName);
    const isLowerLegName = /calf|shin|lower_?leg|knee/.test(rawName);

    for (const { slot, regex } of BONE_PATTERNS) {
      if (found[slot]) continue;
      if ((slot === 'leftUpperArm' || slot === 'rightUpperArm') && isLowerArmName) continue;
      if ((slot === 'leftUpperLeg' || slot === 'rightUpperLeg') && isLowerLegName) continue;
      if (regex.test(rawName)) {
        found[slot] = {
          bone: obj,
          restQuat: obj.quaternion.clone(),
          restPos: obj.position.clone(),
        };
        break;
      }
    }
  });
  return found;
}

// ============================================================================
// Embedded Clip Matcher (Tier 1: THREE.AnimationMixer + smooth crossFadeTo)
// ============================================================================

const CLIP_STATE_PATTERNS: Array<{ state: CharacterAnimState; regex: RegExp }> = [
  { state: 'damage', regex: /(hit|damage|hurt|flinch|stagger|react|pain)/i },
  { state: 'action', regex: /(shoot|fire|attack|cast|ability|skill|slash|punch|reload|action|emote|flourish)/i },
  { state: 'jump', regex: /(jump|leap|hop|air_?up|takeoff)/i },
  { state: 'fall', regex: /(fall|falling|air_?down|glide|in_?air)/i },
  { state: 'run', regex: /(run|sprint|dash|jog|fast)/i },
  { state: 'walk', regex: /(walk|move|stride|loco|patrol)/i },
  { state: 'idle', regex: /(idle|stand|breath|wait|rest|ready|pose|default)/i },
];

function mapClipsToStates(
  clips: THREE.AnimationClip[]
): Partial<Record<CharacterAnimState, THREE.AnimationClip>> {
  const mapped: Partial<Record<CharacterAnimState, THREE.AnimationClip>> = {};
  for (const clip of clips) {
    const name = (clip.name || '').trim();
    for (const { state, regex } of CLIP_STATE_PATTERNS) {
      if (!mapped[state] && regex.test(name)) {
        mapped[state] = clip;
        break;
      }
    }
  }
  // If the model has unnamed/generic animation clips, bind the first non-empty clip to idle
  if (!mapped.idle && clips.length > 0) {
    const firstValid = clips.find((c) => c.tracks && c.tracks.length > 0) ?? clips[0];
    if (firstValid) mapped.idle = firstValid;
  }
  // Fall back run <-> walk and fall <-> jump if only one of the pair is embedded
  if (!mapped.run && mapped.walk) mapped.run = mapped.walk;
  if (!mapped.walk && mapped.run) mapped.walk = mapped.run;
  if (!mapped.fall && mapped.jump) mapped.fall = mapped.jump;
  return mapped;
}

// Scratch objects to avoid per-frame allocations in bone slerp loop
const _boneEuler = new THREE.Euler(0, 0, 0, 'XYZ');
const _boneDeltaQuat = new THREE.Quaternion();
const _boneTargetQuat = new THREE.Quaternion();

export type AnimationBackendMode = 'embedded-clips' | 'skeletal-bones' | 'vertex-shader';

/**
 * Unified 3-tier Character Animation State Machine Controller.
 *
 * Automatically chooses the best available animation pipeline for any 3D character:
 *  1) Embedded AnimationClips via THREE.AnimationMixer with smooth crossFadeTo
 *  2) Procedural humanoid THREE.Bone rig (with A-pose arm release & quaternion slerp)
 *  3) GPU vertex-shader state machine uniforms (for static .vmesh & static .glb models)
 *
 * Every transition across Idle / Walk / Run / Jump / Fall / Action / Damage is smoothly damped.
 */
export class CharacterAnimationController {
  public readonly uniforms: CharacterLocomotionUniforms;
  private currentState: CharacterAnimState = 'idle';
  private backendMode: AnimationBackendMode = 'vertex-shader';

  // Tier 1: Embedded AnimationMixer
  private mixer: THREE.AnimationMixer | null = null;
  private clipActions: Partial<Record<CharacterAnimState, THREE.AnimationAction>> = {};
  private activeAction: THREE.AnimationAction | null = null;
  private activeActionState: CharacterAnimState | null = null;

  // Tier 2: Skeletal Bone Procedural Controller
  private bones: Partial<Record<HumanoidBoneSlot, CapturedBone>> = {};
  private hasProceduralBones = false;

  // Smoothly damped state-machine blend weights
  private smoothAmp = 0;
  private smoothMoveX = 0;
  private smoothMoveZ = -1;
  private smoothRelaxArm = 1;
  private smoothRunWeight = 0;
  private smoothAirWeight = 0;
  private smoothAirVelY = 0;
  private smoothActionWeight = 0;
  private smoothActionKind = 0;
  private smoothDamageWeight = 0;
  private smoothDamageDir = 1;
  private smoothBreath = 0;

  constructor(uniforms?: CharacterLocomotionUniforms) {
    this.uniforms = uniforms ?? createCharacterLocomotionUniforms();
  }

  public getState(): CharacterAnimState {
    return this.currentState;
  }

  public getBackendMode(): AnimationBackendMode {
    return this.backendMode;
  }

  /**
   * Inspects a mounted 3D model hierarchy for embedded clips and/or skeletal bones,
   * automatically wiring Tier 1 (AnimationMixer), Tier 2 (Bone rig), or Tier 3 (GPU shader).
   */
  public bindModel(
    root: THREE.Group,
    visualGroup: THREE.Object3D,
    embeddedClips?: THREE.AnimationClip[] | null
  ): AnimationBackendMode {
    this.disposeMixer();
    this.bones = {};
    this.hasProceduralBones = false;

    const validClips = (embeddedClips || []).filter((c) => c && c.tracks && c.tracks.length > 0);
    if (validClips.length > 0) {
      this.mixer = new THREE.AnimationMixer(visualGroup);
      const mapped = mapClipsToStates(validClips);
      const states: CharacterAnimState[] = ['idle', 'walk', 'run', 'jump', 'fall', 'action', 'damage'];
      for (const st of states) {
        const clip = mapped[st];
        if (!clip) continue;
        const action = this.mixer.clipAction(clip);
        if (st === 'action' || st === 'damage') {
          action.setLoop(THREE.LoopOnce, 1);
          action.clampWhenFinished = false;
        } else {
          action.setLoop(THREE.LoopRepeat, Infinity);
        }
        this.clipActions[st] = action;
      }
      const startAction = this.clipActions.idle ?? Object.values(this.clipActions)[0] ?? null;
      if (startAction) {
        startAction.reset().play();
        this.activeAction = startAction;
        this.activeActionState = 'idle';
      }
      this.backendMode = 'embedded-clips';
      return this.backendMode;
    }

    const extracted = extractHumanoidBones(visualGroup);
    const boneCount = Object.keys(extracted).length;
    if (boneCount >= 3 && (extracted.leftUpperArm || extracted.rightUpperArm || extracted.spine || extracted.hips)) {
      this.bones = extracted;
      this.hasProceduralBones = true;
      this.backendMode = 'skeletal-bones';
      return this.backendMode;
    }

    // Tier 3: Static mesh — calibrate exact A-pose arm adduction angle & attach GPU shader
    this.uniforms.uRpArmRelaxAngle.value = measureModelArmRelaxAngle(root, visualGroup);
    attachCharacterAnimShaderToHierarchy(root, visualGroup, this.uniforms);
    this.backendMode = 'vertex-shader';
    return this.backendMode;
  }

  /**
   * Resolves the canonical discrete gameplay state from locomotion / physics / combat inputs.
   */
  public resolveState(input: CharacterAnimInput): CharacterAnimState {
    if (input.forceState) return input.forceState;
    if ((input.damagePulse ?? 0) > 0.12) return 'damage';
    if ((input.actionPulse ?? 0) > 0.12) return 'action';
    if (input.isAirborne) {
      return (input.velY ?? 0) >= -0.45 ? 'jump' : 'fall';
    }
    if (input.speedRatio > 0.06) {
      return input.isRunning || input.speedRatio >= 0.88 ? 'run' : 'walk';
    }
    return 'idle';
  }

  /**
   * Advances the state machine by dt seconds and smoothly updates the active backend
   * (embedded AnimationMixer crossfade, procedural Bone slerp, or GPU vertex-shader uniforms).
   */
  public update(input: CharacterAnimInput): {
    state: CharacterAnimState;
    smoothAmp: number;
    smoothRunWeight: number;
    smoothAirWeight: number;
    smoothActionWeight: number;
    smoothDamageWeight: number;
    smoothMoveX: number;
    smoothMoveZ: number;
    breath: number;
  } {
    const dt = Math.max(0.0001, Math.min(input.dt || 0.016, 0.1));
    const nextState = this.resolveState(input);
    this.currentState = nextState;

    const clampedSpeed = THREE.MathUtils.clamp(input.speedRatio, 0, 1.3);
    const targetAir = input.isAirborne ? 1 : 0;
    const targetAirVelY = input.isAirborne
      ? THREE.MathUtils.clamp((input.velY ?? 0) / 7.0, -1, 1)
      : 0;
    const targetRun =
      !input.isAirborne && (input.isRunning || clampedSpeed >= 0.88 || nextState === 'run')
        ? THREE.MathUtils.clamp((clampedSpeed - 0.55) / 0.45, 0.35, 1)
        : 0;
    const targetAction = THREE.MathUtils.clamp(input.actionPulse ?? 0, 0, 1);
    const targetDamage = THREE.MathUtils.clamp(input.damagePulse ?? 0, 0, 1);
    const targetRelaxArm = input.isAirborne ? 0.15 : 1.0;

    // Frame-rate-independent exponential smoothing (zero snapping on state changes!)
    this.smoothAmp = THREE.MathUtils.damp(this.smoothAmp, clampedSpeed, 10, dt);
    if (clampedSpeed > 0.04) {
      this.smoothMoveX = THREE.MathUtils.damp(this.smoothMoveX, input.localMoveX, 10, dt);
      this.smoothMoveZ = THREE.MathUtils.damp(this.smoothMoveZ, input.localMoveZ, 10, dt);
    } else {
      this.smoothMoveX = THREE.MathUtils.damp(this.smoothMoveX, 0, 7, dt);
      this.smoothMoveZ = THREE.MathUtils.damp(this.smoothMoveZ, -1, 7, dt);
    }

    this.smoothRelaxArm = THREE.MathUtils.damp(this.smoothRelaxArm, targetRelaxArm, 8, dt);
    this.smoothRunWeight = THREE.MathUtils.damp(this.smoothRunWeight, targetRun, 8, dt);
    this.smoothAirWeight = THREE.MathUtils.damp(this.smoothAirWeight, targetAir, 11, dt);
    this.smoothAirVelY = THREE.MathUtils.damp(this.smoothAirVelY, targetAirVelY, 10, dt);
    this.smoothActionWeight = THREE.MathUtils.damp(
      this.smoothActionWeight,
      targetAction,
      targetAction > this.smoothActionWeight ? 22 : 10,
      dt
    );
    if (targetAction > 0.05 && input.actionKind) {
      const kindIdx = input.actionKind === 'ability' ? 1 : input.actionKind === 'inspect' ? 2 : 0;
      this.smoothActionKind = THREE.MathUtils.damp(this.smoothActionKind, kindIdx, 18, dt);
    }
    this.smoothDamageWeight = THREE.MathUtils.damp(
      this.smoothDamageWeight,
      targetDamage,
      targetDamage > this.smoothDamageWeight ? 26 : 11,
      dt
    );
    if (typeof input.damageDir === 'number' && Math.abs(input.damageDir) > 0.01) {
      this.smoothDamageDir = THREE.MathUtils.damp(this.smoothDamageDir, Math.sign(input.damageDir), 16, dt);
    }
    this.smoothBreath = Math.sin(input.idleTime * 2.15);

    // Push smooth weights into GPU vertex-shader uniforms (Tier 3)
    this.uniforms.uRpWalkPhase.value = input.walkPhase;
    this.uniforms.uRpWalkAmp.value = this.smoothAmp;
    this.uniforms.uRpMoveX.value = this.smoothMoveX;
    this.uniforms.uRpMoveZ.value = this.smoothMoveZ;
    this.uniforms.uRpIdleTime.value = input.idleTime;
    this.uniforms.uRpRelaxArm.value = this.smoothRelaxArm;
    this.uniforms.uRpRunWeight.value = this.smoothRunWeight;
    this.uniforms.uRpAirWeight.value = this.smoothAirWeight;
    this.uniforms.uRpAirVelY.value = this.smoothAirVelY;
    this.uniforms.uRpActionWeight.value = this.smoothActionWeight;
    this.uniforms.uRpActionKind.value = this.smoothActionKind;
    this.uniforms.uRpDamageWeight.value = this.smoothDamageWeight;
    this.uniforms.uRpDamageDir.value = this.smoothDamageDir;

    // Tier 1: Update embedded AnimationMixer with smooth crossfade
    if (this.mixer) {
      this.updateEmbeddedClips(nextState, dt);
    }

    // Tier 2: Update procedural humanoid skeletal bones with smooth slerp
    if (this.hasProceduralBones) {
      this.updateProceduralBones(input, dt);
    }

    return {
      state: nextState,
      smoothAmp: this.smoothAmp,
      smoothRunWeight: this.smoothRunWeight,
      smoothAirWeight: this.smoothAirWeight,
      smoothActionWeight: this.smoothActionWeight,
      smoothDamageWeight: this.smoothDamageWeight,
      smoothMoveX: this.smoothMoveX,
      smoothMoveZ: this.smoothMoveZ,
      breath: this.smoothBreath,
    };
  }

  private updateEmbeddedClips(targetState: CharacterAnimState, dt: number): void {
    if (!this.mixer) return;
    const desired =
      this.clipActions[targetState] ??
      (targetState === 'run' ? this.clipActions.walk : undefined) ??
      (targetState === 'fall' ? this.clipActions.jump : undefined) ??
      this.clipActions.idle ??
      this.activeAction;

    if (desired && desired !== this.activeAction) {
      const fadeTime =
        targetState === 'damage' || targetState === 'action'
          ? 0.10
          : targetState === 'jump' || targetState === 'fall'
            ? 0.14
            : 0.22;
      desired.reset();
      desired.enabled = true;
      desired.setEffectiveWeight(1);
      desired.setEffectiveTimeScale(targetState === 'run' && desired === this.clipActions.walk ? 1.38 : 1.0);
      desired.play();
      if (this.activeAction) {
        this.activeAction.crossFadeTo(desired, fadeTime, true);
      }
      this.activeAction = desired;
      this.activeActionState = targetState;
    } else if (desired && targetState === 'run' && desired === this.clipActions.walk) {
      desired.setEffectiveTimeScale(1.38);
    } else if (desired && this.activeActionState === targetState) {
      desired.setEffectiveTimeScale(1.0);
    }

    this.mixer.update(dt);
  }

  private updateProceduralBones(input: CharacterAnimInput, dt: number): void {
    const slerpAlpha = 1 - Math.exp(-12 * dt);
    const s = Math.sin(input.walkPhase);
    const c = Math.cos(input.walkPhase);
    const groundedAmp = this.smoothAmp * (1 - this.smoothAirWeight);
    const run = this.smoothRunWeight;
    const air = this.smoothAirWeight;
    const act = this.smoothActionWeight;
    const dmg = this.smoothDamageWeight;
    const breath = this.smoothBreath;

    const applyBoneDelta = (slot: HumanoidBoneSlot, rx: number, ry: number, rz: number) => {
      const entry = this.bones[slot];
      if (!entry) return;
      _boneEuler.set(rx, ry, rz, 'XYZ');
      _boneDeltaQuat.setFromEuler(_boneEuler);
      _boneTargetQuat.copy(entry.restQuat).multiply(_boneDeltaQuat);
      entry.bone.quaternion.slerp(_boneTargetQuat, slerpAlpha);
    };

    // Hips subtle bounce & breathing lift
    if (this.bones.hips) {
      const targetHipY =
        this.bones.hips.restPos.y +
        (Math.abs(c) - 0.45) * (0.04 + 0.035 * run) * groundedAmp +
        breath * 0.008 * (1 - groundedAmp * 0.5);
      this.bones.hips.bone.position.y = THREE.MathUtils.damp(
        this.bones.hips.bone.position.y,
        targetHipY,
        12,
        dt
      );
      applyBoneDelta('hips', 0, s * 0.06 * groundedAmp, s * 0.025 * groundedAmp);
    }

    // Spine & Chest: forward lean on Walk/Run, breath lift in Idle, recoil on Action/Damage
    const forwardLean = (-0.09 - 0.13 * run) * groundedAmp * (input.localMoveZ <= 0.15 ? 1 : -0.6);
    const dmgPitch = 0.24 * dmg;
    const actPitch = act * (this.smoothActionKind < 0.5 ? 0.09 : -0.07);
    const twistY =
      s * (0.11 + 0.07 * run) * groundedAmp +
      dmg * 0.28 * this.smoothDamageDir +
      act * (this.smoothActionKind > 0.5 && this.smoothActionKind < 1.5 ? -0.26 : 0.12);

    applyBoneDelta('spine', forwardLean * 0.55 + dmgPitch * 0.5 + breath * 0.02, twistY * 0.5, 0);
    applyBoneDelta('chest', forwardLean * 0.45 + dmgPitch * 0.5 + actPitch + breath * 0.025, twistY * 0.5, 0);
    applyBoneDelta('head', -forwardLean * 0.35 + dmg * 0.16, -twistY * 0.35, Math.sin(input.idleTime * 0.9) * 0.02);

    // Upper Arms: Release A-pose smoothly down to sides in Idle/Walk/Run, spread outward on Jump/Fall
    const relaxZ = 0.56 * this.smoothRelaxArm - 0.34 * air - 0.14 * dmg;
    const armSwing = s * (0.34 + 0.26 * run) * groundedAmp;
    const abilityThrustL = act * (this.smoothActionKind > 0.5 && this.smoothActionKind < 1.5 ? -0.65 : 0);
    const shootKickR = act * (this.smoothActionKind < 0.5 ? -0.28 : 0);

    applyBoneDelta('leftUpperArm', -armSwing + abilityThrustL + air * -0.18, 0, relaxZ + breath * 0.025);
    applyBoneDelta('rightUpperArm', armSwing + shootKickR + air * -0.18, 0, -relaxZ - breath * 0.025);

    // Lower Arms: natural relaxed elbow flex, deepening during Run & Action
    const elbowFlex = 0.24 * this.smoothRelaxArm + 0.36 * run * groundedAmp + 0.22 * air + 0.25 * act;
    applyBoneDelta('leftLowerArm', -elbowFlex, 0, 0);
    applyBoneDelta('rightLowerArm', -elbowFlex, 0, 0);

    // Legs: alternating stride on Walk/Run, tucked/bent knees when airborne (Jump/Fall)
    const legSwing = s * (0.48 + 0.32 * run) * groundedAmp;
    const airHipFlexL = -0.52 * air;
    const airHipFlexR = -0.34 * air;
    const airKneeBendL = 0.78 * air;
    const airKneeBendR = 0.55 * air;
    const strideKneeL = Math.max(0, c) * (0.45 + 0.35 * run) * groundedAmp;
    const strideKneeR = Math.max(0, -c) * (0.45 + 0.35 * run) * groundedAmp;

    applyBoneDelta('leftUpperLeg', legSwing + airHipFlexL, 0, 0);
    applyBoneDelta('rightUpperLeg', -legSwing + airHipFlexR, 0, 0);
    applyBoneDelta('leftLowerLeg', strideKneeL + airKneeBendL, 0, 0);
    applyBoneDelta('rightLowerLeg', strideKneeR + airKneeBendR, 0, 0);
  }

  public disposeMixer(): void {
    if (this.mixer) {
      this.mixer.stopAllAction();
      this.mixer = null;
    }
    this.clipActions = {};
    this.activeAction = null;
    this.activeActionState = null;
  }

  public dispose(): void {
    this.disposeMixer();
    this.bones = {};
    this.hasProceduralBones = false;
  }
}
