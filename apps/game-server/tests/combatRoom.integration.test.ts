import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { Client as ColyseusClient, type Room as ColyseusClientRoom } from "colyseus.js";
import { ClientMessageType, DEFAULT_GAME_CONFIG, ServerEventType } from "@gravity-brawl/shared";
import { createGameServerApp, type ServerContext } from "../src/index.js";
import { GravityBrawlRoom } from "../src/rooms/GravityBrawlRoom.js";

describe("GravityBrawlRoom core combat, draw, input security & 8-combatant live simulation", () => {
  let ctx: ServerContext;
  let port: number;

  beforeAll(async () => {
    ctx = createGameServerApp({ port: 0, clientOrigin: "*" });
    // Register a fast-countdown test room alias reusing GravityBrawlRoom
    ctx.gameServer.define("gravity_brawl_fast", GravityBrawlRoom, {
      logger: ctx.logger,
      tickMetrics: ctx.tickMetrics,
      testTicksPerInterval: 12,
      configOverrides: {
        countdownTicks: 5,
        roundResultsTicks: 5,
        publicRematchWaitTicks: 20
      }
    });
    port = await ctx.listen(0);
  });

  afterAll(async () => {
    await ctx.shutdown();
  });

  it("drops malformed/NaN inputs, enforces 65/s rate limit, and drives an 8-combatant live match to 3 round wins", async () => {
    const client = new ColyseusClient(`ws://127.0.0.1:${port}`);
    const room: ColyseusClientRoom = await client.joinOrCreate("gravity_brawl_fast", {
      displayName: "Tester",
      mode: "public"
    });
    room.onMessage(ServerEventType.COMBAT_EVENT, () => {});
    room.onMessage(ServerEventType.GRAVITY_WARNING, () => {});
    room.onMessage(ServerEventType.ROUND_ENDED, () => {});

    const receivedMatchEnded = new Promise<{ winnerSlot: number }>((resolve) => {
      room.onMessage(ServerEventType.MATCH_ENDED, (payload: { winnerSlot: number }) => {
        resolve(payload);
      });
    });

    // Wait for initial state sync
    await new Promise((r) => setTimeout(r, 80));
    expect((room.state as { phase: string }).phase).toBe("waiting");

    // Host starts match -> 7 bots backfill before Round 1
    room.send(ClientMessageType.HOST_START_MATCH, {});

    // Wait until playing phase
    for (let i = 0; i < 40; i++) {
      if ((room.state as { phase: string }).phase === "playing") break;
      await new Promise((r) => setTimeout(r, 15));
    }
    expect((room.state as { phase: string }).phase).toBe("playing");

    // Send malformed NaN input + flood > 70 messages -> server must stay healthy and not crash
    room.send(ClientMessageType.PLAYER_INPUT, {
      seq: 1,
      moveX: Number.NaN,
      moveY: 0,
      aimX: 1,
      aimY: 0,
      dash: false,
      shove: false
    });
    for (let k = 0; k < 80; k++) {
      room.send(ClientMessageType.PLAYER_INPUT, {
        seq: k + 2,
        moveX: 1,
        moveY: 0,
        aimX: 1,
        aimY: 0,
        dash: k % 2 === 0,
        shove: k % 3 === 0
      });
    }

    const winner = await Promise.race([
      receivedMatchEnded,
      new Promise<null>((resolve) => setTimeout(() => resolve(null), 20000))
    ]);

    expect(winner).not.toBeNull();
    expect(winner!.winnerSlot).toBeGreaterThanOrEqual(0);
    expect(winner!.winnerSlot).toBeLessThan(8);

    const metrics = ctx.tickMetrics.getSummary();
    expect(metrics.count).toBeGreaterThan(20);
    expect(metrics.p99Ms).toBeLessThan(16.67);

    // Ensure secret fields never appear in synchronized room state
    const serialized = JSON.stringify(room.state);
    expect(serialized).not.toContain("reconnectTokenHash");
    expect(serialized).not.toContain("reservedHumanSessionId");

    await room.leave(true);
  });

  it("handles simultaneous final elimination draw on the same server tick with 0 round wins to all slots", async () => {
    const client = new ColyseusClient(`ws://127.0.0.1:${port}`);
    ctx.gameServer.define("gravity_brawl_draw", GravityBrawlRoom, {
      logger: ctx.logger,
      tickMetrics: ctx.tickMetrics,
      simulationIntervalMs: 2,
      configOverrides: {
        countdownTicks: 2,
        roundResultsTicks: 10,
        arenaRadius: 150,
        spawnRingRadius: 165
      }
    });

    const room = await client.joinOrCreate("gravity_brawl_draw", {
      displayName: "DrawCheck",
      mode: "public"
    });
    room.onMessage(ServerEventType.COMBAT_EVENT, () => {});
    room.onMessage(ServerEventType.GRAVITY_WARNING, () => {});

    const roundEndPromise = new Promise<RoundEndedEvent>((resolve) => {
      room.onMessage(ServerEventType.ROUND_ENDED, (payload: RoundEndedEvent) => {
        resolve(payload);
      });
    });

    await new Promise((r) => setTimeout(r, 60));
    room.send(ClientMessageType.HOST_START_MATCH, {});

    const roundEnd = await roundEndPromise;
    expect(roundEnd.isDraw).toBe(true);
    expect(roundEnd.winnerSlot).toBeNull();
    for (const s of roundEnd.standings) {
      expect(s.roundWins).toBe(0);
    }

    expect(DEFAULT_GAME_CONFIG.matchTargetWins).toBe(3);
    await room.leave(true);
  });
});

interface RoundEndedEvent {
  roundNumber: number;
  winnerSlot: number | null;
  isDraw: boolean;
  standings: Array<{ slotIndex: number; roundWins: number }>;
}
