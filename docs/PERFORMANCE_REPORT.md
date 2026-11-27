# RADIANT POINT — Performance & Optimization Report (Phase 6)

- **Report Date**: 2026-11-26
- **Scope Honesty Notice**: This report documents **verified static build metrics** (`dist/` bundle output) and **code-verified architectural optimizations** inspected in `src/`. Because the execution container has no GPU/WebGL browser runtime, **live FPS benchmarks (1v9 / 5v5 60s soak tests, 1% lows, real JS heap growth, and live GPU draw-call telemetry) are `BLOCKED` / `NOT_TESTED`**. Zero synthetic FPS numbers are claimed.

## 1. Production Build & Bundle Footprint (Verified via `vite build`)

Measured on `dist/assets/` (total directory size `9.7 MB`):

| Asset / Chunk | Measured Size | Notes |
| --- | --- | --- |
| `index-*.js` (Application + Three.js engine/UI bundle) | `5.0 MB` | Single main app chunk (opportunities remain to lazy-split menu/view tabs) |
| `three.core-*.js` | `983 KB` | Separated Three.js core library chunk |
| `index-*.css` | `169 KB` | Tailwind CSS v4 + design tokens |
| `draco_decoder-*.wasm` / `.js` / `wrapper-*.js` | `~1.28 MB` total | Lazy loader assets for compressed `.glb` map geometry |
| `ColladaLoader`, `FBXLoader`, `OBJLoader`, `SkeletonUtils` | `~232 KB` combined | Split loader chunks loaded on demand |
| Local 16:9 UI backdrops (`rp_lobby_hangar`, `rp_store_vault`, `rp_victory_arena`) | `~2.17 MB` total (`681–767 KB` each) | Static JPEGs served locally |

## 2. Code-Verified Runtime Performance Protections

1. **Zero `backdrop-filter` Over Live WebGL (`HudOverlay.tsx`, `PracticeHud.tsx`, `App.tsx`)**:
   - Eliminated full-screen GPU blur compositing passes during active combat and practice smoke/HUD overlays (also removed `backdrop-blur-md` from `PracticeHud.tsx` drawer in Phase 6).
2. **Adaptive Graphics Quality & Anti-Flicker Guard (`src/game/engine.ts:1172–1233`)**:
   - `applyResolvedGraphicsQuality(resolved, isAutoAdjust)` deliberately skips `renderer.setPixelRatio(...)` and `shadowMap` reallocations while `inActiveMatch` (`buy | combat | planted`) during auto-scaling so WebGL framebuffer resizing never induces black flashes mid-gunfight.
   - `PerfController` adjusts particle density and draw/shadow budgets dynamically based on measured frame timings when running in `graphicsQuality: 'auto'`, alongside user controls (`fpsLimit`, `resolutionScale`, `shadowQuality`, `particleQuality`, `drawDistance`, `bloomEnabled`).
3. **Render Memoization & Low-Allocation Recording**:
   - `BuyMenu` wrapped in custom `React.memo` comparator (`BuyMenu.tsx:1013–1051`) to skip re-renders on unchanged `hud` subfields while timer ticks remain integer-bucketed (`Math.ceil(a.phaseTimer)`).
   - `RoundReplayRecorder` (`src/game/replayRecorder.ts`) samples at fixed `10 Hz` (`SAMPLE_INTERVAL_SEC = 0.1`), caps frames at `1600` per round (`MAX_FRAMES_PER_ROUND`), and retains at most the `5` most recent rounds (`FIFO`) to bound memory usage.
4. **Scoped WebGL Disposal (`src/game/engine.ts`, `src/game/webglUtils.ts`, `AgentSelectOverlay.tsx`, `ModelPreview3D.tsx`)**:
   - `disposeObject3D`, `clearScopedTextureCache`, and `releaseWebGLRenderer` explicitly tear down preview canvases when overlays unmount.

## 3. Unverified Benchmarks & Remaining Optimization Backlog (`NOT_TESTED` / `BLOCKED`)

| Benchmark / Optimization Item | Status | Notes |
| --- | --- | --- |
| Live GPU FPS (Idle / 5v5 Gunfight / Full Ability Chaos 60s soak) | `BLOCKED` | Requires real browser WebGL runtime + GPU |
| WebGL Heap Stability across 10+ consecutive rounds (`renderer.info.memory`) | `NOT_TESTED` | Needs browser DevTools Memory/Performance trace |
| Code-Splitting of `index-*.js` (`5.0 MB`) | `OPPORTUNITY (P2)` | Splitting `StoreView`, `CollectionView`, `CareerView`, `SettingsModal`, and `MenuOverlay` via `React.lazy` would cut initial boot parse time |
