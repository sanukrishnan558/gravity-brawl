import http from "node:http";
import express from "express";
import cors from "cors";
import { Server } from "colyseus";
import { WebSocketTransport } from "@colyseus/ws-transport";
import { createLogger, TickMetricsTracker } from "./observability/logger.js";
import { GravityBrawlRoom } from "./rooms/GravityBrawlRoom.js";
import { RoomRegistry } from "./rooms/RoomRegistry.js";
import { registerMatchmakingRoutes } from "./http/matchmakingRoutes.js";
import { registerPrivateRoomRoutes } from "./http/privateRoomRoutes.js";
import type pino from "pino";

export interface BootstrapOptions {
  port?: number;
  clientOrigin?: string;
  logger?: pino.Logger;
}

export interface ServerContext {
  app: express.Express;
  httpServer: http.Server;
  gameServer: Server;
  logger: pino.Logger;
  tickMetrics: TickMetricsTracker;
  registry: RoomRegistry;
  getHealthStats: () => { activeRooms: number; activeHumans: number };
  setHealthStatsProvider: (fn: () => { activeRooms: number; activeHumans: number }) => void;
  listen: (port?: number) => Promise<number>;
  shutdown: () => Promise<void>;
}

export function createGameServerApp(options: BootstrapOptions = {}): ServerContext {
  const logger = options.logger ?? createLogger();
  const tickMetrics = new TickMetricsTracker();
  const registry = new RoomRegistry();
  const app = express();
  const clientOrigin = options.clientOrigin ?? process.env.CLIENT_ORIGIN ?? "http://localhost:3000";

  app.use(
    cors({
      origin: clientOrigin,
      credentials: false
    })
  );
  app.use(express.json({ limit: "8kb" }));

  const startedAt = Date.now();
  let statsProvider: () => { activeRooms: number; activeHumans: number } = () =>
    registry.getStats();

  app.get("/health", (_req, res) => {
    const stats = statsProvider();
    res.status(200).json({
      status: "ok",
      activeRooms: stats.activeRooms,
      activeHumans: stats.activeHumans,
      uptimeSec: Math.floor((Date.now() - startedAt) / 1000),
      tickMetrics: tickMetrics.getSummary()
    });
  });

  registerMatchmakingRoutes(app, registry, logger, "gravity_brawl");
  registerPrivateRoomRoutes(app, registry, logger, "gravity_brawl");

  const httpServer = http.createServer(app);
  const gameServer = new Server({
    transport: new WebSocketTransport({
      server: httpServer
    })
  });

  gameServer.define("gravity_brawl", GravityBrawlRoom, {
    logger,
    tickMetrics,
    registry
  });

  return {
    app,
    httpServer,
    gameServer,
    logger,
    tickMetrics,
    registry,
    getHealthStats: () => statsProvider(),
    setHealthStatsProvider: (fn) => {
      statsProvider = fn;
    },
    listen: async (port = options.port ?? Number(process.env.PORT ?? 2567)) => {
      await gameServer.listen(port);
      const addr = httpServer.address();
      const boundPort = typeof addr === "object" && addr ? addr.port : port;
      logger.info({ port: boundPort, clientOrigin }, "Gravity Brawl game server listening");
      return boundPort;
    },
    shutdown: async () => {
      logger.info("Shutting down Gravity Brawl game server");
      await gameServer.gracefullyShutdown(false);
    }
  };
}

const isMainModule =
  typeof process !== "undefined" &&
  process.argv[1] !== undefined &&
  import.meta.url.endsWith(process.argv[1].replace(/\\/g, "/"));

if (isMainModule) {
  const ctx = createGameServerApp();
  void ctx.listen();
  const onSignal = () => {
    void ctx.shutdown().then(() => process.exit(0));
  };
  process.on("SIGINT", onSignal);
  process.on("SIGTERM", onSignal);
}
