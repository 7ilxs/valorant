import assert from 'node:assert/strict';
import test from 'node:test';
import { AGENTS_DATA } from '../src/game/agentsData';
import { PerformanceAndAutoQualityController } from '../src/game/perfMonitor';
import { getQualityConfig } from '../src/game/webglUtils';

test('Quality presets aggressively reduce GPU load on low and very_low tiers', () => {
  const veryLow = getQualityConfig('very_low', false);
  const low = getQualityConfig('low', false);
  const medium = getQualityConfig('medium', false);
  const high = getQualityConfig('high', false);
  const ultra = getQualityConfig('ultra', false);

  assert.equal(veryLow.shadowsEnabled, false);
  assert.equal(veryLow.disableFillLights, true);
  assert.equal(veryLow.disableEnvironmentMap, true);
  assert.ok(veryLow.pixelRatioScale <= 0.45, `Expected very_low pixelRatioScale <= 0.45, got ${veryLow.pixelRatioScale}`);
  assert.ok(veryLow.cameraFar <= 140, `Expected very_low cameraFar <= 140, got ${veryLow.cameraFar}`);

  assert.equal(low.shadowsEnabled, false);
  assert.equal(low.disableFillLights, true);
  assert.ok(low.pixelRatioScale < medium.pixelRatioScale);
  assert.ok(medium.pixelRatioScale < high.pixelRatioScale);
  assert.ok(high.pixelRatioScale < ultra.pixelRatioScale);
});

test('Auto-quality aggressively downgrades to very_low and engages dynamic resolution scaling under 40 FPS', () => {
  const ctrl = new PerformanceAndAutoQualityController();
  ctrl.setUserQuality('auto');
  assert.equal(ctrl.getEffectiveQuality(), 'high');
  assert.equal(ctrl.getDynamicResolutionMultiplier(), 1.0);

  let now = performance.now() + 2000;
  let sawVeryLow = false;
  let minDrs = 1.0;

  // Simulate 16 seconds of 40 FPS (25ms frame time)
  for (let i = 0; i < 640; i++) {
    now += 25;
    ctrl.recordFrame(25, false, now);
    if (ctrl.getEffectiveQuality() === 'very_low') {
      sawVeryLow = true;
    }
    minDrs = Math.min(minDrs, ctrl.getDynamicResolutionMultiplier());
  }

  assert.equal(sawVeryLow, true, 'Expected auto-quality to reach very_low under sustained 40 FPS');
  assert.equal(ctrl.getEffectiveQuality(), 'very_low');
  assert.ok(minDrs <= 0.65, `Expected dynamic resolution multiplier to drop <= 0.65, got ${minDrs}`);
});

test('Auto-quality downgrades below 57.5 FPS target (54 FPS) instead of stalling', () => {
  const ctrl = new PerformanceAndAutoQualityController();
  ctrl.setUserQuality('auto');

  let now = performance.now() + 2000;
  // Simulate 5 seconds of 54 FPS (18.5ms frame time)
  for (let i = 0; i < 270; i++) {
    now += 18.5;
    ctrl.recordFrame(18.5, false, now);
  }

  const eff = ctrl.getEffectiveQuality();
  assert.notEqual(eff, 'high', `Expected auto-quality to drop below high at 54 FPS, stayed at ${eff}`);
});

test('Auto-quality recovers dynamic resolution before upgrading quality tier at steady 60 FPS', () => {
  const ctrl = new PerformanceAndAutoQualityController();
  ctrl.setUserQuality('auto');

  let now = performance.now() + 2000;
  // Drive down to very_low + lowered DRS
  for (let i = 0; i < 640; i++) {
    now += 25;
    ctrl.recordFrame(25, false, now);
  }
  assert.equal(ctrl.getEffectiveQuality(), 'very_low');
  const loweredDrs = ctrl.getDynamicResolutionMultiplier();
  assert.ok(loweredDrs < 1.0, `Expected lowered DRS < 1.0, got ${loweredDrs}`);

  // Sustain rock-solid 60+ FPS (15.5ms frame time) for 60 seconds
  let upgradedTierBeforeFullDrs = false;
  for (let i = 0; i < 4000; i++) {
    now += 15.5;
    const prevTier = ctrl.getEffectiveQuality();
    ctrl.recordFrame(15.5, false, now);
    if (prevTier === 'very_low' && ctrl.getEffectiveQuality() !== 'very_low') {
      if (ctrl.getDynamicResolutionMultiplier() < 1.0) {
        upgradedTierBeforeFullDrs = true;
      }
    }
  }

  assert.equal(upgradedTierBeforeFullDrs, false, 'DRS should recover to 1.0 before upgrading quality tier');
  assert.equal(ctrl.getDynamicResolutionMultiplier(), 1.0);
  assert.notEqual(ctrl.getEffectiveQuality(), 'very_low', 'Expected quality tier to eventually recover at steady 60+ FPS');
});

test('All agents and abilities define official Japanese names (nameJa)', () => {
  const agents = Object.values(AGENTS_DATA);
  assert.ok(agents.length >= 25, `Expected full agent roster, got ${agents.length}`);

  for (const ag of agents) {
    assert.ok(ag.nameJa && ag.nameJa.trim().length > 0, `Agent ${ag.id} missing nameJa`);
    assert.ok(ag.roleJa && ag.roleJa.trim().length > 0, `Agent ${ag.id} missing roleJa`);
    for (const ab of ag.abilities) {
      assert.ok(ab.nameJa && ab.nameJa.trim().length > 0, `Ability ${ag.id}.${ab.key} missing nameJa`);
    }
    if (ag.passive) {
      assert.ok(ag.passive.nameJa && ag.passive.nameJa.trim().length > 0, `Passive ${ag.id} missing nameJa`);
    }
  }

  assert.equal(AGENTS_DATA.jett.nameJa, 'ジェット');
  assert.equal(AGENTS_DATA.sova.nameJa, 'ソーヴァ');
  assert.equal(AGENTS_DATA.phoenix.nameJa, 'フェニックス');
  assert.equal(AGENTS_DATA.sage.nameJa, 'セージ');
  assert.equal(AGENTS_DATA.killjoy.nameJa, 'キルジョイ');
  assert.equal(AGENTS_DATA.brimstone.nameJa, 'ブリムストーン');
  assert.equal(AGENTS_DATA.omen.nameJa, 'オーメン');
  assert.equal(AGENTS_DATA.cypher.nameJa, 'サイファー');
  assert.equal(AGENTS_DATA.yoru.nameJa, 'ヨル');
});
