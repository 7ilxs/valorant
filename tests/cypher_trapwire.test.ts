import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import {
  applyDamageToTrapwire,
  buildTrapwireVisual,
  canRecallTrapwire,
  computeTrapwirePlacement,
  createTrapwireState,
  type StaticSurfaceHit,
  stepTrapwireState,
  syncTrapwireVisual,
  TRAPWIRE_SPEC,
} from '../src/game/systems/cypherTrapwire';
import { PlacementPreviewController } from '../src/game/systems/placementPreview';

test('Trapwire basic parameters match exact specification', () => {
  assert.equal(TRAPWIRE_SPEC.creditCost, 200);
  assert.equal(TRAPWIRE_SPEC.maxCharges, 2);
  assert.equal(TRAPWIRE_SPEC.initialCharges, 0);
  assert.equal(TRAPWIRE_SPEC.hp, 20);
  assert.equal(TRAPWIRE_SPEC.equipTimeSec, 0.8);
  assert.equal(TRAPWIRE_SPEC.unequipTimeSec, 0.7);
  assert.equal(TRAPWIRE_SPEC.maxPlaceRangeMeters, 20.0);
  assert.equal(TRAPWIRE_SPEC.maxWireLengthMeters, 15.0);
  assert.equal(TRAPWIRE_SPEC.deployArmSec, 1.5);
  assert.equal(TRAPWIRE_SPEC.recallDurationSec, 0.5);
  assert.equal(TRAPWIRE_SPEC.recallCooldownSec, 0.0);
  assert.equal(TRAPWIRE_SPEC.enemyDetectRadiusMeters, 3.0);
  assert.equal(TRAPWIRE_SPEC.contactSlowRatio, 0.5);
  assert.equal(TRAPWIRE_SPEC.contactSlowDurationSec, 1.25);
  assert.equal(TRAPWIRE_SPEC.windupSec, 0.7);
  assert.equal(TRAPWIRE_SPEC.escapeInstantZapMeters, 4.0);
  assert.equal(TRAPWIRE_SPEC.zapDamage, 5);
  assert.equal(TRAPWIRE_SPEC.zapDebuffDurationSec, 1.0);
  assert.equal(TRAPWIRE_SPEC.rearmDurationSec, 2.0);
});

test('computeTrapwirePlacement validates 20m primary surface and 15m opposite surface along normal', () => {
  const eye = new THREE.Vector3(0, 1.6, 0);
  const lookDir = new THREE.Vector3(1, 0, 0);

  // Corridor walls at x = 8 (normal -X) and x = -4 (distance 12m <= 15m) -> VALID
  const validRes = computeTrapwirePlacement(eye, lookDir, (origin, dir, maxRange): StaticSurfaceHit | null => {
    if (dir.x > 0.5 && maxRange >= 8) {
      return { dist: 8, point: new THREE.Vector3(8, 1.6, 0), normal: new THREE.Vector3(-1, 0, 0) };
    }
    if (dir.x < -0.5 && origin.x > 7 && maxRange >= 12) {
      return { dist: 12, point: new THREE.Vector3(-4, 1.6, 0), normal: new THREE.Vector3(1, 0, 0) };
    }
    return null;
  });
  assert.equal(validRes.valid, true);
  assert.equal(validRes.length, 12);
  assert.equal(validRes.posA.x, 8);
  assert.equal(validRes.posB.x, -4);

  // Opposite wall missing (> 15m) -> INVALID
  const noOppositeRes = computeTrapwirePlacement(eye, lookDir, (_origin, dir, maxRange) => {
    if (dir.x > 0.5 && maxRange >= 8) {
      return { dist: 8, point: new THREE.Vector3(8, 1.6, 0), normal: new THREE.Vector3(-1, 0, 0) };
    }
    return null;
  });
  assert.equal(noOppositeRes.valid, false);

  // Primary wall blocked by temporary wall (static raycast returns null) -> INVALID
  const tempWallRes = computeTrapwirePlacement(eye, lookDir, () => null);
  assert.equal(tempWallRes.valid, false);

  // Preview tints red when valid === false and blue when valid === true
  const scene = new THREE.Scene();
  const preview = new PlacementPreviewController();
  preview.update(scene, {
    abilityId: 'cypher_c',
    position: validRes.posA,
    secondaryPosition: validRes.posB,
    yaw: 0,
    valid: false,
  });
  const root = preview.getActiveRoot();
  assert.ok(root);
  let sawRed = false;
  root.traverse((o) => {
    const m = o as THREE.Mesh;
    if (m.isMesh) {
      const mat = m.material as THREE.MeshBasicMaterial;
      if (mat.color.r > 0.8 && mat.color.b < 0.6) sawRed = true;
    }
  });
  assert.equal(sawRed, true, 'Invalid Trapwire preview must tint translucent red');
  preview.dispose(scene);
});

test('Trapwire state machine handles DEPLOYING -> IDLE -> TRIGGERED -> ZAPPED -> REARMING -> IDLE', () => {
  const wire = createTrapwireState({
    id: 'tw1',
    depId: 'dep_tw1',
    ownerTeam: 'defenders',
    ownerIsLocal: true,
    posA: new THREE.Vector3(0, 1.0, 0),
    posB: new THREE.Vector3(4, 1.0, 0),
  });

  assert.equal(wire.state, 'DEPLOYING');
  assert.equal(canRecallTrapwire(wire), false);

  // 1.5s deploy arming -> IDLE
  const armStep = stepTrapwireState(wire, 1.5, { casterDisabled: false, enemyTargets: [] });
  assert.equal(wire.state, 'IDLE');
  assert.equal(canRecallTrapwire(wire), true);
  assert.ok(armStep.events.some((e) => e.type === 'ARMED'));

  // Enemy within 3m triggers proximity reveal + hum without intersecting wire
  const nearStep = stepTrapwireState(wire, 0.1, {
    casterDisabled: false,
    enemyTargets: [{ id: 'e1', kind: 'actor', pos: new THREE.Vector3(2, 0, 2.2), alive: true }],
  });
  assert.equal(wire.state, 'IDLE');
  assert.equal(wire.enemyProximityRevealed, true);
  assert.ok(nearStep.events.some((e) => e.type === 'PROXIMITY_HUM'));

  // Enemy intersects wire -> TRIGGERED (50% slow 1.25s, recallable becomes false!)
  const trigStep = stepTrapwireState(wire, 0.05, {
    casterDisabled: false,
    enemyTargets: [{ id: 'e1', kind: 'actor', pos: new THREE.Vector3(2, 0, 0.1), alive: true }],
  });
  assert.equal(wire.state, 'TRIGGERED');
  assert.equal(wire.recallable, false);
  assert.equal(canRecallTrapwire(wire), false);
  const trigEvent = trigStep.events.find((e) => e.type === 'TRIGGERED');
  assert.ok(trigEvent && trigEvent.type === 'TRIGGERED');
  assert.equal(trigEvent.slowDurationSec, 1.25);
  assert.equal(trigEvent.slowRatio, 0.5);

  // After 0.7s windup -> ZAPPED (5 dmg, 1.0s slow + reveal, NO stun) -> REARMING (2.0s)
  const zapStep = stepTrapwireState(wire, 0.7, {
    casterDisabled: false,
    enemyTargets: [{ id: 'e1', kind: 'actor', pos: new THREE.Vector3(2, 0, 0.2), alive: true }],
  });
  const zapEvent = zapStep.events.find((e) => e.type === 'ZAPPED');
  assert.ok(zapEvent && zapEvent.type === 'ZAPPED');
  assert.equal(zapEvent.damage, 5);
  assert.equal(zapEvent.debuffDurationSec, 1.0);
  assert.equal(wire.state, 'REARMING');

  // After 2.0s re-arming -> returns to IDLE and can catch again (still not recallable!)
  const rearmStep = stepTrapwireState(wire, 2.0, { casterDisabled: false, enemyTargets: [] });
  assert.equal(wire.state, 'IDLE');
  assert.ok(rearmStep.events.some((e) => e.type === 'REARMED'));
  assert.equal(canRecallTrapwire(wire), false);
});

test('Trapwire zaps immediately when target escapes >= 4m during windup and re-arms if target dies', () => {
  const wire = createTrapwireState({
    id: 'tw2',
    depId: 'dep_tw2',
    ownerTeam: 'defenders',
    ownerIsLocal: true,
    posA: new THREE.Vector3(0, 1.0, 0),
    posB: new THREE.Vector3(4, 1.0, 0),
  });
  stepTrapwireState(wire, 1.5, { casterDisabled: false, enemyTargets: [] });

  // Trigger at x=2, z=0
  stepTrapwireState(wire, 0.05, {
    casterDisabled: false,
    enemyTargets: [{ id: 'e2', kind: 'actor', pos: new THREE.Vector3(2, 0, 0), alive: true }],
  });
  assert.equal(wire.state, 'TRIGGERED');

  // Enemy dashes 4.2m away after only 0.1s -> instant ZAPPED!
  const escapeStep = stepTrapwireState(wire, 0.1, {
    casterDisabled: false,
    enemyTargets: [{ id: 'e2', kind: 'actor', pos: new THREE.Vector3(2, 0, 4.2), alive: true }],
  });
  assert.ok(escapeStep.events.some((e) => e.type === 'ZAPPED'));
  assert.equal(wire.state, 'REARMING');

  // Re-arm and test target death during windup
  stepTrapwireState(wire, 2.0, { casterDisabled: false, enemyTargets: [] });
  stepTrapwireState(wire, 0.05, {
    casterDisabled: false,
    enemyTargets: [{ id: 'e3', kind: 'mobile_skill', pos: new THREE.Vector3(2, 0.6, 0), alive: true }],
  });
  assert.equal(wire.state, 'TRIGGERED');
  stepTrapwireState(wire, 0.1, {
    casterDisabled: false,
    enemyTargets: [{ id: 'e3', kind: 'mobile_skill', pos: new THREE.Vector3(2, 0.6, 0), alive: false }],
  });
  assert.equal(wire.state, 'REARMING');
});

test('Trapwire enforces shared 20HP, ally immunity, debuff clear on destruction, and disabled stealth exposure', () => {
  const wire = createTrapwireState({
    id: 'tw3',
    depId: 'dep_tw3',
    ownerTeam: 'defenders',
    ownerIsLocal: true,
    posA: new THREE.Vector3(0, 1.0, 0),
    posB: new THREE.Vector3(4, 1.0, 0),
  });
  const visual = buildTrapwireVisual(wire.posA, wire.posB, wire.depId);
  stepTrapwireState(wire, 1.5, { casterDisabled: false, enemyTargets: [] });

  // Enemy viewer > 3m away cannot see IDLE stealth wire
  syncTrapwireVisual(visual, wire, 'attackers', 0.2);
  assert.equal(visual.root.visible, false);

  // Disabled (caster dead/suppressed): wire hides beam, anchors become visible to enemies!
  stepTrapwireState(wire, 0.1, { casterDisabled: true, enemyTargets: [] });
  assert.equal(wire.disabled, true);
  assert.equal(canRecallTrapwire(wire), false);
  syncTrapwireVisual(visual, wire, 'attackers', 0.3);
  assert.equal(visual.root.visible, true);
  assert.equal(visual.wireMesh.visible, false);

  // Re-enable and trigger on enemy
  stepTrapwireState(wire, 0.1, {
    casterDisabled: false,
    enemyTargets: [{ id: 'e4', kind: 'actor', pos: new THREE.Vector3(2, 0, 0), alive: true }],
  });
  assert.equal(wire.state, 'TRIGGERED');

  // Ally damage is ignored
  const allyHit = applyDamageToTrapwire(wire, 50, 'defenders');
  assert.equal(allyHit.destroyed, false);
  assert.equal(wire.hp, 20);

  // Enemy deals 10 + 10 shared HP -> DESTROYED & clears debuffs for triggered target!
  const enemyHit1 = applyDamageToTrapwire(wire, 10, 'attackers');
  assert.equal(enemyHit1.destroyed, false);
  assert.equal(wire.hp, 10);

  const enemyHit2 = applyDamageToTrapwire(wire, 10, 'attackers');
  assert.equal(enemyHit2.destroyed, true);
  assert.equal(enemyHit2.clearDebuffsForTargetId, 'e4');
  assert.equal(wire.state, 'DESTROYED');
});
