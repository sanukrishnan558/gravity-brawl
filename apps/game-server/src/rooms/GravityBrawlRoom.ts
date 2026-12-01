import { Room, ServerError, type AuthContext, type Client } from "colyseus";
import {
  ClientMessageType,
  DEFAULT_GAME_CONFIG,
  EmptyMessageSchema,
  PlayerInputSchema,
  RematchVoteSchema,
  ServerEventType,
  clampMoveVector,
  normalizeAimVector,
  sanitizeDisplayName,
  type ActionInput,
  type CombatantSnapshot,
  type GameConfig,
  type MatchEndedEvent,
  type RoomPhase,
  type RoomVisibility,
  type RoundEndedEvent
} from "@gravity-brawl/shared";
import {
  createInitialMatchState,
  createSeededRng,
  decideBotAction,
  evaluateRoundOutcome,
  resetRoundState,
  stepSimulation,
  type MatchSimulationState,
  type SeededRng
} from "@gravity-brawl/game-core";
import {
  CombatantSchema,
  GravityBrawlSchema,
  PlayerSlotSchema,
  SpectatorSchema,
  type ServerSlotAuthRecord
} from "./SchemaState.js";
import { ReconnectManager } from "./ReconnectManager.js";
import { createLogger, type TickMetricsTracker } from "../observability/logger.js";
import type { RoomRegistry } from "./RoomRegistry.js";
import type pino from "pino";

export interface RoomCreateOptions {
  visibility?: RoomVisibility;
  roomCode?: string;
  configOverrides?: Partial<GameConfig>;
  logger?: pino.Logger;
  tickMetrics?: TickMetricsTracker;
  registry?: RoomRegistry;
  seed?: number;
  autoStartDelayTicks?: number;
  /** Test-only wall-clock simulation interval override (still advances fixed 1/60s ticks). */
  simulationIntervalMs?: number;
  /** Test-only batch of deterministic 1/60s ticks per wall interval to accelerate long soak tests. */
  testTicksPerInterval?: number;
}

export interface ClientJoinOptions {
  displayName?: string;
  mode?: "public" | "private_create" | "private_join" | "reconnect";
  roomCode?: string;
  reconnectToken?: string;
}

interface InputRateState {
  windowStartMs: number;
  count: number;
  moveX: number;
  moveY: number;
  aimX: number;
  aimY: number;
  dashQueued: boolean;
  shoveQueued: boolean;
  lastSeq: number;
}

const MAX_INPUT_MSGS_PER_SEC = 65;

export class GravityBrawlRoom extends Room<GravityBrawlSchema> {
  public config: GameConfig = { ...DEFAULT_GAME_CONFIG };
  protected logger: pino.Logger = createLogger();
  protected tickMetrics?: TickMetricsTracker;
  protected registry?: RoomRegistry;
  protected simState!: MatchSimulationState;
  protected rng!: SeededRng;
  protected slotAuth: ServerSlotAuthRecord[] = [];
  protected clientInputs = new Map<string, InputRateState>();
  protected cachedBotInputs: ActionInput[] = [];
  protected accumulatorMs = 0;
  protected patchTickCounter = 0;
  protected phaseTicksRemaining = 0;
  protected waitingIdleTicksRemaining = 0;
  protected privateCompletedTicksRemaining = 0;
  protected fixedWallIntervalMs: number | null = null;
  protected testTicksPerInterval = 1;
  protected reconnectManager = new ReconnectManager(5);
  protected slotOriginalNames: string[] = [];

  override onCreate(options: RoomCreateOptions = {}): void {
    this.config = { ...DEFAULT_GAME_CONFIG, ...(options.configOverrides ?? {}) };
    this.logger = options.logger ?? createLogger();
    this.tickMetrics = options.tickMetrics;
    this.registry = options.registry;
    this.rng = createSeededRng(options.seed ?? Math.floor(Math.random() * 0xffffffff));
    this.maxClients = this.config.maxSlots;
    this.autoDispose = false;

    const schema = new GravityBrawlSchema();
    schema.roomId = this.roomId;
    schema.visibility = options.visibility ?? "public";
    schema.roomCode = options.roomCode ?? "";
    schema.phase = "waiting";
    schema.matchTargetWins = this.config.matchTargetWins;
    this.setState(schema);

    this.registry?.registerRoom(
      this.roomId,
      schema.visibility as RoomVisibility,
      options.roomCode ?? null
    );
    if (schema.visibility === "public") {
      this.phaseTicksRemaining = this.config.publicQueueBackfillTicks;
      schema.phaseTimerTicks = this.phaseTicksRemaining;
    }
    this.waitingIdleTicksRemaining = Math.max(
      1,
      Math.round((this.config.waitingIdleTtlMs / 1000) * this.config.tickRateHz)
    );

    this.simState = createInitialMatchState(
      this.config,
      Array.from({ length: this.config.maxSlots }, () => false)
    );

    for (let i = 0; i < this.config.maxSlots; i++) {
      const slot = new PlayerSlotSchema();
      slot.slotIndex = i;
      slot.participantType = "empty";
      slot.colorIndex = i;
      slot.connectionStatus = "empty";
      schema.slots.set(String(i), slot);

      const combatant = new CombatantSchema();
      combatant.slotIndex = i;
      schema.combatants.set(String(i), combatant);

      this.slotAuth.push({
        slotIndex: i,
        sessionId: null,
        reservedHumanSessionId: null,
        reconnectTokenHash: null,
        rematchVoted: false,
        connectedAtMs: 0
      });
      this.slotOriginalNames.push("");

      this.cachedBotInputs.push({
        seq: 0,
        moveX: 0,
        moveY: 0,
        aimX: 1,
        aimY: 0,
        dash: false,
        shove: false
      });
    }

    this.syncFromSimState();

    // 20 Hz schema patch cadence, 60 Hz deterministic fixed-tick accumulator
    const simInterval = options.simulationIntervalMs ?? 1000 / this.config.tickRateHz;
    this.fixedWallIntervalMs = options.simulationIntervalMs ?? null;
    this.testTicksPerInterval = Math.max(1, options.testTicksPerInterval ?? 1);
    this.setPatchRate(
      options.simulationIntervalMs
        ? Math.max(10, simInterval * this.config.broadcastIntervalTicks)
        : 1000 / (this.config.tickRateHz / this.config.broadcastIntervalTicks)
    );
    this.setSimulationInterval(
      (deltaMs) =>
        this.onSimulationStep(
          this.fixedWallIntervalMs || this.testTicksPerInterval > 1
            ? (1000 / this.config.tickRateHz) * this.testTicksPerInterval
            : deltaMs
        ),
      simInterval
    );

    this.registerMessageHandlers();
    this.logger.info({ roomId: this.roomId, visibility: schema.visibility }, "Room created");
  }

  protected registerMessageHandlers(): void {
    this.onMessage(ClientMessageType.PLAYER_INPUT, (client, raw) => {
      if (this.state.phase !== "playing") return;
      const slotIdx = this.findSlotBySession(client.sessionId);
      if (slotIdx === -1) return;
      const combatant = this.simState.combatants[slotIdx];
      if (!combatant || !combatant.alive) return;

      const rate = this.clientInputs.get(client.sessionId);
      if (!rate) return;

      const now = Date.now();
      if (now - rate.windowStartMs >= 1000) {
        rate.windowStartMs = now;
        rate.count = 0;
      }
      rate.count += 1;
      if (rate.count > MAX_INPUT_MSGS_PER_SEC) {
        return;
      }

      const parsed = PlayerInputSchema.safeParse(raw);
      if (!parsed.success) {
        this.logger.debug({ roomId: this.roomId, slotIdx }, "Dropped malformed player_input");
        return;
      }

      const { moveX, moveY } = clampMoveVector(parsed.data.moveX, parsed.data.moveY);
      const { aimX, aimY } = normalizeAimVector(
        parsed.data.aimX,
        parsed.data.aimY,
        combatant.aimX,
        combatant.aimY
      );
      rate.moveX = moveX;
      rate.moveY = moveY;
      rate.aimX = aimX;
      rate.aimY = aimY;
      rate.lastSeq = parsed.data.seq;
      if (parsed.data.dash) rate.dashQueued = true;
      if (parsed.data.shove) rate.shoveQueued = true;
    });

    this.onMessage(ClientMessageType.HOST_START_MATCH, (client, raw) => {
      if (!EmptyMessageSchema.safeParse(raw).success) return;
      if (this.state.phase !== "waiting") return;
      const slotIdx = this.findSlotBySession(client.sessionId);
      if (slotIdx === -1 || slotIdx !== this.state.hostSlot) {
        client.send(ServerEventType.ROOM_ERROR, {
          code: "NOT_HOST",
          message: "Only the room host can start the match."
        });
        return;
      }
      this.startMatchWithBotBackfill();
    });

    this.onMessage(ClientMessageType.MATCHMAKING_START_WITH_BOTS, (client, raw) => {
      if (!EmptyMessageSchema.safeParse(raw).success) return;
      if (this.state.visibility !== "public") return;
      const slotIdx = this.findSlotBySession(client.sessionId);
      if (slotIdx === -1) return;

      if (this.state.phase === "waiting") {
        this.startMatchWithBotBackfill();
      } else if (this.state.phase === "match_results") {
        const auth = this.slotAuth[slotIdx];
        if (auth?.rematchVoted) {
          this.startMatchWithBotBackfill(true);
        }
      }
    });

    this.onMessage(ClientMessageType.REMATCH_VOTE, (client, raw) => {
      if (this.state.phase !== "match_results") return;
      const parsed = RematchVoteSchema.safeParse(raw);
      if (!parsed.success) return;
      const slotIdx = this.findSlotBySession(client.sessionId);
      if (slotIdx === -1) return;
      const auth = this.slotAuth[slotIdx];
      if (!auth) return;

      auth.rematchVoted = parsed.data.ready;
      if (this.state.visibility === "private") {
        this.privateCompletedTicksRemaining = Math.max(
          1,
          Math.round((this.config.privateCompletedTtlMs / 1000) * this.config.tickRateHz)
        );
      }
      this.evaluateMatchResultsRematch();
    });

    this.onMessage(ClientMessageType.LEAVE_ROOM, (client, raw) => {
      if (!EmptyMessageSchema.safeParse(raw).success) return;
      this.handleExplicitLeave(client);
    });
  }

  override onAuth(_client: Client, options: ClientJoinOptions = {}, context?: AuthContext): unknown {
    if (this.state.phase === "closed") {
      throw new ServerError(410, "ROOM_CLOSED");
    }

    if (options.mode === "reconnect") {
      const ip = (context as { ip?: string } | undefined)?.ip ?? "local";
      const rateKey = `${this.roomId}:${ip}`;
      if (this.reconnectManager.isRateLimited(rateKey)) {
        throw new ServerError(429, "RATE_LIMITED");
      }

      const token = typeof options.reconnectToken === "string" ? options.reconnectToken : "";
      for (const auth of this.slotAuth) {
        if (
          auth.reservedHumanSessionId !== null &&
          this.reconnectManager.verifyToken(token, auth.reconnectTokenHash)
        ) {
          this.reconnectManager.clearInvalidAttempts(rateKey);
          return { reconnectSlotIndex: auth.slotIndex };
        }
      }

      this.reconnectManager.recordInvalidAttempt(rateKey);
      throw new ServerError(401, "INVALID_RECONNECT_TOKEN");
    }

    if (this.state.phase !== "waiting") {
      throw new ServerError(409, "MATCH_IN_PROGRESS");
    }

    return { reconnectSlotIndex: -1 };
  }

  override onJoin(client: Client, options: ClientJoinOptions = {}, authData?: { reconnectSlotIndex?: number }): void {
    const reconnectSlot = authData?.reconnectSlotIndex ?? -1;
    if (reconnectSlot >= 0) {
      this.completeReconnectJoin(client, reconnectSlot);
      return;
    }

    if (this.state.phase !== "waiting") {
      throw new ServerError(409, "MATCH_IN_PROGRESS");
    }

    const freeIdx = this.findFirstEmptySlot();
    if (freeIdx === -1) {
      throw new ServerError(409, "ROOM_FULL");
    }

    const slot = this.state.slots.get(String(freeIdx))!;
    const auth = this.slotAuth[freeIdx]!;
    const displayName = sanitizeDisplayName(options.displayName ?? "", freeIdx + 1001);
    const { token, tokenHash } = this.reconnectManager.issueToken();

    slot.participantType = "human";
    slot.displayName = displayName;
    slot.connectionStatus = "connected";
    slot.roundWins = 0;
    slot.eliminations = 0;
    slot.graceRemainingTicks = 0;
    slot.spectatingActiveRound = false;
    this.slotOriginalNames[freeIdx] = displayName;

    auth.sessionId = client.sessionId;
    auth.reservedHumanSessionId = client.sessionId;
    auth.reconnectTokenHash = tokenHash;
    auth.connectedAtMs = Date.now();
    auth.rematchVoted = false;

    if (this.state.hostSlot === -1) {
      this.state.hostSlot = freeIdx;
      slot.isHost = true;
    }

    this.clientInputs.set(client.sessionId, {
      windowStartMs: Date.now(),
      count: 0,
      moveX: 0,
      moveY: 0,
      aimX: 1,
      aimY: 0,
      dashQueued: false,
      shoveQueued: false,
      lastSeq: 0
    });

    client.send(ServerEventType.SESSION_ASSIGNED, {
      slotIndex: freeIdx,
      reconnectToken: token,
      isSpectator: false
    });

    this.logger.info({ roomId: this.roomId, slotIndex: freeIdx }, "Human joined waiting room");
  }

  protected completeReconnectJoin(client: Client, slotIdx: number): void {
    const slot = this.state.slots.get(String(slotIdx))!;
    const auth = this.slotAuth[slotIdx]!;

    // Immediately rotate reconnectToken so prior token is rejected if replayed
    const rotatedToken = this.reconnectManager.rotateToken(auth);
    auth.sessionId = client.sessionId;
    auth.reservedHumanSessionId = client.sessionId;
    slot.graceRemainingTicks = 0;

    // Remove any stale spectator record for this slot
    for (const [key, sp] of this.state.spectators.entries()) {
      if (sp.slotIndex === slotIdx) {
        this.state.spectators.delete(key);
      }
    }

    this.clientInputs.set(client.sessionId, {
      windowStartMs: Date.now(),
      count: 0,
      moveX: 0,
      moveY: 0,
      aimX: 1,
      aimY: 0,
      dashQueued: false,
      shoveQueued: false,
      lastSeq: 0
    });

    const isReplacementBotActive = slot.participantType === "bot";
    const isCombatantEliminatedInRound =
      this.state.phase === "playing" && !(this.simState.combatants[slotIdx]?.alive ?? false);

    if (isReplacementBotActive) {
      slot.spectatingActiveRound = true;
      const spectator = new SpectatorSchema();
      spectator.sessionKey = client.sessionId;
      spectator.slotIndex = slotIdx;
      spectator.displayName = this.slotOriginalNames[slotIdx] || `Pilot-${slotIdx + 1}`;
      this.state.spectators.set(client.sessionId, spectator);
    } else {
      slot.participantType = "human";
      slot.connectionStatus = "connected";
      slot.spectatingActiveRound = false;
    }

    if (this.state.hostSlot === -1 && !isReplacementBotActive) {
      this.state.hostSlot = slotIdx;
      slot.isHost = true;
    }

    const isSpectator = isReplacementBotActive || isCombatantEliminatedInRound;
    client.send(ServerEventType.SESSION_ASSIGNED, {
      slotIndex: slotIdx,
      reconnectToken: rotatedToken,
      isSpectator
    });

    this.logger.info({ roomId: this.roomId, slotIndex: slotIdx, isSpectator }, "Player reconnected");
  }

  override onLeave(client: Client, consented: boolean): void {
    this.clientInputs.delete(client.sessionId);
    const slotIdx = this.findSlotBySession(client.sessionId);
    if (slotIdx === -1) return;

    // Clean any spectator entry for this session
    this.state.spectators.delete(client.sessionId);

    if (consented || this.state.phase === "waiting") {
      const wasHost = slotIdx === this.state.hostSlot;
      this.vacateSlot(slotIdx);
      if (this.state.visibility === "private" && this.state.phase === "match_results" && wasHost) {
        this.handlePrivateMatchResultsHostLeave();
        return;
      }
      this.reassignHostIfNeeded();
      this.registry?.syncHumanCount(this.roomId, this.countOccupiedHumanSlots());
      if (this.countActiveRoomRetention() === 0) {
        this.closeRoom("NO_HUMANS");
        return;
      }
      if (this.state.phase === "match_results") {
        this.evaluateMatchResultsRematch();
      }
      return;
    }

    // Unexpected network disconnect during active match:
    // Preserve slot + reconnectTokenHash and start 10-second grace timer under normal physics.
    const slot = this.state.slots.get(String(slotIdx))!;
    const auth = this.slotAuth[slotIdx]!;
    auth.sessionId = null;

    if (slot.spectatingActiveRound) {
      slot.spectatingActiveRound = false;
    } else if (slot.participantType === "human") {
      slot.connectionStatus = "disconnected";
      slot.graceRemainingTicks = this.config.reconnectGraceTicks;
    }

    this.reassignHostIfNeeded();
    if (this.countActiveRoomRetention() === 0) {
      this.closeRoom("NO_HUMANS");
    }
  }

  protected handleExplicitLeave(client: Client): void {
    const slotIdx = this.findSlotBySession(client.sessionId);
    const wasHost = slotIdx !== -1 && slotIdx === this.state.hostSlot;
    this.state.spectators.delete(client.sessionId);
    if (slotIdx !== -1) {
      const slot = this.state.slots.get(String(slotIdx))!;
      if (slot.participantType === "bot") {
        // Returning spectator explicitly left while replacement bot was playing: clear reservation only
        const auth = this.slotAuth[slotIdx]!;
        auth.sessionId = null;
        this.reconnectManager.invalidateToken(auth);
        slot.spectatingActiveRound = false;
      } else {
        this.vacateSlot(slotIdx);
      }
    }
    client.leave(1000);
    if (this.state.visibility === "private" && this.state.phase === "match_results" && wasHost) {
      this.handlePrivateMatchResultsHostLeave();
      return;
    }
    if (slotIdx !== -1) {
      this.reassignHostIfNeeded();
      this.registry?.syncHumanCount(this.roomId, this.countOccupiedHumanSlots());
    }
    if (this.countActiveRoomRetention() === 0) {
      this.closeRoom("NO_HUMANS");
      return;
    }
    if (this.state.phase === "match_results") {
      this.evaluateMatchResultsRematch();
    }
  }

  protected handlePrivateMatchResultsHostLeave(): void {
    this.state.hostSlot = -1;
    let nextHost = -1;
    let earliestConnect = Number.POSITIVE_INFINITY;
    for (const auth of this.slotAuth) {
      const slot = this.state.slots.get(String(auth.slotIndex));
      if (
        slot &&
        slot.participantType === "human" &&
        slot.connectionStatus === "connected" &&
        auth.rematchVoted &&
        auth.connectedAtMs < earliestConnect
      ) {
        earliestConnect = auth.connectedAtMs;
        nextHost = auth.slotIndex;
      }
    }

    if (nextHost === -1) {
      this.closeRoom("NO_REMATCH_HOST_LEFT");
      return;
    }

    this.state.hostSlot = nextHost;
    const nextSlot = this.state.slots.get(String(nextHost));
    if (nextSlot) nextSlot.isHost = true;
    this.registry?.syncHumanCount(this.roomId, this.countOccupiedHumanSlots());
    this.evaluateMatchResultsRematch();
  }

  protected vacateSlot(slotIdx: number): void {
    const slot = this.state.slots.get(String(slotIdx));
    const auth = this.slotAuth[slotIdx];
    const combatant = this.simState.combatants[slotIdx];
    if (slot) {
      slot.participantType = "empty";
      slot.displayName = "";
      slot.isHost = false;
      slot.connectionStatus = "empty";
      slot.graceRemainingTicks = 0;
      slot.spectatingActiveRound = false;
    }
    if (auth) {
      auth.sessionId = null;
      this.reconnectManager.invalidateToken(auth);
      auth.rematchVoted = false;
    }
    if (combatant) {
      combatant.alive = false;
    }
  }

  protected reassignHostIfNeeded(): void {
    if (this.state.hostSlot !== -1) {
      const current = this.state.slots.get(String(this.state.hostSlot));
      if (current && current.participantType === "human" && current.connectionStatus === "connected") {
        return;
      }
      if (current) current.isHost = false;
    }

    let nextHost = -1;
    let earliestConnect = Number.POSITIVE_INFINITY;
    for (const auth of this.slotAuth) {
      const slot = this.state.slots.get(String(auth.slotIndex));
      if (slot && slot.participantType === "human" && slot.connectionStatus === "connected") {
        if (auth.connectedAtMs < earliestConnect) {
          earliestConnect = auth.connectedAtMs;
          nextHost = auth.slotIndex;
        }
      }
    }

    this.state.hostSlot = nextHost;
    if (nextHost !== -1) {
      const nextSlot = this.state.slots.get(String(nextHost));
      if (nextSlot) nextSlot.isHost = true;
    }
  }

  public startMatchWithBotBackfill(resetForRematch = false): void {
    if (resetForRematch) {
      for (let i = 0; i < this.config.maxSlots; i++) {
        const slot = this.state.slots.get(String(i))!;
        const auth = this.slotAuth[i]!;
        if (slot.participantType === "human" && !auth.rematchVoted) {
          const nonVoterSession = auth.sessionId;
          this.vacateSlot(i);
          if (nonVoterSession) {
            this.clients.find((c) => c.sessionId === nonVoterSession)?.leave(1000);
          }
        } else if (slot.participantType === "bot") {
          this.vacateSlot(i);
        } else if (slot.participantType === "human") {
          slot.roundWins = 0;
          slot.eliminations = 0;
          auth.rematchVoted = false;
        }
      }
      this.reassignHostIfNeeded();
      this.registry?.syncHumanCount(this.roomId, this.countOccupiedHumanSlots());
    }

    this.fillEmptySlotsWithBots();
    this.simState = createInitialMatchState(
      this.config,
      Array.from({ length: this.config.maxSlots }, (_, i) => {
        const s = this.state.slots.get(String(i));
        return s !== undefined && s.participantType !== "empty";
      })
    );
    this.state.roundNumber = 1;
    this.state.winnerSlot = -1;
    this.enterPhase("countdown", this.config.countdownTicks);
  }

  protected resetPrivateRoomToWaitingForRematch(): void {
    for (let i = 0; i < this.config.maxSlots; i++) {
      const slot = this.state.slots.get(String(i))!;
      const auth = this.slotAuth[i]!;
      if (slot.participantType === "human" && !auth.rematchVoted) {
        const nonVoterSession = auth.sessionId;
        this.vacateSlot(i);
        if (nonVoterSession) {
          this.clients.find((c) => c.sessionId === nonVoterSession)?.leave(1000);
        }
      } else if (slot.participantType === "bot") {
        this.vacateSlot(i);
      } else if (slot.participantType === "human") {
        slot.roundWins = 0;
        slot.eliminations = 0;
        auth.rematchVoted = false;
      }
    }
    this.reassignHostIfNeeded();
    this.registry?.syncHumanCount(this.roomId, this.countOccupiedHumanSlots());
    this.state.roundNumber = 1;
    this.state.winnerSlot = -1;
    this.enterPhase("waiting", 0);
  }

  protected fillEmptySlotsWithBots(): void {
    for (let i = 0; i < this.config.maxSlots; i++) {
      const slot = this.state.slots.get(String(i))!;
      if (slot.participantType === "empty") {
        slot.participantType = "bot";
        slot.displayName = `Bot-${i + 1}`;
        slot.isHost = false;
        slot.connectionStatus = "bot";
        slot.roundWins = 0;
        slot.eliminations = 0;
        slot.graceRemainingTicks = 0;
        slot.spectatingActiveRound = false;
      }
    }
  }

  protected evaluateMatchResultsRematch(): void {
    if (this.state.phase !== "match_results") return;
    const connectedHumans = this.slotAuth.filter((auth) => {
      const s = this.state.slots.get(String(auth.slotIndex));
      return s?.participantType === "human" && s.connectionStatus === "connected";
    });
    if (connectedHumans.length > 0 && connectedHumans.every((h) => h.rematchVoted)) {
      if (this.state.visibility === "private") {
        this.resetPrivateRoomToWaitingForRematch();
      } else {
        this.startMatchWithBotBackfill(true);
      }
    }
  }

  protected enterPhase(phase: RoomPhase, timerTicks: number): void {
    this.state.phase = phase;
    this.phaseTicksRemaining = timerTicks;
    this.state.phaseTimerTicks = timerTicks;
    if (phase === "waiting") {
      this.waitingIdleTicksRemaining = Math.max(
        1,
        Math.round((this.config.waitingIdleTtlMs / 1000) * this.config.tickRateHz)
      );
    }
    if (phase === "match_results" && this.state.visibility === "private") {
      this.privateCompletedTicksRemaining = Math.max(
        1,
        Math.round((this.config.privateCompletedTtlMs / 1000) * this.config.tickRateHz)
      );
    }
    this.registry?.updateRoomState(this.roomId, phase, this.countOccupiedHumanSlots());
  }

  protected onSimulationStep(deltaMs: number): void {
    if (this.state.phase === "closed") return;

    const fixedMs = 1000 / this.config.tickRateHz;
    const maxBatch = Math.max(4, this.testTicksPerInterval);
    const clampedDelta = Math.min(deltaMs, fixedMs * maxBatch);
    this.accumulatorMs += clampedDelta;
    let subSteps = 0;

    while (this.accumulatorMs >= fixedMs && subSteps < maxBatch) {
      this.accumulatorMs -= fixedMs;
      subSteps++;

      const startNs = process.hrtime.bigint();
      try {
        this.stepSingleTick();
      } catch (err) {
        this.logger.error({ roomId: this.roomId, err }, "Error inside simulation tick");
      }
      const elapsedMs = Number(process.hrtime.bigint() - startNs) / 1_000_000;
      this.tickMetrics?.record(elapsedMs);
      if (elapsedMs > fixedMs) {
        this.logger.warn({ roomId: this.roomId, tickMs: elapsedMs }, "Server simulation tick overrun");
      }
    }
  }

  protected stepGraceTimers(phase: RoomPhase): boolean {
    let anyExpiredMidRound = false;
    for (let i = 0; i < this.config.maxSlots; i++) {
      const slot = this.state.slots.get(String(i))!;
      if (slot.connectionStatus === "disconnected" && slot.graceRemainingTicks > 0) {
        slot.graceRemainingTicks -= 1;
        if (slot.graceRemainingTicks === 0 && phase === "playing") {
          const combatant = this.simState.combatants[i];
          if (combatant && combatant.alive) {
            combatant.alive = false;
            anyExpiredMidRound = true;
          }
        }
      }
    }
    return anyExpiredMidRound;
  }

  protected prepareNextRoundSlots(): void {
    for (let i = 0; i < this.config.maxSlots; i++) {
      const slot = this.state.slots.get(String(i))!;
      const auth = this.slotAuth[i]!;

      // 1. Returning human who was spectating an active replacement-bot round reclaims slot
      if (slot.spectatingActiveRound && auth.sessionId !== null) {
        slot.participantType = "human";
        slot.displayName = this.slotOriginalNames[i] || `Pilot-${i + 1}`;
        slot.connectionStatus = "connected";
        slot.spectatingActiveRound = false;
        slot.graceRemainingTicks = 0;
        for (const [key, sp] of this.state.spectators.entries()) {
          if (sp.slotIndex === i) {
            this.state.spectators.delete(key);
          }
        }
        const client = this.clients.find((c) => c.sessionId === auth.sessionId);
        if (client) {
          const newToken = this.reconnectManager.rotateToken(auth);
          client.send(ServerEventType.SESSION_ASSIGNED, {
            slotIndex: i,
            reconnectToken: newToken,
            isSpectator: false
          });
        }
        continue;
      }

      // 2. Disconnected human whose 10s grace expired before round start gets pre-round bot fill
      //    retaining slot roundWins & reservedHumanSessionId for future spectator return
      if (
        slot.participantType === "human" &&
        slot.connectionStatus === "disconnected" &&
        slot.graceRemainingTicks === 0
      ) {
        slot.participantType = "bot";
        slot.displayName = `Bot-${i + 1}`;
        slot.isHost = false;
        slot.connectionStatus = "bot";
        slot.spectatingActiveRound = false;
      }
    }
    this.reassignHostIfNeeded();
  }

  protected finalizeRoundEnd(
    roundWinnerSlot: number | null,
    isDraw: boolean,
    matchWinnerSlot: number | null
  ): void {
    const standings = [];
    for (let i = 0; i < this.config.maxSlots; i++) {
      const slot = this.state.slots.get(String(i))!;
      const simSlot = this.simState.slots[i]!;
      slot.roundWins = simSlot.roundWins;
      slot.eliminations = simSlot.eliminations;
      if (slot.participantType !== "empty") {
        standings.push({
          slotIndex: i,
          displayName: slot.displayName,
          roundWins: slot.roundWins,
          eliminations: slot.eliminations
        });
      }
    }

    const roundPayload: RoundEndedEvent = {
      roundNumber: this.simState.roundNumber,
      winnerSlot: roundWinnerSlot,
      isDraw,
      standings
    };
    this.state.winnerSlot = roundWinnerSlot ?? -1;
    this.broadcast(ServerEventType.ROUND_ENDED, roundPayload);

    if (matchWinnerSlot !== null) {
      const matchPayload: MatchEndedEvent = {
        winnerSlot: matchWinnerSlot,
        finalStandings: standings.map((s) => ({
          slotIndex: s.slotIndex,
          displayName: s.displayName ?? `Slot-${s.slotIndex + 1}`,
          roundWins: s.roundWins,
          eliminations: s.eliminations
        }))
      };
      this.enterPhase(
        "match_results",
        this.state.visibility === "public" ? this.config.publicRematchWaitTicks : 0
      );
      this.broadcast(ServerEventType.MATCH_ENDED, matchPayload);
    } else {
      this.enterPhase("round_results", this.config.roundResultsTicks);
    }
  }

  protected stepSingleTick(): void {
    const phase = this.state.phase as RoomPhase;

    if (phase === "waiting") {
      if (this.waitingIdleTicksRemaining > 0) {
        this.waitingIdleTicksRemaining -= 1;
        if (this.waitingIdleTicksRemaining === 0) {
          this.closeRoom("WAITING_IDLE_TTL");
          return;
        }
      }
      if (
        this.state.visibility === "public" &&
        this.countConnectedHumans() >= 1 &&
        this.phaseTicksRemaining > 0
      ) {
        this.phaseTicksRemaining = Math.max(0, this.phaseTicksRemaining - 1);
        this.state.phaseTimerTicks = this.phaseTicksRemaining;
        if (this.phaseTicksRemaining === 0) {
          this.startMatchWithBotBackfill();
        }
      }
      return;
    }

    const graceExpiredMidRound = this.stepGraceTimers(phase);

    if (
      (phase === "countdown" || phase === "playing" || phase === "round_results") &&
      this.countActiveRoomRetention() === 0
    ) {
      this.closeRoom("NO_HUMANS");
      return;
    }

    if (phase === "countdown") {
      this.phaseTicksRemaining = Math.max(0, this.phaseTicksRemaining - 1);
      this.state.phaseTimerTicks = this.phaseTicksRemaining;
      if (this.phaseTicksRemaining === 0) {
        this.prepareNextRoundSlots();
        resetRoundState(
          this.simState,
          this.config,
          Array.from({ length: this.config.maxSlots }, (_, i) => {
            const s = this.state.slots.get(String(i));
            return s !== undefined && s.participantType !== "empty";
          })
        );
        // Preserve slot-owned roundWins & eliminations inside simState
        for (let i = 0; i < this.config.maxSlots; i++) {
          const slot = this.state.slots.get(String(i))!;
          const simSlot = this.simState.slots[i]!;
          simSlot.roundWins = slot.roundWins;
          simSlot.eliminations = slot.eliminations;
        }
        this.enterPhase("playing", 0);
        this.syncFromSimState();
      }
      return;
    }

    if (phase === "playing") {
      if (graceExpiredMidRound) {
        const earlyOutcome = evaluateRoundOutcome(this.simState, this.config);
        if (earlyOutcome.roundEnded) {
          this.syncFromSimState();
          this.finalizeRoundEnd(
            earlyOutcome.winnerSlot,
            earlyOutcome.isDraw,
            earlyOutcome.matchWinnerSlot
          );
          return;
        }
      }

      const inputs = this.collectTickInputs();
      const res = stepSimulation(this.simState, inputs, this.config);

      if (res.warningStarted) {
        this.broadcast(ServerEventType.GRAVITY_WARNING, {
          tick: res.tick,
          nextDirection: this.simState.gravity.nextDirection,
          activatesInTicks: this.config.gravityWarningTicks
        });
      }

      for (const evt of res.events) {
        this.broadcast(ServerEventType.COMBAT_EVENT, evt);
      }

      this.syncFromSimState();

      if (res.roundEnded) {
        this.finalizeRoundEnd(res.roundWinnerSlot, res.isDraw, res.matchWinnerSlot);
      }
      return;
    }

    if (phase === "round_results") {
      this.phaseTicksRemaining = Math.max(0, this.phaseTicksRemaining - 1);
      this.state.phaseTimerTicks = this.phaseTicksRemaining;
      if (this.phaseTicksRemaining === 0) {
        this.simState.roundNumber += 1;
        this.state.roundNumber = this.simState.roundNumber;
        this.state.winnerSlot = -1;
        this.enterPhase("countdown", this.config.countdownTicks);
      }
      return;
    }

    if (phase === "match_results") {
      if (this.state.visibility === "public" && this.phaseTicksRemaining > 0) {
        this.phaseTicksRemaining = Math.max(0, this.phaseTicksRemaining - 1);
        this.state.phaseTimerTicks = this.phaseTicksRemaining;
        if (this.phaseTicksRemaining === 0) {
          const voters = this.slotAuth.filter((a) => a.rematchVoted);
          if (voters.length > 0) {
            this.startMatchWithBotBackfill(true);
          } else {
            this.closeRoom("REMATCH_EXPIRED");
          }
        }
      } else if (this.state.visibility === "private" && this.privateCompletedTicksRemaining > 0) {
        this.privateCompletedTicksRemaining -= 1;
        if (this.privateCompletedTicksRemaining === 0) {
          this.closeRoom("PRIVATE_COMPLETED_TTL");
        }
      }
    }
  }

  protected collectTickInputs(): ActionInput[] {
    const shouldRefreshBots = this.simState.serverTick % this.config.botDecisionIntervalTicks === 0;
    const snapshots: CombatantSnapshot[] = shouldRefreshBots
      ? this.simState.combatants.map((c) => ({
          slotIndex: c.slotIndex,
          alive: c.alive,
          x: c.x,
          y: c.y,
          vx: c.vx,
          vy: c.vy,
          aimX: c.aimX,
          aimY: c.aimY,
          dashCooldownTicks: c.dashCooldownTicks,
          shoveCooldownTicks: c.shoveCooldownTicks,
          dashActive: c.dashActiveTicks > 0,
          shoveActive: c.shoveActiveTicks > 0
        }))
      : [];

    const inputs: ActionInput[] = [];
    for (let i = 0; i < this.config.maxSlots; i++) {
      const slot = this.state.slots.get(String(i))!;
      const auth = this.slotAuth[i]!;

      if (slot.participantType === "human" && auth.sessionId && slot.connectionStatus === "connected") {
        const rate = this.clientInputs.get(auth.sessionId);
        if (rate) {
          inputs.push({
            seq: rate.lastSeq,
            moveX: rate.moveX,
            moveY: rate.moveY,
            aimX: rate.aimX,
            aimY: rate.aimY,
            dash: rate.dashQueued,
            shove: rate.shoveQueued
          });
          rate.dashQueued = false;
          rate.shoveQueued = false;
          continue;
        }
      }

      if (slot.participantType === "bot") {
        if (shouldRefreshBots) {
          const decision = decideBotAction(
            {
              serverTick: this.simState.serverTick,
              gravity: this.simState.gravity,
              combatants: snapshots
            },
            i,
            this.config,
            this.rng
          );
          this.cachedBotInputs[i] = decision;
          inputs.push(decision);
        } else {
          const cached = this.cachedBotInputs[i]!;
          inputs.push({
            ...cached,
            dash: false,
            shove: false
          });
        }
        continue;
      }

      inputs.push({
        seq: this.simState.serverTick,
        moveX: 0,
        moveY: 0,
        aimX: 1,
        aimY: 0,
        dash: false,
        shove: false
      });
    }

    return inputs;
  }

  protected syncFromSimState(): void {
    this.state.serverTick = this.simState.serverTick;
    this.state.gravity.direction = this.simState.gravity.direction;
    this.state.gravity.nextDirection = this.simState.gravity.nextDirection;
    this.state.gravity.phaseElapsedTicks = this.simState.gravity.phaseElapsedTicks;
    this.state.gravity.warningActive = this.simState.gravity.warningActive;

    for (let i = 0; i < this.config.maxSlots; i++) {
      const simC = this.simState.combatants[i]!;
      const sc = this.state.combatants.get(String(i))!;
      sc.slotIndex = simC.slotIndex;
      sc.alive = simC.alive;
      sc.x = simC.x;
      sc.y = simC.y;
      sc.vx = simC.vx;
      sc.vy = simC.vy;
      sc.aimX = simC.aimX;
      sc.aimY = simC.aimY;
      sc.dashCooldownTicks = simC.dashCooldownTicks;
      sc.shoveCooldownTicks = simC.shoveCooldownTicks;
      sc.dashActive = simC.dashActiveTicks > 0;
      sc.shoveActive = simC.shoveActiveTicks > 0;
    }
  }

  override onDispose(): void {
    this.registry?.unregisterRoom(this.roomId);
  }

  protected closeRoom(reason: string): void {
    if (this.state.phase === "closed") return;
    this.state.phase = "closed";
    this.registry?.unregisterRoom(this.roomId);
    this.logger.info({ roomId: this.roomId, reason }, "Disposing room");
    void this.disconnect();
  }

  protected countOccupiedHumanSlots(): number {
    let count = 0;
    for (let i = 0; i < this.config.maxSlots; i++) {
      if (this.state.slots.get(String(i))?.participantType === "human") {
        count++;
      }
    }
    return count;
  }

  protected findFirstEmptySlot(): number {
    for (let i = 0; i < this.config.maxSlots; i++) {
      if (this.state.slots.get(String(i))?.participantType === "empty") {
        return i;
      }
    }
    return -1;
  }

  protected findSlotBySession(sessionId: string): number {
    for (const auth of this.slotAuth) {
      if (auth.sessionId === sessionId) return auth.slotIndex;
    }
    return -1;
  }

  protected countConnectedHumans(): number {
    let count = 0;
    for (let i = 0; i < this.config.maxSlots; i++) {
      const s = this.state.slots.get(String(i));
      if (s?.participantType === "human" && s.connectionStatus === "connected") {
        count++;
      }
    }
    return count;
  }

  protected countActiveGraceTimers(): number {
    let count = 0;
    for (let i = 0; i < this.config.maxSlots; i++) {
      const s = this.state.slots.get(String(i));
      if (s?.connectionStatus === "disconnected" && s.graceRemainingTicks > 0) {
        count++;
      }
    }
    return count;
  }

  protected countActiveRoomRetention(): number {
    return (
      this.countConnectedHumans() +
      this.state.spectators.size +
      this.countActiveGraceTimers()
    );
  }
}
