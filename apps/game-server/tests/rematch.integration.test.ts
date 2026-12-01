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

function attachQuietListeners(room: ColyseusClientRoom): void {
  room.onMessage(ServerEventType.COMBAT_EVENT, () => {});
  room.onMessage(ServerEventType.GRAVITY_WARNING, () => {});
  room.onMessage(ServerEventType.ROUND_ENDED, () => {});
  room.onMessage(ServerEventType.MATCH_ENDED, () => {});
  room.onMessage(ServerEventType.ROOM_ERROR, () => {});
}

describe("Public rematch voting & private match_results host transfer", () => {
  let ctx: ServerContext;
  let port: number;

  beforeAll(async () => {
    ctx = createGameServerApp({ port: 0, clientOrigin: "*" });
    ctx.gameServer.define("gravity_brawl_rematch", GravityBrawlRoom, {
      logger: ctx.logger,
      tickMetrics: ctx.tickMetrics,
      registry: ctx.registry,
      testTicksPerInterval: 15,
      configOverrides: {
        countdownTicks: 2,
        roundResultsTicks: 2,
        publicQueueBackfillTicks: 1000,
        publicRematchWaitTicks: 1800 // ~2.0 s at 15x soak speed
      }
    });
    port = await ctx.listen(0);
  });

  afterAll(async () => {
    await ctx.shutdown();
  });

  it("public rematch: immediate start when all vote ready, withdrawal via ready:false, and 0-vote room disposal", async () => {
    const client = new ColyseusClient(`ws://127.0.0.1:${port}`);
    const r1 = await client.create("gravity_brawl_rematch", { displayName: "One", mode: "public" });
    const r2 = await client.joinById(r1.roomId, { displayName: "Two", mode: "public" });
    attachQuietListeners(r1);
    attachQuietListeners(r2);

    const s1 = r1.state as {
      phase: string;
      slots: Map<string, { roundWins: number; participantType: string }>;
    };

    r1.send(ClientMessageType.HOST_START_MATCH, {});
    await waitUntil(() => s1.phase === "match_results", 15000);

    // Vote ready:true, then withdraw ready:false -> must NOT start immediately
    r1.send(ClientMessageType.REMATCH_VOTE, { ready: true });
    r1.send(ClientMessageType.REMATCH_VOTE, { ready: false });
    await new Promise((r) => setTimeout(r, 60));
    expect(s1.phase).toBe("match_results");

    // Both vote ready:true -> starts immediately with scores reset to 0
    r1.send(ClientMessageType.REMATCH_VOTE, { ready: true });
    r2.send(ClientMessageType.REMATCH_VOTE, { ready: true });
    await waitUntil(() => s1.phase === "countdown" || s1.phase === "playing", 3000);

    s1.slots.forEach((slot) => {
      expect(slot.roundWins).toBe(0);
    });

    // Wait for second match to finish, then cast 0 votes -> room closes cleanly on timer expiry
    let secondMatchEnded = false;
    r1.onMessage(ServerEventType.MATCH_ENDED, () => {
      secondMatchEnded = true;
    });
    await waitUntil(() => secondMatchEnded, 15000);
    let closed1 = false;
    let closed2 = false;
    r1.onLeave(() => {
      closed1 = true;
    });
    r2.onLeave(() => {
      closed2 = true;
    });

    await waitUntil(() => closed1 && closed2, 6000);
    expect(closed1).toBe(true);
    expect(closed2).toBe(true);
  });

  it("public rematch: partial vote waits for timer then starts with rematching human + bots, and supports early Start with Bots", async () => {
    const client = new ColyseusClient(`ws://127.0.0.1:${port}`);
    const r1 = await client.create("gravity_brawl_rematch", { displayName: "Voter", mode: "public" });
    const r2 = await client.joinById(r1.roomId, { displayName: "Silent", mode: "public" });
    attachQuietListeners(r1);
    attachQuietListeners(r2);

    const s1 = r1.state as { phase: string };
    r1.send(ClientMessageType.HOST_START_MATCH, {});
    await waitUntil(() => s1.phase === "match_results", 15000);

    // Non-voter cannot trigger Start with Bots early
    r2.send(ClientMessageType.MATCHMAKING_START_WITH_BOTS, {});
    await new Promise((r) => setTimeout(r, 60));
    expect(s1.phase).toBe("match_results");

    // Only r1 votes Rematch -> waits (still match_results briefly), then Rematch voter triggers Start with Bots early
    r1.send(ClientMessageType.REMATCH_VOTE, { ready: true });
    await new Promise((r) => setTimeout(r, 60));
    expect(s1.phase).toBe("match_results");

    let r2Kicked = false;
    r2.onLeave(() => {
      r2Kicked = true;
    });

    r1.send(ClientMessageType.MATCHMAKING_START_WITH_BOTS, {});
    await waitUntil(() => s1.phase === "countdown" || s1.phase === "playing", 3000);
    await waitUntil(() => r2Kicked, 2000);
    expect(r2Kicked).toBe(true);

    await r1.leave(true);
  });

  it("private match_results: transfers host to longest-connected Rematch voter on host leave, or closes if none voted Rematch", async () => {
    const client = new ColyseusClient(`ws://127.0.0.1:${port}`);

    // Case A: guest voted Rematch -> host leaves -> guest becomes host
    const hostA = await client.create("gravity_brawl_rematch", {
      displayName: "HostA",
      mode: "private_create",
      visibility: "private",
      roomCode: "RMTA"
    });
    const guestA1 = await client.joinById(hostA.roomId, { displayName: "NonVoter", mode: "private_join" });
    const guestA2 = await client.joinById(hostA.roomId, { displayName: "RematchVoter", mode: "private_join" });
    attachQuietListeners(hostA);
    attachQuietListeners(guestA1);
    attachQuietListeners(guestA2);

    const sa = hostA.state as { phase: string; hostSlot: number };
    hostA.send(ClientMessageType.HOST_START_MATCH, {});
    await waitUntil(() => sa.phase === "match_results", 15000);

    // Only slot 2 (guestA2) voted Rematch
    guestA2.send(ClientMessageType.REMATCH_VOTE, { ready: true });
    await new Promise((r) => setTimeout(r, 40));
    hostA.send(ClientMessageType.LEAVE_ROOM, {});

    await waitUntil(() => (guestA2.state as { hostSlot: number }).hostSlot === 2, 2000);
    expect((guestA2.state as { hostSlot: number }).hostSlot).toBe(2);

    await guestA1.leave(true);
    await guestA2.leave(true);

    // Case B: no remaining human voted Rematch -> host leaves -> room closes
    const hostB = await client.create("gravity_brawl_rematch", {
      displayName: "HostB",
      mode: "private_create",
      visibility: "private",
      roomCode: "RMTB"
    });
    const guestB = await client.joinById(hostB.roomId, { displayName: "IdleGuest", mode: "private_join" });
    attachQuietListeners(hostB);
    attachQuietListeners(guestB);

    const sb = hostB.state as { phase: string };
    hostB.send(ClientMessageType.HOST_START_MATCH, {});
    await waitUntil(() => sb.phase === "match_results", 15000);

    let guestBClosed = false;
    guestB.onLeave(() => {
      guestBClosed = true;
    });
    hostB.send(ClientMessageType.LEAVE_ROOM, {});
    await waitUntil(() => guestBClosed, 3000);
    expect(guestBClosed).toBe(true);
  });
});
