import type * as THREE from 'three';
import { assetManager } from './assetManager';
import type { GraphicsQuality, PerfTelemetry, ResolvedGraphicsQuality } from './types';

const RING_CAPACITY = 240;
const SORT_SCRATCH = new Float64Array(RING_CAPACITY);

const QUALITY_STORAGE_KEY = 'rp_graphics_settings_v1';

export interface SavedGraphicsPrefs {
  graphicsQuality: GraphicsQuality;
  perfMonitorMode: 'off' | 'simple' | 'detailed';
}

export function loadSavedGraphicsPrefs(): SavedGraphicsPrefs {
  try {
    const raw = localStorage.getItem(QUALITY_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<SavedGraphicsPrefs>;
      const q = parsed.graphicsQuality;
      const m = parsed.perfMonitorMode;
      return {
        graphicsQuality:
          q === 'high' || q === 'balanced' || q === 'performance' || q === 'auto' ? q : 'high',
        perfMonitorMode: m === 'off' || m === 'simple' || m === 'detailed' ? m : 'off',
      };
    }
  } catch {
    // ignore storage read error
  }
  return { graphicsQuality: 'high', perfMonitorMode: 'off' };
}

export function saveGraphicsPrefs(prefs: Partial<SavedGraphicsPrefs>): void {
  try {
    const cur = loadSavedGraphicsPrefs();
    localStorage.setItem(QUALITY_STORAGE_KEY, JSON.stringify({ ...cur, ...prefs }));
  } catch {
    // ignore storage write error
  }
}

/**
 * Zero-allocation ring-buffer performance collector + hysteresis-based AUTO graphics controller.
 * Never fabricates browser-inaccessible GPU%/VRAM/temperature metrics.
 */
export class PerformanceAndAutoQualityController {
  private readonly samples = new Float64Array(RING_CAPACITY);
  private writeIdx = 0;
  private sampleCount = 0;
  private emaFrameMs = 16.67;

  // Auto-quality state (ALWAYS starts at 'high' — never unconditionally downgrades on boot)
  private userQuality: GraphicsQuality = 'high';
  private effectiveQuality: ResolvedGraphicsQuality = 'high';
  private lastQualityChangeMs = 0;
  private lowPerfStreakSec = 0;
  private highPerfStreakSec = 0;
  private readonly qualityCooldownMs = 6500;
  private readonly levels: ResolvedGraphicsQuality[] = ['performance', 'balanced', 'high'];

  public setUserQuality(q: GraphicsQuality): ResolvedGraphicsQuality {
    this.userQuality = q;
    this.lowPerfStreakSec = 0;
    this.highPerfStreakSec = 0;
    if (q !== 'auto') {
      this.effectiveQuality = q;
    } else {
      // Keep current quality or start at high so AUTO never unconditionally degrades visuals
      if (!this.effectiveQuality) this.effectiveQuality = 'high';
    }
    return this.effectiveQuality;
  }

  public getEffectiveQuality(): ResolvedGraphicsQuality {
    return this.effectiveQuality;
  }

  public isAutoEnabled(): boolean {
    return this.userQuality === 'auto';
  }

  /**
   * Record frame delta in milliseconds and return a new ResolvedGraphicsQuality if AUTO triggered a tier step.
   */
  public recordFrame(dtMs: number, isSoftwareGl: boolean): ResolvedGraphicsQuality | null {
    // Exclude extreme tab-switch / GC stall outliers (>180ms) from average & auto controller
    if (dtMs <= 0 || dtMs > 250) return null;
    const clamped = Math.max(1, Math.min(180, dtMs));

    this.samples[this.writeIdx] = clamped;
    this.writeIdx = (this.writeIdx + 1) % RING_CAPACITY;
    if (this.sampleCount < RING_CAPACITY) this.sampleCount++;

    // Ignore single-frame spikes when updating EMA
    const spikeFiltered = clamped > this.emaFrameMs * 2.4 ? this.emaFrameMs * 1.35 : clamped;
    this.emaFrameMs = this.emaFrameMs * 0.92 + spikeFiltered * 0.08;

    if (this.userQuality !== 'auto') return null;

    const now = performance.now();
    if (now - this.lastQualityChangeMs < this.qualityCooldownMs) return null;
    // Wait until we have enough warm-up samples
    if (this.sampleCount < 45) return null;

    const dtSec = clamped / 1000;
    // Hysteresis thresholds (different bands for hardware WebGL vs software WebGL)
    const downgradeMs = isSoftwareGl ? 62 : 22.8; // < ~44 FPS hardware / < 16 FPS software
    const upgradeMs = isSoftwareGl ? 36 : 17.4;   // > ~57 FPS hardware / > 27 FPS software

    const curIdx = this.levels.indexOf(this.effectiveQuality);

    if (this.emaFrameMs > downgradeMs && curIdx > 0) {
      this.lowPerfStreakSec += dtSec;
      this.highPerfStreakSec = 0;
      if (this.lowPerfStreakSec >= 3.2) {
        this.effectiveQuality = this.levels[curIdx - 1];
        this.lastQualityChangeMs = now;
        this.lowPerfStreakSec = 0;
        return this.effectiveQuality;
      }
    } else if (this.emaFrameMs < upgradeMs && curIdx < this.levels.length - 1) {
      this.highPerfStreakSec += dtSec;
      this.lowPerfStreakSec = 0;
      if (this.highPerfStreakSec >= 5.5) {
        this.effectiveQuality = this.levels[curIdx + 1];
        this.lastQualityChangeMs = now;
        this.highPerfStreakSec = 0;
        return this.effectiveQuality;
      }
    } else {
      this.lowPerfStreakSec = Math.max(0, this.lowPerfStreakSec - dtSec * 0.5);
      this.highPerfStreakSec = Math.max(0, this.highPerfStreakSec - dtSec * 0.5);
    }

    return null;
  }

  public collectTelemetry(params: {
    renderer: THREE.WebGLRenderer | null;
    contextLost: boolean;
    isSoftwareGl: boolean;
    networkPingMs: number | null;
    bytesSentPerSec: number | null;
    bytesRecvPerSec: number | null;
    activeBallisticFx: number;
  }): PerfTelemetry {
    const n = this.sampleCount;
    let sum = 0;
    let latest = this.emaFrameMs;

    if (n > 0) {
      latest = this.samples[(this.writeIdx - 1 + RING_CAPACITY) % RING_CAPACITY];
      for (let i = 0; i < n; i++) {
        const v = this.samples[i];
        sum += v;
        SORT_SCRATCH[i] = v;
      }
    }

    const avgMs = n > 0 ? sum / n : 16.67;

    // Mean absolute deviation (frame time jitter)
    let jitterSum = 0;
    if (n > 1) {
      for (let i = 0; i < n; i++) {
        jitterSum += Math.abs(this.samples[i] - avgMs);
      }
    }
    const jitterMs = n > 1 ? jitterSum / n : 0;

    // 1% Low FPS (99th percentile worst frame time across ring buffer)
    let onePercentLowFps = 0;
    if (n > 0) {
      const slice = SORT_SCRATCH.subarray(0, n);
      slice.sort();
      const idx99 = Math.min(n - 1, Math.floor(n * 0.99));
      const p99Ms = Math.max(1, slice[idx99]);
      onePercentLowFps = Math.round(1000 / p99Ms);
    }

    const fps = latest > 0 ? Math.round(1000 / Math.max(1, latest)) : 0;
    const avgFps = avgMs > 0 ? Math.round(1000 / Math.max(1, avgMs)) : 0;

    const info = params.renderer?.info;
    const assetStats = assetManager.getStats();

    // Chromium-only performance.memory (explicitly null when unavailable)
    let jsHeapUsedMb: number | null = null;
    let jsHeapLimitMb: number | null = null;
    const perfWithMem = performance as Performance & {
      memory?: { usedJSHeapSize: number; jsHeapSizeLimit: number };
    };
    if (perfWithMem.memory && typeof perfWithMem.memory.usedJSHeapSize === 'number') {
      jsHeapUsedMb = Math.round((perfWithMem.memory.usedJSHeapSize / (1024 * 1024)) * 10) / 10;
      jsHeapLimitMb = Math.round((perfWithMem.memory.jsHeapSizeLimit / (1024 * 1024)) * 10) / 10;
    }

    let webglStatus: PerfTelemetry['webglStatus'] = 'unavailable';
    if (params.contextLost) {
      webglStatus = 'lost';
    } else if (params.renderer) {
      webglStatus = params.isSoftwareGl ? 'software' : 'active';
    }

    return {
      fps,
      avgFps,
      onePercentLowFps,
      frameTimeMs: Math.round(latest * 10) / 10,
      frameTimeJitterMs: Math.round(jitterMs * 10) / 10,
      drawCalls: info?.render.calls ?? 0,
      triangles: info?.render.triangles ?? 0,
      geometries: info?.memory.geometries ?? 0,
      textures: info?.memory.textures ?? 0,
      activeLoads: assetStats.activeLoads + assetStats.queuedCount,
      cachedAssets: assetStats.cachedCount,
      jsHeapUsedMb,
      jsHeapLimitMb,
      webglStatus,
      effectiveQuality: this.effectiveQuality,
      autoQualityEnabled: this.userQuality === 'auto',
      networkPingMs: params.networkPingMs,
      bytesSentPerSec: params.bytesSentPerSec,
      bytesRecvPerSec: params.bytesRecvPerSec,
      activeBallisticFx: params.activeBallisticFx,
    };
  }
}
