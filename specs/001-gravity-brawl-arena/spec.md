# Feature Specification: Gravity Brawl — 8-Player 2D Multiplayer Arena Brawler

**Feature Branch**: `001-gravity-brawl-arena`
**Created**: 2026-11-30
**Status**: Draft
**Input**: User description: "Create the complete product specification for Gravity Brawl, an 8-player browser-based 2D multiplayer arena brawler..."

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Core 8-Player Arena Combat & 15-Second Gravity Shifts (Priority: P1)

A player enters a match on a floating circular 2D arena alongside up to seven other combatants
(human players and/or AI bots). Each player moves freely across the arena, uses a directional
**Dash** for quick evasion or pursuit, and uses a directional **Shove** to knock opponents backward.
The first gravity phase begins when the round starts; each gravity phase lasts 15 seconds in total,
with a 2-second visual and audio warning during the final 2 seconds (seconds 13–15) before the new
gravity direction activates at the 15-second boundary (cycling through Down, Left, Up, and Right)
and continuously accelerates players in that direction without ever teleporting characters. Any
player pushed or pulled outside the circular arena boundary is eliminated for the round; the last
surviving player wins the round, draws award zero points and do not count as wins, and the first
player to reach 3 round wins wins the match.

**Why this priority**: This is the core gameplay loop that defines Gravity Brawl. Without smooth
8-player movement, dash/shove combat, deterministic 15-second gravity shifts, boundary elimination,
and first-player-to-reach-3-round-wins progression, there is no playable game.

**Independent Test**: Can be fully tested by launching an 8-combatant match (1 human + 7 AI bots,
or an automated 8-bot simulation) and playing through multiple 15-second gravity phases until the
first player reaches 3 round wins.

**Acceptance Scenarios**:

1. **Given** an active round with 8 combatants inside the circular arena, **When** a player issues
   movement, dash, or shove actions, **Then** the authoritative server resolves movement velocity,
   dash burst, shove knockback impulse, and cooldowns identically for all participants without
   allowing client-side position overrides.
2. **Given** an active round whose first gravity phase started at round start and reaches second 13
   of a 15-second phase, **When** the final 2 seconds of the phase begin, **Then** all clients
   display a clear 2-second warning showing the upcoming gravity direction while the current gravity
   remains active until the 15-second boundary.
3. **Given** a 15-second gravity phase reaches its 15-second boundary, **When** the new gravity
   direction activates, **Then** player velocities accelerate smoothly in the new direction
   (`Down → Left → Up → Right`) and no character is teleported or snapped to a different position.
4. **Given** a combatant crosses outside the circular arena boundary (due to gravity, shove knockback,
   or movement), **When** the server detects the out-of-bounds state, **Then** that combatant is
   marked eliminated for the current round, remaining survivor count decrements, and elimination
   credit is attributed if an opponent shoved them within the attribution window.
5. **Given** only 1 combatant remains alive in a round, **When** the round ends, **Then** that
   survivor receives 1 round win; if they now have 3 round wins, the match concludes immediately,
   otherwise a fresh round begins with all 8 participants respawned safely inside the arena.

---

### User Story 2 - Main Menu, Player Identity & Solo-Capable Public Matchmaking (Priority: P1)

A player opens Gravity Brawl in a desktop or mobile browser, enters or edits their display name on
the main menu, and chooses **Quick Play (Public Matchmaking)**. Anywhere from 1 to 8 human players
may enter a shared match room; if fewer than 8 human players are available when the matchmaking
queue timer expires (or a solo player chooses to start), the server backfills all remaining empty
slots with AI bots before the match starts, using the exact same action interface as human players.

**Why this priority**: Players must be able to identify themselves and get into a live match within
seconds—even as a single player testing or playing alone—making public matchmaking plus bot backfill
essential for the playable MVP.

**Independent Test**: Can be tested by opening a fresh browser session, setting a display name,
clicking Public Matchmaking alone (verifying bot backfill to 8 combatants) and with a second
browser session (verifying both humans enter the same public match).

**Acceptance Scenarios**:

1. **Given** a new visitor on the main menu, **When** they enter a valid display name (2–16
   characters) and select Public Matchmaking, **Then** their identity is preserved for the session
   and they are placed into an open public room or a newly created one.
2. **Given** 1 to 7 human players are waiting in a public matchmaking queue, **When** the queue wait
   window completes (or a solo player confirms starting with bots), **Then** empty slots up to 8
   total combatants are filled by AI bots and the match begins cleanly.
3. **Given** an active match containing both human players and AI bots, **When** bots make movement,
   dash, or shove decisions, **Then** bots obey the exact same cooldowns, speed limits, and action
   interfaces as human players.

---

### User Story 3 - Private Rooms with 4-Character Codes & Waiting Room Flow (Priority: P2)

A player wants to play with specific friends, so they select **Create Private Room** from the main
menu. The system creates a private room with a unique 4-character room code and opens a Waiting Room
displaying the code, connected human players, bot-fill status for remaining slots, and a host
**Start Match** control. Friends enter the 4-character code via **Join Private Room** to enter the
same waiting room. When the host starts the match (with 1–8 human players present), empty slots up
to 8 are filled with AI bots and the match starts.

**Why this priority**: Private rooms with short shareable codes are critical for social multiplayer
testing and group play, while remaining decoupled from public matchmaking.

**Independent Test**: Can be tested by creating a private room in Browser A, copying the 4-character
code, joining from Browser B, verifying both players appear in the waiting room, and starting the
match with bots filling the remaining 6 slots.

**Acceptance Scenarios**:

1. **Given** a player on the main menu, **When** they create a private room, **Then** they enter a
   waiting room displaying a 4-character uppercase code and are designated room host.
2. **Given** an existing private waiting room with fewer than 8 humans, **When** another player
   submits the matching 4-character code (case-insensitive entry normalized to uppercase), **Then**
   they join that waiting room and all connected participants see the updated roster.
3. **Given** a private waiting room with 1 to 8 human players, **When** the host triggers Start
   Match, **Then** the server fills any empty slots up to 8 with AI bots and transitions all clients
   from waiting room into Round 1 countdown.
4. **Given** a player enters a non-existent, expired, or already-full (8/8) room code, **When** they
   submit the join request, **Then** the system displays a clear, non-crashing error message and
   keeps the player on the join screen to retry.

---

### User Story 4 - Gameplay HUD, Colorful Sci-Fi/Cartoon Experience, Results & Rematch (Priority: P2)

Throughout gameplay, players experience a vibrant, colorful sci-fi/cartoon arena with expressive
visual effects and a clear HUD showing each participant's alive/eliminated status, remaining survivor
count, current gravity direction, 15-second gravity countdown, 2-second pre-shift warning, round
scores toward 3 wins, and Dash/Shove cooldown indicators. At the end of each round, a brief Round
Results overlay announces the round winner and updated scores. When a player reaches 3 round wins,
the Match Results screen displays the champion, final standings, and actions to **Rematch** or
**Return to Main Menu**.

**Why this priority**: Clear HUD telemetry (especially the 2-second gravity warning and cooldowns) and
polished round/match transitions are essential for players to understand match state and keep
playing consecutive matches effortlessly.

**Independent Test**: Can be tested by playing or simulating a complete match to 3 round wins and
verifying HUD updates during combat, Round Results between rounds, Match Results at 3 wins, and
successful score reset on Rematch.

**Acceptance Scenarios**:

1. **Given** a player is in an active round, **When** combat progresses, **Then** the HUD displays
   alive/eliminated player status, remaining survivors count, active gravity direction icon/arrow,
   countdown to next gravity change, current round score tally (target: 3), and Dash/Shove
   cooldown readiness.
2. **Given** a round concludes, **When** the server transitions to Round Results, **Then** all
   clients see the round winner (or draw notice) and current round scores before automatically
   starting the next round (or advancing to Match Results if a player reached 3 wins).
3. **Given** a match has concluded with a 3-win champion, **When** players choose Rematch in the
   Match Results screen, **Then** human participants return to a ready/waiting state in the same room
   with scores reset to zero and can begin a new match without recreating the room code.

---

### User Story 5 - Disconnection, Reconnection, Accessibility & Responsive Design (Priority: P3)

If a human player temporarily loses connection during a match, the server handles the interruption
gracefully without stalling or crashing the room, preserves a 10-second reconnection grace period
while keeping the combatant under normal physics, and cleans up abandoned slots or empty rooms
automatically. If a player reconnects before the next round starts, they participate in that round;
if their grace period expires before the next round begins, a bot fills their slot before the round
starts (never mid-round) to keep up to 8 total combatants, and the returning player spectates the
active round before rejoining on the following round. Both desktop browsers (primary target) and
mobile devices render a responsive, legible interface with keyboard menu navigation, high-contrast
non-color-only gravity/status indicators, and a reduced-motion option.

**Why this priority**: Graceful disconnect/reconnect handling, responsive adaptation, and
accessibility ensure reliable real-world multiplayer sessions and inclusive play without blocking
early core gameplay validation.

**Independent Test**: Can be tested by disconnecting a connected client mid-round and reconnecting
within vs. after the grace window, plus verifying keyboard-only menu navigation and responsive HUD
layout at desktop (`1280x720`) and mobile (`390x844`) viewport sizes.

**Acceptance Scenarios**:

1. **Given** a human player disconnects during an active round, **When** they reconnect with their
   session token within the 10-second grace period, **Then** they regain active control if their
   combatant survived normal game physics during the grace window, or rejoin as a spectator until the
   next round if their combatant was eliminated in the meantime.
2. **Given** a disconnected player's 10-second grace period expires while their combatant is still
   alive mid-round or before the next round starts, **When** the timeout elapses, **Then** any
   still-alive active combatant is eliminated for the current round without spawning a mid-round
   replacement bot, an AI bot fills the slot only before the next round starts (maintaining at most
   8 total combatants) if the player has not reconnected, a returning player whose slot has an active
   bot rejoins as a spectator until the following round, and empty rooms are disposed cleanly when
   all humans leave.
3. **Given** a player uses keyboard-only navigation on menus or activates reduced-motion mode,
   **When** they navigate screens or observe gravity shifts, **Then** every menu action is reachable
   via keyboard with clear focus indicators, gravity shifts retain directional arrows/text cues
   independent of color, and intense camera shake/flash effects are suppressed.
4. **Given** a player accesses the game on a mobile viewport, **When** viewing menus, waiting room,
   or the arena, **Then** no HUD elements clip or overlap the arena view and touch controls allow
   movement, dash, and shove.

---

### Edge Cases

- **Simultaneous final elimination**: If the last two (or more) surviving players fall outside the
  arena boundary on the exact same server simulation tick, the round MUST resolve as a draw (zero
  points awarded) and advance cleanly to a fresh round rather than arbitrarily picking a winner.
- **Gravity shift during active dash or shove**: If the 15-second gravity change occurs mid-dash or
  while a player is experiencing shove knockback, the new gravity vector MUST blend smoothly into the
  player's velocity on subsequent ticks without canceling active cooldowns or teleporting anyone.
- **Invalid or expired room codes**: Joining with fewer/more than 4 characters, unrecognized
  characters, an expired room code, or a room that is already full (8/8) or already in active play
  MUST return a clear, actionable error message and leave room state untouched.
- **Host disconnects in waiting room**: If the host of a private waiting room leaves or disconnects
  before starting, host authority MUST transfer automatically to the longest-connected remaining
  human player; if no humans remain, the room MUST close and release resources.
- **Last human leaves an active match**: If all human players leave or fail to reconnect after the
  10-second grace period (leaving only bots), the room MUST terminate cleanly rather than running
  endlessly.
- **Disconnected player between rounds**: If a disconnected human reconnects before the next round
  starts, they MUST participate in that round; if their 10-second grace period expires before the
  next round starts, an AI bot MUST fill their slot before the round begins (maintaining at most 8
  total combatants, with no mid-round bot additions), and if the original player reconnects while
  the replacement bot is playing an active round, the player MUST rejoin as a spectator and become
  eligible to participate in the following round.
- **Duplicate/rapid action spamming or malformed inputs**: Rapidly pressing Dash/Shove while on
  cooldown, sending out-of-bounds movement vectors, or sending action messages while eliminated or
  during round-results screens MUST be ignored/rejected safely by the server.
- **Reconnection after match end**: If a player tries to reconnect after their room has finished and
  disposed, the client MUST receive a friendly room-closed notice and return safely to the main menu.
- **Name sanitization**: Blank names, whitespace-only names, overly long strings (>16 chars), or
  unsafe markup characters in player names MUST be trimmed/sanitized or rejected with inline feedback.

## Requirements *(mandatory)*

### Functional Requirements

#### Identity, Navigation & Room Lifecycle

- **FR-001**: System MUST provide a Main Menu allowing players to enter or edit a display name
  (2–16 sanitized characters, with a sensible default fallback name) and persist it for their
  browser session.
- **FR-002**: Main Menu MUST provide clear entry points for Public Matchmaking, Create Private Room,
  Join Private Room (4-character code), and Accessibility/Control settings (including Reduced
  Motion toggle and control guide).
- **FR-003**: System MUST support 1–8 human players per match room while strictly capping total
  active combatants in every match at 8 (bots MAY fill unoccupied slots before a round starts;
  replacement bots MUST NOT be introduced during an active round).
- **FR-004**: System MUST support Public Matchmaking that pairs queued human players into open
  rooms up to 8 humans and backfills remaining empty slots with AI bots before the round starts
  after a bounded wait window (or when a solo player elects to start immediately with bots) so 1
  human player can always play.
- **FR-005**: System MUST support Private Rooms identified by unique 4-character uppercase codes
  using an unambiguous alphanumeric alphabet (excluding lookalike characters such as `0`/`O` and
  `1`/`I`).
- **FR-006**: Private Room flow MUST include a Waiting Room showing the 4-character code (with copy
  action), connected human players, host indicator, remaining bot-fill count, and a host-only
  Start Match button (available with 1–8 human players) plus Leave Room control.
- **FR-007**: System MUST validate room join requests and return user-friendly errors for invalid
  code format, unknown/closed room, full room (8/8), or match already in progress.
- **FR-008**: System MUST transfer private waiting room host privileges automatically to the next
  longest-connected human player if the current host leaves, and MUST dispose empty rooms promptly.

#### Authoritative Arena Simulation, Gravity & Combat

- **FR-009**: The game server MUST be strictly authoritative for all simulation state, physics
  integration, cooldown enforcement, collision detection, gravity transitions, eliminations, round
  scores, and match winners.
- **FR-010**: The arena MUST be a floating circular 2D playfield with well-defined safe spawn
  positions inside the perimeter for all 8 combatants at the start of every round.
- **FR-011**: Simulation MUST advance on a deterministic fixed timestep using consistent tick-based
  timers so combat physics and gravity cycles behave uniformly regardless of client frame rates.
- **FR-012**: The first gravity phase MUST begin when the round starts, and each gravity phase MUST
  last 15.0 seconds in total before activating the next gravity direction at the 15-second boundary
  in a deterministic cycle (`Down → Left → Up → Right → Down`).
- **FR-013**: During the final 2.0 seconds of each 15.0-second gravity phase (seconds 13.0–15.0),
  the server MUST enter a telegraph warning state broadcasting the upcoming gravity direction to all
  clients and bots while keeping the current gravity direction active until the 15-second boundary.
- **FR-014**: Gravity MUST continuously modify player velocity during each phase and MUST transition
  without teleporting, snapping, or resetting player positions.
- **FR-015**: Players MUST be able to control continuous directional movement, trigger a directional
  **Dash** (short high-speed burst with server-enforced cooldown), and trigger a directional
  **Shove** (short-range directional knockback impulse against opponents within arc/range, with
  server-enforced cooldown).
- **FR-016**: Server collision handling MUST resolve player-to-player collisions and shove impacts
  deterministically without high-speed dash tunneling through targets or boundary checks.
- **FR-017**: Any combatant whose position moves beyond the circular arena boundary MUST be
  immediately eliminated for the current round, with last-shover elimination attribution tracked
  within a 5.0-second knockback attribution window.
- **FR-018**: A round MUST end when 1 survivor remains (awarding 1 round win to that survivor) or
  0 survivors remain on the same simulation tick (a draw awarding 0 points and counting as a win
  for no player).
- **FR-019**: Match progression MUST follow a first-player-to-reach-3-round-wins rule: as soon as
  any player reaches 3 round wins, that player wins the match immediately and the room transitions to
  Match Results.

#### AI Bots & Input Security

- **FR-020**: AI bots MUST interact with the match simulation exclusively through the exact same
  normalized action interface (movement vector, aim direction, dash trigger, shove trigger) used by
  human players.
- **FR-021**: AI bots MUST obey identical movement speeds, gravity forces, dash/shove cooldowns,
  and boundary elimination rules as human players, with zero privileged state manipulation.
- **FR-022**: Server MUST validate, clamp, and rate-limit all incoming player inputs (discarding
  malformed payloads, non-finite numbers, or actions emitted outside active combat or while
  eliminated) without disrupting room stability.

#### Disconnection & Reconnection

- **FR-023**: Server MUST track explicit room lifecycle phases (`waiting`, `countdown`, `playing`,
  `round_results`, `match_results`, `closed`) and reject invalid phase actions cleanly.
- **FR-024**: If a human player disconnects during an active round, the server MUST preserve their
  session slot for a 10-second reconnection grace period during which the disconnected combatant
  remains in the arena subject to normal game physics (gravity, collisions, and boundary
  elimination). If the combatant is eliminated during the grace period, the returning player rejoins
  as a spectator until the next round; if the 10-second grace period expires while the combatant is
  still alive, the server MUST eliminate that combatant for the round (without replacing or adding
  bots during an active round). Between rounds, if the disconnected player reconnects before the
  next round starts, the server MUST allow them to participate in that round; if their 10-second
  grace period expires before the next round starts, the server MUST fill their slot with an AI bot
  before the round begins while maintaining a maximum of 8 total combatants. If the original human
  player reconnects while that replacement bot is participating in an active round, the player MUST
  rejoin as a spectator and become eligible to participate in the following round (until the match
  ends or all humans depart).

#### Presentation, HUD, Accessibility & Responsiveness

- **FR-025**: The game MUST present a vibrant, colorful sci-fi/cartoon visual identity across menus,
  arena, player characters, dash/shove feedback, and gravity telegraphs.
- **FR-026**: During active gameplay, the HUD MUST clearly display: each player's name and
  alive/eliminated status, remaining survivor count, active gravity direction, countdown to next
  gravity change, prominent 2-second gravity shift warning with upcoming direction, round scores
  (progress toward 3 wins), and Dash/Shove cooldown indicators.
- **FR-027**: Between rounds and at match end, the UI MUST display Round Results (round winner,
  eliminations, current round standings) and Match Results (match champion, final stats, **Rematch**
  button, and **Main Menu** button).
- **FR-028**: Selecting **Rematch** from Match Results MUST reset all round scores to zero, keep
  participating human players together in the room's waiting/ready flow, backfill bots as needed on
  start, and launch a fresh match.
- **FR-029**: Interface MUST prioritize desktop browsers (full keyboard/mouse controls and
  widescreen/standard 16:9 framing) while adapting responsively to mobile viewports with legible HUD
  scaling and touch-friendly movement/dash/shove controls.
- **FR-030**: Menus and HUD MUST meet baseline accessibility standards: full keyboard navigation with
  visible focus states, minimum 4.5:1 text contrast, directional arrows/icons/text alongside color
  cues for gravity shifts and player status, and a Reduced Motion setting that tones down screen
  shake and flashing effects.

#### Automated Verification Scope

- **FR-031**: Product verification MUST include automated unit tests for pure game rules (15s
  gravity phase timing, 2s warning window, movement/dash/shove physics, cooldowns, boundary
  elimination, draw rules, and first-player-to-reach-3-round-wins progression).
- **FR-032**: Product verification MUST include automated integration tests covering room creation,
  4-character code joining, matchmaking, input validation, disconnect/reconnect grace handling, and
  room cleanup.
- **FR-033**: Product verification MUST include automated browser end-to-end tests covering main
  menu name entry, waiting room flow, arena launch, and HUD state visibility.
- **FR-034**: Product verification MUST include an automated 8-player multiplayer simulation using
  AI bots (and/or simulated clients totaling 8 combatants) running a full match until the first
  player reaches 3 round wins and verifying zero unhandled errors, deterministic rule compliance, and
  consistent final match state.

### Key Entities *(include if feature involves data)*

- **Player**: A match participant (human or AI bot) with session ID, display name (2–16 chars),
  control type (`human` or `bot`), host flag, round wins count, connection status, and combatant
  slot index (0–7).
- **CombatantState**: Per-round arena state for a player: 2D position, 2D velocity, aim direction,
  alive/eliminated status, dash cooldown/active timer, shove cooldown/active timer, and last-shover
  attribution reference with timestamp.
- **ActionInput**: Normalized player or bot command containing directional movement axes, aim vector,
  dash request, and shove request.
- **Room**: A multiplayer session container with unique ID, visibility (`public` or `private`),
  optional 4-character join code, lifecycle phase, up to 8 player slots, and host reference.
- **GravityState**: Current active gravity direction (`down`, `left`, `up`, `right`), phase elapsed
  timer (0–15.0s, starting at 0 when the round begins and resetting at each 15-second boundary),
  warning active flag (final 2.0s of the phase, seconds 13.0–15.0), and upcoming gravity direction.
- **Match / Round**: Match tracks the first-player-to-reach-3-round-wins progression across
  sequential Rounds; each Round tracks surviving count, elimination order, round winner (or
  0-point draw), and round summary.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: A solo or group player can enter a display name and start a playable 8-combatant
  (human + bot backfill) match in under 15 seconds from the main menu.
- **SC-002**: Private room creation and joining via 4-character code succeeds in under 3 seconds per
  join under normal network conditions, with 100% rejection of invalid, expired, or full-room
  attempts accompanied by clear user-facing error messages.
- **SC-003**: Each gravity phase begins on round start and lasts 15.0 seconds (+/- 0.1s) in total,
  displaying the 2.0-second warning during its final 2 seconds (seconds 13.0–15.0) and activating
  the new gravity direction at the 15.0-second boundary across 100% of active round transitions,
  with zero instances of character teleportation.
- **SC-004**: In an automated 8-player full-match simulation (until the first player reaches 3 round
  wins), 100% of matches complete cleanly with valid elimination attribution, consistent winner
  reporting across all participants, and zero unhandled server errors or simulation stalls.
- **SC-005**: Gameplay maintains smooth visual responsiveness (targeting 60 frames per second on
  standard desktop browsers) while the authoritative server processes each 8-player simulation step
  within its real-time frame budget without noticeable lag spikes.
- **SC-006**: 100% of AI bot actions pass through the identical input validation and action-cooldown
  pipeline as human players, with zero verified instances of bots exceeding human speed or cooldown
  limits.
- **SC-007**: All core menu and HUD flows render without clipping or overlapping on both standard
  desktop (`1280x720`+) and mobile (`375x667`+) viewports, pass keyboard-only menu navigation, and
  maintain >= 4.5:1 text contrast with non-color-only gravity shift cues.
- **SC-008**: Players can complete a full match to 3 round wins, view Match Results, and launch a
  Rematch back into Round 1 in under 10 seconds without re-entering a room code.

## Assumptions

The following practical MVP assumptions resolve product ambiguities while keeping scope focused:

- **Gravity Cycle Order & Phase Structure**: Each round begins immediately in Phase 1 with `Down`
  gravity; each phase lasts 15.0 seconds total (including the 2.0-second warning during seconds
  13.0–15.0) and activates the next clockwise direction (`Down → Left → Up → Right → Down`) at the
  15.0-second boundary. *(Ambiguity resolved: prompt specified the four directions without
  explicitly stating sequence, starting direction, or whether the 2-second warning sat inside or
  outside the 15-second phase.)*
- **Arena Geometry & Perspective**: The floating circular arena uses a 2D top-down/orthographic
  view where lateral gravity pulls combatants across the circular surface toward the active
  directional edge, rather than a side-scrolling platformer view. *(Ambiguity resolved: top-down 2D
  makes `Up/Down/Left/Right` gravity symmetric and readable on a circular arena.)*
- **Simultaneous Elimination Draw Rule**: If the final remaining survivors fall outside the arena on
  the exact same simulation tick, the round is declared a draw awarding 0 points (not counting as a
  win for any player) and another round begins immediately. *(Ambiguity resolved: prevents arbitrary
  tie-breaking on simultaneous ring-outs.)*
- **Bot Backfill Timing & Private Start**: Private room hosts can launch a match with anywhere from
  1 to 8 human players, automatically filling remaining empty slots with AI bots before a round
  starts to reach 8 combatants. Public matchmaking waits briefly (e.g., 10 seconds) for additional
  humans before backfilling empty slots with bots, and offers an immediate "Start with Bots" option
  for solo players. Bots only fill unoccupied or expired-disconnect slots before a round begins and
  never replace or join mid-round during an active round. *(Ambiguity resolved: ensures solo players
  are never stuck waiting indefinitely while keeping active rounds fair.)*
- **Identity Without Accounts**: Display names are session/browser-stored without user accounts,
  passwords, external sign-in, persistent leaderboards, or progression inventories.
- **Reconnection Grace Window**: Disconnected human players receive a 10-second reconnection grace
  period mid-round while their combatant remains subject to normal arena physics; if eliminated
  before reconnecting, they rejoin as a spectator until the next round, and if still alive when the
  10-second grace period expires, they are eliminated for that round without mid-round bot
  replacement. If they reconnect before the next round starts, they participate in that round; if
  their 10-second grace period expires before the next round starts, a replacement bot fills the slot
  before the round begins (max 8 total combatants), and if the original player reconnects while the
  replacement bot is active in a round, they spectate that round and become eligible to participate
  in the following round.
- **Room Code Format**: 4-character room codes use uppercase letters/digits omitting `0/O` and `1/I`
  for unambiguous sharing.
- **Desktop Priority with Mobile Responsiveness**: Keyboard + mouse/directional keys are the primary
  desktop control scheme; mobile browsers receive responsive layout scaling plus basic on-screen
  touch controls for movement, dash, and shove.
- **Explicit MVP Non-Goals**: No monetization, cosmetics store, player accounts, ranked MMR,
  voice/text chat, custom map builders, or alternative game modes are included in MVP.
