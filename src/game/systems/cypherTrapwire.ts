import * as THREE from 'three';
import { tagDeployableId } from '../abilityModels';

export const TRAPWIRE_SPEC = {
  abilityId: 'cypher_c',
  key: 'C' as const,
  creditCost: 200,
  maxCharges: 2,
  initialCharges: 0,
  hp: 20,
  equipTimeSec: 0.8,
  unequipTimeSec: 0.7,
  maxPlaceRangeMeters: 20.0,
  maxWireLengthMeters: 15.0,
  minWireLengthMeters: 0.35,
  deployArmSec: 1.5,
  recallDurationSec: 0.5,
  recallCooldownSec: 0.0,
  enemyDetectRadiusMeters: 3.0,
  contactSlowRatio: 0.5,
  contactSlowDurationSec: 1.25,
  windupSec: 0.7,
  escapeInstantZapMeters: 4.0,
  zapDamage: 5,
  zapDebuffDurationSec: 1.0,
  rearmDurationSec: 2.0,
  recallMaxRangeMeters: 18.0,
} as const;

export type TrapwireState =
  | 'DEPLOYING'
  | 'IDLE'
  | 'TRIGGERED'
  | 'ZAPPED'
  | 'REARMING'
  | 'DESTROYED';

export interface StaticSurfaceHit {
  dist: number;
  point: THREE.Vector3;
  normal: THREE.Vector3;
}

export type StaticSurfaceRaycastFn = (
  origin: THREE.Vector3,
  dir: THREE.Vector3,
  maxRange: number
) => StaticSurfaceHit | null;

export interface TrapwirePlacementResult {
  valid: boolean;
  posA: THREE.Vector3;
  posB: THREE.Vector3;
  normal: THREE.Vector3 | null;
  length: number;
}

export interface TrapwireTargetCandidate {
  id: string;
  kind: 'actor' | 'mobile_skill';
  pos: THREE.Vector3;
  alive: boolean;
  /** Vertical height for bipedal actors (feet at pos.y, head at pos.y + height). Default 1.75m for actors, 0.7m for mobile skills. */
  height?: number;
  /** Horizontal collision radius. Default 0.42m. */
  radius?: number;
}

export interface TrapwireStateInstance {
  id: string;
  depId: string;
  ownerTeam: 'attackers' | 'defenders';
  ownerIsLocal: boolean;
  posA: THREE.Vector3;
  posB: THREE.Vector3;
  normalA: THREE.Vector3;
  hp: number;
  maxHp: number;
  state: TrapwireState;
  stateTimer: number;
  disabled: boolean;
  recallable: boolean;
  triggeredTargetId: string | null;
  triggeredTargetKind: 'actor' | 'mobile_skill' | null;
  triggerPoint: THREE.Vector3 | null;
  enemyProximityRevealed: boolean;
  humCooldown: number;
}

export interface TrapwireStepResult {
  events: Array<
    | { type: 'ARMED' }
    | {
        type: 'TRIGGERED';
        targetId: string;
        targetKind: 'actor' | 'mobile_skill';
        slowDurationSec: number;
        slowRatio: number;
      }
    | {
        type: 'ZAPPED';
        targetId: string;
        targetKind: 'actor' | 'mobile_skill';
        damage: number;
        debuffDurationSec: number;
        slowRatio: number;
      }
    | { type: 'REARMED' }
    | { type: 'DESTROYED'; clearDebuffsForTargetId: string | null }
    | { type: 'PROXIMITY_HUM' }
  >;
}

/**
 * Computes Trapwire placement per exact specification:
 * 1. Raycast up to 20m from eye along lookDir against STATIC map surfaces only (temporary walls excluded).
 * 2. From hit point, raycast along outward surface normal up to 15m for an opposite static surface.
 * 3. Valid iff opposite static surface exists within [0.35m, 15.0m].
 */
export function computeTrapwirePlacement(
  eye: THREE.Vector3,
  lookDir: THREE.Vector3,
  staticRaycast: StaticSurfaceRaycastFn
): TrapwirePlacementResult {
  const dir = lookDir.clone().normalize();
  const hitA = staticRaycast(eye, dir, TRAPWIRE_SPEC.maxPlaceRangeMeters);
  if (!hitA) {
    const fallbackA = eye.clone().addScaledVector(dir, 4.5);
    const side = new THREE.Vector3(-dir.z, 0, dir.x);
    if (side.lengthSq() < 1e-4) side.set(1, 0, 0);
    side.normalize();
    return {
      valid: false,
      posA: fallbackA,
      posB: fallbackA.clone().addScaledVector(side, 2.8),
      normal: null,
      length: 0,
    };
  }

  const normal = hitA.normal.clone().normalize();
  if (normal.dot(dir) > 0) {
    normal.negate();
  }

  // Probe opposite static surface along normal direction (max 15m)
  const probeOrigin = hitA.point.clone().addScaledVector(normal, 0.08);
  const hitB = staticRaycast(probeOrigin, normal, TRAPWIRE_SPEC.maxWireLengthMeters - 0.08);
  if (hitB) {
    const totalLen = hitA.point.distanceTo(hitB.point);
    if (
      totalLen >= TRAPWIRE_SPEC.minWireLengthMeters &&
      totalLen <= TRAPWIRE_SPEC.maxWireLengthMeters + 0.05
    ) {
      return {
        valid: true,
        posA: hitA.point.clone(),
        posB: hitB.point.clone(),
        normal,
        length: totalLen,
      };
    }
  }

  return {
    valid: false,
    posA: hitA.point.clone(),
    posB: hitA.point.clone().addScaledVector(normal, 2.8),
    normal,
    length: 0,
  };
}

/**
 * Returns closest point on 3D segment AB to point P and squared distance.
 */
export function closestPointOnSegment3D(
  p: THREE.Vector3,
  a: THREE.Vector3,
  b: THREE.Vector3,
  outClosest = new THREE.Vector3()
): { point: THREE.Vector3; dist: number } {
  const abX = b.x - a.x;
  const abY = b.y - a.y;
  const abZ = b.z - a.z;
  const abLenSq = abX * abX + abY * abY + abZ * abZ;
  if (abLenSq < 1e-8) {
    outClosest.copy(a);
    return { point: outClosest, dist: p.distanceTo(a) };
  }
  const apX = p.x - a.x;
  const apY = p.y - a.y;
  const apZ = p.z - a.z;
  const t = Math.max(0, Math.min(1, (apX * abX + apY * abY + apZ * abZ) / abLenSq));
  outClosest.set(a.x + abX * t, a.y + abY * t, a.z + abZ * t);
  return { point: outClosest, dist: p.distanceTo(outClosest) };
}

/**
 * Checks whether an enemy actor capsule or mobile skill sphere intersects wire segment AB.
 */
export function testTargetWireIntersection(
  target: TrapwireTargetCandidate,
  posA: THREE.Vector3,
  posB: THREE.Vector3
): { hit: boolean; contactPoint: THREE.Vector3; dist: number } {
  const radius = target.radius ?? (target.kind === 'actor' ? 0.45 : 0.48);
  const height = target.height ?? (target.kind === 'actor' ? 1.75 : 0.7);
  // Sample bottom, mid-torso, and upper-chest along target vertical axis to catch crouched, standing, or sloped wires
  let bestDist = Infinity;
  const bestPoint = new THREE.Vector3();
  const sample = new THREE.Vector3();
  const tmpClosest = new THREE.Vector3();
  const ySamples =
    target.kind === 'actor'
      ? [0.22, height * 0.5, Math.max(0.4, height - 0.18)]
      : [height * 0.5];

  for (let i = 0; i < ySamples.length; i++) {
    sample.set(target.pos.x, target.pos.y + ySamples[i], target.pos.z);
    const res = closestPointOnSegment3D(sample, posA, posB, tmpClosest);
    if (res.dist < bestDist) {
      bestDist = res.dist;
      bestPoint.copy(res.point);
    }
  }

  return {
    hit: bestDist <= radius,
    contactPoint: bestPoint,
    dist: bestDist,
  };
}

/**
 * Creates a fresh Trapwire state instance starting in DEPLOYING (1.5s arming).
 */
export function createTrapwireState(params: {
  id: string;
  depId: string;
  ownerTeam: 'attackers' | 'defenders';
  ownerIsLocal: boolean;
  posA: THREE.Vector3;
  posB: THREE.Vector3;
  normalA?: THREE.Vector3;
}): TrapwireStateInstance {
  const normalA = params.normalA
    ? params.normalA.clone().normalize()
    : params.posB.clone().sub(params.posA).normalize();
  return {
    id: params.id,
    depId: params.depId,
    ownerTeam: params.ownerTeam,
    ownerIsLocal: params.ownerIsLocal,
    posA: params.posA.clone(),
    posB: params.posB.clone(),
    normalA,
    hp: TRAPWIRE_SPEC.hp,
    maxHp: TRAPWIRE_SPEC.hp,
    state: 'DEPLOYING',
    stateTimer: TRAPWIRE_SPEC.deployArmSec,
    disabled: false,
    recallable: true,
    triggeredTargetId: null,
    triggeredTargetKind: null,
    triggerPoint: null,
    enemyProximityRevealed: false,
    humCooldown: 0,
  };
}

/**
 * Applies damage to a Trapwire (shared across both anchors).
 * Ignores friendly damage from the owner's team.
 */
export function applyDamageToTrapwire(
  wire: TrapwireStateInstance,
  damage: number,
  attackerTeam?: 'attackers' | 'defenders'
): { destroyed: boolean; clearDebuffsForTargetId: string | null } {
  if (wire.state === 'DESTROYED') {
    return { destroyed: false, clearDebuffsForTargetId: null };
  }
  if (attackerTeam && attackerTeam === wire.ownerTeam) {
    return { destroyed: false, clearDebuffsForTargetId: null };
  }
  wire.hp = Math.max(0, wire.hp - Math.max(0, damage));
  if (wire.hp <= 0) {
    const clearTarget = wire.state === 'TRIGGERED' ? wire.triggeredTargetId : null;
    wire.state = 'DESTROYED';
    wire.triggeredTargetId = null;
    wire.triggeredTargetKind = null;
    wire.triggerPoint = null;
    return { destroyed: true, clearDebuffsForTargetId: clearTarget };
  }
  return { destroyed: false, clearDebuffsForTargetId: null };
}

/**
 * Whether the Trapwire can currently be recalled with F (must be IDLE, recallable, and not disabled).
 */
export function canRecallTrapwire(wire: TrapwireStateInstance): boolean {
  return wire.state === 'IDLE' && wire.recallable && !wire.disabled;
}

/**
 * Advances one Trapwire's state machine by `dt` seconds.
 */
export function stepTrapwireState(
  wire: TrapwireStateInstance,
  dt: number,
  opts: {
    casterDisabled: boolean;
    enemyTargets: TrapwireTargetCandidate[];
  }
): TrapwireStepResult {
  const events: TrapwireStepResult['events'] = [];

  if (wire.state === 'DESTROYED') {
    return { events };
  }

  if (wire.hp <= 0) {
    const clearTarget = wire.state === 'TRIGGERED' ? wire.triggeredTargetId : null;
    wire.state = 'DESTROYED';
    wire.triggeredTargetId = null;
    wire.triggeredTargetKind = null;
    wire.triggerPoint = null;
    events.push({ type: 'DESTROYED', clearDebuffsForTargetId: clearTarget });
    return { events };
  }

  wire.disabled = opts.casterDisabled;
  if (wire.disabled) {
    wire.enemyProximityRevealed = false;
    if (wire.state === 'TRIGGERED') {
      wire.triggeredTargetId = null;
      wire.triggeredTargetKind = null;
      wire.triggerPoint = null;
      wire.state = 'IDLE';
      wire.stateTimer = 0;
    }
    return { events };
  }

  if (wire.humCooldown > 0) {
    wire.humCooldown = Math.max(0, wire.humCooldown - dt);
  }

  switch (wire.state) {
    case 'DEPLOYING': {
      wire.stateTimer = Math.max(0, wire.stateTimer - dt);
      if (wire.stateTimer <= 0) {
        wire.state = 'IDLE';
        events.push({ type: 'ARMED' });
      }
      break;
    }

    case 'IDLE': {
      let nearestEnemyDist = Infinity;
      let hitTarget: TrapwireTargetCandidate | null = null;
      let hitPoint: THREE.Vector3 | null = null;

      for (let i = 0; i < opts.enemyTargets.length; i++) {
        const t = opts.enemyTargets[i];
        if (!t.alive) continue;
        const check = testTargetWireIntersection(t, wire.posA, wire.posB);
        if (t.kind === 'actor' && check.dist < nearestEnemyDist) {
          nearestEnemyDist = check.dist;
        }
        if (!hitTarget && check.hit) {
          hitTarget = t;
          hitPoint = check.contactPoint;
        }
      }

      wire.enemyProximityRevealed =
        nearestEnemyDist <= TRAPWIRE_SPEC.enemyDetectRadiusMeters;
      if (wire.enemyProximityRevealed && wire.humCooldown <= 0) {
        wire.humCooldown = 0.85;
        events.push({ type: 'PROXIMITY_HUM' });
      }

      if (hitTarget && hitPoint) {
        wire.state = 'TRIGGERED';
        wire.stateTimer = TRAPWIRE_SPEC.windupSec;
        wire.recallable = false;
        wire.triggeredTargetId = hitTarget.id;
        wire.triggeredTargetKind = hitTarget.kind;
        wire.triggerPoint = hitPoint.clone();
        events.push({
          type: 'TRIGGERED',
          targetId: hitTarget.id,
          targetKind: hitTarget.kind,
          slowDurationSec: TRAPWIRE_SPEC.contactSlowDurationSec,
          slowRatio: TRAPWIRE_SPEC.contactSlowRatio,
        });
      }
      break;
    }

    case 'TRIGGERED': {
      const target = opts.enemyTargets.find((t) => t.id === wire.triggeredTargetId) ?? null;
      if (!target || !target.alive) {
        // Target died or vanished during countdown -> transition to REARMING (2.0s)
        wire.state = 'REARMING';
        wire.stateTimer = TRAPWIRE_SPEC.rearmDurationSec;
        wire.triggeredTargetId = null;
        wire.triggeredTargetKind = null;
        wire.triggerPoint = null;
        break;
      }

      wire.stateTimer = Math.max(0, wire.stateTimer - dt);
      const anchorDist = wire.triggerPoint
        ? Math.hypot(
            target.pos.x - wire.triggerPoint.x,
            target.pos.z - wire.triggerPoint.z
          )
        : 0;
      const escapedPastThreshold = anchorDist >= TRAPWIRE_SPEC.escapeInstantZapMeters;

      if (wire.stateTimer <= 0 || escapedPastThreshold) {
        wire.state = 'ZAPPED';
        events.push({
          type: 'ZAPPED',
          targetId: target.id,
          targetKind: target.kind,
          damage: TRAPWIRE_SPEC.zapDamage,
          debuffDurationSec: TRAPWIRE_SPEC.zapDebuffDurationSec,
          slowRatio: TRAPWIRE_SPEC.contactSlowRatio,
        });
        // Immediately enter 2.0s REARMING phase after zapping
        wire.state = 'REARMING';
        wire.stateTimer = TRAPWIRE_SPEC.rearmDurationSec;
        wire.triggeredTargetId = null;
        wire.triggeredTargetKind = null;
        wire.triggerPoint = null;
      }
      break;
    }

    case 'REARMING': {
      wire.enemyProximityRevealed = false;
      wire.stateTimer = Math.max(0, wire.stateTimer - dt);
      if (wire.stateTimer <= 0) {
        wire.state = 'IDLE';
        events.push({ type: 'REARMED' });
      }
      break;
    }

    case 'ZAPPED': {
      wire.state = 'REARMING';
      wire.stateTimer = TRAPWIRE_SPEC.rearmDurationSec;
      break;
    }
  }

  return { events };
}

export interface TrapwireVisualHandles {
  root: THREE.Group;
  wireMesh: THREE.Mesh;
  wireMat: THREE.MeshBasicMaterial;
  nodeMat: THREE.MeshStandardMaterial;
  anchorHitMeshes: THREE.Mesh[];
}

/**
 * Builds the 3D Trapwire model with two shootable anchors sharing the same deployableId
 * and a dynamically tinted wire beam supporting stealth, 3m red reveal, triggered flash, and disabled states.
 */
export function buildTrapwireVisual(
  posA: THREE.Vector3,
  posB: THREE.Vector3,
  depId: string
): TrapwireVisualHandles {
  const root = new THREE.Group();
  root.name = 'cypher_trapwire_v2';
  const mid = posA.clone().add(posB).multiplyScalar(0.5);
  const len = Math.max(0.2, posA.distanceTo(posB));
  root.position.copy(mid);
  root.lookAt(posB);

  const wireMat = new THREE.MeshBasicMaterial({
    color: 0x38bdf8,
    transparent: true,
    opacity: 0.72,
    depthWrite: false,
  });
  const wireMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, len, 8), wireMat);
  wireMesh.rotation.x = Math.PI / 2;
  root.add(wireMesh);

  const housingMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    roughness: 0.45,
    metalness: 0.65,
  });
  const nodeMat = new THREE.MeshStandardMaterial({
    color: 0x38bdf8,
    emissive: 0x0ea5e9,
    emissiveIntensity: 1.25,
    roughness: 0.25,
    metalness: 0.3,
  });

  // Generous invisible hitbox sphere around BOTH anchors so either endpoint is reliably shootable
  const hitMat = new THREE.MeshBasicMaterial({
    transparent: true,
    opacity: 0,
    depthWrite: false,
  });

  const anchorHitMeshes: THREE.Mesh[] = [];
  for (const s of [-1, 1] as const) {
    const z = s * (len * 0.5);
    const mount = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.11, 0.09, 10), housingMat);
    mount.rotation.x = Math.PI / 2;
    mount.position.z = z;
    const lens = new THREE.Mesh(new THREE.SphereGeometry(0.048, 10, 8), nodeMat);
    lens.position.z = z - s * 0.05;
    const hitSphere = new THREE.Mesh(new THREE.SphereGeometry(0.24, 8, 8), hitMat);
    hitSphere.position.z = z;
    root.add(mount, lens, hitSphere);
    anchorHitMeshes.push(mount, lens, hitSphere);
  }

  tagDeployableId(root, 'deployableId', depId);

  return { root, wireMesh, wireMat, nodeMat, anchorHitMeshes };
}

/**
 * Synchronizes 3D Trapwire materials and visibility to its exact current state & viewer perspective.
 */
export function syncTrapwireVisual(
  visual: TrapwireVisualHandles,
  wire: TrapwireStateInstance,
  viewerTeam: 'attackers' | 'defenders',
  elapsedSec: number
): void {
  const isAllyViewer = viewerTeam === wire.ownerTeam;
  const pulse = 0.5 + 0.5 * Math.sin(elapsedSec * 9.0);

  if (wire.state === 'DESTROYED') {
    visual.root.visible = false;
    return;
  }

  if (wire.disabled) {
    // Disabled (Cypher dead or suppressed): wire beam offline, BOTH anchors clearly revealed to everyone
    visual.root.visible = true;
    visual.wireMesh.visible = false;
    visual.nodeMat.color.setHex(0xf97316);
    visual.nodeMat.emissive.setHex(0xea580c);
    visual.nodeMat.emissiveIntensity = 1.15;
    return;
  }

  if (wire.state === 'TRIGGERED' || wire.state === 'ZAPPED') {
    visual.root.visible = true;
    visual.wireMesh.visible = true;
    visual.wireMat.color.setHex(0xff3b52);
    visual.wireMat.opacity = 0.8 + pulse * 0.2;
    visual.nodeMat.color.setHex(0xff4655);
    visual.nodeMat.emissive.setHex(0xdc2626);
    visual.nodeMat.emissiveIntensity = 1.6 + pulse * 0.6;
    return;
  }

  if (wire.state === 'DEPLOYING') {
    visual.root.visible = true;
    visual.wireMesh.visible = true;
    visual.wireMat.color.setHex(isAllyViewer ? 0x38bdf8 : 0xf87171);
    visual.wireMat.opacity = 0.55 + pulse * 0.3;
    visual.nodeMat.color.setHex(isAllyViewer ? 0x7dd3fc : 0xfca5a5);
    visual.nodeMat.emissive.setHex(isAllyViewer ? 0x0284c7 : 0xdc2626);
    visual.nodeMat.emissiveIntensity = 1.2;
    return;
  }

  if (wire.state === 'REARMING') {
    visual.root.visible = isAllyViewer;
    visual.wireMesh.visible = isAllyViewer;
    visual.wireMat.color.setHex(0xfbbf24);
    visual.wireMat.opacity = 0.28 + pulse * 0.18;
    visual.nodeMat.color.setHex(0xf59e0b);
    visual.nodeMat.emissive.setHex(0xd97706);
    visual.nodeMat.emissiveIntensity = 0.8;
    return;
  }

  // IDLE (active stealth)
  if (isAllyViewer) {
    visual.root.visible = true;
    visual.wireMesh.visible = true;
    visual.wireMat.color.setHex(wire.enemyProximityRevealed ? 0x67e8f9 : 0x38bdf8);
    visual.wireMat.opacity = 0.48 + pulse * 0.12;
    visual.nodeMat.color.setHex(0x38bdf8);
    visual.nodeMat.emissive.setHex(0x0ea5e9);
    visual.nodeMat.emissiveIntensity = 1.15;
  } else {
    // Enemy view: stealth until within 3m -> red line + exposed nodes
    visual.root.visible = wire.enemyProximityRevealed;
    visual.wireMesh.visible = wire.enemyProximityRevealed;
    if (wire.enemyProximityRevealed) {
      visual.wireMat.color.setHex(0xef4444);
      visual.wireMat.opacity = 0.65 + pulse * 0.25;
      visual.nodeMat.color.setHex(0xef4444);
      visual.nodeMat.emissive.setHex(0xb91c1c);
      visual.nodeMat.emissiveIntensity = 1.4;
    }
  }
}
