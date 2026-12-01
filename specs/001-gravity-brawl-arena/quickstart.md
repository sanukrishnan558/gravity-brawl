# Quickstart & Validation Guide: Gravity Brawl

**Feature**: `001-gravity-brawl-arena` | **Date**: 2026-11-30
**Spec**: [spec.md](file:///C:/Users/seq_sanu/Projects/gravity-brawl/specs/001-gravity-brawl-arena/spec.md) | **Plan**: [plan.md](file:///C:/Users/seq_sanu/Projects/gravity-brawl/specs/001-gravity-brawl-arena/plan.md)

This guide defines the local prerequisites, workspace commands, and end-to-end validation scenarios
to run once implementation tasks are completed.

---

## 1. Prerequisites

- **Node.js**: `>= 20.x` (verified `v24.18.0` in workspace)
- **npm**: `>= 10.x` (verified `11.16.0` in workspace)
- **Browsers for E2E**: Chromium installed via Playwright (`npx playwright install chromium`)
- **Database**: None required for MVP (all match/room state is in-memory on `apps/game-server`).

### Environment Variables

- `apps/game-server`:
  - `PORT` (default `2567`)
  - `CLIENT_ORIGIN` (default `http://localhost:3000`)
  - `LOG_LEVEL` (default `info`)
- `apps/web`:
  - `NEXT_PUBLIC_GAME_SERVER_URL` (default `http://localhost:2567`)
  - `NEXT_PUBLIC_GAME_WS_URL` (default `ws://localhost:2567`)

---

## 2. Planned Workspace Commands

```bash
# Install all workspace dependencies from repo root
npm install

# Typecheck & lint all packages and apps
npm run typecheck
npm run lint

# Run unit tests (shared Zod schemas + deterministic game-core physics/rules)
npm run test:unit

# Run Colyseus room integration + 8-combatant full-match simulation soak test
npm run test:integration

# Run Playwright browser E2E tests (desktop + mobile responsive + accessibility)
npm run test:e2e

# Start game server + web client locally in development mode
npm run dev
```

---

## 3. End-to-End Validation Scenarios

1. **Solo Quick Match & Bot Parity (`US1`, `US2`)**:
   - Open `http://localhost:3000`, enter display name `Nova`, click **Quick Play**, choose **Start with Bots** (or wait out queue timer).
   - Verify 8 total combatants spawn inside the circular arena (`1` human + `7` AI bots).
   - Verify gravity phase starts `Down`, displays the `2.0 s` warning at `13.0 s`, and activates `Left` at `15.0 s` without teleportation.
   - Complete rounds until the first combatant reaches `3` round wins and verify **Match Results** + **Rematch** resets scores to `0`.

2. **Private 4-Character Room Code Flow (`US3`, [http-api.md](file:///C:/Users/seq_sanu/Projects/gravity-brawl/specs/001-gravity-brawl-arena/contracts/http-api.md))**:
   - In Browser A, create a private room and note the 4-character code.
   - In Browser B, enter an invalid code (verify user-friendly error), then enter the valid code (verify both humans appear in the Waiting Room).
   - Host clicks **Start Match**; verify `6` AI bots backfill empty slots before Round 1 starts.

3. **Disconnect, Reconnect & Between-Round Bot Replacement (`US5`, [data-model.md](file:///C:/Users/seq_sanu/Projects/gravity-brawl/specs/001-gravity-brawl-arena/data-model.md))**:
   - Unexpectedly disconnect Browser B mid-round (do not click Leave Room):
     - Reconnect within `10 s` while alive -> resumes control.
     - Disconnect again and let `10 s` expire while alive -> combatant eliminated mid-round with **zero** replacement bot spawned during the active round.
     - Stay disconnected until next round starts -> replacement bot enters slot before the new round starts; reconnect mid-round -> joins as spectator and returns to active play in the following round.
   - Click **Leave Room** intentionally mid-round -> confirm immediate elimination/departure without `10 s` grace, invalidation of `reconnectToken`, and no mid-round bot added.

4. **Replacement-Bot Slot Scoring (`FR-019`, `FR-024`, [data-model.md](file:///C:/Users/seq_sanu/Projects/gravity-brawl/specs/001-gravity-brawl-arena/data-model.md))**:
   - Disconnect Browser B, let `10 s` grace expire before Round 2 starts so a replacement bot plays Round 2 in Browser B's slot, and verify when the bot wins Round 2 that `PlayerSlot.roundWins` increments on Browser B's slot.
   - Reconnect Browser B during Round 3 (spectates Round 3) and confirm Browser B retains the slot's accumulated `roundWins` upon reclaiming active control before Round 4 (and that any slot reaching `3` wins triggers `match_results`).

5. **Reconnect-Token Security (`FR-022`, [ws-protocol.md](file:///C:/Users/seq_sanu/Projects/gravity-brawl/specs/001-gravity-brawl-arena/contracts/ws-protocol.md))**:
   - Verify `session_assigned` issues a CSPRNG token stored only in `sessionStorage` and that synchronized Colyseus Schema snapshots and server logs never contain `reconnectToken` or `reconnectTokenHash`.
   - Reconnect once using token `T1`, capture rotated token `T2`, and verify replaying stale token `T1` (or an invalid token) is rejected with `INVALID_RECONNECT_TOKEN`.
   - Trigger explicit `leave_room` and verify token `T2` is permanently invalidated.

6. **Simultaneous Final Elimination Draw, Public Rematch & Private Host Transfer (`FR-018`, `FR-028`)**:
   - Run `npm run test:unit` and `npm run test:integration` to verify simultaneous final elimination on the same server tick produces `winnerSlot === null`, `isDraw === true`, and `0` additional `roundWins` for all slots.
   - In public `match_results`: verify immediate start when all connected humans submit `rematch_vote`, early start when a Rematch voter sends `matchmaking_start_with_bots`, `10.0 s` wait + bot backfill on partial votes, and room disposal when `0` humans vote Rematch at timer expiry.
   - In private `match_results`: verify host departure transfers host to the longest-connected human who voted Rematch, and closes the room if no human has voted Rematch.

7. **8-Combatant Automated Simulation & Room Disposal (`FR-034`, `SC-004`)**:
   - Run `npm run test:integration` and confirm the 8-combatant simulation reaches `3` round wins across multiple runs with `0` uncaught errors, `<= 8 ms` avg / `< 16.67 ms` p99 room tick CPU, exact winner agreement across all clients, and rooms do not dispose during active `10 s` reconnect grace windows while disposing cleanly once `0` humans and `0` grace timers remain.

8. **Responsive, Procedural Web Audio & Accessibility Checks (`FR-029`, `FR-030`, `SC-007`)**:
   - Run `npm run test:e2e` across `1280x720` (desktop) and `375x667` (mobile) viewports; verify keyboard-only menu focus traversal, touch controls visibility on mobile, non-color gravity direction icons, Reduced Motion toggle, and procedural Web Audio gravity/dash/shove SFX + Settings Mute toggle.
