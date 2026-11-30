import { z } from "zod";
import { ROOM_CODE_REGEX } from "../utils/validation.js";

export const DisplayNameSchema = z
  .string()
  .trim()
  .min(2, "Display name must be at least 2 characters.")
  .max(16, "Display name must be 16 characters or fewer.");

export const RoomCodeSchema = z
  .string()
  .trim()
  .toUpperCase()
  .regex(ROOM_CODE_REGEX, "Room code must be 4 valid characters (no 0/O or 1/I).");

export const ReconnectTokenSchema = z
  .string()
  .min(32)
  .max(128)
  .regex(/^[A-Za-z0-9_-]+$/, "Invalid reconnect token format.");

export const JoinRoomOptionsSchema = z.object({
  displayName: DisplayNameSchema,
  reconnectToken: ReconnectTokenSchema.optional(),
  mode: z.enum(["public", "private_create", "private_join", "reconnect"]),
  roomCode: RoomCodeSchema.optional()
});

export type JoinRoomOptions = z.infer<typeof JoinRoomOptionsSchema>;

export const PublicMatchmakingRequestSchema = z.object({
  displayName: DisplayNameSchema
});

export const PrivateCreateRequestSchema = z.object({
  displayName: DisplayNameSchema
});

export const PrivateJoinRequestSchema = z.object({
  roomCode: RoomCodeSchema,
  displayName: DisplayNameSchema
});

export const PlayerInputSchema = z.object({
  seq: z.number().int().min(0),
  moveX: z.number().finite(),
  moveY: z.number().finite(),
  aimX: z.number().finite(),
  aimY: z.number().finite(),
  dash: z.boolean(),
  shove: z.boolean()
});

export const EmptyMessageSchema = z.object({}).strict().optional().default({});

export const RematchVoteSchema = z.object({
  ready: z.boolean()
});

export const ClientMessageType = {
  PLAYER_INPUT: "player_input",
  HOST_START_MATCH: "host_start_match",
  MATCHMAKING_START_WITH_BOTS: "matchmaking_start_with_bots",
  REMATCH_VOTE: "rematch_vote",
  LEAVE_ROOM: "leave_room"
} as const;

export const ServerEventType = {
  SESSION_ASSIGNED: "session_assigned",
  COMBAT_EVENT: "combat_event",
  GRAVITY_WARNING: "gravity_warning",
  ROUND_ENDED: "round_ended",
  MATCH_ENDED: "match_ended",
  ROOM_ERROR: "room_error"
} as const;
