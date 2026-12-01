# Data Model: Gravity Brawl

**Feature**: `001-gravity-brawl-arena` | **Date**: 2026-11-30
**Spec**: [spec.md](file:///C:/Users/seq_sanu/Projects/gravity-brawl/specs/001-gravity-brawl-arena/spec.md)

All entities live **in-memory** on the authoritative Colyseus server (with `packages/shared`
defining canonical TypeScript types/Zod schemas and `packages/game-core` holding pure simulation
state). No relational database is required for MVP.

---

## 1. Room & Match Lifecycle State Machine

```text
waiting ──(host starts OR matchmaking timer/solo start)──► countdown (3s)
   ▲                                                            │
   │ (private rematch OR public 10s rematch / Start with Bots)  ▼
match_results ◄──(any slot roundWins >= 3)──────────────── playing (15s gravity phases)
   │                                                            │ (<= 1 survivor remains)
   │                                                            ▼
   │                                                      round_results (3s)
   │                                                            │
   └──────────────(0 humans & 0 grace timers / idle / expired)► closed (disposed)
                                                                ▲
                                        (no slot >= 3) ─────────┘──► countdown (next round)
```

Valid `RoomPhase` enum: `'waiting' | 'countdown' | 'playing' | 'round_results' | 'match_results' | 'closed'`.

---

## 2. Core Entities & Schemas

### `RoomState` (Authoritative Server + Synchronized Colyseus Schema Subset)

| Field | Type | Visibility | Description |
|-------|------|------------|-------------|
| `roomId` | `string` | Public | Unique Colyseus room identifier |
| `visibility` | `'public' \| 'private'` | Public | Matchmaking vs. code-based private room |
| `roomCode` | `string \| null` | Public (if private) | 4-char uppercase code (`ABCDEFGHJKLMNPQRSTUVWXYZ23456789`) |
| `phase` | `RoomPhase` | Public | Current room lifecycle state |
| `hostSlot` | `number \| null` | Public | Slot index (`0..7`) of current human host |
| `roundNumber` | `number` | Public | 1-based current round counter |
| `phaseTimerTicks` | `number` | Public | Remaining ticks for `countdown` / `round_results` / matchmaking queue wait |
| `matchTargetWins` | `number` | Public | Constant `3` (first player to reach 3 round wins) |
| `winnerSlot` | `number \| null` | Public | Winning slot for `round_results` or `match_results` (`null` on draw) |
| `serverTick` | `number` | Public | Monotonic authoritative simulation tick counter |
| `gravity` | `GravityState` | Public | Current gravity direction, phase timer, warning flag |
| `slots` | `Map<slotIndex, PlayerSlot>` | Public (sans secret token) | Up to 8 participant slots (`0..7`) |
| `combatants` | `Map<slotIndex, CombatantState>` | Public | Per-round arena physics/combat state for slots `0..7` |
| `spectators` | `Map<sessionKey, SpectatorInfo>` | Public | Connected returning humans waiting for next round while a replacement bot finishes the active round |

### `PlayerSlot` (Slots `0..7`)

| Field | Type | Validation / Rules |
|-------|------|--------------------|
| `slotIndex` | `0..7` | Fixed canonical processing order |
| `participantType` | `'human' \| 'bot' \| 'empty'` | `empty` slots fill with `'bot'` only before a round starts |
| `displayName` | `string` | Trimmed, sanitized, `2..16` chars (`Pilot-XXXX` fallback) |
| `colorIndex` | `0..7` | Distinct vibrant sci-fi/cartoon palette index |
| `isHost` | `boolean` | True for at most one connected human slot |
| `roundWins` | `number` | Slot-owned non-negative integer; incremented whether occupied by human or temporary replacement bot; match ends when any slot reaches `>= 3` |
| `eliminations` | `number` | Total attributed knockouts across match for this slot |
| `connectionStatus` | `'connected' \| 'disconnected' \| 'bot'` | Tracks human connectivity |
| `graceRemainingTicks` | `number` | `600` ticks (`10.0 s`) countdown on unexpected disconnect |
| `reservedHumanSessionId` | `string \| null` | Server-only; links returning human if a replacement bot filled their slot after grace expiry |
| `reconnectTokenHash` | `string \| null` | Server-only SHA-256 hash of CSPRNG `reconnectToken` (never synced to clients, never logged; rotated on reconnect, cleared on explicit leave/disposal) |
| `spectatingActiveRound` | `boolean` | True when original human reconnected after a replacement bot started the current round |

### `CombatantState` (Pure Simulation State inside `packages/game-core`)

| Field | Type | Rules / Invariants |
|-------|------|--------------------|
| `slotIndex` | `0..7` | Matches `PlayerSlot.slotIndex` |
| `alive` | `boolean` | True while inside circular arena (`r <= arenaRadius`) and active |
| `x`, `y` | `number` | Finite 2D coordinates; arena center `(0, 0)` |
| `vx`, `vy` | `number` | Finite 2D velocity in world units/sec |
| `aimX`, `aimY` | `number` | Normalized unit aim vector (`aimX^2 + aimY^2 == 1`) |
| `dashActiveTicks` | `number` | Remaining active dash ticks (`0` when inactive) |
| `dashCooldownTicks` | `number` | Remaining ticks until next dash allowed |
| `shoveActiveTicks` | `number` | Remaining active shove window ticks |
| `shoveCooldownTicks` | `number` | Remaining ticks until next shove allowed |
| `shoveHitMask` | `number` | Bitmask of slots already hit by current shove activation (single-hit guarantee) |
| `lastShoverSlot` | `number \| null` | Attributed shover slot for elimination credit |
| `lastShoveTick` | `number \| null` | Server tick of last shove; valid within `300` ticks (`5.0 s`) |

### `GravityState`

| Field | Type | Rules / Invariants |
|-------|------|--------------------|
| `direction` | `'down' \| 'left' \| 'up' \| 'right'` | Phase 1 starts `'down'`; cycles clockwise every `900` ticks (`15.0 s`) |
| `nextDirection` | `'down' \| 'left' \| 'up' \| 'right'` | Precomputed next clockwise direction |
| `phaseElapsedTicks` | `0..899` | Resets to `0` at round start and every `900`-tick boundary |
| `warningActive` | `boolean` | `true` when `phaseElapsedTicks >= 780` (final `2.0 s`, seconds `13.0–15.0`) |

### `ActionInput` (Human & Bot Unified Command)

| Field | Type | Validation |
|-------|------|------------|
| `seq` | `number` | Monotonic client input sequence (optional/ignored by bot) |
| `moveX` | `number` | Finite number, clamped so `hypot(moveX, moveY) <= 1.0` |
| `moveY` | `number` | Finite number, clamped so `hypot(moveX, moveY) <= 1.0` |
| `aimX` | `number` | Finite number, normalized with `aimY` (fallback to previous aim if zero) |
| `aimY` | `number` | Finite number, normalized with `aimX` |
| `dash` | `boolean` | Edge-triggered / buffered intent |
| `shove` | `boolean` | Edge-triggered / buffered intent |

---

## 3. Disconnect, Reconnect Security, Bot Replacement & Disposal Transitions

| Scenario | Mid-Round (`playing`) | Between Rounds (`round_results` -> `countdown`) | Return Later in Active Round |
|----------|-----------------------|------------------------------------------------|------------------------------|
| Unexpected disconnect -> reconnect `<= 10 s` while alive | Validates & rotates `reconnectToken`; resumes control immediately | Participates normally in upcoming round | N/A |
| Unexpected disconnect -> reconnect `<= 10 s` after eliminated | Validates & rotates `reconnectToken`; enters as spectator for remainder of round | Participates normally in upcoming round | N/A |
| Unexpected disconnect -> grace (`10 s`) expires | If alive mid-round, combatant eliminated immediately; **no** mid-round bot added | If grace expired before next round starts, replacement bot fills slot **before** round begins; slot `roundWins` preserved and incremented if bot wins | Validates & rotates `reconnectToken`; enters as spectator for active round; reclaims human slot (retaining slot `roundWins`) before *following* round starts |
| Explicit Leave (`leave_room`) | Immediately invalidates `reconnectTokenHash`; combatant eliminated immediately; **no** mid-round bot added | Slot filled by bot before next round begins | Must rejoin via normal join flow if room is still in `waiting` |
| All humans leave / grace expires / rematch expires | Does **not** dispose while any human or `10 s` grace timer remains; disposes once `0` humans & `0` grace timers remain | Same disposal guard | Receives `room_error` / room-closed notice |

### Public Rematch, Private Host Transfer & Room Disposal Rules
- **Public `match_results` rematch voting**:
  - A connected human becomes ready by submitting `rematch_vote` (`ready: true`).
  - If **all currently connected humans** vote Rematch, the next match starts immediately (scores
    reset to `0`, vacant slots backfill with AI bots before Round 1 starts, max `8` combatants).
  - Any connected human who has voted Rematch may send `matchmaking_start_with_bots` to start early
    with the rematching humans and fill vacant slots with AI bots before the round starts.
  - If **some humans vote Rematch and others do not**, the room waits until the `10.0 s` (`600`-tick)
    timer expires, then starts with the rematching humans and fills vacant slots with AI bots before
    Round 1 starts.
  - If **zero humans vote Rematch** when the `10.0 s` timer expires, the room transitions to `closed`
    and disposes.
- **Private `match_results` host transfer**:
  - If the current host leaves during private `match_results`, host privileges transfer to the
    longest-connected remaining human who has voted Rematch.
  - If **no remaining human has voted Rematch** when the host leaves, the room retains the existing
    closure behavior (transitions to `closed` and disposes).
- **Explicit disposal guards**:
  - Empty `waiting` room (`0` connected humans and `0` active grace timers): dispose immediately.
  - Idle `waiting` room (`> 15 min` without match start): close and dispose.
  - Active match (`countdown`, `playing`, `round_results`): never dispose while `>= 1` human is
    connected, spectating, or within an active `10 s` grace timer; dispose once `0` humans and `0`
    active grace timers remain.
  - Completed private `match_results` room: dispose when all humans leave, when the host leaves with
    no human having voted Rematch, or after `120 s` inactivity.
