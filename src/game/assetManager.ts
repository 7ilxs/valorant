import * as THREE from 'three';
import { AgentId } from './types';
import { disposeObject3D } from './webglUtils';
import { loadOptimizedTexture, optimizeObjectTextures } from './textureOptimizer';

export enum AssetPriority {
  /** P0: Active character, equipped weapon, active map required data, essential UI */
  CRITICAL = 0,
  /** P1: Next weapon, purchased weapon, previewed character, match teammates/opponents */
  HIGH = 1,
  /** P2: Other owned weapons, nearby FX, additional props */
  NORMAL = 2,
  /** P3: Unselected characters, unused weapons, unselected maps, hidden previews */
  LOW = 3,
}

export type AssetKind = 'agent-vmesh' | 'agent-glb' | 'weapon-vmesh' | 'texture' | 'map-glb' | 'other';
export type AssetStatus = 'idle' | 'queued' | 'loading' | 'loaded' | 'error';

export interface CustomGlbProjCalib {
  uOffset: number;
  uScale: number;
  vOffset: number;
  vScale: number;
  /** Independent high-precision NCC-calibrated face/head UV transform */
  faceUOffset: number;
  faceUScale: number;
  faceVOffset: number;
  faceVScale: number;
  zmin: number;
}

export interface CustomGlbAgentSpec {
  id: AgentId;
  glbUrl: string;
  portraitUrl: string;
  projTextureUrl?: string;
  projCalib?: CustomGlbProjCalib;
  estimatedBytes: number;
}

/**
 * Large custom GLB agents (loaded strictly on-demand via AssetManager — NEVER eagerly at boot).
 */
export const CUSTOM_GLB_AGENTS: Partial<Record<AgentId, CustomGlbAgentSpec>> = {
  oishi: {
    id: 'oishi',
    glbUrl: '/models/agents/oishi.glb?v=7',
    portraitUrl: '/images/agents/oishi_portrait.png?v=7',
    estimatedBytes: 2 * 1024 * 1024,
  },
  ube: {
    id: 'ube',
    glbUrl: '/models/agents/ube.glb',
    portraitUrl: '/images/agents/ube_portrait.png?v=7',
    projTextureUrl: '/images/agents/ube_3d_proj.png?v=4',
    projCalib: {
      uOffset: 0.501736,
      uScale: 0.638021,
      vOffset: -0.041428,
      vScale: -0.82481,
      faceUOffset: 0.501736,
      faceUScale: 0.553094,
      faceVOffset: -0.155934,
      faceVScale: -0.940283,
      zmin: -1.1709,
    },
    estimatedBytes: 3 * 1024 * 1024,
  },
  ito: {
    id: 'ito',
    glbUrl: '/models/agents/ito.glb',
    portraitUrl: '/images/agents/ito_portrait.png?v=7',
    projTextureUrl: '/images/agents/ito_3d_proj.png?v=4',
    projCalib: {
      uOffset: 0.50217,
      uScale: 0.626736,
      vOffset: -0.037699,
      vScale: -0.818281,
      faceUOffset: 0.50367,
      faceUScale: 0.665669,
      faceVOffset: -0.105081,
      faceVScale: -0.887529,
      zmin: -1.1697,
    },
    estimatedBytes: 3 * 1024 * 1024,
  },
};

export function isCustomGlbAgent(agentId: string): boolean {
  return Boolean(CUSTOM_GLB_AGENTS[agentId as AgentId]);
}

/**
 * Resolves a leading-slash public asset path against Vite's import.meta.env.BASE_URL
 * so deployed subpath URLs (Cloudflare Pages / Workers / sub-directories) never 404.
 */
export function resolvePublicAssetUrl(url: string): string {
  if (!url) return url;
  if (/^(?:https?:|blob:|data:)/i.test(url)) return url;
  const rawBase =
    (typeof import.meta !== 'undefined' &&
      (import.meta as unknown as { env?: { BASE_URL?: string } }).env?.BASE_URL) ||
    '/';
  const base = rawBase.endsWith('/') ? rawBase : `${rawBase}/`;
  const cleanPath = url.startsWith('/') ? url.slice(1) : url;
  return `${base}${cleanPath}`;
}

export interface LoadedGlbAgentAsset {
  agentId: AgentId;
  templateGroup: THREE.Group;
  animations: THREE.AnimationClip[];
  hasSkinnedMesh: boolean;
  triangleCount: number;
  estimatedBytes: number;
}

interface CacheRecord<T = unknown> {
  key: string;
  kind: AssetKind;
  status: AssetStatus;
  data: T | null;
  estimatedBytes: number;
  lastUsedAt: number;
  pinCount: number;
  dispose?: () => void;
  errorCount: number;
}

interface QueuedTask<T = unknown> {
  key: string;
  kind: AssetKind;
  priority: AssetPriority;
  loader: (signal: AbortSignal) => Promise<T | null>;
  estimatedBytes: number;
  dispose?: (data: T) => void;
  retries: number;
  promise: Promise<T | null>;
  resolve: (value: T | null) => void;
  started: boolean;
  cancelled: boolean;
  waiters: number;
  fetchController: AbortController;
  cancelInFlightOnLastWaiter: boolean;
  slotReleased: boolean;
}

export interface AssetProgressSnapshot {
  total: number;
  loaded: number;
  loading: number;
  queued: number;
  failed: number;
  ratio: number;
}

export interface AssetManagerStats {
  cachedCount: number;
  /** Explicitly estimated CPU+GPU footprint (browsers do not expose exact VRAM usage). */
  estimatedMemoryBytes: number;
  isEstimated: true;
  activeLoads: number;
  queuedCount: number;
  currentFps: number;
  prefetchPaused: boolean;
}

class IntelligentAssetManager {
  private cache = new Map<string, CacheRecord>();
  private inFlight = new Map<string, QueuedTask>();
  private queue: QueuedTask[] = [];
  private activeLoads = 0;

  // Concurrency limits: P0/P1 are never starved by P2/P3 background prefetch
  private readonly maxConcurrentCritical = 6;
  private readonly maxConcurrentHigh = 4;
  private readonly maxConcurrentBg = 2;
  private readonly maxPrefetchQueue = 8;

  // Adaptive memory budget (estimated bytes)
  private memoryBudgetBytes = 150 * 1024 * 1024;
  private isSoftwareGl = false;

  // Frame-rate priority scheduler state
  private emaFrameMs = 16.6;
  private stableSinceMs = 0;
  private prefetchPaused = false;
  private pumpTimer = 0;

  public configureEnvironment(opts: { isSoftwareGl: boolean; memoryBudgetMb?: number }): void {
    this.isSoftwareGl = opts.isSoftwareGl;
    if (opts.memoryBudgetMb) {
      this.memoryBudgetBytes = opts.memoryBudgetMb * 1024 * 1024;
    } else {
      this.memoryBudgetBytes = opts.isSoftwareGl ? 85 * 1024 * 1024 : 165 * 1024 * 1024;
    }
  }

  /**
   * Called from the main engine loop to dynamically pause P2/P3 background prefetching
   * whenever FPS dips or frame time spikes, prioritizing gameplay responsiveness.
   */
  public reportFrameTime(dtMs: number): void {
    const clamped = Math.max(4, Math.min(200, dtMs));
    this.emaFrameMs = this.emaFrameMs * 0.88 + clamped * 0.12;
    const now = performance.now();

    const unstableThreshold = this.isSoftwareGl ? 95 : 28;
    const stableThreshold = this.isSoftwareGl ? 75 : 22;

    if (clamped > unstableThreshold * 1.6 || this.emaFrameMs > unstableThreshold) {
      this.prefetchPaused = true;
      this.stableSinceMs = 0;
    } else if (this.prefetchPaused && this.emaFrameMs <= stableThreshold) {
      if (this.stableSinceMs === 0) {
        this.stableSinceMs = now;
      } else if (now - this.stableSinceMs >= 1100) {
        this.prefetchPaused = false;
        this.schedulePump();
      }
    }
  }

  /**
   * Resets any match-induced prefetch pause when entering Lobby / Agent Select
   * so gentle character pre-warming is never left stuck off.
   */
  public resetPrefetchPause(): void {
    this.prefetchPaused = false;
    this.stableSinceMs = 0;
    this.schedulePump();
  }

  /**
   * Returns true when a high-priority (CRITICAL or HIGH) asset load is currently active or queued,
   * allowing background pre-warmers to yield immediately to user selections.
   */
  public hasForegroundTraffic(): boolean {
    if (this.queue.some((t) => !t.cancelled && t.priority <= AssetPriority.HIGH)) {
      return true;
    }
    for (const task of this.inFlight.values()) {
      if (!task.cancelled && task.started && task.priority <= AssetPriority.HIGH) {
        return true;
      }
    }
    return false;
  }

  public getCachedSync<T>(key: string): T | null {
    const rec = this.cache.get(key);
    if (rec && rec.status === 'loaded' && rec.data !== null) {
      rec.lastUsedAt = performance.now();
      return rec.data as T;
    }
    return null;
  }

  public getStatus(key: string): AssetStatus {
    const rec = this.cache.get(key);
    if (rec && rec.status === 'loaded') return 'loaded';
    const task = this.inFlight.get(key);
    if (task) return task.started ? 'loading' : 'queued';
    return rec?.status ?? 'idle';
  }

  /**
   * Pin a cached asset while actively mounted in a scene so LRU eviction NEVER disposes it.
   */
  public pin(key: string): void {
    const rec = this.cache.get(key);
    if (rec) {
      rec.pinCount++;
      rec.lastUsedAt = performance.now();
    }
  }

  public unpin(key: string): void {
    const rec = this.cache.get(key);
    if (rec && rec.pinCount > 0) {
      rec.pinCount--;
      rec.lastUsedAt = performance.now();
    }
  }

  /**
   * Enqueue or deduplicate an asset load with priority scheduling, safe retries,
   * and optional cancellation for rapid UI switching.
   */
  public load<T>(options: {
    key: string;
    kind: AssetKind;
    priority: AssetPriority;
    loader: (signal: AbortSignal) => Promise<T | null>;
    estimatedBytes?: number;
    dispose?: (data: T) => void;
    retries?: number;
    signal?: AbortSignal;
    /**
     * When true, if ALL waiters abort while this download is in-flight, abort the underlying
     * fetch immediately and free its concurrency slot so newly selected characters aren't starved.
     */
    cancelInFlightOnLastWaiter?: boolean;
  }): Promise<T | null> {
    const {
      key,
      kind,
      priority,
      loader,
      estimatedBytes = 1024 * 1024,
      dispose,
      signal,
      cancelInFlightOnLastWaiter = false,
    } = options;

    // 1. Instant cache hit
    const cached = this.getCachedSync<T>(key);
    if (cached !== null) {
      return Promise.resolve(cached);
    }

    if (signal?.aborted) {
      return Promise.resolve(null);
    }

    // 2. Deduplicate concurrent requests & promote priority if higher priority arrives
    const existing = this.inFlight.get(key) as QueuedTask<T> | undefined;
    if (existing && !existing.cancelled) {
      existing.waiters++;
      if (!cancelInFlightOnLastWaiter) {
        existing.cancelInFlightOnLastWaiter = false;
      }
      if (priority < existing.priority) {
        existing.priority = priority;
        this.sortQueue();
        this.schedulePump();
      }
      if (!signal) return existing.promise;
      return this.wrapWithSignal(existing, signal);
    }

    // 3. Enforce bounded background prefetch queue so P2/P3 never flood memory/network
    if (priority >= AssetPriority.NORMAL) {
      const bgQueued = this.queue.filter((t) => t.priority >= AssetPriority.NORMAL).length;
      if (bgQueued >= this.maxPrefetchQueue) {
        return Promise.resolve(null);
      }
    }

    let resolveFn!: (v: T | null) => void;
    const promise = new Promise<T | null>((resolve) => {
      resolveFn = resolve;
    });

    const task: QueuedTask<T> = {
      key,
      kind,
      priority,
      loader,
      estimatedBytes,
      dispose,
      retries: options.retries ?? (priority <= AssetPriority.HIGH ? 3 : 1),
      promise,
      resolve: resolveFn,
      started: false,
      cancelled: false,
      waiters: 1,
      fetchController: new AbortController(),
      cancelInFlightOnLastWaiter,
      slotReleased: false,
    };

    this.inFlight.set(key, task as QueuedTask);
    this.queue.push(task as QueuedTask);
    this.sortQueue();

    const rec = this.cache.get(key);
    if (!rec) {
      this.cache.set(key, {
        key,
        kind,
        status: 'queued',
        data: null,
        estimatedBytes,
        lastUsedAt: performance.now(),
        pinCount: 0,
        errorCount: 0,
      });
    } else if (rec.status !== 'loaded') {
      rec.status = 'queued';
    }

    this.pump();

    if (!signal) return promise;
    return this.wrapWithSignal(task, signal);
  }

  private wrapWithSignal<T>(task: QueuedTask<T>, signal: AbortSignal): Promise<T | null> {
    if (signal.aborted) {
      this.releaseWaiter(task);
      return Promise.resolve(null);
    }
    return new Promise<T | null>((resolve) => {
      const onAbort = () => {
        this.releaseWaiter(task);
        resolve(null);
      };
      signal.addEventListener('abort', onAbort, { once: true });
      task.promise.then((result) => {
        signal.removeEventListener('abort', onAbort);
        if (signal.aborted) {
          resolve(null);
        } else {
          resolve(result);
        }
      });
    });
  }

  private releaseWaiter(task: QueuedTask<any>): void {
    task.waiters = Math.max(0, task.waiters - 1);
    if (task.waiters > 0 || task.cancelled) return;

    if (!task.started) {
      // Safely cancel queued task before it even starts downloading
      task.cancelled = true;
      if (this.inFlight.get(task.key) === task) {
        this.inFlight.delete(task.key);
      }
      const idx = this.queue.indexOf(task);
      if (idx >= 0) this.queue.splice(idx, 1);
      const rec = this.cache.get(task.key);
      if (rec && rec.status === 'queued') {
        this.cache.delete(task.key);
      }
      task.resolve(null);
      return;
    }

    if (task.cancelInFlightOnLastWaiter) {
      // Abort abandoned in-flight download immediately so the browser HTTP connection
      // and AssetManager slot are freed right away for the newly selected character.
      task.cancelled = true;
      if (this.inFlight.get(task.key) === task) {
        this.inFlight.delete(task.key);
      }
      const rec = this.cache.get(task.key);
      if (rec && (rec.status === 'queued' || rec.status === 'loading')) {
        this.cache.delete(task.key);
      }
      if (!task.slotReleased) {
        task.slotReleased = true;
        this.activeLoads = Math.max(0, this.activeLoads - 1);
      }
      task.fetchController.abort();
      task.resolve(null);
      this.pump();
    }
  }

  /**
   * Cancel any unstarted queued task matching a predicate (e.g. when rapidly switching characters).
   * In-flight tasks finish safely without corrupting GPU state.
   */
  public cancelQueuedMatching(predicate: (key: string, priority: AssetPriority) => boolean): number {
    let removed = 0;
    for (let i = this.queue.length - 1; i >= 0; i--) {
      const task = this.queue[i];
      if (!task.started && predicate(task.key, task.priority)) {
        task.cancelled = true;
        this.queue.splice(i, 1);
        if (this.inFlight.get(task.key) === task) {
          this.inFlight.delete(task.key);
        }
        const rec = this.cache.get(task.key);
        if (rec && rec.status === 'queued') {
          this.cache.delete(task.key);
        }
        task.resolve(null);
        removed++;
      }
    }
    return removed;
  }

  private sortQueue(): void {
    this.queue.sort((a, b) => a.priority - b.priority);
  }

  private schedulePump(): void {
    if (this.pumpTimer) return;
    this.pumpTimer = globalThis.setTimeout(() => {
      this.pumpTimer = 0;
      this.pump();
    }, 16) as unknown as number;
  }

  private pump(): void {
    while (this.queue.length > 0) {
      const next = this.queue[0];
      if (!next || next.cancelled) {
        this.queue.shift();
        continue;
      }

      // Pause low-priority background prefetch while FPS is unstable
      if (next.priority >= AssetPriority.NORMAL && this.prefetchPaused) {
        break;
      }

      const limit =
        next.priority === AssetPriority.CRITICAL
          ? this.maxConcurrentCritical
          : next.priority === AssetPriority.HIGH
          ? this.maxConcurrentHigh
          : this.maxConcurrentBg;

      if (this.activeLoads >= limit) {
        break;
      }

      this.queue.shift();
      this.executeTask(next);
    }
  }

  private async executeTask(task: QueuedTask): Promise<void> {
    if (task.cancelled) return;
    task.started = true;
    this.activeLoads++;

    const rec = this.cache.get(task.key);
    if (rec && rec.status !== 'loaded') rec.status = 'loading';

    let result: unknown = null;
    for (let attempt = 0; attempt < Math.max(1, task.retries); attempt++) {
      if (task.cancelled || task.fetchController.signal.aborted) {
        result = null;
        break;
      }
      try {
        result = await task.loader(task.fetchController.signal);
        if (result !== null && result !== undefined) {
          break;
        }
      } catch {
        result = null;
      }
      if (task.cancelled || task.fetchController.signal.aborted) {
        result = null;
        break;
      }
      if (attempt < task.retries - 1) {
        await new Promise((r) => globalThis.setTimeout(r, 200 * (attempt + 1)));
      }
    }

    if (!task.slotReleased) {
      task.slotReleased = true;
      this.activeLoads = Math.max(0, this.activeLoads - 1);
    }
    if (this.inFlight.get(task.key) === task) {
      this.inFlight.delete(task.key);
    }

    // If cancelled while in-flight, dispose any late result without clobbering newer requests
    if (task.cancelled || task.fetchController.signal.aborted) {
      if (result !== null && result !== undefined && task.dispose) {
        try {
          task.dispose(result);
        } catch {
          // ignore
        }
      }
      task.resolve(null);
      this.schedulePump();
      return;
    }

    if (result !== null && result !== undefined) {
      this.cache.set(task.key, {
        key: task.key,
        kind: task.kind,
        status: 'loaded',
        data: result,
        estimatedBytes: task.estimatedBytes,
        lastUsedAt: performance.now(),
        pinCount: rec?.pinCount ?? 0,
        dispose: task.dispose ? () => task.dispose!(result) : undefined,
        errorCount: 0,
      });
      this.evictUnusedIfNeeded(task.key);
      task.resolve(result);
    } else {
      // NEVER permanently cache null/error — allow clean future retry
      const curRec = this.cache.get(task.key);
      if (curRec && curRec.status !== 'loaded') {
        this.cache.delete(task.key);
      }
      task.resolve(null);
    }

    this.schedulePump();
  }

  /**
   * Evict oldest unpinned large assets when estimated footprint exceeds adaptive budget.
   */
  public evictUnusedIfNeeded(keepKey?: string): number {
    let total = 0;
    for (const rec of this.cache.values()) {
      if (rec.status === 'loaded') total += rec.estimatedBytes;
    }
    if (total <= this.memoryBudgetBytes) return 0;

    // Only evict unpinned entries with an explicit safe disposer (e.g., large GLB models)
    const evictable = Array.from(this.cache.values())
      .filter(
        (rec) =>
          rec.status === 'loaded' &&
          rec.pinCount <= 0 &&
          rec.key !== keepKey &&
          typeof rec.dispose === 'function'
      )
      .sort((a, b) => a.lastUsedAt - b.lastUsedAt);

    let freed = 0;
    for (const rec of evictable) {
      if (total <= this.memoryBudgetBytes * 0.82) break;
      try {
        rec.dispose?.();
      } catch {
        // ignore
      }
      total -= rec.estimatedBytes;
      freed += rec.estimatedBytes;
      this.cache.delete(rec.key);
    }
    return freed;
  }

  public getProgress(keys?: string[]): AssetProgressSnapshot {
    const list = keys ?? Array.from(this.cache.keys());
    let loaded = 0;
    let loading = 0;
    let queued = 0;
    let failed = 0;
    for (const k of list) {
      const st = this.getStatus(k);
      if (st === 'loaded') loaded++;
      else if (st === 'loading') loading++;
      else if (st === 'queued') queued++;
      else if (st === 'error') failed++;
    }
    const total = list.length;
    return {
      total,
      loaded,
      loading,
      queued,
      failed,
      ratio: total > 0 ? loaded / total : 1,
    };
  }

  public getStats(): AssetManagerStats {
    let estimatedMemoryBytes = 0;
    let cachedCount = 0;
    for (const rec of this.cache.values()) {
      if (rec.status === 'loaded') {
        cachedCount++;
        estimatedMemoryBytes += rec.estimatedBytes;
      }
    }
    return {
      cachedCount,
      estimatedMemoryBytes,
      isEstimated: true,
      activeLoads: this.activeLoads,
      queuedCount: this.queue.length,
      currentFps: Math.round(1000 / Math.max(1, this.emaFrameMs)),
      prefetchPaused: this.prefetchPaused,
    };
  }
}

export const assetManager = new IntelligentAssetManager();

// =============================================================================
// On-Demand Custom GLB Agent Loader (大石 / 宇部 / 伊藤)
// =============================================================================

interface HighResFaceTextureBundle {
  texture: THREE.Texture;
  cropRect: THREE.Vector4;
}

/**
 * Generates a dedicated 512x512 supersampled + edge-sharpened face texture directly from
 * the authentic calibrated frontal photo so the face renders at ~6x texel density without
 * mipmap washout on eyes, eyebrows, glasses, or expressions.
 */
function createHighResFaceTexture(
  sourceImg: HTMLImageElement | HTMLCanvasElement | ImageBitmap,
  calib: CustomGlbProjCalib
): HighResFaceTextureBundle | null {
  try {
    const imgW =
      (sourceImg as HTMLImageElement).naturalWidth ||
      (sourceImg as HTMLCanvasElement).width ||
      0;
    const imgH =
      (sourceImg as HTMLImageElement).naturalHeight ||
      (sourceImg as HTMLCanvasElement).height ||
      0;
    if (imgW < 32 || imgH < 32) return null;

    // Exact UV bounds covering head + face + ears + hairline + upper neck
    const uA = calib.faceUOffset - 0.105 * calib.faceUScale;
    const uB = calib.faceUOffset + 0.105 * calib.faceUScale;
    const vA = calib.faceVOffset + (calib.zmin - 0.018) * calib.faceVScale;
    const vB = calib.faceVOffset + (calib.zmin + 0.252) * calib.faceVScale;

    const uMin = Math.max(0.002, Math.min(uA, uB));
    const uMax = Math.min(0.998, Math.max(uA, uB));
    const vMin = Math.max(0.002, Math.min(vA, vB));
    const vMax = Math.min(0.998, Math.max(vA, vB));
    const uSpan = Math.max(0.02, uMax - uMin);
    const vSpan = Math.max(0.02, vMax - vMin);

    // Canvas pixel coordinates (Three.js flipY=true => v=1 is top y=0)
    const sx = uMin * imgW;
    const sy = (1 - vMax) * imgH;
    const sw = uSpan * imgW;
    const sh = vSpan * imgH;

    const outSize = 512;
    const canvas = document.createElement('canvas');
    canvas.width = outSize;
    canvas.height = outSize;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) return null;

    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(sourceImg as CanvasImageSource, sx, sy, sw, sh, 0, 0, outSize, outSize);

    // Luminance-preserving clamped Unsharp Mask + gentle photographic clarity polish
    const imgData = ctx.getImageData(0, 0, outSize, outSize);
    const src = new Uint8ClampedArray(imgData.data);
    const dst = imgData.data;

    // Compute 2-pass separable box blur (radius 2) for clean halo-free unsharp detail
    const tmp = new Float32Array(outSize * outSize * 3);
    const blur = new Float32Array(outSize * outSize * 3);
    for (let y = 0; y < outSize; y++) {
      const rowOff = y * outSize;
      for (let x = 0; x < outSize; x++) {
        let r = 0,
          g = 0,
          b = 0;
        for (let k = -2; k <= 2; k++) {
          const cx = Math.max(0, Math.min(outSize - 1, x + k));
          const p = (rowOff + cx) * 4;
          r += src[p];
          g += src[p + 1];
          b += src[p + 2];
        }
        const o = (rowOff + x) * 3;
        tmp[o] = r * 0.2;
        tmp[o + 1] = g * 0.2;
        tmp[o + 2] = b * 0.2;
      }
    }
    for (let y = 0; y < outSize; y++) {
      const rowOff = y * outSize;
      for (let x = 0; x < outSize; x++) {
        let r = 0,
          g = 0,
          b = 0;
        for (let k = -2; k <= 2; k++) {
          const cy = Math.max(0, Math.min(outSize - 1, y + k));
          const o = (cy * outSize + x) * 3;
          r += tmp[o];
          g += tmp[o + 1];
          b += tmp[o + 2];
        }
        const o = (rowOff + x) * 3;
        blur[o] = r * 0.2;
        blur[o + 1] = g * 0.2;
        blur[o + 2] = b * 0.2;
      }
    }

    const sharpenAmt = 0.85;
    const contrast = 1.05;
    const satBoost = 1.04;
    for (let i = 0; i < outSize * outSize; i++) {
      const p4 = i * 4;
      const a = src[p4 + 3];
      if (a < 8) continue;
      const p3 = i * 3;
      const r0 = src[p4];
      const g0 = src[p4 + 1];
      const b0 = src[p4 + 2];

      // Extract luminance-weighted high-frequency detail (clamped to prevent edge ringing)
      const lum0 = 0.299 * r0 + 0.587 * g0 + 0.114 * b0;
      const lumB = 0.299 * blur[p3] + 0.587 * blur[p3 + 1] + 0.114 * blur[p3 + 2];
      const detail = Math.max(-26, Math.min(26, (lum0 - lumB) * sharpenAmt));

      let r = r0 + detail;
      let g = g0 + detail;
      let b = b0 + detail;

      // Subtle photographic contrast + vitality so ACES tone mapping preserves lifelike skin
      r = (r - 128) * contrast + 129.5;
      g = (g - 128) * contrast + 129.5;
      b = (b - 128) * contrast + 129.0;

      const luma = 0.299 * r + 0.587 * g + 0.114 * b;
      r = luma + (r - luma) * satBoost;
      g = luma + (g - luma) * satBoost;
      b = luma + (b - luma) * satBoost;

      dst[p4] = Math.max(0, Math.min(255, Math.round(r)));
      dst[p4 + 1] = Math.max(0, Math.min(255, Math.round(g)));
      dst[p4 + 2] = Math.max(0, Math.min(255, Math.round(b)));
    }
    ctx.putImageData(imgData, 0, 0);

    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.flipY = true;
    texture.wrapS = THREE.ClampToEdgeWrapping;
    texture.wrapT = THREE.ClampToEdgeWrapping;
    texture.minFilter = THREE.LinearMipmapLinearFilter;
    texture.magFilter = THREE.LinearFilter;
    texture.anisotropy = 16;
    texture.userData.sharedCache = true;
    texture.needsUpdate = true;

    return {
      texture,
      cropRect: new THREE.Vector4(uMin, vMin, uSpan, vSpan),
    };
  } catch {
    return null;
  }
}

export interface MeshDequantTransform {
  scale: THREE.Vector3;
  offset: THREE.Vector3;
}

/**
 * Reconstructs pre-quantization mesh-local coordinates from a glTF mesh node's TRS
 * (KHR_mesh_quantization stores scale S and translation T on the node while keeping rotation R:
 *  R * origPos = T + R * (S * quantPos)  =>  origPos = R^-1 * T + S * quantPos).
 */
export function computeMeshDequantTransform(obj: THREE.Object3D): MeshDequantTransform {
  const invQuat = obj.quaternion.clone().invert();
  const offset = obj.position.clone().applyQuaternion(invQuat);
  const scale = obj.scale.clone();
  return { scale, offset };
}

function applyHighResFrontalProjection(
  material: THREE.MeshStandardMaterial,
  projTexture: THREE.Texture,
  calib: CustomGlbProjCalib,
  faceBundle?: HighResFaceTextureBundle | null,
  dequant?: MeshDequantTransform | null
): void {
  const bodyProjParams = new THREE.Vector4(
    calib.uOffset,
    calib.uScale,
    calib.vOffset,
    calib.vScale
  );
  const faceProjParams = new THREE.Vector4(
    calib.faceUOffset,
    calib.faceUScale,
    calib.faceVOffset,
    calib.faceVScale
  );
  const dequantScale = dequant ? dequant.scale.clone() : new THREE.Vector3(1, 1, 1);
  const dequantOffset = dequant ? dequant.offset.clone() : new THREE.Vector3(0, 0, 0);
  const faceMap = faceBundle?.texture ?? projTexture;
  const faceCropRect = faceBundle?.cropRect ?? new THREE.Vector4(0, 0, 1, 1);

  // Soften noisy AI-baked scan normal bumps while shader further flattens skin artifacts on the face
  if (material.normalMap) {
    material.normalScale.set(0.20, 0.20);
  }
  material.roughness = 0.76;
  material.metalness = 0.0;
  material.envMapIntensity = 0.34;

  const cacheKey = `rp_face_proj_v5_${calib.zmin.toFixed(4)}_${faceBundle ? 'hi' : 'std'}`;
  material.customProgramCacheKey = () => cacheKey;
  material.userData.rpProjTexture = projTexture;
  material.userData.rpProjCalib = calib;
  material.userData.rpFaceCropRect = faceCropRect;
  material.userData.rpDequant = { scale: dequantScale.clone(), offset: dequantOffset.clone() };
  if (faceBundle?.texture) {
    material.userData.rpFaceTexture = faceBundle.texture;
  }

  material.onBeforeCompile = (shader) => {
    const activeProjTex = (material.userData.rpProjTexture as THREE.Texture | undefined) ?? projTexture;
    const activeFaceTex = (material.userData.rpFaceTexture as THREE.Texture | undefined) ?? activeProjTex;
    shader.uniforms.uRpProjMap = { value: activeProjTex };
    shader.uniforms.uRpFaceMap = { value: activeFaceTex };
    shader.uniforms.uRpFaceCropRect = { value: faceCropRect };
    shader.uniforms.uRpProjParams = { value: bodyProjParams };
    shader.uniforms.uRpFaceProjParams = { value: faceProjParams };
    shader.uniforms.uRpZMin = { value: calib.zmin };
    shader.uniforms.uRpDequantScale = { value: dequantScale };
    shader.uniforms.uRpDequantOffset = { value: dequantOffset };

    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
uniform vec3 uRpDequantScale;
uniform vec3 uRpDequantOffset;
varying vec3 vRpLocalPos;
varying vec3 vRpLocalNormal;`
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
vRpLocalPos = position * uRpDequantScale + uRpDequantOffset;
vRpLocalNormal = normalize(normal / max(abs(uRpDequantScale), vec3(0.0001)));`
      );

    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
uniform sampler2D uRpProjMap;
uniform sampler2D uRpFaceMap;
uniform vec4 uRpFaceCropRect;
uniform vec4 uRpProjParams;
uniform vec4 uRpFaceProjParams;
uniform float uRpZMin;
varying vec3 vRpLocalPos;
varying vec3 vRpLocalNormal;`
      )
      .replace(
        '#include <map_fragment>',
        `#include <map_fragment>
float rpFaceMask = 0.0;
vec3 rpFacePhotoRgb = vec3(0.0);
{
  // Dual-zone calibrated projection: dedicated 512x512 sharpened face map + full-body photo map
  float headBand = 1.0 - smoothstep(uRpZMin + 0.195, uRpZMin + 0.255, vRpLocalPos.z);
  vec2 bodyUv = vec2(
    uRpProjParams.x + vRpLocalPos.x * uRpProjParams.y,
    uRpProjParams.z + vRpLocalPos.z * uRpProjParams.w
  );
  vec2 faceUv = vec2(
    uRpFaceProjParams.x + vRpLocalPos.x * uRpFaceProjParams.y,
    uRpFaceProjParams.z + vRpLocalPos.z * uRpFaceProjParams.w
  );
  vec2 rpUv = mix(bodyUv, faceUv, headBand);

  vec3 rpNorm = normalize(vRpLocalNormal);
  // Full front-hemisphere coverage on face so nose sides, cheeks, eyes, glasses & chin stay 100% sharp
  float wNormalBody = smoothstep(0.20, 0.54, rpNorm.y);
  float wNormalFace = smoothstep(0.06, 0.32, rpNorm.y);
  float wFrontHemi = smoothstep(-0.022, 0.012, vRpLocalPos.y);
  float wNormal = mix(wNormalBody, wNormalFace * wFrontHemi, headBand);

  // Expanded anatomical face mask covers full cheeks, temples, glasses & chin seamlessly to hairline/ears
  float faceZCenter = uRpZMin + 0.114;
  float ovalR = length(vec2(vRpLocalPos.x / 0.085, (vRpLocalPos.z - faceZCenter) / 0.110));
  float wFaceOval = 1.0 - smoothstep(0.84, 1.06, ovalR);
  float wBodyCorr = 1.0 - smoothstep(0.115, 0.145, abs(vRpLocalPos.x));
  float wCorridor = mix(wBodyCorr, wFaceOval, headBand);

  float wBounds =
    step(0.01, rpUv.x) * step(rpUv.x, 0.99) *
    step(0.01, rpUv.y) * step(rpUv.y, 0.99);

  vec4 bodyTexel = texture2D(uRpProjMap, clamp(rpUv, 0.002, 0.998));

  // Sample dedicated 512x512 super-sharp face texture with negative LOD bias + subtle micro-sharpen
  vec2 faceLocalUv = (faceUv - uRpFaceCropRect.xy) / max(uRpFaceCropRect.zw, vec2(0.001));
  float wFaceCropIn =
    step(0.01, faceLocalUv.x) * step(faceLocalUv.x, 0.99) *
    step(0.01, faceLocalUv.y) * step(faceLocalUv.y, 0.99);
  vec2 fUvC = clamp(faceLocalUv, 0.003, 0.997);
  vec4 faceCenter = texture2D(uRpFaceMap, fUvC, -0.65);
  vec2 fStep = vec2(1.0 / 512.0);
  vec3 faceAvg = (
    texture2D(uRpFaceMap, clamp(fUvC + vec2(fStep.x, 0.0), 0.003, 0.997), -0.65).rgb +
    texture2D(uRpFaceMap, clamp(fUvC - vec2(fStep.x, 0.0), 0.003, 0.997), -0.65).rgb +
    texture2D(uRpFaceMap, clamp(fUvC + vec2(0.0, fStep.y), 0.003, 0.997), -0.65).rgb +
    texture2D(uRpFaceMap, clamp(fUvC - vec2(0.0, fStep.y), 0.003, 0.997), -0.65).rgb
  ) * 0.25;
  vec3 faceSharpRgb = clamp(faceCenter.rgb + clamp(faceCenter.rgb - faceAvg, vec3(-0.08), vec3(0.08)) * 0.32, 0.0, 1.0);
  vec4 faceTexel = vec4(faceSharpRgb, faceCenter.a);

  vec4 projTexel = mix(bodyTexel, faceTexel, headBand * wFaceCropIn);
  // Alpha-gated projection ensures transparent background pixels NEVER bleed onto 3D mesh edges
  float wAlpha = smoothstep(0.18, 0.85, projTexel.a);
  float wProj = wNormal * wCorridor * wBounds * wAlpha;
  rpFaceMask = headBand * wProj;
  rpFacePhotoRgb = projTexel.rgb;

  // Lift original scanned albedo slightly so cheek/neck/hair edges transition seamlessly
  diffuseColor.rgb = mix(min(diffuseColor.rgb * 1.12, vec3(1.0)), projTexel.rgb, wProj);
}`
      )
      .replace(
        '#include <roughnessmap_fragment>',
        `#include <roughnessmap_fragment>
roughnessFactor = mix(roughnessFactor, 0.58, rpFaceMask);`
      )
      .replace(
        '#include <normal_fragment_maps>',
        `vec3 rpSmoothGeoNormal = normal;
#include <normal_fragment_maps>
normal = normalize(mix(normal, rpSmoothGeoNormal, rpFaceMask * 0.92));`
      )
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
totalEmissiveRadiance += rpFacePhotoRgb * (0.24 * rpFaceMask);`
      );
  };
  material.needsUpdate = true;
}

function normalizeGlbAgentScene(
  agentId: AgentId,
  rawScene: THREE.Group,
  animations: THREE.AnimationClip[],
  estimatedBytes: number,
  projTexture?: THREE.Texture | null,
  projCalib?: CustomGlbProjCalib,
  faceBundle?: HighResFaceTextureBundle | null
): LoadedGlbAgentAsset {
  const wrapper = new THREE.Group();
  wrapper.name = `glb_agent_${agentId}`;
  rawScene.updateMatrixWorld(true);

  const box = new THREE.Box3().setFromObject(rawScene);
  const size = new THREE.Vector3();
  const center = new THREE.Vector3();
  box.getSize(size);
  box.getCenter(center);

  // Convert Z-up export if needed
  if (size.z > size.y * 1.4 && size.z > size.x * 1.2) {
    rawScene.rotation.x = -Math.PI / 2;
    rawScene.updateMatrixWorld(true);
    box.setFromObject(rawScene);
    box.getSize(size);
    box.getCenter(center);
  }

  const height = Math.max(size.y, 0.01);
  const scale = 1.78 / height;
  rawScene.scale.multiplyScalar(scale);
  rawScene.updateMatrixWorld(true);

  box.setFromObject(rawScene);
  box.getCenter(center);
  rawScene.position.x -= center.x;
  rawScene.position.z -= center.z;
  rawScene.position.y -= box.min.y;
  // Standard Three.js in-match forward faces -Z
  rawScene.rotation.y += Math.PI;
  rawScene.updateMatrixWorld(true);

  let triangleCount = 0;
  let hasSkinnedMesh = false;

  rawScene.traverse((obj) => {
    if (obj instanceof THREE.Mesh) {
      if ((obj as THREE.SkinnedMesh).isSkinnedMesh) {
        hasSkinnedMesh = true;
      }
      obj.castShadow = true;
      obj.receiveShadow = true;
      obj.frustumCulled = true;
      if (obj.geometry) {
        if (!obj.geometry.attributes.normal) {
          obj.geometry.computeVertexNormals();
        }
        obj.geometry.userData.sharedVmesh = true;
        triangleCount += obj.geometry.index
          ? Math.floor(obj.geometry.index.count / 3)
          : Math.floor((obj.geometry.attributes.position?.count || 0) / 3);
      }

      const meshDequant = computeMeshDequantTransform(obj);
      const tuneMat = (m: THREE.Material): THREE.Material => {
        if (m instanceof THREE.MeshStandardMaterial) {
          m.side = THREE.DoubleSide;
          m.envMapIntensity = projTexture ? 0.86 : 0.45;
          if (m.map) {
            m.map.colorSpace = THREE.SRGBColorSpace;
            m.map.anisotropy = 16;
            m.map.userData.sharedCache = true;
            m.map.needsUpdate = true;
          }
          if (m.normalMap) m.normalMap.userData.sharedCache = true;
          if (m.roughnessMap) m.roughnessMap.userData.sharedCache = true;
          if (m.metalnessMap) m.metalnessMap.userData.sharedCache = true;
          if (m.aoMap) m.aoMap.userData.sharedCache = true;
          if (m.emissiveMap) m.emissiveMap.userData.sharedCache = true;
          if (projTexture && projCalib) {
            applyHighResFrontalProjection(m, projTexture, projCalib, faceBundle, meshDequant);
          } else {
            m.needsUpdate = true;
          }
        }
        return m;
      };

      if (Array.isArray(obj.material)) {
        obj.material = obj.material.map(tuneMat);
      } else if (obj.material) {
        obj.material = tuneMat(obj.material);
      }
    }
  });

  wrapper.add(rawScene);
  return {
    agentId,
    templateGroup: wrapper,
    animations,
    hasSkinnedMesh,
    triangleCount,
    estimatedBytes,
  };
}

export function getCustomGlbAgentAssetKey(agentId: AgentId): string {
  return `agent:glb:${agentId}`;
}

export function getCachedCustomGlbAgentSync(agentId: AgentId): LoadedGlbAgentAsset | null {
  return assetManager.getCachedSync<LoadedGlbAgentAsset>(getCustomGlbAgentAssetKey(agentId));
}

export function loadCustomGlbAgent(
  agentId: AgentId,
  priority: AssetPriority = AssetPriority.CRITICAL,
  signal?: AbortSignal
): Promise<LoadedGlbAgentAsset | null> {
  const spec = CUSTOM_GLB_AGENTS[agentId];
  if (!spec) return Promise.resolve(null);

  return assetManager.load<LoadedGlbAgentAsset>({
    key: getCustomGlbAgentAssetKey(agentId),
    kind: 'agent-glb',
    priority,
    estimatedBytes: spec.estimatedBytes,
    signal,
    cancelInFlightOnLastWaiter: Boolean(signal),
    dispose: (asset) => {
      // Safe full disposal when LRU evicts an unpinned large GLB (including shared projection & face textures)
      const disposedExtraTex = new Set<THREE.Texture>();
      asset.templateGroup.traverse((obj) => {
        if (obj instanceof THREE.Mesh) {
          const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
          for (const m of mats) {
            const pt = m?.userData?.rpProjTexture as THREE.Texture | undefined;
            if (pt && !disposedExtraTex.has(pt)) {
              disposedExtraTex.add(pt);
              pt.dispose();
            }
            const ft = m?.userData?.rpFaceTexture as THREE.Texture | undefined;
            if (ft && !disposedExtraTex.has(ft)) {
              disposedExtraTex.add(ft);
              ft.dispose();
            }
          }
        }
      });
      disposeObject3D(asset.templateGroup, { disposeShared: true });
    },
    loader: async (taskSignal) => {
      const loadProjTex = (): Promise<THREE.Texture | null> => {
        if (!spec.projTextureUrl || taskSignal.aborted) return Promise.resolve(null);
        const resolvedProjUrl = resolvePublicAssetUrl(spec.projTextureUrl);
        return loadOptimizedTexture(resolvedProjUrl, {
          role: 'char_face',
          isColorTexture: true,
          flipY: true,
          wrapS: THREE.ClampToEdgeWrapping,
          wrapT: THREE.ClampToEdgeWrapping,
          maxAnisotropy: 4,
          signal: taskSignal,
        });
      };

      const [{ createConfiguredGltfLoaderAsync }, res, projTex] = await Promise.all([
        import('./gltfLoaderFactory'),
        fetch(resolvePublicAssetUrl(spec.glbUrl), { signal: taskSignal }),
        loadProjTex(),
      ]);
      if (!res.ok || taskSignal.aborted) {
        return null;
      }
      const buf = await res.arrayBuffer();
      if (taskSignal.aborted) {
        return null;
      }
      const faceBundle =
        projTex?.image && spec.projCalib
          ? createHighResFaceTexture(
              projTex.image as HTMLImageElement | HTMLCanvasElement | ImageBitmap,
              spec.projCalib
            )
          : null;
      const { loader, dispose: disposeLoader } = await createConfiguredGltfLoaderAsync();
      let gltf;
      try {
        gltf = await loader.parseAsync(buf, '');
      } finally {
        disposeLoader();
      }
      if (taskSignal.aborted) {
        faceBundle?.texture.dispose();
        disposeObject3D(gltf.scene, { disposeShared: true });
        return null;
      }
      optimizeObjectTextures(gltf.scene, {
        defaultColorRole: 'char_body',
        defaultDataRole: 'char_data',
        maxAnisotropy: 4,
      });
      return normalizeGlbAgentScene(
        agentId,
        gltf.scene,
        gltf.animations || [],
        Math.max(spec.estimatedBytes, buf.byteLength),
        projTex,
        spec.projCalib,
        faceBundle
      );
    },
  });
}

/**
 * Safely instantiates a cached GLB agent for scene use, preserving shared geometries & textures
 * while giving each instance independent material clones (and preserving onBeforeCompile hooks).
 */
export async function instantiateCustomGlbAgent(
  asset: LoadedGlbAgentAsset
): Promise<THREE.Group> {
  let cloned: THREE.Object3D;
  if (asset.hasSkinnedMesh) {
    const SkeletonUtils = await import('three/addons/utils/SkeletonUtils.js');
    cloned = SkeletonUtils.clone(asset.templateGroup);
  } else {
    cloned = asset.templateGroup.clone(true);
  }

  const texCloneMap = new Map<THREE.Texture, THREE.Texture>();
  const cloneContextSafeTexture = (src: THREE.Texture | null | undefined): THREE.Texture | null => {
    if (!src) return null;
    const cached = texCloneMap.get(src);
    if (cached) return cached;
    // Clone lightweight Texture wrapper sharing the same decoded image/canvas in RAM
    // so each WebGLRenderer (AgentSelect, ModelPreview3D, GameEngine) owns its own GPU handle
    // without cross-context texture corruption or premature disposal of the cached template.
    const dup = src.clone();
    dup.image = src.image;
    dup.colorSpace = src.colorSpace;
    dup.flipY = src.flipY;
    dup.wrapS = src.wrapS;
    dup.wrapT = src.wrapT;
    dup.minFilter = src.minFilter;
    dup.magFilter = src.magFilter;
    dup.anisotropy = src.anisotropy;
    dup.channel = src.channel;
    dup.userData = { ...src.userData, sharedCache: false };
    dup.needsUpdate = true;
    texCloneMap.set(src, dup);
    return dup;
  };

  const TEXTURE_SLOTS = [
    'map',
    'normalMap',
    'roughnessMap',
    'metalnessMap',
    'aoMap',
    'emissiveMap',
    'alphaMap',
    'bumpMap',
  ] as const;

  const cloneMatPreserveShader = (orig: THREE.Material): THREE.Material => {
    const next = orig.clone();
    // Ensure cloned per-actor GLB materials always accept fresh per-actor highlight, hit-flash, and anim shaders
    if (next.userData) {
      delete next.userData.__rpEnemyHighlightAttached;
      delete next.userData.__rpAimProCharShader;
      delete next.userData.__rpAnimShaderAttached;
    }
    const origRec = orig as unknown as Record<string, unknown>;
    const nextRec = next as unknown as Record<string, unknown>;
    for (const slot of TEXTURE_SLOTS) {
      const srcTex = origRec[slot];
      if (srcTex instanceof THREE.Texture) {
        nextRec[slot] = cloneContextSafeTexture(srcTex);
      }
    }

    const projCalib = orig.userData?.rpProjCalib as CustomGlbProjCalib | undefined;
    const origProjTex = orig.userData?.rpProjTexture as THREE.Texture | undefined;
    const origFaceTex = orig.userData?.rpFaceTexture as THREE.Texture | undefined;
    const faceCropRect = orig.userData?.rpFaceCropRect as THREE.Vector4 | undefined;
    const origDequant = orig.userData?.rpDequant as MeshDequantTransform | undefined;

    if (projCalib && origProjTex && next instanceof THREE.MeshStandardMaterial) {
      const clonedProj = cloneContextSafeTexture(origProjTex)!;
      const clonedFace = origFaceTex ? cloneContextSafeTexture(origFaceTex)! : null;
      applyHighResFrontalProjection(
        next,
        clonedProj,
        projCalib,
        clonedFace && faceCropRect ? { texture: clonedFace, cropRect: faceCropRect } : null,
        origDequant
      );
    } else {
      if (orig.onBeforeCompile) {
        next.onBeforeCompile = orig.onBeforeCompile;
      }
      if (orig.customProgramCacheKey) {
        next.customProgramCacheKey = orig.customProgramCacheKey;
      }
    }
    next.needsUpdate = true;
    return next;
  };

  cloned.traverse((obj) => {
    if (obj instanceof THREE.Mesh) {
      obj.visible = true;
      obj.frustumCulled = false;
      obj.castShadow = true;
      obj.receiveShadow = true;
      if (Array.isArray(obj.material)) {
        obj.material = obj.material.map(cloneMatPreserveShader);
      } else if (obj.material) {
        obj.material = cloneMatPreserveShader(obj.material);
      }
    }
  });

  const group = cloned instanceof THREE.Group ? cloned : new THREE.Group().add(cloned);
  group.userData.customGlbAssetKey = getCustomGlbAgentAssetKey(asset.agentId);
  const ownedExtraTextures = Array.from(texCloneMap.values());
  group.userData.onDispose = () => {
    for (const t of ownedExtraTextures) {
      try {
        t.dispose();
      } catch {
        // ignore
      }
    }
  };
  return group;
}
