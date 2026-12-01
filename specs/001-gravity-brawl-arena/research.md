# Phase 0 Research & Architecture Decisions: Gravity Brawl

**Feature**: `001-gravity-brawl-arena` | **Date**: 2026-11-30
**Spec**: [spec.md](file:///C:/Users/seq_sanu/Projects/gravity-brawl/specs/001-gravity-brawl-arena/spec.md) | **Constitution**: [constitution.md](file:///C:/Users/seq_sanu/Projects/gravity-brawl/.specify/memory/constitution.md)

## 1. Monorepo & Package Architecture

- **Decision**: Use an npm workspaces monorepo (`apps/web`, `apps/game-server`, `packages/game-core`, `packages/shared`) with TypeScript `strict: true` project references.
- **Rationale**:
  - Directly satisfies Constitution Principle I (unidirectional dependencies across Next.js, Phaser 3, Node.js/Colyseus, and pure shared core) and Principle IX (single source of truth for contracts and tuning constants).
  - npm (`11.16.0` on Node `v24.18.0` locally) supports workspaces natively without requiring a separate global package manager (`pnpm` is not installed in the current environment).
- **Alternatives Considered**:
  - *Single Next.js full-stack app with custom WebSocket route*: Rejected because Next.js serverless/edge/app-router lifecycles fight stateful `60 Hz` Colyseus rooms and blur server/client module boundaries.
  - *Turborepo + pnpm + microservices*: Rejected as premature MVP complexity (violates Constitution Principle XII).

## 2. Persistence Evaluation: PostgreSQL & Prisma vs. In-Memory MVP State

- **Decision**: **Omit PostgreSQL and Prisma from the MVP**. Keep room state, 4-character room code registry, matchmaking queues, match scores, and reconnection session tokens in-memory on the Node.js Colyseus server, and persist player display name and accessibility preferences in browser `localStorage` / `sessionStorage`.
- **Rationale**:
  - `spec.md` (`Assumptions`) explicitly excludes user accounts, passwords, external sign-in, persistent leaderboards, and progression inventories from MVP.
  - `.specify/memory/constitution.md` (`Technology Stack` & `Principle XII`) specifies `in-memory authoritative state for MVP` and prohibits speculative infrastructure not required by the spec.
  - Adding PostgreSQL + Prisma without any persistent domain requirement would introduce database provisioning, migrations, ORM runtime overhead, and CI complexity for zero user-facing value.
- **Extension Path**: Wrap room lifecycle hooks cleanly so an optional post-MVP `MatchHistoryStore` adapter (`packages/db` with PostgreSQL/Prisma) can subscribe to `match_ended` events without refactoring `game-core` or `GravityBrawlRoom`.
- **Alternatives Considered**:
  - *PostgreSQL + Prisma for ephemeral room codes / match logs*: Rejected; adds latency and operational failure modes for data that expires in minutes.

## 3. 2D Rendering Integration: Phaser 3 inside Next.js

- **Decision**: Isolate Phaser 3 inside a dedicated client-only React wrapper component (`apps/web/src/game/PhaserArena.tsx`) loaded via Next.js `dynamic(..., { ssr: false })`, keeping React responsible for menus, waiting room, accessibility settings, and accessible HTML/Tailwind HUD overlays, while Phaser renders the 2D arena, combatants, VFX, and gravity telegraphs. Pair visual cues with a lightweight procedural Web Audio API synthesizer (`apps/web/src/audio/ProceduralSfx.ts`) for gravity warnings, dash, and shove feedback plus a persisted Mute toggle in Settings.
- **Rationale**:
  - Phaser 3 accesses `window`, `document`, and WebGL/Canvas APIs on import and crashes during Next.js SSR if imported statically.
  - Rendering menus and HUD controls (button focus, screen-reader labels, `>= 4.5:1` Tailwind text, responsive flex/grid panels, mobile touch buttons) in React/HTML rather than inside Phaser Canvas dramatically improves accessibility (`FR-030`) and responsive desktop/mobile adaptation (`FR-029`).
  - Procedural Web Audio (`AudioContext` oscillators/noise envelopes unlocked on first gesture) delivers clear audio feedback for the 2-second gravity warning and dash/shove impacts with zero external audio asset files or complex audio loading pipelines.
  - Phaser focuses strictly on `60 FPS` arena visuals, entity interpolation, particles, and pointer/keyboard capture.
- **Alternatives Considered**:
  - *Rendering the entire HUD and menus inside Phaser Canvas*: Rejected because canvas UI breaks keyboard tab navigation, screen readers, and responsive DOM reflow.

## 4. Simulation Timestep, Synchronization & Client Interpolation

- **Decision**:
  - Server runs a deterministic fixed-timestep simulation at **`60 Hz`** (`TICK_RATE = 60`, `DT = 1/60 s`) using a clamped accumulator (`maxFrameDelta = 0.1 s`, `maxSubSteps = 4`) and integer tick counters.
  - Authoritative Colyseus Schema state broadcasts at **`20 Hz`** (every 3rd simulation tick, configurable up to `30 Hz`), supplemented by immediate reliable room messages for discrete events (`round_ended`, `match_ended`, `error`, `room_closed`).
  - Client interpolates combatant positions/rotations smoothly across a **`75 ms`** (1.5 snapshot interval) interpolation buffer on `requestAnimationFrame` (`60+ FPS`), while immediately playing local input anticipation cues (aim reticle rotation, thruster glow) without overriding authoritative positions.
- **Rationale**:
  - `60 Hz` integer ticks make `15.0 s` (`900` ticks), `2.0 s` warning (`120` ticks), `5.0 s` shove attribution (`300` ticks), and `10.0 s` reconnect grace (`600` ticks) exact and immune to clock drift.
  - Snapshot interpolation avoids visual rubber-banding/misprediction snaps caused by multi-body collisions, high-speed dashes, and directional shoves in an 8-player brawler, while staying well within Constitution `>= 20 Hz` sync and `< 16.67 ms` p99 tick budgets.
- **Alternatives Considered**:
  - *Full client-side prediction + server rollback*: Higher complexity and prone to jarring visual corrections when 8 players shove/collide simultaneously; can be layered onto `game-core` post-MVP if needed.
  - *60 Hz full-state broadcast*: Wastes bandwidth (`3x` WebSocket traffic) with minimal visual gain over `20–30 Hz` + smooth client interpolation.

## 5. Physics, Anti-Tunneling & Gameplay Tuning Defaults

- **Decision**: Implement pure 2D circular-body kinematics in `packages/game-core` with sub-stepped integration (2–4 substeps per tick when velocity exceeds `radius / 2`), circle-vs-circle elastic separation + impulse exchange, cone/arc shove hit detection, and radial arena boundary check (`distFromCenter > arenaRadius`).
- **Rationale**:
  - Using a lightweight deterministic custom 2D solver instead of a heavy browser/C++ physics engine guarantees bit-reproducible cross-platform behavior in Node.js, Vitest, and Colyseus with `< 1 ms` CPU per tick for 8 combatants.
  - Sub-stepping prevents fast dashes from tunneling through opponents or skipping boundary checks.
- **Proposed Initial Configurable Tuning Defaults** *(explicitly configurable in `packages/shared`, NOT immutable spec requirements)*:
  - `arenaRadius`: `520` world units (spacious enough for 8 players + maneuvering, tight enough for frequent 15s gravity edge pressure).
  - `playerRadius`: `22` units (44-unit diameter; comfortable visual spacing on `1280x720` scaled viewport).
  - `spawnRingRadius`: `280` units (8 evenly spaced slots at `45°` increments, well inside `520` rim).
  - `gravityAccel`: `340` units/s² (noticeable pull requiring active counter-thrust without instant unavoidable deaths).
  - `moveAccel`: `1150` units/s², `linearDamping`: `4.2` /s, `maxMoveSpeed`: `310` units/s (players comfortably out-steer gravity when centered, but struggle when pushed near the edge or shoved).
  - `dashSpeed`: `760` units/s, `dashDurationTicks`: `10` (`167 ms`), `dashCooldownTicks`: `120` (`2.0 s`) (snappy escape/engage burst without constant dash spam).
  - `shoveRange`: `78` units (edge-to-edge reach ~34 units), `shoveHalfAngleDeg`: `55°`, `shoveImpulse`: `540` units/s, `shoveActiveTicks`: `4`, `shoveCooldownTicks`: `72` (`1.2 s`) (responsive close-quarters knockback with clear counterplay).
  - `shoveAttributionTicks`: `300` (`5.0 s`, per Constitution VI and spec `FR-017`).

## 6. Reconnection, Between-Round Bot Backfill, Scoring, Disposal & Security

- **Decision**: Implement explicit CSPRNG `reconnectToken` authentication (SHA-256 hashed server-side via `reconnectTokenHash`, rotated on every successful reconnect, stored in client `sessionStorage`, and never synced or logged) paired with separate handling for explicit `leave_room` vs. unexpected network disconnects, slot-owned `roundWins`, and explicit room disposal rules.
- **Rationale**:
  - Colyseus's built-in `allowReconnection` permanently evicts the player after `10 s`, preventing them from rejoining later in the match as a spectator when a replacement bot has taken their slot for an active round (`FR-024`).
  - Separating **explicit leave** (immediate slot departure/elimination and token invalidation) from **unexpected disconnect** (`10 s` grace period under physics) prevents accidental socket drops from forfeiting a slot prematurely while keeping intentional leaves responsive.
  - Storing `roundWins` on the **`PlayerSlot`** (`0..7`) ensures replacement bots increment the slot's score during interim rounds, returning humans retain the slot's score, and first-to-3 match win detection stays consistent across slots.
  - With an explicit `reconnectToken` map inside `GravityBrawlRoom`:
    1. On `onJoin`, issue a 32-byte CSPRNG `reconnectToken` privately via `session_assigned` and retain only its SHA-256 hash (`reconnectTokenHash`) in server-only memory (never in `@colyseus/schema` or `pino` logs).
    2. On unexpected disconnect (`onLeave` without `consented`/`leave_room`), keep the slot and `reconnectTokenHash`, start a `600`-tick (`10.0 s`) grace timer, and keep the combatant under normal physics during `playing`.
    3. On reconnect, validate with `crypto.timingSafeEqual`, immediately **rotate** `reconnectToken` (invalidating the prior token and issuing a fresh one), and restore control (if alive within grace) or bind as spectator (if eliminated or if a replacement bot is playing the active round).
    4. If `10 s` grace expires while alive mid-round -> eliminate combatant for the current round (zero mid-round bot added).
    5. When transitioning from `round_results` to the next round (`countdown`):
       - If the human reconnected before next round starts -> human plays in that round.
       - If the `10 s` grace expired before next round starts -> assign a bot to that slot *before* the round starts (`<= 8` total combatants).
       - If the human later reconnects while that replacement bot is active in `playing` -> human enters as spectator and automatically reclaims their human slot (retaining the slot's `roundWins`) before the *following* round starts.
    6. **Public Rematch & Private `match_results` Host Transfer**: In public `match_results`, a connected human becomes ready via `rematch_vote`: if all currently connected humans vote Rematch, the next match starts immediately; any human who has voted Rematch may trigger `matchmaking_start_with_bots` early; if only some vote Rematch, the room waits for the `10.0 s` (`600`-tick) timer to expire then starts with the rematching humans and fills vacant slots with bots before Round 1 begins; if zero vote Rematch on expiry, the room closes and disposes. In private `match_results`, if the host leaves, host privileges transfer to the longest-connected human who has voted Rematch, or retain existing room closure behavior if no human has voted Rematch.
    7. **Room Disposal**: Do NOT dispose while any human is connected or any `10 s` reconnect grace timer is active; dispose only when `0` connected humans and `0` active grace timers remain, when zero humans vote Rematch on public `match_results` expiry, when private `match_results` loses its host with zero Rematch voters / all humans depart / `120 s` expires, or on idle `waiting` TTL (`15 min`), freeing any 4-char code immediately in `RoomRegistry`.
- **Alternatives Considered**:
  - *Colyseus `allowReconnection` only*: Cannot support spectator return after `10 s` grace expires or token rotation.

## 7. Private Room Codes, Public Matchmaking & Validation

- **Decision**:
  - Maintain an in-memory `RoomRegistry` in `apps/game-server` mapping 4-character uppercase codes (`ABCDEFGHJKLMNPQRSTUVWXYZ23456789`, `32^4 = 1,048,576` codes) to active Colyseus `roomId`s, exposed via lightweight HTTP JSON endpoints (`POST /api/rooms/private`, `POST /api/rooms/private/join`, `POST /api/matchmaking/public`) plus Colyseus `matchMaker` reservation tokens.
  - Validate every inbound message and HTTP request with **Zod** schemas from `packages/shared`, enforcing finite numbers, normalized vector clamping (`<= 1`), display name sanitization (`2..16` safe characters), and per-connection rate limits (`65` input msgs/sec cap).
- **Rationale**:
  - `matchMaker.reserveSeatFor` gives clean atomic seat reservation so a 9th concurrent joiner can never overfill an 8-slot room (`FR-003`, `FR-007`).
  - Keeping room resolution in `apps/game-server` avoids splitting room state across Next.js API routes and Colyseus.

## 8. Automated Testing & 8-Combatant Simulation Strategy

- **Decision**:
  - **Vitest** (`packages/shared`, `packages/game-core`): fast unit tests for Zod schemas, 15s/2s gravity cycle, physics determinism, anti-tunneling, elimination attribution, **simultaneous final elimination draw (`0` round wins awarded to all players)**, 3-win termination, and bot decision parity.
  - **Vitest** (`apps/game-server`): Colyseus integration tests spinning up an in-process Colyseus `Server` + `colyseus.js` clients to test room codes, matchmaking, **public 10s rematch + Start with Bots**, **simultaneous draw round integration**, host transfer, malformed packet rejection, **reconnect token validation/rotation/invalidation & log redaction**, **explicit leave vs unexpected disconnect**, **replacement-bot slot scoring**, **room disposal boundaries**, and **an automated 8-combatant full-match soak test** (8 simulated WebSocket clients / bots) asserting `< 16.67 ms` p99 tick time and zero uncaught exceptions.
  - **Playwright** (`apps/web`): browser E2E tests against live Next.js + Colyseus servers covering main menu, solo quick match, 2-browser private room join, Phaser canvas + HUD rendering, desktop (`1280x720`) + mobile (`375x667`) responsiveness, keyboard navigation, Reduced Motion toggle, and Settings audio Mute toggle.
- **Rationale**: Satisfies all four testing layers of Constitution Principle X and `FR-031`–`FR-034` with minimal tooling overhead.
