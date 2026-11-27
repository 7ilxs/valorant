# RADIANT POINT — Phase 6 Release Readiness Checklist

- **Assessment Date**: 2026-11-26
- **Overall Release Verdict**: **`NOT_RELEASE_READY`**
- **Rationale**: Core builds (`tsc --noEmit`, `vite build`) and 20 automated unit/REST tests pass cleanly, and Phase 6 fixed all discovered in-scope logic/UI bugs (`PracticeHud` clickability & minimap overlap, `'radiant'` bot difficulty gaps, Unrated Solo difficulty passthrough, agent portrait fallbacks). However, commercial/public release is **blocked** by (1) unverified live WebGL browser visual/E2E & 10-human online tests in this CLI environment and (2) external third-party IP/asset dependencies embedded in runtime loaders.

## 1. Release Verification Matrix

| Gate ID | Check Item | Status | Evidence / Blocker Details |
| --- | --- | --- | --- |
| REL-01 | TypeScript Typecheck (`npm run lint`) | **PASS** | `tsc --noEmit` exits cleanly (`0` errors) |
| REL-02 | Production Build (`npm run build`) | **PASS** | `vite build` succeeds cleanly into `dist/` |
| REL-03 | Automated Logic & REST API Suite (`npm test`) | **PASS** | `20/20` tests across `9` suites pass via `tsx --test tests/*.test.ts` |
| REL-04 | Duplicate UserID#Tag Guard (`HTTP 409`) | **PASS** | Verified via live Express endpoint test (`server_api.test.ts`) |
| REL-05 | Career Match & Reward Deduplication | **PASS** | Verified in `stores_and_practice.test.ts` and `server_api.test.ts` |
| REL-06 | Strict Dead-Player Spectator Boundary | **PASS (Code)** | `SpectatorOverlay.tsx` + `engine.ts` restrict dead players to living allies (`pov | third`) without enemy leakage; `Spectator` role reserved for Custom Match Observers |
| REL-07 | Multi-Resolution Visual QA (`1920x1080`, `1280x720`) | **BLOCKED** | No headless Chromium / browser runtime inside CLI container |
| REL-08 | Reference Video Animation Inspection (`65` pages) | **BLOCKED** | No visual MP4 playback engine in CLI container |
| REL-09 | Live WebGL GPU FPS & 60s Soak Benchmark | **BLOCKED** | Needs real GPU browser profiling (`NOT_TESTED`) |
| REL-10 | 10-Human Concurrent Online Session (WebSocket/PeerJS/Supabase) | **NOT_TESTED** | Requires multi-browser manual or Playwright cluster test |
| REL-11 | IP / Asset Licensing & Offline Self-Hosting | **FAIL (Blocker)** | See Section 2 below |

## 2. Mandatory Pre-Release Remediation Actions

1. **Replace External Third-Party Assets & IP Before Public Release (Critical Blocker)**:
   - `src/game/valorantApi.ts` fetches character/weapon imagery from `https://valorant-api.com/v1/*`.
   - `src/game/sketchfabAgentsData.ts` references external Sketchfab models/textures (`ILilMitch` VALORANT collection).
   - `server.ts` (`DRIVE_MAP_CATALOG`) references external Google Drive `.blend` map assets (`shade's val maps!`).
   - Weapon, agent, and currency identifiers (`Vandal`, `Jett`, `VP`, `Radianite`) mirror Riot Games' VALORANT IP.
   - **Action Required**: Replace external URLs and Riot-specific nomenclature/icons with 100% original self-hosted 3D models, textures, icons, and names prior to public deployment.
2. **Execute Desktop Browser E2E & WebGL Profiling**:
   - Run Playwright or manual browser verification at `1920x1080` and `1280x720` across Boot -> Home -> Lobby -> Agent Select -> Match Intro -> Buy Menu -> Combat HUD -> Practice Range (`[F2]` drawer) -> Spectator -> MVP/Match Result -> Career/Collection/Store/Settings.
   - Record 60-second GPU FPS and `renderer.info` draw/triangle budgets across software GL and hardware GPU targets.
3. **Run Multi-Client Online Match & P2P Sync Test**:
   - Validate 2–10 concurrent browser clients across WebSocket (`/ws`), PeerJS (`peerMatchTransport.ts`), and Supabase Presence (`supabaseOnline.ts`), including mid-match disconnect/reconnect and spike plant/defuse round transitions.
