import { WeaponId } from './types';
import {
  ALL_SOUND_SLOT_IDS,
  DiscoveredLocalSound,
  ImportedAudioCandidate,
  KILL_SLOT_IDS,
  SoundSlotId,
  SoundSlotRuntimeState,
  SoundTrimConfig,
  clearAllSoundSlotsFromIndexedDb,
  deleteSoundSlotFromIndexedDb,
  discoverLocalStaticSounds,
  getWeaponFireSlotId,
  getWeaponReloadSlotId,
  inferAudioTargetFromPath,
  isSupportedAudioFile,
  isValidSoundSlotId,
  loadAllSoundSlotsFromIndexedDb,
  parseWeaponSoundSlot,
  saveSoundSlotToIndexedDb,
  updateSoundSlotTrimInIndexedDb,
} from './soundStore';
import {
  ExportableSoundSlot,
  SoundExportResult,
  exportSoundBankToDeployZip,
} from './soundExporter';

export interface FolderImportSummary {
  assignedSlots: { slotId: SoundSlotId; fileName: string; trimmed: boolean }[];
  compilationFileName: string | null;
  unassignedCandidates: ImportedAudioCandidate[];
  failedFileNames: string[];
  ignoredNonAudioCount: number;
}

export type FootstepSurface = 'concrete' | 'wood' | 'metal' | 'sand';

interface WeaponAudioProfile {
  category: 'pistol' | 'silenced_pistol' | 'smg' | 'silenced_smg' | 'shotgun' | 'rifle' | 'silenced_rifle' | 'marksman' | 'sniper' | 'heavy' | 'knife';
  crackFreq: number;
  crackQ: number;
  crackGain: number;
  crackDur: number;
  bodyStartHz: number;
  bodyEndHz: number;
  bodyGain: number;
  bodyDur: number;
  ringHz: number;
  ringGain: number;
  ringDur: number;
  tailCutoff: number;
  tailGain: number;
  tailDur: number;
  mechDelay?: number;
  mechType?: 'bolt' | 'pump' | 'lever' | 'belt';
  reverbSend: number;
}

const WEAPON_AUDIO_PROFILES: Record<WeaponId, WeaponAudioProfile> = {
  vandal: {
    // Iconic heavy 7.62mm VALORANT Vandal: sharp woody-metallic crack, strong chest thump, hollow receiver ring
    category: 'rifle',
    crackFreq: 3150,
    crackQ: 0.75,
    crackGain: 0.78,
    crackDur: 0.068,
    bodyStartHz: 162,
    bodyEndHz: 42,
    bodyGain: 0.64,
    bodyDur: 0.135,
    ringHz: 790,
    ringGain: 0.19,
    ringDur: 0.085,
    tailCutoff: 2450,
    tailGain: 0.44,
    tailDur: 0.23,
    reverbSend: 0.34,
  },
  phantom: {
    // Iconic suppressed VALORANT Phantom: tight sub-bass thump, pressurized gas puff, crisp bolt tick, minimal tail
    category: 'silenced_rifle',
    crackFreq: 2550,
    crackQ: 1.5,
    crackGain: 0.34,
    crackDur: 0.042,
    bodyStartHz: 132,
    bodyEndHz: 48,
    bodyGain: 0.36,
    bodyDur: 0.078,
    ringHz: 4100,
    ringGain: 0.09,
    ringDur: 0.028,
    tailCutoff: 1450,
    tailGain: 0.16,
    tailDur: 0.095,
    reverbSend: 0.09,
  },
  operator: {
    // Thunderous .50-cal VALORANT Operator: huge shockwave crack, deep sub-boom, echoing tail + iconic bolt rack
    category: 'sniper',
    crackFreq: 3850,
    crackQ: 0.65,
    crackGain: 0.96,
    crackDur: 0.115,
    bodyStartHz: 148,
    bodyEndHz: 28,
    bodyGain: 0.88,
    bodyDur: 0.29,
    ringHz: 510,
    ringGain: 0.24,
    ringDur: 0.16,
    tailCutoff: 3200,
    tailGain: 0.72,
    tailDur: 0.52,
    mechDelay: 0.36,
    mechType: 'bolt',
    reverbSend: 0.62,
  },
  outlaw: {
    // Heavy double-barrel high-caliber sniper crack
    category: 'sniper',
    crackFreq: 3450,
    crackQ: 0.7,
    crackGain: 0.9,
    crackDur: 0.1,
    bodyStartHz: 155,
    bodyEndHz: 32,
    bodyGain: 0.8,
    bodyDur: 0.24,
    ringHz: 620,
    ringGain: 0.2,
    ringDur: 0.12,
    tailCutoff: 2800,
    tailGain: 0.6,
    tailDur: 0.42,
    reverbSend: 0.5,
  },
  marshal: {
    // Crisp snappy lever-action scout rifle + metallic lever cycle
    category: 'sniper',
    crackFreq: 3700,
    crackQ: 0.85,
    crackGain: 0.82,
    crackDur: 0.075,
    bodyStartHz: 175,
    bodyEndHz: 42,
    bodyGain: 0.62,
    bodyDur: 0.17,
    ringHz: 940,
    ringGain: 0.18,
    ringDur: 0.095,
    tailCutoff: 2950,
    tailGain: 0.48,
    tailDur: 0.3,
    mechDelay: 0.26,
    mechType: 'lever',
    reverbSend: 0.42,
  },
  sheriff: {
    // Booming .50 AE VALORANT Sheriff: authoritative cannon slap + metallic cylinder resonance
    category: 'marksman',
    crackFreq: 3400,
    crackQ: 0.75,
    crackGain: 0.84,
    crackDur: 0.08,
    bodyStartHz: 188,
    bodyEndHz: 46,
    bodyGain: 0.66,
    bodyDur: 0.16,
    ringHz: 1120,
    ringGain: 0.2,
    ringDur: 0.11,
    tailCutoff: 2700,
    tailGain: 0.52,
    tailDur: 0.28,
    reverbSend: 0.44,
  },
  guardian: {
    // Punchy heavy semi-auto marksman crack with crisp steel snap
    category: 'marksman',
    crackFreq: 3350,
    crackQ: 0.82,
    crackGain: 0.82,
    crackDur: 0.072,
    bodyStartHz: 172,
    bodyEndHz: 44,
    bodyGain: 0.65,
    bodyDur: 0.145,
    ringHz: 1050,
    ringGain: 0.22,
    ringDur: 0.095,
    tailCutoff: 2650,
    tailGain: 0.46,
    tailDur: 0.25,
    reverbSend: 0.38,
  },
  bulldog: {
    category: 'rifle',
    crackFreq: 2950,
    crackQ: 0.85,
    crackGain: 0.68,
    crackDur: 0.06,
    bodyStartHz: 170,
    bodyEndHz: 48,
    bodyGain: 0.54,
    bodyDur: 0.11,
    ringHz: 880,
    ringGain: 0.14,
    ringDur: 0.07,
    tailCutoff: 2250,
    tailGain: 0.38,
    tailDur: 0.19,
    reverbSend: 0.28,
  },
  ghost: {
    // Iconic suppressed pistol "pfft-thwip"
    category: 'silenced_pistol',
    crackFreq: 2900,
    crackQ: 1.65,
    crackGain: 0.28,
    crackDur: 0.036,
    bodyStartHz: 165,
    bodyEndHz: 62,
    bodyGain: 0.24,
    bodyDur: 0.06,
    ringHz: 4500,
    ringGain: 0.08,
    ringDur: 0.024,
    tailCutoff: 1550,
    tailGain: 0.12,
    tailDur: 0.075,
    reverbSend: 0.07,
  },
  classic: {
    // Dry crisp 9mm pistol snap
    category: 'pistol',
    crackFreq: 3100,
    crackQ: 0.95,
    crackGain: 0.56,
    crackDur: 0.052,
    bodyStartHz: 215,
    bodyEndHz: 58,
    bodyGain: 0.42,
    bodyDur: 0.088,
    ringHz: 1380,
    ringGain: 0.12,
    ringDur: 0.055,
    tailCutoff: 2300,
    tailGain: 0.28,
    tailDur: 0.14,
    reverbSend: 0.22,
  },
  frenzy: {
    // Tight bright machine-pistol staccato
    category: 'pistol',
    crackFreq: 3450,
    crackQ: 1.05,
    crackGain: 0.54,
    crackDur: 0.044,
    bodyStartHz: 235,
    bodyEndHz: 66,
    bodyGain: 0.38,
    bodyDur: 0.072,
    ringHz: 1680,
    ringGain: 0.13,
    ringDur: 0.045,
    tailCutoff: 2400,
    tailGain: 0.25,
    tailDur: 0.12,
    reverbSend: 0.2,
  },
  spectre: {
    // Suppressed rapid SMG thump
    category: 'silenced_smg',
    crackFreq: 2350,
    crackQ: 1.45,
    crackGain: 0.3,
    crackDur: 0.038,
    bodyStartHz: 145,
    bodyEndHz: 54,
    bodyGain: 0.32,
    bodyDur: 0.065,
    ringHz: 3900,
    ringGain: 0.07,
    ringDur: 0.025,
    tailCutoff: 1350,
    tailGain: 0.13,
    tailDur: 0.08,
    reverbSend: 0.08,
  },
  stinger: {
    // High-RPM crisp snappy SMG buzz
    category: 'smg',
    crackFreq: 3650,
    crackQ: 1.1,
    crackGain: 0.56,
    crackDur: 0.042,
    bodyStartHz: 225,
    bodyEndHz: 64,
    bodyGain: 0.38,
    bodyDur: 0.068,
    ringHz: 1850,
    ringGain: 0.14,
    ringDur: 0.045,
    tailCutoff: 2500,
    tailGain: 0.24,
    tailDur: 0.11,
    reverbSend: 0.18,
  },
  bucky: {
    // Deep cavernous 12-gauge blast + pump-action chick-chak
    category: 'shotgun',
    crackFreq: 2100,
    crackQ: 0.65,
    crackGain: 0.88,
    crackDur: 0.11,
    bodyStartHz: 122,
    bodyEndHz: 32,
    bodyGain: 0.84,
    bodyDur: 0.22,
    ringHz: 460,
    ringGain: 0.16,
    ringDur: 0.11,
    tailCutoff: 1900,
    tailGain: 0.62,
    tailDur: 0.34,
    mechDelay: 0.28,
    mechType: 'pump',
    reverbSend: 0.45,
  },
  judge: {
    // Punchy auto-shotgun boom
    category: 'shotgun',
    crackFreq: 2250,
    crackQ: 0.7,
    crackGain: 0.82,
    crackDur: 0.092,
    bodyStartHz: 128,
    bodyEndHz: 36,
    bodyGain: 0.78,
    bodyDur: 0.18,
    ringHz: 520,
    ringGain: 0.15,
    ringDur: 0.09,
    tailCutoff: 1950,
    tailGain: 0.54,
    tailDur: 0.27,
    reverbSend: 0.38,
  },
  shorty: {
    // Sharp wide sawed-off double-barrel bark
    category: 'shotgun',
    crackFreq: 2450,
    crackQ: 0.7,
    crackGain: 0.84,
    crackDur: 0.095,
    bodyStartHz: 136,
    bodyEndHz: 38,
    bodyGain: 0.74,
    bodyDur: 0.17,
    ringHz: 580,
    ringGain: 0.14,
    ringDur: 0.085,
    tailCutoff: 2100,
    tailGain: 0.52,
    tailDur: 0.26,
    reverbSend: 0.38,
  },
  ares: {
    // Heavy LMG punch + metallic belt-feed click
    category: 'heavy',
    crackFreq: 2750,
    crackQ: 0.8,
    crackGain: 0.7,
    crackDur: 0.064,
    bodyStartHz: 152,
    bodyEndHz: 40,
    bodyGain: 0.62,
    bodyDur: 0.125,
    ringHz: 920,
    ringGain: 0.16,
    ringDur: 0.065,
    tailCutoff: 2200,
    tailGain: 0.42,
    tailDur: 0.21,
    mechDelay: 0.02,
    mechType: 'belt',
    reverbSend: 0.32,
  },
  odin: {
    // Deep thunderous heavy machine gun roar
    category: 'heavy',
    crackFreq: 2450,
    crackQ: 0.72,
    crackGain: 0.78,
    crackDur: 0.072,
    bodyStartHz: 136,
    bodyEndHz: 35,
    bodyGain: 0.72,
    bodyDur: 0.145,
    ringHz: 780,
    ringGain: 0.18,
    ringDur: 0.075,
    tailCutoff: 2050,
    tailGain: 0.48,
    tailDur: 0.24,
    mechDelay: 0.02,
    mechType: 'belt',
    reverbSend: 0.38,
  },
  knife: {
    category: 'knife',
    crackFreq: 1800,
    crackQ: 1.5,
    crackGain: 0.3,
    crackDur: 0.14,
    bodyStartHz: 420,
    bodyEndHz: 180,
    bodyGain: 0.05,
    bodyDur: 0.08,
    ringHz: 3200,
    ringGain: 0.08,
    ringDur: 0.11,
    tailCutoff: 1200,
    tailGain: 0.08,
    tailDur: 0.12,
    reverbSend: 0.12,
  },
};

class TacticalAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private matchBus: GainNode | null = null;
  private compressor: DynamicsCompressorNode | null = null;
  private reverbNode: ConvolverNode | null = null;
  private reverbReturn: GainNode | null = null;
  private shaperCurve: Float32Array<ArrayBuffer> | null = null;
  private volume = 0.68;
  private masterMuted = false;
  private weaponVolume = 0.85;
  private footstepVolume = 0.9;
  private abilityVolume = 0.85;
  private uiVolume = 0.75;
  private bgmVolume = 0.6;
  private killSoundVolume = 0.9;
  private announcerVolume = 0.85;
  private ambientVolume = 0.65;
  private spatialAudioEnabled = true;
  private noiseBuffer: AudioBuffer | null = null;
  private pinkNoiseBuffer: AudioBuffer | null = null;
  private muzzleTransientBuffer: AudioBuffer | null = null;
  private stepParity = 0;
  private matchAudioSuppressed = false;
  private previewBypassDepth = 0;
  private activeSourceNodes = new Set<AudioScheduledSourceNode>();
  private activePreviewTimers = new Set<number>();

  // Zero-latency in-RAM decoded Web Audio buffers (IndexedDB + /public/sounds/)
  private decodedBuffers = new Map<SoundSlotId, AudioBuffer>();
  private pendingRawBuffers = new Map<SoundSlotId, ArrayBuffer>();
  private slotTrims = new Map<SoundSlotId, SoundTrimConfig>();
  private localStaticCatalog: Partial<Record<SoundSlotId, DiscoveredLocalSound>> = {};
  private slotStates: Record<SoundSlotId, SoundSlotRuntimeState> = this.createInitialSlotStates();
  private slotListeners = new Set<() => void>();
  private bankInitialized = false;
  private bankInitPromise: Promise<void> | null = null;

  constructor() {
    if (typeof window !== 'undefined') {
      void this.initLocalAudioBank();
    }
  }

  private createInitialSlotStates(): Record<SoundSlotId, SoundSlotRuntimeState> {
    const map = {} as Record<SoundSlotId, SoundSlotRuntimeState>;
    for (const id of ALL_SOUND_SLOT_IDS) {
      map[id] = {
        slotId: id,
        source: 'synth',
        fileName: null,
        sizeBytes: 0,
        durationSec: null,
        trimStartSec: 0,
        trimDurationSec: null,
        decodedReady: false,
        updatedAt: null,
      };
    }
    return map;
  }

  private isSlotRegistered(slotId: SoundSlotId): boolean {
    const st = this.slotStates[slotId];
    return Boolean(st && st.source !== 'synth');
  }

  private emitSlotChange() {
    for (const listener of this.slotListeners) {
      try {
        listener();
      } catch {
        // ignore subscriber errors
      }
    }
  }

  public subscribeSlotChanges(listener: () => void): () => void {
    this.slotListeners.add(listener);
    return () => {
      this.slotListeners.delete(listener);
    };
  }

  public getSlotStates(): Record<SoundSlotId, SoundSlotRuntimeState> {
    const copy = {} as Record<SoundSlotId, SoundSlotRuntimeState>;
    for (const id of ALL_SOUND_SLOT_IDS) {
      copy[id] = { ...this.slotStates[id] };
    }
    return copy;
  }

  public getVolume(): number {
    return this.volume;
  }

  public setVolume(v: number) {
    this.volume = Math.max(0, Math.min(1, v));
    if (this.masterGain && this.ctx) {
      const effective = this.masterMuted ? 0 : this.volume;
      this.masterGain.gain.setTargetAtTime(effective, this.ctx.currentTime, 0.02);
    }
  }

  public setChannelSettings(opts: {
    volume?: number;
    masterMuted?: boolean;
    weaponVolume?: number;
    footstepVolume?: number;
    abilityVolume?: number;
    uiVolume?: number;
    bgmVolume?: number;
    killSoundVolume?: number;
    announcerVolume?: number;
    ambientVolume?: number;
    spatialAudioEnabled?: boolean;
  }) {
    if (opts.volume !== undefined) this.volume = Math.max(0, Math.min(1, opts.volume));
    if (opts.masterMuted !== undefined) this.masterMuted = Boolean(opts.masterMuted);
    if (opts.weaponVolume !== undefined) this.weaponVolume = Math.max(0, Math.min(1, opts.weaponVolume));
    if (opts.footstepVolume !== undefined) this.footstepVolume = Math.max(0, Math.min(1, opts.footstepVolume));
    if (opts.abilityVolume !== undefined) this.abilityVolume = Math.max(0, Math.min(1, opts.abilityVolume));
    if (opts.uiVolume !== undefined) this.uiVolume = Math.max(0, Math.min(1, opts.uiVolume));
    if (opts.bgmVolume !== undefined) this.bgmVolume = Math.max(0, Math.min(1, opts.bgmVolume));
    if (opts.killSoundVolume !== undefined) this.killSoundVolume = Math.max(0, Math.min(1, opts.killSoundVolume));
    if (opts.announcerVolume !== undefined) this.announcerVolume = Math.max(0, Math.min(1, opts.announcerVolume));
    if (opts.ambientVolume !== undefined) this.ambientVolume = Math.max(0, Math.min(1, opts.ambientVolume));
    if (opts.spatialAudioEnabled !== undefined) this.spatialAudioEnabled = Boolean(opts.spatialAudioEnabled);

    if (this.masterGain && this.ctx) {
      const effective = this.masterMuted ? 0 : this.volume;
      this.masterGain.gain.setTargetAtTime(effective, this.ctx.currentTime, 0.02);
    }
  }

  private getCategoryScale(
    cat: 'weapon' | 'footstep' | 'ability' | 'ui' | 'bgm' | 'kill' | 'announcer' | 'ambient'
  ): number {
    if (this.masterMuted) return 0;
    switch (cat) {
      case 'weapon':
        return this.weaponVolume;
      case 'footstep':
        return this.footstepVolume;
      case 'ability':
        return this.abilityVolume;
      case 'ui':
        return this.uiVolume;
      case 'bgm':
        return this.bgmVolume;
      case 'kill':
        return this.killSoundVolume;
      case 'announcer':
        return this.announcerVolume;
      case 'ambient':
        return this.ambientVolume;
      default:
        return 1;
    }
  }

  private initContextNodes(): AudioContext | null {
    if (this.ctx) return this.ctx;
    if (typeof window === 'undefined') return null;
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return null;

    try {
      const ctx = new AudioCtx();
      this.ctx = ctx;

      // Punch-preserving studio limiter so ballistic cracks & kill chimes retain crisp snap
      const comp = ctx.createDynamicsCompressor();
      comp.threshold.value = -6;
      comp.knee.value = 10;
      comp.ratio.value = 3.2;
      comp.attack.value = 0.006;
      comp.release.value = 0.12;
      this.compressor = comp;

      const master = ctx.createGain();
      master.gain.value = this.volume;
      master.connect(comp);
      comp.connect(ctx.destination);
      this.masterGain = master;

      this.rebuildMatchAudioGraph(ctx, master);

      this.noiseBuffer = this.createWhiteNoiseBuffer(ctx);
      this.pinkNoiseBuffer = this.createPinkNoiseBuffer(ctx);
      this.muzzleTransientBuffer = this.createMuzzleImpulseBuffer(ctx);
      this.shaperCurve = this.createSaturationCurve(22);
      return ctx;
    } catch {
      return null;
    }
  }

  private rebuildMatchAudioGraph(ctx: AudioContext, master: GainNode) {
    try {
      this.matchBus?.disconnect();
    } catch {
      // ignore
    }
    try {
      this.reverbNode?.disconnect();
    } catch {
      // ignore
    }
    try {
      this.reverbReturn?.disconnect();
    } catch {
      // ignore
    }

    const matchBus = ctx.createGain();
    matchBus.gain.value = 1.0;
    matchBus.connect(master);
    this.matchBus = matchBus;

    // Short tactical arena impulse response routed through matchBus so stopAllSounds cuts reverb immediately
    const convolver = ctx.createConvolver();
    convolver.buffer = this.createArenaImpulse(ctx, 0.92, 2.6);
    const revReturn = ctx.createGain();
    revReturn.gain.value = 0.36;
    convolver.connect(revReturn);
    revReturn.connect(matchBus);
    this.reverbNode = convolver;
    this.reverbReturn = revReturn;
  }

  private trackSource<T extends AudioScheduledSourceNode>(node: T): T {
    this.activeSourceNodes.add(node);
    node.onended = () => {
      this.activeSourceNodes.delete(node);
    };
    return node;
  }

  public setMatchAudioSuppressed(suppressed: boolean) {
    this.matchAudioSuppressed = suppressed;
    if (suppressed) {
      this.stopAllSounds(true);
    }
  }

  /**
   * Immediately terminates ALL active Web Audio sources, reverb tails, scheduled timers,
   * and HTML <audio> elements (called when returning to Lobby so zero match sound leaks).
   */
  public stopAllSounds(keepSuppressed = true) {
    if (keepSuppressed) {
      this.matchAudioSuppressed = true;
    }

    for (const timerId of this.activePreviewTimers) {
      window.clearTimeout(timerId);
    }
    this.activePreviewTimers.clear();

    for (const node of Array.from(this.activeSourceNodes)) {
      try {
        node.onended = null;
        node.stop();
      } catch {
        // already stopped
      }
      try {
        node.disconnect();
      } catch {
        // ignore
      }
    }
    this.activeSourceNodes.clear();

    if (this.ctx && this.masterGain) {
      const now = this.ctx.currentTime;
      if (this.matchBus) {
        try {
          this.matchBus.gain.cancelScheduledValues(now);
          this.matchBus.gain.setValueAtTime(0, now);
          this.matchBus.disconnect();
        } catch {
          // ignore
        }
      }
      this.rebuildMatchAudioGraph(this.ctx, this.masterGain);
    }

    if (typeof document !== 'undefined') {
      const mediaEls = document.querySelectorAll('audio');
      mediaEls.forEach((el) => {
        try {
          el.pause();
          el.currentTime = 0;
        } catch {
          // ignore
        }
      });
    }
  }

  public unlock() {
    const ctx = this.initContextNodes();
    if (!ctx) return;
    if (ctx.state === 'suspended') {
      ctx
        .resume()
        .then(() => {
          if (this.pendingRawBuffers.size > 0) {
            void this.flushPendingDecodes();
          }
        })
        .catch(() => {});
    } else if (this.pendingRawBuffers.size > 0) {
      void this.flushPendingDecodes();
    }
    if (!this.bankInitialized && !this.bankInitPromise) {
      void this.initLocalAudioBank();
    }
  }

  /**
   * Loads saved audio binaries permanently stored in IndexedDB first, then preloads any
   * static local audio files placed in /public/sounds/ (zero external network traffic),
   * and pre-decodes all AudioBuffers into RAM for zero-latency playback.
   */
  public initLocalAudioBank(): Promise<void> {
    if (this.bankInitPromise) return this.bankInitPromise;
    this.bankInitPromise = (async () => {
      try {
        // 1) Restore permanently saved user audio from IndexedDB
        const savedRecords = await loadAllSoundSlotsFromIndexedDb();
        const savedSlotSet = new Set<SoundSlotId>();
        for (const rec of savedRecords) {
          if (!isValidSoundSlotId(rec.slotId)) continue;
          if (!rec.arrayBuffer || rec.arrayBuffer.byteLength === 0) continue;
          savedSlotSet.add(rec.slotId);
          this.pendingRawBuffers.set(rec.slotId, rec.arrayBuffer.slice(0));
          const trimStart = Math.max(0, rec.trimStartSec ?? 0);
          const trimDur =
            rec.trimDurationSec !== undefined && rec.trimDurationSec !== null && rec.trimDurationSec > 0
              ? rec.trimDurationSec
              : null;
          this.slotTrims.set(rec.slotId, { startSec: trimStart, durationSec: trimDur });
          this.slotStates[rec.slotId] = {
            slotId: rec.slotId,
            source: 'indexeddb',
            fileName: rec.fileName,
            sizeBytes: rec.sizeBytes || rec.arrayBuffer.byteLength,
            durationSec: null,
            trimStartSec: trimStart,
            trimDurationSec: trimDur,
            decodedReady: false,
            updatedAt: rec.updatedAt || null,
          };
        }

        // 2) Discover & preload local files placed in /public/sounds/ (same-origin only)
        const discovered = await discoverLocalStaticSounds();
        this.localStaticCatalog = discovered;
        await Promise.all(
          ALL_SOUND_SLOT_IDS.map(async (slotId) => {
            if (savedSlotSet.has(slotId)) return;
            const localEntry = discovered[slotId];
            if (!localEntry) return;
            await this.loadLocalStaticSlot(slotId, localEntry);
          })
        );

        this.bankInitialized = true;
        this.emitSlotChange();

        // 3) Eagerly decode into RAM AudioBuffers (works even while AudioContext is suspended)
        await this.flushPendingDecodes();
      } catch {
        this.bankInitialized = true;
      }
    })();
    return this.bankInitPromise;
  }

  private async loadLocalStaticSlot(slotId: SoundSlotId, entry: DiscoveredLocalSound): Promise<boolean> {
    try {
      const res = await fetch(entry.url, { cache: 'force-cache' });
      if (!res.ok) return false;
      const ct = res.headers.get('content-type') || '';
      if (ct.includes('text/html')) return false;
      const buf = await res.arrayBuffer();
      if (!buf || buf.byteLength < 44) return false;

      const mimeType =
        ct.startsWith('audio/') || ct === 'application/ogg'
          ? ct
          : entry.fileName.toLowerCase().endsWith('.wav')
          ? 'audio/wav'
          : entry.fileName.toLowerCase().endsWith('.ogg')
          ? 'audio/ogg'
          : 'audio/mpeg';
      const nowMs = Date.now();

      // Auto-cache into IndexedDB so first-visit users on the public URL immediately have
      // persistent "実音声アクティブ" without needing any manual setup!
      const cached = await saveSoundSlotToIndexedDb({
        slotId,
        fileName: entry.fileName,
        mimeType,
        arrayBuffer: buf.slice(0),
        sizeBytes: buf.byteLength,
        updatedAt: nowMs,
        trimStartSec: 0,
        trimDurationSec: null,
      });

      this.pendingRawBuffers.set(slotId, buf.slice(0));
      this.slotTrims.set(slotId, { startSec: 0, durationSec: null });
      this.slotStates[slotId] = {
        slotId,
        source: cached ? 'indexeddb' : 'local',
        fileName: entry.fileName,
        sizeBytes: entry.sizeBytes || buf.byteLength,
        durationSec: null,
        trimStartSec: 0,
        trimDurationSec: null,
        decodedReady: false,
        updatedAt: cached ? nowMs : null,
      };
      return true;
    } catch {
      return false;
    }
  }

  private async flushPendingDecodes(): Promise<void> {
    if (this.pendingRawBuffers.size === 0) return;
    const ctx = this.initContextNodes();
    if (!ctx) return;

    const entries = Array.from(this.pendingRawBuffers.entries());
    let changed = false;

    for (const [slotId, raw] of entries) {
      // Only delete if still pointing to the same buffer reference
      if (this.pendingRawBuffers.get(slotId) !== raw) continue;
      this.pendingRawBuffers.delete(slotId);
      try {
        const decoded = await ctx.decodeAudioData(raw.slice(0));
        this.decodedBuffers.set(slotId, decoded);
        const cur = this.slotStates[slotId];
        if (cur && cur.source !== 'synth') {
          const safeStart = Math.min(cur.trimStartSec, Math.max(0, decoded.duration - 0.05));
          this.slotTrims.set(slotId, {
            startSec: safeStart,
            durationSec: cur.trimDurationSec,
          });
          this.slotStates[slotId] = {
            ...cur,
            durationSec: decoded.duration,
            trimStartSec: safeStart,
            decodedReady: true,
          };
        }
        changed = true;
      } catch {
        // Some browsers reject decodeAudioData before AudioContext is resumed by a user gesture.
        // Preserve the raw buffer so unlock() retries decoding immediately on first click/key!
        if (ctx.state === 'suspended') {
          this.pendingRawBuffers.set(slotId, raw);
          continue;
        }
        // Corrupted or unsupported audio buffer — gracefully fall back to built-in synth
        this.decodedBuffers.delete(slotId);
        this.slotTrims.delete(slotId);
        this.slotStates[slotId] = {
          slotId,
          source: 'synth',
          fileName: null,
          sizeBytes: 0,
          durationSec: null,
          trimStartSec: 0,
          trimDurationSec: null,
          decodedReady: false,
          updatedAt: null,
        };
        changed = true;
      }
    }

    if (changed) {
      this.emitSlotChange();
    }
  }

  /**
   * Analyzes a decoded AudioBuffer's RMS energy envelope to automatically detect
   * individual sound bursts (ideal for splitting multi-kill compilations like
   * "Valorant kill sounds 🔥.mp3" into 1st..5th Kill segments).
   */
  public detectAudioBurstSegments(buffer: AudioBuffer, targetCount = 5): SoundTrimConfig[] {
    const totalDur = Math.max(0.1, buffer.duration);
    const sr = buffer.sampleRate;
    const ch0 = buffer.getChannelData(0);
    const ch1 = buffer.numberOfChannels > 1 ? buffer.getChannelData(1) : null;
    const winSamples = Math.max(128, Math.floor(sr * 0.02)); // 20ms RMS window
    const numWins = Math.max(1, Math.floor(ch0.length / winSamples));
    const rms = new Float32Array(numWins);
    let peakRms = 0;

    for (let w = 0; w < numWins; w++) {
      let sum = 0;
      const base = w * winSamples;
      const end = Math.min(ch0.length, base + winSamples);
      for (let i = base; i < end; i++) {
        const s0 = ch0[i];
        const s = ch1 ? Math.max(Math.abs(s0), Math.abs(ch1[i])) : Math.abs(s0);
        sum += s * s;
      }
      const val = Math.sqrt(sum / Math.max(1, end - base));
      rms[w] = val;
      if (val > peakRms) peakRms = val;
    }

    // Active audio bounds (skip leading/trailing silence)
    const activeThresh = peakRms * 0.05;
    let firstActiveWin = 0;
    let lastActiveWin = numWins - 1;
    while (firstActiveWin < numWins - 1 && rms[firstActiveWin] < activeThresh) firstActiveWin++;
    while (lastActiveWin > firstActiveWin && rms[lastActiveWin] < activeThresh) lastActiveWin--;

    const activeStart = Math.max(0, firstActiveWin * 0.02 - 0.015);
    const activeEnd = Math.min(totalDur, (lastActiveWin + 1) * 0.02 + 0.08);
    const activeSpan = Math.max(0.2, activeEnd - activeStart);

    // Detect sharp onset peaks separated by a minimum refractory gap
    const onsetThresh = peakRms * 0.14;
    const silenceThresh = peakRms * 0.035;
    const minGapWins = Math.max(22, Math.floor((activeSpan / Math.max(1, targetCount * 2.1)) / 0.02));
    const onsets: number[] = [];
    let wasQuiet = true;
    let lastOnsetWin = -minGapWins;

    for (let w = firstActiveWin; w <= lastActiveWin; w++) {
      const v = rms[w];
      if (v < silenceThresh) {
        wasQuiet = true;
      }
      const prev = w > 0 ? rms[w - 1] : 0;
      const sharpJump = v >= onsetThresh && (wasQuiet || v > prev * 2.15);
      if (sharpJump && w - lastOnsetWin >= minGapWins) {
        onsets.push(Math.max(0, w * 0.02 - 0.015));
        lastOnsetWin = w;
        wasQuiet = false;
      }
    }

    if (onsets.length >= targetCount) {
      // Keep the first `targetCount` chronological bursts (1st..5th Kill)
      const chosen = onsets.slice(0, targetCount);
      return chosen.map((start, idx) => {
        const nextStart = idx + 1 < chosen.length ? chosen[idx + 1] - 0.04 : activeEnd;
        const maxLen = Math.max(0.35, nextStart - start);
        // Trim trailing silence inside this burst if possible
        const startWin = Math.min(numWins - 1, Math.floor((start + 0.25) / 0.02));
        const endWin = Math.min(numWins - 1, Math.floor((start + maxLen) / 0.02));
        let quietRun = 0;
        let detectedEnd = start + maxLen;
        for (let w = startWin; w <= endWin; w++) {
          if (rms[w] < peakRms * 0.022) {
            quietRun++;
            if (quietRun >= 10) {
              detectedEnd = Math.min(start + maxLen, (w - 5) * 0.02);
              break;
            }
          } else {
            quietRun = 0;
          }
        }
        const dur = Math.max(0.35, Math.min(maxLen, detectedEnd - start));
        return {
          startSec: Number(start.toFixed(2)),
          durationSec: Number(dur.toFixed(2)),
        };
      });
    }

    // Fallback: evenly split the active non-silent span into `targetCount` slices
    const sliceDur = activeSpan / targetCount;
    const segments: SoundTrimConfig[] = [];
    for (let i = 0; i < targetCount; i++) {
      const s = activeStart + i * sliceDur;
      const d = Math.max(0.3, Math.min(totalDur - s, sliceDur));
      segments.push({
        startSec: Number(s.toFixed(2)),
        durationSec: Number(d.toFixed(2)),
      });
    }
    return segments;
  }

  /**
   * Persists pre-decoded AudioBuffer + raw bytes + trim into IndexedDB & RAM for a slot.
   */
  private async commitDecodedSlot(
    slotId: SoundSlotId,
    fileName: string,
    mimeType: string,
    raw: ArrayBuffer,
    decoded: AudioBuffer,
    trim?: SoundTrimConfig
  ): Promise<void> {
    const startSec = Math.min(Math.max(0, trim?.startSec ?? 0), Math.max(0, decoded.duration - 0.05));
    const durationSec =
      trim?.durationSec !== undefined && trim.durationSec !== null && trim.durationSec > 0.05
        ? Math.min(trim.durationSec, Math.max(0.05, decoded.duration - startSec))
        : null;
    const nowMs = Date.now();

    await saveSoundSlotToIndexedDb({
      slotId,
      fileName,
      mimeType: mimeType || 'audio/mpeg',
      arrayBuffer: raw.slice(0),
      sizeBytes: raw.byteLength,
      updatedAt: nowMs,
      trimStartSec: startSec,
      trimDurationSec: durationSec,
    });

    this.pendingRawBuffers.delete(slotId);
    this.decodedBuffers.set(slotId, decoded);
    this.slotTrims.set(slotId, { startSec, durationSec });
    this.slotStates[slotId] = {
      slotId,
      source: 'indexeddb',
      fileName,
      sizeBytes: raw.byteLength,
      durationSec: decoded.duration,
      trimStartSec: startSec,
      trimDurationSec: durationSec,
      decodedReady: true,
      updatedAt: nowMs,
    };
    this.emitSlotChange();
  }

  /**
   * Imports a user-selected or drag-and-dropped audio file (.mp3 / .wav / .ogg),
   * decodes it immediately into a RAM AudioBuffer, and persists the raw binary
   * permanently in IndexedDB so reloads require zero external network traffic.
   */
  public async importSoundFile(
    slotId: SoundSlotId,
    file: File,
    trim?: SoundTrimConfig
  ): Promise<{ ok: boolean; durationSec?: number; error?: string }> {
    try {
      const raw = await file.arrayBuffer();
      if (!raw || raw.byteLength === 0) {
        return { ok: false, error: 'ファイルが空です' };
      }

      const ctx = this.initContextNodes();
      if (!ctx) {
        return { ok: false, error: 'Web Audio API を初期化できませんでした' };
      }
      if (ctx.state === 'suspended') {
        ctx.resume().catch(() => {});
      }

      let decoded: AudioBuffer;
      try {
        decoded = await ctx.decodeAudioData(raw.slice(0));
      } catch {
        return {
          ok: false,
          error: '音声データのデコードに失敗しました (.mp3 / .wav / .ogg を指定してください)',
        };
      }

      await this.commitDecodedSlot(slotId, file.name, file.type, raw, decoded, trim);
      return { ok: true, durationSec: decoded.duration };
    } catch (err) {
      return {
        ok: false,
        error: err instanceof Error ? err.message : '音声の保存に失敗しました',
      };
    }
  }

  /**
   * Splits a single multi-kill compilation audio file (e.g. "Valorant kill sounds 🔥.mp3")
   * into 1st..5th Kill slots using automatic waveform burst detection + IndexedDB persistence.
   */
  public async importCompilationToKillSlots(
    file: File,
    targetSlots: SoundSlotId[] = KILL_SLOT_IDS
  ): Promise<{ ok: boolean; assignedSlots: SoundSlotId[]; error?: string }> {
    try {
      const raw = await file.arrayBuffer();
      if (!raw || raw.byteLength === 0) {
        return { ok: false, assignedSlots: [], error: 'ファイルが空です' };
      }
      const ctx = this.initContextNodes();
      if (!ctx) {
        return { ok: false, assignedSlots: [], error: 'Web Audio API を初期化できませんでした' };
      }
      if (ctx.state === 'suspended') {
        ctx.resume().catch(() => {});
      }

      let decoded: AudioBuffer;
      try {
        decoded = await ctx.decodeAudioData(raw.slice(0));
      } catch {
        return {
          ok: false,
          assignedSlots: [],
          error: 'まとめ音源のデコードに失敗しました (.mp3 / .wav / .ogg を指定してください)',
        };
      }

      const segments = this.detectAudioBurstSegments(decoded, KILL_SLOT_IDS.length);
      const assigned: SoundSlotId[] = [];
      for (let i = 0; i < KILL_SLOT_IDS.length; i++) {
        const slotId = KILL_SLOT_IDS[i];
        if (!targetSlots.includes(slotId)) continue;
        await this.commitDecodedSlot(slotId, file.name, file.type, raw, decoded, segments[i]);
        assigned.push(slotId);
      }
      return { ok: true, assignedSlots: assigned };
    } catch (err) {
      return {
        ok: false,
        assignedSlots: [],
        error: err instanceof Error ? err.message : 'まとめ音源の分割保存に失敗しました',
      };
    }
  }

  /**
   * Updates per-slot playback trim window (Start sec / Duration sec) immediately in RAM
   * and persists it permanently to IndexedDB.
   */
  public async setSlotTrim(
    slotId: SoundSlotId,
    startSec: number,
    durationSec: number | null
  ): Promise<void> {
    const cur = this.slotStates[slotId];
    if (!cur || cur.source === 'synth') return;
    const total = cur.durationSec ?? this.decodedBuffers.get(slotId)?.duration ?? 60;
    const clampedStart = Number(Math.min(Math.max(0, startSec), Math.max(0, total - 0.05)).toFixed(2));
    const maxRem = Math.max(0.05, total - clampedStart);
    const clampedDur =
      durationSec !== null && Number.isFinite(durationSec) && durationSec > 0.05
        ? Number(Math.min(durationSec, maxRem).toFixed(2))
        : null;

    this.slotTrims.set(slotId, { startSec: clampedStart, durationSec: clampedDur });
    this.slotStates[slotId] = {
      ...cur,
      trimStartSec: clampedStart,
      trimDurationSec: clampedDur,
    };
    this.emitSlotChange();

    if (cur.source === 'indexeddb') {
      await updateSoundSlotTrimInIndexedDb(slotId, clampedStart, clampedDur);
    }
  }

  /**
   * Bulk-imports an entire downloaded audio folder (webkitdirectory or dropped folder),
   * automatically classifying subfolders (`キル音・エース音`, `武器発砲音・リロード音`, etc.)
   * and filenames (`kill`, `ace`, `1st`..`5th`, `headshot`, `vandal`, `phantom`, `reload`),
   * and auto-slicing multi-kill compilation MP3s (e.g. "Valorant kill sounds 🔥.mp3")!
   */
  public async importAudioFolderBatch(
    candidates: ImportedAudioCandidate[]
  ): Promise<FolderImportSummary> {
    const audioCandidates: ImportedAudioCandidate[] = [];
    let ignoredNonAudioCount = 0;

    for (const item of candidates) {
      if (isSupportedAudioFile(item.file)) {
        audioCandidates.push(item);
      } else {
        ignoredNonAudioCount++;
      }
    }

    // Sort deterministically by path so repeated imports are predictable
    audioCandidates.sort((a, b) => a.relativePath.localeCompare(b.relativePath, 'ja'));

    const directBest = new Map<
      SoundSlotId,
      { candidate: ImportedAudioCandidate; priority: number }
    >();
    const compilationCandidates: ImportedAudioCandidate[] = [];
    const genericKillCandidates: ImportedAudioCandidate[] = [];
    const unassignedCandidates: ImportedAudioCandidate[] = [];

    for (const item of audioCandidates) {
      const target = inferAudioTargetFromPath(item.file.name, item.relativePath);
      if (target.kind === 'slot') {
        const prev = directBest.get(target.slotId);
        if (!prev || target.priority > prev.priority) {
          if (prev) unassignedCandidates.push(prev.candidate);
          directBest.set(target.slotId, { candidate: item, priority: target.priority });
        } else {
          unassignedCandidates.push(item);
        }
      } else if (target.kind === 'kill_compilation') {
        compilationCandidates.push(item);
      } else if (target.kind === 'kill_generic') {
        genericKillCandidates.push(item);
      } else {
        unassignedCandidates.push(item);
      }
    }

    const assignedSlots: { slotId: SoundSlotId; fileName: string; trimmed: boolean }[] = [];
    const failedFileNames: string[] = [];
    const filledInBatch = new Set<SoundSlotId>();

    // 1) Import all direct slot matches
    for (const [slotId, entry] of directBest.entries()) {
      const res = await this.importSoundFile(slotId, entry.candidate.file);
      if (res.ok) {
        filledInBatch.add(slotId);
        assignedSlots.push({ slotId, fileName: entry.candidate.file.name, trimmed: false });
      } else {
        failedFileNames.push(entry.candidate.file.name);
      }
    }

    // 2) Inspect generic kill files: any long audio (>= 4.0s) is treated as a compilation pack!
    const shortGenericKills: ImportedAudioCandidate[] = [];
    const ctx = this.initContextNodes();
    for (const item of genericKillCandidates) {
      let isLongPack = false;
      if (ctx) {
        try {
          const raw = await item.file.arrayBuffer();
          const decoded = await ctx.decodeAudioData(raw.slice(0));
          if (decoded.duration >= 4.0) {
            isLongPack = true;
          }
        } catch {
          // ignore probe error; handled below
        }
      }
      if (isLongPack) {
        compilationCandidates.push(item);
      } else {
        shortGenericKills.push(item);
      }
    }

    // 3) Fill remaining unassigned kill_1..kill_5 slots with short individual kill files first
    for (const item of shortGenericKills) {
      const openKillSlot = KILL_SLOT_IDS.find((id) => !filledInBatch.has(id));
      if (!openKillSlot) {
        unassignedCandidates.push(item);
        continue;
      }
      const res = await this.importSoundFile(openKillSlot, item.file);
      if (res.ok) {
        filledInBatch.add(openKillSlot);
        assignedSlots.push({ slotId: openKillSlot, fileName: item.file.name, trimmed: false });
      } else {
        failedFileNames.push(item.file.name);
      }
    }

    // 4) Auto-slice the first compilation kill pack across any remaining kill_1..kill_5 slots
    let compilationFileName: string | null = null;
    if (compilationCandidates.length > 0) {
      const primaryPack = compilationCandidates[0];
      const openKillSlots = KILL_SLOT_IDS.filter((id) => !filledInBatch.has(id));
      const targetKillSlots = openKillSlots.length > 0 ? openKillSlots : KILL_SLOT_IDS;
      const packRes = await this.importCompilationToKillSlots(primaryPack.file, targetKillSlots);
      if (packRes.ok && packRes.assignedSlots.length > 0) {
        compilationFileName = primaryPack.file.name;
        for (const sId of packRes.assignedSlots) {
          filledInBatch.add(sId);
          assignedSlots.push({ slotId: sId, fileName: primaryPack.file.name, trimmed: true });
        }
      } else {
        failedFileNames.push(primaryPack.file.name);
      }
      for (let i = 1; i < compilationCandidates.length; i++) {
        unassignedCandidates.push(compilationCandidates[i]);
      }
    }

    return {
      assignedSlots,
      compilationFileName,
      unassignedCandidates,
      failedFileNames,
      ignoredNonAudioCount,
    };
  }

  public async removeCustomSound(slotId: SoundSlotId): Promise<void> {
    await deleteSoundSlotFromIndexedDb(slotId);
    this.pendingRawBuffers.delete(slotId);
    this.decodedBuffers.delete(slotId);
    this.slotTrims.delete(slotId);

    // If a local file exists in /public/sounds/ for this slot, revert to it; otherwise built-in synth
    const localEntry = this.localStaticCatalog[slotId];
    if (localEntry) {
      const loaded = await this.loadLocalStaticSlot(slotId, localEntry);
      if (loaded) {
        this.emitSlotChange();
        await this.flushPendingDecodes();
        return;
      }
    }

    this.slotStates[slotId] = {
      slotId,
      source: 'synth',
      fileName: null,
      sizeBytes: 0,
      durationSec: null,
      trimStartSec: 0,
      trimDurationSec: null,
      decodedReady: false,
      updatedAt: null,
    };
    this.emitSlotChange();
  }

  public async clearAllCustomSounds(): Promise<void> {
    await clearAllSoundSlotsFromIndexedDb();
    this.pendingRawBuffers.clear();
    this.decodedBuffers.clear();
    this.slotTrims.clear();
    this.slotStates = this.createInitialSlotStates();
    this.bankInitialized = false;
    this.bankInitPromise = null;
    this.emitSlotChange();
    await this.initLocalAudioBank();
  }

  /**
   * Exports all registered sounds (with per-slot trim Start/Duration baked in) as a compact
   * mono WAV + sounds_manifest.json ZIP archive (<= 10 MB) ready to drop into `/public/`.
   */
  public async exportAllSoundsForDeploy(
    onProgress?: (msg: string, pct: number) => void
  ): Promise<SoundExportResult> {
    this.unlock();
    onProgress?.('登録済み音声をデコード確認中...', 2);
    if (this.pendingRawBuffers.size > 0) {
      await this.flushPendingDecodes();
    }

    const ctx = this.initContextNodes();
    if (!ctx) {
      throw new Error('Web Audio API を初期化できませんでした');
    }

    // Ensure every IndexedDB slot is decoded even if it was still pending
    const dbRecords = await loadAllSoundSlotsFromIndexedDb();
    for (const rec of dbRecords) {
      if (!isValidSoundSlotId(rec.slotId)) continue;
      if (!this.decodedBuffers.has(rec.slotId) && rec.arrayBuffer?.byteLength) {
        try {
          const decoded = await ctx.decodeAudioData(rec.arrayBuffer.slice(0));
          this.decodedBuffers.set(rec.slotId, decoded);
          this.slotTrims.set(rec.slotId, {
            startSec: Math.max(0, rec.trimStartSec ?? 0),
            durationSec:
              rec.trimDurationSec !== undefined &&
              rec.trimDurationSec !== null &&
              rec.trimDurationSec > 0
                ? rec.trimDurationSec
                : null,
          });
        } catch {
          // skip undecodable slot
        }
      }
    }

    const items: ExportableSoundSlot[] = [];
    for (const slotId of ALL_SOUND_SLOT_IDS) {
      const buf = this.decodedBuffers.get(slotId);
      if (!buf) continue;
      const trim = this.slotTrims.get(slotId);
      const st = this.slotStates[slotId];
      items.push({
        slotId,
        buffer: buf,
        trimStartSec: trim?.startSec ?? st?.trimStartSec ?? 0,
        trimDurationSec: trim?.durationSec ?? st?.trimDurationSec ?? null,
        fileName: st?.fileName ?? null,
      });
    }

    if (items.length === 0) {
      throw new Error('エクスポート可能な登録済み音声がまだありません');
    }

    return exportSoundBankToDeployZip(items, onProgress);
  }

  /**
   * Zero-latency polyphonic playback from a pre-decoded in-RAM AudioBuffer with optional Start/Duration trim.
   * Always spawns a fresh AudioBufferSourceNode so rapid full-auto shots, reload,
   * headshot dinks, and kill chimes layer seamlessly without cutting off each other.
   */
  private playBufferSlot(
    slotId: SoundSlotId,
    opts?: {
      gain?: number;
      pan?: number;
      playbackRate?: number;
      reverbSend?: number;
      lowpassHz?: number;
      delaySec?: number;
    }
  ): boolean {
    const buffer = this.decodedBuffers.get(slotId);
    if (!buffer) return false;
    const isKillSlot = slotId.startsWith('kill_');
    const ready = this.ensureReady(false, isKillSlot ? 'kill' : 'weapon');
    if (!ready) return false;
    const { ctx, out } = ready;
    const startAt = ctx.currentTime + Math.max(0, opts?.delaySec ?? 0);

    const trim = this.slotTrims.get(slotId);
    const offsetSec = Math.min(Math.max(0, trim?.startSec ?? 0), Math.max(0, buffer.duration - 0.02));
    const remainingSec = Math.max(0.02, buffer.duration - offsetSec);
    const trimmedDurSec =
      trim?.durationSec !== undefined && trim.durationSec !== null && trim.durationSec > 0.02
        ? Math.min(trim.durationSec, remainingSec)
        : null;

    const src = this.trackSource(ctx.createBufferSource());
    src.buffer = buffer;
    const rate = opts?.playbackRate && Math.abs(opts.playbackRate - 1) > 0.001 ? opts.playbackRate : 1;
    if (rate !== 1) {
      src.playbackRate.setValueAtTime(rate, startAt);
    }

    const gainNode = ctx.createGain();
    const targetGain = opts?.gain ?? 1.0;
    gainNode.gain.setValueAtTime(targetGain, startAt);

    // Apply a tiny click-free 12ms fade-out at the end of trimmed slices from compilation MP3s
    if (trimmedDurSec !== null && trimmedDurSec < remainingSec - 0.01) {
      const realPlaySec = trimmedDurSec / rate;
      const endAt = startAt + realPlaySec;
      const fadeStart = Math.max(startAt + 0.01, endAt - 0.014);
      gainNode.gain.setValueAtTime(targetGain, fadeStart);
      gainNode.gain.linearRampToValueAtTime(0.0005, endAt);
    }

    const dest = this.createSpatialDest(ctx, out, opts?.pan ?? 0);

    if (opts?.lowpassHz && opts.lowpassHz < 17500) {
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(Math.max(700, opts.lowpassHz), startAt);
      src.connect(lp);
      lp.connect(gainNode);
    } else {
      src.connect(gainNode);
    }

    gainNode.connect(dest);

    if (opts?.reverbSend && opts.reverbSend > 0.02 && this.reverbNode) {
      const revGain = ctx.createGain();
      revGain.gain.setValueAtTime(opts.reverbSend, startAt);
      gainNode.connect(revGain);
      revGain.connect(this.reverbNode);
    }

    if (trimmedDurSec !== null) {
      src.start(startAt, offsetSec, trimmedDurSec);
    } else if (offsetSec > 0.001) {
      src.start(startAt, offsetSec);
    } else {
      src.start(startAt);
    }
    return true;
  }

  /**
   * Soundboard one-click preview for any slot (uses real AudioBuffer when loaded,
   * automatically falling back to the built-in Web Audio synthesizer otherwise).
   */
  public previewSlot(slotId: SoundSlotId) {
    this.unlock();
    this.previewBypassDepth++;
    try {
      const weaponSlot = parseWeaponSoundSlot(slotId);
      if (weaponSlot) {
        if (weaponSlot.action === 'fire') {
          this.playGunshot(weaponSlot.weaponId, 0, 0, false);
        } else {
          this.playReload(weaponSlot.weaponId);
        }
        return;
      }
      if (slotId === 'kill_1') {
        this.playKillChime(1, false, false);
      } else if (slotId === 'kill_2') {
        this.playKillChime(2, false, false);
      } else if (slotId === 'kill_3') {
        this.playKillChime(3, false, false);
      } else if (slotId === 'kill_4') {
        this.playKillChime(4, false, false);
      } else if (slotId === 'kill_5') {
        this.playKillChime(5, true, true);
      }
    } finally {
      this.previewBypassDepth = Math.max(0, this.previewBypassDepth - 1);
    }
  }

  /**
   * Fires a rapid overlapping 3-round burst for the specified weapon to verify
   * zero-latency polyphonic playback.
   */
  public previewBurstFire(
    weaponId: WeaponId = 'vandal',
    shots = 3,
    intervalMs = 105
  ): () => void {
    this.unlock();
    const timers: number[] = [];
    for (let i = 0; i < shots; i++) {
      const id = window.setTimeout(() => {
        this.activePreviewTimers.delete(id);
        this.previewBypassDepth++;
        try {
          this.playGunshot(weaponId, 0, 0, false);
        } finally {
          this.previewBypassDepth = Math.max(0, this.previewBypassDepth - 1);
        }
      }, i * intervalMs);
      timers.push(id);
      this.activePreviewTimers.add(id);
    }
    return () => {
      for (const id of timers) {
        window.clearTimeout(id);
        this.activePreviewTimers.delete(id);
      }
    };
  }

  /**
   * Sequential 1st -> 2nd -> 3rd -> 4th -> 5th Kill / ACE soundboard test.
   * Returns a cancel function.
   */
  public previewKillStreakSequence(onStep?: (step: number | null) => void): () => void {
    this.unlock();
    const timers: number[] = [];
    const stepDelayMs = 680;

    for (let k = 1; k <= 5; k++) {
      const id = window.setTimeout(() => {
        this.activePreviewTimers.delete(id);
        onStep?.(k);
        this.previewBypassDepth++;
        try {
          this.playKillChime(k, k === 5, k === 5);
        } finally {
          this.previewBypassDepth = Math.max(0, this.previewBypassDepth - 1);
        }
      }, (k - 1) * stepDelayMs);
      timers.push(id);
      this.activePreviewTimers.add(id);
    }

    const doneId = window.setTimeout(() => {
      this.activePreviewTimers.delete(doneId);
      onStep?.(null);
    }, 5 * stepDelayMs + 550);
    timers.push(doneId);
    this.activePreviewTimers.add(doneId);

    return () => {
      for (const id of timers) {
        window.clearTimeout(id);
        this.activePreviewTimers.delete(id);
      }
      onStep?.(null);
    };
  }

  private createWhiteNoiseBuffer(ctx: AudioContext): AudioBuffer {
    const length = ctx.sampleRate * 1.5;
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    return buffer;
  }

  private createPinkNoiseBuffer(ctx: AudioContext): AudioBuffer {
    const length = ctx.sampleRate * 1.5;
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    let b0 = 0;
    let b1 = 0;
    let b2 = 0;
    let b3 = 0;
    let b4 = 0;
    let b5 = 0;
    let b6 = 0;
    for (let i = 0; i < length; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.99886 * b0 + white * 0.0555179;
      b1 = 0.99332 * b1 + white * 0.0750759;
      b2 = 0.969 * b2 + white * 0.153852;
      b3 = 0.8665 * b3 + white * 0.3104856;
      b4 = 0.55 * b4 + white * 0.5329522;
      b5 = -0.7616 * b5 - white * 0.016898;
      data[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.11;
      b6 = white * 0.115926;
    }
    return buffer;
  }

  /**
   * Generates a 95ms stereo ballistic muzzle shockwave PCM buffer:
   * - 2.5ms sharp supersonic N-wave overpressure / rarefaction pulse
   * - Dense powder crackle micro-bursts across the first 22ms
   * - Subtle stereo reflection decorrelation so gunshots feel violent and physical
   */
  private createMuzzleImpulseBuffer(ctx: AudioContext): AudioBuffer {
    const sr = ctx.sampleRate;
    const length = Math.max(256, Math.floor(sr * 0.095));
    const buffer = ctx.createBuffer(2, length, sr);

    for (let ch = 0; ch < 2; ch++) {
      const data = buffer.getChannelData(ch);
      const chDelay = ch === 0 ? 0 : Math.floor(sr * 0.00055);
      for (let i = 0; i < length; i++) {
        const idx = i - chDelay;
        if (idx < 0) {
          data[i] = 0;
          continue;
        }
        const t = idx / sr;
        let sample = 0;

        // Sharp ballistic N-wave overpressure shockwave (0 - 3.2ms)
        if (t < 0.0032) {
          const u = t / 0.0032;
          sample += (1 - 2.05 * u) * Math.exp(-u * 1.4) * 1.15;
        }

        // High-energy supersonic crackle & powder gas expansion (0 - 24ms)
        const envFast = Math.exp(-t / 0.0085);
        const envMid = Math.exp(-t / 0.028);
        const rawNoise = Math.random() * 2 - 1;
        // Occasional sharp micro-spike for metallic propellant snap
        const spike = Math.random() < 0.08 ? (Math.random() * 2 - 1) * 0.9 : 0;
        sample += (rawNoise * 0.78 + spike * 0.35) * envFast;
        sample += rawNoise * 0.28 * envMid * Math.sin(2 * Math.PI * (340 + ch * 19) * t);

        data[i] = Math.max(-1, Math.min(1, sample * 0.85));
      }
    }
    return buffer;
  }

  private createArenaImpulse(ctx: AudioContext, duration: number, decay: number): AudioBuffer {
    const length = Math.floor(ctx.sampleRate * duration);
    const impulse = ctx.createBuffer(2, length, ctx.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const data = impulse.getChannelData(ch);
      for (let i = 0; i < length; i++) {
        const t = i / length;
        const env = Math.pow(1 - t, decay);
        // Subtle early reflection spikes at 18ms, 34ms, 58ms
        const ms = (i / ctx.sampleRate) * 1000;
        const earlyBoost =
          Math.abs(ms - 18) < 1.2 || Math.abs(ms - 34) < 1.5 || Math.abs(ms - 58) < 1.8 ? 1.8 : 1.0;
        data[i] = (Math.random() * 2 - 1) * env * earlyBoost * 0.45;
      }
    }
    return impulse;
  }

  private createSaturationCurve(drive: number): Float32Array<ArrayBuffer> {
    const samples = 256;
    const curve = new Float32Array(new ArrayBuffer(samples * 4));
    for (let i = 0; i < samples; i++) {
      const x = (i * 2) / samples - 1;
      curve[i] = Math.tanh(x * (1 + drive * 0.15));
    }
    return curve;
  }

  private ensureReady(
    allowWhenSuppressed = false,
    category: 'weapon' | 'footstep' | 'ability' | 'ui' | 'bgm' | 'kill' | 'announcer' | 'ambient' = 'weapon'
  ): { ctx: AudioContext; out: GainNode } | null {
    if (this.matchAudioSuppressed && !allowWhenSuppressed && this.previewBypassDepth === 0) {
      return null;
    }
    const catScale = this.getCategoryScale(category);
    if (catScale <= 0.001) return null;
    if (!this.ctx || !this.masterGain || !this.matchBus) {
      this.unlock();
    }
    if (!this.ctx || !this.masterGain || !this.matchBus) return null;
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    const baseBus = allowWhenSuppressed ? this.masterGain : this.matchBus;
    if (Math.abs(catScale - 1) < 0.01) {
      return {
        ctx: this.ctx,
        out: baseBus,
      };
    }
    const chGain = this.ctx.createGain();
    chGain.gain.setValueAtTime(catScale, this.ctx.currentTime);
    chGain.connect(baseBus);
    return {
      ctx: this.ctx,
      out: chGain,
    };
  }

  private createSpatialDest(ctx: AudioContext, out: GainNode, pan: number): AudioNode {
    if (this.spatialAudioEnabled && Math.abs(pan) > 0.02 && typeof ctx.createStereoPanner === 'function') {
      const panner = ctx.createStereoPanner();
      panner.pan.setValueAtTime(Math.max(-1, Math.min(1, pan)), ctx.currentTime);
      panner.connect(out);
      return panner;
    }
    return out;
  }

  public playGunshot(weaponId: WeaponId, distance = 0, pan = 0, indoor = false) {
    const ready = this.ensureReady();
    if (!ready || !this.noiseBuffer || !this.pinkNoiseBuffer) return;
    const { ctx, out } = ready;
    const now = ctx.currentTime;
    const profile = WEAPON_AUDIO_PROFILES[weaponId] || WEAPON_AUDIO_PROFILES.vandal;

    // Realistic inverse-distance attenuation (silenced weapons fall off faster)
    const isSilenced =
      profile.category === 'silenced_rifle' ||
      profile.category === 'silenced_smg' ||
      profile.category === 'silenced_pistol';
    const falloffRate = isSilenced ? 0.145 : profile.category === 'sniper' ? 0.048 : 0.075;
    const atten = distance <= 0 ? 1 : Math.max(0.035, 1 / (1 + distance * falloffRate));
    if (atten < 0.04) return;

    const dest = this.createSpatialDest(ctx, out, pan);
    // Micro-pitch randomization so rapid fire sounds organic, never robotic
    const pitchVar = 0.96 + Math.random() * 0.08;

    // 1) Per-weapon decoded IndexedDB / local static AudioBuffer (zero-latency polyphonic, synth disabled)
    const fireSlot = getWeaponFireSlotId(weaponId);
    if (this.isSlotRegistered(fireSlot)) {
      if (this.decodedBuffers.has(fireSlot)) {
        const microJitter = 0.985 + Math.random() * 0.03;
        const sampleGain =
          (profile.category === 'knife'
            ? 0.92
            : isSilenced
            ? 0.85
            : profile.category === 'sniper'
            ? 1.08
            : 0.98) * atten;
        const lowpassHz =
          distance > 1
            ? Math.max(1200, (isSilenced ? 5000 : 16500) / (1 + distance * 0.04))
            : 20000;
        const revSend = profile.reverbSend * (indoor ? 1.3 : 0.65) * atten;
        this.playBufferSlot(fireSlot, {
          gain: sampleGain,
          pan,
          playbackRate: microJitter,
          reverbSend: revSend,
          lowpassHz,
        });
      } else if (this.pendingRawBuffers.has(fireSlot)) {
        void this.flushPendingDecodes();
      }
      return;
    }

    // 2) Fallback weapon-class synthesizer (used ONLY when this weapon has no registered sound)
    if (profile.category === 'knife') {
      const src = ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.Q.value = 2.4;
      bp.frequency.setValueAtTime(2400 * pitchVar, now);
      bp.frequency.exponentialRampToValueAtTime(520, now + 0.13);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.001, now);
      g.gain.linearRampToValueAtTime(0.32 * atten, now + 0.025);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.15);
      src.connect(bp).connect(g).connect(dest);
      src.start(now);
      src.stop(now + 0.16);

      // Subtle steel blade shimmer
      const steel = ctx.createOscillator();
      steel.type = 'sine';
      steel.frequency.setValueAtTime(3400 * pitchVar, now + 0.01);
      steel.frequency.exponentialRampToValueAtTime(2150, now + 0.11);
      const sg = ctx.createGain();
      sg.gain.setValueAtTime(0.055 * atten, now + 0.01);
      sg.gain.exponentialRampToValueAtTime(0.0008, now + 0.12);
      steel.connect(sg).connect(dest);
      steel.start(now + 0.01);
      steel.stop(now + 0.13);
      return;
    }

    // Channel bus with subtle saturation for authentic punch
    const shotBus = ctx.createGain();
    shotBus.gain.value = 1.0;
    if (this.shaperCurve) {
      const shaper = ctx.createWaveShaper();
      shaper.curve = this.shaperCurve;
      shaper.oversample = '2x';
      shotBus.connect(shaper);
      shaper.connect(dest);
    } else {
      shotBus.connect(dest);
    }

    // Send a portion into the tactical arena reverb (stronger indoors or at mid-range)
    if (this.reverbNode && profile.reverbSend > 0.05) {
      const revSend = ctx.createGain();
      const indoorMult = indoor ? 1.45 : 1.0;
      const distRevBoost = Math.min(1.6, 1 + distance * 0.02);
      revSend.gain.value = profile.reverbSend * indoorMult * distRevBoost * atten;
      shotBus.connect(revSend);
      revSend.connect(this.reverbNode);
    }

    // Distance low-pass absorption (far gunfire sounds punchy/boomy rather than shrill)
    const distAirFactor = 1 / (1 + distance * 0.032);

    // LAYER 0: Physical Ballistic Muzzle Impulse (N-wave shockwave + propellant snap)
    if (this.muzzleTransientBuffer) {
      const impSrc = ctx.createBufferSource();
      impSrc.buffer = this.muzzleTransientBuffer;
      const impRate =
        profile.category === 'sniper'
          ? 0.78
          : profile.category === 'shotgun'
          ? 0.82
          : profile.category === 'heavy'
          ? 0.88
          : isSilenced
          ? 1.24
          : profile.category === 'pistol' || profile.category === 'smg'
          ? 1.14
          : 1.0;
      impSrc.playbackRate.setValueAtTime(impRate * pitchVar, now);

      const impFilter = ctx.createBiquadFilter();
      if (isSilenced) {
        impFilter.type = 'bandpass';
        impFilter.Q.value = 1.3;
        impFilter.frequency.setValueAtTime(Math.max(850, 2200 * distAirFactor), now);
      } else {
        impFilter.type = 'lowpass';
        impFilter.frequency.setValueAtTime(Math.max(1400, 9800 * distAirFactor), now);
      }

      const impGain = ctx.createGain();
      const impAmp = (isSilenced ? 0.36 : profile.category === 'sniper' ? 0.96 : 0.82) * atten;
      impGain.gain.setValueAtTime(impAmp, now);
      impGain.gain.exponentialRampToValueAtTime(0.001, now + (isSilenced ? 0.045 : 0.09));
      impSrc.connect(impFilter).connect(impGain).connect(shotBus);
      impSrc.start(now);
      impSrc.stop(now + 0.095);
    }

    // LAYER 1: Supersonic Crack / Muzzle Blast Transient (first 40-115ms)
    const crackSrc = ctx.createBufferSource();
    crackSrc.buffer = this.noiseBuffer;
    const crackFilter = ctx.createBiquadFilter();
    crackFilter.type = isSilenced ? 'bandpass' : 'highpass';
    crackFilter.Q.value = profile.crackQ;
    crackFilter.frequency.setValueAtTime(
      Math.max(480, profile.crackFreq * distAirFactor * pitchVar),
      now
    );
    const crackLp = ctx.createBiquadFilter();
    crackLp.type = 'lowpass';
    crackLp.frequency.setValueAtTime(
      Math.max(1100, (isSilenced ? 4900 : 10200) * distAirFactor),
      now
    );
    const crackGain = ctx.createGain();
    crackGain.gain.setValueAtTime(profile.crackGain * 1.15 * atten, now);
    crackGain.gain.exponentialRampToValueAtTime(0.001, now + profile.crackDur);
    crackSrc.connect(crackFilter).connect(crackLp).connect(crackGain).connect(shotBus);
    crackSrc.start(now, Math.random() * 0.4);
    crackSrc.stop(now + profile.crackDur + 0.015);

    // LAYER 2: Chamber Low-End Punch / Chest Thump (pitch-swept triangle + sine)
    const bodyOsc = ctx.createOscillator();
    bodyOsc.type = isSilenced ? 'sine' : 'triangle';
    bodyOsc.frequency.setValueAtTime(profile.bodyStartHz * 1.06 * pitchVar, now);
    bodyOsc.frequency.exponentialRampToValueAtTime(
      Math.max(24, profile.bodyEndHz),
      now + profile.bodyDur
    );
    const bodyGain = ctx.createGain();
    bodyGain.gain.setValueAtTime(profile.bodyGain * 1.18 * atten, now);
    bodyGain.gain.exponentialRampToValueAtTime(0.001, now + profile.bodyDur + 0.012);
    bodyOsc.connect(bodyGain).connect(shotBus);
    bodyOsc.start(now);
    bodyOsc.stop(now + profile.bodyDur + 0.02);

    // LAYER 3: Weapon Mechanical Receiver Ring + Crisp Steel Bolt/Slide Snap (+10ms)
    const ringOsc = ctx.createOscillator();
    ringOsc.type = isSilenced ? 'sine' : 'sawtooth';
    ringOsc.frequency.setValueAtTime(profile.ringHz * pitchVar, now);
    ringOsc.frequency.exponentialRampToValueAtTime(profile.ringHz * 0.62, now + profile.ringDur);
    const ringBp = ctx.createBiquadFilter();
    ringBp.type = 'bandpass';
    ringBp.Q.value = isSilenced ? 4.2 : 2.8;
    ringBp.frequency.setValueAtTime(profile.ringHz * pitchVar, now);
    const ringGain = ctx.createGain();
    ringGain.gain.setValueAtTime(profile.ringGain * 1.18 * atten, now);
    ringGain.gain.exponentialRampToValueAtTime(0.0008, now + profile.ringDur);
    ringOsc.connect(ringBp).connect(ringGain).connect(shotBus);
    ringOsc.start(now);
    ringOsc.stop(now + profile.ringDur + 0.015);

    if (atten > 0.3) {
      const boltT = now + 0.01;
      const boltOsc = ctx.createOscillator();
      boltOsc.type = 'square';
      boltOsc.frequency.setValueAtTime((isSilenced ? 4200 : 3050) * pitchVar, boltT);
      boltOsc.frequency.exponentialRampToValueAtTime(1450, boltT + 0.018);
      const boltBp = ctx.createBiquadFilter();
      boltBp.type = 'bandpass';
      boltBp.Q.value = 3.2;
      boltBp.frequency.setValueAtTime(isSilenced ? 3900 : 2800, boltT);
      const boltG = ctx.createGain();
      boltG.gain.setValueAtTime((isSilenced ? 0.14 : 0.12) * atten, boltT);
      boltG.gain.exponentialRampToValueAtTime(0.0008, boltT + 0.022);
      boltOsc.connect(boltBp).connect(boltG).connect(shotBus);
      boltOsc.start(boltT);
      boltOsc.stop(boltT + 0.026);
    }

    // LAYER 4: Gunpowder Blast Tail (pink noise shaped with sweeping low-pass)
    const tailSrc = ctx.createBufferSource();
    tailSrc.buffer = this.pinkNoiseBuffer;
    const tailFilter = ctx.createBiquadFilter();
    tailFilter.type = 'lowpass';
    const tailStartCutoff = Math.max(450, profile.tailCutoff * distAirFactor);
    tailFilter.frequency.setValueAtTime(tailStartCutoff, now);
    tailFilter.frequency.exponentialRampToValueAtTime(
      isSilenced ? 360 : 190,
      now + profile.tailDur * (indoor ? 1.25 : 1.0)
    );
    const tailGain = ctx.createGain();
    const tailDuration = profile.tailDur * (indoor ? 1.25 : 1.0);
    tailGain.gain.setValueAtTime(profile.tailGain * 1.12 * atten, now + 0.006);
    tailGain.gain.exponentialRampToValueAtTime(0.0008, now + tailDuration);
    tailSrc.connect(tailFilter).connect(tailGain).connect(shotBus);
    tailSrc.start(now, Math.random() * 0.4);
    tailSrc.stop(now + tailDuration + 0.02);

    // LAYER 5: Signature Mechanical Action Follow-up (Operator bolt / Bucky pump / Marshal lever / LMG belt)
    if (profile.mechType && profile.mechDelay !== undefined && atten > 0.25) {
      this.scheduleMechanicalAction(ctx, dest, now + profile.mechDelay, profile.mechType, atten);
    }
  }

  private scheduleMechanicalAction(
    ctx: AudioContext,
    dest: AudioNode,
    t0: number,
    mechType: 'bolt' | 'pump' | 'lever' | 'belt',
    atten: number
  ) {
    if (!this.noiseBuffer) return;
    if (mechType === 'belt') {
      const osc = ctx.createOscillator();
      osc.type = 'square';
      osc.frequency.setValueAtTime(2200 + Math.random() * 400, t0);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.05 * atten, t0);
      g.gain.exponentialRampToValueAtTime(0.0008, t0 + 0.022);
      osc.connect(g).connect(dest);
      osc.start(t0);
      osc.stop(t0 + 0.025);
      return;
    }

    const steps =
      mechType === 'bolt'
        ? [
            { dt: 0, freq: 1650, dur: 0.055, vol: 0.18 },
            { dt: 0.11, freq: 1120, dur: 0.065, vol: 0.15 },
            { dt: 0.22, freq: 2100, dur: 0.055, vol: 0.2 },
          ]
        : mechType === 'pump'
        ? [
            { dt: 0, freq: 1250, dur: 0.06, vol: 0.18 },
            { dt: 0.13, freq: 1780, dur: 0.06, vol: 0.2 },
          ]
        : [
            { dt: 0, freq: 1950, dur: 0.045, vol: 0.14 },
            { dt: 0.09, freq: 2450, dur: 0.045, vol: 0.16 },
          ];

    for (const s of steps) {
      const src = ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.Q.value = 3.2;
      bp.frequency.setValueAtTime(s.freq, t0 + s.dt);
      const g = ctx.createGain();
      g.gain.setValueAtTime(s.vol * atten, t0 + s.dt);
      g.gain.exponentialRampToValueAtTime(0.0008, t0 + s.dt + s.dur);
      src.connect(bp).connect(g).connect(dest);
      src.start(t0 + s.dt, Math.random() * 0.3);
      src.stop(t0 + s.dt + s.dur + 0.01);
    }
  }

  public playImpactSurface(material: 'concrete' | 'wood' | 'metal' | 'flesh', distance = 0, pan = 0) {
    const ready = this.ensureReady();
    if (!ready || !this.noiseBuffer) return;
    const { ctx, out } = ready;
    const now = ctx.currentTime;
    const atten = distance <= 0 ? 1 : Math.max(0.05, 1 / (1 + distance * 0.09));
    if (atten < 0.06) return;
    const dest = this.createSpatialDest(ctx, out, pan);

    if (material === 'metal') {
      // Crisp ricochet ping + steel spark transient
      const osc = ctx.createOscillator();
      osc.type = 'triangle';
      const baseF = 2650 + Math.random() * 700;
      osc.frequency.setValueAtTime(baseF, now);
      osc.frequency.exponentialRampToValueAtTime(baseF * 0.48, now + 0.14);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.18 * atten, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.15);
      osc.connect(g).connect(dest);
      osc.start(now);
      osc.stop(now + 0.16);
      return;
    }

    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = ctx.createBiquadFilter();
    filter.type = material === 'wood' ? 'bandpass' : 'lowpass';
    filter.frequency.setValueAtTime(
      material === 'wood' ? 760 : material === 'flesh' ? 580 : 1850,
      now
    );
    const g = ctx.createGain();
    g.gain.setValueAtTime((material === 'flesh' ? 0.22 : 0.17) * atten, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
    src.connect(filter).connect(g).connect(dest);
    src.start(now, Math.random() * 0.3);
    src.stop(now + 0.1);
  }

  public playShellClink() {
    const ready = this.ensureReady();
    if (!ready) return;
    const { ctx, out } = ready;
    const now = ctx.currentTime;
    [0, 0.045].forEach((offset, i) => {
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime((4800 + Math.random() * 1100) * (i === 0 ? 1 : 0.92), now + offset);
      osc.frequency.exponentialRampToValueAtTime(3200, now + offset + 0.032);
      const g = ctx.createGain();
      g.gain.setValueAtTime((i === 0 ? 0.045 : 0.025), now + offset);
      g.gain.exponentialRampToValueAtTime(0.0006, now + offset + 0.036);
      osc.connect(g).connect(out);
      osc.start(now + offset);
      osc.stop(now + offset + 0.04);
    });
  }

  public playBarrierDrop() {
    const ready = this.ensureReady();
    if (!ready) return;
    const { ctx, out } = ready;
    const now = ctx.currentTime;
    // VALORANT buy-barrier dissolve hum + crisp release chime
    [659.25, 493.88, 329.63].forEach((freq, i) => {
      const osc = ctx.createOscillator();
      osc.type = i === 0 ? 'sine' : 'triangle';
      osc.frequency.setValueAtTime(freq, now + i * 0.04);
      osc.frequency.exponentialRampToValueAtTime(freq * 0.5, now + 0.52);
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.22 / (i + 1), now + i * 0.04);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.55);
      osc.connect(gain).connect(out);
      osc.start(now + i * 0.04);
      osc.stop(now + 0.58);
    });
  }

  /**
   * Authentic VALORANT headshot helmet-dink (ceramic/metallic crack + glassy ping)
   * vs tight body armor impact thud.
   */
  public playHitmarker(headshot: boolean) {
    const ready = this.ensureReady();
    if (!ready || !this.noiseBuffer) return;
    const { ctx, out } = ready;
    const now = ctx.currentTime;

    if (headshot) {
      // Iconic 3-layer VALORANT helmet-shatter crunch + crystalline metallic dink
      // Layer A: Dual-band helmet shatter crunch (2100Hz + 4400Hz)
      for (const band of [
        { freq: 2100, q: 1.6, amp: 0.46, dur: 0.062 },
        { freq: 4400, q: 2.2, amp: 0.34, dur: 0.048 },
      ]) {
        const crunch = ctx.createBufferSource();
        crunch.buffer = this.noiseBuffer;
        const bp = ctx.createBiquadFilter();
        bp.type = 'bandpass';
        bp.Q.value = band.q;
        bp.frequency.setValueAtTime(band.freq, now);
        const cg = ctx.createGain();
        cg.gain.setValueAtTime(band.amp, now);
        cg.gain.exponentialRampToValueAtTime(0.001, now + band.dur);
        crunch.connect(bp).connect(cg).connect(out);
        crunch.start(now, Math.random() * 0.25);
        crunch.stop(now + band.dur + 0.012);
      }

      // Layer B: Low-mid helmet crack punch (410Hz -> 105Hz)
      const crackLow = ctx.createOscillator();
      crackLow.type = 'triangle';
      crackLow.frequency.setValueAtTime(410, now);
      crackLow.frequency.exponentialRampToValueAtTime(105, now + 0.055);
      const clG = ctx.createGain();
      clG.gain.setValueAtTime(0.42, now);
      clG.gain.exponentialRampToValueAtTime(0.001, now + 0.062);
      crackLow.connect(clG).connect(out);
      crackLow.start(now);
      crackLow.stop(now + 0.07);

      // Layer C: Crystalline dual-harmonic metallic dink + high shimmer into arena reverb
      const dinkBus = ctx.createGain();
      dinkBus.gain.value = 1.0;
      dinkBus.connect(out);
      if (this.reverbNode) {
        const revS = ctx.createGain();
        revS.gain.value = 0.42;
        dinkBus.connect(revS);
        revS.connect(this.reverbNode);
      }

      const ping1 = ctx.createOscillator();
      ping1.type = 'triangle';
      ping1.frequency.setValueAtTime(2720, now);
      ping1.frequency.exponentialRampToValueAtTime(1960, now + 0.125);
      const g1 = ctx.createGain();
      g1.gain.setValueAtTime(0.54, now);
      g1.gain.exponentialRampToValueAtTime(0.001, now + 0.135);
      ping1.connect(g1).connect(dinkBus);
      ping1.start(now);
      ping1.stop(now + 0.145);

      const ping2 = ctx.createOscillator();
      ping2.type = 'sine';
      ping2.frequency.setValueAtTime(4320, now);
      ping2.frequency.exponentialRampToValueAtTime(3380, now + 0.1);
      const g2 = ctx.createGain();
      g2.gain.setValueAtTime(0.32, now);
      g2.gain.exponentialRampToValueAtTime(0.001, now + 0.11);
      ping2.connect(g2).connect(dinkBus);
      ping2.start(now);
      ping2.stop(now + 0.12);

      const shimmer = ctx.createOscillator();
      shimmer.type = 'sine';
      shimmer.frequency.setValueAtTime(6100, now);
      shimmer.frequency.exponentialRampToValueAtTime(5200, now + 0.065);
      const sg = ctx.createGain();
      sg.gain.setValueAtTime(0.16, now);
      sg.gain.exponentialRampToValueAtTime(0.0008, now + 0.072);
      shimmer.connect(sg).connect(dinkBus);
      shimmer.start(now);
      shimmer.stop(now + 0.08);
    } else {
      // Tight kevlar body armor thump + crisp short impact tick
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(540, now);
      osc.frequency.exponentialRampToValueAtTime(145, now + 0.055);
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.28, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.068);
      osc.connect(gain).connect(out);
      osc.start(now);
      osc.stop(now + 0.078);

      const tick = ctx.createBufferSource();
      tick.buffer = this.noiseBuffer;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.Q.value = 2.0;
      bp.frequency.setValueAtTime(1450, now);
      const tg = ctx.createGain();
      tg.gain.setValueAtTime(0.16, now);
      tg.gain.exponentialRampToValueAtTime(0.001, now + 0.032);
      tick.connect(bp).connect(tg).connect(out);
      tick.start(now, Math.random() * 0.3);
      tick.stop(now + 0.04);
    }
  }

  /**
   * Authentic VALORANT multi-kill musical chime progression (A4 = 440Hz):
   * 1K: E4 (329.63 Hz)
   * 2K: F#4 (369.99 Hz)
   * 3K: G4 (392.00 Hz)
   * 4K: A4 (440.00 Hz)
   * 5K+ (ACE): Iconic E - E - E - G rhythmic motif resolving into dramatic triumphant ACE fanfare!
   */
  public playKillChime(streakCount: number, headshot: boolean, isFinalKill = false) {
    const clampedKill = Math.min(5, Math.max(1, Math.round(streakCount)));
    const killSlot = `kill_${clampedKill}` as SoundSlotId;
    const hsDelay = headshot ? 0.035 : 0;
    if (this.isSlotRegistered(killSlot)) {
      if (this.decodedBuffers.has(killSlot)) {
        const killGain = clampedKill >= 5 || isFinalKill ? 1.1 : 1.0;
        this.playBufferSlot(killSlot, { gain: killGain, delaySec: hsDelay });
      } else if (this.pendingRawBuffers.has(killSlot)) {
        void this.flushPendingDecodes();
      }
      return;
    }
    const ready = this.ensureReady(false, 'kill');
    if (!ready) return;
    const { ctx, out } = ready;
    // Separate kill chime slightly after headshot dink so players hear DINK -> KILL CHIME!
    const tStart = ctx.currentTime + hsDelay;

    const isAce = streakCount >= 5;

    // Deep 808 sub-bass drop present on every VALORANT kill confirmation
    const sub = ctx.createOscillator();
    sub.type = 'sine';
    sub.frequency.setValueAtTime(isAce ? 120 : isFinalKill ? 112 : 98, tStart);
    sub.frequency.exponentialRampToValueAtTime(34, tStart + (isAce ? 0.62 : isFinalKill ? 0.46 : 0.28));
    const subG = ctx.createGain();
    subG.gain.setValueAtTime(isAce ? 0.62 : isFinalKill ? 0.48 : 0.38, tStart);
    subG.gain.exponentialRampToValueAtTime(0.001, tStart + (isAce ? 0.68 : 0.34));
    sub.connect(subG).connect(out);
    sub.start(tStart);
    sub.stop(tStart + 0.72);

    // Metallic glass kill-confirm shimmer transient
    if (this.noiseBuffer) {
      const shimmer = ctx.createBufferSource();
      shimmer.buffer = this.noiseBuffer;
      const hp = ctx.createBiquadFilter();
      hp.type = 'bandpass';
      hp.Q.value = 3.0;
      hp.frequency.setValueAtTime(headshot ? 5100 : 3900, tStart);
      const sg = ctx.createGain();
      sg.gain.setValueAtTime(headshot ? 0.28 : 0.18, tStart);
      sg.gain.exponentialRampToValueAtTime(0.001, tStart + 0.095);
      shimmer.connect(hp).connect(sg).connect(out);
      shimmer.start(tStart, Math.random() * 0.2);
      shimmer.stop(tStart + 0.105);
    }

    if (isAce) {
      // VALORANT 5K ACE: Rhythmic E4 - E4 - E4 - G4 motif + soaring Em9 radiant chord fanfare
      const motif: Array<{ t: number; f: number; dur: number; amp: number }> = [
        { t: 0.0, f: 329.63, dur: 0.17, amp: 0.34 }, // E4
        { t: 0.115, f: 329.63, dur: 0.17, amp: 0.34 }, // E4
        { t: 0.23, f: 329.63, dur: 0.18, amp: 0.36 }, // E4
        { t: 0.355, f: 392.0, dur: 0.98, amp: 0.42 }, // G4 resolve!
      ];
      for (const n of motif) {
        this.playBellTone(ctx, out, tStart + n.t, n.f, n.dur, n.amp, true);
        this.playBellTone(ctx, out, tStart + n.t, n.f * 2.0, n.dur * 0.82, n.amp * 0.5, true);
      }
      // Triumphant radiant power chord landing on G4 beat
      const aceChord = [164.81, 246.94, 329.63, 493.88, 659.25, 783.99, 987.77]; // E3, B3, E4, B4, E5, G5, B5
      aceChord.forEach((freq, idx) => {
        this.playBellTone(
          ctx,
          out,
          tStart + 0.355 + idx * 0.015,
          freq,
          1.48,
          idx < 2 ? 0.26 : 0.2,
          true
        );
      });
      return;
    }

    // Standard 1K - 4K ascending VALORANT minor-scale signature: E4, F#4, G4, A4
    const killRoots = [329.63, 369.99, 392.0, 440.0];
    const root = killRoots[Math.min(Math.max(streakCount - 1, 0), 3)];
    const dur = isFinalKill ? 1.02 : 0.62;

    // Fundamental + fifth + octave + crystal upper overtone
    this.playBellTone(ctx, out, tStart, root, dur, 0.38, true);
    this.playBellTone(ctx, out, tStart + 0.01, root * 1.5, dur * 0.86, 0.26, true);
    this.playBellTone(ctx, out, tStart + 0.02, root * 2.0, dur * 0.74, headshot ? 0.28 : 0.2, true);

    if (headshot || streakCount >= 2 || isFinalKill) {
      this.playBellTone(ctx, out, tStart + 0.03, root * 3.0, dur * 0.55, 0.14, true);
    }
    if (isFinalKill) {
      // Dramatic low-octave power chord tail on final kill of round
      this.playBellTone(ctx, out, tStart + 0.018, root * 0.5, 1.15, 0.3, true);
      this.playBellTone(ctx, out, tStart + 0.042, root * 2.5, 0.92, 0.17, true);
    }
  }

  private playBellTone(
    ctx: AudioContext,
    out: GainNode,
    t0: number,
    freq: number,
    dur: number,
    amp: number,
    sendReverb: boolean
  ) {
    // VALORANT metallic-crystal brass-bell voice: triangle body + warm detuned saw + octave shimmer + strike ping
    const osc = ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(freq, t0);

    const oscSaw = ctx.createOscillator();
    oscSaw.type = 'sawtooth';
    oscSaw.frequency.setValueAtTime(freq * 1.0035, t0);

    const sawGain = ctx.createGain();
    sawGain.gain.setValueAtTime(0.32, t0);
    sawGain.gain.exponentialRampToValueAtTime(0.06, t0 + Math.min(0.25, dur));

    const oscOct = ctx.createOscillator();
    oscOct.type = 'sine';
    oscOct.frequency.setValueAtTime(freq * 2.002, t0);
    const octGain = ctx.createGain();
    octGain.gain.setValueAtTime(0.24, t0);

    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(Math.min(11000, freq * 7.5), t0);
    lp.frequency.exponentialRampToValueAtTime(Math.max(680, freq * 1.75), t0 + dur);

    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0008, t0);
    g.gain.linearRampToValueAtTime(amp, t0 + 0.006);
    g.gain.exponentialRampToValueAtTime(0.0008, t0 + dur);

    osc.connect(lp);
    oscSaw.connect(sawGain).connect(lp);
    oscOct.connect(octGain).connect(lp);
    lp.connect(g);
    g.connect(out);

    // Crisp metallic anvil strike transient (first 18ms)
    const strike = ctx.createOscillator();
    strike.type = 'sine';
    strike.frequency.setValueAtTime(Math.min(12500, freq * 4.5), t0);
    const strikeG = ctx.createGain();
    strikeG.gain.setValueAtTime(amp * 0.28, t0);
    strikeG.gain.exponentialRampToValueAtTime(0.0008, t0 + 0.022);
    strike.connect(strikeG).connect(out);
    strike.start(t0);
    strike.stop(t0 + 0.028);

    if (sendReverb && this.reverbNode) {
      const rs = ctx.createGain();
      rs.gain.value = 0.52;
      g.connect(rs);
      rs.connect(this.reverbNode);
    }

    osc.start(t0);
    oscSaw.start(t0);
    oscOct.start(t0);
    osc.stop(t0 + dur + 0.04);
    oscSaw.stop(t0 + dur + 0.04);
    oscOct.stop(t0 + dur + 0.04);
  }

  public playRoundResult(victory: boolean) {
    const ready = this.ensureReady(false, 'announcer');
    if (!ready) return;
    const { ctx, out } = ready;
    const now = ctx.currentTime;
    const notes = victory
      ? [329.63, 392.0, 493.88, 659.25] // E minor/major radiant victory rise
      : [329.63, 293.66, 246.94, 196.0];
    notes.forEach((freq, idx) => {
      this.playBellTone(
        ctx,
        out,
        now + idx * 0.095,
        freq,
        idx === notes.length - 1 ? 0.85 : 0.42,
        victory ? 0.22 : 0.16,
        true
      );
    });
  }

  public playPingSound(urgent = false) {
    const ready = this.ensureReady();
    if (!ready) return;
    const { ctx, out } = ready;
    const now = ctx.currentTime;
    const freqs = urgent ? [1180, 1560] : [880, 1175];
    freqs.forEach((f, idx) => {
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      const t0 = now + idx * 0.06;
      osc.frequency.setValueAtTime(f, t0);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.16, t0);
      g.gain.exponentialRampToValueAtTime(0.001, t0 + 0.14);
      osc.connect(g).connect(out);
      osc.start(t0);
      osc.stop(t0 + 0.15);
    });
  }

  /**
   * Authentic multi-stage mechanical weapon reload:
   * mag latch -> mag out -> mag insert slap -> crisp metallic bolt rack.
   */
  public playReload(weaponId: WeaponId = 'vandal') {
    const reloadSlot = getWeaponReloadSlotId(weaponId);
    if (!reloadSlot) return;
    if (this.isSlotRegistered(reloadSlot)) {
      if (this.decodedBuffers.has(reloadSlot)) {
        this.playBufferSlot(reloadSlot, { gain: 0.96 });
      } else if (this.pendingRawBuffers.has(reloadSlot)) {
        void this.flushPendingDecodes();
      }
      return;
    }
    const ready = this.ensureReady();
    if (!ready || !this.noiseBuffer) return;
    const { ctx, out } = ready;
    const now = ctx.currentTime;
    const profile = WEAPON_AUDIO_PROFILES[weaponId] || WEAPON_AUDIO_PROFILES.vandal;
    const isLight =
      profile.category === 'pistol' ||
      profile.category === 'silenced_pistol' ||
      profile.category === 'smg' ||
      profile.category === 'silenced_smg';
    const isHeavy =
      profile.category === 'sniper' ||
      profile.category === 'heavy' ||
      profile.category === 'shotgun';
    const pitchScale = isLight ? 1.18 : isHeavy ? 0.82 : 1.0;
    const timeScale = isLight ? 0.82 : isHeavy ? 1.2 : 1.0;

    const triggerMetalClick = (t: number, fStart: number, fEnd: number, dur: number, amp: number) => {
      const osc = ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(fStart * pitchScale, t);
      osc.frequency.exponentialRampToValueAtTime(Math.max(90, fEnd * pitchScale), t + dur);
      const g = ctx.createGain();
      g.gain.setValueAtTime(amp, t);
      g.gain.exponentialRampToValueAtTime(0.0008, t + dur);
      osc.connect(g).connect(out);
      osc.start(t);
      osc.stop(t + dur + 0.01);
    };

    const stages = [
      { t: 0.0, freq: 1850, q: 3.4, dur: 0.042, amp: 0.22 }, // mag release latch click
      { t: 0.14 * timeScale, freq: 920, q: 2.0, dur: 0.095, amp: 0.19 }, // hollow mag slide out
      { t: 0.42 * timeScale, freq: 760, q: 1.5, dur: 0.08, amp: 0.3 }, // solid mag slap in
      { t: 0.64 * timeScale, freq: 2450, q: 3.2, dur: 0.06, amp: 0.25 }, // steel bolt pull back
      { t: 0.75 * timeScale, freq: 2950, q: 3.6, dur: 0.055, amp: 0.29 }, // spring bolt slam forward
    ];

    for (const st of stages) {
      const src = ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.Q.value = st.q;
      bp.frequency.setValueAtTime(st.freq * pitchScale, now + st.t);
      const g = ctx.createGain();
      g.gain.setValueAtTime(st.amp, now + st.t);
      g.gain.exponentialRampToValueAtTime(0.0008, now + st.t + st.dur);
      src.connect(bp).connect(g).connect(out);
      src.start(now + st.t, Math.random() * 0.3);
      src.stop(now + st.t + st.dur + 0.015);
    }

    // Steel mag-latch ping + mag-well body slap thud + bolt steel lock snap
    triggerMetalClick(now, 3200, 1450, 0.032, 0.18);
    triggerMetalClick(now + 0.42 * timeScale, 195, 72, 0.075, 0.34);
    triggerMetalClick(now + 0.64 * timeScale, 4200, 2200, 0.04, 0.14);
    triggerMetalClick(now + 0.75 * timeScale, 2950, 1100, 0.048, 0.22);
    triggerMetalClick(now + 0.755 * timeScale, 240, 92, 0.055, 0.24);
  }

  /**
   * Authentic VALORANT-style tactical footsteps with 2-stage heel/toe impact,
   * surface grit texture (concrete/wood/metal/sand), left/right alternation,
   * and full 3D stereo distance attenuation for enemy & ally footsteps!
   */
  public playFootstep(
    surface: FootstepSurface = 'concrete',
    distance = 0,
    pan = 0,
    isEnemy = false
  ) {
    const ready = this.ensureReady(false, 'footstep');
    if (!ready || !this.noiseBuffer || !this.pinkNoiseBuffer) return;
    const { ctx, out } = ready;
    const now = ctx.currentTime;

    // VALORANT footstep audibility radius (~28m)
    if (distance > 28) return;
    const distAtten =
      distance <= 0
        ? 0.92
        : Math.max(0.02, Math.pow(1 - distance / 28, 1.5) * (isEnemy ? 1.25 : 0.84));
    if (distAtten < 0.025) return;

    const dest = this.createSpatialDest(ctx, out, pan);
    this.stepParity = 1 - this.stepParity;
    const lrPitch = (this.stepParity === 0 ? 0.95 : 1.06) * (0.97 + Math.random() * 0.06);

    // 1) Boot heel low-mid impact thud
    const heelOsc = ctx.createOscillator();
    heelOsc.type = 'sine';
    const heelStart =
      surface === 'wood'
        ? 185
        : surface === 'metal'
        ? 230
        : surface === 'sand'
        ? 110
        : 142;
    heelOsc.frequency.setValueAtTime(heelStart * lrPitch, now);
    heelOsc.frequency.exponentialRampToValueAtTime(42, now + 0.055);
    const heelG = ctx.createGain();
    heelG.gain.setValueAtTime((surface === 'sand' ? 0.14 : 0.23) * distAtten, now);
    heelG.gain.exponentialRampToValueAtTime(0.0008, now + 0.064);
    heelOsc.connect(heelG).connect(dest);
    heelOsc.start(now);
    heelOsc.stop(now + 0.072);

    // 2) Crisp rubber-sole / surface grit slap (the iconic VALORANT crisp step clarity)
    const grit = ctx.createBufferSource();
    grit.buffer = surface === 'sand' ? this.noiseBuffer : this.pinkNoiseBuffer;
    const gritFilter = ctx.createBiquadFilter();
    gritFilter.type = 'bandpass';
    gritFilter.Q.value = surface === 'metal' ? 3.2 : surface === 'sand' ? 1.1 : 1.7;
    const gritCenter =
      surface === 'metal'
        ? 1720
        : surface === 'wood'
        ? 720
        : surface === 'sand'
        ? 2450
        : 1180;
    gritFilter.frequency.setValueAtTime(gritCenter * lrPitch, now);
    const gritG = ctx.createGain();
    gritG.gain.setValueAtTime((surface === 'sand' ? 0.19 : 0.27) * distAtten, now);
    gritG.gain.exponentialRampToValueAtTime(0.0008, now + (surface === 'sand' ? 0.09 : 0.058));
    grit.connect(gritFilter).connect(gritG).connect(dest);
    grit.start(now, Math.random() * 0.4);
    grit.stop(now + 0.1);

    // 3) Crisp toe roll micro-tap (+0.036s) for realistic human stride cadence
    const toe = ctx.createBufferSource();
    toe.buffer = this.noiseBuffer;
    const toeBp = ctx.createBiquadFilter();
    toeBp.type = 'bandpass';
    toeBp.Q.value = 1.9;
    toeBp.frequency.setValueAtTime((surface === 'wood' ? 920 : 1580) * lrPitch, now + 0.036);
    const toeG = ctx.createGain();
    toeG.gain.setValueAtTime(0.11 * distAtten, now + 0.036);
    toeG.gain.exponentialRampToValueAtTime(0.0008, now + 0.085);
    toe.connect(toeBp).connect(toeG).connect(dest);
    toe.start(now + 0.036, Math.random() * 0.4);
    toe.stop(now + 0.095);

    // 4) Metal floor subtle ring
    if (surface === 'metal') {
      const mOsc = ctx.createOscillator();
      mOsc.type = 'triangle';
      mOsc.frequency.setValueAtTime(640 * lrPitch, now);
      const mg = ctx.createGain();
      mg.gain.setValueAtTime(0.075 * distAtten, now);
      mg.gain.exponentialRampToValueAtTime(0.0008, now + 0.11);
      mOsc.connect(mg).connect(dest);
      mOsc.start(now);
      mOsc.stop(now + 0.12);
    }
  }

  public playLand(surface: FootstepSurface = 'concrete', distance = 0, pan = 0) {
    const ready = this.ensureReady(false, 'footstep');
    if (!ready || !this.pinkNoiseBuffer) return;
    const { ctx, out } = ready;
    const now = ctx.currentTime;
    const atten = distance <= 0 ? 1 : Math.max(0.05, 1 - distance / 26);
    const dest = this.createSpatialDest(ctx, out, pan);

    const thud = ctx.createOscillator();
    thud.type = 'sine';
    thud.frequency.setValueAtTime(surface === 'wood' ? 145 : 118, now);
    thud.frequency.exponentialRampToValueAtTime(34, now + 0.11);
    const tg = ctx.createGain();
    tg.gain.setValueAtTime(0.32 * atten, now);
    tg.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
    thud.connect(tg).connect(dest);
    thud.start(now);
    thud.stop(now + 0.13);

    const scrape = ctx.createBufferSource();
    scrape.buffer = this.pinkNoiseBuffer;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(surface === 'sand' ? 2200 : 950, now);
    const sg = ctx.createGain();
    sg.gain.setValueAtTime(0.22 * atten, now);
    sg.gain.exponentialRampToValueAtTime(0.001, now + 0.11);
    scrape.connect(lp).connect(sg).connect(dest);
    scrape.start(now, Math.random() * 0.3);
    scrape.stop(now + 0.12);
  }

  public playBuySound() {
    const ready = this.ensureReady();
    if (!ready) return;
    const { ctx, out } = ready;
    const now = ctx.currentTime;
    // Crisp VALORANT buy-menu equip confirmation (two quick metallic-glass notes)
    [783.99, 1174.66].forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      osc.type = 'triangle';
      const t0 = now + idx * 0.042;
      osc.frequency.setValueAtTime(freq, t0);
      const g = ctx.createGain();
      g.gain.setValueAtTime(idx === 0 ? 0.12 : 0.15, t0);
      g.gain.exponentialRampToValueAtTime(0.0008, t0 + 0.09);
      osc.connect(g).connect(out);
      osc.start(t0);
      osc.stop(t0 + 0.1);
    });
  }

  public playAbility(type: 'dash' | 'updraft' | 'smoke' | 'recon' | 'flash' | 'heal' | 'wall' | 'shock') {
    const ready = this.ensureReady(false, 'ability');
    if (!ready) return;
    const { ctx, out } = ready;
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    if (type === 'dash' || type === 'updraft') {
      osc.type = 'sine';
      osc.frequency.setValueAtTime(type === 'updraft' ? 280 : 420, now);
      osc.frequency.exponentialRampToValueAtTime(type === 'updraft' ? 760 : 140, now + 0.22);
      gain.gain.setValueAtTime(0.24, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
    } else if (type === 'recon') {
      osc.type = 'sine';
      osc.frequency.setValueAtTime(520, now);
      osc.frequency.exponentialRampToValueAtTime(1180, now + 0.38);
      gain.gain.setValueAtTime(0.26, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.42);
    } else if (type === 'flash') {
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(2200, now);
      osc.frequency.exponentialRampToValueAtTime(640, now + 0.25);
      gain.gain.setValueAtTime(0.25, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.28);
    } else if (type === 'heal') {
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(440, now);
      osc.frequency.linearRampToValueAtTime(660, now + 0.32);
      gain.gain.setValueAtTime(0.2, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.35);
    } else {
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(310, now);
      osc.frequency.exponentialRampToValueAtTime(160, now + 0.2);
      gain.gain.setValueAtTime(0.22, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
    }
    osc.connect(gain).connect(out);
    osc.start(now);
    osc.stop(now + 0.45);
  }

  public playSpikeBeep(urgent = false) {
    const ready = this.ensureReady();
    if (!ready) return;
    const { ctx, out } = ready;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(urgent ? 1320 : 880, now);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(urgent ? 0.24 : 0.16, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
    osc.connect(gain).connect(out);
    osc.start(now);
    osc.stop(now + 0.1);
  }

  public playSpikeExplode() {
    const ready = this.ensureReady();
    if (!ready || !this.noiseBuffer) return;
    const { ctx, out } = ready;
    const now = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(680, now);
    filter.frequency.exponentialRampToValueAtTime(55, now + 1.05);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.75, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 1.15);
    src.connect(filter).connect(gain).connect(out);
    src.start(now);
    src.stop(now + 1.2);
  }

  public playFlashTinnitus(intensity = 1.0) {
    const ready = this.ensureReady();
    if (!ready) return;
    const { ctx, out } = ready;
    const now = ctx.currentTime;
    const clamped = Math.max(0.25, Math.min(1.0, intensity));
    const dur = 1.5 + clamped * 1.45;

    // Initial bright flashbang pop transient
    if (this.noiseBuffer) {
      const popSrc = ctx.createBufferSource();
      popSrc.buffer = this.noiseBuffer;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(1850, now);
      bp.Q.value = 1.1;
      const popGain = ctx.createGain();
      popGain.gain.setValueAtTime(0.32 * clamped, now);
      popGain.gain.exponentialRampToValueAtTime(0.0008, now + 0.22);
      popSrc.connect(bp).connect(popGain).connect(out);
      popSrc.start(now);
      popSrc.stop(now + 0.24);
    }

    // Dual-oscillator high-pitched ear-ringing shimmer that smoothly decays as vision returns
    const freqs = [3680, 3960];
    freqs.forEach((f, idx) => {
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(f, now);
      osc.frequency.exponentialRampToValueAtTime(f * 0.94, now + dur);

      const g = ctx.createGain();
      const peak = (idx === 0 ? 0.14 : 0.08) * clamped;
      g.gain.setValueAtTime(0.001, now);
      g.gain.linearRampToValueAtTime(peak, now + 0.04);
      g.gain.setValueAtTime(peak * 0.88, now + dur * 0.35);
      g.gain.exponentialRampToValueAtTime(0.0006, now + dur);

      osc.connect(g).connect(out);
      osc.start(now);
      osc.stop(now + dur + 0.04);
    });
  }

  public playUiClick(positive = true) {
    const ready = this.ensureReady(true, 'ui');
    if (!ready) return;
    const { ctx, out } = ready;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(positive ? 740 : 320, now);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.12, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.055);
    osc.connect(gain).connect(out);
    osc.start(now);
    osc.stop(now + 0.065);
  }

  public playUiHover() {
    if (!this.ctx || this.ctx.state !== 'running') return;
    const ready = this.ensureReady(true, 'ui');
    if (!ready) return;
    const { ctx, out } = ready;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(1180, now);
    osc.frequency.exponentialRampToValueAtTime(920, now + 0.025);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.032, now);
    gain.gain.exponentialRampToValueAtTime(0.0008, now + 0.028);
    osc.connect(gain).connect(out);
    osc.start(now);
    osc.stop(now + 0.032);
  }

  public playUiBack() {
    const ready = this.ensureReady(true, 'ui');
    if (!ready) return;
    const { ctx, out } = ready;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(420, now);
    osc.frequency.exponentialRampToValueAtTime(240, now + 0.075);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.09, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.08);
    osc.connect(gain).connect(out);
    osc.start(now);
    osc.stop(now + 0.085);
  }

  public playUiConfirm() {
    const ready = this.ensureReady(true, 'ui');
    if (!ready) return;
    const { ctx, out } = ready;
    const now = ctx.currentTime;
    [523.25, 783.99].forEach((freq, idx) => {
      const t0 = now + idx * 0.042;
      const osc = ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, t0);
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.11, t0);
      gain.gain.exponentialRampToValueAtTime(0.0008, t0 + 0.09);
      osc.connect(gain).connect(out);
      osc.start(t0);
      osc.stop(t0 + 0.1);
    });
  }

  public playMatchFoundChime() {
    const ready = this.ensureReady(true, 'announcer');
    if (!ready) return;
    const { ctx, out } = ready;
    const now = ctx.currentTime;
    // Crisp 3-note tactical horn chord + sub impact
    [440, 659.25, 880].forEach((freq, idx) => {
      const t0 = now + idx * 0.055;
      const osc = ctx.createOscillator();
      osc.type = 'sawtooth';
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(2400, t0);
      filter.frequency.exponentialRampToValueAtTime(620, t0 + 0.36);
      osc.frequency.setValueAtTime(freq, t0);
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.001, t0);
      gain.gain.linearRampToValueAtTime(0.09, t0 + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0008, t0 + 0.38);
      osc.connect(filter).connect(gain).connect(out);
      osc.start(t0);
      osc.stop(t0 + 0.4);
    });
  }

  public playAgentLockIn() {
    const ready = this.ensureReady(true, 'ui');
    if (!ready) return;
    const { ctx, out } = ready;
    const now = ctx.currentTime;
    [330, 493.88, 659.25, 987.77].forEach((freq, idx) => {
      const t0 = now + idx * 0.036;
      const osc = ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, t0);
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.11, t0);
      gain.gain.exponentialRampToValueAtTime(0.0008, t0 + 0.24);
      osc.connect(gain).connect(out);
      osc.start(t0);
      osc.stop(t0 + 0.26);
    });
  }

  public playEmptyClick() {
    const ready = this.ensureReady();
    if (!ready) return;
    const { ctx, out } = ready;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    osc.type = 'square';
    osc.frequency.setValueAtTime(1450, now);
    osc.frequency.exponentialRampToValueAtTime(480, now + 0.025);
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(1800, now);
    bp.Q.value = 2.4;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.11, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.032);
    osc.connect(bp).connect(gain).connect(out);
    osc.start(now);
    osc.stop(now + 0.036);
  }

  public playWeaponPickup() {
    const ready = this.ensureReady();
    if (!ready) return;
    const { ctx, out } = ready;
    const now = ctx.currentTime;
    [290, 520].forEach((freq, idx) => {
      const t0 = now + idx * 0.048;
      const osc = ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, t0);
      osc.frequency.exponentialRampToValueAtTime(freq * 1.18, t0 + 0.065);
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.12, t0);
      gain.gain.exponentialRampToValueAtTime(0.001, t0 + 0.075);
      osc.connect(gain).connect(out);
      osc.start(t0);
      osc.stop(t0 + 0.085);
    });
  }

  public playFirstBloodSting() {
    const ready = this.ensureReady();
    if (!ready) return;
    const { ctx, out } = ready;
    const now = ctx.currentTime;
    [392.0, 587.33, 783.99].forEach((freq, idx) => {
      const t0 = now + idx * 0.035;
      const osc = ctx.createOscillator();
      osc.type = 'sawtooth';
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(2200, t0);
      lp.frequency.exponentialRampToValueAtTime(640, t0 + 0.28);
      osc.frequency.setValueAtTime(freq, t0);
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.001, t0);
      gain.gain.linearRampToValueAtTime(0.09, t0 + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0008, t0 + 0.3);
      osc.connect(lp).connect(gain).connect(out);
      osc.start(t0);
      osc.stop(t0 + 0.32);
    });
  }

  public playClutchFanfare() {
    const ready = this.ensureReady();
    if (!ready) return;
    const { ctx, out } = ready;
    const now = ctx.currentTime;
    [440, 554.37, 659.25, 880, 1108.73].forEach((freq, idx) => {
      const t0 = now + idx * 0.065;
      const osc = ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, t0);
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.001, t0);
      gain.gain.linearRampToValueAtTime(0.11, t0 + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0008, t0 + 0.52);
      osc.connect(gain).connect(out);
      osc.start(t0);
      osc.stop(t0 + 0.56);
    });
  }

  public playAceFanfare() {
    const ready = this.ensureReady();
    if (!ready) return;
    const { ctx, out } = ready;
    const now = ctx.currentTime;
    const notes = [523.25, 659.25, 783.99, 1046.5, 1318.51];
    notes.forEach((freq, idx) => {
      const t0 = now + idx * 0.072;
      const osc = ctx.createOscillator();
      osc.type = 'sawtooth';
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(3200, t0);
      lp.frequency.exponentialRampToValueAtTime(880, t0 + 0.65);
      osc.frequency.setValueAtTime(freq, t0);
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.001, t0);
      gain.gain.linearRampToValueAtTime(0.105, t0 + 0.025);
      gain.gain.exponentialRampToValueAtTime(0.0008, t0 + 0.72);
      osc.connect(lp).connect(gain).connect(out);
      osc.start(t0);
      osc.stop(t0 + 0.76);
    });
  }

  public playMatchEndFanfare(won: boolean) {
    const ready = this.ensureReady(true, 'announcer');
    if (!ready) return;
    const { ctx, out } = ready;
    const now = ctx.currentTime;
    const notes = won
      ? [261.63, 329.63, 392.0, 523.25, 659.25]
      : [293.66, 261.63, 220.0, 174.61];
    notes.forEach((freq, idx) => {
      const t0 = now + idx * (won ? 0.095 : 0.14);
      const osc = ctx.createOscillator();
      osc.type = won ? 'triangle' : 'sawtooth';
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(won ? 2600 : 1200, t0);
      lp.frequency.exponentialRampToValueAtTime(won ? 760 : 280, t0 + 0.9);
      osc.frequency.setValueAtTime(freq, t0);
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.001, t0);
      gain.gain.linearRampToValueAtTime(won ? 0.13 : 0.095, t0 + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.0008, t0 + 0.95);
      osc.connect(lp).connect(gain).connect(out);
      osc.start(t0);
      osc.stop(t0 + 1.0);
    });
  }
}

export const audioEngine = new TacticalAudioEngine();
