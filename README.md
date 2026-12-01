# Gravity Brawl

Real-time **8-player 2D zero-G multiplayer arena brawler** with rotating 15-second gravity shifts, authoritative 60 Hz Node/Colyseus server physics, and a Phaser 3 + Next.js web client.

## Architecture (npm Workspaces)

```text
packages/shared     ──► Shared TypeScript contracts, constants, Zod schemas & validation
packages/game-core  ──► Pure deterministic 60 Hz physics, gravity, combat, scoring & bot AI
apps/game-server    ──► Authoritative Colyseus WS server, Express matchmaking/private room APIs
apps/web            ──► Next.js App Router lobby/HUD/overlays + Phaser 3 interpolated arena canvas
```

## Prerequisites

- **Node.js** `>= 20.0.0`
- **npm** `>= 10.x`
- **Chromium** (for Playwright E2E tests): `npx --workspace=@gravity-brawl/web playwright install chromium`
- **No external database**: All active rooms, rosters, scores, and private room codes are held in-memory in `apps/game-server`.

## Environment Variables

### `apps/game-server`

| Variable | Default | Purpose |
| --- | --- | --- |
| `PORT` | `2567` | HTTP + WebSocket listen port |
| `CLIENT_ORIGIN` | `http://localhost:3000` | Allowed CORS origin for matchmaking API requests |
| `LOG_LEVEL` | `info` | Structured `pino` log level (tokens redacted automatically) |

### `apps/web`

| Variable | Default | Purpose |
| --- | --- | --- |
| `NEXT_PUBLIC_GAME_SERVER_URL` | `http://localhost:2567` | HTTP base URL for public/private room APIs |
| `NEXT_PUBLIC_GAME_WS_URL` | `ws://localhost:2567` | WebSocket URL for Colyseus room connections |

## Core Gameplay Defaults (`DEFAULT_GAME_CONFIG`)

- **Tick / Broadcast**: `60 Hz` server simulation, `20 Hz` state patch broadcast
- **Gravity Cycle**: `15.0 s` per direction (`Down -> Left -> Up -> Right`), with a `2.0 s` early warning
- **Capacity & Match Target**: Up to `8` combatants (human + AI bot backfill), **first to 3 round wins**
- **Knockout & Attribution**: Crossing outer arena radius (`560 px`) eliminates immediately; `5.0 s` shove attribution window
- **Reconnect Grace**: `10.0 s` (`600` ticks) unexpected-disconnect window before elimination and between-round bot replacement

## Controls

- **Move**: `W A S D` or Arrow Keys (Virtual Joystick on touch/narrow viewports)
- **Dash**: `Space` or `Shift` (or touch **DASH** button)
- **Aim & Shove**: Mouse aim + `E` or Left Click (auto-aims along movement on keyboard/touch + touch **SHOVE** button)
- **Settings**: Audio mute toggle, Reduced Motion toggle, and interactive Control Guide

## Local Commands

```bash
# Install dependencies
npm install

# Run game server + web client locally
npm run dev

# Build all workspaces
npm run build

# Static checks
npm run typecheck
npm run lint

# Automated tests
npm run test:unit         # Shared schemas + deterministic game-core physics/rules
npm run test:integration  # Colyseus room lifecycle, matchmaking, security, disposal & benchmarks
npm run test:e2e          # Playwright desktop, mobile (375x667), WCAG 2.1 AA, reconnect & FPS
```
