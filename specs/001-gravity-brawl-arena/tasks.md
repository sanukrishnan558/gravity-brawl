---
description: "Implementation task breakdown for Gravity Brawl"
---

# Tasks: Gravity Brawl — 8-Player 2D Multiplayer Arena Brawler

**Input**: Design documents from `specs/001-gravity-brawl-arena/`
**Prerequisites**: [plan.md](file:///C:/Users/seq_sanu/Projects/gravity-brawl/specs/001-gravity-brawl-arena/plan.md), [spec.md](file:///C:/Users/seq_sanu/Projects/gravity-brawl/specs/001-gravity-brawl-arena/spec.md), [data-model.md](file:///C:/Users/seq_sanu/Projects/gravity-brawl/specs/001-gravity-brawl-arena/data-model.md), [research.md](file:///C:/Users/seq_sanu/Projects/gravity-brawl/specs/001-gravity-brawl-arena/research.md), [ws-protocol.md](file:///C:/Users/seq_sanu/Projects/gravity-brawl/specs/001-gravity-brawl-arena/contracts/ws-protocol.md), [http-api.md](file:///C:/Users/seq_sanu/Projects/gravity-brawl/specs/001-gravity-brawl-arena/contracts/http-api.md), [quickstart.md](file:///C:/Users/seq_sanu/Projects/gravity-brawl/specs/001-gravity-brawl-arena/quickstart.md)

**Organization**: Tasks follow strict dependency order (`Shared Contracts -> Deterministic Game-Core -> Authoritative Server -> Web Client & Phaser -> End-to-End Verification`) grouped by prioritized User Story (`US1`–`US5`) so each story forms an independently testable vertical increment.

## Format: `[ID] [P?] [Story?] Description with file path`

- **[P]**: Can run in parallel (different files, no unresolved dependencies)
- **[Story]**: Maps task to User Story (`[US1]`–`[US5]`) from [spec.md](file:///C:/Users/seq_sanu/Projects/gravity-brawl/specs/001-gravity-brawl-arena/spec.md); omitted in Setup, Foundational, and Final Verification phases.

---

## Phase 1: Setup (Workspace & Tooling Initialization)

**Goal**: Initialize the 4-workspace npm monorepo (`packages/shared`, `packages/game-core`, `apps/game-server`, `apps/web`) with strict TypeScript, linting, Vitest, and Playwright scaffolding.
**Verification Command**: `npm run typecheck && npm run lint`

- [X] T001 Create root npm workspaces manifest and workspace scripts (`dev`, `build`, `lint`, `typecheck`, `test:unit`, `test:integration`, `test:e2e`) in `package.json` (AC: `npm install` resolves all 4 workspaces cleanly).
- [X] T002 Create shared strict TypeScript configuration (`strict: true`, `noImplicitAny: true`, `strictNullChecks: true`, project references) in `tsconfig.base.json` (depends on T001; AC: base compiler options enforced across all workspaces).
- [X] T003 [P] Configure root ESLint rules (including server/client import boundary guards preventing `web` from importing `game-server` and `game-server` from importing Phaser/DOM) in `eslint.config.mjs` (depends on T001; verify: `npm run lint`; AC: boundary violations fail lint).
- [X] T004 [P] Scaffold `packages/shared` package manifest and TypeScript config in `packages/shared/package.json` and `packages/shared/tsconfig.json` (depends on T002).
- [X] T005 [P] Scaffold `packages/game-core` package manifest and TypeScript config referencing `packages/shared` in `packages/game-core/package.json` and `packages/game-core/tsconfig.json` (depends on T002).
- [X] T006 [P] Scaffold `apps/game-server` package manifest, TypeScript config referencing `packages/shared` and `packages/game-core`, and Vitest config in `apps/game-server/package.json`, `apps/game-server/tsconfig.json`, and `apps/game-server/vitest.config.ts` (depends on T002).
- [X] T007 [P] Scaffold `apps/web` Next.js App Router, Tailwind CSS, TypeScript config referencing `packages/shared`, and Playwright config in `apps/web/package.json`, `apps/web/tsconfig.json`, `apps/web/tailwind.config.ts`, and `apps/web/playwright.config.ts` (depends on T002).

---

## Phase 2: Foundational (Shared Contracts, Zod Schemas & Server/Client Base)

**Goal**: Deliver the canonical `packages/shared` contracts, Zod validators, configurable gameplay defaults, unit tests, and minimal server/client bootstrap skeletons blocking all user stories.
**⚠️ CRITICAL**: No user story implementation begins until Phase 2 passes `npm run typecheck && npm run test:unit`.
**Verification Command**: `npm run typecheck && npm run test:unit`

- [X] T008 Define canonical shared domain types (`RoomPhase`, `GravityDirection`, `ActionInput`, `CombatantSnapshot`, `PlayerSlotSnapshot` excluding server-only auth fields, `SpectatorInfo`, `GameConfig`, discrete events) matching `data-model.md` (`RoomState.roomId`, `RoomState.phase`, `RoomState.visibility`, `RoomState.roomCode`, `RoomState.hostSlot`, `RoomState.roundNumber`, `RoomState.phaseTimerTicks`, `RoomState.matchTargetWins`, `RoomState.winnerSlot`, `RoomState.serverTick`, `RoomState.gravity`, `RoomState.slots`, `RoomState.combatants`, `RoomState.spectators`, `GravityState.direction`, `GravityState.nextDirection`, `GravityState.phaseElapsedTicks`, `GravityState.warningActive`, `PlayerSlot.slotIndex`, `PlayerSlot.participantType`, `PlayerSlot.displayName`, `PlayerSlot.colorIndex`, `PlayerSlot.isHost`, `PlayerSlot.roundWins`, `PlayerSlot.eliminations`, `PlayerSlot.connectionStatus`, `PlayerSlot.graceRemainingTicks`, `PlayerSlot.spectatingActiveRound`, `ActionInput.seq`) in `packages/shared/src/types/game.ts` (depends on T004; AC: all shared types compile cleanly under `strict: true` and expose zero server-only reconnect secrets).
- [X] T009 [P] Define configurable `DEFAULT_GAME_CONFIG` (fixed `60 Hz` tick, `900`-tick `15.0 s` gravity phase, `120`-tick `2.0 s` warning, `300`-tick `5.0 s` shove attribution, `600`-tick `10.0 s` grace & public rematch timers, `matchTargetWins = 3`, plus proposed tunable arena/movement/dash/shove defaults) and 8-color sci-fi/cartoon palette in `packages/shared/src/config/gameConfig.ts` (depends on T008; AC: config exports typed constants without hardcoding immutable physics as spec requirements).
- [X] T010 [P] Implement room code generator/normalizer (`ABCDEFGHJKLMNPQRSTUVWXYZ23456789`), display name sanitizer (`2..16` chars, `Pilot-XXXX` fallback, markup/control stripping), and vector clamp/normalize helpers matching `data-model.md` (`PlayerSlot.displayName`, `ActionInput.moveX`, `ActionInput.moveY`, `ActionInput.aimX`, `ActionInput.aimY`) in `packages/shared/src/utils/validation.ts` (depends on T008).
- [X] T011 Implement Zod runtime validation schemas for HTTP requests, `JoinRoomOptionsSchema` (`mode: 'public' | 'private_create' | 'private_join' | 'reconnect'`, `reconnectToken`), `PlayerInputSchema` (`data-model.md` `ActionInput.moveX`, `ActionInput.moveY`, `ActionInput.aimX`, `ActionInput.aimY`, `ActionInput.dash`, `ActionInput.shove`), and room control messages (`host_start_match`, `matchmaking_start_with_bots`, `rematch_vote`, `leave_room`) matching [ws-protocol.md](file:///C:/Users/seq_sanu/Projects/gravity-brawl/specs/001-gravity-brawl-arena/contracts/ws-protocol.md) and [http-api.md](file:///C:/Users/seq_sanu/Projects/gravity-brawl/specs/001-gravity-brawl-arena/contracts/http-api.md) in `packages/shared/src/schemas/messages.ts` and barrel export in `packages/shared/src/index.ts` (depends on T008, T010).
- [X] T012 [P] Write Vitest unit tests for Zod schemas (finite number checks, `NaN`/`Infinity` rejection, vector clamping, `displayName` sanitization, 4-char unambiguous code regex, `reconnectToken` format) in `packages/shared/tests/schemas.test.ts` (depends on T009, T011; verify: `npm --workspace=@gravity-brawl/shared run test`).
- [X] T013 [P] Implement structured `pino` logger with mandatory redaction of `reconnectToken` and `reconnectTokenHash` plus rolling tick-duration metrics helper in `apps/game-server/src/observability/logger.ts` (depends on T006; AC: serialized logs never emit secret token fields).
- [X] T014 [P] Create HTTP + Colyseus server bootstrap (`GET /health`, CORS restricted to `CLIENT_ORIGIN`, graceful shutdown) in `apps/game-server/src/index.ts` (depends on T006, T011, T013; AC: `/health` returns `200 OK` with active room/human counts).
- [X] T015 [P] Create base Next.js App Router layout, Tailwind sci-fi/cartoon theme tokens (`>= 4.5:1` contrast pairs), and root state provider in `apps/web/src/app/layout.tsx`, `apps/web/src/app/globals.css`, and `apps/web/src/app/page.tsx` (depends on T007, T011).

**Checkpoint**: Foundation ready — `packages/shared` unit tests, `apps/game-server` skeleton, and `apps/web` shell compile cleanly under strict TypeScript.

---

## Phase 3: User Story 1 - Core 8-Player Arena Combat & 15-Second Gravity Shifts (Priority: P1) 🎯 MVP

**Goal**: Deliver the authoritative 60 Hz deterministic simulation (`packages/game-core`), Colyseus room combat loop (`apps/game-server`), and 60 FPS interpolated Phaser 3 arena (`apps/web`) supporting 8 combatants, 15-second gravity shifts with 2-second warnings, movement/dash/shove/collisions/eliminations, draws, and first-to-3-round-wins matches.
**Independent Test**: Run `packages/game-core` deterministic 8-bot simulation + `apps/game-server` 8-combatant soak test to 3 round wins, and play a live 1-human + 7-bot match in Phaser 3.
**Verification Command**: `npm --workspace=@gravity-brawl/game-core run test && npm --workspace=@gravity-brawl/game-server run test`

### Deterministic Game-Core & Unit Tests (`packages/game-core`)

- [X] T016 [P] [US1] Implement seeded Mulberry32 PRNG and canonical `CombatantState` / `MatchSimulationState` factory initializing 8 safe circular spawn slots matching `data-model.md` (`CombatantState.slotIndex`, `CombatantState.alive`, `CombatantState.x`, `CombatantState.y`, `CombatantState.vx`, `CombatantState.vy`, `CombatantState.aimX`, `CombatantState.aimY`) in `packages/game-core/src/engine/state.ts` (depends on T008, T009).
- [X] T017 [P] [US1] Implement 15-second gravity phase state machine (Phase 1 starts `down` at round start tick `0`, `warningActive = true` for `phaseElapsedTicks >= 780`, clockwise shift `down -> left -> up -> right -> down` at tick `900`, zero position mutation) matching `data-model.md` (`GravityState.direction`, `GravityState.nextDirection`, `GravityState.phaseElapsedTicks`, `GravityState.warningActive`) in `packages/game-core/src/gravity/gravitySystem.ts` (depends on T016).
- [X] T018 [P] [US1] Write Vitest unit tests verifying gravity starts at round begin, `2.0 s` warning spans ticks `780..899`, clockwise transitions fire on exact tick `900` boundaries, and positions never teleport in `packages/game-core/tests/gravity.test.ts` (depends on T017; verify: `npm --workspace=@gravity-brawl/game-core run test`).
- [X] T019 [US1] Implement sub-stepped movement integration, gravity acceleration, linear damping, dash activation/cooldowns, shove cone hit detection with `shoveHitMask` single-hit guarantee, circle-vs-circle collisions in canonical `0..7` slot order, and radial arena boundary elimination with `300`-tick shove attribution matching `data-model.md` (`CombatantState.dashActiveTicks`, `CombatantState.dashCooldownTicks`, `CombatantState.shoveActiveTicks`, `CombatantState.shoveCooldownTicks`, `CombatantState.shoveHitMask`, `CombatantState.lastShoverSlot`, `CombatantState.lastShoveTick`) in `packages/game-core/src/physics/combatPhysics.ts` (depends on T016, T017).
- [X] T020 [P] [US1] Write Vitest unit tests for movement, dash duration/cooldown, shove arc/impulse/single-hit mask, anti-tunneling sub-steps at max dash speed, and `5.0 s` last-shover elimination attribution in `packages/game-core/tests/combatPhysics.test.ts` (depends on T019; verify: `npm --workspace=@gravity-brawl/game-core run test`).
- [X] T021 [US1] Implement round end evaluation (sole survivor awards `+1` `roundWins` to surviving `PlayerSlot`, simultaneous `0`-survivor elimination on the same tick resolves as a `0`-point draw for all slots, first slot to `roundWins >= 3` wins match immediately) matching `data-model.md` (`RoomState.roundNumber`, `RoomState.matchTargetWins`, `RoomState.winnerSlot`, `PlayerSlot.roundWins`, `PlayerSlot.eliminations`) and `stepSimulation` coordinator in `packages/game-core/src/rules/matchRules.ts` and `packages/game-core/src/engine/stepSimulation.ts` (depends on T017, T019).
- [X] T022 [P] [US1] Write Vitest unit tests for round progression, **simultaneous final elimination draw awarding `0` wins to all slots**, first-player-to-reach-3-round-wins termination, and `<= 1e-6` deterministic replay across identical seeds/inputs in `packages/game-core/tests/matchRules.test.ts` (depends on T021; verify: `npm --workspace=@gravity-brawl/game-core run test`).
- [X] T023 [US1] Implement AI bot decision module `decideBotAction` consuming only public combatant/gravity snapshot views and returning normalized `ActionInput` (edge avoidance toward active & warned gravity, target pursuit, dash recovery, directional shove) in `packages/game-core/src/bot/botAi.ts` and export public package API in `packages/game-core/src/index.ts` (depends on T021).
- [X] T024 [P] [US1] Write Vitest unit tests verifying AI bot `ActionInput` parity (identical speed/cooldown constraints, zero hidden state access) and an automated deterministic **8-bot full-match simulation** running to 3 round wins in `packages/game-core/tests/botSimulation.test.ts` (depends on T023; verify: `npm --workspace=@gravity-brawl/game-core run test`).

### Authoritative Server Core Loop & Tests (`apps/game-server`)

- [X] T025 [US1] Define `@colyseus/schema` synchronized state classes (`GravitySchema`, `PlayerSlotSchema` including `slotIndex`, `participantType`, `displayName`, `colorIndex`, `isHost`, `roundWins`, `eliminations`, `connectionStatus`, `graceRemainingTicks`, `spectatingActiveRound`; `CombatantSchema`; `SpectatorSchema`; `GravityBrawlSchema` including `roomId`, `visibility`, `roomCode`, `phase`, `hostSlot`, `roundNumber`, `phaseTimerTicks`, `matchTargetWins`, `winnerSlot`, `serverTick`, `gravity`, `slots`, `combatants`, `spectators`) plus server-only `ServerSlotAuthRecord` (`PlayerSlot.reconnectTokenHash`, `PlayerSlot.reservedHumanSessionId`) strictly excluded from Schema sync per `data-model.md` in `apps/game-server/src/rooms/SchemaState.ts` (depends on T008, T014; AC: synchronized schema never serializes `reconnectTokenHash` or `reservedHumanSessionId`).
- [X] T026 [US1] Implement core `GravityBrawlRoom` (`60 Hz` fixed-tick clamped accumulator, `15 Hz` bot updates via `decideBotAction`, `20 Hz` schema delta broadcast, `player_input` Zod validation + finite/vector clamping + `65 msgs/s` per-client rate limiter, `combat_event`/`gravity_warning`/`round_ended`/`match_ended` broadcasts, `round_results` -> `countdown` transitions) in `apps/game-server/src/rooms/GravityBrawlRoom.ts` (depends on T011, T013, T023, T025).
- [X] T027 [P] [US1] Write Vitest + Colyseus server integration tests for core room lifecycle (`waiting -> countdown -> playing -> round_results -> match_results`), **simultaneous final elimination draw (`0` round wins to all slots)**, input validation/rate-limit security (`NaN`, malformed payloads, out-of-phase/eliminated drops, `65/s` flood cap), and an **8-combatant live server simulation** verifying `< 16.67 ms` p99 tick CPU in `apps/game-server/tests/combatRoom.integration.test.ts` (depends on T026; verify: `npm --workspace=@gravity-brawl/game-server run test`).

### Phaser 3 Arena Renderer & Client Input (`apps/web`)

- [X] T028 [P] [US1] Implement `75 ms` snapshot interpolation buffer (`SnapshotInterpolator`) smoothing combatant positions and aim angles between `20 Hz` server snapshots in `apps/web/src/game/SnapshotInterpolator.ts` (depends on T008, T015).
- [X] T029 [P] [US1] Implement client Colyseus room connection service and `ActionInput` dispatcher (keyboard WASD/Arrows + mouse aim/Space/Shift/Click capture) in `apps/web/src/network/gameClient.ts` (depends on T011, T015).
- [X] T030 [US1] Implement Phaser 3 Arena Scene (floating circular sci-fi/cartoon arena, 8 distinct animated characters, dash trails, shove shockwaves, out-of-bounds elimination bursts, 2s gravity shift edge/arrow telegraph) and `dynamic(..., { ssr: false })` wrapper wired to authoritative server snapshots in `apps/web/src/game/ArenaScene.ts` and `apps/web/src/game/PhaserArena.tsx` (depends on T027, T028, T029; verify: `npm --workspace=@gravity-brawl/web run typecheck && npm --workspace=@gravity-brawl/web run lint`; AC: live server integration verified without SSR import errors).

**Checkpoint**: User Story 1 complete — `packages/game-core`, `apps/game-server` core combat + 8-combatant simulation, and Phaser 3 arena work end-to-end.

---

## Phase 4: User Story 2 - Main Menu, Player Identity & Solo-Capable Public Matchmaking (Priority: P1)

**Goal**: Enable visitors to enter/persist a sanitized display name (`2–16` chars), enter Public Matchmaking, pair `1–8` humans, trigger immediate solo `Start with Bots` or auto-backfill after `10 s` before Round 1 starts.
**Independent Test**: Open a browser, set a display name, launch Quick Play solo (verifying 7 bots backfill before Round 1), and launch two browsers into the same public room.
**Verification Command**: `npm --workspace=@gravity-brawl/game-server run test`

- [X] T031 [US2] Implement `RoomRegistry` for public waiting-room lookup (`humanCount < 8`), `matchMaker.reserveSeatFor` atomic capacity checks (`<= 8`), and per-IP HTTP rate limiting in `apps/game-server/src/rooms/RoomRegistry.ts` (depends on T014, T026).
- [X] T032 [US2] Implement `POST /api/matchmaking/public` endpoint matching [http-api.md](file:///C:/Users/seq_sanu/Projects/gravity-brawl/specs/001-gravity-brawl-arena/contracts/http-api.md) and public queue `10 s` auto-backfill / `matchmaking_start_with_bots` handler (pre-round bot fill only) in `apps/game-server/src/http/matchmakingRoutes.ts` and `apps/game-server/src/rooms/GravityBrawlRoom.ts` (depends on T031).
- [X] T033 [P] [US2] Write Vitest + Colyseus integration tests for public matchmaking pairing (`1–8` humans), `10 s` queue backfill, immediate `matchmaking_start_with_bots`, `displayName` sanitization, and **concurrent public matchmaking joins (`Promise.all` > 8 simultaneous requests)** verifying atomic `reserveSeatFor` capacity (`<= 8` combatants including bots, no overbooking, overflow routed cleanly to a new room) in `apps/game-server/tests/matchmaking.integration.test.ts` (depends on T032; verify: `npm --workspace=@gravity-brawl/game-server run test`).
- [X] T034 [P] [US2] Implement HTTP matchmaking client and `localStorage` display-name persistence helper in `apps/web/src/network/matchmakingApi.ts` (depends on T010, T015).
- [X] T035 [US2] Build Main Menu and Player Identity screen (display name input with inline validation, **Quick Play**, **Create Private Room**, **Join Private Room**, **Settings** buttons, and public queue wait overlay with **Start with Bots**) in `apps/web/src/components/menu/MainMenu.tsx` and `apps/web/src/components/menu/NameInput.tsx` (depends on T029, T034).

**Checkpoint**: User Stories 1 & 2 deliver a full solo-playable public arena match from Main Menu through Round 1+.

---

## Phase 5: User Story 3 - Private Rooms with 4-Character Codes & Waiting Room Flow (Priority: P2)

**Goal**: Support creating private rooms with unique 4-character codes, joining via code with clear error states, viewing the waiting room roster, transferring host if host leaves waiting room, and starting matches with pre-round bot backfill.
**Independent Test**: Browser A creates a private room, Browser B joins via 4-char code (and tests invalid/full codes), host clicks Start Match, and 6 bots backfill before Round 1.
**Verification Command**: `npm --workspace=@gravity-brawl/game-server run test`

- [X] T036 [US3] Extend `RoomRegistry` with unique 4-character uppercase code generation (`data-model.md` `RoomState.roomCode`), collision retry, code lookup/cleanup on disposal, and `10/min` IP rate-limiting on code joins in `apps/game-server/src/rooms/RoomRegistry.ts` (depends on T010, T031).
- [X] T037 [US3] Implement `POST /api/rooms/private` and `POST /api/rooms/private/join` endpoints (`400 INVALID_ROOM_CODE`, `404 ROOM_NOT_FOUND`, `409 ROOM_FULL`, `409 MATCH_IN_PROGRESS`, `429 RATE_LIMITED`) plus `host_start_match` and waiting-room host transfer (`data-model.md` `RoomState.hostSlot`, `PlayerSlot.isHost`) in `apps/game-server/src/http/privateRoomRoutes.ts` and `apps/game-server/src/rooms/GravityBrawlRoom.ts` (depends on T036).
- [X] T038 [P] [US3] Write Vitest + Colyseus integration & security tests for private room creation, 4-char case-insensitive joining, invalid/full/in-progress rejections, brute-force rate limiting, waiting-room host transfer, pre-round bot fill, and **simultaneous private room joins (`Promise.all` racing for final slot(s))** verifying atomic seat reservation strictly caps rooms at `8` total combatants with `409 ROOM_FULL` for overflow in `apps/game-server/tests/privateRooms.integration.test.ts` (depends on T037; verify: `npm --workspace=@gravity-brawl/game-server run test`).
- [X] T039 [P] [US3] Build Create/Join Private Room modal/panel (4-char uppercase input normalization, inline error banner) in `apps/web/src/components/menu/PrivateRoomPanel.tsx` (depends on T034, T035).
- [X] T040 [US3] Build Waiting Room view (4-character room code display with one-click Copy, 8-slot Human/Bot roster with host badge, host-only **Start Match** button, **Leave Room** button) in `apps/web/src/components/lobby/WaitingRoom.tsx` (depends on T029, T039).

**Checkpoint**: Private rooms and Waiting Room flow work end-to-end alongside Public Matchmaking.

---

## Phase 6: User Story 4 - Gameplay HUD, Results, Rematch & Procedural Web Audio (Priority: P2)

**Goal**: Deliver the vibrant sci-fi/cartoon HUD, Round Results, Match Results, public/private Rematch flows (`10.0 s` public timer + early `Start with Bots` + private `match_results` host transfer), and lightweight procedural Web Audio SFX with Mute toggle.
**Independent Test**: Play a full match to 3 round wins, verify HUD telemetry and procedural audio/Mute toggle, inspect Round/Match Results, and verify Rematch resets scores cleanly.
**Verification Command**: `npm --workspace=@gravity-brawl/game-server run test`

- [ ] T041 [US4] Implement public `match_results` `10.0 s` rematch window (`rematch_vote` immediate start when all connected humans vote, Rematch-voter `matchmaking_start_with_bots` early start, `10.0 s` partial-vote start + bot backfill, `0`-vote disposal) and private `match_results` host transfer (to longest-connected human who voted Rematch, or closure if none voted Rematch) in `apps/game-server/src/rooms/GravityBrawlRoom.ts` (depends on T026, T037).
- [ ] T042 [P] [US4] Write Vitest + Colyseus integration tests for all public rematch voting outcomes (all-voted immediate, early `matchmaking_start_with_bots`, partial-vote `10 s` wait + bot fill, `0`-vote disposal) and private `match_results` host transfer vs. closure in `apps/game-server/tests/rematch.integration.test.ts` (depends on T041; verify: `npm --workspace=@gravity-brawl/game-server run test`).
- [ ] T043 [P] [US4] Implement procedural Web Audio API sound synthesizer (`ProceduralSfx`: gravity warning pulse, dash whoosh, shove impact) with autoplay unlock and persisted Mute state in `apps/web/src/audio/ProceduralSfx.ts` (depends on T015; AC: zero external audio files required).
- [ ] T044 [P] [US4] Build Gameplay HUD (8-player status list, remaining survivor count, directional gravity icon + `15.0 s` countdown, high-visibility `2.0 s` warning banner with upcoming direction arrow, round scores toward `3`, Dash/Shove cooldown gauges) in `apps/web/src/components/hud/GameplayHud.tsx` (depends on T029, T030).
- [ ] T045 [P] [US4] Build Round Results overlay and Match Results screen (champion spotlight, final standings, **Rematch** vote status, public **Start with Bots** button for Rematch voters, **Main Menu** button) in `apps/web/src/components/results/MatchOverlays.tsx` (depends on T029, T044).
- [ ] T046 [US4] Wire `ProceduralSfx` triggers to `gravity_warning` and `combat_event` messages and add Settings modal with **Mute Audio** toggle plus a keyboard, mouse, and touch **control guide** (`FR-002`) in `apps/web/src/components/menu/SettingsModal.tsx` and `apps/web/src/app/page.tsx` (depends on T043, T044, T045; AC: Settings exposes Mute Audio, Reduced Motion hook, and readable keyboard/mouse/touch bindings).

**Checkpoint**: Complete match loop, HUD, procedural SFX, and public/private Rematch flows are operational.

---

## Phase 7: User Story 5 - Disconnect/Reconnect Security, Slot Scoring, Disposal, Accessibility & Mobile (Priority: P3)

**Goal**: Implement CSPRNG `reconnectToken` issuance/SHA-256 validation/rotation/invalidation, explicit `leave_room` vs unexpected `10.0 s` disconnect grace, between-round bot replacement with slot-owned `roundWins`, spectator return, room disposal guards, keyboard/WCAG accessibility, Reduced Motion, and responsive mobile touch controls.
**Independent Test**: Verify disconnect/reconnect within and after `10 s`, replacement-bot slot scoring, secret redaction in logs/schema, room disposal guards, keyboard-only navigation, and `375x667` mobile touch play.
**Verification Command**: `npm --workspace=@gravity-brawl/game-server run test`

- [ ] T047 [US5] Implement CSPRNG 32-byte `reconnectToken` issuance (`session_assigned`), SHA-256 `reconnectTokenHash` storage, `crypto.timingSafeEqual` validation, immediate rotation on reconnect, permanent invalidation on `leave_room` or `closed`, and **rate limiting for repeated invalid reconnect-token attempts** (`429 RATE_LIMITED` after threshold per IP/room) (`data-model.md` `PlayerSlot.reconnectTokenHash`, `PlayerSlot.reservedHumanSessionId`) in `apps/game-server/src/rooms/ReconnectManager.ts` (depends on T013, T026).
- [ ] T048 [US5] Wire separate explicit `leave_room` vs unexpected disconnect (`10.0 s` / `600`-tick `data-model.md` `PlayerSlot.graceRemainingTicks` under normal physics, mid-round expiry elimination without mid-round bot, pre-round bot fill if expired before next round, slot-owned `PlayerSlot.roundWins` retention, `PlayerSlot.spectatingActiveRound` + `RoomState.spectators` rejoin) and explicit room disposal rules (**empty waiting room**: immediate disposal when `0` humans and `0` grace timers remain; **inactive waiting room**: `15`-minute idle TTL; **completed private room**: `120`-second inactivity TTL; **active room**: remains alive while any human is connected, spectating, or within `10 s` grace) in `apps/game-server/src/rooms/GravityBrawlRoom.ts` (depends on T041, T047).
- [ ] T049 [P] [US5] Write Vitest + Colyseus integration & security tests covering **repeated invalid reconnect-token attempts and rate-limit enforcement**, **valid-token recovery and immediate rotation**, **stale-token rejection and explicit-leave invalidation**, **log & schema secret redaction**, **explicit leave vs unexpected `10 s` grace**, **between-round replacement bot + spectator return**, **slot-owned `roundWins` retained across replacement**, and **exact room disposal timing/lifecycle conditions** (empty waiting immediate disposal, `15`-minute inactive waiting TTL, `120`-second completed private room TTL, active room preservation during connected/spectating/`10 s` grace) in `apps/game-server/tests/reconnectAndDisposal.integration.test.ts` (depends on T048; verify: `npm --workspace=@gravity-brawl/game-server run test`).
- [ ] T050 [P] [US5] Implement client `sessionStorage` reconnect token manager, automatic reconnect banner, and spectator status overlay (`spectatingActiveRound`) in `apps/web/src/network/gameClient.ts` and `apps/web/src/components/hud/SpectatorBanner.tsx` (depends on T029, T044).
- [ ] T051 [P] [US5] Implement responsive desktop/mobile HUD framing and virtual touch joystick + Dash/Shove action buttons for touch/narrow viewports in `apps/web/src/components/hud/TouchControls.tsx` and `apps/web/src/components/hud/GameplayHud.tsx` (depends on T044).
- [ ] T052 [US5] Implement semantic controls (`<button>`, `<label>`, ARIA attributes), accessible names, keyboard navigation focus rings, `>= 4.5:1` contrast verification, non-color-only gravity shift cues, and persisted **Reduced Motion** toggle suppressing Phaser screen shake/flash effects in `apps/web/src/components/menu/SettingsModal.tsx` and `apps/web/src/game/ArenaScene.ts` (depends on T030, T046).

**Checkpoint**: All 5 User Stories are complete, secure, accessible, responsive, and covered by unit + server integration tests.

---

## Phase 8: End-to-End Verification, Performance & Polish

**Goal**: Validate the complete system end-to-end with Playwright (desktop, mobile, accessibility, multiplayer), performance benchmarks against Constitution targets, security checks, and [quickstart.md](file:///C:/Users/seq_sanu/Projects/gravity-brawl/specs/001-gravity-brawl-arena/quickstart.md) verification.
**Verification Command**: `npm run typecheck && npm run lint && npm run test:unit && npm run test:integration && npm run test:e2e`

- [ ] T053 [P] Write Playwright desktop E2E tests (`1280x720`) covering Main Menu name entry, solo Quick Play with bot backfill, 2-browser Private Room create/join by 4-char code, Phaser canvas + HUD state visibility, Round/Match Results, Rematch, Mute toggle, and automated wall-clock timing assertions (`SC-001` solo match start `< 15 s`, `SC-002` private room join `< 3 s`, `SC-008` rematch start `< 10 s`) in `apps/web/tests/e2e/gameplay.spec.ts` (depends on T046, T050; verify: `npm run test:e2e`).
- [ ] T054 [P] Write Playwright mobile (`375x667`) and automated **WCAG 2.1 AA** accessibility E2E tests (via `@axe-core/playwright`) covering semantic controls, accessible names, keyboard-only navigation/focus states, `>= 4.5:1` contrast requirements, zero HUD clipping, touch control visibility, non-color-only gravity cues, and Reduced Motion toggle in `apps/web/tests/e2e/responsiveAndA11y.spec.ts` (depends on T051, T052; verify: `npm run test:e2e`).
- [ ] T055 [P] Write Playwright disconnect/reconnect E2E test verifying unexpected drop recovery, spectator notice when replacement bot is active, and explicit Leave Room returning cleanly to Main Menu in `apps/web/tests/e2e/reconnect.spec.ts` (depends on T048, T050; verify: `npm run test:e2e`).
- [ ] T056 [P] Run 8-combatant simulation and multi-room server performance & soak benchmark verifying server `60 Hz` tick CPU (`<= 8 ms` avg, `< 16.67 ms` p99) and `20 Hz` schema broadcast cadence across concurrent rooms in `apps/game-server/tests/performance.bench.test.ts` (depends on T027, T049; verify: `npm run test:integration`).
- [ ] T057 [P] Document local setup, environment variables, tunable defaults, and run commands in root `README.md` (depends on T014, T015, T046; AC: documented commands match root `package.json` scripts and `quickstart.md`).
- [ ] T058 [P] Write Playwright browser `60 FPS` performance test measuring client `requestAnimationFrame` cadence during active 8-combatant Phaser combat in `apps/web/tests/e2e/performance.spec.ts` (depends on T046, T052; verify: `npm run test:e2e`; AC: sustained rendering targets `60 FPS` on `1280x720` desktop).
- [ ] T059 Run full [quickstart.md](file:///C:/Users/seq_sanu/Projects/gravity-brawl/specs/001-gravity-brawl-arena/quickstart.md) validation suite across all layers (`npm run typecheck && npm run lint && npm run test:unit && npm run test:integration && npm run test:e2e`) (depends on T053, T054, T055, T056, T057, T058; AC: all unit, integration, security, soak, accessibility, and E2E gates pass with zero failures).

---

## Dependencies & Execution Order

### Layer & Phase Dependency Chain

```text
Phase 1: Setup (T001–T007)
   │
   ▼
Phase 2: Foundational — packages/shared + Server/Web Skeletons (T008–T015)
   │
   ▼
Phase 3: US1 — packages/game-core (T016–T024) ─► apps/game-server Core (T025–T027) ─┐
   │                                                                                 ├─► T030 Phaser Live Integration
   │       (parallel client prep: T028 SnapshotInterpolator, T029 gameClient) ───────┘
   │
   ├──► Phase 4: US2 — Public Matchmaking & Menu (T031–T035)
   │       │
   │       └──► Phase 5: US3 — Private 4-Char Rooms & Waiting Room (T036–T040)
   │
   ├──► Phase 6: US4 — HUD, Results, Rematch & Procedural SFX (T041–T046) [uses US3 RoomRegistry/WaitingRoom]
   │
   └──► Phase 7: US5 — Reconnect Security, Slot Scoring, Disposal & A11y/Mobile (T047–T052)
           │
           ▼
Phase 8: E2E Verification, Performance Benchmarks & Final Gate (T053–T059)
```

### Parallel Opportunities

- **Setup (Phase 1)**: After `T002`, `T003` (ESLint) and workspace scaffolds `T004`–`T007` run in parallel.
- **Foundational (Phase 2)**: After `T008`, `T009`, `T010`, `T013`, and `T015` can run in parallel; `T012` runs right after `T011`.
- **US1 (Phase 3)**: `T016`/`T017` and independent client prep (`T028`, `T029`) parallelize across `game-core` and `web`, while `T030` gates on `T027` (verified server core), `T028`, and `T029`; unit test tasks `T018`, `T020`, `T022`, `T024` parallelize alongside sibling modules.
- **US2–US5 (Phases 4–7)**: Backend routes/tests and frontend components/tests within each story (`T033`/`T034`, `T038`/`T039`, `T042`/`T043`/`T044`/`T045`, `T049`/`T050`/`T051`) run in parallel once contracts (`T008`–`T011`) and `GravityBrawlRoom` hooks exist.
- **Verification (Phase 8)**: `T053`, `T054`, `T055`, `T056`, `T057`, and `T058` execute in parallel before final `T059` sign-off.

---

## Implementation Strategy

- **MVP-First Increment**: Completing Phases `1` → `2` → `3` (`US1`) → `4` (`US2`) produces a playable solo-capable 8-combatant multiplayer MVP with Main Menu, Public Matchmaking, 15s Gravity Shifts, Dash/Shove combat, and first-to-3-wins matches.
- **Incremental Delivery**: Add Phase `5` (`US3` Private Rooms), Phase `6` (`US4` Full HUD, Results, Rematch & Procedural Web Audio), Phase `7` (`US5` Reconnect Security, Replacement-Bot Slot Scoring, Disposal, Mobile & Accessibility), and Phase `8` (Playwright E2E + 8-combatant performance/security verification).
- **Unresolved Blockers**: None. All specification, protocol, reconnect-security, scoring, and rematch questions are resolved in [plan.md](file:///C:/Users/seq_sanu/Projects/gravity-brawl/specs/001-gravity-brawl-arena/plan.md) and [data-model.md](file:///C:/Users/seq_sanu/Projects/gravity-brawl/specs/001-gravity-brawl-arena/data-model.md).
