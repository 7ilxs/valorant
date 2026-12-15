import assert from 'node:assert/strict';
import test from 'node:test';
import { AGENTS_DATA } from '../src/game/agentsData';
import { PerformanceAndAutoQualityController } from '../src/game/perfMonitor';
import { getQualityConfig } from '../src/game/webglUtils';

test('Quality presets preserve sharp readability and full draw distance while scaling GPU load', () => {
  const veryLow = getQualityConfig('very_low', false);
  const low = getQualityConfig('low', false);
  const medium = getQualityConfig('medium', false);
  const high = getQualityConfig('high', false);
  const ultra = getQualityConfig('ultra', false);

  assert.equal(veryLow.shadowsEnabled, false);
  assert.equal(veryLow.disableFillLights, true);
  assert.equal(veryLow.disableEnvironmentMap, true);
  assert.ok(veryLow.pixelRatioScale >= 0.65 && veryLow.pixelRatioScale <= 0.72, `Expected optimized very_low pixelRatioScale, got ${veryLow.pixelRatioScale}`);
  assert.ok(veryLow.cameraFar >= 260, `Expected full draw distance very_low cameraFar >= 260, got ${veryLow.cameraFar}`);

  assert.equal(low.shadowsEnabled, false);
  assert.equal(low.disableFillLights, true);
  assert.equal(low.disableEnvironmentMap, true);
  assert.equal(medium.shadowsEnabled, false);
  assert.equal(medium.disableFillLights, true);
  assert.equal(medium.disableEnvironmentMap, false);
  assert.equal(high.shadowsEnabled, false);
  assert.equal(high.disableEnvironmentMap, false);
  assert.equal(ultra.shadowsEnabled, true);
  assert.ok(veryLow.pixelRatioScale < low.pixelRatioScale);
  assert.ok(low.pixelRatioScale < medium.pixelRatioScale);
  assert.ok(medium.pixelRatioScale < high.pixelRatioScale);
  assert.ok(high.maxPixelRatio < ultra.maxPixelRatio);
  assert.ok(veryLow.anisotropyCap < low.anisotropyCap);
  assert.ok(low.anisotropyCap < medium.anisotropyCap);
  assert.ok(medium.anisotropyCap < high.anisotropyCap);
});

test('Auto-quality steps down to very_low and engages dynamic resolution under 40 FPS', () => {
  const ctrl = new PerformanceAndAutoQualityController();
  ctrl.setUserQuality('auto');
  assert.equal(ctrl.getEffectiveQuality(), 'high');
  assert.equal(ctrl.getDynamicResolutionMultiplier(), 1.0);

  let now = performance.now() + 2000;
  let sawVeryLow = false;
  let minDrs = 1.0;

  // Simulate 20 seconds of 40 FPS (25ms frame time) across cooldowns
  for (let i = 0; i < 800; i++) {
    now += 25;
    ctrl.recordFrame(25, false, now);
    if (ctrl.getEffectiveQuality() === 'very_low') {
      sawVeryLow = true;
    }
    minDrs = Math.min(minDrs, ctrl.getDynamicResolutionMultiplier());
  }

  assert.equal(sawVeryLow, true, 'Expected auto-quality to reach very_low under sustained 40 FPS');
  assert.equal(ctrl.getEffectiveQuality(), 'very_low');
  assert.ok(minDrs < 1.0, `Expected dynamic resolution multiplier to engage < 1.0, got ${minDrs}`);
  assert.ok(minDrs >= 0.75, `Expected dynamic resolution multiplier to stay bounded >= 0.75, got ${minDrs}`);
});

test('Auto-quality downgrades quickly below 57 FPS target (52 FPS) instead of stalling', () => {
  const ctrl = new PerformanceAndAutoQualityController();
  ctrl.setUserQuality('auto');

  let now = performance.now() + 2000;
  // Simulate 4 seconds of 52 FPS (19.2ms frame time)
  for (let i = 0; i < 210; i++) {
    now += 19.2;
    ctrl.recordFrame(19.2, false, now);
  }

  const eff = ctrl.getEffectiveQuality();
  assert.notEqual(eff, 'high', `Expected auto-quality to drop below high at 52 FPS, stayed at ${eff}`);
});

test('Auto-quality recovers dynamic resolution before upgrading quality tier and caps AUTO at high', () => {
  const ctrl = new PerformanceAndAutoQualityController();
  ctrl.setUserQuality('auto');

  let now = performance.now() + 2000;
  // Drive down to very_low + lowered DRS
  for (let i = 0; i < 1000; i++) {
    now += 25;
    ctrl.recordFrame(25, false, now);
  }
  assert.equal(ctrl.getEffectiveQuality(), 'very_low');
  const loweredDrs = ctrl.getDynamicResolutionMultiplier();
  assert.ok(loweredDrs < 1.0, `Expected lowered DRS < 1.0, got ${loweredDrs}`);

  // Sustain rock-solid 60+ FPS (15.5ms frame time) for 90 seconds
  let upgradedTierBeforeFullDrs = false;
  for (let i = 0; i < 5800; i++) {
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
  assert.notEqual(ctrl.getEffectiveQuality(), 'ultra', 'AUTO mode should not promote into heavy ultra shadow tier');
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
