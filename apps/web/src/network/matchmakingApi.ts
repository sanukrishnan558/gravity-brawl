import type { Client as ColyseusClient } from "colyseus.js";
import { normalizeRoomCode, sanitizeDisplayName } from "@gravity-brawl/shared";

const DISPLAY_NAME_KEY = "gravity_brawl_display_name";

export function getHttpServerUrl(): string {
  return process.env.NEXT_PUBLIC_GAME_SERVER_URL ?? "http://localhost:2567";
}

export function loadStoredDisplayName(): string {
  if (typeof window === "undefined") return "Pilot-1001";
  const saved = window.localStorage.getItem(DISPLAY_NAME_KEY);
  if (saved && saved.trim().length >= 2) {
    return sanitizeDisplayName(saved);
  }
  const generated = sanitizeDisplayName("", Math.floor(1000 + Math.random() * 9000));
  window.localStorage.setItem(DISPLAY_NAME_KEY, generated);
  return generated;
}

export function saveStoredDisplayName(name: string): string {
  const sanitized = sanitizeDisplayName(name);
  if (typeof window !== "undefined") {
    window.localStorage.setItem(DISPLAY_NAME_KEY, sanitized);
  }
  return sanitized;
}

export interface ApiErrorResult {
  ok: false;
  code: string;
  message: string;
}

export type SeatReservation = Parameters<ColyseusClient["consumeSeatReservation"]>[0];

export async function requestPublicMatchmaking(
  displayName: string
): Promise<{ ok: true; roomId: string; reservation: SeatReservation } | ApiErrorResult> {
  const res = await fetch(`${getHttpServerUrl()}/api/matchmaking/public`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ displayName })
  });
  const data = (await res.json()) as {
    roomId?: string;
    reservation?: SeatReservation;
    code?: string;
    message?: string;
  };
  if (!res.ok || !data.reservation || !data.roomId) {
    return {
      ok: false,
      code: data.code ?? "MATCHMAKING_FAILED",
      message: data.message ?? "Unable to join public matchmaking."
    };
  }
  return { ok: true, roomId: data.roomId, reservation: data.reservation };
}

export async function requestCreatePrivateRoom(
  displayName: string
): Promise<{ ok: true; roomCode: string; reservation: SeatReservation } | ApiErrorResult> {
  const res = await fetch(`${getHttpServerUrl()}/api/rooms/private`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ displayName })
  });
  const data = (await res.json()) as {
    roomCode?: string;
    reservation?: SeatReservation;
    code?: string;
    message?: string;
  };
  if (!res.ok || !data.reservation || !data.roomCode) {
    return {
      ok: false,
      code: data.code ?? "CREATE_FAILED",
      message: data.message ?? "Unable to create private room."
    };
  }
  return { ok: true, roomCode: data.roomCode, reservation: data.reservation };
}

export async function requestJoinPrivateRoom(
  roomCode: string,
  displayName: string
): Promise<{ ok: true; roomCode: string; reservation: SeatReservation } | ApiErrorResult> {
  const res = await fetch(`${getHttpServerUrl()}/api/rooms/private/join`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ roomCode: normalizeRoomCode(roomCode), displayName })
  });
  const data = (await res.json()) as {
    roomCode?: string;
    reservation?: SeatReservation;
    code?: string;
    message?: string;
  };
  if (!res.ok || !data.reservation || !data.roomCode) {
    return {
      ok: false,
      code: data.code ?? "JOIN_FAILED",
      message: data.message ?? "Unable to join private room."
    };
  }
  return { ok: true, roomCode: data.roomCode, reservation: data.reservation };
}
