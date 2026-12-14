import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  CEILING_NORMAL_MAX_Y,
  FLOOR_NORMAL_MIN_Y,
  classifySurfaceHit,
  evaluatePhoenixCurveballHit,
  isGroundDeployingProjectile,
  resolveGroundProjectileHit,
} from '../src/game/abilityProjectilePhysics';

describe('Ability Projectile Surface & Ground Physics', () => {
  it('classifies surface normals accurately into floor, ceiling, and wall', () => {
    assert.equal(classifySurfaceHit(1.0), 'floor');
    assert.equal(classifySurfaceHit(FLOOR_NORMAL_MIN_Y), 'floor');
    assert.equal(classifySurfaceHit(0.75), 'floor');

    assert.equal(classifySurfaceHit(-1.0), 'ceiling');
    assert.equal(classifySurfaceHit(CEILING_NORMAL_MAX_Y), 'ceiling');
    assert.equal(classifySurfaceHit(-0.8), 'ceiling');

    assert.equal(classifySurfaceHit(0.0), 'wall');
    assert.equal(classifySurfaceHit(0.54), 'wall');
    assert.equal(classifySurfaceHit(-0.54), 'wall');
  });

  it('identifies ground-deploying projectiles while excluding wall builders and air-detonating orbs', () => {
    // Ground-deploying projectiles must always land on a floor
    assert.equal(isGroundDeployingProjectile({ kind: 'molotov', abilityId: 'phoenix_q' }), true);
    assert.equal(isGroundDeployingProjectile({ kind: 'slow_orb', abilityId: 'sage_q' }), true);
    assert.equal(isGroundDeployingProjectile({ kind: 'molotov', isBrimstoneMolly: true }), true);
    assert.equal(isGroundDeployingProjectile({ kind: 'molotov', isViperSnakeBite: true }), true);
    assert.equal(isGroundDeployingProjectile({ kind: 'smoke', isViperOrbEmitter: true }), true);
    assert.equal(isGroundDeployingProjectile({ kind: 'slow_orb', isWaylaySaturate: true }), true);
    assert.equal(isGroundDeployingProjectile({ kind: 'molotov', isKayoFrag: true }), true);
    assert.equal(isGroundDeployingProjectile({ kind: 'molotov', isGekkoMosh: true }), true);
    assert.equal(isGroundDeployingProjectile({ kind: 'slow_orb', isHarborStormSurge: true }), true);
    assert.equal(isGroundDeployingProjectile({ kind: 'slow_orb', isMiksPulseProj: true }), true);
    assert.equal(isGroundDeployingProjectile({ kind: 'slow_orb', isFadeSeize: true }), true);
    assert.equal(isGroundDeployingProjectile({ kind: 'recon', isFadeHaunt: true }), true);

    // Exclusions: flashes, wall builders, Clove Meddle (timed air/surface decay orb)
    assert.equal(isGroundDeployingProjectile({ kind: 'flash', abilityId: 'phoenix_e' }), false);
    assert.equal(isGroundDeployingProjectile({ kind: 'flash', abilityId: 'yoru_q' }), false);
    assert.equal(isGroundDeployingProjectile({ kind: 'molotov', isCloveMeddle: true }), false);
    assert.equal(isGroundDeployingProjectile({ kind: 'molotov', isBlazeWallBuilder: true }), false);
    assert.equal(isGroundDeployingProjectile({ kind: 'slow_orb', isHighTideWallBuilder: true }), false);
  });

  it('deploys ground projectiles immediately on floors and deflects off walls/ceilings without floating', () => {
    // Direct floor impact -> immediate deploy (never bounces off floor)
    const floorHit = resolveGroundProjectileHit({
      vx: 10,
      vy: -8,
      vz: 4,
      nx: 0,
      ny: 1,
      nz: 0,
      bouncesLeft: 2,
    });
    assert.equal(floorHit.action, 'deploy');
    assert.equal(floorHit.consumedBounce, false);
    assert.equal(floorHit.vx, 0);
    assert.equal(floorHit.vy, 0);
    assert.equal(floorHit.vz, 0);

    // Wall impact with bounces remaining -> reflects horizontally and consumes a bounce
    const wallBounce = resolveGroundProjectileHit({
      vx: 0,
      vy: 2,
      vz: -16,
      nx: 0,
      ny: 0,
      nz: 1,
      bouncesLeft: 1,
    });
    assert.equal(wallBounce.action, 'deflect');
    assert.equal(wallBounce.consumedBounce, true);
    assert.ok(wallBounce.vz > 0, `expected reflected vz > 0, got ${wallBounce.vz}`);

    // Wall impact with 0 bounces remaining -> never detonates on wall; drops downward to floor
    const wallNoBounce = resolveGroundProjectileHit({
      vx: 12,
      vy: 3,
      vz: -10,
      nx: 0,
      ny: 0,
      nz: 1,
      bouncesLeft: 0,
    });
    assert.equal(wallNoBounce.action, 'deflect');
    assert.equal(wallNoBounce.consumedBounce, false);
    assert.ok(wallNoBounce.vy <= -3.5, `expected downward vy <= -3.5, got ${wallNoBounce.vy}`);
    assert.ok(Math.abs(wallNoBounce.vx) < 12, 'horizontal speed should damp on zero-bounce wall hit');

    // Ceiling impact -> deflects cleanly downward without detonating or consuming wall bounces
    const ceilingHit = resolveGroundProjectileHit({
      vx: 10,
      vy: 9,
      vz: -5,
      nx: 0,
      ny: -1,
      nz: 0,
      bouncesLeft: 1,
    });
    assert.equal(ceilingHit.action, 'deflect');
    assert.equal(ceilingHit.consumedBounce, false);
    assert.ok(ceilingHit.vy < 0, `expected downward vy < 0, got ${ceilingHit.vy}`);
  });

  it('lets Phoenix Curveball glide over floors/ceilings and graze doorframes while curving', () => {
    // Shallow doorframe/corner graze (45 deg -> dot ~ 0.707 < 0.72) while curving -> slides cleanly
    const invSqrt2 = Math.SQRT1_2;
    assert.equal(
      evaluatePhoenixCurveballHit({
        stepDirX: invSqrt2,
        stepDirY: 0,
        stepDirZ: -invSqrt2,
        normalX: -1,
        normalY: 0,
        normalZ: 0,
        curveAgeSec: 0.18,
      }),
      'graze_slide'
    );

    // Floor skim during curve -> glides parallel instead of aborting
    assert.equal(
      evaluatePhoenixCurveballHit({
        stepDirX: 0,
        stepDirY: -0.25,
        stepDirZ: -0.968,
        normalX: 0,
        normalY: 1,
        normalZ: 0,
        curveAgeSec: 0.22,
      }),
      'glide_floor'
    );

    // Ceiling skim during curve -> glides parallel
    assert.equal(
      evaluatePhoenixCurveballHit({
        stepDirX: 0,
        stepDirY: 0.3,
        stepDirZ: -0.954,
        normalX: 0,
        normalY: -1,
        normalZ: 0,
        curveAgeSec: 0.22,
      }),
      'glide_ceiling'
    );

    // Dead-on flat wall impact (dot = 1.0 >= 0.72) -> stops & detonates cleanly
    assert.equal(
      evaluatePhoenixCurveballHit({
        stepDirX: 0,
        stepDirY: 0,
        stepDirZ: -1,
        normalX: 0,
        normalY: 0,
        normalZ: 1,
        curveAgeSec: 0.2,
      }),
      'detonate'
    );

    // Post-curve contact (>= 0.48s) -> detonates normally
    assert.equal(
      evaluatePhoenixCurveballHit({
        stepDirX: invSqrt2,
        stepDirY: 0,
        stepDirZ: -invSqrt2,
        normalX: -1,
        normalY: 0,
        normalZ: 0,
        curveAgeSec: 0.52,
      }),
      'detonate'
    );
  });
});
