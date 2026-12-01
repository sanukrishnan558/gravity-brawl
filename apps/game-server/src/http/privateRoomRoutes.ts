import type express from "express";
import {
  PrivateCreateRequestSchema,
  PrivateJoinRequestSchema,
  RoomCodeSchema,
  sanitizeDisplayName
} from "@gravity-brawl/shared";
import type { RoomRegistry } from "../rooms/RoomRegistry.js";
import type pino from "pino";

export function registerPrivateRoomRoutes(
  app: express.Express,
  registry: RoomRegistry,
  logger: pino.Logger,
  roomName = "gravity_brawl"
): void {
  app.post("/api/rooms/private", async (req, res) => {
    const ip = req.ip ?? "unknown";
    if (!registry.checkRateLimit(`priv_create:${ip}`, 20)) {
      res.status(429).json({
        code: "RATE_LIMITED",
        message: "Too many private room creation requests. Please wait a moment."
      });
      return;
    }

    const parsed = PrivateCreateRequestSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        code: "INVALID_DISPLAY_NAME",
        message: "Display name must be 2 to 16 characters."
      });
      return;
    }

    try {
      const displayName = sanitizeDisplayName(parsed.data.displayName);
      const result = await registry.createPrivateRoomAndReserve(displayName, roomName);
      res.status(201).json(result);
    } catch (err) {
      logger.error({ err }, "Private room creation error");
      res.status(500).json({
        code: "CREATE_ROOM_ERROR",
        message: "Failed to create private room."
      });
    }
  });

  app.post("/api/rooms/private/join", async (req, res) => {
    const ip = req.ip ?? "unknown";
    if (!registry.checkRateLimit(`priv_join:${ip}`, 30)) {
      res.status(429).json({
        code: "RATE_LIMITED",
        message: "Too many join requests. Please wait a moment."
      });
      return;
    }

    const body = (req.body ?? {}) as Record<string, unknown>;
    const codeCheck = RoomCodeSchema.safeParse(body.roomCode);
    if (!codeCheck.success) {
      if (!registry.checkRateLimit(`priv_join_fail:${ip}`, 10)) {
        res.status(429).json({
          code: "RATE_LIMITED",
          message: "Too many invalid room code attempts. Please wait a minute."
        });
        return;
      }
      res.status(400).json({
        code: "INVALID_ROOM_CODE",
        message: "Enter a valid 4-character room code (letters A–Z excluding O/I, digits 2–9)."
      });
      return;
    }

    const parsed = PrivateJoinRequestSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        code: "INVALID_DISPLAY_NAME",
        message: "Display name must be 2 to 16 characters."
      });
      return;
    }

    const displayName = sanitizeDisplayName(parsed.data.displayName);
    const result = await registry.reservePrivateSeatByCode(parsed.data.roomCode, displayName);
    if (!result.ok) {
      if (result.status === 404 && !registry.checkRateLimit(`priv_join_fail:${ip}`, 10)) {
        res.status(429).json({
          code: "RATE_LIMITED",
          message: "Too many failed room code lookups. Please wait a minute."
        });
        return;
      }
      res.status(result.status).json({
        code: result.code,
        message: result.message
      });
      return;
    }

    res.status(200).json({
      roomCode: result.roomCode,
      roomId: result.roomId,
      reservation: result.reservation
    });
  });
}
