import { PassThrough } from "node:stream";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { Client as ColyseusClient, type Room as ColyseusClientRoom } from "colyseus.js";
import {
  ClientMessageType,
  DEFAULT_GAME_CONFIG,
  ServerEventType,
  type SessionAssignedEvent
} from "@gravity-brawl/shared";
import { createGameServerApp, type ServerContext } from "../src/index.js";
import { GravityBrawlRoom } from "../src/rooms/GravityBrawlRoom.js";
import { createLogger } from "../src/observability/logger.js";

async function waitUntil(predicate: () => boolean, timeoutMs = 15000): Promise<void> {
  const start = Date.now();
  while (!predicate()) {
    if (Date.now() - start > timeoutMs) {
      throw new Error("Timed out waiting for condition");
    }
    await new Promise((r) => setTimeout(r, 20));
  }
}

function attachSessionTracker(room: ColyseusClientRoom): {
  getLatest: () => SessionAssignedEvent | null;
} {
  let latest: SessionAssignedEvent | null = null;
  room.onMessage(ServerEventType.SESSION_ASSIGNED, (payload: SessionAssignedEvent) => {
    latest = payload;
  });
  room.onMessage(ServerEventType.COMBAT_EVENT, () => {});
  room.onMessage(ServerEventType.GRAVITY_WARNING, () => {});
  room.onMessage(ServerEventType.ROUND_ENDED, () => {});
  room.onMessage(ServerEventType.MATCH_ENDED, () => {});
  room.onMessage(ServerEventType.ROOM_ERROR, () => {});
  return { getLatest: () => latest };
}

describe("Reconnect security, slot-owned scoring, spectator return & room disposal", () => {
  let ctx: ServerContext;
  let port: number;

  beforeAll(async () => {
    ctx = createGameServerApp({ port: 0, clientOrigin: "*" });

    ctx.gameServer.define("gravity_brawl_reconnect", GravityBrawlRoom, {
      logger: ctx.logger,
      tickMetrics: ctx.tickMetrics,
      registry: ctx.registry,
      testTicksPerInterval: 4,
      configOverrides: {
        countdownTicks: 2,
        roundResultsTicks: 4,
        publicQueueBackfillTicks: 1000,
        reconnectGraceTicks: 300,
        matchTargetWins: 5
      }
    });

    ctx.gameServer.define("gravity_brawl_round_grace", GravityBrawlRoom, {
      logger: ctx.logger,
      tickMetrics: ctx.tickMetrics,
      registry: ctx.registry,
      testTicksPerInterval: 10,
      configOverrides: {
        countdownTicks: 2,
        roundResultsTicks: 2,
        publicQueueBackfillTicks: 1000,
        reconnectGraceTicks: 20,
        matchTargetWins: 4
      }
    });

    ctx.gameServer.define("gravity_brawl_idle_ttl", GravityBrawlRoom, {
      logger: ctx.logger,
      tickMetrics: ctx.tickMetrics,
      registry: ctx.registry,
      testTicksPerInterval: 10,
      configOverrides: {
        countdownTicks: 2,
        roundResultsTicks: 2,
        publicQueueBackfillTicks: 1000,
        waitingIdleTtlMs: 400
      }
    });

    ctx.gameServer.define("gravity_brawl_priv_disposal", GravityBrawlRoom, {
      logger: ctx.logger,
      tickMetrics: ctx.tickMetrics,
      registry: ctx.registry,
      testTicksPerInterval: 10,
      configOverrides: {
        countdownTicks: 2,
        roundResultsTicks: 2,
        publicQueueBackfillTicks: 1000,
        waitingIdleTtlMs: 30000,
        privateCompletedTtlMs: 1200,
        reconnectGraceTicks: 300,
        matchTargetWins: 2
      }
    });

    port = await ctx.listen(0);
  });

  afterAll(async () => {
    await ctx.shutdown();
  });

  it("redacts tokens from logs & schema, rotates tokens on valid reconnect, rate-limits brute force, and invalidates on leave_room", async () => {
    const stream = new PassThrough();
    let capturedLogs = "";
    stream.on("data", (chunk) => {
      capturedLogs += chunk.toString("utf8");
    });
    const testLogger = createLogger({ destination: stream });
    testLogger.info(
      {
        reconnectToken: "secret-raw-token-123",
        reconnectTokenHash: "secret-sha256-hash-456",
        options: { reconnectToken: "nested-secret-789" },
        headers: { authorization: "Bearer topsecret" }
      },
      "Test secret redaction"
    );
    expect(capturedLogs).not.toContain("secret-raw-token-123");
    expect(capturedLogs).not.toContain("secret-sha256-hash-456");
    expect(capturedLogs).not.toContain("nested-secret-789");
    expect(capturedLogs).not.toContain("Bearer topsecret");
    expect(capturedLogs).toContain("[REDACTED]");

    const client = new ColyseusClient(`ws://127.0.0.1:${port}`);
    const r1 = await client.create("gravity_brawl_reconnect", { displayName: "Alpha", mode: "public" });
    const t1 = attachSessionTracker(r1);
    const r2 = await client.joinById(r1.roomId, { displayName: "Beta", mode: "public" });
    attachSessionTracker(r2);

    await waitUntil(() => t1.getLatest() !== null);
    const initialSession = t1.getLatest()!;
    expect(initialSession.reconnectToken.length).toBeGreaterThanOrEqual(20);

    // Schema state must never expose token or hash fields
    const serializedState = JSON.stringify(r1.state);
    expect(serializedState).not.toContain("reconnectToken");
    expect(serializedState).not.toContain("reconnectTokenHash");
    expect(serializedState).not.toContain(initialSession.reconnectToken);

    r1.send(ClientMessageType.HOST_START_MATCH, {});
    const s2 = r2.state as {
      phase: string;
      slots: Map<string, { connectionStatus: string; graceRemainingTicks: number }>;
    };
    await waitUntil(() => s2.phase === "playing");

    // Abrupt unexpected disconnect triggers grace timer instead of vacating
    await r1.leave(false);
    await waitUntil(() => s2.slots.get("0")?.connectionStatus === "disconnected");
    expect(s2.slots.get("0")!.graceRemainingTicks).toBeGreaterThan(0);

    // Valid token recovery succeeds & rotates token immediately
    const r1Reconnected = await client.joinById(r2.roomId, {
      mode: "reconnect",
      reconnectToken: initialSession.reconnectToken
    });
    const t1Reconnected = attachSessionTracker(r1Reconnected);
    await waitUntil(() => t1Reconnected.getLatest() !== null);
    const rotatedSession = t1Reconnected.getLatest()!;
    expect(rotatedSession.slotIndex).toBe(0);
    expect(rotatedSession.reconnectToken).not.toBe(initialSession.reconnectToken);

    // Drop again and verify stale prior token fails, then verify rate limiting after 5 invalid attempts
    await r1Reconnected.leave(false);
    await waitUntil(() => s2.slots.get("0")?.connectionStatus === "disconnected");

    for (let attempt = 0; attempt < 5; attempt++) {
      await expect(
        client.joinById(r2.roomId, {
          mode: "reconnect",
          reconnectToken: initialSession.reconnectToken // stale prior token
        })
      ).rejects.toThrow(/INVALID_RECONNECT_TOKEN|401/);
    }

    await expect(
      client.joinById(r2.roomId, {
        mode: "reconnect",
        reconnectToken: rotatedSession.reconnectToken // blocked once IP/room hits threshold
      })
    ).rejects.toThrow(/RATE_LIMITED|429/);

    await r2.leave(true);

    // Explicit leave_room invalidates reconnectToken permanently even while room remains alive
    const a1 = await client.create("gravity_brawl_reconnect", { displayName: "Stay", mode: "public" });
    attachSessionTracker(a1);
    const a2 = await client.joinById(a1.roomId, { displayName: "Leaver", mode: "public" });
    const ta2 = attachSessionTracker(a2);
    await waitUntil(() => ta2.getLatest() !== null);
    const a2Token = ta2.getLatest()!.reconnectToken;

    a1.send(ClientMessageType.HOST_START_MATCH, {});
    const sa1 = a1.state as typeof s2;
    await waitUntil(() => sa1.phase === "playing");

    a2.send(ClientMessageType.LEAVE_ROOM, {});
    await waitUntil(() => sa1.slots.get("1")?.connectionStatus === "empty");
    await expect(
      client.joinById(a1.roomId, {
        mode: "reconnect",
        reconnectToken: a2Token
      })
    ).rejects.toThrow(/INVALID_RECONNECT_TOKEN|401/);

    await a1.leave(true);
  });

  it("handles mid-round grace expiry without mid-round bot, pre-round bot replacement with slot roundWins, and spectator rejoin/reclaim", async () => {
    expect(DEFAULT_GAME_CONFIG.reconnectGraceTicks).toBe(600);

    const client = new ColyseusClient(`ws://127.0.0.1:${port}`);
    const r1 = await client.create("gravity_brawl_round_grace", { displayName: "One", mode: "public" });
    const t1 = attachSessionTracker(r1);
    const r2 = await client.joinById(r1.roomId, { displayName: "Two", mode: "public" });
    attachSessionTracker(r2);

    await waitUntil(() => t1.getLatest() !== null);
    const r1Session = t1.getLatest()!;

    const s2 = r2.state as {
      phase: string;
      roundNumber: number;
      spectators: Map<string, { slotIndex: number; displayName: string }>;
      slots: Map<
        string,
        {
          participantType: string;
          connectionStatus: string;
          graceRemainingTicks: number;
          spectatingActiveRound: boolean;
          roundWins: number;
        }
      >;
      combatants: Map<string, { alive: boolean }>;
    };

    r1.send(ClientMessageType.HOST_START_MATCH, {});
    await waitUntil(() => s2.phase === "playing");

    // Abrupt drop during active round
    await r1.leave(false);
    await waitUntil(() => s2.slots.get("0")?.connectionStatus === "disconnected");

    // Wait for mid-round grace to expire -> slot eliminated WITHOUT spawning mid-round bot
    await waitUntil(() => s2.slots.get("0")?.graceRemainingTicks === 0 && s2.combatants.get("0")?.alive === false);
    expect(s2.slots.get("0")?.participantType).toBe("human");

    // Next round starts -> pre-round bot fills slot 0
    await waitUntil(() => s2.roundNumber >= 2 && s2.phase === "playing");
    expect(s2.slots.get("0")?.participantType).toBe("bot");
    const preReconnectWins = s2.slots.get("0")!.roundWins;

    // Returning human reconnects while replacement bot is playing -> joins as spectator for active round
    const r1Spec = await client.joinById(r2.roomId, {
      mode: "reconnect",
      reconnectToken: r1Session.reconnectToken
    });
    const t1Spec = attachSessionTracker(r1Spec);
    await waitUntil(() => t1Spec.getLatest() !== null);
    await waitUntil(() => s2.slots.get("0")?.spectatingActiveRound === true);
    expect(t1Spec.getLatest()!.isSpectator).toBe(true);
    expect(s2.slots.get("0")?.spectatingActiveRound).toBe(true);
    expect(s2.slots.get("0")?.participantType).toBe("bot"); // bot remains active this round
    expect(s2.spectators.size).toBe(1);

    const roundBeforeReclaim = s2.roundNumber;
    // Wait until the following round starts -> human reclaims slot with slot-owned roundWins retained
    await waitUntil(
      () =>
        (s2.roundNumber > roundBeforeReclaim && s2.slots.get("0")?.participantType === "human") ||
        s2.phase === "match_results",
      15000
    );

    if (s2.phase !== "match_results") {
      expect(s2.slots.get("0")?.participantType).toBe("human");
      expect(s2.slots.get("0")?.connectionStatus).toBe("connected");
      expect(s2.slots.get("0")?.spectatingActiveRound).toBe(false);
      expect(s2.slots.get("0")?.roundWins).toBeGreaterThanOrEqual(preReconnectWins);
      expect(s2.spectators.size).toBe(0);
    }

    await r1Spec.leave(true);
    await r2.leave(true);
  });

  it("enforces exact room disposal rules: empty waiting immediate, waiting idle TTL, private completed TTL, and active retention", async () => {
    expect(DEFAULT_GAME_CONFIG.waitingIdleTtlMs).toBe(15 * 60 * 1000);
    expect(DEFAULT_GAME_CONFIG.privateCompletedTtlMs).toBe(120 * 1000);

    const client = new ColyseusClient(`ws://127.0.0.1:${port}`);

    // 1. Empty waiting room -> immediate disposal on leave
    const rEmpty = await client.create("gravity_brawl_idle_ttl", { displayName: "Solo", mode: "public" });
    attachSessionTracker(rEmpty);
    let emptyClosed = false;
    rEmpty.onLeave(() => {
      emptyClosed = true;
    });
    await rEmpty.leave(true);
    await waitUntil(() => emptyClosed);
    await expect(client.joinById(rEmpty.roomId, { displayName: "Late", mode: "public" })).rejects.toThrow();

    // 2. Inactive waiting room -> waitingIdleTtlMs idle TTL disposes room automatically
    const rIdle = await client.create("gravity_brawl_idle_ttl", {
      visibility: "private",
      roomCode: "IDLE",
      displayName: "IdleHost"
    });
    attachSessionTracker(rIdle);
    let idleClosed = false;
    rIdle.onLeave(() => {
      idleClosed = true;
    });
    await waitUntil(() => idleClosed, 6000);
    expect(idleClosed).toBe(true);

    // 3. Active room remains alive during grace, and completed private room disposes on privateCompletedTtlMs
    const rPriv = await client.create("gravity_brawl_priv_disposal", {
      visibility: "private",
      roomCode: "DISP",
      displayName: "PrivHost"
    });
    const tPriv = attachSessionTracker(rPriv);
    await waitUntil(() => tPriv.getLatest() !== null);

    rPriv.send(ClientMessageType.HOST_START_MATCH, {});
    const pState = rPriv.state as { phase: string };
    await waitUntil(() => pState.phase === "playing");

    // Abrupt disconnect with 1 human -> room stays alive during grace window
    await rPriv.leave(false);
    await new Promise((r) => setTimeout(r, 40));
    const rPrivBack = await client.joinById(rPriv.roomId, {
      mode: "reconnect",
      reconnectToken: tPriv.getLatest()!.reconnectToken
    });
    attachSessionTracker(rPrivBack);
    const backState = rPrivBack.state as { phase: string };

    // Wait for match completion in private room, then privateCompletedTtlMs closes it
    let privCompletedClosed = false;
    rPrivBack.onLeave(() => {
      privCompletedClosed = true;
    });
    await waitUntil(() => backState.phase === "match_results", 15000);
    await waitUntil(() => privCompletedClosed, 6000);
    expect(privCompletedClosed).toBe(true);
  });
});
