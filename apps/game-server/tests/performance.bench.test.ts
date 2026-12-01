import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { Client as ColyseusClient, type Room as ColyseusClientRoom } from "colyseus.js";
import { ClientMessageType, ServerEventType } from "@gravity-brawl/shared";
import { createGameServerApp, type ServerContext } from "../src/index.js";
import { GravityBrawlRoom } from "../src/rooms/GravityBrawlRoom.js";

async function waitUntil(predicate: () => boolean, timeoutMs = 15000): Promise<void> {
  const start = Date.now();
  while (!predicate()) {
    if (Date.now() - start > timeoutMs) {
      throw new Error("Timed out waiting for condition");
    }
    await new Promise((r) => setTimeout(r, 20));
  }
}

describe("Server 60 Hz CPU performance & 20 Hz multi-room 8-combatant soak benchmark", () => {
  let ctx: ServerContext;
  let port: number;

  beforeAll(async () => {
    ctx = createGameServerApp({ port: 0, clientOrigin: "*" });
    ctx.gameServer.define("gravity_brawl_perf", GravityBrawlRoom, {
      logger: ctx.logger,
      tickMetrics: ctx.tickMetrics,
      registry: ctx.registry,
      configOverrides: {
        countdownTicks: 2,
        roundResultsTicks: 10,
        publicQueueBackfillTicks: 1000,
        matchTargetWins: 3
      }
    });
    port = await ctx.listen(0);
  });

  afterAll(async () => {
    await ctx.shutdown();
  });

  it("sustains 4 concurrent 8-combatant rooms at 60 Hz within <= 8 ms avg and < 16.67 ms p99 tick CPU and >= 20 Hz patch cadence", async () => {
    const client = new ColyseusClient(`ws://127.0.0.1:${port}`);
    const rooms: ColyseusClientRoom[] = [];
    const patchCounts: number[] = [0, 0, 0, 0];

    for (let i = 0; i < 4; i++) {
      const r = await client.create("gravity_brawl_perf", {
        displayName: `Bench-${i + 1}`,
        mode: "public"
      });
      r.onMessage(ServerEventType.SESSION_ASSIGNED, () => {});
      r.onMessage(ServerEventType.COMBAT_EVENT, () => {});
      r.onMessage(ServerEventType.GRAVITY_WARNING, () => {});
      r.onMessage(ServerEventType.ROUND_ENDED, () => {});
      r.onMessage(ServerEventType.MATCH_ENDED, () => {});
      r.onMessage(ServerEventType.ROOM_ERROR, () => {});
      rooms.push(r);
    }

    for (const r of rooms) {
      r.send(ClientMessageType.HOST_START_MATCH, {});
    }

    await waitUntil(() =>
      rooms.every((r) => (r.state as { phase: string }).phase === "playing")
    );

    // Measure live 60 Hz physics + 20 Hz Colyseus schema patches for 1.5s wall time
    rooms.forEach((r, idx) => {
      r.onStateChange(() => {
        if ((r.state as { phase: string }).phase === "playing") {
          patchCounts[idx] = (patchCounts[idx] ?? 0) + 1;
        }
      });
    });

    await new Promise((r) => setTimeout(r, 1500));

    // Pump synthetic player inputs across rooms during soak window
    for (let s = 1; s <= 15; s++) {
      rooms.forEach((r) => {
        r.send(ClientMessageType.PLAYER_INPUT, {
          seq: s,
          moveX: Math.cos(s),
          moveY: Math.sin(s),
          aimX: 1,
          aimY: 0,
          dash: s % 5 === 0,
          shove: s % 4 === 0
        });
      });
      await new Promise((r) => setTimeout(r, 35));
    }

    const metrics = ctx.tickMetrics.getSummary();
    expect(metrics.count).toBeGreaterThanOrEqual(250);
    expect(metrics.avgMs).toBeLessThanOrEqual(8.0);
    expect(metrics.p99Ms).toBeLessThan(16.67);

    // Over 2.0s at 20 Hz patch cadence, each playing room emits >= 15 state patches
    for (const count of patchCounts) {
      expect(count).toBeGreaterThanOrEqual(15);
    }

    for (const r of rooms) {
      await r.leave(true);
    }
  });
});
