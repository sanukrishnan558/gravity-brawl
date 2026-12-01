import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { Client as ColyseusClient } from "colyseus.js";
import { ClientMessageType, ROOM_CODE_REGEX, ServerEventType } from "@gravity-brawl/shared";
import { createGameServerApp, type ServerContext } from "../src/index.js";

describe("Private rooms, 4-char codes, host transfer & concurrent join cap", () => {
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

  it("creates private room, joins case-insensitively, transfers host in waiting room, and backfills bots on start", async () => {
    const createRes = await fetch(`${baseUrl}/api/rooms/private`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ displayName: "HostAlpha" })
    });
    expect(createRes.status).toBe(201);
    const created = (await createRes.json()) as {
      roomCode: string;
      reservation: Parameters<ColyseusClient["consumeSeatReservation"]>[0];
    };
    expect(ROOM_CODE_REGEX.test(created.roomCode)).toBe(true);

    const client = new ColyseusClient(`ws://127.0.0.1:${port}`);
    const hostRoom = await client.consumeSeatReservation(created.reservation);
    hostRoom.onMessage(ServerEventType.COMBAT_EVENT, () => {});
    hostRoom.onMessage(ServerEventType.ROOM_ERROR, () => {});

    // Join using lowercase code
    const joinRes = await fetch(`${baseUrl}/api/rooms/private/join`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        roomCode: created.roomCode.toLowerCase(),
        displayName: "GuestBeta"
      })
    });
    expect(joinRes.status).toBe(200);
    const joined = (await joinRes.json()) as {
      roomCode: string;
      reservation: Parameters<ColyseusClient["consumeSeatReservation"]>[0];
    };
    expect(joined.roomCode).toBe(created.roomCode);

    const guestRoom = await client.consumeSeatReservation(joined.reservation);
    guestRoom.onMessage(ServerEventType.COMBAT_EVENT, () => {});
    guestRoom.onMessage(ServerEventType.ROOM_ERROR, () => {});

    await new Promise((r) => setTimeout(r, 80));
    const guestState = guestRoom.state as {
      phase: string;
      hostSlot: number;
      slots: Map<string, { participantType: string; isHost: boolean }>;
    };
    expect(guestState.hostSlot).toBe(0);

    // Host leaves waiting room -> GuestBeta (slot 1) becomes host
    hostRoom.send(ClientMessageType.LEAVE_ROOM, {});
    await new Promise((r) => setTimeout(r, 80));
    expect(guestState.hostSlot).toBe(1);
    expect(guestState.slots.get("1")?.isHost).toBe(true);

    // New host starts match -> 7 bots backfill to 8 combatants
    guestRoom.send(ClientMessageType.HOST_START_MATCH, {});
    await new Promise((r) => setTimeout(r, 80));
    expect(guestState.phase).toBe("countdown");

    let activeCount = 0;
    let botCount = 0;
    guestState.slots.forEach((s) => {
      if (s.participantType !== "empty") activeCount++;
      if (s.participantType === "bot") botCount++;
    });
    expect(activeCount).toBe(8);
    expect(botCount).toBe(7);

    // Joining an already-active match must be rejected with 409 MATCH_IN_PROGRESS
    const lateJoin = await fetch(`${baseUrl}/api/rooms/private/join`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ roomCode: created.roomCode, displayName: "LateUser" })
    });
    expect(lateJoin.status).toBe(409);
    const lateBody = (await lateJoin.json()) as { code: string };
    expect(lateBody.code).toBe("MATCH_IN_PROGRESS");

    await guestRoom.leave(true);
  });

  it("enforces atomic 8-slot capacity across simultaneous private room joins without overbooking", async () => {
    const createRes = await fetch(`${baseUrl}/api/rooms/private`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ displayName: "RaceHost" })
    });
    const created = (await createRes.json()) as {
      roomCode: string;
      reservation: Parameters<ColyseusClient["consumeSeatReservation"]>[0];
    };

    const client = new ColyseusClient(`ws://127.0.0.1:${port}`);
    const hostRoom = await client.consumeSeatReservation(created.reservation);

    // Race 10 simultaneous joins for 7 remaining seats
    const race = Array.from({ length: 10 }, (_, i) =>
      fetch(`${baseUrl}/api/rooms/private/join`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ roomCode: created.roomCode, displayName: `Racer-${i + 1}` })
      }).then(async (r) => ({ status: r.status, body: (await r.json()) as { code?: string } }))
    );

    const results = await Promise.all(race);
    const successes = results.filter((r) => r.status === 200);
    const fullRejects = results.filter((r) => r.status === 409 && r.body.code === "ROOM_FULL");

    expect(successes.length).toBe(7);
    expect(fullRejects.length).toBe(3);

    await hostRoom.leave(true);
  });

  it("rejects malformed/unknown codes and enforces brute-force rate limiting", async () => {
    const badFormat = await fetch(`${baseUrl}/api/rooms/private/join`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ roomCode: "00OO", displayName: "Tester" })
    });
    expect(badFormat.status).toBe(400);

    let gotRateLimited = false;
    for (let i = 0; i < 12; i++) {
      const resp = await fetch(`${baseUrl}/api/rooms/private/join`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ roomCode: "ZZZZ", displayName: "Tester" })
      });
      if (resp.status === 429) {
        gotRateLimited = true;
        break;
      }
      expect(resp.status).toBe(404);
    }
    expect(gotRateLimited).toBe(true);
  });
});
