import { describe, expect, it } from "vitest";
import {
  DEFAULT_GAME_CONFIG,
  JoinRoomOptionsSchema,
  PlayerInputSchema,
  PrivateJoinRequestSchema,
  RematchVoteSchema,
  clampMoveVector,
  generateRoomCode,
  isValidRoomCode,
  normalizeAimVector,
  sanitizeDisplayName
} from "../src/index.js";

describe("shared schemas & validation utilities", () => {
  it("exposes expected MVP defaults", () => {
    expect(DEFAULT_GAME_CONFIG.tickRateHz).toBe(60);
    expect(DEFAULT_GAME_CONFIG.gravityPhaseTicks).toBe(900);
    expect(DEFAULT_GAME_CONFIG.gravityWarningTicks).toBe(120);
    expect(DEFAULT_GAME_CONFIG.maxSlots).toBe(8);
    expect(DEFAULT_GAME_CONFIG.matchTargetWins).toBe(3);
  });

  it("validates finite numbers and rejects NaN / Infinity in PlayerInputSchema", () => {
    const valid = PlayerInputSchema.safeParse({
      seq: 1,
      moveX: 0.5,
      moveY: -0.5,
      aimX: 1,
      aimY: 0,
      dash: false,
      shove: true
    });
    expect(valid.success).toBe(true);

    expect(
      PlayerInputSchema.safeParse({
        seq: 1,
        moveX: Number.NaN,
        moveY: 0,
        aimX: 1,
        aimY: 0,
        dash: false,
        shove: false
      }).success
    ).toBe(false);

    expect(
      PlayerInputSchema.safeParse({
        seq: 1,
        moveX: 0,
        moveY: Number.POSITIVE_INFINITY,
        aimX: 1,
        aimY: 0,
        dash: false,
        shove: false
      }).success
    ).toBe(false);
  });

  it("clamps movement vectors to unit radius and normalizes aim", () => {
    const clamped = clampMoveVector(3, 4);
    expect(Math.hypot(clamped.moveX, clamped.moveY)).toBeCloseTo(1, 6);

    const aim = normalizeAimVector(0, 0, 0, -1);
    expect(aim).toEqual({ aimX: 0, aimY: -1 });
  });

  it("sanitizes display names and uses Pilot fallback when blank", () => {
    expect(sanitizeDisplayName("  <script>Nova</script>  ")).toBe("scriptNova/scrip");
    expect(sanitizeDisplayName("   \u0000\u0007   ", 42)).toBe("Pilot-0042");
    expect(sanitizeDisplayName("  Star   Kid  ")).toBe("Star Kid");
  });

  it("generates and normalizes unambiguous 4-character room codes", () => {
    const code = generateRoomCode(() => 0.1234);
    expect(code).toHaveLength(4);
    expect(isValidRoomCode(code)).toBe(true);
    expect(isValidRoomCode("ab01")).toBe(false);
    expect(isValidRoomCode("k7qm")).toBe(true);

    const parsed = PrivateJoinRequestSchema.safeParse({
      roomCode: " k7qm ",
      displayName: "Orbit"
    });
    expect(parsed.success).toBe(true);
    if (parsed.success) {
      expect(parsed.data.roomCode).toBe("K7QM");
    }
  });

  it("validates JoinRoomOptionsSchema reconnect token format and RematchVoteSchema", () => {
    expect(
      JoinRoomOptionsSchema.safeParse({
        displayName: "Nova",
        mode: "reconnect",
        reconnectToken: "a_valid_csprng_token_of_at_least_32_characters"
      }).success
    ).toBe(true);

    expect(
      JoinRoomOptionsSchema.safeParse({
        displayName: "Nova",
        mode: "reconnect",
        reconnectToken: "short"
      }).success
    ).toBe(false);

    expect(RematchVoteSchema.safeParse({ ready: true }).success).toBe(true);
    expect(RematchVoteSchema.safeParse({ ready: false }).success).toBe(true);
  });
});
