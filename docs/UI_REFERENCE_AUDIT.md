# RADIANT POINT — UI Reference Audit (`interfaceingame.com/games/valorant/`)

- **Audit Date**: 2026-11-25
- **Reference Source**: `https://interfaceingame.com/games/valorant/` (Pages 1–3, all 65 listed screenshot entries audited)
- **Brand Policy**: All visual assets, logos, copy, backdrops, and audio in RADIANT POINT are original or generated for RADIANT POINT. Zero reference screenshots are copied into the application.

## 1. Reference Site Inventory & Verification Status

| Metric | Count / Status | Notes |
| --- | --- | --- |
| Total Reference Pages Indexed | 65 | Crawled pages 1, 2, 3 (`page/4/` returned 0 new entries) |
| Reference Categories Covered | 16 | Character, Game over, In game, Inventory, Level selection, Loading, Lobby, Map, Menu, Overlay, Progress, Quest, Scoreboard, Settings, Stats, Store |
| Reference HTML / Title / Asset URL Verification | 65 / 65 Verified | Fetched directly via HTTP and verified page titles, image counts, and video presence |
| Reference Preview Video Playback Verification | 0 / 65 (Environment Limitation) | All 65 pages contain embedded MP4 previews; CLI environment has no visual video playback engine to inspect frame-by-frame motion. Animation timing & choreography are designed using VALORANT-grade tactical FPS motion principles (slide/reveal 180–320ms, crisp ease-out, zero excessive darkening/shake). |
| Interactive Headless Browser E2E | Unavailable in CLI | Verified via TypeScript/Vite build (`compile_applet`) and static analysis (`lint_applet`). |

## 2. Full Screen Audit & Implementation Mapping (Screens 01–120)

Legend for `Status`: `Planned` -> `In Progress` -> `Implemented`

| ID | Screen Name | Reference URL | Ref Media Status | Key Reference Characteristics | Current Gap / Diff | Target Files | Status |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 01 | Boot / Splash Screen | `valorant-loading/` | HTML verified / video unplayed | Dark geometric emblem pulse, clean progress bar, quick transition | Real startup task progress (profile/fonts/audio/API), v2.0.0, real connection badge | `src/components/BootSplashOverlay.tsx`, `src/App.tsx` | Implemented |
| 02 | Main Menu | `valorant-main-menu/` | HTML verified / video unplayed | High-contrast top ribbon, slanted PLAY button, atmospheric hangar depth | Unified `RpUi` nav bar, HOME/PLAY/AGENTS/COLLECTION/BP/STORE/CAREER/MAPS/PRACTICE/CUSTOM/SETTINGS | `src/components/MenuOverlay.tsx`, `src/components/ui/RpUi.tsx`, `src/index.css` | Implemented |
| 03 | Home Screen | `valorant-main-menu/` | HTML verified / video unplayed | Featured news/banner, XP/Missions widget, Play CTA, live party bar | Dedicated `HomeHubView` with full PC tactical FPS nav list, news hero, profile/rank/BP card & missions | `src/components/HomeHubView.tsx`, `src/components/MenuOverlay.tsx` | Implemented |
| 04 | Party Lobby (5 Cards) | `valorant-lobby/` | HTML verified / video unplayed | 5 vertical player cards, crown leader badge, ready state, level/title/card | 5 vertical `RpPlayerCard` slots, leader crown, ready toggle, invite `+` slot, online status | `src/components/MenuOverlay.tsx`, `src/components/ui/RpUi.tsx` | Implemented |
| 05 | Game Mode Select | `valorant-lobby/` | HTML verified / video unplayed | Clean horizontal mode tab bar (Unrated/Swift/DM/Practice/Custom) | 6 functional modes (アンレート13勝 / スイフト5勝 / デスマッチ40K / オンライン / カスタム / 射撃練習場) | `src/components/MenuOverlay.tsx`, `src/App.tsx` | Implemented |
| 06 | Map Select | `valorant-custom-game/` | HTML verified / video unplayed | Visual map cards with coordinates, callout art & random option | Inline map selector preview bar + full MAPS gallery with coordinates & random | `src/components/MenuOverlay.tsx` | Implemented |
| 07 | Team Select (ATK/DEF) | `valorant-custom-game/` | HTML verified / video unplayed | Side preference tabs with teal/crimson coding | Attack/Defense/Random selector with `--rp-team-atk` / `--rp-team-def` coding | `src/components/MenuOverlay.tsx`, `src/components/LobbyOverlay.tsx` | Implemented |
| 08 | Friends List | `valorant-lobby/` | HTML verified / video unplayed | Right-side docked social drawer with status dots & tags | Upgraded right-side slide-out drawer with `RpUi` & honest offline/online backend display | `src/components/SocialPanel.tsx` | Implemented |
| 09 | Friend Invite | `valorant-lobby/` | HTML verified / video unplayed | Transient toast & invite card with accept/decline | `RpToast` & invite cards with accept/decline & auto-dismiss | `src/components/SocialPanel.tsx`, `src/App.tsx` | Implemented |
| 10 | Party Management | `valorant-lobby/` | HTML verified / video unplayed | Leader crown, invite slot `+`, leave party | Live party member cards, leader badge, leave party, invite trigger | `src/components/MenuOverlay.tsx`, `src/components/SocialPanel.tsx` | Implemented |
| 11 | Matchmaking Queue | `valorant-lobby/` | HTML verified / video unplayed | Queue banner with live timer, player count, cancel & BOT fill | Dedicated `MatchmakingQueueModal` with `MM:SS`, `found/needed`, error/retry & explicit `BOTで埋める` | `src/components/MatchmakingQueueModal.tsx`, `src/components/MenuOverlay.tsx` | Implemented |
| 12 | Match Found | `valorant-match-found/` | HTML verified / video unplayed | Dramatic centered crimson/mint overlay with 5->0 countdown | 5->0 countdown, `rp-count-pop`, Web Audio chime, mode/map subtitle & duplicate-trigger guard | `src/components/MatchFoundOverlay.tsx`, `src/App.tsx` | Implemented |
| 13 | Custom Match Lobby | `valorant-custom-game/` | HTML verified / video unplayed | 5v5 ATK/DEF + Observer slots, cheats/rules panel, start CTA | 5v5 + Observer slots, explicit rounds/roundTime/buyTime rules, clear online-sync vs host-only separation | `src/components/LobbyOverlay.tsx` | Implemented |
| 14 | Pre-Pick Countdown | `valorant-match-found/` | HTML verified / video unplayed | 5->0 match found countdown before character select | Hardened 5->0 transition locked against duplicate triggers | `src/components/MatchFoundOverlay.tsx`, `src/game/screenFlow.ts` | Implemented |
| 15 | Character Select | `valorant-select-character/` | HTML verified / video unplayed | Role filter bar, grid, 3D stage, lock button, 5-player roster | Top bar + Left 5-player roster + Center 3D stage + Right Ability panel + Bottom Dock (`RpCharacterCard`) | `src/components/AgentSelectOverlay.tsx` | Implemented |
| 16 | 3D Character Preview | `valorant-select-character/` | HTML verified / video unplayed | Full-height idle animation, drag rotate, switch flourish | `ResizeObserver` aspect-ratio lock, smooth damped drag rotation, 3-point lighting, grounded ring, error retry | `src/components/AgentSelectOverlay.tsx` | Implemented |
| 17 | Ability Details | `valorant-agents/` | HTML verified / video unplayed | Right-side ability icons (C/Q/E/X) + concise descriptions | Always-visible desktop / toggleable mobile right-side panel with passive + 4 real skills & costs | `src/components/AgentSelectOverlay.tsx`, `src/components/MenuOverlay.tsx` | Implemented |
| 18 | Lock-In State | `valorant-select-character/` | HTML verified / video unplayed | Locked confirmation state + bots pick after human locks | Preserves same-team duplicate prevention & deferred bot pick after player lock + `playAgentLockIn` SFX | `src/components/AgentSelectOverlay.tsx`, `src/game/engine.ts` | Implemented |
| 19 | Team Comp Confirm | `valorant-select-character/` | HTML verified / video unplayed | 5-slot roster with role/agent confirmation + enemy readiness | Left-side 5-player roster with lock/BOT badges + enemy readiness progress bar | `src/components/AgentSelectOverlay.tsx` | Implemented |
| 20 | Map Loading Screen | `valorant-loading-map/` | HTML verified / video unplayed | Full-bleed map art, coordinates, tactical tips, crisp progress bar | Unified into `MatchIntroOverlay` (`isLoadingMap`) with real `.glb` + `prewarmAgentAssets` progress & cancel | `src/components/MatchIntroOverlay.tsx`, `src/App.tsx` | Implemented |
| 21 | 5v5 Team Intro (VS) | `valorant-introduction/` | HTML verified / video unplayed | 5v5 cards facing center diamond VS emblem over map splash | Full-bleed map splash, Attacking vs Defending 5v5 player cards (rank/level/portrait), auto-dismiss + skip | `src/components/MatchIntroOverlay.tsx`, `src/App.tsx` | Implemented |
| 22 | Main FPS Combat HUD | `valorant-interface/` | HTML verified / video unplayed | Frameless bottom HP/abilities/ammo, top-center score/timer, top-left radar | Scheduled for Phase 3 polish (currently functional) | `src/components/HudOverlay.tsx` | Implemented |
| 23 | Buy Phase HUD | `valorant-buy-phase/` | HTML verified / video unplayed | Buy phase timer badge, barrier notice, [B] shop prompt | Present in `HudOverlay.tsx` | `src/components/HudOverlay.tsx` | Implemented |
| 24 | Buy Menu (Shop) | `valorant-buy/` | HTML verified / video unplayed | Multi-column categories, credits, damage matrix, armor/abilities, ally requests | Present (`BuyMenu.tsx`) | `src/components/BuyMenu.tsx` | Implemented |
| 25 | Buy / Sell / Request | `valorant-buy/` | HTML verified / video unplayed | Left-click buy, right-click refund, ally request & buy-for-ally | Present in `BuyMenu.tsx` & `engine.ts` | `src/components/BuyMenu.tsx` | Implemented |
| 26 | Ability / Ult HUD | `valorant-ability/`, `valorant-use-ability/` | HTML verified / video unplayed | Charge pips, cooldown timer, circular ult dots, active status chips | Present in `HudOverlay.tsx` | `src/components/HudOverlay.tsx` | Implemented |
| 27 | Spike Carry/Plant/Defuse | `valorant-spike-initiating/`, `valorant-defusing/` | HTML verified / video unplayed | Half-defuse tick mark, pulsing planted timer, carrier emblem | Present in `HudOverlay.tsx` | `src/components/HudOverlay.tsx` | Implemented |
| 28 | Full Tactical Map | `valorant-interface/` | HTML verified / video unplayed | Fullscreen tactical map `[N]` with click-to-ping & callouts | Present (`HudOverlay.tsx`, `MapMarkerEditor.tsx`) | `src/components/HudOverlay.tsx` | Implemented |
| 29 | Ping / Radio Comms | `valorant-interface/` | HTML verified / video unplayed | Radial ping wheel `[V]` + team/all chat + buy callouts | Present in `HudOverlay.tsx` | `src/components/HudOverlay.tsx` | Implemented |
| 30 | In-Match Scoreboard | `valorant-scoreboard/`, `valorant-scoreboard-2/` | HTML verified / video unplayed | Hold `[TAB]` translucent 5v5 table: Agent, K/D/A, Ult, Credits, Loadout, Ping | Present in `HudOverlay.tsx` | `src/components/HudOverlay.tsx` | Implemented |
| 31 | Combat Report | `valorant-combat-report/` | HTML verified / video unplayed | Right-side panel on death/round end: Dealt vs Taken, Head/Body/Leg silhouette | Present in `HudOverlay.tsx` | `src/components/HudOverlay.tsx` | Implemented |
| 32 | Death Screen | `valorant-combat-report/` | HTML verified / video unplayed | Killer banner, weapon, damage breakdown, quick spectate transition | Present in `HudOverlay.tsx` | `src/components/HudOverlay.tsx` | Implemented |
| 33 | Respawn Screen (DM) | `valorant-interface/` | HTML verified / video unplayed | Fast deathmatch respawn countdown bar without full blackout | Present in `HudOverlay.tsx` | `src/components/HudOverlay.tsx` | Implemented |
| 34–36 | Scope / Weapon Pickup / Inspect | `valorant-scope/`, `valorant-pick-up-weapon/` | HTML verified / video unplayed | Clean sniper reticle with zoom readout, weapon pickup prompt | Present | `src/components/HudOverlay.tsx` | Implemented |
| 37–51 | Combat VFX & Round/Match Banners | `valorant-headshot/`, `valorant-ace/`, `valorant-clutch/`, `valorant-flawless/`, `valorant-won/`, `valorant-lost/`, `valorant-victory/`, `valorant-defeat/` | HTML verified / video unplayed | Escalating 1K–5K winged kill medallion, HS badge, CLUTCH, FLAWLESS, Side Swap, Match Point, Overtime, Victory/Defeat + distinct audio | Implemented; queued for Phase 3 visual & audio refinement | `src/components/HudOverlay.tsx`, `src/game/engine.ts`, `src/game/audio.ts` | Implemented |
| 52–58 | Spectator System & Replay | `valorant-interface/`, `valorant-scoreboard/` | HTML verified / video unplayed | Ally spectate, smooth target switch, full HUD (HP/armor/weapon/ammo/abilities/alive), 1P/3P/FreeCam, Round Event Replay (hiding enemies in live match) | Implemented (strictly hides enemies in team matches) | `src/components/SpectatorOverlay.tsx`, `src/game/engine.ts` | Implemented |
| 59–69 | Match Results, MVP, Timeline, Career, Rank, Leaderboard | `valorant-mvp/`, `valorant-summary/`, `valorant-timeline/`, `valorant-performance/`, `valorant-match-history/`, `valorant-progression/` | HTML verified / video unplayed | Dedicated MVP hero screen, Summary/Scoreboard/Timeline/Performance tabs, RR Rank Up/Down animation, Match History, Profile, Local/Server Leaderboard | Implemented (`MatchResultOverlay.tsx`, `CareerView.tsx`) | `src/components/MatchResultOverlay.tsx`, `src/components/CareerView.tsx`, `src/game/progressionStore.ts` | Implemented |
| 70–82 | Agents, Contracts, Collection, Chromas, Cards, Titles, Sprays, Buddies | `valorant-agents/`, `valorant-arsenal/`, `valorant-skins/`, `valorant-player-cards/`, `valorant-sprays/`, `valorant-buddies/`, `valorant-recruit-agent/`, `valorant-breach-contract/` | HTML verified / video unplayed | 3D weapon preview + Color Variants (Chromas reflected in-game), Player Cards, Titles, Sprays, Gun Buddies, Agent Contract tiers | Implemented (`CollectionView.tsx`, `weaponSkinsData.ts`) | `src/components/CollectionView.tsx`, `src/game/weaponSkinsData.ts`, `src/game/progressionStore.ts`, `src/components/MenuOverlay.tsx` | Implemented |
| 83–94 | Store, Featured Bundle, Daily Offers, Night Market, Purchase Confirm, Battle Pass, Missions, XP/Level | `valorant-store/`, `valorant-confirm-purchase/`, `valorant-buy-finisher/`, `valorant-buy-radianite/`, `valorant-ignition-act-1/`, `valorant-earned-rewards/`, `valorant-contract-tier/`, `valorant-play-to-unlock-free-agents/` | HTML verified / video unplayed | Featured Bundle showcase, 4 rotating Daily Offers, 6-card flip Night Market, safe virtual currency Purchase Confirm modal, Battle Pass track, Daily/Weekly Missions, XP/Level | Implemented (`StoreView.tsx`, `BattlePassView.tsx`) | `src/components/StoreView.tsx`, `src/components/BattlePassView.tsx`, `src/game/progressionStore.ts` | Implemented |
| 95–100 | Practice Range & Shooting Test Results | `valorant-select-practice-mode/` | HTML verified / video unplayed | Practice mode cards, live bot/ammo/difficulty drawer, accuracy/HS/reaction ms, post-test results modal | Implemented (`PracticeHud.tsx`) | `src/components/PracticeHud.tsx` | Implemented |
| 101–120 | Settings (General, Sensitivity, Keybinds, Crosshair, Video/FPS/Scale, Perf Stats, Audio, Voice UI, Minimap, HUD, Accessibility) & System (ESC, Surrender, Report, Reconnect, Error) | `valorant-aim-sensitivity/`, `valorant-crosshair/`, `valorant-video/`, `valorant-sounds/`, `valorant-movement/`, `valorant-report/` | HTML verified / video unplayed | Full tabbed settings (incl. Minimap/HUD/Voice UI/FPS cap/Resolution scale), real-only Perf stats, ESC Surrender Vote, Player Report modal, Reconnect/Error dialogs | Implemented (`SettingsModal.tsx`, `App.tsx`) | `src/components/SettingsModal.tsx`, `src/App.tsx`, `src/components/Minimap.tsx`, `src/game/types.ts` | Implemented |

## 3. Phase 2 Pre-Match Overhaul Summary (2026-11-25)

- **Backup Checkpoint**: Saved pre-edit snapshots of all 9 modified pre-match files under `.phase2-backup/`.
- **Unified Design System & Component Library**:
  - `src/index.css`: Added Phase 2 design tokens (`--rp-team-atk`, `--rp-team-def`, `--rp-ally`, `--rp-enemy`, panels/borders), custom scrollbar styling, accessible `focus-visible` outlines, `.rp-cta-mint`, `.rp-tactical-grid`, compositor-only drawer/countdown animations, and `prefers-reduced-motion` support.
  - `src/components/ui/RpUi.tsx`: Shared tactical UI primitives (`RpButton`, `RpTabs`, `RpProgressBar`, `RpLoadingSpinner`, `RpErrorBanner`, `RpToast`, `RpTooltip`, `RpDropdown`, `RpModal`, `RpConfirmDialog`, `RpPlayerCard`, `RpCharacterCard`) with Web Audio hover/confirm/back SFX (`src/game/audio.ts`).
- **Pre-Match Screen Flow State Machine**:
  - `src/game/screenFlow.ts`: Deterministic `BOOT -> HOME -> LOBBY -> MATCHMAKING -> MATCH_FOUND -> AGENT_SELECT -> LOADING -> MATCH_INTRO -> GAMEPLAY` resolver (`resolvePreMatchScreenState`, `isPreMatchOccluded`) wired into `src/App.tsx`.
- **Upgraded Pre-Match Screens**:
  - `BootSplashOverlay.tsx` (real startup promises, version `2.0.0`, honest online connection status)
  - `HomeHubView.tsx` (dedicated commercial PC tactical FPS Home hub with full navigation, news hero, profile/rank/BP card & missions)
  - `MenuOverlay.tsx` (6-mode selector including real 13-win Unrated vs 5-win Swiftplay, inline map preview bar, Attack/Defense/Random, 5 vertical `RpPlayerCard` party slots, Ready toggle)
  - `MatchmakingQueueModal.tsx` (floating `MM:SS` queue panel, player count `found/needed`, error/retry, cancel, and explicit `BOTで埋める` button)
  - `MatchFoundOverlay.tsx` (5 -> 0 countdown with chime SFX, mode/map readout, and strict duplicate-trigger lock)
  - `AgentSelectOverlay.tsx` (Top bar, Left 5-member roster + enemy readiness, Center `ResizeObserver`-locked 3D preview with damped rotation & error retry, Right real passive+4 skills panel, Bottom role filter + `RpCharacterCard` grid + Lock-In CTA; preserves same-team duplicate prevention and deferred bot picks)
  - `MatchIntroOverlay.tsx` (unified full-bleed Map Loading & 5v5 Attacking vs Defending VS screen with real `.glb` + `prewarmAgentAssets` progress, cancel & skip controls)
  - `LobbyOverlay.tsx` & `SocialPanel.tsx` (custom match rule controls with explicit online-sync vs host-only distinction; right-side slide-out friends drawer with honest backend status)
- **Verification Scope & Limitations (Explicit)**:
  - **Verified**: TypeScript static check (`lint_applet`), Vite production build (`compile_applet`), and live HTTP 200 delivery on port 3000.
  - **Unverified (Environment Limitation)**: Live multi-client WebRTC/Supabase online playtesting, frame-by-frame visual inspection of reference site MP4 videos, and automated multi-resolution headless browser screenshots require interactive browser verification.

## 4. Phase 3 Gameplay HUD, Combat Feedback, Buy Menu, Spectator & Replay Overhaul Summary (2026-11-25)

- **Backup Checkpoint**: Saved pre-edit snapshots of all 10 gameplay/HUD files under `.phase3-backup/`.
- **Core Engine, Telemetry & Replay (`src/game/engine.ts`, `src/game/types.ts`, `src/game/audio.ts`, `src/game/replayRecorder.ts`)**:
  - Unified UI input lock (`setUiInputBlocked`) wired in `src/App.tsx`; clean input/reload reset on death.
  - Real `hitZone` (`head/body/leg`) propagation into Combat Report, real directional damage indicators, low-HP pulse warning, empty-mag dry-fire click & reload prompt, real 7s assist attribution, real `damageDealt` & `ultPoints` (no fake bot ping or modulo ult points), and real 3D dropped weapon pickups (`[F]`).
  - Unique `eventId`-keyed event banners + Web Audio fanfares for First Blood, Multi-Kill (2K–5K ACE), Clutch (`1vN`), Flawless, Match Point, Overtime, Side Swap, Buy Phase, Round Start, and Match End.
  - Strict ally-only spectator security for dead players (`pov | third` only, zero enemy leaks) vs full Custom Observer mode (dual rosters, `pov | third | free | siteA | mid | siteB | siteC`, WASD+Space+Ctrl free-cam, X-ray toggle, and real 10Hz 3D Round Replay via `RoundReplayRecorder`).
- **HUD & Overlays (`HudOverlay.tsx`, `BuyMenu.tsx`, `Minimap.tsx`, `SpectatorOverlay.tsx`, `MatchResultOverlay.tsx`, `index.css`)**:
  - Zero `backdrop-filter` over live WebGL canvas; translucent non-blackout smoke haze.
  - Buy Menu real `{ ok, reason }` error/success reporting, next-round Win/Loss credits, and full weapon spec inspector (Fire Mode, Fire Rate, Run Speed, Equip/Reload Time, Magazine, Wall Pen, Damage Matrix).
  - Minimap codename/callout header, ally agent badges, and active ability zone rings (unspotted enemies strictly hidden).
  - TAB Scoreboard with real ACS & honest `BOT` / live `ms` / `—` ping; Match Result skippable `VICTORY/DEFEAT` reveal curtain.
- **Verification Scope & Limitations (Phase 3)**:
  - **Verified**: TypeScript (`lint_applet`), Vite production bundle (`compile_applet`), and live dev server HTTP 200 on port 3000.
  - **Unverified (Environment Limitation)**: Interactive browser gameplay/FPS profiling, multi-client PeerJS/Supabase playtests, and visual layout screenshots across desktop viewports.

## 5. Phase 4 Post-Match Results, Career, Agents, Collection, Store & Progression Overhaul Summary (2026-11-26)

- **Backup Checkpoint**: Saved pre-edit snapshots of all Phase 4 target files under `.phase4-backup/`.
- **Post-Match Screen Sequence & Stored Match Viewer (`src/components/MatchResultOverlay.tsx`, `src/game/engine.ts`, `src/game/types.ts`)**:
  - Implemented stepped flow: `MATCH_END -> VICTORY/DEFEAT Curtain -> MVP (3D Showcase) -> MATCH_SUMMARY -> SCOREBOARD -> TIMELINE -> PERFORMANCE -> PROGRESSION -> LOBBY` with `次へ / 前のタブへ戻る / ロビーへ戻る` navigation and direct tab switching across 6 tabs (`mvp`, `summary`, `scoreboard`, `timeline`, `performance`, `progression`).
  - **MVP 3D Screen**: Interactive `ModelPreview3D` of the Match MVP agent, distinction between **MATCH MVP** and **TEAM MVP**, and real ACS / K/D/A / Total Damage / HS% / Final Score cards.
  - **Match Summary**: Win/Loss, final score, map, mode, timestamp, duration, agent, K/D/A, ACS, K/D ratio, Total Damage, HS%, Accuracy%, First Kills (`firstKills`), First Deaths (`firstDeaths`), Spike Plants (`spikePlants`), Spike Defuses (`spikeDefuses`), Multi-Kills (2K–5K ACE), and Clutches (`1vN`).
  - **Sortable Final Scoreboard**: Dual-team 5v5 tables sortable by `ACS`, `K`, `D`, `A`, `K/D`, `DMG`, `FK`, `PLNT`, `DEF`, highlighting local player, Match MVP, and Team MVP.
  - **Interactive Round Timeline**: Clickable round nodes inspecting round number, winning team, win reason (`elimination / spike_detonation / spike_defuse / time_expired`), player side (`ATK/DEF`), running score, player K/D/DMG, Spike Plant/Defuse, ACE/CLUTCH/FLAWLESS badges, and chronological round kill/plant/defuse event log.
  - **Performance Analytics**: Real Hit Zone Distribution silhouette (`HEAD / BODY / LEG` percentages and hit counts), Weapon Breakdown, Ability Usage counts (`[C]/[Q]/[E]/[X]`), and Combat Opponents Matrix (`Kills vs Deaths` and `Damage Dealt vs Damage Taken`).
- **Career, Versioned Match Storage, Rank & Leaderboard (`src/game/careerStore.ts`, `src/components/CareerView.tsx`)**:
  - Upgraded persistence to `CAREER_SCHEMA_VERSION = 2` (`IndexedDB` + `localStorage` fallback + `/api/career/:id` sync) with full v1 backward compatibility, corrupt JSON recovery, and duplicate `matchId` save guard.
  - Career Overview & Match History filters by **Game Mode**, **Map**, **Agent**, **Result**, and **Period** (`ALL / 7D / 30D`), plus **"試合詳細を開く →"** modal launching `MatchResultOverlay` in stored-match review mode (`storedMatch`).
  - **Rank & Leaderboard**: Displays Current Rank, Peak Rank (`peakRr`), RR progress bar, Season Wins/Matches, and explicit **LOCAL PROVISIONAL RR** vs **SERVER SYNCED** badges. Leaderboard strictly displays real recorded data without fabricated bot players.
- **Agents, Contracts, Weapon Collection, Customization, Store & Battle Pass (`src/components/MenuOverlay.tsx`, `src/components/CollectionView.tsx`, `src/components/StoreView.tsx`, `src/components/BattlePassView.tsx`, `src/game/progressionStore.ts`)**:
  - **Agents & Contracts**: All 30+ agents with role + `★ お気に入り` filter, 10-Tier Agent Contract milestones (`AGENT_CONTRACT_TIERS`), contract activation, 3D model preview, and 4 abilities with credit cost (`getAbilityCreditCost`), max charges, and cooldown/recharge info.
  - **Collection & Customization**: All 19 weapons with owned skin count (`owned/9`), 3D viewer, 5 chromas, equip/unequip (revert to `standard` S0), interactive **射撃音 / リロード音 / キルバナー音 / INSPECT 3D** preview buttons, Favorites (`★`) for Skins/Cards/Titles/Sprays/Buddies, and Live Profile Banner preview.
  - **Store, Night Market & Battle Pass**: Featured Bundle 3D showcase, 4 Daily Offers + 6 flip-to-reveal Night Market cards with **3D Item Inspector Modal (`3D検閲`)**, validity date (`nightMarketExpiresAt`), Purchase Confirmation Modal, transactional **Purchase History (`購入履歴`)** ledger with rollback on save failure, 10-Tier Battle Pass with interactive Tier Spotlight, and Daily/Weekly Missions.
- **Verification Scope & Limitations (Phase 4)**:
  - **Verified**: TypeScript static check (`lint_applet`), Vite production build (`compile_applet`), and live HTTP 200 delivery on port 3000.
  - **Unverified (Environment Limitation)**: Interactive desktop browser visual screenshots across 1920x1080/1280x720 viewports and multi-client online playtesting.

## 6. Phase 6 Full-Screen Re-Audit, Visual Honesty & Bug Fixes (2026-11-26)

- **Reference Re-Crawl Verification (`interfaceingame.com/games/valorant/`)**:
  - Re-confirmed paginated HTML across pages 1–3 (65 unique screenshot pages across all 16 categories: `Character`, `Game over`, `In game`, `Inventory`, `Level selection`, `Loading`, `Lobby`, `Map`, `Menu`, `Overlay`, `Progress`, `Quest`, `Scoreboard`, `Settings`, `Stats`, `Store`; page 4+ empty).
  - Media distribution verified via HTML inspection: 59 entries embed 11 images / 2 videos; 6 entries (`valorant-victory-2`, `valorant-ability`, `valorant-progression-2`, `valorant-defeat-2`, `valorant-headshot-2`, `valorant-won-2`) embed 4 images / 7 videos.
  - **Strict Visual & Video Honesty**: Frame-by-frame MP4 playback and headless Chromium screenshot comparison across viewports remain **`BLOCKED`** in this Linux CLI container (no browser binary, display server, or video decoder). Only HTML structure, CSS layout geometry, React JSX hierarchy, TypeScript builds, and backend APIs were verified here.
- **UI Bugs Fixed During Phase 6 Audit**:
  1. **`PracticeHud.tsx` F2 Control Drawer Interactivity & Minimap Overlap (P1 -> FIXED)**: Added missing `pointer-events-auto` (required inside `HudOverlay`'s `pointer-events-none` root), moved drawer below Minimap (`left-4 top-[256px] max-h-[calc(100vh-17rem)]`) matching `SpectatorOverlay.tsx`, and removed `backdrop-blur-md` over live WebGL.
  2. **Consistent Fallback-Safe Agent Portraits (`OfficialAgentImg`) (P2 -> FIXED)**: Replaced raw `<img src={ag.iconUrl}>` tags in `HudOverlay.tsx` (Combat Report), `SpectatorOverlay.tsx` (roster & target telemetry), and `AgentSelectOverlay.tsx` (team roster slots) with `<OfficialAgentImg>`.
  3. **Bot Difficulty Consistency Across Pre-Match UI (P1 -> FIXED)**: Exposed `'radiant'` in `CustomMatchView.tsx` and `LobbyOverlay.tsx` alongside `SettingsModal.tsx` and `PracticeHud.tsx`.




