import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  AbilityAudioKind,
  ImpactMaterialKind,
  RichAudioEnv,
  synthAbilitySfx,
  synthAceFanfareSfx,
  synthAgentLockInSfx,
  synthBarrierDropSfx,
  synthBuyConfirmSfx,
  synthClutchFanfareSfx,
  synthEmptyClickSfx,
  synthFirstBloodSfx,
  synthFlashTinnitusSfx,
  synthImpactSurfaceSfx,
  synthLandGearSfx,
  synthMatchEndFanfareSfx,
  synthMatchFoundSfx,
  synthPingSfx,
  synthRoundResultSfx,
  synthShellClinkSfx,
  synthSpikeBeepSfx,
  synthSpikeExplodeSfx,
  synthTrapwireHumSfx,
  synthUiBackSfx,
  synthUiClickSfx,
  synthUiConfirmSfx,
  synthUiHoverSfx,
  synthUltimateActivationSfx,
  synthWeaponPickupSfx,
} from '../src/game/systems/richAudioSynth';

function createMockAudioEnv() {
  const stats = {
    oscillators: 0,
    noiseSources: 0,
    filters: 0,
    reverbConnections: 0,
    trackedSources: 0,
    extraCleanups: [] as Array<() => void>,
    frequencies: [] as number[],
  };

  const makeParam = () => ({
    value: 0,
    setValueAtTime(v: number, t: number) {
      assert.ok(Number.isFinite(v), `AudioParam value must be finite, got ${v}`);
      assert.ok(Number.isFinite(t) && t >= 0, `AudioParam time must be >= 0, got ${t}`);
      this.value = v;
      stats.frequencies.push(v);
    },
    linearRampToValueAtTime(v: number, t: number) {
      assert.ok(Number.isFinite(v), `Linear ramp value must be finite, got ${v}`);
      assert.ok(Number.isFinite(t) && t >= 0, `Linear ramp time must be >= 0, got ${t}`);
    },
    exponentialRampToValueAtTime(v: number, t: number) {
      assert.ok(Number.isFinite(v) && v > 0, `Exp ramp value must be > 0, got ${v}`);
      assert.ok(Number.isFinite(t) && t >= 0, `Exp ramp time must be >= 0, got ${t}`);
    },
  });

  const reverbNode = {
    __isReverb: true,
    connect() {
      return this;
    },
    disconnect() {},
  } as unknown as ConvolverNode;

  const makeNode = () => ({
    connect(target: unknown) {
      if (target === reverbNode) {
        stats.reverbConnections += 1;
      }
      return target;
    },
    disconnect() {},
  });

  const ctx = {
    currentTime: 10.0,
    createOscillator() {
      stats.oscillators += 1;
      return {
        ...makeNode(),
        type: 'sine',
        frequency: makeParam(),
        start(t?: number) {
          if (t !== undefined) assert.ok(Number.isFinite(t) && t >= 0);
        },
        stop(t?: number) {
          if (t !== undefined) assert.ok(Number.isFinite(t) && t >= 0);
        },
      };
    },
    createBufferSource() {
      stats.noiseSources += 1;
      return {
        ...makeNode(),
        buffer: null,
        start(t?: number, offset?: number) {
          if (t !== undefined) assert.ok(Number.isFinite(t) && t >= 0);
          if (offset !== undefined) assert.ok(Number.isFinite(offset) && offset >= 0);
        },
        stop(t?: number) {
          if (t !== undefined) assert.ok(Number.isFinite(t) && t >= 0);
        },
      };
    },
    createBiquadFilter() {
      stats.filters += 1;
      return {
        ...makeNode(),
        type: 'lowpass',
        frequency: makeParam(),
        Q: makeParam(),
      };
    },
    createGain() {
      return {
        ...makeNode(),
        gain: makeParam(),
      };
    },
  } as unknown as AudioContext;

  const out = makeNode() as unknown as AudioNode;
  const fakeBuffer = { duration: 1.5 } as AudioBuffer;

  const env: RichAudioEnv = {
    ctx,
    out,
    now: 10.0,
    noiseBuffer: fakeBuffer,
    pinkNoiseBuffer: fakeBuffer,
    reverbNode,
    trackSource: (node, _cleanupNodes, extraCleanup) => {
      stats.trackedSources += 1;
      if (extraCleanup) stats.extraCleanups.push(extraCleanup);
      return node;
    },
  };

  return { env, stats };
}

describe('Rich VALORANT Procedural Audio Synthesis', () => {
  it('synthesizes multi-layered foley + harmonic voices with reverb for all 8 ability types', () => {
    const kinds: AbilityAudioKind[] = [
      'dash',
      'updraft',
      'smoke',
      'recon',
      'flash',
      'heal',
      'wall',
      'shock',
    ];
    for (const kind of kinds) {
      const { env, stats } = createMockAudioEnv();
      synthAbilitySfx(env, kind);
      assert.ok(
        stats.trackedSources >= 4,
        `Ability '${kind}' should layer >= 4 sound sources (got ${stats.trackedSources})`
      );
      assert.ok(
        stats.reverbConnections >= 1,
        `Ability '${kind}' should route presence into arena reverb`
      );
    }
  });

  it('synthesizes distinct heroic ally vs menacing enemy ultimate activation spectacles', () => {
    const ally = createMockAudioEnv();
    synthUltimateActivationSfx(ally.env, true);
    const enemy = createMockAudioEnv();
    synthUltimateActivationSfx(enemy.env, false);

    assert.ok(ally.stats.oscillators >= 16, 'Ally ultimate should layer sub + gong + rich chord voices');
    assert.ok(ally.stats.noiseSources >= 2, 'Ally ultimate should include air whoosh + shimmer noise');
    assert.ok(ally.stats.reverbConnections >= 6);
    assert.notDeepEqual(
      ally.stats.frequencies,
      enemy.stats.frequencies,
      'Ally and Enemy ultimates must use distinct musical voicings'
    );
  });

  it('wires spatial onDone cleanup callbacks on all 4 impact materials and landing foley', () => {
    const materials: ImpactMaterialKind[] = ['metal', 'concrete', 'wood', 'flesh'];
    for (const mat of materials) {
      const { env, stats } = createMockAudioEnv();
      let cleaned = false;
      synthImpactSurfaceSfx(env, mat, 0.85, () => {
        cleaned = true;
      });
      assert.ok(stats.trackedSources >= 2, `Impact '${mat}' should be multi-layered`);
      assert.equal(stats.extraCleanups.length, 1, `Impact '${mat}' must attach exactly one spatial cleanup`);
      stats.extraCleanups[0]();
      assert.equal(cleaned, true);
    }

    const land = createMockAudioEnv();
    let landCleaned = false;
    synthLandGearSfx(land.env, 'concrete', 0.9, () => {
      landCleaned = true;
    });
    assert.ok(land.stats.trackedSources >= 3, 'Landing should layer thud + surface grit + gear cloth');
    assert.equal(land.stats.extraCleanups.length, 1);
    land.stats.extraCleanups[0]();
    assert.equal(landCleaned, true);
  });

  it('executes every world, spike, tactical UI, and match fanfare composer without invalid AudioParam values', () => {
    const invocations: Array<[string, (env: RichAudioEnv) => void, number]> = [
      ['barrierDrop', (e) => synthBarrierDropSfx(e), 8],
      ['spikeBeepNormal', (e) => synthSpikeBeepSfx(e, false), 4],
      ['spikeBeepUrgent', (e) => synthSpikeBeepSfx(e, true), 4],
      ['spikeExplode', (e) => synthSpikeExplodeSfx(e), 9],
      ['shellClink', (e) => synthShellClinkSfx(e), 9],
      ['buyConfirm', (e) => synthBuyConfirmSfx(e), 7],
      ['pingNormal', (e) => synthPingSfx(e, false), 6],
      ['pingUrgent', (e) => synthPingSfx(e, true), 9],
      ['emptyClick', (e) => synthEmptyClickSfx(e), 5],
      ['weaponPickup', (e) => synthWeaponPickupSfx(e), 5],
      ['flashTinnitus', (e) => synthFlashTinnitusSfx(e, 0.9), 4],
      ['trapwireHum', (e) => synthTrapwireHumSfx(e), 3],
      ['uiClickPos', (e) => synthUiClickSfx(e, true), 4],
      ['uiClickNeg', (e) => synthUiClickSfx(e, false), 3],
      ['uiHover', (e) => synthUiHoverSfx(e), 3],
      ['uiBack', (e) => synthUiBackSfx(e), 3],
      ['uiConfirm', (e) => synthUiConfirmSfx(e), 6],
      ['matchFound', (e) => synthMatchFoundSfx(e), 12],
      ['agentLockIn', (e) => synthAgentLockInSfx(e), 12],
      ['roundWin', (e) => synthRoundResultSfx(e, true), 12],
      ['roundLoss', (e) => synthRoundResultSfx(e, false), 12],
      ['firstBlood', (e) => synthFirstBloodSfx(e), 10],
      ['clutch', (e) => synthClutchFanfareSfx(e), 15],
      ['ace', (e) => synthAceFanfareSfx(e), 24],
      ['matchWin', (e) => synthMatchEndFanfareSfx(e, true), 16],
      ['matchLoss', (e) => synthMatchEndFanfareSfx(e, false), 12],
    ];

    for (const [name, fn, minSources] of invocations) {
      const { env, stats } = createMockAudioEnv();
      fn(env);
      assert.ok(
        stats.trackedSources >= minSources,
        `${name} expected >= ${minSources} tracked sources, got ${stats.trackedSources}`
      );
    }
  });
});
