# Implementation Plan: Gravity Brawl — 8-Player 2D Multiplayer Arena Brawler

**Branch**: `001-gravity-brawl-arena` | **Date**: 2026-11-30 | **Spec**: [spec.md](file:///C:/Users/seq_sanu/Projects/gravity-brawl/specs/001-gravity-brawl-arena/spec.md)

**Input**: Feature specification from `specs/001-gravity-brawl-arena/spec.md` and project governance from `.specify/memory/constitution.md`.

## Summary

Build **Gravity Brawl**, a browser-based 8-player 2D multiplayer arena brawler, using a practical
npm-workspaces TypeScript monorepo:
- `packages/shared`: Canonical TypeScript contracts, Zod runtime validators, 4-char room code helpers,
  and configurable gameplay defaults.
- `packages/game-core`: Pure, headless, deterministic `60 Hz` simulation engine (fixed-tick physics,
  15s/2s gravity cycle, movement/dash/shove, sub-stepped collisions, elimination attribution,
  first-to-3-wins progression, and AI bot decision logic using the human `ActionInput` contract).
- `apps/game-server`: Authoritative Node.js + Colyseus multiplayer server owning room lifecycle,
  matchmaking/private codes, input sanitization/rate-limiting, `20 Hz` schema delta sync,
  `10 s` disconnect grace + between-round bot backfill, and structured observability.
- `apps/web`: Next.js + React + Tailwind CSS client UI (menus, waiting room, accessible HUD,
  round/match results, mobile touch controls) hosting a dynamically loaded (`ssr: false`) Phaser 3
  2D renderer with smooth snapshot interpolation and colorful sci-fi/cartoon VFX.

**Key Scope Decision**: **PostgreSQL and Prisma are intentionally omitted for MVP** because the
specification explicitly excludes accounts, persistent stats, and leaderboards (`spec.md`
Assumptions; `.specify/memory/constitution.md` Principle XII). All match/room state is held
in-memory on the Colyseus server and display names/preferences reside in browser storage.

---

## Technical Context

**Language/Version**: TypeScript `5.x` (`strict: true`, `noImplicitAny`, `strictNullChecks`) on Node.js `>= 20.x` (verified `v24.18.0`, npm `11.16.0`)
**Primary Dependencies**:
- `apps/web`: Next.js (App Router), React, Tailwind CSS, Phaser 3, `colyseus.js`, `zod`
- `apps/game-server`: Node.js, Colyseus (`colyseus`, `@colyseus/schema`, `@colyseus/ws-transport`), `express`, `zod`, `pino`
- `packages/game-core`: Zero runtime framework dependencies (pure TS; depends only on `packages/shared`)
- `packages/shared`: `zod`
**Storage**: In-memory on `apps/game-server` for rooms, codes, matchmaking, and reconnect tokens; browser `localStorage`/`sessionStorage` for display name, settings, and session reconnect token. *(PostgreSQL/Prisma evaluated and deferred post-MVP.)*
**Testing**: Vitest (unit tests in `shared`/`game-core`, Colyseus integration & 8-combatant full-match simulation soak in `game-server`) and Playwright (browser E2E across desktop `1280x720` and mobile `375x667`).
**Target Platform**: Desktop browsers (Chrome/Firefox/Edge/Safari, primary) and responsive mobile browsers; Linux/Docker or Node.js host for game server.
**Project Type**: Multi-package TypeScript monorepo (`apps/*` + `packages/*`) using npm workspaces.
**Performance Goals**: `60 FPS` client render (`<= 16.67 ms` frame); `60 Hz` server tick (`<= 8 ms` avg, `< 16.67 ms` p99 per 8-player room); `20 Hz` authoritative state sync; `< 15 s` solo match start; `< 3 s` private code join.
**Constraints**: Strictly authoritative server; `<= 1e-6` deterministic simulation reproducibility; `8` max combatants per room; `15.0 s` gravity phase (`2.0 s` warning at `13–15 s`); `10.0 s` reconnect grace; pre-round-only bot backfill; WCAG `>= 4.5:1` contrast & Reduced Motion support; zero premature enterprise infra.
**Scale/Scope**: Single-process Colyseus server MVP targeting concurrent 8-combatant rooms; single circular arena mode; 6 primary UI views (Main Menu, Join/Create, Waiting Room, Arena + HUD, Round Results, Match Results).

---

## Constitution Check

*GATE: Evaluated before Phase 0 research and re-checked after Phase 1 design.*

| Principle | Pre-Design & Post-Design Compliance | Gate Status |
|-----------|-------------------------------------|-------------|
| **I. Modular Architecture** | Unidirectional graph: `shared` ← `game-core` ← `game-server`; `shared` ← `web`. `web` never imports `game-server`; `game-server` never imports Phaser/DOM. | PASS |
| **II. Separation of Rules/Physics/Net/UI** | `game-core` operates on plain TS objects with zero DOM/Phaser/Colyseus imports; `web` React/Phaser strictly read-only observers emitting `ActionInput`. | PASS |
| **III. Server-Authoritative Multiplayer** | `GravityBrawlRoom` owns all simulation, physics, hit resolution, gravity, and scores; broadcasts deltas at `20 Hz`; clients interpolate snapshots without authority. | PASS |
| **IV. Deterministic Fixed-Tick Simulation** | `60 Hz` (`dt = 1/60s`) integer-tick accumulator, canonical `0..7` slot ordering, seeded PRNG. | PASS |
| **V. 15-Second Gravity Shift Cycle** | Phase 1 starts at round begin (`Down`), lasts `900` ticks (`15.0 s`), activates warning during ticks `780..899` (`2.0 s`), shifts clockwise at `900` without teleporting. | PASS |
| **VI. Explicit Combat Mechanics** | Parameterized speeds/cooldowns in `shared`, sub-stepped movement against tunneling, single-hit shove bitmask, `300`-tick (`5.0 s`) attribution window. | PASS |
| **VII. AI Bot Parity** | `decideBotAction` in `game-core` consumes public snapshot view and emits the identical `ActionInput` schema evaluated at `15 Hz` through the same physics/cooldown pipeline. | PASS |
| **VIII. Secure Room Management & Input Validation** | `8`-slot cap via `reserveSeatFor`, explicit `RoomPhase` state machine, Zod finite/clamped validation, `65/s` input rate limit, sanitized names, CSPRNG `reconnectToken`. | PASS |
| **IX. Strict TypeScript & Maintainability** | Root `tsconfig.base.json` with `strict: true`, `noImplicitAny`, `strictNullChecks`, ESLint, shared contracts in `packages/shared`. | PASS |
| **X. Automated Testing (4 Layers)** | Vitest unit (`game-core`/`shared`), Vitest + Colyseus integration & 8-combatant simulation soak (`game-server`), Playwright browser E2E (`web`). | PASS |
| **XI. Performance, Accessibility & Responsive** | React/Tailwind accessible HUD (`>= 4.5:1`, keyboard nav, non-color arrows, Reduced Motion), Phaser `60 FPS` pooled particles, `1280x720` + `375x667` layouts + touch controls. | PASS |
| **XII. Documentation & Incremental MVP** | PostgreSQL/Prisma deferred; single-node Colyseus in-memory state; incremental vertical slices documented via Spec Kit. | PASS |

---

## Project Structure

### Documentation (this feature)

```text
specs/001-gravity-brawl-arena/
├── plan.md                      # This implementation plan
├── research.md                  # Phase 0 architecture & trade-off decisions
├── data-model.md                # Entities, state machine & disconnect transitions
├── quickstart.md                # Setup, commands & end-to-end validation guide
├── checklists/
│   └── requirements.md          # Specification quality checklist
└── contracts/
    ├── http-api.md              # Matchmaking, private room codes & health endpoints
    └── ws-protocol.md           # Colyseus join options, messages & 20 Hz schema sync
```

### Source Code (repository root)

```text
package.json                     # npm workspaces root scripts (dev, build, lint, typecheck, test:*)
tsconfig.base.json               # Shared strict TypeScript compiler configuration

packages/
├── shared/
│   ├── src/
│   │   ├── config/              # DEFAULT_GAME_CONFIG (tunable defaults) & color palette
│   │   ├── schemas/             # Zod schemas (inputs, room join, display name, room code)
│   │   ├── types/               # RoomPhase, GravityDirection, ActionInput, snapshots, events
│   │   └── utils/               # Room code generator/normalizer, name sanitizer, math clamp
│   └── tests/                   # Schema & utility unit tests (Vitest)
└── game-core/
    ├── src/
    │   ├── engine/              # stepSimulation, accumulator, fixed-tick loop helpers
    │   ├── physics/             # Sub-stepped movement, circle-circle collision, boundary check
    │   ├── combat/              # Dash, shove cone detection, single-hit mask, attribution
    │   ├── gravity/             # 15s/2s gravity phase machine & clockwise cycling
    │   ├── rules/               # Round end, 0-point draw, first-to-3-wins match progression
    │   └── bot/                 # decideBotAction (public view -> ActionInput) & seeded PRNG
    └── tests/                   # Deterministic unit & multi-round simulation tests (Vitest)

apps/
├── game-server/
│   ├── src/
│   │   ├── index.ts             # HTTP + Colyseus server bootstrap, CORS, graceful shutdown
│   │   ├── http/                # Matchmaking, private room resolve/create, /health routes
│   │   ├── rooms/
│   │   │   ├── GravityBrawlRoom.ts  # 60 Hz tick, 20 Hz delta sync, reconnect, bot backfill
│   │   │   ├── RoomRegistry.ts      # 4-char code map, public queue lookup, IP rate limits
│   │   │   └── SchemaState.ts       # @colyseus/schema projections synced to clients
│   │   └── observability/       # Pino logger, tick-time histogram, room counters
│   └── tests/                   # Colyseus room lifecycle, reconnect & 8-combatant soak tests
└── web/
    ├── src/
    │   ├── app/                 # Next.js App Router pages & global styles (Tailwind)
    │   ├── components/
    │   │   ├── menu/            # MainMenu, NameInput, CreateJoinRoom, SettingsModal
    │   │   ├── lobby/           # WaitingRoom (code copy, roster, host Start, Leave)
    │   │   ├── hud/             # GravityIndicator, WarningBanner, Scoreboard, Cooldowns, TouchPad
    │   │   └── results/         # RoundResultsOverlay, MatchResultsScreen (Rematch/Menu)
    │   ├── network/             # Colyseus client wrapper, HTTP matchmaking client, sessionStorage
    │   ├── audio/               # Procedural Web Audio SFX (gravity warning, dash, shove) + Mute state
    │   └── game/                # Dynamic-imported Phaser 3 scene, snapshot interpolator & VFX
    └── tests/e2e/               # Playwright E2E specs (desktop, mobile, accessibility, multiplayer)
```

**Structure Decision**: The 4-workspace layout (`apps/web`, `apps/game-server`, `packages/game-core`,
`packages/shared`) matches the proposed structure cleanly while eliminating an unused `packages/db`
package until persistent accounts/leaderboards exist post-MVP.

---

## Core Architecture & Design Details

### 1. Authoritative Simulation, Interpolation & Data Flow
1. **Input Capture (`apps/web`)**: Keyboard/mouse (or mobile virtual pad) emits `ActionInput`
   (`moveX`, `moveY`, `aimX`, `aimY`, `dash`, `shove`) at up to `60 Hz` when changed/active.
2. **Validation & Buffering (`apps/game-server`)**: `GravityBrawlRoom` validates each payload via
   `PlayerInputSchema`, checks phase (`playing`) and alive status, enforces per-client `65 msgs/s`
   rate limiting, and stores the latest normalized movement/aim plus latched `dash`/`shove` edge
   requests for the next simulation tick.
3. **Fixed-Tick Step (`packages/game-core`)**: Every `16.67 ms` (`60 Hz`), `GravityBrawlRoom` runs
   `stepSimulation(state, inputs, config, rng)`:
   - Evaluates bots at `15 Hz` (every 4th tick) via `decideBotAction`, feeding their `ActionInput`
     through the identical action handler as human inputs.
   - Advances `GravityState` (`0..899` ticks; warning `true` at `780..899`; clockwise shift at `900`).
   - Integrates acceleration (player thrust + active gravity vector) and damping with sub-stepping
     during dash speeds so neither targets nor the circular boundary (`r <= 520`) are tunneled.
   - Resolves circle-vs-circle collisions in canonical `slotIndex` (`0..7`) order, applies shove
     cone impulses (`shoveHitMask` prevents multi-tick double hits), and updates `lastShoverSlot`.
   - Eliminates combatants outside `arenaRadius`, checks round end (`<= 1` alive), awards `1`
     `roundWins` to the surviving `PlayerSlot` (slot-owned score, so replacement-bot wins increment
     the slot and are retained when a returning human reclaims the slot), awards `0` points to all
     slots on simultaneous `0`-survivor draw, and triggers `match_results` as soon as any slot
     reaches `roundWins >= 3`.
4. **State Sync, Audio & Rendering**: Server broadcasts `@colyseus/schema` deltas every `3` ticks
   (`20 Hz`, excluding secret `reconnectTokenHash`) plus reliable discrete events (`combat_event`,
   `gravity_warning`, `round_ended`, `match_ended`). Phaser 3 maintains a `75 ms` snapshot
   interpolation buffer for smooth `60+ FPS` visuals while React renders crisp, accessible HUD
   overlays and `ProceduralSfx` synthesizes lightweight Web Audio cues (gravity warning, dash,
   shove) gated by a Settings Mute toggle.

### 2. Configurable Gameplay Tuning Defaults (Proposed Initial Values)
> **Note**: These constants are configurable in `packages/shared/src/config/gameConfig.ts` for
> playtesting and are **not** immutable product requirements (unlike fixed spec rules such as
> `15.0 s` gravity phases, `2.0 s` warning, `8` max combatants, `10.0 s` reconnect grace, `5.0 s`
> attribution window, and `3` round wins).

| Constant | Proposed Default | Reasoning |
|----------|------------------|-----------|
| `arenaRadius` | `520` units | Comfortable 8-player spacing while keeping edge threat reachable within 1–2 shoves |
| `playerRadius` | `22` units | ~`44`-unit diameter fits `8` spawns cleanly on `spawnRingRadius = 280` |
| `gravityAccel` | `340` units/s² | Strong enough to pull drifting players off-center without overpowering full counter-thrust (`1150`) |
| `moveAccel` / `linearDamping` / `maxMoveSpeed` | `1150` / `4.2` / `310` | Snappy acceleration with readable momentum; allows fighting gravity except near rim or mid-shove |
| `dashSpeed` / `dashDurationTicks` / `dashCooldownTicks` | `760` / `10` (`167 ms`) / `120` (`2.0 s`) | Meaningful burst for escapes and aggro without constant invulnerable-feeling zipping |
| `shoveRange` / `shoveHalfAngleDeg` / `shoveImpulse` / `shoveCooldownTicks` | `78` / `55°` / `540` / `72` (`1.2 s`) | Rewards close-range positioning and edge-guarding while leaving recovery windows |
| `queueAutoBackfillSec` | `10` s | Balances waiting for humans in public play with `< 15 s` solo-start target (`SC-001`) |
| `countdownSec` / `roundResultsSec` / `publicRematchWaitSec` | `3` s / `3` s / `10` s | Fast round pacing plus `10 s` public rematch window before auto-backfilling bots (with early **Start with Bots**) |

### 3. Security, Disconnect/Leave Lifecycle, Disposal & Observability
- **Security & Anti-Cheat**: Server ignores client timestamps/coordinates; validates every message
  with Zod; rejects `NaN`/`Infinity`; clamps movement vectors; enforces cooldowns server-side;
  rate-limits WebSocket inputs (`65/s`) and HTTP room-code lookups (`10/min` per IP); sanitizes
  display names (`2..16` chars, strips HTML/control chars); restricts CORS to `CLIENT_ORIGIN`.
- **Reconnect-Token Security**: On join, server issues a 32-byte CSPRNG `reconnectToken` via private
  `session_assigned`, storing only its SHA-256 `reconnectTokenHash` in non-synchronized server
  memory (`sessionStorage` on client). Tokens are verified with `crypto.timingSafeEqual`, rotated
  immediately after every successful reconnect, invalidated on explicit `leave_room` or room
  disposal, and **never** exposed in synchronized Colyseus state, broadcasts, or `pino` logs.
- **Explicit Leave vs. Unexpected Disconnect**:
  - `leave_room` (intentional departure): immediately invalidates `reconnectTokenHash`, vacates/
    eliminates slot without a `10 s` grace period (never spawning a mid-round bot), and transfers
    host if needed.
  - Unexpected disconnect (`onLeave` without `leave_room`): preserves slot & token, runs the `10 s`
    grace timer under normal physics, eliminates if grace expires mid-round, backfills with a bot
    only *before* the next round if grace expired prior to round start, and lets a later-returning
    human spectate the active replacement-bot round before reclaiming the slot (retaining slot
    `roundWins`) for the following round.
- **Room Disposal Conditions**:
  - Empty `waiting` rooms (`0` humans, `0` grace timers) dispose immediately; idle `waiting` rooms
    dispose after `15 min`.
  - Active rooms (`countdown`, `playing`, `round_results`) **never** dispose while any human is
    connected, spectating, or inside a `10 s` grace window; they dispose cleanly only when `0`
    connected humans and `0` active grace timers remain.
  - Completed rooms (`match_results`): public rooms run a `10.0 s` rematch window—starting
    immediately if all currently connected humans submit `rematch_vote`, allowing any human who
    voted Rematch to trigger `matchmaking_start_with_bots` early, waiting out the `10.0 s` timer
    on partial votes before starting with rematching humans + bot backfill, and disposing if `0`
    humans voted Rematch at expiry. In private `match_results`, if the host leaves, host privileges
    transfer to the longest-connected human who voted Rematch, or retain existing room closure
    behavior if no human has voted Rematch; otherwise dispose when all humans leave or after `120 s`
    inactivity. All disposals release private 4-char codes in `RoomRegistry`.
- **Observability & Failure Handling**: `pino` structured logs (explicitly redacting tokens/hashes)
  for room create/dispose, join/reject, disconnect/reconnect, validation drops, and tick-overrun
  warnings (`tickMs > 16.67`); `/health` exposes room/human counts and tick percentiles; `try/catch`
  boundaries prevent bad client packets from crashing the server.

### 4. MVP Scope vs. Future Enhancements

| MVP-Critical (Build Now) | Deferred Post-MVP (Do Not Build Now) |
|--------------------------|--------------------------------------|
| 4-workspace TS monorepo (`web`, `game-server`, `game-core`, `shared`) | PostgreSQL + Prisma, user accounts, OAuth, leaderboards |
| Authoritative `60 Hz` arena, `15 s` gravity (`2 s` warning), dash/shove/elimination | Additional arenas, custom map editor, power-ups, game modes |
| `1–8` humans + pre-round AI bots (`<= 8` total), `10 s` reconnect + spectator return | Mid-round bot hot-swap, voice/text chat, party friend lists |
| Public matchmaking, 4-char private rooms, Waiting Room, HUD, Round/Match Results, Rematch | Multi-region Colyseus cluster / Redis presence, ranked MMR |
| Unit, Colyseus integration, 8-combatant soak, Playwright E2E (desktop + mobile + a11y) | Cosmetics store, monetization, native iOS/Android wrappers |

---

## Implementation Phases & Dependencies

1. **Phase A — Workspace & Shared Contracts (`packages/shared`, `packages/game-core`)**:
   - Configure npm workspaces, `tsconfig.base.json`, ESLint, Vitest.
   - Implement `shared` schemas, `DEFAULT_GAME_CONFIG`, room code & name sanitizers.
   - Implement `game-core` deterministic simulation, gravity machine, physics, combat, match rules,
     and bot AI + full Vitest unit tests (including simultaneous final elimination draw returning `0`
     round wins to all slots) and deterministic 8-bot match tests.
2. **Phase B — Authoritative Server & Matchmaking (`apps/game-server`)**:
   - Implement `RoomRegistry`, HTTP matchmaking/private room endpoints, `GravityBrawlRoom` (`60 Hz`
     tick, `20 Hz` sync, rate limits, CSPRNG `reconnectToken` issuance/rotation/invalidation, explicit
     `leave_room` vs. `10 s` unexpected-disconnect grace, slot-based replacement-bot `roundWins`,
     public `10 s` rematch + `Start with Bots`, and room disposal guards), and structured logging.
   - Add Colyseus integration tests (covering simultaneous draw rounds, token security/log
     redaction, replacement-bot slot scoring, and disposal guards) + live 8-combatant soak tests.
3. **Phase C — Browser Client, Phaser Arena & Accessible HUD (`apps/web`)**:
   - Build Next.js App Router views (Main Menu, Create/Join Private, Waiting Room, Results,
     Settings/Accessibility with Mute toggle), Colyseus client/reconnect handler, and Tailwind
     responsive layouts.
   - Build dynamic Phaser 3 arena scene (`60 FPS` interpolation, colorful sci-fi/cartoon visuals,
     gravity telegraphs, Reduced Motion mode, desktop keyboard/mouse + mobile touch controls) and
     `ProceduralSfx` Web Audio cues (gravity warning, dash, shove).
4. **Phase D — End-to-End Verification & Polish**:
   - Run Playwright E2E suite (solo quick play, 2-browser private room, disconnect/reconnect,
     desktop `1280x720` & mobile `375x667`, keyboard accessibility, Mute toggle) and verify all
     performance/test gates pass.

---

## Key Technical Risks & Mitigations

| Risk | Impact | Mitigation |
|------|--------|------------|
| High-speed dash tunneling through targets or arena rim | Missed hits or failed eliminations | Sub-step movement integration inside `game-core` whenever step displacement exceeds `playerRadius / 2`, verified by dedicated unit tests |
| Snapshot jitter or rubber-banding at `20 Hz` sync | Choppy visual feel at `60 FPS` | Dedicated `75 ms` client interpolation buffer in Phaser (`30 Hz` configurable fallback if needed) |
| Reconnect race between `10 s` timer and round transition | Duplicate bot/human in same slot or stuck spectator | Canonical single-threaded room state machine checks grace expiry atomically at the `round_results` → `countdown` gate before spawning pre-round bots |
| Next.js SSR crashing on Phaser `window` access | Broken production build | Strict `dynamic(() => import(...), { ssr: false })` boundary and ESLint import guard |
| In-memory server memory leak from abandoned rooms | Gradual RAM growth | Explicit room inactivity/all-human-departed disposal timers tested in Vitest integration suite |

---

## Resolved Architectural Decisions (Previously Open Questions)

1. **Public Rematch Behavior**: In public `match_results`, a connected human becomes ready via
   `rematch_vote`. If all currently connected humans vote Rematch, the next match starts immediately;
   any human who has voted Rematch may use `matchmaking_start_with_bots` to start early; partial
   votes wait for the `10.0 s` timer to expire before starting with rematching humans and filling
   vacant slots with bots; zero votes at expiry closes and disposes the room. In private
   `match_results`, host departure transfers host to the longest-connected Rematch voter, or closes
   the room if no human has voted Rematch.
2. **Replacement-Bot Scoring**: Round wins belong strictly to the `PlayerSlot` (`0..7`), not a
   temporary bot identity. Replacement-bot round wins increment `PlayerSlot.roundWins`, returning
   humans retain the slot's score when reclaiming control, and first-to-3 match win evaluation uses
   slot-based `roundWins`.
3. **Procedural Web Audio SFX**: Client includes lightweight procedural Web Audio cues
   (`apps/web/src/audio/ProceduralSfx.ts`) for gravity warnings, dash, and shove feedback plus a
   persisted Mute toggle in Settings, with zero external audio asset files.

---

## Complexity Tracking

> No Constitution Check violations; all four workspace packages map directly to Constitution
> Principles I and II, and PostgreSQL/Prisma are intentionally omitted to satisfy Principle XII.
