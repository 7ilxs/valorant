import type * as THREE from 'three';
import { assetManager } from './assetManager';
import type { GraphicsQuality, PerfTelemetry, ResolvedGraphicsQuality } from './types';

const RING_CAPACITY = 240;
const SORT_SCRATCH = new Float64Array(RING_CAPACITY);

/** Storage key for graphics quality & perf monitor preferences */
const QUALITY_STORAGE_KEY = 'rp_graphics_settings_v2';
const LEGACY_QUALITY_STORAGE_KEY = 'rp_graphics_settings_v1';

/** Target 60 FPS moving-average & hysteresis tuning */
const MOVING_AVG_WINDOW_MS = 1500; //直近1.5秒間の移動平均FPSを算出
const OUTLIER_FRAME_MAX_MS = 100;  // タブ非アクティブ復帰など100ms以上の極端なDeltaTimeは除外
const DOWNGRADE_FPS_THRESHOLD = 55; // 平均55FPS未満が継続でダウングレード
const UPGRADE_FPS_THRESHOLD = 59;   // 平均59FPS以上が継続でアップグレード
const DOWNGRADE_HOLD_SEC = 2.5;     // 品質低下判定時間（約2〜3秒）
const UPGRADE_HOLD_SEC = 6.5;       // 品質上昇判定時間（約5〜8秒、ピンポン防止で長め）
const QUALITY_CHANGE_COOLDOWN_MS = 2800;

export interface SavedGraphicsPrefs {
  graphicsQuality: GraphicsQuality;
  perfMonitorMode: 'off' | 'simple' | 'detailed';
}

function normalizeStoredQuality(raw: unknown): GraphicsQuality {
  if (
    raw === 'auto' ||
    raw === 'ultra' ||
    raw === 'high' ||
    raw === 'medium' ||
    raw === 'low' ||
    raw === 'very_low'
  ) {
    return raw;
  }
  // Seamless migration from legacy 3-tier names
  if (raw === 'balanced') return 'medium';
  if (raw === 'performance') return 'low';
  // Default on first launch: 'auto' (60 FPS target dynamic quality)
  return 'auto';
}

export function loadSavedGraphicsPrefs(): SavedGraphicsPrefs {
  try {
    const raw =
      localStorage.getItem(QUALITY_STORAGE_KEY) ||
      localStorage.getItem(LEGACY_QUALITY_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<SavedGraphicsPrefs>;
      const m = parsed.perfMonitorMode;
      return {
        graphicsQuality: normalizeStoredQuality(parsed.graphicsQuality),
        perfMonitorMode: m === 'off' || m === 'simple' || m === 'detailed' ? m : 'off',
      };
    }
  } catch {
    // ignore storage read error
  }
  return { graphicsQuality: 'auto', perfMonitorMode: 'off' };
}

export function saveGraphicsPrefs(prefs: Partial<SavedGraphicsPrefs>): void {
  try {
    const cur = loadSavedGraphicsPrefs();
    const next: SavedGraphicsPrefs = {
      graphicsQuality:
        prefs.graphicsQuality !== undefined
          ? normalizeStoredQuality(prefs.graphicsQuality)
          : cur.graphicsQuality,
      perfMonitorMode: prefs.perfMonitorMode ?? cur.perfMonitorMode,
    };
    localStorage.setItem(QUALITY_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // ignore storage write error
  }
}

/**
 * 60FPS-target dynamic quality controller with 1.5s sliding-window moving average FPS,
 * outlier filtering (>=100ms tab switches ignored), and asymmetric hysteresis to prevent
 * quality ping-ponging across 5 discrete levels (Level 0: Very Low .. Level 4: Ultra).
 */
export class PerformanceAndAutoQualityController {
  private readonly samples = new Float64Array(RING_CAPACITY);
  private writeIdx = 0;
  private sampleCount = 0;
  private movingAvgMs = 16.67;

  // Ordered from Level 0 (lowest) -> Level 4 (highest)
  private readonly levels: readonly ResolvedGraphicsQuality[] = [
    'very_low',
    'low',
    'medium',
    'high',
    'ultra',
  ];

  // Auto mode is enabled by default on fresh launch (starts at Level 3: High and adapts smoothly)
  private userQuality: GraphicsQuality = 'auto';
  private effectiveQuality: ResolvedGraphicsQuality = 'high';
  private lastQualityChangeMs = 0;
  private lowPerfStreakSec = 0;
  private highPerfStreakSec = 0;

  public setUserQuality(q: GraphicsQuality): ResolvedGraphicsQuality {
    this.userQuality = q;
    this.lowPerfStreakSec = 0;
    this.highPerfStreakSec = 0;
    this.lastQualityChangeMs = performance.now();
    if (q !== 'auto') {
      this.effectiveQuality = q;
    } else {
      // When switching to AUTO, start at 'high' (Level 3) unless already on a valid tier
      if (!this.levels.includes(this.effectiveQuality)) {
        this.effectiveQuality = 'high';
      }
    }
    return this.effectiveQuality;
  }

  public getEffectiveQuality(): ResolvedGraphicsQuality {
    return this.effectiveQuality;
  }

  public getEffectiveLevelIndex(): number {
    return Math.max(0, this.levels.indexOf(this.effectiveQuality));
  }

  public getMovingAverageFps(): number {
    return this.movingAvgMs > 0 ? Math.round(1000 / Math.max(1, this.movingAvgMs)) : 60;
  }

  public isAutoEnabled(): boolean {
    return this.userQuality === 'auto';
  }

  /**
   * Computes exact moving average frame time (ms) across the most recent ~1.5s window.
   */
  private computeWindowAverageMs(): { avgMs: number; windowMs: number; count: number } {
    const n = this.sampleCount;
    if (n === 0) return { avgMs: 16.67, windowMs: 0, count: 0 };
    let sum = 0;
    let count = 0;
    for (let i = 0; i < n; i++) {
      const idx = (this.writeIdx - 1 - i + RING_CAPACITY) % RING_CAPACITY;
      const dt = this.samples[idx];
      sum += dt;
      count++;
      if (sum >= MOVING_AVG_WINDOW_MS) break;
    }
    return {
      avgMs: count > 0 ? sum / count : 16.67,
      windowMs: sum,
      count,
    };
  }

  /**
   * Record frame delta in milliseconds and return a new ResolvedGraphicsQuality
   * if AUTO mode triggered a hysteresis-qualified step up or down.
   */
  public recordFrame(
    dtMs: number,
    isSoftwareGl: boolean,
    nowMs: number = performance.now()
  ): ResolvedGraphicsQuality | null {
    // Exclude invalid or tab-inactive / GC-pause extreme outliers (>= 100ms)
    if (!Number.isFinite(dtMs) || dtMs <= 0 || dtMs >= OUTLIER_FRAME_MAX_MS) {
      return null;
    }
    const safeDtMs = Math.max(1, dtMs);

    this.samples[this.writeIdx] = safeDtMs;
    this.writeIdx = (this.writeIdx + 1) % RING_CAPACITY;
    if (this.sampleCount < RING_CAPACITY) this.sampleCount++;

    const win = this.computeWindowAverageMs();
    this.movingAvgMs = win.avgMs;

    // Manual preset selected: keep measuring telemetry, but halt dynamic auto-adjustment
    if (this.userQuality !== 'auto') return null;

    // Wait until at least 1.0s of recent samples are collected & post-change settle cooldown passed
    if (win.windowMs < 1000) return null;
    if (nowMs - this.lastQualityChangeMs < QUALITY_CHANGE_COOLDOWN_MS) return null;

    const avgFps = 1000 / Math.max(1, this.movingAvgMs);
    const dtSec = safeDtMs / 1000;
    const curIdx = this.levels.indexOf(this.effectiveQuality);

    // Hardware WebGL targets exact 60 FPS (downgrade < 55 FPS, upgrade >= 59 FPS).
    // Software WebGL fallback uses lower practical thresholds so it still steps down to Very Low cleanly.
    const downgradeFps = isSoftwareGl ? 24 : DOWNGRADE_FPS_THRESHOLD;
    const upgradeFps = isSoftwareGl ? 40 : UPGRADE_FPS_THRESHOLD;

    if (avgFps < downgradeFps && curIdx > 0) {
      this.lowPerfStreakSec += dtSec;
      this.highPerfStreakSec = 0;
      if (this.lowPerfStreakSec >= DOWNGRADE_HOLD_SEC) {
        this.effectiveQuality = this.levels[curIdx - 1];
        this.lastQualityChangeMs = nowMs;
        this.lowPerfStreakSec = 0;
        this.highPerfStreakSec = 0;
        return this.effectiveQuality;
      }
    } else if (avgFps >= upgradeFps && curIdx < this.levels.length - 1) {
      this.highPerfStreakSec += dtSec;
      this.lowPerfStreakSec = 0;
      if (this.highPerfStreakSec >= UPGRADE_HOLD_SEC) {
        this.effectiveQuality = this.levels[curIdx + 1];
        this.lastQualityChangeMs = nowMs;
        this.lowPerfStreakSec = 0;
        this.highPerfStreakSec = 0;
        return this.effectiveQuality;
      }
    } else {
      // Inside 55..59 FPS stability deadband: decay both streaks smoothly without switching
      this.lowPerfStreakSec = Math.max(0, this.lowPerfStreakSec - dtSec * 0.6);
      this.highPerfStreakSec = Math.max(0, this.highPerfStreakSec - dtSec * 0.6);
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
    renderedObjects?: number;
    packetLossPct?: number | null;
    horizontalSpeed?: number;
    maxMoveSpeed?: number;
    movementError?: number;
    firingError?: number;
    isStoppingAccurate?: boolean;
  }): PerfTelemetry {
    const n = this.sampleCount;
    let sum = 0;
    let latest = this.movingAvgMs;

    if (n > 0) {
      latest = this.samples[(this.writeIdx - 1 + RING_CAPACITY) % RING_CAPACITY];
      for (let i = 0; i < n; i++) {
        const v = this.samples[i];
        sum += v;
        SORT_SCRATCH[i] = v;
      }
    }

    const avgMs = n > 0 ? this.movingAvgMs : 16.67;

    // Mean absolute deviation (frame time jitter)
    let jitterSum = 0;
    if (n > 1) {
      const meanAll = sum / n;
      for (let i = 0; i < n; i++) {
        jitterSum += Math.abs(this.samples[i] - meanAll);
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

    // Collect up to the last 40 frame time samples in chronological order for live sparkline
    const histCount = Math.min(40, n);
    const frameTimeHistoryMs: number[] = [];
    for (let i = histCount - 1; i >= 0; i--) {
      const idx = (this.writeIdx - 1 - i + RING_CAPACITY) % RING_CAPACITY;
      frameTimeHistoryMs.push(Math.round(this.samples[idx] * 10) / 10);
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
      frameTimeHistoryMs,
      drawCalls: info?.render.calls ?? 0,
      triangles: info?.render.triangles ?? 0,
      geometries: info?.memory.geometries ?? 0,
      textures: info?.memory.textures ?? 0,
      renderedObjects: params.renderedObjects ?? info?.render.calls ?? 0,
      activeLoads: assetStats.activeLoads + assetStats.queuedCount,
      cachedAssets: assetStats.cachedCount,
      jsHeapUsedMb,
      jsHeapLimitMb,
      webglStatus,
      effectiveQuality: this.effectiveQuality,
      autoQualityEnabled: this.userQuality === 'auto',
      networkPingMs: params.networkPingMs,
      packetLossPct: params.packetLossPct ?? null,
      bytesSentPerSec: params.bytesSentPerSec,
      bytesRecvPerSec: params.bytesRecvPerSec,
      activeBallisticFx: params.activeBallisticFx,
      horizontalSpeed: params.horizontalSpeed,
      maxMoveSpeed: params.maxMoveSpeed,
      movementError: params.movementError,
      firingError: params.firingError,
      isStoppingAccurate: params.isStoppingAccurate,
    };
  }
}
