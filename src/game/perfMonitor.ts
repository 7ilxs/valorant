import type * as THREE from 'three';
import { assetManager } from './assetManager';
import { getStaticOptimizationMetrics } from './staticMeshOptimizer';
import { getTextureOptimizerMetrics } from './textureOptimizer';
import type { GraphicsQuality, PerfTelemetry, ResolvedGraphicsQuality } from './types';

const RING_CAPACITY = 240;
const SORT_SCRATCH = new Float64Array(RING_CAPACITY);

/** Storage key for graphics quality & perf monitor preferences */
const QUALITY_STORAGE_KEY = 'rp_graphics_settings_v2';
const LEGACY_QUALITY_STORAGE_KEY = 'rp_graphics_settings_v1';

/** Target 60 FPS moving-average & responsive asymmetric hysteresis tuning */
const MOVING_AVG_WINDOW_MS = 1000;       // 直近1.0秒間の移動平均FPSを算出
const OUTLIER_FRAME_MAX_MS = 180;        // タブ非アクティブ復帰など極端なDeltaTimeのみ除外
const DOWNGRADE_FPS_THRESHOLD = 57.0;    // 60FPS目標: 57FPS未満が続いたら段階ダウン
const SEVERE_DROP_FPS_THRESHOLD = 45.0;  // 45FPS未満の低下時は素早くダウン
const CRITICAL_DROP_FPS_THRESHOLD = 34.0;// 34FPS未満の深刻な低下時は2段階まとめてダウン
const UPGRADE_FPS_THRESHOLD = 59.0;      // 安定した60FPS維持でアップグレード
const DOWNGRADE_HOLD_SEC = 1.0;          // 1.0秒の継続低下で品質ダウン
const SEVERE_DOWNGRADE_HOLD_SEC = 0.45;  // 45FPS未満は0.45秒で即応答
const UPGRADE_HOLD_SEC = 8.0;            // 品質上昇判定時間（ピンポン防止）
const DOWNGRADE_COOLDOWN_MS = 1500;
const UPGRADE_COOLDOWN_MS = 6500;
const DYNAMIC_RES_STEPS = [1.0, 0.92, 0.85, 0.78] as const;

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
 * 60FPS-target dynamic quality controller with 1.0s sliding-window moving average FPS,
 * rapid multi-step downgrade on severe drops, asymmetric hysteresis, and continuous
 * dynamic resolution scaling below Level 0 (Very Low) so the renderer aggressively
 * drops GPU load until 60 FPS is stabilized.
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

  // Auto mode is enabled by default on fresh launch (starts at Level 3: High and adapts rapidly)
  private userQuality: GraphicsQuality = 'auto';
  private effectiveQuality: ResolvedGraphicsQuality = 'high';
  private dynamicResStepIdx = 0; // 0 = 1.0x .. 4 = 0.56x extra resolution drop on very_low
  private lastQualityChangeMs = 0;
  private lastChangeWasDowngrade = false;
  private lowPerfStreakSec = 0;
  private highPerfStreakSec = 0;

  public setUserQuality(q: GraphicsQuality): ResolvedGraphicsQuality {
    this.userQuality = q;
    this.lowPerfStreakSec = 0;
    this.highPerfStreakSec = 0;
    this.dynamicResStepIdx = 0;
    this.lastQualityChangeMs = performance.now();
    this.lastChangeWasDowngrade = false;
    if (q !== 'auto') {
      this.effectiveQuality = q;
    } else {
      if (!this.levels.includes(this.effectiveQuality)) {
        this.effectiveQuality = 'high';
      }
    }
    return this.effectiveQuality;
  }

  public getEffectiveQuality(): ResolvedGraphicsQuality {
    return this.effectiveQuality;
  }

  public getDynamicResolutionMultiplier(): number {
    return this.userQuality === 'auto' ? DYNAMIC_RES_STEPS[this.dynamicResStepIdx] : 1.0;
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
   * Computes exact moving average frame time (ms) across the most recent ~1.0s window.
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
   * Record frame delta in milliseconds and return a ResolvedGraphicsQuality whenever
   * AUTO mode triggers a tier change OR dynamic resolution step change.
   */
  public recordFrame(
    dtMs: number,
    isSoftwareGl: boolean,
    nowMs: number = performance.now()
  ): ResolvedGraphicsQuality | null {
    // Exclude invalid or tab-inactive extreme outliers (>= 160ms)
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

    // Wait until at least 0.5s of recent samples are collected
    if (win.windowMs < 500) return null;

    const avgFps = 1000 / Math.max(1, this.movingAvgMs);
    const dtSec = safeDtMs / 1000;
    const curIdx = this.levels.indexOf(this.effectiveQuality);
    const maxDrsIdx = DYNAMIC_RES_STEPS.length - 1;

    // Hardware WebGL strictly targets 60 FPS (downgrade < 57 FPS, upgrade >= 59 FPS).
    const downgradeFps = isSoftwareGl ? 28 : DOWNGRADE_FPS_THRESHOLD;
    const severeFps = isSoftwareGl ? 18 : SEVERE_DROP_FPS_THRESHOLD;
    const criticalFps = isSoftwareGl ? 12 : CRITICAL_DROP_FPS_THRESHOLD;
    const upgradeFps = isSoftwareGl ? 42 : UPGRADE_FPS_THRESHOLD;

    const canDowngrade = curIdx > 0 || this.dynamicResStepIdx < maxDrsIdx;
    // In AUTO mode, cap automatic upgrades at Level 3 ('high') so AUTO never toggles heavy
    // Ultra shadow maps mid-match (which triggers full-scene shader recompilation stutters).
    const maxAutoIdx = this.levels.indexOf('high');
    const canUpgrade = this.dynamicResStepIdx > 0 || curIdx < maxAutoIdx;

    if (avgFps < downgradeFps && canDowngrade) {
      if (nowMs - this.lastQualityChangeMs < DOWNGRADE_COOLDOWN_MS) return null;
      const isSevere = avgFps < severeFps;
      const isCritical = avgFps < criticalFps;
      this.lowPerfStreakSec += dtSec * (isCritical ? 1.8 : isSevere ? 1.4 : 1.0);
      this.highPerfStreakSec = 0;
      const requiredHold = isSevere ? SEVERE_DOWNGRADE_HOLD_SEC : DOWNGRADE_HOLD_SEC;
      if (this.lowPerfStreakSec >= requiredHold) {
        if (curIdx > 0) {
          const dropSteps = isCritical && curIdx >= 2 ? 2 : 1;
          this.effectiveQuality = this.levels[Math.max(0, curIdx - dropSteps)];
        } else if (this.dynamicResStepIdx < maxDrsIdx) {
          this.dynamicResStepIdx = Math.min(maxDrsIdx, this.dynamicResStepIdx + 1);
        }
        this.lastQualityChangeMs = nowMs;
        this.lastChangeWasDowngrade = true;
        this.lowPerfStreakSec = 0;
        this.highPerfStreakSec = 0;
        // Clear old high-latency samples so the next window reflects the new quality immediately
        this.sampleCount = 0;
        this.writeIdx = 0;
        return this.effectiveQuality;
      }
    } else if (avgFps >= upgradeFps && canUpgrade) {
      const cooldown = this.lastChangeWasDowngrade ? UPGRADE_COOLDOWN_MS : DOWNGRADE_COOLDOWN_MS;
      if (nowMs - this.lastQualityChangeMs < cooldown) return null;
      this.highPerfStreakSec += dtSec;
      this.lowPerfStreakSec = 0;
      if (this.highPerfStreakSec >= UPGRADE_HOLD_SEC) {
        if (this.dynamicResStepIdx > 0) {
          this.dynamicResStepIdx--;
        } else if (curIdx < maxAutoIdx) {
          this.effectiveQuality = this.levels[curIdx + 1];
        }
        this.lastQualityChangeMs = nowMs;
        this.lastChangeWasDowngrade = false;
        this.lowPerfStreakSec = 0;
        this.highPerfStreakSec = 0;
        this.sampleCount = 0;
        this.writeIdx = 0;
        return this.effectiveQuality;
      }
    } else {
      // Inside stability deadband: decay both streaks smoothly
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
    const texOptStats = getTextureOptimizerMetrics();
    const staticOptStats = getStaticOptimizationMetrics();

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
      programs: info?.programs?.length ?? 0,
      estimatedTextureVramSavedMb: texOptStats.estimatedVramSavedMb,
      downscaledTextures: texOptStats.downscaledCount,
      mergedStaticDrawCallsSaved: staticOptStats.drawCallsSaved,
      convertedLambertMaterials: staticOptStats.convertedLambertMaterialsCount,
      dedupedMaterials: staticOptStats.dedupedMaterialsCount,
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
