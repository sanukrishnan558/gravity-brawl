# WebSocket / Colyseus Protocol Contract: Gravity Brawl

**Feature**: `001-gravity-brawl-arena` | **Date**: 2026-11-30

All message payloads are validated at runtime with **Zod** schemas exported from `packages/shared`.

---

## 1. Room Join Options (`client -> Colyseus matchMaker`)

```ts
JoinRoomOptionsSchema = z.object({
  displayName: z.string().trim().min(2).max(16),
  reconnectToken: z.string().min(32).max(128).optional(),
  mode: z.enum(['public', 'private_create', 'private_join', 'reconnect']),
  roomCode: z.string().trim().toUpperCase().regex(/^[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{4}$/).optional(),
});
```

- Server sanitizes `displayName` (strips control chars and HTML angle brackets; falls back to `Pilot-XXXX` if empty after sanitization or rejects explicit invalid input on form submission).
- **Reconnect Token Lifecycle**:
  - Issued as a 32-byte CSPRNG base64url token on initial join via private `session_assigned` message.
  - Stored client-side only in browser `sessionStorage` (keyed by `roomId`) and server-side only as a SHA-256 `reconnectTokenHash` in non-synchronized memory (never exposed in Colyseus Schema state, broadcasts, or logs).
  - Validated with `crypto.timingSafeEqual` on `mode: 'reconnect'`; **immediately rotated** upon successful reconnection (invalidating the prior token and emitting a fresh token via `session_assigned`).
  - Invalidated permanently on explicit `leave_room`, rotation, failed rate-limit abuse, or room disposal (`closed`).
- Server rejects joins when:
  - Room is in `closed` or active `playing`/`round_results`/`match_results` without a matching valid `reconnectToken` (`4003 MATCH_IN_PROGRESS`).
  - Presented `reconnectToken` is invalid, expired, or already rotated (`4001 INVALID_RECONNECT_TOKEN`).
  - Room already holds `8` occupied human slots (`4002 ROOM_FULL`).
  - Private room code does not exist (`4004 ROOM_NOT_FOUND`).

---

## 2. Client -> Server Messages

| Message Type | Payload Schema | Allowed Phases | Rate Limit & Validation |
|--------------|----------------|----------------|-------------------------|
| `player_input` | `{ seq: int >= 0, moveX: finite, moveY: finite, aimX: finite, aimY: finite, dash: boolean, shove: boolean }` | `playing` (alive human only) | Max `65` msgs/sec per client; clamp `hypot(moveX, moveY) <= 1`; normalize `(aimX, aimY)` |
| `host_start_match` | `{}` | `waiting` (host human only) | Max `5` msgs/sec; requires `>= 1` connected human; triggers pre-round bot backfill to `8` |
| `matchmaking_start_with_bots` | `{}` | `waiting` or public `match_results` (any human who has voted Rematch in `match_results`, or any human in `waiting`) | Max `5` msgs/sec; starts immediately with rematching/waiting humans and pre-round AI bot backfill to `8` |
| `rematch_vote` | `{ ready: boolean }` | `match_results` | Max `5` msgs/sec; `{ ready: true }` marks a connected human ready/voted for Rematch, and `{ ready: false }` withdraws an existing vote before a rematch starts. In public rooms: all currently connected humans voting `ready: true` starts the next match immediately; partial votes wait for `10.0 s` expiry then start with remaining Rematch voters + bot backfill; `0` active Rematch votes at expiry closes the room. Resets slot `roundWins` to `0` on rematch start |
| `leave_room` | `{}` | Any | Explicit intentional departure (distinct from unexpected network disconnect): immediately invalidates `reconnectTokenHash`, vacates/eliminates slot without `10 s` grace, transfers host (`waiting` -> longest-connected human; private `match_results` -> longest-connected Rematch voter, or closes room if none voted Rematch), never spawns mid-round bot |

Malformed payloads, non-finite floats (`NaN`, `Infinity`), oversized frames (`> 1 KB`), or unauthorized phase actions are dropped safely and optionally logged without throwing room errors.

---

## 3. Server -> Client Messages & Synchronized State

### Synchronized State (`20 Hz` Colyseus Schema Delta)
- Room metadata (`GravityBrawlSchema`): `roomId`, `visibility`, `roomCode`, `phase`, `hostSlot`, `roundNumber`, `phaseTimerTicks`, `matchTargetWins`, `winnerSlot`, `serverTick`.
- `gravity` (`GravitySchema`): `direction`, `nextDirection`, `phaseElapsedTicks`, `warningActive`.
- `slots[0..7]` (`PlayerSlotSchema`): `slotIndex`, `participantType`, `displayName`, `colorIndex`, `isHost`, `roundWins`, `eliminations`, `connectionStatus`, `graceRemainingTicks`, `spectatingActiveRound`. *(Secret `reconnectTokenHash` and `reservedHumanSessionId` live only in server memory and are strictly excluded from Schema sync.)*
- `combatants[0..7]` (`CombatantSchema`): `slotIndex`, `alive`, `x`, `y`, `vx`, `vy`, `aimX`, `aimY`, `dashCooldownTicks`, `shoveCooldownTicks`, `dashActive`, `shoveActive`.
- `spectators` (`Map<sessionKey, SpectatorSchema>`): `sessionKey`, `slotIndex`, `displayName`.

### Reliable Discrete Events (`room.send` / `room.broadcast`)

| Event Type | Payload | Purpose |
|------------|---------|---------|
| `session_assigned` | `{ slotIndex: number, reconnectToken: string, isSpectator: boolean }` | Sent privately to joining/reconnecting client |
| `combat_event` | `{ tick: number, kind: 'dash' \| 'shove_hit' \| 'eliminated', sourceSlot: number, targetSlot?: number }` | Drives colorful VFX/SFX without trusting client predictions |
| `gravity_warning` | `{ tick: number, nextDirection: GravityDirection, activatesInTicks: number }` | Redundant visual/audio cue trigger at tick `780` |
| `round_ended` | `{ roundNumber: number, winnerSlot: number \| null, isDraw: boolean, standings: Array<{ slotIndex, roundWins, eliminations }> }` | Populates Round Results overlay |
| `match_ended` | `{ winnerSlot: number, finalStandings: Array<{ slotIndex, displayName, roundWins, eliminations }> }` | Populates Match Results & Rematch flow |
| `room_error` | `{ code: string, message: string }` | User-friendly rejection feedback |
