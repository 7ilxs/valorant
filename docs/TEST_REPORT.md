# RADIANT POINT — Automated & QA Test Report (Phase 6)

- **Report Date**: 2026-11-26
- **Test Environment**:
  - OS / Runtime: Linux container, Node.js `v22.23.5`, `npm 10.9.9`, `tsx ^4.21.0`, `typescript ^7.0.2`, `vite ^8.3.0`
  - **Missing Capabilities in CLI Container**: No headless Chromium/Playwright/Firefox binary, no X11/Wayland display server, no hardware WebGL GPU driver, and no 10-client concurrent human browser cluster. Live WebGL rendering, screenshot diffing, MP4 video comparison, and 10-human online tests are explicitly recorded as `BLOCKED` / `NOT_TESTED`.

## 1. Automated Verification Summary

| Check | Command | Result | Scope & Notes |
| --- | --- | --- | --- |
| Automated Unit & REST API Suite | `npm test` (`tsx --test tests/*.test.ts`) | **PASS (20/20 tests, 9 suites)** | `duration_ms: 2115.67ms`; zero skipped/cancelled |
| TypeScript Static Typecheck | `npm run lint` (`tsc --noEmit`) | **PASS (after fix)** | Fixed initial TS2554 on `getAbilityCreditCost` in test file |
| Vite Production Bundle | `npm run build` (`vite build`) | **PASS** | Output under `dist/` (`dist/assets` 9.7 MB total) |
| Server REST Smoke (Inside `tests/server_api.test.ts`) | Live `server.ts` child process on `PORT=39421` | **PASS (3/3 API tests)** | Verified `/api/rooms`, `/api/matchmaking/quick`, `/api/sketchfab-skins` (27 entries), `/api/local-sounds`, `/api/social/profile` 409 guard, `/api/career/matches` & `/api/career/leaderboard` |

## 2. Suite-by-Suite Results (`tests/*.test.ts`)

1. **`tests/rules_and_constants.test.ts`** (10 tests — **PASS**)
   - *Pre-Match Screen Flow State Machine*: Priority resolution (`BOOT` -> `MATCH_FOUND` -> `MATCHMAKING` -> `HOME` -> `LOBBY` -> `AGENT_SELECT` -> `LOADING` -> `MATCH_INTRO` -> `GAMEPLAY`), render occlusion check.
   - *Tactical Match Rules & Economy Engine*: Loss streak bonus (`+1900 / +2400 / +2900`), `9000` credit cap, `+200` kill / `+300` attacker-only plant credits, Round 13 halftime full gear/credit reset, overtime win-by-two rules, 3.5s half-defuse checkpoint lock + 7.0s full defuse.
   - *Combat Damage Split & 7+2 Status Effects*: 66% shield absorption, Vulnerable `2.0x` damage multiplier, flash facing (`2.0s`) vs turned-away (`0.5s`) dot threshold, Decay 1 HP floor + post-expiry recovery ticks, Concuss/Slow/Suppress locking + jump height (`sqrt(0.30)`).
   - *Weapons, Agents, Settings & Keybinds Integrity*: All 19 `WEAPONS`, 18 `BUY_ORDER_WEAPONS`, 30+ `AGENT_IDS` each with 4 abilities (`C/Q/E/X`) and valid `getAbilityCreditCost`, distance damage falloff, `normalizeKeybinds`, conflict detection, and `formatKeyCode`.

2. **`tests/stores_and_practice.test.ts`** (6 tests — **PASS**, using in-memory `localStorage` & `window` shim)
   - *Career Store v2*: Duplicate `matchId` save prevention, v1 -> v2 normalization (`CAREER_SCHEMA_VERSION = 2`), corrupt `localStorage` JSON recovery, `computeAggregatedStats` K/D, accuracy%, HS%, ACS, favorite agent/weapon.
   - *Progression Store*: Duplicate `matchKey` prevention in `recordMatchProgression` (no double XP/VP/RR/win grants), transactional rollback of `vp`/`rp` when `localStorage.setItem` throws quota error, mission completion + Battle Pass claim, per-mode `practiceBest` tracking.
   - *PracticeRangeController*: All 9 submodes (`aim`, `moving`, `random`, `tracking`, `flick`, `recoil`, `headshot`, `timed`, `free`), 4 difficulties (`easy`, `medium`, `hard`, `radiant`), armor clamping, hit/HS%/reaction metrics, timed completion & `resetStats()`.

3. **`tests/server_api.test.ts`** (4 tests — **PASS**)
   - *RoundReplayRecorder*: 10Hz snapshot sampling, 5-round bounded memory FIFO eviction, binary-search frame interpolation.
   - *Express Backend REST APIs*: Room creation with `botDifficulty: 'radiant'` sanitization fix verified, quick matchmaking, catalog endpoints, duplicate `UserID#Tag` pair rejection (`409 DUPLICATE_USER_TAG_PAIR`) while allowing distinct tag or distinct name, rejection of `practice` career uploads (`400`), match deduplication, and leaderboard aggregation. (Test fixture cleanly restores/cleans `.data/` on teardown.)

## 3. Issues Discovered & Fixed During Testing (Retry History)

- **Bug Found by Integration Test — `server.ts:585` (`sanitizeCustomConfig`)**: Creating a custom room with `botDifficulty: 'radiant'` silently downgraded it to `'normal'`. Fixed to allow `'radiant'` in `sanitizeCustomConfig`, and added `'radiant'` combat parameters in `server.ts` and `src/game/engine.ts` (`baseTurn`, `reactionTimer`, `cadenceMult`, `defaultBurst`, `pauseBase`, `diffSpreadMult`), plus UI selectors in `LobbyOverlay.tsx`, `CustomMatchView.tsx`, and Unrated Solo pass-through in `App.tsx`. Re-tested: **PASS**.
- **Test Harness Fixes**: Updated `decayTimer` recovery tick test to advance past timer expiry before checking post-decay regeneration tick; passed `WeaponConfig` to `getWeaponDamageAtDistance`; passed `(ab.key, ab.effect)` to `getAbilityCreditCost` after catching TS2554 via `tsc --noEmit`. Re-tested: **PASS**.

## 4. Explicitly Untested / Blocked Items (`NOT_TESTED` / `BLOCKED`)

| Area | Status | Reason |
| --- | --- | --- |
| Live Browser WebGL Rendering (Three.js scene, 3D maps, skins, HUD overlays) | `BLOCKED` | No Chromium/Playwright or GPU WebGL context in CLI container |
| Multi-Resolution Visual Screenshot Audit (`1920x1080`, `1280x720`, etc.) | `BLOCKED` | Requires interactive/headless browser viewport capture |
| Reference Site MP4 Animation Playback Verification (`65` entries) | `BLOCKED` | No visual MP4 video decoder/viewer in CLI container |
| 10-Human Concurrent Online Session (WebSocket / PeerJS / Supabase) | `NOT_TESTED` | Requires 10 concurrent browser clients |
| IndexedDB Browser Persistence Quota & Real `AudioContext` Hardware Playback | `NOT_TESTED` | Node test suite validates `localStorage` fallback & logic; browser IndexedDB/WebAudio hardware paths unexecuted |
