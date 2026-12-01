import type express from "express";
import { PublicMatchmakingRequestSchema, sanitizeDisplayName } from "@gravity-brawl/shared";
import type { RoomRegistry } from "../rooms/RoomRegistry.js";
import type pino from "pino";

export function registerMatchmakingRoutes(
  app: express.Express,
  registry: RoomRegistry,
  logger: pino.Logger,
  roomName = "gravity_brawl"
): void {
  app.post("/api/matchmaking/public", async (req, res) => {
    const ip = req.ip ?? "unknown";
    if (!registry.checkRateLimit(`mm:${ip}`, 30)) {
      res.status(429).json({
        code: "RATE_LIMITED",
        message: "Too many matchmaking requests. Please wait a moment."
      });
      return;
    }

    const parsed = PublicMatchmakingRequestSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        code: "INVALID_DISPLAY_NAME",
        message: "Display name must be 2 to 16 characters."
      });
      return;
    }

    try {
      const displayName = sanitizeDisplayName(parsed.data.displayName);
      const result = await registry.reservePublicSeat(displayName, roomName);
      res.status(200).json(result);
    } catch (err) {
      logger.error({ err }, "Public matchmaking error");
      res.status(500).json({
        code: "MATCHMAKING_ERROR",
        message: "Failed to join public matchmaking."
      });
    }
  });
}
