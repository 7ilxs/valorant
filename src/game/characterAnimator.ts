import * as THREE from 'three';
import { AIMPRO_GAME_RAMP_GLSL } from './mapVisualUpgrade';

export type CharacterAnimState =
  | 'idle'
  | 'walk'
  | 'run'
  | 'crouch'
  | 'crouch_walk'
  | 'jump'
  | 'fall'
  | 'action'
  | 'damage'
  | 'death';

export type CharacterActionKind = 'shoot' | 'ability' | 'inspect';

export type CharacterWeaponCategory =
  | 'rifle'
  | 'smg'
  | 'shotgun'
  | 'heavy'
  | 'sniper'
  | 'pistol'
  | 'knife'
  | 'unarmed';

export function getWeaponAnimCategory(weaponId?: string | null): CharacterWeaponCategory {
  if (!weaponId) return 'rifle';
  switch (weaponId) {
    case 'knife':
      return 'knife';
    case 'classic':
    case 'frenzy':
    case 'ghost':
    case 'sheriff':
      return 'pistol';
    case 'shorty':
    case 'bucky':
    case 'judge':
      return 'shotgun';
    case 'stinger':
    case 'spectre':
      return 'smg';
    case 'operator':
    case 'marshal':
    case 'outlaw':
      return 'sniper';
    case 'ares':
    case 'odin':
      return 'heavy';
    case 'vandal':
    case 'phantom':
    case 'bulldog':
    case 'guardian':
    default:
      return 'rifle';
  }
}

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
  /** Real-time character view pitch in radians (+ = looking up, - = looking down) */
  aimPitch?: number;
  /** True when character is actively aiming/ADS or holding an angle with weapon ready (adds subtle cheek-weld head tilt) */
  isAiming?: boolean;
  /** Equipped weapon category controlling authentic VALORANT TPS grip & two-hand stance */
  weaponCategory?: CharacterWeaponCategory;
  /** 0..1 normalized pulse intensity for shoot / ability / inspect actions */
  actionPulse?: number;
  actionKind?: CharacterActionKind;
  /** 0..1 normalized pulse intensity for hit / damage flinch */
  damagePulse?: number;
  /** -1 or +1 lateral recoil twist direction on hit */
  damageDir?: number;
  /** True during sharp counter-strafe braking/reversal into firing stance */
  isCounterStrafe?: boolean;
  /** True when eliminated — triggers articulated knee-buckle & slump death collapse */
  isDead?: boolean;
  /** -1 or +1 fall side direction on elimination */
  deathDir?: number;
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
  /** 0..1: exact 0.15s smoothstep articulated crouch weight (ZERO scale.y distortion!) */
  uRpCrouchWeight: { value: number };
  /** Smoothed view pitch angle in radians (+ looking up, - looking down) */
  uRpAimPitch: { value: number };
  /** 0..1: 1 = armed VALORANT two-handed weapon IK pose, 0 = unarmed showcase pose */
  uRpWeaponPoseWeight: { value: number };
  /** Measured bind-pose arm span from shoulder to wrist (meters) */
  uRpArmBindLen: { value: number };
  /** Measured bind-pose unit arm vectors (right / left) for twist-free Rodrigues parallel transport */
  uRpArmBindDirR: { value: THREE.Vector3 };
  uRpArmBindDirL: { value: THREE.Vector3 };
  /** Per-model calibrated lower-torso / hip-gear exclusion half-width (protects wide pants/holsters from arm IK) */
  uRpTorsoEdgeLow: { value: number };
  /** Per-model calibrated minimum hand/fingertip height Y (protects thighs/pants below fingertips from arm IK) */
  uRpArmMinY: { value: number };
  /** Solved 2-bone analytical IK joints in character local space (post-crouch, post-pitch) */
  uRpRShoulder: { value: THREE.Vector3 };
  uRpRElbow: { value: THREE.Vector3 };
  uRpRHand: { value: THREE.Vector3 };
  uRpLShoulder: { value: THREE.Vector3 };
  uRpLElbow: { value: THREE.Vector3 };
  uRpLHand: { value: THREE.Vector3 };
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
  /** 0..1: smooth weapon ADS / cheek-weld head-tilt weight */
  uRpAdsWeight: { value: number };
  /** 1.0 when geometry carries topological per-vertex aRpArmWeight attribute, 0.0 fallback */
  uRpHasArmAttr: { value: number };
}

export interface CharacterAnimPoseResult {
  state: CharacterAnimState;
  smoothAmp: number;
  smoothRunWeight: number;
  smoothCrouchWeight: number;
  smoothAimPitch: number;
  smoothAirWeight: number;
  smoothActionWeight: number;
  smoothDamageWeight: number;
  smoothMoveX: number;
  smoothMoveZ: number;
  smoothAdsWeight: number;
  breath: number;
  hipDropY: number;
  weaponPoseWeight: number;
  /** Exact 3D joint positions in character root local space (scale is ALWAYS 1,1,1) */
  rightShoulder: THREE.Vector3;
  rightElbow: THREE.Vector3;
  rightHand: THREE.Vector3;
  leftShoulder: THREE.Vector3;
  leftElbow: THREE.Vector3;
  leftHand: THREE.Vector3;
  /** World-aligned orientation for RightHand weapon socket in character root local space */
  rightHandQuat: THREE.Quaternion;
  /** Articulated crouch & gait joint angles (radians, right-handed Three.js -Z forward) */
  thighAngleL: number;
  thighAngleR: number;
  kneeAngleL: number;
  kneeAngleR: number;
  spinePitchX: number;
  chestTwistY: number;
  spineLeanRoll: number;
  /** Exact posture-synced head/torso hitbox offsets & rotations in character local space */
  headCenterLocal: THREE.Vector3;
  headTiltZ: number;
  torsoCenterLocal: THREE.Vector3;
  /** Pelvis vertical bob offset (m) and death collapse progress (0..1) */
  hipBobY: number;
  counterStrafeSnap: number;
  deathProgress: number;
  deathDir: number;
}

export const CHARACTER_IDENTITY_MAT4 = new THREE.Matrix4();

export const CROUCH_HIP_DROP_M = 0.42;
export const CROUCH_THIGH_BEND_RAD = 1.15; // +X rotation swings downward leg forward (-Z)
export const CROUCH_SHIN_BEND_RAD = 2.05;  // -X relative knee rotation folds shin backward (+Z)
export const CROUCH_TRANSITION_SEC = 0.15;

interface WeaponStanceSpec {
  /** Right palm (weapon pistol-grip center) relative to chest pivot (0, 1.24, 0) */
  rightHandOffset: [number, number, number];
  /** Left palm target relative to RIGHT HAND in weapon-local space (or chest space for knife) */
  leftSupportLocal: [number, number, number];
  /** True when left hand tracks weapon barrel/handguard; false for independent combat guard (knife) */
  leftTracksWeapon: boolean;
  /** Independent left hand offset relative to chest pivot when leftTracksWeapon is false */
  leftGuardChestOffset: [number, number, number];
  /** Subtle VALORANT tactical weapon cant (yaw, roll) in radians */
  weaponYaw: number;
  weaponRoll: number;
  /** Elbow pole directions (in chest space) controlling natural tactical elbow flare */
  rightElbowPole: [number, number, number];
  leftElbowPole: [number, number, number];
  /** Chest tactical yaw stance twist (VALORANT agents angle their torso slightly right-shoulder back) */
  torsoStanceYaw: number;
}

/**
 * Calibrated VALORANT TPS weapon stances:
 * - Rifle/SMG/Shotgun/Heavy: Right hand firmly on grip near right pectoral, left arm reaching forward
 *   underneath the handguard/forend; barrel angled slightly inward along sightline.
 * - Sniper: Deeper shoulder-tucked stock pocket with extended forward left-hand support.
 * - Pistol: Centered isosceles two-handed stance with left palm directly cupping right hand.
 * - Knife: Agile close-quarters right-hand melee grip with left arm tucked close for balance.
 */
const WEAPON_STANCE_SPECS: Record<Exclude<CharacterWeaponCategory, 'unarmed'>, WeaponStanceSpec> = {
  rifle: {
    rightHandOffset: [0.115, -0.015, -0.265],
    leftSupportLocal: [-0.018, 0.018, -0.265],
    leftTracksWeapon: true,
    leftGuardChestOffset: [-0.18, -0.06, -0.22],
    weaponYaw: 0.055,
    weaponRoll: -0.04,
    rightElbowPole: [0.68, -0.72, 0.25],
    leftElbowPole: [-0.45, -0.88, 0.15],
    torsoStanceYaw: -0.14,
  },
  smg: {
    rightHandOffset: [0.112, -0.01, -0.275],
    leftSupportLocal: [-0.016, 0.014, -0.205],
    leftTracksWeapon: true,
    leftGuardChestOffset: [-0.18, -0.06, -0.22],
    weaponYaw: 0.06,
    weaponRoll: -0.05,
    rightElbowPole: [0.65, -0.75, 0.24],
    leftElbowPole: [-0.46, -0.86, 0.16],
    torsoStanceYaw: -0.12,
  },
  shotgun: {
    rightHandOffset: [0.12, -0.025, -0.255],
    leftSupportLocal: [-0.016, 0.012, -0.275],
    leftTracksWeapon: true,
    leftGuardChestOffset: [-0.18, -0.06, -0.22],
    weaponYaw: 0.05,
    weaponRoll: -0.03,
    rightElbowPole: [0.72, -0.68, 0.26],
    leftElbowPole: [-0.42, -0.90, 0.14],
    torsoStanceYaw: -0.16,
  },
  heavy: {
    rightHandOffset: [0.135, -0.045, -0.255],
    leftSupportLocal: [-0.026, 0.018, -0.305],
    leftTracksWeapon: true,
    leftGuardChestOffset: [-0.18, -0.06, -0.22],
    weaponYaw: 0.045,
    weaponRoll: -0.02,
    rightElbowPole: [0.76, -0.64, 0.28],
    leftElbowPole: [-0.48, -0.86, 0.14],
    torsoStanceYaw: -0.16,
  },
  sniper: {
    rightHandOffset: [0.122, -0.005, -0.235],
    leftSupportLocal: [-0.02, 0.022, -0.335],
    leftTracksWeapon: true,
    leftGuardChestOffset: [-0.18, -0.06, -0.22],
    weaponYaw: 0.04,
    weaponRoll: -0.02,
    rightElbowPole: [0.74, -0.66, 0.30],
    leftElbowPole: [-0.36, -0.92, 0.14],
    torsoStanceYaw: -0.18,
  },
  pistol: {
    rightHandOffset: [0.036, 0.032, -0.435],
    leftSupportLocal: [-0.032, -0.012, -0.016],
    leftTracksWeapon: true,
    leftGuardChestOffset: [-0.18, -0.06, -0.22],
    weaponYaw: 0.0,
    weaponRoll: 0.0,
    rightElbowPole: [0.58, -0.78, 0.22],
    leftElbowPole: [-0.58, -0.78, 0.22],
    torsoStanceYaw: -0.04,
  },
  knife: {
    rightHandOffset: [0.215, -0.055, -0.315],
    leftSupportLocal: [0, 0, 0],
    leftTracksWeapon: false,
    leftGuardChestOffset: [-0.195, -0.065, -0.245],
    weaponYaw: 0.14,
    weaponRoll: -0.12,
    rightElbowPole: [0.72, -0.64, 0.34],
    leftElbowPole: [-0.72, -0.66, 0.32],
    torsoStanceYaw: -0.10,
  },
};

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
    uRpCrouchWeight: { value: 0 },
    uRpAimPitch: { value: 0 },
    uRpWeaponPoseWeight: { value: 0 },
    uRpArmBindLen: { value: 0.56 },
    uRpArmBindDirR: { value: new THREE.Vector3(0.32, -0.94, -0.10).normalize() },
    uRpArmBindDirL: { value: new THREE.Vector3(-0.32, -0.94, -0.10).normalize() },
    uRpTorsoEdgeLow: { value: 0.222 },
    uRpArmMinY: { value: 0.62 },
    uRpRShoulder: { value: new THREE.Vector3(0.178, 1.40, 0.015) },
    uRpRElbow: { value: new THREE.Vector3(0.27, 1.18, -0.09) },
    uRpRHand: { value: new THREE.Vector3(0.12, 1.22, -0.27) },
    uRpLShoulder: { value: new THREE.Vector3(-0.178, 1.40, 0.015) },
    uRpLElbow: { value: new THREE.Vector3(-0.22, 1.16, -0.21) },
    uRpLHand: { value: new THREE.Vector3(0.08, 1.24, -0.52) },
    uRpAirWeight: { value: 0 },
    uRpAirVelY: { value: 0 },
    uRpActionWeight: { value: 0 },
    uRpActionKind: { value: 0 },
    uRpDamageWeight: { value: 0 },
    uRpDamageDir: { value: 1 },
    uRpAdsWeight: { value: 0 },
    uRpHasArmAttr: { value: 0 },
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

export interface MeasuredArmBindProfile {
  relaxAngle: number;
  bindLen: number;
  bindDirR: THREE.Vector3;
  bindDirL: THREE.Vector3;
  torsoEdgeLow: number;
  armMinY: number;
  hasArmWeights: boolean;
}

const ARM_WEIGHT_CACHE_VERSION = 'v1';

/**
 * Computes topological per-vertex arm segmentation weights (`aRpArmWeight` in [0, 1]) in
 * character-normalized space and attaches them to `geo` (cached per geometry + transform).
 *
 * Uses 4mm spatial welding so UV seams and split normals on fingers/gloves never tear,
 * connected-component shell classification so isolated gloves/watches/pauldrons move as rigid units,
 * upper-arm-seeded BFS with an adaptive armpit gate so wide coats/holsters stay pinned to the torso,
 * and shoulder-only Laplacian smoothing so forearms, palms, thumbs, and all five fingers stay strictly
 * at 1.0 with zero stretching during two-handed weapon IK, unarmed posing, walking, or crouching.
 */
export function ensureCharacterArmWeights(
  geo: THREE.BufferGeometry,
  toChar: THREE.Matrix4
): Float32Array | null {
  const posAttr = geo.getAttribute('position');
  if (!posAttr || posAttr.count === 0) return null;

  const te = toChar.elements;
  const sig = `${ARM_WEIGHT_CACHE_VERSION}_${posAttr.count}_${Math.round(te[0] * 1000)}_${Math.round(te[5] * 1000)}_${Math.round(te[10] * 1000)}_${Math.round(te[12] * 1000)}_${Math.round(te[13] * 1000)}_${Math.round(te[14] * 1000)}`;
  const existingAttr = geo.getAttribute('aRpArmWeight');
  if (
    geo.userData.__rpArmWeightSig === sig &&
    existingAttr instanceof THREE.BufferAttribute &&
    existingAttr.count === posAttr.count &&
    existingAttr.array instanceof Float32Array
  ) {
    return existingAttr.array;
  }

  const n = posAttr.count;
  const px = new Float32Array(n);
  const py = new Float32Array(n);
  const pz = new Float32Array(n);

  const m0 = te[0], m1 = te[1], m2 = te[2];
  const m4 = te[4], m5 = te[5], m6 = te[6];
  const m8 = te[8], m9 = te[9], m10 = te[10];
  const m12 = te[12], m13 = te[13], m14 = te[14];

  let minYAll = Infinity;
  let maxYAll = -Infinity;
  let maxAbsXAll = 0;

  for (let i = 0; i < n; i++) {
    const lx = posAttr.getX(i);
    const ly = posAttr.getY(i);
    const lz = posAttr.getZ(i);
    const x = m0 * lx + m4 * ly + m8 * lz + m12;
    const y = m1 * lx + m5 * ly + m9 * lz + m13;
    const z = m2 * lx + m6 * ly + m10 * lz + m14;
    px[i] = Number.isFinite(x) ? x : 0;
    py[i] = Number.isFinite(y) ? y : 0;
    pz[i] = Number.isFinite(z) ? z : 0;
    if (py[i] < minYAll) minYAll = py[i];
    if (py[i] > maxYAll) maxYAll = py[i];
    const ax = Math.abs(px[i]);
    if (ax > maxAbsXAll) maxAbsXAll = ax;
  }

  const outWeights = new Float32Array(n);

  // Fast exit for tiny meshes or pure non-arm meshes (e.g., head/hat/boots-only submeshes)
  if (n < 12 || maxAbsXAll < 0.16 || maxYAll < 0.62 || minYAll > 1.52) {
    geo.setAttribute('aRpArmWeight', new THREE.BufferAttribute(outWeights, 1));
    geo.userData.__rpArmWeightSig = sig;
    return outWeights;
  }

  // 1) Spatial weld on a 4mm numeric grid (zero string allocations) so UV seams & split normals stay fused
  const vertToWeld = new Int32Array(n);
  const weldMap = new Map<number, number>();
  const wxArr: number[] = [];
  const wyArr: number[] = [];
  const wzArr: number[] = [];
  let W = 0;
  for (let i = 0; i < n; i++) {
    const gx = Math.round(px[i] * 250) + 2048;
    const gy = Math.round(py[i] * 250) + 2048;
    const gz = Math.round(pz[i] * 250) + 2048;
    const key = ((gx & 0xfff) * 4096 + (gy & 0xfff)) * 4096 + (gz & 0xfff);
    let w = weldMap.get(key);
    if (w === undefined) {
      w = W++;
      weldMap.set(key, w);
      wxArr.push(px[i]);
      wyArr.push(py[i]);
      wzArr.push(pz[i]);
    }
    vertToWeld[i] = w;
  }

  const wx = Float32Array.from(wxArr);
  const wy = Float32Array.from(wyArr);
  const wz = Float32Array.from(wzArr);

  // 2) Build flat CSR undirected welded-vertex adjacency from triangle topology
  const idxAttr = geo.getIndex();
  const triCount = idxAttr ? Math.floor(idxAttr.count / 3) : Math.floor(n / 3);
  const deg = new Int32Array(W);
  for (let t = 0; t < triCount; t++) {
    const i0 = idxAttr ? idxAttr.getX(t * 3) : t * 3;
    const i1 = idxAttr ? idxAttr.getX(t * 3 + 1) : t * 3 + 1;
    const i2 = idxAttr ? idxAttr.getX(t * 3 + 2) : t * 3 + 2;
    if (i0 >= n || i1 >= n || i2 >= n) continue;
    const a = vertToWeld[i0];
    const b = vertToWeld[i1];
    const c = vertToWeld[i2];
    if (a !== b) { deg[a]++; deg[b]++; }
    if (b !== c) { deg[b]++; deg[c]++; }
    if (c !== a) { deg[c]++; deg[a]++; }
  }

  const head = new Int32Array(W + 1);
  for (let i = 0; i < W; i++) head[i + 1] = head[i] + deg[i];
  const edges = new Int32Array(head[W]);
  const cursor = head.slice(0, W);
  for (let t = 0; t < triCount; t++) {
    const i0 = idxAttr ? idxAttr.getX(t * 3) : t * 3;
    const i1 = idxAttr ? idxAttr.getX(t * 3 + 1) : t * 3 + 1;
    const i2 = idxAttr ? idxAttr.getX(t * 3 + 2) : t * 3 + 2;
    if (i0 >= n || i1 >= n || i2 >= n) continue;
    const a = vertToWeld[i0];
    const b = vertToWeld[i1];
    const c = vertToWeld[i2];
    if (a !== b) { edges[cursor[a]++] = b; edges[cursor[b]++] = a; }
    if (b !== c) { edges[cursor[b]++] = c; edges[cursor[c]++] = b; }
    if (c !== a) { edges[cursor[c]++] = a; edges[cursor[a]++] = c; }
  }

  // 3) Connected components (shells)
  const compId = new Int32Array(W).fill(-1);
  const queue = new Int32Array(W);
  const compMinY: number[] = [];
  const compMaxY: number[] = [];
  const compMinAX: number[] = [];
  const compMaxAX: number[] = [];
  const compMeanAX: number[] = [];
  const compSize: number[] = [];
  let numComps = 0;

  for (let i = 0; i < W; i++) {
    if (compId[i] !== -1) continue;
    const cid = numComps++;
    let qh = 0;
    let qt = 0;
    queue[qt++] = i;
    compId[i] = cid;
    let cMinY = Infinity;
    let cMaxY = -Infinity;
    let cMinAX = Infinity;
    let cMaxAX = 0;
    let sumAX = 0;
    let cnt = 0;
    while (qh < qt) {
      const u = queue[qh++];
      const y = wy[u];
      const ax = Math.abs(wx[u]);
      if (y < cMinY) cMinY = y;
      if (y > cMaxY) cMaxY = y;
      if (ax < cMinAX) cMinAX = ax;
      if (ax > cMaxAX) cMaxAX = ax;
      sumAX += ax;
      cnt++;
      const s = head[u];
      const e = head[u + 1];
      for (let k = s; k < e; k++) {
        const v = edges[k];
        if (compId[v] === -1) {
          compId[v] = cid;
          queue[qt++] = v;
        }
      }
    }
    compMinY.push(cMinY);
    compMaxY.push(cMaxY);
    compMinAX.push(cMinAX);
    compMaxAX.push(cMaxAX);
    compMeanAX.push(cnt > 0 ? sumAX / cnt : 0);
    compSize.push(cnt);
  }

  // 4) Classify pure isolated arm shells (gloves, nails, watches, bracelets, pauldrons) -> uniform 1.0
  //    and identify torso-attached components that need upper-arm-seeded BFS.
  const weldWeight = new Float32Array(W);
  const needsBfs = new Uint8Array(numComps);
  const isPureArmShell = new Uint8Array(numComps);

  for (let c = 0; c < numComps; c++) {
    const minY = compMinY[c];
    const maxY = compMaxY[c];
    const minAX = compMinAX[c];
    const maxAX = compMaxAX[c];
    const meanAX = compMeanAX[c];

    if (
      minAX >= 0.15 &&
      maxAX >= 0.22 &&
      minY >= 0.62 &&
      maxY <= 1.50 &&
      meanAX >= 0.185 &&
      (maxY >= 0.98 || maxAX >= 0.26)
    ) {
      isPureArmShell[c] = 1;
    } else if (minAX < 0.16 && maxAX >= 0.25 && maxY >= 1.22) {
      needsBfs[c] = 1;
    }
  }

  for (let i = 0; i < W; i++) {
    if (isPureArmShell[compId[i]]) {
      weldWeight[i] = 1.0;
    }
  }

  // 5) Upper-arm-seeded BFS with honest leak detection per side (Right = +1, Left = -1)
  //    No artificial wall below gateY so if a jacket/cape bridges into the torso, leak detection fires
  //    immediately and advances to a tighter armpit gate, leaving all hands & fingers 100% intact.
  const presets: Array<[number, number]> = [
    [0.170, 1.24],
    [0.185, 1.18],
    [0.198, 1.13],
    [0.212, 1.08],
    [0.226, 1.02],
    [0.242, 0.96],
    [0.258, 0.90],
  ];
  const visited = new Int32Array(W);
  let visitStamp = 1;

  for (const side of [1, -1] as const) {
    let bestHit: Int32Array | null = null;

    for (const [armpitCutX, gateY] of presets) {
      const stamp = ++visitStamp;
      let qh = 0;
      let qt = 0;
      const seedMinX = Math.max(0.26, armpitCutX + 0.04);

      for (let i = 0; i < W; i++) {
        if (!needsBfs[compId[i]]) continue;
        const sx = wx[i] * side;
        const y = wy[i];
        // Seed strictly on upper-arm / outer-elbow band (NEVER at coat/holster height)
        if (sx > seedMinX && y >= 1.04 && y <= 1.44) {
          visited[i] = stamp;
          queue[qt++] = i;
        }
      }

      let leaked = false;
      while (qh < qt) {
        const u = queue[qh++];
        const ux = wx[u] * side;
        const uy = wy[u];
        if (uy < 0.64 || (uy < gateY && ux < 0.182)) {
          leaked = true;
          break;
        }
        const s = head[u];
        const e = head[u + 1];
        for (let k = s; k < e; k++) {
          const v = edges[k];
          if (visited[v] === stamp) continue;
          const vx = wx[v] * side;
          const vy = wy[v];
          if (vy > 1.48) continue;
          if (vy >= gateY && vx < armpitCutX) continue;
          visited[v] = stamp;
          queue[qt++] = v;
        }
      }

      if (!leaked) {
        bestHit = queue.slice(0, qt);
        break;
      }
    }

    // Fallback when an outer cape/coat is fused directly to the sleeve below the elbow
    if (!bestHit) {
      const stamp = ++visitStamp;
      let qh = 0;
      let qt = 0;
      for (let i = 0; i < W; i++) {
        if (!needsBfs[compId[i]]) continue;
        const sx = wx[i] * side;
        const y = wy[i];
        if (sx > 0.28 && y >= 1.04 && y <= 1.44) {
          visited[i] = stamp;
          queue[qt++] = i;
        }
      }
      while (qh < qt) {
        const u = queue[qh++];
        const s = head[u];
        const e = head[u + 1];
        for (let k = s; k < e; k++) {
          const v = edges[k];
          if (visited[v] === stamp) continue;
          const vx = wx[v] * side;
          const vy = wy[v];
          if (vy > 1.48 || vy < 0.66) continue;
          if (vy >= 1.08 ? vx < 0.225 : vx < 0.245) continue;
          visited[v] = stamp;
          queue[qt++] = v;
        }
      }
      bestHit = queue.slice(0, qt);
    }

    for (let k = 0; k < bestHit.length; k++) {
      weldWeight[bestHit[k]] = 1.0;
    }
  }

  // 6) Geodesic boundary-band Laplacian smoothing (14 iterations within 5 graph hops of any 1<->0 cut seam)
  //    Eliminates every sharp armpit/jacket step while keeping all forearms, wrists, palms, thumbs,
  //    and all 5 fingers strictly locked at 1.0 (and torso/coats/thighs at 0.0).
  const seamDist = new Int8Array(W).fill(-1);
  let sqh = 0;
  let sqt = 0;
  for (let u = 0; u < W; u++) {
    if (!needsBfs[compId[u]] || weldWeight[u] < 0.5) continue;
    const s = head[u];
    const e = head[u + 1];
    for (let k = s; k < e; k++) {
      const v = edges[k];
      if (weldWeight[v] < 0.5) {
        if (seamDist[u] === -1) {
          seamDist[u] = 0;
          queue[sqt++] = u;
        }
        if (seamDist[v] === -1) {
          seamDist[v] = 0;
          queue[sqt++] = v;
        }
      }
    }
  }
  while (sqh < sqt) {
    const u = queue[sqh++];
    const d = seamDist[u];
    if (d >= 5) continue;
    const s = head[u];
    const e = head[u + 1];
    for (let k = s; k < e; k++) {
      const v = edges[k];
      if (seamDist[v] === -1 && wy[v] >= 0.96) {
        seamDist[v] = d + 1;
        queue[sqt++] = v;
      }
    }
  }

  const wBuf = new Float32Array(W);
  for (let iter = 0; iter < 14; iter++) {
    wBuf.set(weldWeight);
    for (let q = 0; q < sqt; q++) {
      const u = queue[q];
      if (wy[u] < 0.96) continue;
      const s = head[u];
      const e = head[u + 1];
      if (e <= s) continue;
      let sum = weldWeight[u] * 2.0;
      let cnt = 2;
      for (let k = s; k < e; k++) {
        sum += weldWeight[edges[k]];
        cnt++;
      }
      wBuf[u] = sum / cnt;
    }
    weldWeight.set(wBuf);
  }

  for (let i = 0; i < n; i++) {
    outWeights[i] = weldWeight[vertToWeld[i]];
  }

  geo.setAttribute('aRpArmWeight', new THREE.BufferAttribute(outWeights, 1));
  geo.userData.__rpArmWeightSig = sig;
  return outWeights;
}

/**
 * Empirically measures the normalized character A-pose arm geometry (shoulder-to-wrist direction, length,
 * hip/cargo-pants exclusion width, and lowest fingertip Y) AND ensures topological per-vertex arm weights
 * (`aRpArmWeight`) are populated on every mesh so every static model (.vmesh or GLB) gets zero-stretch
 * 2-bone GPU arm IK without distorting fingers, palms, coats, or cargo pants.
 */
export function measureModelArmBindProfile(
  root: THREE.Group,
  visualGroup: THREE.Object3D
): MeasuredArmBindProfile {
  const toChar = new THREE.Matrix4();
  const v = new THREE.Vector3();

  let maxArmHalfWidth = 0;
  const lowerThighAbsX: number[] = [];
  const sampledVerts: Array<{ x: number; y: number; z: number }> = [];
  const segArmVertsR: Array<{ x: number; y: number; z: number }> = [];
  const segArmVertsL: Array<{ x: number; y: number; z: number }> = [];
  let segMinArmYR = Infinity;
  let segMinArmYL = Infinity;
  let hasArmWeights = false;

  visualGroup.traverse((obj) => {
    if (!(obj instanceof THREE.Mesh) || !obj.geometry) return;
    const posAttr = obj.geometry.getAttribute('position');
    if (!posAttr || posAttr.count === 0) return;
    computeLocalToCharMatrix(root, obj, toChar);
    const armWeights = ensureCharacterArmWeights(obj.geometry, toChar);
    if (armWeights) {
      hasArmWeights = true;
    }

    const step = Math.max(1, Math.floor(posAttr.count / 3200));
    for (let i = 0; i < posAttr.count; i += step) {
      v.fromBufferAttribute(posAttr, i).applyMatrix4(toChar);
      if (!Number.isFinite(v.x) || !Number.isFinite(v.y) || !Number.isFinite(v.z)) continue;
      const ax = Math.abs(v.x);
      if (v.y >= 0.72 && v.y <= 1.38) {
        if (ax > maxArmHalfWidth && ax < 1.35) {
          maxArmHalfWidth = ax;
        }
      }
      // Measure pure thigh/cargo-pants half-width strictly below fingertips (Y in [0.54, 0.71])
      if (v.y >= 0.54 && v.y <= 0.71 && ax < 0.45) {
        lowerThighAbsX.push(ax);
      }
      if (v.y >= 0.60 && v.y <= 1.06 && ax >= 0.21 && ax <= 0.95) {
        sampledVerts.push({ x: v.x, y: v.y, z: v.z });
      }
      if (armWeights && armWeights[i] > 0.85 && v.y >= 0.60 && v.y <= 1.18) {
        if (v.x > 0) {
          segArmVertsR.push({ x: v.x, y: v.y, z: v.z });
          if (v.y < segMinArmYR) segMinArmYR = v.y;
        } else if (v.x < 0) {
          segArmVertsL.push({ x: v.x, y: v.y, z: v.z });
          if (v.y < segMinArmYL) segMinArmYL = v.y;
        }
      }
    }
  });

  // Compute 98th-percentile thigh half-width so wide cargo pants & drop-leg hip pouches are excluded from arm IK
  let hipHalfWidth = 0.16;
  if (lowerThighAbsX.length >= 12) {
    lowerThighAbsX.sort((a, b) => a - b);
    hipHalfWidth = lowerThighAbsX[Math.min(lowerThighAbsX.length - 1, Math.floor(lowerThighAbsX.length * 0.98))];
  }
  const torsoEdgeLow = THREE.MathUtils.clamp(Math.max(0.222, hipHalfWidth + 0.048), 0.222, 0.295);

  let rHandSumX = 0, rHandSumY = 0, rHandSumZ = 0, rHandCnt = 0;
  let lHandSumX = 0, lHandSumY = 0, lHandSumZ = 0, lHandCnt = 0;
  let minHandY = Infinity;
  const handMinAbsX = torsoEdgeLow + 0.012;

  for (const sv of sampledVerts) {
    const ax = Math.abs(sv.x);
    if (ax >= handMinAbsX) {
      if (sv.y < minHandY) minHandY = sv.y;
      if (sv.y >= 0.74 && sv.y <= 1.02) {
        if (sv.x > 0) {
          rHandSumX += sv.x;
          rHandSumY += sv.y;
          rHandSumZ += sv.z;
          rHandCnt++;
        } else {
          lHandSumX += sv.x;
          lHandSumY += sv.y;
          lHandSumZ += sv.z;
          lHandCnt++;
        }
      }
    }
  }

  // Prefer topological segmented wrist/palm band when available (avoids finger-tip bias)
  if (segArmVertsR.length >= 6 && Number.isFinite(segMinArmYR)) {
    let sx = 0, sy = 0, sz = 0, sc = 0;
    const bandLo = segMinArmYR + 0.08;
    const bandHi = segMinArmYR + 0.24;
    for (const sv of segArmVertsR) {
      if (sv.y >= bandLo && sv.y <= bandHi) {
        sx += sv.x; sy += sv.y; sz += sv.z; sc++;
      }
    }
    if (sc >= 4) {
      rHandSumX = sx; rHandSumY = sy; rHandSumZ = sz; rHandCnt = sc;
    }
  }
  if (segArmVertsL.length >= 6 && Number.isFinite(segMinArmYL)) {
    let sx = 0, sy = 0, sz = 0, sc = 0;
    const bandLo = segMinArmYL + 0.08;
    const bandHi = segMinArmYL + 0.24;
    for (const sv of segArmVertsL) {
      if (sv.y >= bandLo && sv.y <= bandHi) {
        sx += sv.x; sy += sv.y; sz += sv.z; sc++;
      }
    }
    if (sc >= 4) {
      lHandSumX = sx; lHandSumY = sy; lHandSumZ = sz; lHandCnt = sc;
    }
  }

  const armMinY = Number.isFinite(minHandY)
    ? THREE.MathUtils.clamp(minHandY - 0.02, 0.62, 0.78)
    : 0.62;

  let relaxAngle = 0.24;
  if (Number.isFinite(maxArmHalfWidth) && maxArmHalfWidth > 0.24) {
    const currentAngle = Math.atan2(Math.max(0, maxArmHalfWidth - 0.168), 0.55);
    const desiredRelaxedAngle = Math.atan2(0.245 - 0.168, 0.55);
    relaxAngle = THREE.MathUtils.clamp(currentAngle - desiredRelaxedAngle, 0.16, 0.52);
  }

  const shoulderR = new THREE.Vector3(0.178, 1.40, 0.02);
  const shoulderL = new THREE.Vector3(-0.178, 1.40, 0.02);
  const handR =
    rHandCnt >= 4
      ? new THREE.Vector3(rHandSumX / rHandCnt, rHandSumY / rHandCnt, rHandSumZ / rHandCnt)
      : new THREE.Vector3(Math.max(0.32, maxArmHalfWidth * 0.92), 0.88, -0.05);
  const handL =
    lHandCnt >= 4
      ? new THREE.Vector3(lHandSumX / lHandCnt, lHandSumY / lHandCnt, lHandSumZ / lHandCnt)
      : new THREE.Vector3(-Math.max(0.32, maxArmHalfWidth * 0.92), 0.88, -0.05);

  const vecR = handR.sub(shoulderR);
  const vecL = handL.sub(shoulderL);
  const bindLen = THREE.MathUtils.clamp((vecR.length() + vecL.length()) * 0.5, 0.44, 0.68);
  const bindDirR = vecR.lengthSq() > 1e-4 ? vecR.normalize() : new THREE.Vector3(0.32, -0.94, -0.10).normalize();
  const bindDirL = vecL.lengthSq() > 1e-4 ? vecL.normalize() : new THREE.Vector3(-0.32, -0.94, -0.10).normalize();

  return { relaxAngle, bindLen, bindDirR, bindDirL, torsoEdgeLow, armMinY, hasArmWeights };
}

export function measureModelArmRelaxAngle(
  root: THREE.Group,
  visualGroup: THREE.Object3D
): number {
  return measureModelArmBindProfile(root, visualGroup).relaxAngle;
}

// Module-scope scratch vectors for zero-GC analytical 2-bone arm IK
const _ikToTarget = new THREE.Vector3();
const _ikAxis = new THREE.Vector3();
const _ikBendDir = new THREE.Vector3();
const _ikProj = new THREE.Vector3();

/**
 * Exact closed-form 2-bone analytical IK solver (law of cosines + pole vector).
 * Guarantees zero stretching, natural anatomical elbow bend, and exact wrist landing on `target`.
 */
function solveTwoBoneArmIK(
  shoulder: THREE.Vector3,
  target: THREE.Vector3,
  poleDir: THREE.Vector3,
  upperLen: number,
  lowerLen: number,
  outElbow: THREE.Vector3,
  outHand: THREE.Vector3
): void {
  _ikToTarget.subVectors(target, shoulder);
  const rawDist = _ikToTarget.length();
  const minDist = Math.max(0.08, Math.abs(upperLen - lowerLen) + 0.03);
  const maxDist = (upperLen + lowerLen) * 0.992;

  if (rawDist < 1e-5) {
    _ikAxis.set(0, -1, 0);
  } else {
    _ikAxis.copy(_ikToTarget).multiplyScalar(1 / rawDist);
  }

  const dist = THREE.MathUtils.clamp(rawDist, minDist, maxDist);
  outHand.copy(shoulder).addScaledVector(_ikAxis, dist);

  // Law of cosines for upper-arm elevation relative to shoulder->hand axis
  const cosAlpha = THREE.MathUtils.clamp(
    (upperLen * upperLen + dist * dist - lowerLen * lowerLen) / (2 * upperLen * dist),
    -1,
    1
  );
  const sinAlpha = Math.sqrt(Math.max(0, 1 - cosAlpha * cosAlpha));

  // Orthogonalize pole vector against shoulder->hand axis
  _ikProj.copy(_ikAxis).multiplyScalar(poleDir.dot(_ikAxis));
  _ikBendDir.subVectors(poleDir, _ikProj);
  if (_ikBendDir.lengthSq() < 1e-5) {
    _ikBendDir.set(0, -1, 0);
    _ikProj.copy(_ikAxis).multiplyScalar(_ikBendDir.dot(_ikAxis));
    _ikBendDir.sub(_ikProj);
  }
  _ikBendDir.normalize();

  outElbow
    .copy(shoulder)
    .addScaledVector(_ikAxis, upperLen * cosAlpha)
    .addScaledVector(_ikBendDir, upperLen * sinAlpha);
}

/**
 * Injects the GPU Character Animation State Machine vertex shader into any MeshStandard/Physical material.
 * Preserves any existing onBeforeCompile hook (such as high-res frontal face projection or enemy Fresnel rim).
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
    return base ? `${base}_rp_anim_v7` : 'rp_anim_v7';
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
    shader.uniforms.uRpCrouchWeight = sharedUniforms.uRpCrouchWeight;
    shader.uniforms.uRpAimPitch = sharedUniforms.uRpAimPitch;
    shader.uniforms.uRpWeaponPoseWeight = sharedUniforms.uRpWeaponPoseWeight;
    shader.uniforms.uRpArmBindLen = sharedUniforms.uRpArmBindLen;
    shader.uniforms.uRpArmBindDirR = sharedUniforms.uRpArmBindDirR;
    shader.uniforms.uRpArmBindDirL = sharedUniforms.uRpArmBindDirL;
    shader.uniforms.uRpTorsoEdgeLow = sharedUniforms.uRpTorsoEdgeLow;
    shader.uniforms.uRpArmMinY = sharedUniforms.uRpArmMinY;
    shader.uniforms.uRpRShoulder = sharedUniforms.uRpRShoulder;
    shader.uniforms.uRpRElbow = sharedUniforms.uRpRElbow;
    shader.uniforms.uRpRHand = sharedUniforms.uRpRHand;
    shader.uniforms.uRpLShoulder = sharedUniforms.uRpLShoulder;
    shader.uniforms.uRpLElbow = sharedUniforms.uRpLElbow;
    shader.uniforms.uRpLHand = sharedUniforms.uRpLHand;
    shader.uniforms.uRpAirWeight = sharedUniforms.uRpAirWeight;
    shader.uniforms.uRpAirVelY = sharedUniforms.uRpAirVelY;
    shader.uniforms.uRpActionWeight = sharedUniforms.uRpActionWeight;
    shader.uniforms.uRpActionKind = sharedUniforms.uRpActionKind;
    shader.uniforms.uRpDamageWeight = sharedUniforms.uRpDamageWeight;
    shader.uniforms.uRpDamageDir = sharedUniforms.uRpDamageDir;
    shader.uniforms.uRpAdsWeight = sharedUniforms.uRpAdsWeight;
    shader.uniforms.uRpHasArmAttr = sharedUniforms.uRpHasArmAttr;
    shader.uniforms.uRpToChar = toCharUniform;
    shader.uniforms.uRpFromChar = fromCharUniform;

    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
attribute float aRpArmWeight;
uniform float uRpWalkPhase;
uniform float uRpWalkAmp;
uniform float uRpMoveX;
uniform float uRpMoveZ;
uniform float uRpIdleTime;
uniform float uRpRelaxArm;
uniform float uRpArmRelaxAngle;
uniform float uRpRunWeight;
uniform float uRpCrouchWeight;
uniform float uRpAimPitch;
uniform float uRpWeaponPoseWeight;
uniform float uRpArmBindLen;
uniform vec3 uRpArmBindDirR;
uniform vec3 uRpArmBindDirL;
uniform float uRpTorsoEdgeLow;
uniform float uRpArmMinY;
uniform vec3 uRpRShoulder;
uniform vec3 uRpRElbow;
uniform vec3 uRpRHand;
uniform vec3 uRpLShoulder;
uniform vec3 uRpLElbow;
uniform vec3 uRpLHand;
uniform float uRpAirWeight;
uniform float uRpAirVelY;
uniform float uRpActionWeight;
uniform float uRpActionKind;
uniform float uRpDamageWeight;
uniform float uRpDamageDir;
uniform float uRpAdsWeight;
uniform float uRpHasArmAttr;
uniform mat4 uRpToChar;
uniform mat4 uRpFromChar;
float rpSmoothRev(float hi, float lo, float x) {
  return 1.0 - smoothstep(lo, hi, x);
}
vec3 rpRotateX(vec3 v, float ang) {
  float c = cos(ang);
  float s = sin(ang);
  return vec3(v.x, v.y * c - v.z * s, v.y * s + v.z * c);
}
vec3 rpRotateVec(vec3 v, vec3 fromDir, vec3 toDir) {
  float c = clamp(dot(fromDir, toDir), -0.9999, 0.9999);
  vec3 axis = cross(fromDir, toDir);
  float sLen = length(axis);
  if (sLen < 0.0005) return (c < 0.0) ? -v : v;
  axis /= sLen;
  return v * c + cross(axis, v) * sLen + axis * dot(axis, v) * (1.0 - c);
}`
      )
      .replace(
        '#include <project_vertex>',
        `{
  vec3 rpP0 = (uRpToChar * vec4(transformed, 1.0)).xyz;
  vec3 rpP = rpP0;
  float rpAmp = clamp(uRpWalkAmp, 0.0, 1.35);
  float rpRun = clamp(uRpRunWeight, 0.0, 1.0);
  float rpAir = clamp(uRpAirWeight, 0.0, 1.0);
  float rpGrounded = 1.0 - rpAir;
  float rpCrouch = clamp(uRpCrouchWeight, 0.0, 1.0) * rpGrounded;
  float rpStand = 1.0 - rpCrouch;
  float rpWepPose = clamp(uRpWeaponPoseWeight, 0.0, 1.0);
  float rpAct = clamp(uRpActionWeight, 0.0, 1.0);
  float rpDmg = clamp(uRpDamageWeight, 0.0, 1.0);

  float rpFwdSign = (uRpMoveZ <= 0.15) ? 1.0 : -1.0;
  float rpMoveLen = max(0.001, length(vec2(uRpMoveX, uRpMoveZ)));
  float rpFwdRatio = abs(uRpMoveZ) / rpMoveLen;
  float rpStrafeRatio = abs(uRpMoveX) / rpMoveLen;
  float rpStrafeSign = (uRpMoveX >= 0.0) ? 1.0 : -1.0;

  // Smooth left/right body side weights (strictly edge0 < edge1 for GLSL ES 3.00 compliance)
  float rpWL = rpSmoothRev(0.03, -0.09, rpP0.x);
  float rpWR = smoothstep(-0.03, 0.09, rpP0.x);
  float rpSide = clamp(rpP0.x / 0.06, -1.0, 1.0);

  // Anatomical masks computed from bind-pose rpP0 + topological aRpArmWeight attribute
  float rpAbsX = abs(rpP0.x);
  float rpTorsoEdge = mix(uRpTorsoEdgeLow, 0.170, smoothstep(0.92, 1.26, rpP0.y));
  float rpArmX = smoothstep(rpTorsoEdge, rpTorsoEdge + 0.048, rpAbsX);
  float rpArmY = smoothstep(uRpArmMinY, uRpArmMinY + 0.06, rpP0.y) * rpSmoothRev(1.52, 1.37, rpP0.y);
  float rpArmW = (uRpHasArmAttr > 0.5) ? clamp(aRpArmWeight, 0.0, 1.0) : (rpArmX * rpArmY);
  float rpForearmW = rpSmoothRev(1.18, 0.90, rpP0.y) * rpArmW;
  float rpRightArmW = rpArmW * rpWR;
  float rpLeftArmW = rpArmW * rpWL;

  float rpHipY = 0.86;
  float rpLegW = rpSmoothRev(0.92, 0.62, rpP0.y) * (1.0 - rpArmW);
  float rpKneeW = rpSmoothRev(0.56, 0.16, rpP0.y) * (1.0 - rpArmW);
  float rpFootW = rpSmoothRev(0.42, 0.04, rpP0.y) * (1.0 - rpArmW);
  float rpUpperW = smoothstep(0.84, 1.24, rpP0.y);
  float rpHeadW = smoothstep(1.46, 1.62, rpP0.y);
  float rpAboveHip = max(0.0, rpP0.y - rpHipY);

  float rpBreath = sin(uRpIdleTime * 2.15);
  float rpIdleSway = sin(uRpIdleTime * 0.95);
  float rpSL = sin(uRpWalkPhase);
  float rpCL = cos(uRpWalkPhase);
  float rpSR = -rpSL;
  float rpCR = -rpCL;
  float rpGaitAmp = rpAmp * rpGrounded;

  // =========================================================================
  // 1) UNARMED A-POSE RELEASE (only when not in two-handed weapon IK stance)
  // =========================================================================
  float rpUnarmedArmW = rpArmW * (1.0 - rpWepPose);
  if (rpUnarmedArmW > 0.001) {
    float rpBreathArm = sin(uRpIdleTime * 2.15 - 0.6) * 0.018 * (1.0 - rpAmp * 0.6);
    float rpAdduct = uRpArmRelaxAngle * uRpRelaxArm - rpAir * 0.24 + rpBreathArm;
    rpAdduct += rpRun * 0.04 * rpGrounded - rpDmg * 0.12;
    float rpShoulderX = rpSide * 0.168;
    float rpShoulderY = 1.40;
    vec2 rpArmRel = vec2(rpP.x - rpShoulderX, rpP.y - rpShoulderY);
    float rpAng = -rpAdduct * rpSide * rpUnarmedArmW;
    float rpCA = cos(rpAng);
    float rpSA = sin(rpAng);
    vec2 rpArmRot = vec2(
      rpArmRel.x * rpCA - rpArmRel.y * rpSA,
      rpArmRel.x * rpSA + rpArmRel.y * rpCA
    );
    rpP.x = rpShoulderX + rpArmRot.x;
    rpP.y = rpShoulderY + rpArmRot.y;

    float rpElbowBendZ = (-0.042 * uRpRelaxArm - 0.055 * rpRun * rpGrounded - 0.05 * rpAir);
    rpP.z += rpElbowBendZ * rpForearmW * (1.0 - rpWepPose);
    rpP.y += (0.018 * rpRun * rpGrounded + 0.035 * rpAir) * rpForearmW * (1.0 - rpWepPose);
  }

  // =========================================================================
  // 2) STANDING WALK & RUN LOCOMOTION (blended smoothly out as crouch engages)
  // =========================================================================
  float rpStandGait = rpGaitAmp * rpStand;
  float rpStrideMult = mix(1.0, 1.42, rpRun);
  float rpDy = min(0.0, rpP0.y - rpHipY);

  float rpSwingAmt = (rpWL * rpSL + rpWR * rpSR);
  float rpForwardStepZ = rpSwingAmt * (-0.40 * rpStrideMult) * rpFwdSign * (0.48 + 0.52 * rpFwdRatio) * rpLegW * (-rpDy) * rpStandGait;
  float rpStrafeStepX = rpSwingAmt * 0.25 * rpStrafeRatio * rpStrafeSign * rpLegW * (-rpDy) * rpStandGait;

  float rpLiftPhase = (rpWL * max(0.0, rpCL * rpFwdSign) + rpWR * max(0.0, rpCR * rpFwdSign));
  float rpFootLiftY = rpLiftPhase * (0.105 + 0.065 * rpRun) * rpFootW * rpStandGait;
  float rpKneeBendZ = rpLiftPhase * (0.145 + 0.095 * rpRun) * rpKneeW * rpStandGait;

  rpP.z += rpForwardStepZ + rpKneeBendZ;
  rpP.x += rpStrafeStepX;
  rpP.y += rpFootLiftY;

  // Pelvis vertical stride bounce & lateral weight shift
  float rpGroundPin = smoothstep(0.05, 0.30, rpP0.y);
  float rpBobY = (abs(rpCL) - 0.42) * (0.068 + 0.052 * rpRun) * rpStandGait * rpGroundPin;
  float rpMidW = smoothstep(0.24, 0.85, rpP0.y);
  float rpHipSwayX = rpSL * (0.030 + 0.018 * rpRun) * rpStandGait * rpMidW;
  rpP.y += rpBobY;
  rpP.x += rpHipSwayX;

  // Unarmed arm counter-swing
  float rpArmSwingMult = mix(0.165, 0.285, rpRun);
  rpP.z += rpSwingAmt * rpArmSwingMult * rpFwdSign * rpUnarmedArmW * rpStandGait;
  rpP.y += abs(rpSL) * (0.018 + 0.032 * rpRun) * rpUnarmedArmW * rpStandGait;

  // =========================================================================
  // 2B) ARTICULATED VALORANT CROUCH & CROUCH-WALK (ZERO scale.y SQUASHING!)
  //     Hips drop rigidly -0.42m; thighs flex forward (+1.15 rad around +X);
  //     shins fold backward (-2.05 rad relative); feet stay planted at Y = 0!
  // =========================================================================
  float rpHipDrop = 0.42 * rpCrouch;
  if (rpCrouch > 0.001) {
    float rpCrouchWalk = rpGaitAmp * rpCrouch;
    // Alternating compact crouch-walk stride per leg
    float rpCwSwingL = rpSL * 0.34 * rpFwdSign * rpCrouchWalk;
    float rpCwSwingR = rpSR * 0.34 * rpFwdSign * rpCrouchWalk;
    float rpCwSideSwing = rpWL * rpCwSwingL + rpWR * rpCwSwingR;
    float rpCwLift = rpLiftPhase * 0.065 * rpCrouchWalk;

    // Exact 2-segment rigid leg kinematics (thigh: y 0.86->0.44, shin: y 0.44->0.06, foot: y 0.06->0.00)
    float rpThighAng = 1.15 * rpCrouch + rpCwSideSwing;
    float rpShinWorldAng = (1.15 - 2.05) * rpCrouch + rpCwSideSwing * 0.35; // -0.90 rad leans back so ankle lands under hip

    float rpHipPosY = rpHipY - rpHipDrop;
    float rpThighLen = 0.42;
    float rpShinLen = 0.38;

    // Knee position from rotated thigh (R_x(+ang) * (0, -L, 0) = (0, -L*cos, -L*sin))
    vec3 rpKneePos = vec3(0.0, rpHipPosY - rpThighLen * cos(rpThighAng), -rpThighLen * sin(rpThighAng));
    // Ankle position from rotated shin
    vec3 rpAnklePos = vec3(
      0.0,
      max(0.04, rpKneePos.y - rpShinLen * cos(rpShinWorldAng)) + rpCwLift,
      rpKneePos.z - rpShinLen * sin(rpShinWorldAng)
    );

    // Rigidly transform each anatomical zone without ANY vertical squash/stretch!
    // Arm/hand vertices always belong to the upper body so hanging fingers never bend forward like thighs.
    float rpIsUpper = max(smoothstep(0.80, 0.90, rpP0.y), rpArmW);
    float rpIsShin = rpSmoothRev(0.49, 0.39, rpP0.y) * smoothstep(0.05, 0.11, rpP0.y) * (1.0 - rpArmW);
    float rpIsFoot = rpSmoothRev(0.11, 0.04, rpP0.y) * (1.0 - rpArmW);
    float rpIsThigh = clamp(1.0 - rpIsUpper - rpIsShin - rpIsFoot, 0.0, 1.0);

    // Upper body: pure rigid drop (-0.42m) + slight combat hunch forward
    vec3 rpCrouchUpper = vec3(
      rpP.x + rpSL * 0.018 * rpCrouchWalk,
      rpP.y - rpHipDrop + (abs(rpCL) - 0.5) * 0.016 * rpCrouchWalk,
      rpP.z - 0.04 * rpCrouch * rpAboveHip
    );

    // Thigh: rigidly rotated around hip pivot (0, 0.86, 0) -> moved to (0, rpHipPosY, 0)
    vec3 rpThighRel = vec3(rpP0.x, rpP0.y - rpHipY, rpP0.z);
    vec3 rpCrouchThigh = vec3(rpThighRel.x, rpHipPosY, 0.0) + rpRotateX(vec3(0.0, rpThighRel.y, rpThighRel.z), rpThighAng);

    // Shin: rigidly rotated around knee pivot (0, 0.44, 0) -> moved to rpKneePos
    vec3 rpShinRel = vec3(rpP0.x, rpP0.y - 0.44, rpP0.z);
    vec3 rpCrouchShin = vec3(rpShinRel.x, rpKneePos.y, rpKneePos.z) + rpRotateX(vec3(0.0, rpShinRel.y, rpShinRel.z), rpShinWorldAng);

    // Foot: stays flat & level on ground Y=0 directly beneath crouched ankle!
    vec3 rpCrouchFoot = vec3(
      rpP0.x + rpSwingAmt * 0.10 * rpStrafeRatio * rpStrafeSign * rpCrouchWalk,
      max(0.0, rpP0.y + rpCwLift),
      rpP0.z + rpAnklePos.z
    );

    vec3 rpCrouchedLegAndBody =
      rpCrouchUpper * rpIsUpper +
      rpCrouchThigh * rpIsThigh +
      rpCrouchShin * rpIsShin +
      rpCrouchFoot * rpIsFoot;

    // Apply full crouch drop to body & shoulder seam so 0 < rpArmW < 1 transitions cleanly to crouched IK joints
    rpP = mix(rpP, rpCrouchedLegAndBody, rpCrouch);
  }

  // =========================================================================
  // 3) JUMP / FALL AIRBORNE POSE (tucked bent knees + balancing spread arms)
  // =========================================================================
  if (rpAir > 0.001) {
    float rpAscend = clamp(uRpAirVelY, -1.0, 1.0);
    float rpTuckL = mix(0.14, 0.21, smoothstep(-0.3, 0.6, rpAscend));
    float rpTuckR = mix(0.11, 0.13, smoothstep(-0.3, 0.6, rpAscend));
    float rpSideTuck = rpWL * rpTuckL + rpWR * rpTuckR;
    rpP.y += rpSideTuck * rpFootW * rpAir;
    rpP.z += (0.16 + 0.05 * max(0.0, rpAscend)) * rpKneeW * rpAir;
    float rpThighBand = rpSmoothRev(0.88, 0.62, rpP0.y) * smoothstep(0.32, 0.56, rpP0.y) * (1.0 - rpArmW);
    rpP.z -= (0.08 * rpWL + 0.04 * rpWR) * rpThighBand * rpAir;
    rpP.z += (-0.06 + 0.05 * rpAscend) * rpAboveHip * rpUpperW * rpAir;
  }

  // =========================================================================
  // 4) UPPER-BODY AIM PITCH (REAL-TIME VIEW PITCH LINKED), TWIST, LEAN & RECOIL
  // =========================================================================
  float rpNonArmUpper = rpUpperW;
  if (abs(uRpAimPitch) > 0.001 && rpNonArmUpper > 0.001) {
    // Spine/Chest pivot sits at (0, 1.08 - rpHipDrop, 0); +uRpAimPitch tilts chest & head upward
    float rpSpinePivotY = 1.08 - rpHipDrop;
    float rpPitchAng = clamp(uRpAimPitch, -1.15, 1.15) * mix(0.55, 0.82, rpHeadW) * rpNonArmUpper;
    vec3 rpRelSpine = vec3(rpP.x, rpP.y - rpSpinePivotY, rpP.z);
    vec3 rpPitched = rpRotateX(rpRelSpine, rpPitchAng);
    rpP.y = rpSpinePivotY + rpPitched.y;
    rpP.z = rpPitched.z;
  }

  float rpTwistAng = rpSL * (0.11 + 0.075 * rpRun) * rpStandGait * rpFwdSign * rpNonArmUpper;

  float rpIsAbility = smoothstep(0.35, 0.65, uRpActionKind) * (1.0 - smoothstep(1.35, 1.65, uRpActionKind));
  float rpIsInspect = smoothstep(1.35, 1.65, uRpActionKind);
  float rpIsShoot = 1.0 - max(rpIsAbility, rpIsInspect);

  rpTwistAng += rpAct * rpNonArmUpper * (rpIsShoot * 0.11 + rpIsAbility * (-0.26) + rpIsInspect * 0.18);
  rpTwistAng += rpDmg * rpNonArmUpper * (0.36 * uRpDamageDir);

  if (abs(rpTwistAng) > 0.0001) {
    float rpCT = cos(rpTwistAng);
    float rpST = sin(rpTwistAng);
    float rpRx = rpP.x * rpCT - rpP.z * rpST;
    float rpRz = rpP.x * rpST + rpP.z * rpCT;
    rpP.x = rpRx;
    rpP.z = rpRz;
  }

  // Walk / Run directional forward & pronounced lateral strafe lean
  float rpLeanZ = mix(0.095, 0.205, rpRun);
  float rpLeanX = mix(0.105, 0.148, rpRun);
  rpP.z += uRpMoveZ * rpLeanZ * rpStandGait * rpAboveHip * rpNonArmUpper;
  rpP.x += uRpMoveX * rpLeanX * rpStandGait * rpAboveHip * rpNonArmUpper;

  // Action & Damage body recoil
  if (rpAct > 0.001) {
    rpP.z += rpAct * rpIsShoot * (0.052 * rpAboveHip * rpNonArmUpper);
    rpP.z -= rpAct * rpIsAbility * (0.055 * rpAboveHip * rpNonArmUpper + 0.19 * rpLeftArmW * (1.0 - rpWepPose));
    rpP.y += rpAct * rpIsAbility * (0.13 * rpLeftArmW * (1.0 - rpWepPose));
    rpP.y += rpAct * rpIsInspect * (0.02 * rpNonArmUpper + 0.032 * rpUnarmedArmW);
  }
  if (rpDmg > 0.001) {
    rpP.z += rpDmg * (0.22 * rpAboveHip * rpNonArmUpper + 0.085 * rpHeadW);
    rpP.y -= rpDmg * 0.045 * rpNonArmUpper;
  }

  // Subtle living breathing & ADS/weapon-stance cheek-weld head tilt
  float rpBreathScale = 1.0 - rpAmp * 0.35;
  rpP.y += rpBreath * 0.009 * rpNonArmUpper * rpBreathScale;
  rpP.x += rpIdleSway * 0.007 * rpNonArmUpper * (1.0 - rpAmp * 0.85) * rpGrounded;
  float rpChestBand = smoothstep(0.98, 1.32, rpP0.y) * rpSmoothRev(1.56, 1.32, rpP0.y) * (1.0 - rpArmW * rpWepPose);
  rpP.z -= rpBreath * 0.006 * rpChestBand * rpBreathScale;
  float rpAdsHead = clamp(uRpAdsWeight, 0.0, 1.0) * rpHeadW * rpWepPose;
  if (rpAdsHead > 0.001) {
    float rpNeckY = 1.46 - rpHipDrop;
    vec2 rpHeadRel = vec2(rpP.x, rpP.y - rpNeckY);
    float rpHeadTilt = -0.095 * rpAdsHead;
    float rpCTilt = cos(rpHeadTilt);
    float rpSTilt = sin(rpHeadTilt);
    rpP.x = rpHeadRel.x * rpCTilt - rpHeadRel.y * rpSTilt + 0.018 * rpAdsHead;
    rpP.y = rpNeckY + rpHeadRel.x * rpSTilt + rpHeadRel.y * rpCTilt - 0.008 * rpAdsHead;
    rpP.z -= 0.022 * rpAdsHead;
  }

  // =========================================================================
  // 5) VALORANT TWO-HANDED WEAPON 2-BONE ARM IK (EXACT HAND-TO-GRIP LOCK!)
  //    Retargets right arm onto weapon pistol grip & left arm onto foregrip/handguard
  //    using twist-free Rodrigues parallel transport along solved CPU IK joints.
  // =========================================================================
  float rpIkArmBlend = rpArmW * rpWepPose;
  if (rpIkArmBlend > 0.001) {
    bool rpIsRight = (rpP0.x >= 0.0);
    vec3 rpBindShoulder = vec3(rpIsRight ? 0.178 : -0.178, 1.40, 0.02);
    vec3 rpBindDir = rpIsRight ? uRpArmBindDirR : uRpArmBindDirL;
    vec3 rpS = rpIsRight ? uRpRShoulder : uRpLShoulder;
    vec3 rpE = rpIsRight ? uRpRElbow : uRpLElbow;
    vec3 rpH = rpIsRight ? uRpRHand : uRpLHand;

    vec3 rpRelBind = rpP0 - rpBindShoulder;
    float rpAlong = clamp(dot(rpRelBind, rpBindDir), 0.0, uRpArmBindLen);
    float rpT = clamp(rpAlong / max(0.25, uRpArmBindLen), 0.0, 1.0);
    vec3 rpPerp = rpRelBind - rpBindDir * rpAlong;

    // Smooth quadratic elbow centerline so shoulder -> elbow -> wrist stays organic
    vec3 rpSegPos = (rpT < 0.5)
      ? mix(rpS, rpE, rpT * 2.0)
      : mix(rpE, rpH, (rpT - 0.5) * 2.0);
    // Gentle Bezier rounding right around elbow (t in 0.3..0.7)
    float rpElbowCurve = 1.0 - abs(rpT - 0.5) * 2.0;
    vec3 rpBezierMid = (1.0 - rpT) * (1.0 - rpT) * rpS + 2.0 * (1.0 - rpT) * rpT * rpE + rpT * rpT * rpH;
    rpSegPos = mix(rpSegPos, rpBezierMid, smoothstep(0.45, 0.95, rpElbowCurve) * 0.35);

    vec3 rpUpperDir = normalize(rpE - rpS);
    vec3 rpLowerDir = normalize(rpH - rpE);
    float rpSegBlend = smoothstep(0.28, 0.72, rpT);
    vec3 rpCurDir = normalize(mix(rpUpperDir, rpLowerDir, rpSegBlend));

    // Preserve arm cross-section thickness without pinching via Rodrigues parallel transport
    vec3 rpPosedArm = rpSegPos + rpRotateVec(rpPerp, rpBindDir, rpCurDir);
    rpP = mix(rpP, rpPosedArm, rpIkArmBlend);
  }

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
  let attachedArmWeights = false;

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
    if (obj.geometry && ensureCharacterArmWeights(obj.geometry, toChar)) {
      attachedArmWeights = true;
    }
    const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
    for (const m of mats) {
      if (m) attachCharacterAnimShaderToMaterial(m, sharedUniforms, toChar, fromChar);
    }
  });

  if (attachedArmWeights) {
    sharedUniforms.uRpHasArmAttr.value = 1.0;
  }
}

// ============================================================================
// VALORANT-Style GPU Fresnel Enemy Highlight + Hit Flash Shader (Zero Extra Draw Calls)
// ============================================================================

export interface EnemyHighlightConfig {
  enabled: boolean;
  colorHex: string;
  /** 0.3..2.2 outline thickness multiplier (1.0 = VALORANT default) */
  width: number;
  /** 0.2..2.5 emissive rim glow intensity multiplier (1.0 = default) */
  intensity: number;
  /** True = widen outline & boost intensity at long distance */
  widenAtDistance: boolean;
}

export interface EnemyHighlightUniforms {
  uRpHighlightColor: { value: THREE.Color };
  /** 0.0 = disabled (ally / self / showcase / toggle off), >0 = active intensity */
  uRpHighlightStrength: { value: number };
  /** 0.3..2.2 edge width multiplier */
  uRpHighlightWidth: { value: number };
  /** 0.0 or 1.0: whether distance widens & strengthens the outline */
  uRpHighlightDistWiden: { value: number };
  /** 0.0..1.0 momentary hit flash / color-invert pulse on damage */
  uRpHitFlash: { value: number };
}

export function createEnemyHighlightUniforms(
  enabled: boolean,
  colorHex = '#ff2a2a',
  options?: { width?: number; intensity?: number; widenAtDistance?: boolean }
): EnemyHighlightUniforms {
  const intensity = THREE.MathUtils.clamp(options?.intensity ?? 1.0, 0.2, 2.5);
  return {
    uRpHighlightColor: { value: new THREE.Color(colorHex) },
    uRpHighlightStrength: { value: enabled ? intensity : 0.0 },
    uRpHighlightWidth: { value: THREE.MathUtils.clamp(options?.width ?? 1.0, 0.3, 2.2) },
    uRpHighlightDistWiden: { value: options?.widenAtDistance === false ? 0.0 : 1.0 },
    uRpHitFlash: { value: 0.0 },
  };
}

/**
 * Injects a lightweight, depth-tested VALORANT-style Fresnel contour rim + hit-flash shader
 * into PBR (MeshStandard/Physical), Phong, Lambert, AND Unlit (MeshBasic) materials via onBeforeCompile,
 * guaranteeing identical enemy edge glow & hit flash on procedural, official .vmesh, AND custom GLB agents.
 */
export function attachEnemyHighlightShaderToMaterial(
  mat: THREE.Material,
  highlightUniforms: EnemyHighlightUniforms
): void {
  if (mat.userData.__rpEnemyHighlightAttached) return;
  const isLitMaterial =
    mat instanceof THREE.MeshStandardMaterial ||
    mat instanceof THREE.MeshPhysicalMaterial ||
    mat instanceof THREE.MeshPhongMaterial ||
    mat instanceof THREE.MeshLambertMaterial;
  const isBasicMaterial = mat instanceof THREE.MeshBasicMaterial;
  if (!isLitMaterial && !isBasicMaterial) {
    return;
  }
  mat.userData.__rpEnemyHighlightAttached = true;

  const hasOwnCompile = Object.prototype.hasOwnProperty.call(mat, 'onBeforeCompile');
  const prevCompile = hasOwnCompile ? mat.onBeforeCompile : null;
  const hasOwnCacheKey = Object.prototype.hasOwnProperty.call(mat, 'customProgramCacheKey');
  const prevCacheKey = hasOwnCacheKey ? mat.customProgramCacheKey.bind(mat) : null;

  mat.customProgramCacheKey = () => {
    const base = prevCacheKey ? prevCacheKey() : '';
    const tag = isBasicMaterial ? 'rp_enemy_hl_basic_v3' : 'rp_enemy_hl_v3';
    return base ? `${base}_${tag}` : tag;
  };

  mat.onBeforeCompile = (shader, renderer) => {
    if (prevCompile) {
      prevCompile.call(mat, shader, renderer);
    }

    shader.uniforms.uRpHighlightColor = highlightUniforms.uRpHighlightColor;
    shader.uniforms.uRpHighlightStrength = highlightUniforms.uRpHighlightStrength;
    shader.uniforms.uRpHighlightWidth = highlightUniforms.uRpHighlightWidth;
    shader.uniforms.uRpHighlightDistWiden = highlightUniforms.uRpHighlightDistWiden;
    shader.uniforms.uRpHitFlash = highlightUniforms.uRpHitFlash;

    const hlUniformDecls = `
uniform vec3 uRpHighlightColor;
uniform float uRpHighlightStrength;
uniform float uRpHighlightWidth;
uniform float uRpHighlightDistWiden;
uniform float uRpHitFlash;`;

    if (
      isLitMaterial &&
      shader.fragmentShader.includes('#include <emissivemap_fragment>') &&
      shader.fragmentShader.includes('vViewPosition')
    ) {
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', `#include <common>${hlUniformDecls}`)
        .replace(
          '#include <color_fragment>',
          `#include <color_fragment>
if (uRpHitFlash > 0.001) {
  vec3 rpInvCol = clamp(vec3(1.0) - diffuseColor.rgb * 0.65, vec3(0.25), vec3(1.0));
  diffuseColor.rgb = mix(diffuseColor.rgb, rpInvCol, clamp(uRpHitFlash, 0.0, 1.0) * 0.85);
}`
        )
        .replace(
          '#include <emissivemap_fragment>',
          `#include <emissivemap_fragment>
if (uRpHighlightStrength > 0.001) {
  vec3 rpHlViewDir = normalize(vViewPosition);
  vec3 rpHlN = normalize(normal);
  float rpHlNdotV = clamp(abs(dot(rpHlN, rpHlViewDir)), 0.0, 1.0);
  float rpHlFresnel = 1.0 - rpHlNdotV;
  float rpHlDist = length(vViewPosition);
  float rpHlDistBoost = clamp((rpHlDist - 6.0) / 36.0, 0.0, 1.0) * clamp(uRpHighlightDistWiden, 0.0, 1.0);
  float rpHlW = clamp(uRpHighlightWidth, 0.25, 2.4);
  float rpHlStart = clamp(mix(0.66, 0.52, rpHlDistBoost) - (rpHlW - 1.0) * 0.16, 0.18, 0.88);
  float rpHlEnd = clamp(mix(0.88, 0.76, rpHlDistBoost) - (rpHlW - 1.0) * 0.10, rpHlStart + 0.06, 0.97);
  float rpHlOuter = smoothstep(rpHlStart, rpHlEnd, rpHlFresnel);
  float rpHlExp = clamp(mix(4.8, 3.3, rpHlDistBoost) / mix(0.72, 1.38, clamp((rpHlW - 0.3) / 1.9, 0.0, 1.0)), 1.6, 6.8);
  float rpHlInner = pow(rpHlFresnel, rpHlExp) * (0.24 * rpHlW);
  float rpHlMask = clamp(rpHlOuter * 1.38 + rpHlInner, 0.0, 1.75) * uRpHighlightStrength;
  totalEmissiveRadiance += uRpHighlightColor * rpHlMask * mix(1.42, 1.95, rpHlDistBoost);
}
if (uRpHitFlash > 0.001) {
  totalEmissiveRadiance += vec3(1.55, 1.32, 1.08) * clamp(uRpHitFlash, 0.0, 1.0) * 0.95;
}`
        );
      return;
    }

    // Fallback path for Unlit / MeshBasicMaterial GLBs (e.g. KHR_materials_unlit custom GLBs)
    if (
      shader.vertexShader.includes('#include <project_vertex>') &&
      shader.fragmentShader.includes('#include <opaque_fragment>')
    ) {
      shader.vertexShader = shader.vertexShader
        .replace(
          '#include <common>',
          `#include <common>
varying vec3 vRpHlNormal;
varying vec3 vRpHlViewPos;`
        )
        .replace(
          '#include <project_vertex>',
          `#include <project_vertex>
vRpHlNormal = normalize(normalMatrix * objectNormal);
vRpHlViewPos = -mvPosition.xyz;`
        );
      shader.fragmentShader = shader.fragmentShader
        .replace(
          '#include <common>',
          `#include <common>${hlUniformDecls}
varying vec3 vRpHlNormal;
varying vec3 vRpHlViewPos;`
        )
        .replace(
          '#include <opaque_fragment>',
          `if (uRpHitFlash > 0.001) {
  vec3 rpInvB = clamp(vec3(1.0) - outgoingLight * 0.65, vec3(0.25), vec3(1.0));
  outgoingLight = mix(outgoingLight, rpInvB, clamp(uRpHitFlash, 0.0, 1.0) * 0.85) + vec3(1.1, 0.95, 0.8) * clamp(uRpHitFlash, 0.0, 1.0) * 0.65;
}
if (uRpHighlightStrength > 0.001) {
  vec3 rpHlViewDir = normalize(vRpHlViewPos);
  vec3 rpHlN = normalize(vRpHlNormal);
  float rpHlNdotV = clamp(abs(dot(rpHlN, rpHlViewDir)), 0.0, 1.0);
  float rpHlFresnel = 1.0 - rpHlNdotV;
  float rpHlDist = length(vRpHlViewPos);
  float rpHlDistBoost = clamp((rpHlDist - 6.0) / 36.0, 0.0, 1.0) * clamp(uRpHighlightDistWiden, 0.0, 1.0);
  float rpHlW = clamp(uRpHighlightWidth, 0.25, 2.4);
  float rpHlStart = clamp(mix(0.66, 0.52, rpHlDistBoost) - (rpHlW - 1.0) * 0.16, 0.18, 0.88);
  float rpHlEnd = clamp(mix(0.88, 0.76, rpHlDistBoost) - (rpHlW - 1.0) * 0.10, rpHlStart + 0.06, 0.97);
  float rpHlOuter = smoothstep(rpHlStart, rpHlEnd, rpHlFresnel);
  float rpHlExp = clamp(mix(4.8, 3.3, rpHlDistBoost) / mix(0.72, 1.38, clamp((rpHlW - 0.3) / 1.9, 0.0, 1.0)), 1.6, 6.8);
  float rpHlInner = pow(rpHlFresnel, rpHlExp) * (0.24 * rpHlW);
  float rpHlMask = clamp(rpHlOuter * 1.38 + rpHlInner, 0.0, 1.75) * uRpHighlightStrength;
  outgoingLight += uRpHighlightColor * rpHlMask * mix(1.32, 1.82, rpHlDistBoost);
}
#include <opaque_fragment>`
        );
    }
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

/**
 * Applies AimPro's crisp 32-step AL_GAME_RAMP tonal separation and subtle overhead
 * silhouette rim lighting to opaque character materials across all animation tiers,
 * preserving existing vertex-anim and enemy-highlight onBeforeCompile hooks.
 */
export function attachAimProCharacterShaderToMaterial(
  mat: THREE.Material,
  rampStrength = 0.58
): void {
  if (mat.userData.__rpAimProCharShader) return;
  if (!(mat instanceof THREE.MeshStandardMaterial) && !(mat instanceof THREE.MeshPhysicalMaterial)) {
    return;
  }
  if (mat.transparent || mat.alphaTest > 0) return;
  mat.userData.__rpAimProCharShader = true;

  const s = THREE.MathUtils.clamp(rampStrength, 0, 1);
  const hasOwnCompile = Object.prototype.hasOwnProperty.call(mat, 'onBeforeCompile');
  const prevCompile = hasOwnCompile ? mat.onBeforeCompile : null;
  const hasOwnCacheKey = Object.prototype.hasOwnProperty.call(mat, 'customProgramCacheKey');
  const prevCacheKey = hasOwnCacheKey ? mat.customProgramCacheKey.bind(mat) : null;

  mat.customProgramCacheKey = () => {
    const base = prevCacheKey ? prevCacheKey() : '';
    const tag = `aimpro_char_v2_${s.toFixed(2)}`;
    return base ? `${base}_${tag}` : tag;
  };

  mat.onBeforeCompile = (shader, renderer) => {
    if (prevCompile) {
      prevCompile.call(mat, shader, renderer);
    }
    if (!shader.fragmentShader.includes('#include <lights_fragment_end>')) {
      return;
    }

    if (
      shader.vertexShader.includes('#include <common>') &&
      shader.vertexShader.includes('#include <begin_vertex>') &&
      !shader.vertexShader.includes('vRpAimProCharY')
    ) {
      const hasToChar = shader.vertexShader.includes('uRpToChar');
      shader.vertexShader = shader.vertexShader
        .replace(
          '#include <common>',
          `#include <common>
varying float vRpAimProCharY;`
        )
        .replace(
          '#include <begin_vertex>',
          `#include <begin_vertex>
vRpAimProCharY = ${hasToChar ? '(uRpToChar * vec4(position, 1.0)).y' : 'transformed.y'};`
        );
    }

    if (!shader.fragmentShader.includes('alGameRamp(')) {
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <common>',
        `#include <common>\n${AIMPRO_GAME_RAMP_GLSL}`
      );
    }
    if (!shader.fragmentShader.includes('vRpAimProCharY')) {
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <common>',
        `#include <common>
varying float vRpAimProCharY;`
      );
    }

    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <lights_fragment_end>',
      `#include <lights_fragment_end>
{
  float alCharLuma = max(dot(reflectedLight.directDiffuse, vec3(0.299, 0.587, 0.114)), 1e-4);
  float alCharRamped = alGameRamp(clamp(alCharLuma * 0.72 + 0.24, 0.0, 1.0));
  float alCharRatio = mix(1.0, alCharRamped / max(alCharLuma, 0.16), ${(s * 0.42).toFixed(3)});
  // Anatomical height-zone tonal separation (head clarity > chest armor > waist anchor > grounded boots)
  float rpHeadZone = smoothstep(1.42, 1.56, vRpAimProCharY);
  float rpChestZone = smoothstep(1.04, 1.24, vRpAimProCharY) * (1.0 - rpHeadZone);
  float rpWaistBand = smoothstep(0.78, 0.92, vRpAimProCharY) * (1.0 - smoothstep(0.96, 1.10, vRpAimProCharY));
  float rpLowerZone = 1.0 - smoothstep(0.68, 0.92, vRpAimProCharY);
  float rpZoneContrast = 1.0 + rpHeadZone * 0.09 + rpChestZone * 0.04 - rpWaistBand * 0.06 - rpLowerZone * 0.08;
  // Subtle upward sky bounce & crisp silhouette rim pop so agents read sharply against bright walls
  vec3 rpCharN = normalize(normal);
  vec3 rpCharV = normalize(vViewPosition);
  float rpSkyBounce = clamp(rpCharN.y * 0.5 + 0.5, 0.0, 1.0);
  float rpSilhouetteRim = pow(1.0 - clamp(abs(dot(rpCharN, rpCharV)), 0.0, 1.0), 3.4);
  reflectedLight.directDiffuse *= clamp(alCharRatio, 0.86, 1.34) * rpZoneContrast;
  reflectedLight.indirectDiffuse = (reflectedLight.indirectDiffuse * 1.18 + diffuseColor.rgb * (0.045 + 0.032 * rpSkyBounce)) * rpZoneContrast;
  reflectedLight.indirectDiffuse += mix(diffuseColor.rgb, vec3(0.84, 0.92, 1.0), 0.35) * (rpSilhouetteRim * 0.14);
}`
    );
  };

  mat.needsUpdate = true;
}

export function attachAimProCharacterShaderToHierarchy(
  visualGroup: THREE.Object3D,
  rampStrength = 0.58
): void {
  visualGroup.traverse((obj) => {
    if (!(obj instanceof THREE.Mesh)) return;
    const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
    for (const m of mats) {
      if (m) attachAimProCharacterShaderToMaterial(m, rampStrength);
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
  | 'leftHand'
  | 'rightHand'
  | 'leftUpperLeg'
  | 'rightUpperLeg'
  | 'leftLowerLeg'
  | 'rightLowerLeg'
  | 'leftFoot'
  | 'rightFoot';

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
  { slot: 'leftHand', regex: /(left|l_|_l\.|\.l).*(hand|wrist)|(hand|wrist).*(left|_l$|\.l$)/i },
  { slot: 'rightHand', regex: /(right|r_|_r\.|\.r).*(hand|wrist)|(hand|wrist).*(right|_r$|\.r$)/i },
  { slot: 'leftUpperArm', regex: /(left|l_|_l\.|\.l).*(upper_?arm|arm|shoulder_?upper|humerus)|(upper_?arm|arm).*(left|_l$|\.l$)/i },
  { slot: 'rightUpperArm', regex: /(right|r_|_r\.|\.r).*(upper_?arm|arm|shoulder_?upper|humerus)|(upper_?arm|arm).*(right|_r$|\.r$)/i },
  { slot: 'leftLowerArm', regex: /(left|l_|_l\.|\.l).*(fore_?arm|lower_?arm|elbow)|(fore_?arm|lower_?arm).*(left|_l$|\.l$)/i },
  { slot: 'rightLowerArm', regex: /(right|r_|_r\.|\.r).*(fore_?arm|lower_?arm|elbow)|(fore_?arm|lower_?arm).*(right|_r$|\.r$)/i },
  { slot: 'leftUpperLeg', regex: /(left|l_|_l\.|\.l).*(up_?leg|upper_?leg|thigh)|(up_?leg|upper_?leg|thigh).*(left|_l$|\.l$)/i },
  { slot: 'rightUpperLeg', regex: /(right|r_|_r\.|\.r).*(up_?leg|upper_?leg|thigh)|(up_?leg|upper_?leg|thigh).*(right|_r$|\.r$)/i },
  { slot: 'leftLowerLeg', regex: /(left|l_|_l\.|\.l).*(shin|calf|lower_?leg|knee|leg)|(shin|calf|lower_?leg|leg).*(left|_l$|\.l$)/i },
  { slot: 'rightLowerLeg', regex: /(right|r_|_r\.|\.r).*(shin|calf|lower_?leg|knee|leg)|(shin|calf|lower_?leg|leg).*(right|_r$|\.r$)/i },
  { slot: 'leftFoot', regex: /(left|l_|_l\.|\.l).*(foot|ankle)|(foot|ankle).*(left|_l$|\.l$)/i },
  { slot: 'rightFoot', regex: /(right|r_|_r\.|\.r).*(foot|ankle)|(foot|ankle).*(right|_r$|\.r$)/i },
];

function extractHumanoidBones(root: THREE.Object3D): Partial<Record<HumanoidBoneSlot, CapturedBone>> {
  const found: Partial<Record<HumanoidBoneSlot, CapturedBone>> = {};
  root.traverse((obj) => {
    if (!(obj instanceof THREE.Bone)) return;
    const rawName = (obj.name || '').toLowerCase();
    if (/finger|thumb|index|middle|ring|pinky|toe|clavicle|collar/.test(rawName)) return;
    const isLowerArmName = /fore_?arm|lower_?arm|elbow/.test(rawName);
    const isHandName = /hand|wrist/.test(rawName);
    const isLowerLegName = /calf|shin|lower_?leg|knee/.test(rawName);
    const isFootName = /foot|ankle/.test(rawName);

    for (const { slot, regex } of BONE_PATTERNS) {
      if (found[slot]) continue;
      if ((slot === 'leftUpperArm' || slot === 'rightUpperArm') && (isLowerArmName || isHandName)) continue;
      if ((slot === 'leftLowerArm' || slot === 'rightLowerArm') && isHandName) continue;
      if ((slot === 'leftUpperLeg' || slot === 'rightUpperLeg') && (isLowerLegName || isFootName)) continue;
      if ((slot === 'leftLowerLeg' || slot === 'rightLowerLeg') && isFootName) continue;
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
  { state: 'death', regex: /(death|die|dead|knockdown|collapse|\bko\b)/i },
  { state: 'damage', regex: /(hit|damage|hurt|flinch|stagger|react|pain)/i },
  { state: 'action', regex: /(shoot|fire|attack|cast|ability|skill|slash|punch|reload|action|emote|flourish)/i },
  { state: 'jump', regex: /(jump|leap|hop|air_?up|takeoff)/i },
  { state: 'fall', regex: /(fall|falling|air_?down|glide|in_?air)/i },
  { state: 'crouch_walk', regex: /(crouch_?walk|sneak_?walk|duck_?walk)/i },
  { state: 'crouch', regex: /(crouch|duck|kneel|sneak)/i },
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
  if (!mapped.idle && clips.length > 0) {
    const firstValid = clips.find((c) => c.tracks && c.tracks.length > 0) ?? clips[0];
    if (firstValid) mapped.idle = firstValid;
  }
  if (!mapped.run && mapped.walk) mapped.run = mapped.walk;
  if (!mapped.walk && mapped.run) mapped.walk = mapped.run;
  if (!mapped.fall && mapped.jump) mapped.fall = mapped.jump;
  return mapped;
}

// Scratch objects to avoid per-frame allocations in bone slerp & IK pose solver
const _boneEuler = new THREE.Euler(0, 0, 0, 'XYZ');
const _boneDeltaQuat = new THREE.Quaternion();
const _boneTargetQuat = new THREE.Quaternion();
const _pitchQuat = new THREE.Quaternion();
const _weaponEuler = new THREE.Euler(0, 0, 0, 'YXZ');
const _weaponAimQuat = new THREE.Quaternion();
const _tmpTargetR = new THREE.Vector3();
const _tmpTargetL = new THREE.Vector3();
const _tmpPoleR = new THREE.Vector3();
const _tmpPoleL = new THREE.Vector3();
const _tmpOffset = new THREE.Vector3();
const _spinePivot = new THREE.Vector3();

export type AnimationBackendMode = 'embedded-clips' | 'skeletal-bones' | 'vertex-shader';

/**
 * Unified 3-tier VALORANT TPS Character Animation & 2-Bone Arm IK Controller.
 *
 * Automatically drives:
 *  - Weapon-category-specific two-handed stances (Rifle / SMG / Shotgun / Heavy / Sniper / Pistol / Knife)
 *  - Exact RightHand grip + LeftHand foregrip/support 2-bone IK (zero floating weapons!)
 *  - Real-time upper-body & weapon aim-pitch tracking (+ looking up, - looking down)
 *  - Authentic articulated crouch (Hips -0.42m, thighs forward +1.15 rad, shins back -2.05 rad,
 *    feet flat on Y=0, 0.15s smooth interpolation, ZERO scale.y distortion!)
 *  - Smooth Idle / Walk / Run / Crouch / Crouch-Walk / Jump / Fall / Shoot / Ability / Damage transitions.
 */
export class CharacterAnimationController {
  public readonly uniforms: CharacterLocomotionUniforms;
  private currentState: CharacterAnimState = 'idle';
  private backendMode: AnimationBackendMode = 'vertex-shader';

  // Tier 1: Embedded AnimationMixer (future rigged SkinnedMesh .glb clips)
  private mixer: THREE.AnimationMixer | null = null;
  private clipActions: Partial<Record<CharacterAnimState, THREE.AnimationAction>> = {};
  private exactClipStates = new Set<CharacterAnimState>();
  private activeAction: THREE.AnimationAction | null = null;
  private activeActionState: CharacterAnimState | null = null;
  private hasSkinnedMeshFlag = false;
  private availableClipStates: CharacterAnimState[] = [];

  // Tier 2: Skeletal Bone Procedural Controller
  private bones: Partial<Record<HumanoidBoneSlot, CapturedBone>> = {};
  private hasProceduralBones = false;
  private hipScaleFactor = 1.0;

  // Smoothly damped state-machine blend weights
  private smoothAmp = 0;
  private smoothMoveX = 0;
  private smoothMoveZ = -1;
  private smoothRelaxArm = 1;
  private smoothRunWeight = 0;
  /** Exact 0.15s linear progress -> smoothstep for VALORANT crouch transition */
  private crouchLinear = 0;
  private smoothCrouchWeight = 0;
  private smoothAimPitch = 0;
  private smoothWeaponPoseWeight = 0;
  private smoothAirWeight = 0;
  private smoothAirVelY = 0;
  private smoothActionWeight = 0;
  private smoothActionKind = 0;
  private smoothDamageWeight = 0;
  private smoothDamageDir = 1;
  private smoothBreath = 0;
  private smoothAdsWeight = 0;
  private smoothDeathProgress = 0;
  private smoothDeathDir = 1;
  private prevInputMoveX = 0;
  private prevInputSpeedRatio = 0;
  private smoothCounterStrafe = 0;

  // Smoothly blended weapon stance offsets (prevents snapping when switching Rifle <-> Pistol <-> Knife)
  private curRightHandLocal = new THREE.Vector3(0.115, -0.015, -0.265);
  private curLeftTargetLocal = new THREE.Vector3(-0.018, 0.018, -0.265);
  private curLeftGuardChest = new THREE.Vector3(-0.195, -0.065, -0.245);
  private curLeftTrackWeight = 1.0;
  private curWeaponYaw = 0.055;
  private curWeaponRoll = -0.04;
  private curTorsoStanceYaw = -0.14;
  private curPoleR = new THREE.Vector3(0.68, -0.72, 0.25);
  private curPoleL = new THREE.Vector3(-0.45, -0.88, 0.15);

  // Reusable solved pose outputs (zero allocations per frame)
  private readonly outRShoulder = new THREE.Vector3(0.178, 1.40, 0.015);
  private readonly outRElbow = new THREE.Vector3(0.27, 1.18, -0.09);
  private readonly outRHand = new THREE.Vector3(0.12, 1.22, -0.27);
  private readonly outLShoulder = new THREE.Vector3(-0.178, 1.40, 0.015);
  private readonly outLElbow = new THREE.Vector3(-0.22, 1.16, -0.21);
  private readonly outLHand = new THREE.Vector3(0.08, 1.24, -0.52);
  private readonly outRightHandQuat = new THREE.Quaternion();
  private readonly outHeadCenterLocal = new THREE.Vector3(0, 1.56, 0);
  private readonly outTorsoCenterLocal = new THREE.Vector3(0, 1.15, 0);

  constructor(uniforms?: CharacterLocomotionUniforms) {
    this.uniforms = uniforms ?? createCharacterLocomotionUniforms();
  }

  public getState(): CharacterAnimState {
    return this.currentState;
  }

  public getBackendMode(): AnimationBackendMode {
    return this.backendMode;
  }

  public getRightHandBone(): THREE.Bone | null {
    return this.bones.rightHand?.bone ?? this.bones.rightLowerArm?.bone ?? null;
  }

  public getBone(slot: HumanoidBoneSlot): THREE.Bone | null {
    return this.bones[slot]?.bone ?? null;
  }

  public hasSkinnedMesh(): boolean {
    return this.hasSkinnedMeshFlag;
  }

  public getAvailableClipStates(): CharacterAnimState[] {
    return this.availableClipStates.slice();
  }

  public getMixer(): THREE.AnimationMixer | null {
    return this.mixer;
  }

  /**
   * Inspects a mounted 3D model hierarchy for embedded clips and/or skeletal bones,
   * automatically wiring Tier 1 (AnimationMixer for rigged SkinnedMesh .glb), Tier 2 (Bone rig), or Tier 3 (GPU shader).
   */
  public bindModel(
    root: THREE.Group,
    visualGroup: THREE.Object3D,
    embeddedClips?: THREE.AnimationClip[] | null
  ): AnimationBackendMode {
    this.disposeMixer();
    this.bones = {};
    this.hasProceduralBones = false;
    this.hipScaleFactor = 1.0;
    let foundSkinned = false;
    visualGroup.traverse((obj) => {
      if ((obj as THREE.SkinnedMesh).isSkinnedMesh) {
        foundSkinned = true;
      }
    });
    this.hasSkinnedMeshFlag = foundSkinned;

    const validClips = (embeddedClips || []).filter((c) => c && c.tracks && c.tracks.length > 0);
    if (validClips.length > 0) {
      this.mixer = new THREE.AnimationMixer(visualGroup);
      this.exactClipStates.clear();
      for (const clip of validClips) {
        const name = (clip.name || '').trim();
        for (const { state, regex } of CLIP_STATE_PATTERNS) {
          if (!this.exactClipStates.has(state) && regex.test(name)) {
            this.exactClipStates.add(state);
            break;
          }
        }
      }
      const mapped = mapClipsToStates(validClips);
      const states: CharacterAnimState[] = [
        'idle',
        'walk',
        'run',
        'crouch',
        'crouch_walk',
        'jump',
        'fall',
        'action',
        'damage',
        'death',
      ];
      for (const st of states) {
        const clip = mapped[st];
        if (!clip) continue;
        const action = this.mixer.clipAction(clip);
        if (st === 'death') {
          action.setLoop(THREE.LoopOnce, 1);
          action.clampWhenFinished = true;
        } else if (st === 'action' || st === 'damage') {
          action.setLoop(THREE.LoopOnce, 1);
          action.clampWhenFinished = false;
        } else {
          action.setLoop(THREE.LoopRepeat, Infinity);
        }
        this.clipActions[st] = action;
      }
      this.availableClipStates = Object.keys(this.clipActions) as CharacterAnimState[];
      const startAction = this.clipActions.idle ?? Object.values(this.clipActions)[0] ?? null;
      if (startAction) {
        startAction.reset();
        const dur = startAction.getClip().duration;
        if (dur > 0.05) {
          startAction.time = Math.random() * dur;
        }
        startAction.play();
        this.activeAction = startAction;
        this.activeActionState = 'idle';
      }
      // Also capture skeletal bones if present so we can layer aim pitch, right-hand socket, & missing-clip states
      this.bones = extractHumanoidBones(visualGroup);
      if (this.bones.hips) {
        const hipLocalY = Math.abs(this.bones.hips.restPos.y);
        if (hipLocalY > 0.2) {
          this.hipScaleFactor = hipLocalY / 0.86;
        }
      }
      this.backendMode = 'embedded-clips';
      return this.backendMode;
    }

    const extracted = extractHumanoidBones(visualGroup);
    const boneCount = Object.keys(extracted).length;
    if (boneCount >= 3 && (extracted.leftUpperArm || extracted.rightUpperArm || extracted.spine || extracted.hips)) {
      this.bones = extracted;
      this.hasProceduralBones = true;
      // Compute hips bone local-to-character Y scale so a 0.42m crouch drop is exact in bone-local units
      if (extracted.hips) {
        const hipLocalY = Math.abs(extracted.hips.restPos.y);
        if (hipLocalY > 10) {
          // Centimeter-scaled FBX/Mixamo rig (hips ~ 86..100 units)
          this.hipScaleFactor = hipLocalY / 0.86;
        } else if (hipLocalY > 0.2) {
          this.hipScaleFactor = hipLocalY / 0.86;
        }
      }
      this.backendMode = 'skeletal-bones';
      return this.backendMode;
    }

    // Tier 3: Static mesh — calibrate exact A-pose arm bind profile & attach GPU IK + Crouch shader
    const profile = measureModelArmBindProfile(root, visualGroup);
    this.uniforms.uRpArmRelaxAngle.value = profile.relaxAngle;
    this.uniforms.uRpArmBindLen.value = profile.bindLen;
    this.uniforms.uRpArmBindDirR.value.copy(profile.bindDirR);
    this.uniforms.uRpArmBindDirL.value.copy(profile.bindDirL);
    this.uniforms.uRpTorsoEdgeLow.value = profile.torsoEdgeLow;
    this.uniforms.uRpArmMinY.value = profile.armMinY;
    this.uniforms.uRpHasArmAttr.value = profile.hasArmWeights ? 1.0 : 0.0;
    attachCharacterAnimShaderToHierarchy(root, visualGroup, this.uniforms);
    this.backendMode = 'vertex-shader';
    return this.backendMode;
  }

  /**
   * Resolves the canonical discrete gameplay state from locomotion / physics / combat inputs.
   */
  public resolveState(input: CharacterAnimInput): CharacterAnimState {
    if (input.forceState) return input.forceState;
    if (input.isDead) return 'death';
    if ((input.damagePulse ?? 0) > 0.12) return 'damage';
    if ((input.actionPulse ?? 0) > 0.12) return 'action';
    if (input.isAirborne) {
      return (input.velY ?? 0) >= -0.45 ? 'jump' : 'fall';
    }
    if (input.isCrouching) {
      return input.speedRatio > 0.06 ? 'crouch_walk' : 'crouch';
    }
    if (input.speedRatio > 0.06) {
      return input.isRunning || input.speedRatio >= 0.88 ? 'run' : 'walk';
    }
    return 'idle';
  }

  /**
   * Advances the state machine by dt seconds, solves exact 2-bone arm IK + pitch + crouch kinematics,
   * and updates the active backend (AnimationMixer, Skeletal Bones, or GPU vertex-shader uniforms).
   */
  public update(input: CharacterAnimInput): CharacterAnimPoseResult {
    const dt = Math.max(0.0001, Math.min(input.dt || 0.016, 0.1));
    const nextState = this.resolveState(input);
    this.currentState = nextState;

    const clampedSpeed = nextState === 'death' ? 0 : THREE.MathUtils.clamp(input.speedRatio, 0, 1.3);
    const targetAir = input.isAirborne && nextState !== 'death' ? 1 : 0;
    const targetAirVelY =
      input.isAirborne && nextState !== 'death'
        ? THREE.MathUtils.clamp((input.velY ?? 0) / 7.0, -1, 1)
        : 0;
    const targetCrouch = input.isCrouching && !input.isAirborne && nextState !== 'death' ? 1 : 0;
    const targetRun =
      !input.isAirborne &&
      !input.isCrouching &&
      nextState !== 'death' &&
      (input.isRunning || clampedSpeed >= 0.88 || nextState === 'run')
        ? THREE.MathUtils.clamp((clampedSpeed - 0.55) / 0.45, 0.35, 1)
        : 0;
    const targetAction = nextState === 'death' ? 0 : THREE.MathUtils.clamp(input.actionPulse ?? 0, 0, 1);
    const targetDamage = THREE.MathUtils.clamp(input.damagePulse ?? 0, 0, 1);
    const targetRelaxArm = input.isAirborne || nextState === 'death' ? 0.15 : 1.0;
    const targetPitch = nextState === 'death' ? 0 : THREE.MathUtils.clamp(input.aimPitch ?? 0, -1.12, 1.12);
    const category: CharacterWeaponCategory = input.weaponCategory ?? 'rifle';
    const targetWepPose = category === 'unarmed' ? 0 : 1;

    if (nextState === 'death' || input.isDead) {
      this.smoothDeathProgress = Math.min(1, this.smoothDeathProgress + dt / 0.26);
      if (typeof input.deathDir === 'number' && Math.abs(input.deathDir) > 0.01) {
        this.smoothDeathDir = Math.sign(input.deathDir);
      }
    } else {
      this.smoothDeathProgress = 0;
    }

    // Counter-strafe braking/reversal detection for crisp stop-to-shoot upright snap
    const reversedStrafe =
      Math.abs(this.prevInputMoveX) > 0.28 &&
      Math.abs(input.localMoveX) > 0.28 &&
      input.localMoveX * this.prevInputMoveX < -0.05;
    const hardStop = this.prevInputSpeedRatio > 0.32 && clampedSpeed < 0.08;
    if (input.isCounterStrafe || reversedStrafe || hardStop) {
      this.smoothCounterStrafe = 1.0;
    } else {
      this.smoothCounterStrafe = THREE.MathUtils.damp(this.smoothCounterStrafe, 0, 14, dt);
    }
    this.prevInputMoveX = input.localMoveX;
    this.prevInputSpeedRatio = clampedSpeed;

    // Exact smoothstep transition between standing and crouching (zero snap, zero scale distortion)
    const crouchStep = dt / CROUCH_TRANSITION_SEC;
    if (targetCrouch > this.crouchLinear) {
      this.crouchLinear = Math.min(1, this.crouchLinear + crouchStep);
    } else if (targetCrouch < this.crouchLinear) {
      this.crouchLinear = Math.max(0, this.crouchLinear - crouchStep);
    }
    this.smoothCrouchWeight =
      this.crouchLinear * this.crouchLinear * (3 - 2 * this.crouchLinear);

    // Asymmetric counter-strafe stride damping: ultra-crisp stop decay (28), responsive launch (13)
    const ampRate = clampedSpeed < this.smoothAmp ? 28 : 13;
    this.smoothAmp = THREE.MathUtils.damp(this.smoothAmp, clampedSpeed, ampRate, dt);
    if (clampedSpeed > 0.04) {
      this.smoothMoveX = THREE.MathUtils.damp(this.smoothMoveX, input.localMoveX, 15, dt);
      this.smoothMoveZ = THREE.MathUtils.damp(this.smoothMoveZ, input.localMoveZ, 15, dt);
    } else {
      this.smoothMoveX = THREE.MathUtils.damp(this.smoothMoveX, 0, 22, dt);
      this.smoothMoveZ = THREE.MathUtils.damp(this.smoothMoveZ, -1, 18, dt);
    }

    this.smoothRelaxArm = THREE.MathUtils.damp(this.smoothRelaxArm, targetRelaxArm, 10, dt);
    this.smoothRunWeight = THREE.MathUtils.damp(
      this.smoothRunWeight,
      targetRun,
      targetRun < this.smoothRunWeight ? 22 : 11,
      dt
    );
    this.smoothAimPitch = THREE.MathUtils.damp(this.smoothAimPitch, targetPitch, 18, dt);
    this.smoothWeaponPoseWeight = THREE.MathUtils.damp(this.smoothWeaponPoseWeight, targetWepPose, 14, dt);
    this.smoothAirWeight = THREE.MathUtils.damp(this.smoothAirWeight, targetAir, 11, dt);
    this.smoothAirVelY = THREE.MathUtils.damp(this.smoothAirVelY, targetAirVelY, 10, dt);
    this.smoothActionWeight = THREE.MathUtils.damp(
      this.smoothActionWeight,
      targetAction,
      targetAction > this.smoothActionWeight ? 26 : 11,
      dt
    );
    if (targetAction > 0.05 && input.actionKind) {
      const kindIdx = input.actionKind === 'ability' ? 1 : input.actionKind === 'inspect' ? 2 : 0;
      this.smoothActionKind = THREE.MathUtils.damp(this.smoothActionKind, kindIdx, 18, dt);
    }
    this.smoothDamageWeight = THREE.MathUtils.damp(
      this.smoothDamageWeight,
      targetDamage,
      targetDamage > this.smoothDamageWeight ? 38 : 13,
      dt
    );
    if (typeof input.damageDir === 'number' && Math.abs(input.damageDir) > 0.01) {
      this.smoothDamageDir = THREE.MathUtils.damp(this.smoothDamageDir, Math.sign(input.damageDir), 16, dt);
    }
    this.smoothBreath = Math.sin(input.idleTime * 2.15);
    const hasAimableWeapon =
      category === 'rifle' ||
      category === 'sniper' ||
      category === 'smg' ||
      category === 'shotgun' ||
      category === 'heavy';
    const targetAds =
      category === 'unarmed' || category === 'knife' || nextState === 'death'
        ? 0
        : input.isAiming
          ? 1.0
          : hasAimableWeapon && !input.isAirborne && clampedSpeed < 0.72
            ? 0.45
            : 0.15;
    this.smoothAdsWeight = THREE.MathUtils.damp(this.smoothAdsWeight, targetAds, 12, dt);

    // Smoothly blend weapon stance parameters when switching weapon categories
    const spec =
      category !== 'unarmed' ? WEAPON_STANCE_SPECS[category] : WEAPON_STANCE_SPECS.rifle;
    const stanceAlpha = 1 - Math.exp(-16 * dt);
    this.curRightHandLocal.lerp(
      _tmpOffset.set(spec.rightHandOffset[0], spec.rightHandOffset[1], spec.rightHandOffset[2]),
      stanceAlpha
    );
    this.curLeftTargetLocal.lerp(
      _tmpOffset.set(spec.leftSupportLocal[0], spec.leftSupportLocal[1], spec.leftSupportLocal[2]),
      stanceAlpha
    );
    this.curLeftGuardChest.lerp(
      _tmpOffset.set(spec.leftGuardChestOffset[0], spec.leftGuardChestOffset[1], spec.leftGuardChestOffset[2]),
      stanceAlpha
    );
    this.curLeftTrackWeight = THREE.MathUtils.damp(
      this.curLeftTrackWeight,
      spec.leftTracksWeapon ? 1.0 : 0.0,
      16,
      dt
    );
    this.curWeaponYaw = THREE.MathUtils.damp(this.curWeaponYaw, spec.weaponYaw, 16, dt);
    this.curWeaponRoll = THREE.MathUtils.damp(this.curWeaponRoll, spec.weaponRoll, 16, dt);
    this.curTorsoStanceYaw = THREE.MathUtils.damp(
      this.curTorsoStanceYaw,
      category === 'unarmed' ? 0 : spec.torsoStanceYaw,
      14,
      dt
    );
    this.curPoleR.lerp(
      _tmpOffset.set(spec.rightElbowPole[0], spec.rightElbowPole[1], spec.rightElbowPole[2]),
      stanceAlpha
    );
    this.curPoleL.lerp(
      _tmpOffset.set(spec.leftElbowPole[0], spec.leftElbowPole[1], spec.leftElbowPole[2]),
      stanceAlpha
    );

    // =========================================================================
    // Solve Exact Upper-Body, Aim Pitch, Crouch Drop, Hit Flinch & Death Collapse Kinematics
    // =========================================================================
    const deathEased = 1 - Math.pow(1 - this.smoothDeathProgress, 2.5);
    const grounded = 1 - this.smoothAirWeight;
    const groundedAmp = this.smoothAmp * grounded * (1 - deathEased);
    const crouch = this.smoothCrouchWeight * grounded * (1 - deathEased);
    const stand = 1 - crouch;
    let hipDropY = CROUCH_HIP_DROP_M * crouch;

    const s = Math.sin(input.walkPhase);
    const c = Math.cos(input.walkPhase);
    const fwdSign = this.smoothMoveZ <= 0.15 ? 1 : -1;
    const isShootAct = this.smoothActionKind < 0.5 ? 1 : 0;
    const isAbilityAct = this.smoothActionKind >= 0.5 && this.smoothActionKind < 1.5 ? 1 : 0;

    // Articulated leg angles (pronounced stride, dynamic knee lift & athletic stance flex)
    const standStride = (0.58 + 0.36 * this.smoothRunWeight) * groundedAmp * stand;
    const crouchStride = 0.38 * groundedAmp * crouch;
    let thighAngleL =
      CROUCH_THIGH_BEND_RAD * crouch +
      s * (standStride + crouchStride) * fwdSign +
      0.56 * this.smoothAirWeight;
    let thighAngleR =
      CROUCH_THIGH_BEND_RAD * crouch -
      s * (standStride + crouchStride) * fwdSign +
      0.38 * this.smoothAirWeight;
    const strideKneeL =
      Math.max(0, c * fwdSign) * (0.64 + 0.42 * this.smoothRunWeight) * groundedAmp * stand +
      0.11 * groundedAmp * stand;
    const strideKneeR =
      Math.max(0, -c * fwdSign) * (0.64 + 0.42 * this.smoothRunWeight) * groundedAmp * stand +
      0.11 * groundedAmp * stand;
    const crouchWalkKneeL = Math.max(0, c * fwdSign) * 0.25 * groundedAmp * crouch;
    const crouchWalkKneeR = Math.max(0, -c * fwdSign) * 0.25 * groundedAmp * crouch;
    let kneeAngleL =
      -(CROUCH_SHIN_BEND_RAD * crouch + strideKneeL + crouchWalkKneeL + 0.82 * this.smoothAirWeight);
    let kneeAngleR =
      -(CROUCH_SHIN_BEND_RAD * crouch + strideKneeR + crouchWalkKneeR + 0.58 * this.smoothAirWeight);

    // Distinct pelvis vertical bob + breathing + damage drop + death knee-buckle collapse
    const bobY =
      ((Math.abs(c) - 0.42) *
        (stand * (0.072 + 0.056 * this.smoothRunWeight) + crouch * 0.024) *
        groundedAmp +
        this.smoothBreath * 0.01 * (1 - groundedAmp * 0.4) -
        this.smoothDamageWeight * 0.048) *
      (1 - deathEased);
    const swayX = s * (stand * 0.036 + crouch * 0.02) * groundedAmp;

    if (deathEased > 0.001) {
      thighAngleL = THREE.MathUtils.lerp(thighAngleL, 1.04, deathEased);
      thighAngleR = THREE.MathUtils.lerp(thighAngleR, 0.68, deathEased);
      kneeAngleL = THREE.MathUtils.lerp(kneeAngleL, -1.95, deathEased);
      kneeAngleR = THREE.MathUtils.lerp(kneeAngleR, -1.60, deathEased);
      hipDropY = THREE.MathUtils.lerp(hipDropY, 0.68, deathEased);
    }

    // Spine pivot in character space
    _spinePivot.set(swayX, 1.08 - hipDropY + bobY, -0.025 * crouch);

    // Aim pitch + unmistakable sprint forward lean + counter-strafe upright snap + hit-flinch knockback + death slump
    let spinePitchX =
      this.smoothAimPitch * 0.55 +
      this.smoothMoveZ * (0.095 + 0.145 * this.smoothRunWeight) * groundedAmp * stand +
      this.smoothActionWeight * isShootAct * 0.065 +
      this.smoothDamageWeight * 0.38 +
      deathEased * 0.56;
    const chestTwistY =
      (this.curTorsoStanceYaw * this.smoothWeaponPoseWeight +
        s * (0.105 + 0.065 * this.smoothRunWeight) * groundedAmp * stand +
        this.smoothDamageWeight * 0.36 * this.smoothDamageDir +
        this.smoothActionWeight * (isShootAct * 0.09 - isAbilityAct * 0.25)) *
      (1 - deathEased * 0.5);
    let spineLeanRoll =
      -this.smoothMoveX *
        (0.168 + 0.072 * this.smoothRunWeight) *
        groundedAmp *
        stand *
        (1 - this.smoothCounterStrafe * 0.72) +
      this.smoothDamageWeight * 0.28 * this.smoothDamageDir +
      deathEased * 0.40 * this.smoothDeathDir;

    // Clamp extreme combined pitch safely
    spinePitchX = THREE.MathUtils.clamp(spinePitchX, -0.85, 0.95);

    // Shoulder positions rotated by spinePitchX + chestTwistY around _spinePivot
    _boneEuler.set(spinePitchX * 0.75, chestTwistY * 0.7, spineLeanRoll, 'YXZ');
    _pitchQuat.setFromEuler(_boneEuler);

    this.outRShoulder
      .set(0.178, 0.32, 0.015)
      .applyQuaternion(_pitchQuat)
      .add(_spinePivot);
    this.outLShoulder
      .set(-0.178, 0.32, 0.015)
      .applyQuaternion(_pitchQuat)
      .add(_spinePivot);

    // Weapon & RightHand orientation follows FULL real-time aimPitch + tactile recoil + counter-strafe cant
    const recoilPitch =
      this.smoothActionWeight * isShootAct * 0.22 +
      this.smoothDamageWeight * 0.30 +
      this.smoothBreath * 0.014 -
      deathEased * 0.62;
    const weaponPitch = THREE.MathUtils.clamp(this.smoothAimPitch + recoilPitch, -1.25, 1.25);
    const weaponYaw =
      this.curWeaponYaw +
      s * (0.062 + 0.04 * this.smoothRunWeight) * groundedAmp * stand +
      this.smoothDamageWeight * 0.26 * this.smoothDamageDir;
    const weaponRoll =
      this.curWeaponRoll -
      this.smoothMoveX * 0.105 * groundedAmp * (1 - this.smoothCounterStrafe * 0.7) -
      this.smoothAirWeight * 0.08 +
      deathEased * 0.52 * this.smoothDeathDir;

    _weaponEuler.set(weaponPitch, weaponYaw, weaponRoll, 'YXZ');
    _weaponAimQuat.setFromEuler(_weaponEuler);
    this.outRightHandQuat.copy(_weaponAimQuat);

    // RightHand target in character space: chest pivot (0, 1.24 - hipDropY + bobY, 0) + aimPitch-rotated grip offset!
    const chestCenterY = 1.24 - hipDropY + bobY;
    _tmpTargetR.copy(this.curRightHandLocal);
    _tmpTargetR.x += s * (0.016 + 0.012 * this.smoothRunWeight) * groundedAmp * stand;
    _tmpTargetR.y += this.smoothActionWeight * isShootAct * 0.032 + this.smoothAirWeight * 0.035;
    _tmpTargetR.z +=
      this.smoothActionWeight * isShootAct * 0.085 +
      this.smoothDamageWeight * 0.08 -
      0.02 * crouch;

    // Rotate right-hand grip around shoulder-level pitch pivot so aiming UP/DOWN & firing recoil look crisp
    _boneEuler.set(weaponPitch, chestTwistY * 0.45, 0, 'YXZ');
    _pitchQuat.setFromEuler(_boneEuler);
    _tmpTargetR.applyQuaternion(_pitchQuat);
    _tmpTargetR.x += swayX + deathEased * 0.12 * this.smoothDeathDir;
    _tmpTargetR.y += chestCenterY - deathEased * 0.32;
    _tmpTargetR.z += deathEased * 0.14;

    // Solve Right Arm 2-Bone IK (shoulder -> elbow -> rightHand)
    const upperArmLen = 0.285;
    const lowerArmLen = 0.275;
    _tmpPoleR.copy(this.curPoleR).applyQuaternion(_pitchQuat).normalize();
    solveTwoBoneArmIK(
      this.outRShoulder,
      _tmpTargetR,
      _tmpPoleR,
      upperArmLen,
      lowerArmLen,
      this.outRElbow,
      this.outRHand
    );

    // LeftHand target locked to foregrip/handguard (or melee/ability guard), dropping naturally on elimination
    _tmpOffset.copy(this.curLeftTargetLocal).applyQuaternion(_weaponAimQuat).add(this.outRHand);
    _tmpTargetL.copy(this.curLeftGuardChest).applyQuaternion(_pitchQuat);
    _tmpTargetL.x += swayX;
    _tmpTargetL.y += chestCenterY;

    _tmpTargetL.lerp(_tmpOffset, this.curLeftTrackWeight * (1 - deathEased));
    if (deathEased > 0.001) {
      _tmpTargetL.y -= deathEased * 0.36;
      _tmpTargetL.x -= deathEased * 0.14 * this.smoothDeathDir;
    }

    // Ability cast: thrust left hand forward & up during ability activation
    if (this.smoothActionWeight > 0.01 && isAbilityAct > 0.5 && deathEased < 0.1) {
      const castBlend = this.smoothActionWeight;
      _tmpTargetL.z -= 0.16 * castBlend;
      _tmpTargetL.y += 0.11 * castBlend;
      _tmpTargetL.x -= 0.06 * castBlend;
    }

    _tmpPoleL.copy(this.curPoleL).applyQuaternion(_pitchQuat).normalize();
    solveTwoBoneArmIK(
      this.outLShoulder,
      _tmpTargetL,
      _tmpPoleL,
      upperArmLen,
      lowerArmLen,
      this.outLElbow,
      this.outLHand
    );

    // Compute exact posture-synced head & torso hitbox centers matching GPU vertex shader / bones / articulated rig
    const leanZCoef = THREE.MathUtils.lerp(0.12, 0.25, this.smoothRunWeight);
    const leanXCoef = THREE.MathUtils.lerp(0.145, 0.205, this.smoothRunWeight);
    const standGait = groundedAmp * stand;
    const headAboveHip = 0.70;
    const torsoAboveHip = 0.29;
    const headLeanX = this.smoothMoveX * leanXCoef * standGait * headAboveHip;
    const headLeanZ = this.smoothMoveZ * leanZCoef * standGait * headAboveHip;
    const torsoLeanX = this.smoothMoveX * leanXCoef * standGait * torsoAboveHip;
    const torsoLeanZ = this.smoothMoveZ * leanZCoef * standGait * torsoAboveHip;
    const headTiltZ =
      -0.095 * this.smoothAdsWeight * this.smoothWeaponPoseWeight +
      this.smoothDamageWeight * 0.18 * this.smoothDamageDir +
      deathEased * 0.26 * this.smoothDeathDir;
    const adsHeadShiftX = 0.018 * this.smoothAdsWeight * this.smoothWeaponPoseWeight;
    const adsHeadShiftY = -0.008 * this.smoothAdsWeight * this.smoothWeaponPoseWeight;
    const adsHeadShiftZ = -0.022 * this.smoothAdsWeight * this.smoothWeaponPoseWeight;
    const headPitchDy = (Math.cos(this.smoothAimPitch * 0.72) - 1) * 0.48;
    const headPitchDz = Math.sin(this.smoothAimPitch * 0.72) * 0.14;
    const headFlinchZ = this.smoothDamageWeight * 0.16;
    const crouchHeadHunchZ = -0.04 * crouch * headAboveHip;

    this.outHeadCenterLocal.set(
      swayX + headLeanX + adsHeadShiftX + deathEased * 0.08 * this.smoothDeathDir,
      1.56 - hipDropY + bobY + headPitchDy + adsHeadShiftY - deathEased * 0.06,
      headPitchDz + crouchHeadHunchZ + headLeanZ + headFlinchZ + adsHeadShiftZ + deathEased * 0.12
    );
    this.outTorsoCenterLocal.set(
      swayX + torsoLeanX,
      1.15 - hipDropY + bobY,
      -0.025 * crouch + torsoLeanZ + this.smoothDamageWeight * 0.08 + deathEased * 0.06
    );

    // Push smooth weights & exact IK joints into GPU vertex-shader uniforms (Tier 3)
    this.uniforms.uRpWalkPhase.value = input.walkPhase;
    this.uniforms.uRpWalkAmp.value = this.smoothAmp * (1 - deathEased);
    this.uniforms.uRpMoveX.value = this.smoothMoveX;
    this.uniforms.uRpMoveZ.value = this.smoothMoveZ;
    this.uniforms.uRpIdleTime.value = input.idleTime;
    this.uniforms.uRpRelaxArm.value = this.smoothRelaxArm;
    this.uniforms.uRpRunWeight.value = this.smoothRunWeight;
    this.uniforms.uRpCrouchWeight.value = crouch;
    this.uniforms.uRpAimPitch.value = this.smoothAimPitch;
    this.uniforms.uRpWeaponPoseWeight.value = this.smoothWeaponPoseWeight * (1 - deathEased);
    this.uniforms.uRpRShoulder.value.copy(this.outRShoulder);
    this.uniforms.uRpRElbow.value.copy(this.outRElbow);
    this.uniforms.uRpRHand.value.copy(this.outRHand);
    this.uniforms.uRpLShoulder.value.copy(this.outLShoulder);
    this.uniforms.uRpLElbow.value.copy(this.outLElbow);
    this.uniforms.uRpLHand.value.copy(this.outLHand);
    this.uniforms.uRpAirWeight.value = this.smoothAirWeight;
    this.uniforms.uRpAirVelY.value = this.smoothAirVelY;
    this.uniforms.uRpActionWeight.value = this.smoothActionWeight;
    this.uniforms.uRpActionKind.value = this.smoothActionKind;
    this.uniforms.uRpDamageWeight.value = Math.max(this.smoothDamageWeight, deathEased * 0.65);
    this.uniforms.uRpDamageDir.value = this.smoothDamageDir;
    this.uniforms.uRpAdsWeight.value = this.smoothAdsWeight;

    // Tier 1: Update embedded AnimationMixer with smooth crossfade + hybrid bone supplements for missing states & aimPitch
    if (this.mixer) {
      this.updateEmbeddedClips(nextState, dt);
      this.applyHybridBoneSupplements(
        crouch,
        thighAngleL,
        thighAngleR,
        kneeAngleL,
        kneeAngleR,
        spinePitchX,
        chestTwistY,
        deathEased
      );
    }

    // Tier 2: Update procedural humanoid skeletal bones with exact crouch + pitch + weapon stance + death collapse
    if (this.hasProceduralBones) {
      this.updateProceduralBones(
        input,
        dt,
        crouch,
        thighAngleL,
        thighAngleR,
        kneeAngleL,
        kneeAngleR,
        spinePitchX,
        chestTwistY,
        category
      );
    }

    return {
      state: nextState,
      smoothAmp: this.smoothAmp,
      smoothRunWeight: this.smoothRunWeight,
      smoothCrouchWeight: crouch,
      smoothAimPitch: this.smoothAimPitch,
      smoothAirWeight: this.smoothAirWeight,
      smoothActionWeight: this.smoothActionWeight,
      smoothDamageWeight: this.smoothDamageWeight,
      smoothMoveX: this.smoothMoveX,
      smoothMoveZ: this.smoothMoveZ,
      smoothAdsWeight: this.smoothAdsWeight,
      breath: this.smoothBreath,
      hipDropY,
      weaponPoseWeight: this.smoothWeaponPoseWeight,
      rightShoulder: this.outRShoulder,
      rightElbow: this.outRElbow,
      rightHand: this.outRHand,
      leftShoulder: this.outLShoulder,
      leftElbow: this.outLElbow,
      leftHand: this.outLHand,
      rightHandQuat: this.outRightHandQuat,
      thighAngleL,
      thighAngleR,
      kneeAngleL,
      kneeAngleR,
      spinePitchX,
      chestTwistY,
      spineLeanRoll,
      headCenterLocal: this.outHeadCenterLocal,
      headTiltZ,
      torsoCenterLocal: this.outTorsoCenterLocal,
      hipBobY: bobY,
      counterStrafeSnap: this.smoothCounterStrafe,
      deathProgress: deathEased,
      deathDir: this.smoothDeathDir,
    };
  }

  private updateEmbeddedClips(targetState: CharacterAnimState, dt: number): void {
    if (!this.mixer) return;
    const desired =
      this.clipActions[targetState] ??
      (targetState === 'crouch_walk' ? this.clipActions.crouch ?? this.clipActions.walk : undefined) ??
      (targetState === 'crouch' ? this.clipActions.idle : undefined) ??
      (targetState === 'run' ? this.clipActions.walk : undefined) ??
      (targetState === 'fall' ? this.clipActions.jump : undefined) ??
      (targetState === 'death' ? this.clipActions.damage ?? this.clipActions.idle : undefined) ??
      this.clipActions.idle ??
      this.activeAction;

    if (desired && desired !== this.activeAction) {
      const fadeTime =
        targetState === 'death'
          ? 0.12
          : targetState === 'damage' || targetState === 'action'
            ? 0.10
            : targetState === 'crouch' || targetState === 'crouch_walk'
              ? CROUCH_TRANSITION_SEC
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

    for (const key of Object.keys(this.bones) as HumanoidBoneSlot[]) {
      const entry = this.bones[key];
      if (entry) {
        entry.bone.position.copy(entry.restPos);
        entry.bone.quaternion.copy(entry.restQuat);
      }
    }

    this.mixer.update(dt);
  }

  private updateProceduralBones(
    input: CharacterAnimInput,
    dt: number,
    crouch: number,
    thighAngleL: number,
    thighAngleR: number,
    kneeAngleL: number,
    kneeAngleR: number,
    spinePitchX: number,
    chestTwistY: number,
    category: CharacterWeaponCategory
  ): void {
    const slerpAlpha = 1 - Math.exp(-14 * dt);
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

    // Hips: pure Y-translation drop (-0.42m * crouch) + stride bob (ZERO scale.y!)
    if (this.bones.hips) {
      const targetHipY =
        this.bones.hips.restPos.y -
        CROUCH_HIP_DROP_M * crouch * this.hipScaleFactor +
        (Math.abs(c) - 0.45) * (0.04 + 0.035 * run) * groundedAmp * (1 - crouch * 0.6) * this.hipScaleFactor +
        breath * 0.008 * (1 - groundedAmp * 0.5) * this.hipScaleFactor;
      this.bones.hips.bone.position.y = THREE.MathUtils.damp(
        this.bones.hips.bone.position.y,
        targetHipY,
        18,
        dt
      );
      applyBoneDelta('hips', 0, s * 0.06 * groundedAmp, s * 0.025 * groundedAmp);
    }

    // Spine, Chest & Head: real-time aimPitch + recoil + breathing + subtle ADS cheek-weld head tilt
    const actPitch = act * (this.smoothActionKind < 0.5 ? 0.09 : -0.07);
    const adsHeadTiltZ = -0.095 * this.smoothAdsWeight * this.smoothWeaponPoseWeight;
    applyBoneDelta('spine', spinePitchX * 0.48 + breath * 0.018, chestTwistY * 0.5, 0);
    applyBoneDelta('chest', spinePitchX * 0.52 + actPitch + breath * 0.022, chestTwistY * 0.5, 0);
    applyBoneDelta(
      'head',
      this.smoothAimPitch * 0.35 + dmg * 0.16,
      -chestTwistY * 0.35,
      adsHeadTiltZ + Math.sin(input.idleTime * 0.9) * 0.015
    );

    // Arms: weapon-category-specific VALORANT hold vs unarmed relaxed pose
    if (category === 'unarmed') {
      const relaxZ = 0.56 * this.smoothRelaxArm - 0.34 * air - 0.14 * dmg;
      const armSwing = s * (0.34 + 0.26 * run) * groundedAmp;
      applyBoneDelta('leftUpperArm', -armSwing + air * -0.18, 0, relaxZ + breath * 0.025);
      applyBoneDelta('rightUpperArm', armSwing + air * -0.18, 0, -relaxZ - breath * 0.025);
      const elbowFlex = 0.24 * this.smoothRelaxArm + 0.36 * run * groundedAmp + 0.22 * air;
      applyBoneDelta('leftLowerArm', -elbowFlex, 0, 0);
      applyBoneDelta('rightLowerArm', -elbowFlex, 0, 0);
    } else {
      const pitchShare = this.smoothAimPitch * 0.45;
      const shootKickR = act * (this.smoothActionKind < 0.5 ? 0.18 : 0);
      const abilityThrustL = act * (this.smoothActionKind >= 0.5 && this.smoothActionKind < 1.5 ? 0.45 : 0);
      if (category === 'pistol') {
        applyBoneDelta('rightUpperArm', 1.25 + pitchShare + shootKickR, -0.26, -0.35);
        applyBoneDelta('rightLowerArm', 0.28, -0.18, 0);
        applyBoneDelta('leftUpperArm', 1.22 + pitchShare + abilityThrustL, 0.32, 0.35);
        applyBoneDelta('leftLowerArm', 0.30, 0.22, 0);
      } else if (category === 'knife') {
        applyBoneDelta('rightUpperArm', 0.72 + pitchShare + shootKickR, -0.12, -0.38);
        applyBoneDelta('rightLowerArm', 0.78, -0.22, 0);
        applyBoneDelta('leftUpperArm', 0.48 + abilityThrustL, 0.18, 0.42);
        applyBoneDelta('leftLowerArm', 0.85, 0.25, 0);
      } else if (category === 'sniper') {
        applyBoneDelta('rightUpperArm', 0.96 + pitchShare + shootKickR, -0.18, -0.32);
        applyBoneDelta('rightLowerArm', 0.92, -0.35, 0);
        applyBoneDelta('leftUpperArm', 1.18 + pitchShare + abilityThrustL, 0.48, 0.26);
        applyBoneDelta('leftLowerArm', 0.56, 0.35, 0);
      } else {
        // Rifle / SMG / Shotgun / Heavy
        applyBoneDelta('rightUpperArm', 0.92 + pitchShare + shootKickR, -0.18, -0.34);
        applyBoneDelta('rightLowerArm', 0.88, -0.32, 0);
        applyBoneDelta('leftUpperArm', 1.08 + pitchShare + abilityThrustL, 0.44, 0.28);
        applyBoneDelta('leftLowerArm', 0.68, 0.32, 0);
      }
    }

    // Legs: exact crouch knee fold (thigh forward +1.15 rad, shin backward -2.05 rad, foot level on ground)
    applyBoneDelta('leftUpperLeg', thighAngleL, 0, 0);
    applyBoneDelta('rightUpperLeg', thighAngleR, 0, 0);
    applyBoneDelta('leftLowerLeg', kneeAngleL, 0, 0);
    applyBoneDelta('rightLowerLeg', kneeAngleR, 0, 0);
    // Keep feet planted flat on Y=0 during crouch
    applyBoneDelta('leftFoot', -(thighAngleL + kneeAngleL) * crouch, 0, 0);
    applyBoneDelta('rightFoot', -(thighAngleR + kneeAngleR) * crouch, 0, 0);
  }

  /**
   * When an embedded-clip GLB is playing via THREE.AnimationMixer, layers real-time aimPitch onto
   * Spine/Chest/Head bones and automatically supplements Crouch / Shoot / Death bone kinematics
   * whenever the GLB lacks dedicated clips for those states.
   */
  private applyHybridBoneSupplements(
    crouch: number,
    thighAngleL: number,
    thighAngleR: number,
    kneeAngleL: number,
    kneeAngleR: number,
    spinePitchX: number,
    chestTwistY: number,
    deathEased: number
  ): void {
    const hasCrouchClip =
      this.exactClipStates.has('crouch') || this.exactClipStates.has('crouch_walk');
    const hasActionClip = this.exactClipStates.has('action');
    const hasDeathClip = this.exactClipStates.has('death');

    const multiplyAdditiveEuler = (slot: HumanoidBoneSlot, rx: number, ry: number, rz: number) => {
      const entry = this.bones[slot];
      if (!entry) return;
      _boneEuler.set(rx, ry, rz, 'XYZ');
      _boneDeltaQuat.setFromEuler(_boneEuler);
      entry.bone.quaternion.multiply(_boneDeltaQuat);
    };

    // Real-time aimPitch + recoil/damage flinch on upper torso & head
    const actKick = !hasActionClip ? this.smoothActionWeight * 0.12 : 0;
    const dmgKick = this.smoothDamageWeight * 0.16;
    if (
      Math.abs(this.smoothAimPitch) > 0.005 ||
      actKick > 0.005 ||
      dmgKick > 0.005 ||
      (!hasDeathClip && deathEased > 0.01)
    ) {
      const deathPitch = !hasDeathClip ? deathEased * 0.45 : 0;
      multiplyAdditiveEuler('spine', spinePitchX * 0.25 + deathPitch * 0.4, chestTwistY * 0.2, 0);
      multiplyAdditiveEuler('chest', spinePitchX * 0.30 + actKick + deathPitch * 0.5, chestTwistY * 0.2, 0);
      multiplyAdditiveEuler(
        'head',
        this.smoothAimPitch * 0.38 + dmgKick,
        0,
        -0.08 * this.smoothAdsWeight * this.smoothWeaponPoseWeight
      );
    }

    // Supplement articulated crouch if GLB has no dedicated crouch clip
    if (!hasCrouchClip && crouch > 0.005) {
      if (this.bones.hips) {
        this.bones.hips.bone.position.y -=
          CROUCH_HIP_DROP_M * crouch * this.hipScaleFactor;
      }
      multiplyAdditiveEuler('leftUpperLeg', thighAngleL * crouch, 0, 0);
      multiplyAdditiveEuler('rightUpperLeg', thighAngleR * crouch, 0, 0);
      multiplyAdditiveEuler('leftLowerLeg', kneeAngleL * crouch, 0, 0);
      multiplyAdditiveEuler('rightLowerLeg', kneeAngleR * crouch, 0, 0);
      multiplyAdditiveEuler('leftFoot', -(thighAngleL + kneeAngleL) * crouch, 0, 0);
      multiplyAdditiveEuler('rightFoot', -(thighAngleR + kneeAngleR) * crouch, 0, 0);
    }
  }

  public disposeMixer(): void {
    if (this.mixer) {
      this.mixer.stopAllAction();
      this.mixer = null;
    }
    this.clipActions = {};
    this.exactClipStates.clear();
    this.availableClipStates = [];
    this.hasSkinnedMeshFlag = false;
    this.activeAction = null;
    this.activeActionState = null;
  }

  public dispose(): void {
    this.disposeMixer();
    this.bones = {};
    this.hasProceduralBones = false;
  }
}
