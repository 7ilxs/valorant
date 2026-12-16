import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  AIMPRO_MOVEMENT,
  AIMPRO_WEAPON_BALLISTICS,
  AIMPRO_WEAPON_RUN_SPEEDS,
  AimProCurveKey,
  AimProSpring2D,
  evalAimProCurve,
  recoverAimProProgress,
  stepAimProHorizontalVelocity,
} from '../src/game/aimProPhysics.ts';

describe('AimPro 128Hz Movement Physics', () => {
  it('matches exact weapon run speeds across classes', () => {
    assert.equal(AIMPRO_WEAPON_RUN_SPEEDS.vandal, 5.4);
    assert.equal(AIMPRO_WEAPON_RUN_SPEEDS.phantom, 5.4);
    assert.equal(AIMPRO_WEAPON_RUN_SPEEDS.classic, 5.7375);
    assert.equal(AIMPRO_WEAPON_RUN_SPEEDS.operator, 5.13);
    assert.equal(AIMPRO_WEAPON_RUN_SPEEDS.knife, 6.75);
  });

  it('accelerates cleanly to run, walk, and crouch speed caps', () => {
    let vx = 0;
    let vz = 0;
    for (let i = 0; i < 60; i++) {
      const res = stepAimProHorizontalVelocity({
        vx,
        vz,
        wishX: 1,
        wishZ: 0,
        runSpeed: AIMPRO_WEAPON_RUN_SPEEDS.vandal,
        grounded: true,
        walking: false,
        crouching: false,
        dt: 1 / 60,
      });
      vx = res.vx;
      vz = res.vz;
    }
    assert.ok(Math.abs(vx - 5.4) < 0.05, `expected ~5.4 m/s run, got ${vx}`);
    assert.equal(vz, 0);

    // Walk stance cap = 5.4 * 0.55 = 2.97 m/s
    let wvx = 0;
    for (let i = 0; i < 60; i++) {
      const res = stepAimProHorizontalVelocity({
        vx: wvx,
        vz: 0,
        wishX: 1,
        wishZ: 0,
        runSpeed: AIMPRO_WEAPON_RUN_SPEEDS.vandal,
        grounded: true,
        walking: true,
        crouching: false,
        dt: 1 / 60,
      });
      wvx = res.vx;
    }
    assert.ok(
      Math.abs(wvx - 5.4 * AIMPRO_MOVEMENT.states.walk.maxSpeed) < 0.05,
      `expected walk speed ~2.97, got ${wvx}`
    );

    // Crouch stance cap = 5.4 * 0.30 = 1.62 m/s
    let cvx = 0;
    for (let i = 0; i < 60; i++) {
      const res = stepAimProHorizontalVelocity({
        vx: cvx,
        vz: 0,
        wishX: 1,
        wishZ: 0,
        runSpeed: AIMPRO_WEAPON_RUN_SPEEDS.vandal,
        grounded: true,
        walking: false,
        crouching: true,
        dt: 1 / 60,
      });
      cvx = res.vx;
    }
    assert.ok(
      Math.abs(cvx - 5.4 * AIMPRO_MOVEMENT.states.crouch.maxSpeed) < 0.05,
      `expected crouch speed ~1.62, got ${cvx}`
    );
  });

  it('counter-strafes to dead stop faster than passive release', () => {
    // Passive release from 5.4 m/s
    const passive = stepAimProHorizontalVelocity({
      vx: 5.4,
      vz: 0,
      wishX: 0,
      wishZ: 0,
      runSpeed: 5.4,
      grounded: true,
      walking: false,
      crouching: false,
      dt: 0.05,
    });

    // Active opposite-direction counter-strafe from 5.4 m/s
    const counter = stepAimProHorizontalVelocity({
      vx: 5.4,
      vz: 0,
      wishX: -1,
      wishZ: 0,
      runSpeed: 5.4,
      grounded: true,
      walking: false,
      crouching: false,
      dt: 0.05,
    });

    assert.ok(
      counter.vx < passive.vx,
      `expected counter-strafe vx (${counter.vx}) < passive release vx (${passive.vx})`
    );

    // Full passive brake settles to exact 0
    let stoppedVx = 5.4;
    for (let i = 0; i < 20; i++) {
      stoppedVx = stepAimProHorizontalVelocity({
        vx: stoppedVx,
        vz: 0,
        wishX: 0,
        wishZ: 0,
        runSpeed: 5.4,
        grounded: true,
        walking: false,
        crouching: false,
        dt: 1 / 60,
      }).vx;
    }
    assert.equal(stoppedVx, 0);
  });

  it('prevents camera-flick air-strafe acceleration while allowing half-rate capped bonus exclusively for Neon E', () => {
    // Normal weapon (Vandal 5.4 m/s) and knife (6.75 m/s): swinging camera while airborne NEVER increases speed above cap
    for (const runSpeed of [AIMPRO_WEAPON_RUN_SPEEDS.vandal, AIMPRO_WEAPON_RUN_SPEEDS.knife]) {
      let vx = runSpeed;
      let vz = 0;
      for (let f = 0; f < 120; f++) {
        const angle = Math.sin(f * 0.3) * 1.4;
        const res = stepAimProHorizontalVelocity({
          vx,
          vz,
          wishX: Math.cos(angle),
          wishZ: Math.sin(angle),
          runSpeed,
          grounded: false,
          walking: false,
          crouching: false,
          extraSpeedMult: 1.0,
          airDashSpeedBonus: false,
          dt: 1 / 60,
        });
        vx = res.vx;
        vz = res.vz;
        assert.ok(
          res.speed <= runSpeed + 1e-6,
          `expected no jump acceleration above ${runSpeed}, got ${res.speed}`
        );
      }
    }

    // Neon E airborne dash bonus: accelerates gently at half rate and stays cleanly capped (~12.45 m/s)
    let nvx = AIMPRO_WEAPON_RUN_SPEEDS.knife * 1.46;
    let nvz = 0;
    for (let f = 0; f < 120; f++) {
      const angle = f * 0.04;
      const res = stepAimProHorizontalVelocity({
        vx: nvx,
        vz: nvz,
        wishX: Math.cos(angle),
        wishZ: Math.sin(angle),
        runSpeed: AIMPRO_WEAPON_RUN_SPEEDS.knife,
        grounded: false,
        walking: false,
        crouching: false,
        extraSpeedMult: 1.23,
        airDashSpeedBonus: true,
        dt: 1 / 60,
      });
      nvx = res.vx;
      nvz = res.vz;
    }
    const finalNeonSpeed = Math.hypot(nvx, nvz);
    assert.ok(
      finalNeonSpeed > AIMPRO_WEAPON_RUN_SPEEDS.knife * 1.46 && finalNeonSpeed <= 12.5,
      `expected controlled Neon E jump dash bonus around 12.45 m/s, got ${finalNeonSpeed}`
    );
  });
});

describe('AimPro Ballistics Curves & RK4 Viewmodel Spring', () => {
  it('evaluates linear, constant, and cubic Hermite splines accurately', () => {
    const linearKeys: AimProCurveKey[] = [
      { t: 0, v: 0, interp: 'linear' },
      { t: 2, v: 10, interp: 'linear' },
    ];
    assert.equal(evalAimProCurve(linearKeys, -1), 0);
    assert.equal(evalAimProCurve(linearKeys, 1), 5);
    assert.equal(evalAimProCurve(linearKeys, 5), 10);

    const constKeys: AimProCurveKey[] = [
      { t: 0, v: 3, interp: 'constant' },
      { t: 1, v: 9, interp: 'linear' },
    ];
    assert.equal(evalAimProCurve(constKeys, 0.5), 3);

    const vandal = AIMPRO_WEAPON_BALLISTICS.vandal!;
    assert.equal(vandal.firingRatePerSecond, 9.75);
    assert.equal(vandal.ads.transitionSeconds, 0.15);
    const e0 = evalAimProCurve(vandal.errorCurve, 0);
    const e5 = evalAimProCurve(vandal.errorCurve, 5);
    assert.equal(e0, 0.25);
    assert.equal(e5, 1.0);
  });

  it('recovers recoil progress smoothly along recoveryCurve', () => {
    const vandal = AIMPRO_WEAPON_BALLISTICS.vandal!;
    assert.equal(recoverAimProProgress(vandal.recoveryCurve, 0, 0.1), 0);
    const after = recoverAimProProgress(vandal.recoveryCurve, 4.0, 0.1);
    assert.ok(after > 0 && after < 4.0);
  });

  it('steps AimProSpring2D cleanly with mouse impulse and settles back to origin', () => {
    const spring = new AimProSpring2D(180, 22, 14);
    spring.addTarget(8, -5);
    spring.step(0.016);
    assert.ok(Math.abs(spring.yaw) > 0 && Math.abs(spring.pitch) > 0);
    for (let i = 0; i < 180; i++) {
      spring.step(1 / 120);
    }
    assert.ok(Math.abs(spring.yaw) < 0.01);
    assert.ok(Math.abs(spring.pitch) < 0.01);
  });
});
