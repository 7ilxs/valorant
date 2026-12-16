import type { FootstepSurface } from '../audio';

export type AbilityAudioKind =
  | 'dash'
  | 'updraft'
  | 'smoke'
  | 'recon'
  | 'flash'
  | 'heal'
  | 'wall'
  | 'shock';

export type ImpactMaterialKind = 'concrete' | 'wood' | 'metal' | 'flesh';

export interface RichAudioEnv {
  ctx: AudioContext;
  out: AudioNode;
  now: number;
  noiseBuffer: AudioBuffer | null;
  pinkNoiseBuffer: AudioBuffer | null;
  reverbNode?: ConvolverNode | null;
  trackSource: <T extends AudioScheduledSourceNode>(
    node: T,
    cleanupNodes?: AudioNode[],
    extraCleanup?: () => void
  ) => T;
}

function connectWithReverb(
  ctx: AudioContext,
  srcNode: AudioNode,
  dest: AudioNode,
  reverbNode: ConvolverNode | null | undefined,
  reverbSend: number,
  cleanup: AudioNode[]
): void {
  srcNode.connect(dest);
  if (reverbNode && reverbSend > 0.005) {
    const rs = ctx.createGain();
    rs.gain.value = reverbSend;
    srcNode.connect(rs);
    rs.connect(reverbNode);
    cleanup.push(rs);
  }
}

export function spawnSubImpact(
  env: RichAudioEnv,
  opts: {
    t0?: number;
    fStart: number;
    fEnd: number;
    dur: number;
    amp: number;
    type?: OscillatorType;
    attack?: number;
    reverbSend?: number;
    onDone?: () => void;
  }
): void {
  const { ctx, out, now, reverbNode, trackSource } = env;
  const t0 = opts.t0 ?? now;
  const attack = opts.attack ?? 0.006;
  const osc = ctx.createOscillator();
  osc.type = opts.type ?? 'sine';
  osc.frequency.setValueAtTime(opts.fStart, t0);
  osc.frequency.exponentialRampToValueAtTime(Math.max(18, opts.fEnd), t0 + opts.dur);

  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0008, t0);
  g.gain.linearRampToValueAtTime(opts.amp, t0 + attack);
  g.gain.exponentialRampToValueAtTime(0.0008, t0 + opts.dur);

  const cleanup: AudioNode[] = [g];
  connectWithReverb(ctx, g, out, reverbNode, opts.reverbSend ?? 0, cleanup);
  osc.connect(g);
  trackSource(osc, cleanup, opts.onDone);
  osc.start(t0);
  osc.stop(t0 + opts.dur + 0.03);
}

export function spawnNoiseLayer(
  env: RichAudioEnv,
  opts: {
    t0?: number;
    dur: number;
    filterType: BiquadFilterType;
    freqStart: number;
    freqEnd?: number;
    q?: number;
    amp: number;
    attack?: number;
    usePink?: boolean;
    reverbSend?: number;
    onDone?: () => void;
  }
): void {
  const { ctx, out, now, noiseBuffer, pinkNoiseBuffer, reverbNode, trackSource } = env;
  const buf = opts.usePink ? (pinkNoiseBuffer ?? noiseBuffer) : (noiseBuffer ?? pinkNoiseBuffer);
  if (!buf) {
    if (opts.onDone) opts.onDone();
    return;
  }
  const t0 = opts.t0 ?? now;
  const attack = opts.attack ?? 0.005;
  const src = ctx.createBufferSource();
  src.buffer = buf;

  const filter = ctx.createBiquadFilter();
  filter.type = opts.filterType;
  filter.frequency.setValueAtTime(Math.max(40, opts.freqStart), t0);
  if (opts.freqEnd && opts.freqEnd !== opts.freqStart) {
    filter.frequency.exponentialRampToValueAtTime(Math.max(40, opts.freqEnd), t0 + opts.dur);
  }
  if (opts.q !== undefined) {
    filter.Q.value = opts.q;
  }

  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0008, t0);
  g.gain.linearRampToValueAtTime(opts.amp, t0 + attack);
  g.gain.exponentialRampToValueAtTime(0.0008, t0 + opts.dur);

  const cleanup: AudioNode[] = [filter, g];
  connectWithReverb(ctx, g, out, reverbNode, opts.reverbSend ?? 0, cleanup);
  src.connect(filter).connect(g);
  trackSource(src, cleanup, opts.onDone);

  const maxOffset = Math.max(0, buf.duration - opts.dur - 0.05);
  const offset = maxOffset > 0.02 ? Math.random() * maxOffset : 0;
  src.start(t0, offset);
  src.stop(t0 + opts.dur + 0.025);
}

export function spawnMetallicPartials(
  env: RichAudioEnv,
  opts: {
    t0?: number;
    freqs: number[];
    dur: number;
    amp: number;
    pitchDrop?: number;
    wave?: OscillatorType;
    reverbSend?: number;
    onDone?: () => void;
  }
): void {
  const { ctx, out, now, reverbNode, trackSource } = env;
  const t0 = opts.t0 ?? now;
  const drop = opts.pitchDrop ?? 0.94;
  const wave = opts.wave ?? 'sine';

  opts.freqs.forEach((f, idx) => {
    const osc = ctx.createOscillator();
    osc.type = idx === 0 ? wave : 'sine';
    osc.frequency.setValueAtTime(f, t0);
    if (drop !== 1) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(40, f * drop), t0 + opts.dur);
    }
    const g = ctx.createGain();
    const partialAmp = opts.amp * Math.pow(0.62, idx);
    const partialDur = opts.dur * Math.pow(0.84, idx);
    g.gain.setValueAtTime(0.0008, t0);
    g.gain.linearRampToValueAtTime(partialAmp, t0 + 0.0025);
    g.gain.exponentialRampToValueAtTime(0.0006, t0 + partialDur);

    const cleanup: AudioNode[] = [g];
    connectWithReverb(
      ctx,
      g,
      out,
      reverbNode,
      idx === 0 ? (opts.reverbSend ?? 0) : 0,
      cleanup
    );
    osc.connect(g);
    trackSource(osc, cleanup, idx === 0 ? opts.onDone : undefined);
    osc.start(t0);
    osc.stop(t0 + partialDur + 0.025);
  });
}

export function spawnRadiantVoice(
  env: RichAudioEnv,
  opts: {
    t0?: number;
    freq: number;
    freqEnd?: number;
    dur: number;
    amp: number;
    filterStart?: number;
    filterEnd?: number;
    detuneRatio?: number;
    shimmerMult?: number;
    attack?: number;
    reverbSend?: number;
  }
): void {
  const { ctx, out, now, reverbNode, trackSource } = env;
  const t0 = opts.t0 ?? now;
  const dur = opts.dur;
  const attack = opts.attack ?? 0.012;
  const detune = opts.detuneRatio ?? 1.0045;

  const oscMain = ctx.createOscillator();
  oscMain.type = 'sawtooth';
  oscMain.frequency.setValueAtTime(opts.freq, t0);

  const oscDetune = ctx.createOscillator();
  oscDetune.type = 'triangle';
  oscDetune.frequency.setValueAtTime(opts.freq * detune, t0);

  const oscShimmer = ctx.createOscillator();
  oscShimmer.type = 'sine';
  oscShimmer.frequency.setValueAtTime(opts.freq * (opts.shimmerMult ?? 2.002), t0);

  if (opts.freqEnd && opts.freqEnd !== opts.freq) {
    oscMain.frequency.exponentialRampToValueAtTime(Math.max(30, opts.freqEnd), t0 + dur);
    oscDetune.frequency.exponentialRampToValueAtTime(Math.max(30, opts.freqEnd * detune), t0 + dur);
    oscShimmer.frequency.exponentialRampToValueAtTime(
      Math.max(60, opts.freqEnd * (opts.shimmerMult ?? 2.002)),
      t0 + dur
    );
  }

  const detuneG = ctx.createGain();
  detuneG.gain.value = 0.65;
  const shimmerG = ctx.createGain();
  shimmerG.gain.setValueAtTime(0.32, t0);
  shimmerG.gain.exponentialRampToValueAtTime(0.08, t0 + dur);

  const lp = ctx.createBiquadFilter();
  lp.type = 'lowpass';
  lp.Q.value = 1.6;
  lp.frequency.setValueAtTime(opts.filterStart ?? Math.min(9500, opts.freq * 7.0), t0);
  lp.frequency.exponentialRampToValueAtTime(
    Math.max(320, opts.filterEnd ?? opts.freq * 1.65),
    t0 + dur
  );

  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0008, t0);
  g.gain.linearRampToValueAtTime(opts.amp, t0 + attack);
  g.gain.exponentialRampToValueAtTime(0.0008, t0 + dur);

  const cleanup: AudioNode[] = [detuneG, shimmerG, lp, g];
  oscMain.connect(lp);
  oscDetune.connect(detuneG).connect(lp);
  oscShimmer.connect(shimmerG).connect(lp);
  lp.connect(g);
  connectWithReverb(ctx, g, out, reverbNode, opts.reverbSend ?? 0.36, cleanup);

  trackSource(oscMain, cleanup);
  trackSource(oscDetune);
  trackSource(oscShimmer);
  oscMain.start(t0);
  oscDetune.start(t0);
  oscShimmer.start(t0);
  oscMain.stop(t0 + dur + 0.04);
  oscDetune.stop(t0 + dur + 0.04);
  oscShimmer.stop(t0 + dur + 0.04);
}

// ============================================================================
// 1. ABILITY & ULTIMATE SYNTHESIS (VALORANT-STYLE LAYERED FOLEY + RADIANT)
// ============================================================================

export function synthAbilitySfx(env: RichAudioEnv, type: AbilityAudioKind): void {
  const { now } = env;

  if (type === 'dash') {
    // Pressurized wind-shearing burst (Jett Tailwind / Neon burst)
    spawnSubImpact(env, { fStart: 195, fEnd: 54, dur: 0.22, amp: 0.3, attack: 0.008, reverbSend: 0.2 });
    spawnNoiseLayer(env, {
      dur: 0.34,
      filterType: 'bandpass',
      freqStart: 420,
      freqEnd: 3400,
      q: 1.5,
      amp: 0.32,
      attack: 0.018,
      usePink: false,
      reverbSend: 0.38,
    });
    spawnNoiseLayer(env, {
      t0: now + 0.06,
      dur: 0.32,
      filterType: 'bandpass',
      freqStart: 2200,
      freqEnd: 520,
      q: 1.1,
      amp: 0.24,
      attack: 0.015,
      usePink: true,
      reverbSend: 0.3,
    });
    spawnRadiantVoice(env, {
      freq: 520,
      freqEnd: 175,
      dur: 0.26,
      amp: 0.14,
      filterStart: 3600,
      filterEnd: 650,
      reverbSend: 0.32,
    });
    return;
  }

  if (type === 'updraft') {
    // Rising pressurized cyclone gust + bright crystalline lift
    spawnSubImpact(env, { fStart: 120, fEnd: 240, dur: 0.22, amp: 0.24, attack: 0.01 });
    spawnNoiseLayer(env, {
      dur: 0.42,
      filterType: 'bandpass',
      freqStart: 280,
      freqEnd: 4400,
      q: 1.8,
      amp: 0.34,
      attack: 0.024,
      usePink: false,
      reverbSend: 0.42,
    });
    spawnRadiantVoice(env, {
      freq: 330,
      freqEnd: 880,
      dur: 0.34,
      amp: 0.14,
      filterStart: 1400,
      filterEnd: 5200,
      reverbSend: 0.4,
    });
    spawnMetallicPartials(env, {
      t0: now + 0.04,
      freqs: [1318.5, 1975.5],
      dur: 0.26,
      amp: 0.09,
      pitchDrop: 1.18,
      reverbSend: 0.35,
    });
    return;
  }

  if (type === 'smoke') {
    // Hollow vacuum-pop + billowing velvet vapor expansion
    spawnSubImpact(env, {
      fStart: 165,
      fEnd: 44,
      dur: 0.28,
      amp: 0.32,
      attack: 0.008,
      reverbSend: 0.25,
    });
    spawnNoiseLayer(env, {
      dur: 0.62,
      filterType: 'lowpass',
      freqStart: 2400,
      freqEnd: 320,
      q: 0.9,
      amp: 0.34,
      attack: 0.032,
      usePink: true,
      reverbSend: 0.42,
    });
    spawnNoiseLayer(env, {
      dur: 0.14,
      filterType: 'bandpass',
      freqStart: 1650,
      freqEnd: 680,
      q: 2.2,
      amp: 0.18,
      attack: 0.005,
      usePink: false,
      reverbSend: 0.25,
    });
    spawnRadiantVoice(env, {
      t0: now + 0.02,
      freq: 220,
      freqEnd: 146.83,
      dur: 0.46,
      amp: 0.085,
      filterStart: 1200,
      filterEnd: 380,
      reverbSend: 0.45,
    });
    return;
  }

  if (type === 'recon') {
    // Iconic VALORANT sonar-radar sweep with metallic ping & echoing shimmer
    spawnMetallicPartials(env, {
      freqs: [1760, 2637, 4186],
      dur: 0.28,
      amp: 0.16,
      pitchDrop: 0.97,
      reverbSend: 0.52,
    });
    spawnRadiantVoice(env, {
      freq: 493.88,
      freqEnd: 1174.66,
      dur: 0.48,
      amp: 0.15,
      filterStart: 1800,
      filterEnd: 6200,
      reverbSend: 0.56,
    });
    spawnNoiseLayer(env, {
      dur: 0.38,
      filterType: 'bandpass',
      freqStart: 900,
      freqEnd: 3800,
      q: 4.0,
      amp: 0.12,
      attack: 0.02,
      usePink: false,
      reverbSend: 0.45,
    });
    // Secondary radar echo pulse (+155ms)
    spawnMetallicPartials(env, {
      t0: now + 0.155,
      freqs: [1174.66, 2349.32],
      dur: 0.42,
      amp: 0.12,
      pitchDrop: 0.99,
      reverbSend: 0.62,
    });
    return;
  }

  if (type === 'flash') {
    // Sharp crystalline plasma burst + radiant bell crack
    spawnSubImpact(env, { fStart: 280, fEnd: 74, dur: 0.16, amp: 0.26, attack: 0.003 });
    spawnNoiseLayer(env, {
      dur: 0.24,
      filterType: 'bandpass',
      freqStart: 3800,
      freqEnd: 1100,
      q: 1.4,
      amp: 0.32,
      attack: 0.003,
      usePink: false,
      reverbSend: 0.48,
    });
    spawnMetallicPartials(env, {
      freqs: [2489, 3729, 5588],
      dur: 0.32,
      amp: 0.18,
      pitchDrop: 0.72,
      wave: 'triangle',
      reverbSend: 0.55,
    });
    return;
  }

  if (type === 'heal') {
    // Lush crystalline emerald harmonic bloom (ascending A major 9 shimmer)
    const notes = [440.0, 554.37, 659.25, 880.0, 987.77];
    notes.forEach((f, idx) => {
      spawnRadiantVoice(env, {
        t0: now + idx * 0.042,
        freq: f,
        dur: 0.52 - idx * 0.03,
        amp: idx === 0 ? 0.11 : 0.085,
        filterStart: 3200,
        filterEnd: 1100,
        shimmerMult: 2.0,
        attack: 0.015,
        reverbSend: 0.56,
      });
    });
    spawnNoiseLayer(env, {
      dur: 0.48,
      filterType: 'bandpass',
      freqStart: 1400,
      freqEnd: 3600,
      q: 1.4,
      amp: 0.09,
      attack: 0.05,
      usePink: true,
      reverbSend: 0.5,
    });
    return;
  }

  if (type === 'wall') {
    // Crystalline Radianite ice/barrier rise: heavy lock thud + crystal crackle + glacial chord
    spawnSubImpact(env, {
      fStart: 130,
      fEnd: 38,
      dur: 0.36,
      amp: 0.34,
      attack: 0.008,
      reverbSend: 0.3,
    });
    spawnNoiseLayer(env, {
      dur: 0.44,
      filterType: 'bandpass',
      freqStart: 780,
      freqEnd: 4600,
      q: 2.2,
      amp: 0.24,
      attack: 0.012,
      usePink: false,
      reverbSend: 0.48,
    });
    [293.66, 440.0, 587.33, 880.0].forEach((f, idx) => {
      spawnMetallicPartials(env, {
        t0: now + idx * 0.032,
        freqs: [f, f * 2.756],
        dur: 0.46,
        amp: 0.11,
        pitchDrop: 1.02,
        wave: 'triangle',
        reverbSend: 0.52,
      });
    });
    return;
  }

  // 'shock' — Punchy arc-plasma / explosive detonation
  spawnSubImpact(env, {
    fStart: 155,
    fEnd: 30,
    dur: 0.44,
    amp: 0.42,
    attack: 0.004,
    reverbSend: 0.36,
  });
  spawnNoiseLayer(env, {
    dur: 0.36,
    filterType: 'bandpass',
    freqStart: 2200,
    freqEnd: 260,
    q: 1.0,
    amp: 0.34,
    attack: 0.004,
    usePink: true,
    reverbSend: 0.44,
  });
  spawnNoiseLayer(env, {
    dur: 0.16,
    filterType: 'highpass',
    freqStart: 2800,
    freqEnd: 900,
    q: 1.4,
    amp: 0.22,
    attack: 0.002,
    usePink: false,
    reverbSend: 0.4,
  });
  spawnRadiantVoice(env, {
    freq: 260,
    freqEnd: 62,
    dur: 0.36,
    amp: 0.19,
    filterStart: 4200,
    filterEnd: 340,
    reverbSend: 0.42,
  });
  spawnMetallicPartials(env, {
    freqs: [1480, 2217, 3520],
    dur: 0.26,
    amp: 0.12,
    pitchDrop: 0.84,
    reverbSend: 0.5,
  });
}

export function synthUltimateActivationSfx(env: RichAudioEnv, isAlly: boolean): void {
  const { now } = env;

  // 1. Pressurized radiant air-intake whoosh leading immediately into the drop
  spawnNoiseLayer(env, {
    dur: 0.26,
    filterType: 'bandpass',
    freqStart: 320,
    freqEnd: 4200,
    q: 1.6,
    amp: 0.24,
    attack: 0.08,
    usePink: false,
    reverbSend: 0.5,
  });

  // 2. Massive cinematic 808 seismic sub-bass drop
  spawnSubImpact(env, {
    fStart: isAlly ? 138 : 122,
    fEnd: 32,
    dur: 1.08,
    amp: 0.48,
    attack: 0.02,
    reverbSend: 0.32,
  });

  // 3. Sharp metallic Radianite gong/anvil strike on activation
  spawnMetallicPartials(env, {
    t0: now + 0.015,
    freqs: isAlly ? [880, 1760, 2637, 4186] : [784, 1480, 2217, 3520],
    dur: 0.72,
    amp: 0.17,
    pitchDrop: 0.96,
    wave: 'triangle',
    reverbSend: 0.65,
  });

  // 4. Stacked VALORANT Radiant brass/synth power chord
  // Ally = heroic open A5 / Em9 radiant rise; Enemy = menacing dark diminished/tritone surge
  const chord = isAlly
    ? [110.0, 220.0, 329.63, 440.0, 659.25]
    : [98.0, 196.0, 277.18, 392.0, 554.37];
  chord.forEach((freq, idx) => {
    spawnRadiantVoice(env, {
      t0: now + 0.03 + idx * 0.042,
      freq: freq * 0.96,
      freqEnd: freq,
      dur: 1.18 - idx * 0.05,
      amp: idx === 0 ? 0.14 : 0.105,
      filterStart: isAlly ? 4400 : 3200,
      filterEnd: isAlly ? 1100 : 620,
      detuneRatio: 1.006,
      shimmerMult: isAlly ? 2.0 : 1.5,
      attack: 0.055,
      reverbSend: 0.62,
    });
  });

  // 5. Soaring crystalline high shimmer tail
  spawnNoiseLayer(env, {
    t0: now + 0.05,
    dur: 0.72,
    filterType: 'bandpass',
    freqStart: isAlly ? 4800 : 3100,
    freqEnd: isAlly ? 2200 : 1100,
    q: 2.4,
    amp: 0.11,
    attack: 0.08,
    usePink: false,
    reverbSend: 0.65,
  });
}

// ============================================================================
// 2. WORLD, COMBAT, SPIKE & IMPACT FOLEY
// ============================================================================

export function synthBarrierDropSfx(env: RichAudioEnv): void {
  const { now } = env;
  // Energy barrier depower sweep + glass dissolve shimmer + crisp tactical GO pulse
  spawnSubImpact(env, {
    fStart: 145,
    fEnd: 46,
    dur: 0.56,
    amp: 0.34,
    attack: 0.015,
    reverbSend: 0.38,
  });
  spawnNoiseLayer(env, {
    dur: 0.52,
    filterType: 'bandpass',
    freqStart: 3600,
    freqEnd: 420,
    q: 1.5,
    amp: 0.24,
    attack: 0.012,
    usePink: false,
    reverbSend: 0.55,
  });
  [659.25, 493.88, 329.63].forEach((freq, idx) => {
    spawnRadiantVoice(env, {
      t0: now + idx * 0.036,
      freq,
      freqEnd: freq * 0.52,
      dur: 0.58,
      amp: 0.13 / (idx * 0.35 + 1),
      filterStart: 4200,
      filterEnd: 620,
      reverbSend: 0.55,
    });
  });
  // Crisp glass-energy release ping
  spawnMetallicPartials(env, {
    t0: now + 0.04,
    freqs: [1318.5, 1975.5, 2637.0],
    dur: 0.44,
    amp: 0.13,
    pitchDrop: 0.98,
    reverbSend: 0.58,
  });
}

export function synthSpikeBeepSfx(env: RichAudioEnv, urgent: boolean): void {
  const { now } = env;
  const f = urgent ? 1318.51 : 880.0;
  // Micro electronic switch click
  spawnNoiseLayer(env, {
    dur: 0.014,
    filterType: 'bandpass',
    freqStart: urgent ? 4600 : 3400,
    q: 2.8,
    amp: urgent ? 0.12 : 0.08,
    attack: 0.001,
    usePink: false,
  });
  // Dual-harmonic Radianite piezo pulse + faint casing partial
  spawnMetallicPartials(env, {
    t0: now,
    freqs: [f, f * 2.0, f * 2.76],
    dur: urgent ? 0.115 : 0.105,
    amp: urgent ? 0.24 : 0.17,
    pitchDrop: urgent ? 0.992 : 0.996,
    wave: 'sine',
    reverbSend: urgent ? 0.32 : 0.24,
  });
}

export function synthSpikeExplodeSfx(env: RichAudioEnv): void {
  const { now } = env;
  // Stage 1: Vacuum implosion snap & rising radianite crack
  spawnNoiseLayer(env, {
    dur: 0.08,
    filterType: 'bandpass',
    freqStart: 620,
    freqEnd: 4800,
    q: 2.0,
    amp: 0.36,
    attack: 0.008,
    usePink: false,
    reverbSend: 0.4,
  });

  // Stage 2: Monumental Radianite seismic detonation (+0.035s)
  const tBoom = now + 0.035;
  spawnSubImpact(env, {
    t0: tBoom,
    fStart: 125,
    fEnd: 22,
    dur: 1.75,
    amp: 0.72,
    attack: 0.01,
    reverbSend: 0.48,
  });
  spawnNoiseLayer(env, {
    t0: tBoom,
    dur: 1.65,
    filterType: 'lowpass',
    freqStart: 1250,
    freqEnd: 65,
    q: 0.85,
    amp: 0.68,
    attack: 0.008,
    usePink: true,
    reverbSend: 0.62,
  });
  spawnNoiseLayer(env, {
    t0: tBoom,
    dur: 0.65,
    filterType: 'bandpass',
    freqStart: 3200,
    freqEnd: 420,
    q: 1.1,
    amp: 0.36,
    attack: 0.004,
    usePink: false,
    reverbSend: 0.58,
  });
  // Radiant shockwave metallic ring resonance
  spawnRadiantVoice(env, {
    t0: tBoom,
    freq: 146.83,
    freqEnd: 55.0,
    dur: 1.45,
    amp: 0.24,
    filterStart: 2200,
    filterEnd: 180,
    reverbSend: 0.65,
  });
  spawnMetallicPartials(env, {
    t0: tBoom + 0.01,
    freqs: [440, 880, 1480],
    dur: 0.95,
    amp: 0.16,
    pitchDrop: 0.64,
    wave: 'triangle',
    reverbSend: 0.62,
  });
}

export function synthImpactSurfaceSfx(
  env: RichAudioEnv,
  material: ImpactMaterialKind,
  gainAtten: number,
  onDone?: () => void
): void {
  const { now } = env;
  if (material === 'metal') {
    const baseF = 2450 + Math.random() * 680;
    spawnNoiseLayer(env, {
      dur: 0.045,
      filterType: 'highpass',
      freqStart: 3600,
      amp: 0.22 * gainAtten,
      attack: 0.002,
      usePink: false,
    });
    spawnMetallicPartials(env, {
      freqs: [baseF, baseF * 1.56, baseF * 2.34],
      dur: 0.19,
      amp: 0.18 * gainAtten,
      pitchDrop: 0.56,
      wave: 'triangle',
      reverbSend: 0.28,
      onDone,
    });
    return;
  }

  if (material === 'wood') {
    spawnSubImpact(env, {
      fStart: 245 + Math.random() * 45,
      fEnd: 88,
      dur: 0.075,
      amp: 0.22 * gainAtten,
      type: 'triangle',
      attack: 0.002,
    });
    spawnNoiseLayer(env, {
      dur: 0.085,
      filterType: 'bandpass',
      freqStart: 880 + Math.random() * 180,
      freqEnd: 540,
      q: 2.2,
      amp: 0.22 * gainAtten,
      attack: 0.002,
      usePink: true,
      reverbSend: 0.14,
      onDone,
    });
    return;
  }

  if (material === 'flesh') {
    spawnSubImpact(env, {
      fStart: 195,
      fEnd: 62,
      dur: 0.068,
      amp: 0.26 * gainAtten,
      attack: 0.002,
    });
    spawnNoiseLayer(env, {
      dur: 0.072,
      filterType: 'bandpass',
      freqStart: 1120,
      freqEnd: 460,
      q: 1.5,
      amp: 0.24 * gainAtten,
      attack: 0.002,
      usePink: true,
      onDone,
    });
    return;
  }

  // 'concrete' — stone crack + masonry grit + micro gravel scatter
  spawnNoiseLayer(env, {
    dur: 0.036,
    filterType: 'bandpass',
    freqStart: 3150 + Math.random() * 500,
    q: 1.6,
    amp: 0.21 * gainAtten,
    attack: 0.0015,
    usePink: false,
  });
  spawnNoiseLayer(env, {
    dur: 0.095,
    filterType: 'lowpass',
    freqStart: 1750,
    freqEnd: 520,
    amp: 0.2 * gainAtten,
    attack: 0.002,
    usePink: true,
    reverbSend: 0.18,
  });
  spawnNoiseLayer(env, {
    t0: now + 0.042,
    dur: 0.068,
    filterType: 'bandpass',
    freqStart: 2400,
    q: 2.4,
    amp: 0.075 * gainAtten,
    attack: 0.004,
    usePink: false,
    onDone,
  });
}

export function synthShellClinkSfx(env: RichAudioEnv): void {
  const { now } = env;
  const base = 4600 + Math.random() * 1100;
  [
    { dt: 0, amp: 0.048, scale: 1.0, dur: 0.044 },
    { dt: 0.052, amp: 0.03, scale: 0.94, dur: 0.036 },
    { dt: 0.094, amp: 0.017, scale: 0.9, dur: 0.028 },
  ].forEach((b) => {
    spawnMetallicPartials(env, {
      t0: now + b.dt,
      freqs: [base * b.scale, base * b.scale * 1.54, base * b.scale * 2.08],
      dur: b.dur,
      amp: b.amp,
      pitchDrop: 0.92,
      reverbSend: 0.16,
    });
  });
}

export function synthLandGearSfx(
  env: RichAudioEnv,
  surface: FootstepSurface,
  gainAtten: number,
  onDone?: () => void
): void {
  const { now } = env;
  // Heavy twin-boot impact thud
  spawnSubImpact(env, {
    fStart: surface === 'wood' ? 158 : surface === 'metal' ? 185 : 124,
    fEnd: 34,
    dur: 0.135,
    amp: 0.34 * gainAtten,
    attack: 0.004,
    reverbSend: 0.18,
  });
  // Surface grit & rubber slap
  spawnNoiseLayer(env, {
    dur: 0.125,
    filterType: 'lowpass',
    freqStart: surface === 'sand' ? 2400 : surface === 'metal' ? 1900 : 1050,
    freqEnd: 340,
    amp: 0.25 * gainAtten,
    attack: 0.004,
    usePink: true,
    reverbSend: 0.15,
  });
  // Tactical vest / gear cloth rustle (+18ms)
  spawnNoiseLayer(env, {
    t0: now + 0.018,
    dur: 0.115,
    filterType: 'bandpass',
    freqStart: 1650,
    freqEnd: 780,
    q: 1.3,
    amp: 0.095 * gainAtten,
    attack: 0.012,
    usePink: true,
    onDone,
  });
}

export function synthBuyConfirmSfx(env: RichAudioEnv): void {
  const { now } = env;
  // Tactile mechanical latch click + subtle sub confirmation + glassy radiant chime
  spawnNoiseLayer(env, {
    dur: 0.026,
    filterType: 'bandpass',
    freqStart: 2800,
    q: 2.6,
    amp: 0.12,
    attack: 0.002,
    usePink: false,
  });
  spawnSubImpact(env, { fStart: 185, fEnd: 82, dur: 0.065, amp: 0.14, attack: 0.003 });
  spawnMetallicPartials(env, {
    t0: now,
    freqs: [783.99, 1567.98],
    dur: 0.12,
    amp: 0.13,
    pitchDrop: 1.0,
    wave: 'triangle',
    reverbSend: 0.24,
  });
  spawnMetallicPartials(env, {
    t0: now + 0.044,
    freqs: [1174.66, 2349.32, 3520.0],
    dur: 0.22,
    amp: 0.15,
    pitchDrop: 1.0,
    wave: 'triangle',
    reverbSend: 0.34,
  });
}

export function synthPingSfx(env: RichAudioEnv, urgent: boolean): void {
  const { now } = env;
  const freqs = urgent ? [1174.66, 1567.98, 1760.0] : [880.0, 1318.51];
  const step = urgent ? 0.055 : 0.062;
  spawnNoiseLayer(env, {
    dur: 0.014,
    filterType: 'bandpass',
    freqStart: 4200,
    q: 3.0,
    amp: 0.08,
    attack: 0.001,
    usePink: false,
  });
  freqs.forEach((f, idx) => {
    spawnMetallicPartials(env, {
      t0: now + idx * step,
      freqs: [f, f * 2.0, f * 3.0],
      dur: idx === freqs.length - 1 ? 0.28 : 0.14,
      amp: urgent ? 0.16 : 0.135,
      pitchDrop: 0.996,
      wave: 'sine',
      reverbSend: 0.42,
    });
  });
}

export function synthEmptyClickSfx(env: RichAudioEnv): void {
  const { now } = env;
  // Crisp steel firing-pin snap + hollow receiver click
  spawnNoiseLayer(env, {
    dur: 0.018,
    filterType: 'bandpass',
    freqStart: 3600,
    q: 3.2,
    amp: 0.16,
    attack: 0.001,
    usePink: false,
  });
  spawnMetallicPartials(env, {
    t0: now,
    freqs: [2480, 4420, 6200],
    dur: 0.036,
    amp: 0.12,
    pitchDrop: 0.72,
    wave: 'triangle',
  });
  spawnSubImpact(env, {
    t0: now + 0.005,
    fStart: 540,
    fEnd: 210,
    dur: 0.032,
    amp: 0.11,
    type: 'triangle',
    attack: 0.002,
  });
}

export function synthWeaponPickupSfx(env: RichAudioEnv): void {
  const { now } = env;
  // Sling/fabric grab + polymer receiver clack + crisp slide metallic snap
  spawnNoiseLayer(env, {
    dur: 0.095,
    filterType: 'bandpass',
    freqStart: 1200,
    freqEnd: 680,
    q: 1.4,
    amp: 0.14,
    attack: 0.008,
    usePink: true,
  });
  spawnSubImpact(env, {
    t0: now + 0.02,
    fStart: 240,
    fEnd: 88,
    dur: 0.07,
    amp: 0.17,
    type: 'triangle',
    attack: 0.003,
  });
  spawnMetallicPartials(env, {
    t0: now + 0.055,
    freqs: [1880, 3250, 4950],
    dur: 0.085,
    amp: 0.12,
    pitchDrop: 0.85,
    wave: 'triangle',
    reverbSend: 0.18,
  });
}

export function synthFlashTinnitusSfx(env: RichAudioEnv, intensity: number): void {
  const { ctx, out, now, reverbNode, trackSource } = env;
  const clamped = Math.max(0.25, Math.min(1.0, intensity));
  const dur = 1.55 + clamped * 1.45;

  // Sharp flashbang shock pop + chest thump
  spawnSubImpact(env, { fStart: 210, fEnd: 46, dur: 0.18, amp: 0.3 * clamped, attack: 0.003 });
  spawnNoiseLayer(env, {
    dur: 0.28,
    filterType: 'bandpass',
    freqStart: 2250,
    freqEnd: 780,
    q: 1.2,
    amp: 0.34 * clamped,
    attack: 0.003,
    usePink: false,
    reverbSend: 0.45,
  });

  // Dual-oscillator ringing with realistic subtle detune beating
  [3680, 3955].forEach((f, idx) => {
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(f, now);
    osc.frequency.exponentialRampToValueAtTime(f * 0.935, now + dur);

    const g = ctx.createGain();
    const peak = (idx === 0 ? 0.13 : 0.075) * clamped;
    g.gain.setValueAtTime(0.0008, now);
    g.gain.linearRampToValueAtTime(peak, now + 0.035);
    g.gain.setValueAtTime(peak * 0.86, now + dur * 0.34);
    g.gain.exponentialRampToValueAtTime(0.0006, now + dur);

    const cleanup: AudioNode[] = [g];
    connectWithReverb(ctx, g, out, reverbNode, idx === 0 ? 0.25 : 0, cleanup);
    osc.connect(g);
    trackSource(osc, cleanup);
    osc.start(now);
    osc.stop(now + dur + 0.04);
  });
}

export function synthTrapwireHumSfx(env: RichAudioEnv): void {
  const { ctx, out, now, trackSource } = env;
  // Eerie dual-detuned cyber-wire electric hum + faint high-voltage capacitor buzz
  [118, 121.5].forEach((baseF, idx) => {
    const osc = ctx.createOscillator();
    osc.type = idx === 0 ? 'sawtooth' : 'triangle';
    osc.frequency.setValueAtTime(baseF, now);
    osc.frequency.linearRampToValueAtTime(baseF + 7, now + 0.36);
    osc.frequency.linearRampToValueAtTime(baseF - 3, now + 0.72);
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(idx === 0 ? 250 : 520, now);
    bp.Q.value = 3.4;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0008, now);
    g.gain.linearRampToValueAtTime(idx === 0 ? 0.052 : 0.028, now + 0.12);
    g.gain.exponentialRampToValueAtTime(0.0008, now + 0.72);
    osc.connect(bp).connect(g).connect(out);
    trackSource(osc, [bp, g]);
    osc.start(now);
    osc.stop(now + 0.76);
  });
  spawnNoiseLayer(env, {
    dur: 0.62,
    filterType: 'bandpass',
    freqStart: 4200,
    freqEnd: 3100,
    q: 6.0,
    amp: 0.016,
    attack: 0.14,
    usePink: false,
  });
}

// ============================================================================
// 3. SLEEK VALORANT UI & MATCH FANFARE SFX
// ============================================================================

export function synthUiClickSfx(env: RichAudioEnv, positive: boolean): void {
  // Tactile titanium-glass micro-tick + clean damped harmonic
  spawnNoiseLayer(env, {
    dur: 0.014,
    filterType: 'bandpass',
    freqStart: positive ? 3800 : 1850,
    q: 2.5,
    amp: 0.095,
    attack: 0.001,
    usePink: false,
  });
  spawnMetallicPartials(env, {
    freqs: positive ? [880, 1760, 2640] : [310, 465],
    dur: positive ? 0.072 : 0.085,
    amp: positive ? 0.11 : 0.1,
    pitchDrop: positive ? 0.96 : 0.82,
    wave: 'triangle',
    reverbSend: positive ? 0.18 : 0.08,
  });
}

export function synthUiHoverSfx(env: RichAudioEnv): void {
  // Subtle refined air-glass tick (pleasant, never sharp or fatiguing)
  spawnNoiseLayer(env, {
    dur: 0.011,
    filterType: 'bandpass',
    freqStart: 4600,
    q: 3.2,
    amp: 0.024,
    attack: 0.001,
    usePink: false,
  });
  spawnMetallicPartials(env, {
    freqs: [1280, 2560],
    dur: 0.032,
    amp: 0.028,
    pitchDrop: 0.88,
    wave: 'sine',
  });
}

export function synthUiBackSfx(env: RichAudioEnv): void {
  spawnNoiseLayer(env, {
    dur: 0.028,
    filterType: 'bandpass',
    freqStart: 2200,
    freqEnd: 900,
    q: 2.0,
    amp: 0.065,
    attack: 0.002,
    usePink: true,
  });
  spawnMetallicPartials(env, {
    freqs: [466.16, 698.46],
    dur: 0.095,
    amp: 0.09,
    pitchDrop: 0.62,
    wave: 'triangle',
    reverbSend: 0.14,
  });
}

export function synthUiConfirmSfx(env: RichAudioEnv): void {
  const { now } = env;
  spawnNoiseLayer(env, {
    dur: 0.02,
    filterType: 'bandpass',
    freqStart: 4000,
    q: 2.8,
    amp: 0.085,
    attack: 0.001,
    usePink: false,
  });
  [
    { dt: 0, freqs: [587.33, 1174.66], dur: 0.11, amp: 0.11 },
    { dt: 0.044, freqs: [880.0, 1760.0, 2637.0], dur: 0.22, amp: 0.13 },
  ].forEach((n) => {
    spawnMetallicPartials(env, {
      t0: now + n.dt,
      freqs: n.freqs,
      dur: n.dur,
      amp: n.amp,
      pitchDrop: 0.995,
      wave: 'triangle',
      reverbSend: 0.34,
    });
  });
}

export function synthMatchFoundSfx(env: RichAudioEnv): void {
  const { now } = env;
  // Iconic VALORANT Match Found: deep sub impact + bold resonant horn triad + shimmer
  spawnSubImpact(env, {
    fStart: 132,
    fEnd: 38,
    dur: 0.68,
    amp: 0.36,
    attack: 0.012,
    reverbSend: 0.32,
  });
  spawnNoiseLayer(env, {
    dur: 0.32,
    filterType: 'bandpass',
    freqStart: 1400,
    freqEnd: 4600,
    q: 2.2,
    amp: 0.14,
    attack: 0.02,
    usePink: false,
    reverbSend: 0.48,
  });
  [440.0, 659.25, 880.0].forEach((freq, idx) => {
    spawnRadiantVoice(env, {
      t0: now + idx * 0.058,
      freq,
      dur: 0.66 - idx * 0.04,
      amp: 0.125,
      filterStart: 4200,
      filterEnd: 880,
      attack: 0.014,
      reverbSend: 0.56,
    });
  });
  spawnMetallicPartials(env, {
    t0: now + 0.115,
    freqs: [1760, 2637, 3520],
    dur: 0.48,
    amp: 0.11,
    reverbSend: 0.54,
  });
}

export function synthAgentLockInSfx(env: RichAudioEnv): void {
  const { now } = env;
  // Heavy lock slam + steel latch click + radiant 4-note lock-in flourish
  spawnSubImpact(env, {
    fStart: 160,
    fEnd: 44,
    dur: 0.34,
    amp: 0.34,
    attack: 0.005,
    reverbSend: 0.25,
  });
  spawnNoiseLayer(env, {
    dur: 0.055,
    filterType: 'bandpass',
    freqStart: 2800,
    freqEnd: 1200,
    q: 2.4,
    amp: 0.18,
    attack: 0.002,
    usePink: false,
    reverbSend: 0.28,
  });
  [329.63, 493.88, 659.25, 987.77].forEach((freq, idx) => {
    spawnRadiantVoice(env, {
      t0: now + idx * 0.036,
      freq,
      dur: 0.44 + idx * 0.05,
      amp: idx === 3 ? 0.13 : 0.1,
      filterStart: 4600,
      filterEnd: 1100,
      attack: 0.008,
      reverbSend: 0.52,
    });
  });
}

export function synthRoundResultSfx(env: RichAudioEnv, victory: boolean): void {
  const { now } = env;
  spawnSubImpact(env, {
    fStart: victory ? 124 : 96,
    fEnd: victory ? 42 : 30,
    dur: victory ? 0.82 : 0.95,
    amp: victory ? 0.34 : 0.32,
    attack: 0.015,
    reverbSend: 0.34,
  });
  if (victory) {
    spawnNoiseLayer(env, {
      t0: now + 0.04,
      dur: 0.55,
      filterType: 'bandpass',
      freqStart: 3200,
      freqEnd: 6200,
      q: 1.8,
      amp: 0.085,
      attack: 0.06,
      usePink: false,
      reverbSend: 0.58,
    });
  }
  const notes = victory
    ? [329.63, 392.0, 493.88, 659.25]
    : [329.63, 293.66, 246.94, 196.0];
  notes.forEach((freq, idx) => {
    const isLast = idx === notes.length - 1;
    spawnRadiantVoice(env, {
      t0: now + idx * (victory ? 0.09 : 0.12),
      freq,
      dur: isLast ? 1.15 : 0.48,
      amp: victory ? (isLast ? 0.17 : 0.13) : 0.12,
      filterStart: victory ? 4800 : 2100,
      filterEnd: victory ? 1150 : 380,
      shimmerMult: victory ? 2.0 : 1.5,
      reverbSend: 0.58,
    });
    if (victory && isLast) {
      spawnMetallicPartials(env, {
        t0: now + idx * 0.09,
        freqs: [freq * 2.0, freq * 3.0],
        dur: 0.9,
        amp: 0.12,
        reverbSend: 0.62,
      });
    }
  });
}

export function synthFirstBloodSfx(env: RichAudioEnv): void {
  const { now } = env;
  // Sharp razor slash + heavy chest thump + dramatic radiant power-fifth sting
  spawnSubImpact(env, {
    fStart: 145,
    fEnd: 40,
    dur: 0.38,
    amp: 0.34,
    attack: 0.005,
    reverbSend: 0.3,
  });
  spawnNoiseLayer(env, {
    dur: 0.16,
    filterType: 'bandpass',
    freqStart: 4800,
    freqEnd: 1200,
    q: 2.2,
    amp: 0.2,
    attack: 0.003,
    usePink: false,
    reverbSend: 0.46,
  });
  [392.0, 587.33, 783.99].forEach((freq, idx) => {
    spawnRadiantVoice(env, {
      t0: now + idx * 0.032,
      freq,
      dur: 0.52,
      amp: 0.125,
      filterStart: 4600,
      filterEnd: 920,
      attack: 0.008,
      reverbSend: 0.54,
    });
  });
}

export function synthClutchFanfareSfx(env: RichAudioEnv): void {
  const { now } = env;
  spawnSubImpact(env, {
    fStart: 128,
    fEnd: 40,
    dur: 0.92,
    amp: 0.38,
    attack: 0.015,
    reverbSend: 0.35,
  });
  [440.0, 554.37, 659.25, 880.0, 1108.73].forEach((freq, idx) => {
    const isLast = idx === 4;
    spawnRadiantVoice(env, {
      t0: now + idx * 0.064,
      freq,
      dur: isLast ? 1.1 : 0.62,
      amp: isLast ? 0.15 : 0.115,
      filterStart: 5200,
      filterEnd: 1150,
      reverbSend: 0.6,
    });
  });
  spawnMetallicPartials(env, {
    t0: now + 0.26,
    freqs: [1760, 2217.46, 2637.02],
    dur: 0.85,
    amp: 0.11,
    reverbSend: 0.64,
  });
}

export function synthAceFanfareSfx(env: RichAudioEnv): void {
  const { now } = env;
  // Monumental VALORANT ACE fanfare with double sub impact + stacked radiant brass + crystal wash
  spawnSubImpact(env, {
    fStart: 136,
    fEnd: 34,
    dur: 0.85,
    amp: 0.44,
    attack: 0.01,
    reverbSend: 0.38,
  });
  spawnSubImpact(env, {
    t0: now + 0.28,
    fStart: 148,
    fEnd: 32,
    dur: 1.15,
    amp: 0.48,
    attack: 0.012,
    reverbSend: 0.42,
  });
  spawnNoiseLayer(env, {
    t0: now + 0.24,
    dur: 0.82,
    filterType: 'bandpass',
    freqStart: 3600,
    freqEnd: 7400,
    q: 1.6,
    amp: 0.13,
    attack: 0.06,
    usePink: false,
    reverbSend: 0.68,
  });
  [523.25, 659.25, 783.99, 1046.5, 1318.51].forEach((freq, idx) => {
    const isLast = idx === 4;
    spawnRadiantVoice(env, {
      t0: now + idx * 0.07,
      freq,
      dur: isLast ? 1.38 : 0.78,
      amp: isLast ? 0.165 : 0.125,
      filterStart: 5800,
      filterEnd: 1200,
      reverbSend: 0.64,
    });
  });
  // Triumphant radiant chord bloom at peak
  [261.63, 392.0, 523.25, 783.99].forEach((freq) => {
    spawnRadiantVoice(env, {
      t0: now + 0.28,
      freq,
      dur: 1.35,
      amp: 0.095,
      filterStart: 4200,
      filterEnd: 920,
      reverbSend: 0.65,
    });
  });
}

export function synthMatchEndFanfareSfx(env: RichAudioEnv, won: boolean): void {
  const { now } = env;
  spawnSubImpact(env, {
    fStart: won ? 132 : 98,
    fEnd: won ? 36 : 26,
    dur: 1.35,
    amp: 0.42,
    attack: 0.02,
    reverbSend: 0.42,
  });
  const notes = won
    ? [261.63, 329.63, 392.0, 523.25, 659.25]
    : [293.66, 261.63, 220.0, 174.61];
  notes.forEach((freq, idx) => {
    const isLast = idx === notes.length - 1;
    spawnRadiantVoice(env, {
      t0: now + idx * (won ? 0.095 : 0.145),
      freq,
      dur: isLast ? 1.65 : 0.95,
      amp: won ? (isLast ? 0.16 : 0.125) : 0.115,
      filterStart: won ? 4600 : 1850,
      filterEnd: won ? 980 : 320,
      shimmerMult: won ? 2.0 : 1.5,
      reverbSend: 0.64,
    });
  });
  if (won) {
    spawnMetallicPartials(env, {
      t0: now + 0.38,
      freqs: [1046.5, 1318.51, 1567.98, 2093.0],
      dur: 1.25,
      amp: 0.1,
      reverbSend: 0.66,
    });
  }
}
