import { Client as ColyseusClient, type Room } from "colyseus.js";
import {
  ClientMessageType,
  ServerEventType,
  type ActionInput,
  type CombatEvent,
  type CombatantSnapshot,
  type GravityDirection,
  type GravityWarningEvent,
  type MatchEndedEvent,
  type PlayerSlotSnapshot,
  type RoomErrorEvent,
  type RoomPhase,
  type RoomSnapshot,
  type RoomVisibility,
  type RoundEndedEvent,
  type SessionAssignedEvent,
  type SpectatorInfo
} from "@gravity-brawl/shared";

export function getWsServerUrl(): string {
  return process.env.NEXT_PUBLIC_GAME_WS_URL ?? "ws://localhost:2567";
}

export interface StoredReconnectSession {
  roomId: string;
  reconnectToken: string;
  displayName: string;
}

const SESSION_KEY = "gravity_brawl_reconnect_session";

export function saveReconnectSession(session: StoredReconnectSession): void {
  if (typeof window === "undefined") return;
  window.sessionStorage.setItem(SESSION_KEY, JSON.stringify(session));
}

export function loadReconnectSession(): StoredReconnectSession | null {
  if (typeof window === "undefined") return null;
  const raw = window.sessionStorage.getItem(SESSION_KEY);
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as Partial<StoredReconnectSession>;
    if (
      typeof parsed.roomId === "string" &&
      typeof parsed.reconnectToken === "string" &&
      typeof parsed.displayName === "string"
    ) {
      return parsed as StoredReconnectSession;
    }
  } catch {
    return null;
  }
  return null;
}

export function clearReconnectSession(): void {
  if (typeof window === "undefined") return;
  window.sessionStorage.removeItem(SESSION_KEY);
}

interface RawSchemaCombatant {
  slotIndex: number;
  alive: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  aimX: number;
  aimY: number;
  dashCooldownTicks: number;
  shoveCooldownTicks: number;
  dashActive: boolean;
  shoveActive: boolean;
}

interface RawSchemaSlot {
  slotIndex: number;
  participantType: string;
  displayName: string;
  colorIndex: number;
  isHost: boolean;
  roundWins: number;
  eliminations: number;
  connectionStatus: string;
  graceRemainingTicks: number;
  spectatingActiveRound: boolean;
}

interface RawSchemaSpectator {
  sessionKey: string;
  slotIndex: number;
  displayName: string;
}

interface RawSchemaState {
  roomId: string;
  visibility: string;
  roomCode: string;
  phase: string;
  hostSlot: number;
  roundNumber: number;
  phaseTimerTicks: number;
  matchTargetWins: number;
  winnerSlot: number;
  serverTick: number;
  gravity: {
    direction: string;
    nextDirection: string;
    phaseElapsedTicks: number;
    warningActive: boolean;
  };
  slots: Map<string, RawSchemaSlot> | { forEach: (cb: (v: RawSchemaSlot) => void) => void };
  combatants: Map<string, RawSchemaCombatant> | { forEach: (cb: (v: RawSchemaCombatant) => void) => void };
  spectators: Map<string, RawSchemaSpectator> | { forEach: (cb: (v: RawSchemaSpectator) => void) => void };
}

export function extractRoomSnapshot(raw: RawSchemaState): RoomSnapshot {
  const slots: PlayerSlotSnapshot[] = [];
  raw.slots?.forEach((s) => {
    slots.push({
      slotIndex: s.slotIndex,
      participantType: s.participantType as PlayerSlotSnapshot["participantType"],
      displayName: s.displayName,
      colorIndex: s.colorIndex,
      isHost: s.isHost,
      roundWins: s.roundWins,
      eliminations: s.eliminations,
      connectionStatus: s.connectionStatus as PlayerSlotSnapshot["connectionStatus"],
      graceRemainingTicks: s.graceRemainingTicks,
      spectatingActiveRound: s.spectatingActiveRound
    });
  });
  slots.sort((a, b) => a.slotIndex - b.slotIndex);

  const combatants: CombatantSnapshot[] = [];
  raw.combatants?.forEach((c) => {
    combatants.push({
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
      dashActive: c.dashActive,
      shoveActive: c.shoveActive
    });
  });
  combatants.sort((a, b) => a.slotIndex - b.slotIndex);

  const spectators: SpectatorInfo[] = [];
  raw.spectators?.forEach((sp) => {
    spectators.push({
      sessionKey: sp.sessionKey,
      slotIndex: sp.slotIndex,
      displayName: sp.displayName
    });
  });

  return {
    roomId: raw.roomId,
    visibility: (raw.visibility || "public") as RoomVisibility,
    roomCode: raw.roomCode ? raw.roomCode : null,
    phase: (raw.phase || "waiting") as RoomPhase,
    hostSlot: raw.hostSlot >= 0 ? raw.hostSlot : null,
    roundNumber: raw.roundNumber,
    phaseTimerTicks: raw.phaseTimerTicks,
    matchTargetWins: raw.matchTargetWins,
    winnerSlot: raw.winnerSlot >= 0 ? raw.winnerSlot : null,
    serverTick: raw.serverTick,
    gravity: {
      direction: (raw.gravity?.direction || "down") as GravityDirection,
      nextDirection: (raw.gravity?.nextDirection || "left") as GravityDirection,
      phaseElapsedTicks: raw.gravity?.phaseElapsedTicks ?? 0,
      warningActive: raw.gravity?.warningActive ?? false
    },
    slots,
    combatants,
    spectators
  };
}

export interface GameClientCallbacks {
  onStateChange: (snapshot: RoomSnapshot) => void;
  onSessionAssigned?: (evt: SessionAssignedEvent) => void;
  onCombatEvent?: (evt: CombatEvent) => void;
  onGravityWarning?: (evt: GravityWarningEvent) => void;
  onRoundEnded?: (evt: RoundEndedEvent) => void;
  onMatchEnded?: (evt: MatchEndedEvent) => void;
  onRoomError?: (evt: RoomErrorEvent) => void;
  onDisconnect?: (code: number) => void;
}

export class GravityBrawlGameClient {
  private readonly client: ColyseusClient;
  private room: Room<RawSchemaState> | null = null;
  private inputSeq = 0;

  constructor(wsUrl: string = getWsServerUrl()) {
    this.client = new ColyseusClient(wsUrl);
  }

  getRoomId(): string | null {
    return this.room?.roomId ?? null;
  }

  async consumeSeatReservation(
    reservation: Parameters<ColyseusClient["consumeSeatReservation"]>[0],
    displayName: string,
    callbacks: GameClientCallbacks
  ): Promise<Room<RawSchemaState>> {
    const room = await this.client.consumeSeatReservation<RawSchemaState>(reservation);
    this.attachRoom(room, displayName, callbacks);
    return room;
  }

  async reconnect(
    roomId: string,
    reconnectToken: string,
    displayName: string,
    callbacks: GameClientCallbacks
  ): Promise<Room<RawSchemaState>> {
    const room = await this.client.joinById<RawSchemaState>(roomId, {
      displayName,
      reconnectToken,
      mode: "reconnect"
    });
    this.attachRoom(room, displayName, callbacks);
    return room;
  }

  private attachRoom(
    room: Room<RawSchemaState>,
    displayName: string,
    callbacks: GameClientCallbacks
  ): void {
    this.room = room;
    room.onStateChange((state) => {
      callbacks.onStateChange(extractRoomSnapshot(state));
    });
    room.onMessage(ServerEventType.SESSION_ASSIGNED, (evt: SessionAssignedEvent) => {
      saveReconnectSession({
        roomId: room.roomId,
        reconnectToken: evt.reconnectToken,
        displayName
      });
      callbacks.onSessionAssigned?.(evt);
    });
    room.onMessage(ServerEventType.COMBAT_EVENT, (evt: CombatEvent) => {
      callbacks.onCombatEvent?.(evt);
    });
    room.onMessage(ServerEventType.GRAVITY_WARNING, (evt: GravityWarningEvent) => {
      callbacks.onGravityWarning?.(evt);
    });
    room.onMessage(ServerEventType.ROUND_ENDED, (evt: RoundEndedEvent) => {
      callbacks.onRoundEnded?.(evt);
    });
    room.onMessage(ServerEventType.MATCH_ENDED, (evt: MatchEndedEvent) => {
      callbacks.onMatchEnded?.(evt);
    });
    room.onMessage(ServerEventType.ROOM_ERROR, (evt: RoomErrorEvent) => {
      callbacks.onRoomError?.(evt);
    });
    room.onLeave((code) => {
      this.room = null;
      callbacks.onDisconnect?.(code);
    });
  }

  sendInput(input: Omit<ActionInput, "seq">): void {
    if (!this.room) return;
    this.inputSeq += 1;
    this.room.send(ClientMessageType.PLAYER_INPUT, {
      seq: this.inputSeq,
      ...input
    });
  }

  sendHostStartMatch(): void {
    this.room?.send(ClientMessageType.HOST_START_MATCH, {});
  }

  sendStartWithBots(): void {
    this.room?.send(ClientMessageType.MATCHMAKING_START_WITH_BOTS, {});
  }

  sendRematchVote(ready: boolean): void {
    this.room?.send(ClientMessageType.REMATCH_VOTE, { ready });
  }

  async leaveRoom(): Promise<void> {
    clearReconnectSession();
    if (!this.room) return;
    const active = this.room;
    this.room = null;
    try {
      active.send(ClientMessageType.LEAVE_ROOM, {});
      await active.leave(true);
    } catch {
      // Ignore already-closed transport errors
    }
  }
}
