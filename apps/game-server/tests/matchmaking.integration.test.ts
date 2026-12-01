import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { Client as ColyseusClient } from "colyseus.js";
import { ClientMessageType, ServerEventType } from "@gravity-brawl/shared";
import { createGameServerApp, type ServerContext } from "../src/index.js";

describe("Public matchmaking & concurrent capacity enforcement", () => {
  let ctx: ServerContext;
  let port: number;
  let baseUrl: string;

  beforeAll(async () => {
    ctx = createGameServerApp({ port: 0, clientOrigin: "*" });
    port = await ctx.listen(0);
    baseUrl = `http://127.0.0.1:${port}`;
  });

  afterAll(async () => {
    await ctx.shutdown();
  });

  it("rejects invalid display names and supports solo matchmaking + immediate Start with Bots", async () => {
    const badRes = await fetch(`${baseUrl}/api/matchmaking/public`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ displayName: "A" })
    });
    expect(badRes.status).toBe(400);

    const res = await fetch(`${baseUrl}/api/matchmaking/public`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ displayName: "  <Nova>  " })
    });
    expect(res.status).toBe(200);
    const data = (await res.json()) as {
      roomId: string;
      reservation: Parameters<ColyseusClient["consumeSeatReservation"]>[0];
    };

    const client = new ColyseusClient(`ws://127.0.0.1:${port}`);
    const room = await client.consumeSeatReservation(data.reservation);
    room.onMessage(ServerEventType.COMBAT_EVENT, () => {});

    await new Promise((r) => setTimeout(r, 60));
    const state = room.state as {
      phase: string;
      slots: Map<string, { participantType: string; displayName: string }>;
    };
    expect(state.phase).toBe("waiting");
    expect(state.slots.get("0")?.displayName).toBe("Nova");

    room.send(ClientMessageType.MATCHMAKING_START_WITH_BOTS, {});
    await new Promise((r) => setTimeout(r, 80));

    expect(state.phase).toBe("countdown");
    let totalActive = 0;
    let botCount = 0;
    state.slots.forEach((s) => {
      if (s.participantType !== "empty") totalActive++;
      if (s.participantType === "bot") botCount++;
    });
    expect(totalActive).toBe(8);
    expect(botCount).toBe(7);

    await room.leave(true);
  });

  it("handles 10 concurrent public matchmaking joins atomically without overbooking 8 slots", async () => {
    const requests = Array.from({ length: 10 }, (_, i) =>
      fetch(`${baseUrl}/api/matchmaking/public`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ displayName: `Player-${i + 1}` })
      }).then(async (r) => ({ status: r.status, body: await r.json() }))
    );

    const responses = await Promise.all(requests);
    const roomCounts = new Map<string, number>();

    for (const resp of responses) {
      expect(resp.status).toBe(200);
      const roomId = (resp.body as { roomId: string }).roomId;
      roomCounts.set(roomId, (roomCounts.get(roomId) ?? 0) + 1);
    }

    // Must never exceed 8 seats in any single room; overflow routed cleanly to a 2nd room
    expect(roomCounts.size).toBe(2);
    for (const count of roomCounts.values()) {
      expect(count).toBeLessThanOrEqual(8);
    }
    expect(Array.from(roomCounts.values()).sort((a, b) => a - b)).toEqual([2, 8]);
  });
});
