<!--
Sync Impact Report
- Version change: Unratified template → 1.0.0
- Added/Established principles (replacing initial template placeholders):
  - I. Modular Architecture Across Next.js, Phaser 3, Node.js, and Colyseus
  - II. Separation of Game Rules, Physics, Networking, and UI
  - III. Server-Authoritative Multiplayer Architecture
  - IV. Consistent and Deterministic Game Simulation
  - V. Fixed 15-Second Gravity Shift Cycle
  - VI. Explicit Combat Mechanics: Movement, Dash, Shove, Collision, and Elimination
  - VII. AI Bot Parity via Shared Action Interfaces
  - VIII. Secure Room Management and Validated Player Inputs
  - IX. Strict TypeScript and Maintainable Code Standards
  - X. Automated Testing Across Unit, Integration, Browser, and 8-Player Load
  - XI. Performance, Accessibility, and Responsive Design
  - XII. Documentation and Incremental MVP Delivery
- Added sections:
  - Technology Stack & Measurable Quality Targets
  - Development Workflow & Quality Gates
- Removed sections:
  - None (all template sections populated; unused example comments removed)
- Follow-up TODOs:
  - None (Sync Impact Report comment should be removed before committing if desired)
-->
# Gravity Brawl Constitution

## Core Principles

### I. Modular Architecture Across Next.js, Phaser 3, Node.js, and Colyseus

The codebase MUST be organized into explicit, cohesive modules separating the Next.js web
application shell, the Phaser 3 client renderer/input layer, the Node.js Colyseus game server, and
a shared core library of rules, types, and tuning constants. Module dependencies MUST flow
unidirectionally: both client and server modules MAY import from the shared core, but client UI or
rendering modules MUST NOT import server room internals, and the server MUST NOT import browser or
Phaser dependencies. Architecture MUST remain a straightforward workspace layout suited for an MVP
without introducing separate microservices, message brokers, or distributed infrastructure unless a
verified bottleneck demands them.

**Rationale**: Clear package boundaries prevent client/server coupling bugs while keeping local
development, builds, and deployments fast for a small multiplayer team.

### II. Separation of Game Rules, Physics, Networking, and UI

Game rules (match phases, cooldowns, gravity cycle, scoring, elimination), physics integration,
Colyseus transport/schema synchronization, and Phaser/React presentation MUST live in separate modules
communicating through typed interfaces. Pure simulation and physics functions MUST accept plain state
objects and return updated state or deterministic mutations with zero reliance on DOM APIs, `window`,
Phaser Scenes, or Colyseus sockets. UI layers (Next.js HUD/menus and Phaser sprites/VFX) MUST act as
read-only observers of synchronized state and emit only abstract player intents.

**Rationale**: Isolating rules and physics from transport and rendering allows headless verification
at native Node.js speed and prevents visual effects from corrupting gameplay state.

### III. Server-Authoritative Multiplayer Architecture

The Node.js Colyseus server MUST own the canonical truth for every room's match state, including
player positions, velocities, action cooldowns, dash/shove hit resolution, active gravity direction,
scores, and eliminations. Clients MUST NOT authoritatively mutate gameplay outcomes or directly set
world coordinates. Clients MAY apply local visual interpolation or lightweight input prediction for
responsiveness, provided every client reconciles cleanly to authoritative server snapshots and never
overrides server-side hit or elimination decisions. Authoritative state updates MUST broadcast at a
consistent cadence of at least `20 Hz` using compact Colyseus Schema deltas.

**Rationale**: Centralizing authority eliminates split-brain match outcomes and prevents client-side
cheating in competitive 8-player matches.

### IV. Consistent and Deterministic Game Simulation

The server simulation MUST advance on a fixed timestep (`60 Hz`, `dt = 1/60s`, with bounded frame
accumulation to prevent spiral-of-death stalls) using integer simulation ticks rather than wall-clock
`Date.now()` intervals inside physics calculations. Entity processing, collision checks, and spawn
selection MUST iterate in a canonical sorted order (such as player slot index) and use seeded PRNGs
where randomness is needed. Given identical initial state, seed, and tick-stamped inputs, the
simulation MUST produce identical or within-`1e-6` reproducible state trajectories across server runs
and automated tests.

**Rationale**: Deterministic fixed-tick execution ensures fair physics, eliminates jitter caused by
host load fluctuations, and makes multiplayer bugs reproducible in tests.

### V. Fixed 15-Second Gravity Shift Cycle

During active combat, the arena gravity vector MUST shift every `15.0` seconds (`900` simulation
ticks at `60 Hz`). Every gravity shift MUST include a deterministic pre-shift telegraph window
(recommended `2.0` seconds / `120` ticks) represented in authoritative room state before the new
gravity vector activates, giving human players and AI bots identical reaction time. Gravity changes
MUST apply simultaneously to all active entities on the exact transition tick without dropping inputs
or bypassing arena boundary checks.

**Rationale**: Gravity shifts are Gravity Brawl's signature mechanic; deterministic timing and clear
telegraphing keep shifts exciting and competitively fair rather than random deaths.

### VI. Explicit Combat Mechanics: Movement, Dash, Shove, Collision, and Elimination

Movement, directional dash, shove impulse, entity/wall collisions, and arena elimination rules MUST
be defined in shared parameterized constants and enforced exclusively on the server. Dash and shove
MUST enforce server-side cooldowns, bounded active durations, and single-hit guarantees per action
activation. Collision handling MUST prevent high-velocity dash tunneling through arena boundaries or
targets via sub-stepping or swept bounds checks. Eliminations MUST attribute credit to the last
shoving opponent within a fixed attribution window (`5.0` seconds / `300` ticks) whenever an
opponent force contributes to an out-of-bounds or hazard elimination.

**Rationale**: Tight, predictable combat physics and accurate knockback attribution are essential for
responsive skill-based arena play.

### VII. AI Bot Parity via Shared Action Interfaces

AI bots MUST perceive match state through the same public room snapshot data available to human
players and MUST submit inputs exclusively through the exact same normalized action interface
(`move`, `aim`, `dash`, `shove`) used by human clients. Bots MUST NOT bypass action cooldowns, inject
direct velocity/position overrides, read hidden future RNG values, or trigger privileged server hooks.
Bot decision updates MUST execute on a bounded server cadence (`10–20 Hz`) so up to 7 AI bots can
populate a room alongside human players without exceeding the server tick budget.

**Rationale**: Using one action contract guarantees bots behave fairly, tests the real player input
pipeline, and simplifies bot maintenance.

### VIII. Secure Room Management and Validated Player Inputs

Every Colyseus match room MUST enforce a strict maximum capacity of `8` active participants, an
explicit lifecycle (`lobby` -> `countdown` -> `playing` -> `ended`), reconnect grace timeouts, and
automatic disposal of idle or finished rooms. Every inbound client message MUST pass strict runtime
validation before entering the simulation queue: payload shape MUST match expected schemas, numbers
MUST be verified finite (`Number.isFinite`), movement/aim vectors MUST be clamped/normalized, and
unrecognized or rate-exceeding messages MUST be dropped safely. Actions submitted while eliminated,
during `lobby`/`ended` states, or exceeding per-second rate limits MUST be rejected without throwing
unhandled errors or disrupting other players.

**Rationale**: Defensive room lifecycles and input sanitization protect public browser lobbies from
malformed packets, crashes, and trivial exploits.

### IX. Strict TypeScript and Maintainable Code Standards

All workspaces (web client, server, and shared core) MUST compile under TypeScript `strict: true`
(with `noImplicitAny` and `strictNullChecks` enabled) and pass linting with zero errors. Shared
network message contracts, room state types, and combat tuning constants MUST have a single source of
truth imported across client and server. Production code in game rules and networking MUST avoid
untyped `any` escape hatches, keep functions focused with shallow nesting, and document non-obvious
physics or synchronization invariants inline.

**Rationale**: Strong end-to-end typing catches protocol drift between Phaser/Next.js and Colyseus at
compile time rather than during live 8-player matches.

### X. Automated Testing Across Unit, Integration, Browser, and 8-Player Load

Quality verification MUST cover four complementary automated layers proportional to MVP scope:
1. **Unit tests**: MUST deterministically test pure game rules, 15s gravity shifts, movement, dash,
   shove, collision resolution, elimination attribution, and bot decision logic in isolation.
2. **Integration tests**: MUST run against real Colyseus room instances to verify room creation,
   8-slot enforcement, input validation/rejection, bot backfill, and disconnect/reconnect cleanup.
3. **Browser E2E tests**: MUST verify Next.js entry/lobby flows, Phaser 3 canvas startup, HUD state
   reflection, and user input dispatch in a headless browser.
4. **8-Player multiplayer tests**: Automated soak tests MUST connect `8` concurrent clients (or
   real WebSocket clients plus server bots totaling 8 participants) through a full match cycle,
   verifying zero uncaught server errors, consistent end-state convergence, and p99 simulation tick
   time below `16.67 ms`.

**Rationale**: Multiplayer physics games fail at integration boundaries; testing both headless logic
and 8-client live rooms prevents regressions early.

### XI. Performance, Accessibility, and Responsive Design

The client MUST target `60 FPS` rendering during active 8-player combat by bounding particle/draw-call
overhead, while each server room MUST process its `60 Hz` simulation tick in `<= 8 ms` average and
`< 16.67 ms` p99. The Next.js shell and Phaser viewport MUST scale responsively across desktop and
tablet viewports (minimum `1280x720` baseline up to widescreen displays) using aspect-preserving
letterboxing or camera framing so no HUD element clips or obscures the arena. Core menus and HUD
controls MUST support keyboard navigation, maintain `>= 4.5:1` text contrast, pair color cues with
directional icons/shapes/telegraphs (especially for gravity shifts and player indicators), and expose
a reduced-motion / screen-shake toggle.

**Rationale**: High frame stability and readable, accessible cues ensure fast-paced 2D gravity combat
remains playable for everyone across varied screens.

### XII. Documentation and Incremental MVP Delivery

Implementation MUST proceed in small, playable vertical slices tracked through Spec Kit specifications,
plans, and task lists rather than speculative upfront over-engineering. Repository documentation MUST
stay current with setup steps, test commands, module boundaries, and gameplay tuning parameters as
features land. Teams MUST prefer simple, inspectable MVP mechanisms (such as in-memory room state and
single-process Colyseus hosting) and MUST defer enterprise additions (distributed caches, auth
federation, multi-region orchestration) unless explicitly required by a future specification.

**Rationale**: Incremental vertical slices get Gravity Brawl playable quickly while keeping docs and
architecture honest.

## Technology Stack & Measurable Quality Targets

- **Frontend Shell & UI**: Next.js (App Router), React, TypeScript (`strict: true`)
- **2D Rendering & Client Input**: Phaser 3 inside a dedicated Next.js client boundary
- **Multiplayer Server**: Node.js + Colyseus (`8` players max per room; in-memory authoritative state for MVP)
- **Shared Core**: Pure TypeScript workspace module for simulation rules, physics math, constants, and schemas
- **Simulation & Network Budgets**:
  - Server fixed simulation rate: `60 Hz` (`16.67 ms` tick interval; `<= 8 ms` avg / `< 16.67 ms` p99 CPU per 8-player room)
  - State broadcast cadence: `>= 20 Hz`
  - Gravity shift period: `15.0 s` (`900` ticks) with deterministic telegraph window (`2.0 s` / `120` ticks)
  - Shove elimination attribution window: `5.0 s` (`300` ticks)
  - Client render target: `60 FPS` across `>= 1280x720` viewports
  - Accessibility baseline: Keyboard-navigable menus, `>= 4.5:1` contrast, non-color indicators, reduced-motion toggle

## Development Workflow & Quality Gates

- Every non-trivial feature MUST start with a focused Spec Kit spec and plan aligned to this
  constitution before production code is written.
- Pull requests and feature completions MUST pass all automated gates before merge: TypeScript type
  checking, linting, unit tests, and relevant integration/browser/8-player checks.
- Any temporary relaxation of a measurable target or introduction of cross-boundary dependencies MUST
  be explicitly documented in the feature's `plan.md` Complexity Tracking table with justification and
  a removal path.
- Features MUST be verifiable locally via documented single-command startup and test scripts without
  requiring external cloud dependencies for MVP development.

## Governance

This constitution supersedes ad-hoc conventions and informal architecture decisions for Gravity Brawl.
All feature specifications, implementation plans, task lists, and code reviews MUST verify compliance
with the principles and measurable targets defined above.

Amendments MUST be proposed as a documented update to `.specify/memory/constitution.md`, reviewed
against existing specs/templates for impact, and versioned semantically:
- **MAJOR**: Removing, weakening, or incompatibly redefining a core principle (e.g., dropping server
  authority or removing the 15-second gravity shift rule).
- **MINOR**: Adding a new principle/section or materially expanding enforceable standards and budgets.
- **PATCH**: Clarifications, typo fixes, or non-semantic wording refinements.

Compliance is checked at `/speckit-plan` (Constitution Check gate), `/speckit-analyze`, and during PR
code review. Unjustified complexity or direct boundary violations MUST be resolved before merge.

**Version**: 1.0.0 | **Ratified**: 2026-11-30 | **Last Amended**: 2026-11-30
