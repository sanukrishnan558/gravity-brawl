import { MapSchema, Schema, type } from "@colyseus/schema";
import { DEFAULT_GAME_CONFIG } from "@gravity-brawl/shared";

/**
 * Server-only authentication & slot-ownership metadata.
 * NEVER attached to synchronized @colyseus/schema state.
 */
export interface ServerSlotAuthRecord {
  slotIndex: number;
  sessionId: string | null;
  reservedHumanSessionId: string | null;
  reconnectTokenHash: string | null;
  rematchVoted: boolean;
  connectedAtMs: number;
}

export class GravitySchema extends Schema {
  @type("string") direction: string = "down";
  @type("string") nextDirection: string = "left";
  @type("uint16") phaseElapsedTicks: number = 0;
  @type("boolean") warningActive: boolean = false;
}

export class PlayerSlotSchema extends Schema {
  @type("uint8") slotIndex: number = 0;
  @type("string") participantType: string = "empty";
  @type("string") displayName: string = "";
  @type("uint8") colorIndex: number = 0;
  @type("boolean") isHost: boolean = false;
  @type("uint8") roundWins: number = 0;
  @type("uint16") eliminations: number = 0;
  @type("string") connectionStatus: string = "empty";
  @type("uint16") graceRemainingTicks: number = 0;
  @type("boolean") spectatingActiveRound: boolean = false;
}

export class CombatantSchema extends Schema {
  @type("uint8") slotIndex: number = 0;
  @type("boolean") alive: boolean = false;
  @type("float32") x: number = 0;
  @type("float32") y: number = 0;
  @type("float32") vx: number = 0;
  @type("float32") vy: number = 0;
  @type("float32") aimX: number = 1;
  @type("float32") aimY: number = 0;
  @type("uint16") dashCooldownTicks: number = 0;
  @type("uint16") shoveCooldownTicks: number = 0;
  @type("boolean") dashActive: boolean = false;
  @type("boolean") shoveActive: boolean = false;
}

export class SpectatorSchema extends Schema {
  @type("string") sessionKey: string = "";
  @type("uint8") slotIndex: number = 0;
  @type("string") displayName: string = "";
}

export class GravityBrawlSchema extends Schema {
  @type("string") roomId: string = "";
  @type("string") visibility: string = "public";
  @type("string") roomCode: string = "";
  @type("string") phase: string = "waiting";
  @type("int8") hostSlot: number = -1;
  @type("uint16") roundNumber: number = 1;
  @type("uint16") phaseTimerTicks: number = 0;
  @type("uint8") matchTargetWins: number = DEFAULT_GAME_CONFIG.matchTargetWins;
  @type("int8") winnerSlot: number = -1;
  @type("uint32") serverTick: number = 0;
  @type(GravitySchema) gravity: GravitySchema = new GravitySchema();
  @type({ map: PlayerSlotSchema }) slots = new MapSchema<PlayerSlotSchema>();
  @type({ map: CombatantSchema }) combatants = new MapSchema<CombatantSchema>();
  @type({ map: SpectatorSchema }) spectators = new MapSchema<SpectatorSchema>();
}
