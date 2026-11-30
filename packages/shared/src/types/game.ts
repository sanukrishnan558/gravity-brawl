export type RoomPhase =
  | "waiting"
  | "countdown"
  | "playing"
  | "round_results"
  | "match_results"
  | "closed";

export type RoomVisibility = "public" | "private";

export type GravityDirection = "down" | "left" | "up" | "right";

export type ParticipantType = "human" | "bot" | "empty";

export type ConnectionStatus = "connected" | "disconnected" | "bot";

export type JoinMode = "public" | "private_create" | "private_join" | "reconnect";

export interface GravityState {
  direction: GravityDirection;
  nextDirection: GravityDirection;
  phaseElapsedTicks: number;
  warningActive: boolean;
}

/**
 * Synchronized public view of a player slot (excludes server-only auth fields).
 */
export interface PlayerSlotSnapshot {
  slotIndex: number;
  participantType: ParticipantType;
  displayName: string;
  colorIndex: number;
  isHost: boolean;
  roundWins: number;
  eliminations: number;
  connectionStatus: ConnectionStatus;
  graceRemainingTicks: number;
  spectatingActiveRound: boolean;
}

export interface CombatantSnapshot {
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

export interface SpectatorInfo {
  sessionKey: string;
  slotIndex: number;
  displayName: string;
}

export interface RoomSnapshot {
  roomId: string;
  visibility: RoomVisibility;
  roomCode: string | null;
  phase: RoomPhase;
  hostSlot: number | null;
  roundNumber: number;
  phaseTimerTicks: number;
  matchTargetWins: number;
  winnerSlot: number | null;
  serverTick: number;
  gravity: GravityState;
  slots: PlayerSlotSnapshot[];
  combatants: CombatantSnapshot[];
  spectators: SpectatorInfo[];
}

export interface ActionInput {
  seq: number;
  moveX: number;
  moveY: number;
  aimX: number;
  aimY: number;
  dash: boolean;
  shove: boolean;
}

export interface GameConfig {
  tickRateHz: number;
  dtSeconds: number;
  broadcastIntervalTicks: number;
  botDecisionIntervalTicks: number;
  maxSlots: number;
  matchTargetWins: number;
  gravityPhaseTicks: number;
  gravityWarningTicks: number;
  shoveAttributionTicks: number;
  reconnectGraceTicks: number;
  publicQueueBackfillTicks: number;
  publicRematchWaitTicks: number;
  countdownTicks: number;
  roundResultsTicks: number;
  waitingIdleTtlMs: number;
  privateCompletedTtlMs: number;
  arenaRadius: number;
  playerRadius: number;
  spawnRingRadius: number;
  gravityAccel: number;
  moveAccel: number;
  linearDamping: number;
  maxMoveSpeed: number;
  dashSpeed: number;
  dashDurationTicks: number;
  dashCooldownTicks: number;
  shoveRange: number;
  shoveHalfAngleDeg: number;
  shoveImpulse: number;
  shoveActiveTicks: number;
  shoveCooldownTicks: number;
}

export interface SessionAssignedEvent {
  slotIndex: number;
  reconnectToken: string;
  isSpectator: boolean;
}

export interface CombatEvent {
  tick: number;
  kind: "dash" | "shove_hit" | "eliminated";
  sourceSlot: number;
  targetSlot?: number;
}

export interface GravityWarningEvent {
  tick: number;
  nextDirection: GravityDirection;
  activatesInTicks: number;
}

export interface StandingEntry {
  slotIndex: number;
  displayName?: string;
  roundWins: number;
  eliminations: number;
}

export interface RoundEndedEvent {
  roundNumber: number;
  winnerSlot: number | null;
  isDraw: boolean;
  standings: StandingEntry[];
}

export interface MatchEndedEvent {
  winnerSlot: number;
  finalStandings: Array<Required<StandingEntry>>;
}

export interface RoomErrorEvent {
  code: string;
  message: string;
}
