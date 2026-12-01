import { matchMaker } from "colyseus";
import {
  DEFAULT_GAME_CONFIG,
  generateRoomCode,
  normalizeRoomCode,
  type RoomPhase,
  type RoomVisibility
} from "@gravity-brawl/shared";

export interface TrackedRoomRecord {
  roomId: string;
  visibility: RoomVisibility;
  roomCode: string | null;
  phase: RoomPhase;
  occupiedOrReservedHumans: number;
  createdAtMs: number;
}

interface IpRateBucket {
  windowStartMs: number;
  count: number;
}

export class RoomRegistry {
  private readonly rooms = new Map<string, TrackedRoomRecord>();
  private readonly codeToRoomId = new Map<string, string>();
  private readonly ipRates = new Map<string, IpRateBucket>();
  private readonly maxSlots: number;
  private publicQueueLock: Promise<void> = Promise.resolve();
  private readonly roomLocks = new Map<string, Promise<void>>();

  constructor(maxSlots = DEFAULT_GAME_CONFIG.maxSlots) {
    this.maxSlots = maxSlots;
  }

  registerRoom(roomId: string, visibility: RoomVisibility, roomCode: string | null): void {
    this.rooms.set(roomId, {
      roomId,
      visibility,
      roomCode,
      phase: "waiting",
      occupiedOrReservedHumans: 0,
      createdAtMs: Date.now()
    });
    if (roomCode) {
      this.codeToRoomId.set(roomCode, roomId);
    }
  }

  updateRoomState(roomId: string, phase: RoomPhase, humanCount: number): void {
    const rec = this.rooms.get(roomId);
    if (!rec) return;
    rec.phase = phase;
    rec.occupiedOrReservedHumans = Math.max(rec.occupiedOrReservedHumans, humanCount);
  }

  syncHumanCount(roomId: string, humanCount: number): void {
    const rec = this.rooms.get(roomId);
    if (!rec) return;
    rec.occupiedOrReservedHumans = humanCount;
  }

  unregisterRoom(roomId: string): void {
    const rec = this.rooms.get(roomId);
    if (rec?.roomCode) {
      this.codeToRoomId.delete(rec.roomCode);
    }
    this.rooms.delete(roomId);
    this.roomLocks.delete(roomId);
  }

  getStats(): { activeRooms: number; activeHumans: number } {
    let activeHumans = 0;
    for (const r of this.rooms.values()) {
      if (r.phase !== "closed") {
        activeHumans += r.occupiedOrReservedHumans;
      }
    }
    return {
      activeRooms: Array.from(this.rooms.values()).filter((r) => r.phase !== "closed").length,
      activeHumans
    };
  }

  checkRateLimit(key: string, maxPerMinute: number): boolean {
    const now = Date.now();
    const bucket = this.ipRates.get(key);
    if (!bucket || now - bucket.windowStartMs >= 60_000) {
      this.ipRates.set(key, { windowStartMs: now, count: 1 });
      return true;
    }
    bucket.count += 1;
    return bucket.count <= maxPerMinute;
  }

  generateUniqueRoomCode(): string {
    for (let attempt = 0; attempt < 64; attempt++) {
      const candidate = generateRoomCode();
      if (!this.codeToRoomId.has(candidate)) {
        return candidate;
      }
    }
    throw new Error("ROOM_CODE_EXHAUSTED");
  }

  resolveCode(rawCode: string): TrackedRoomRecord | null {
    const normalized = normalizeRoomCode(rawCode);
    const roomId = this.codeToRoomId.get(normalized);
    if (!roomId) return null;
    return this.rooms.get(roomId) ?? null;
  }

  private withPublicLock<T>(fn: () => Promise<T>): Promise<T> {
    const next = this.publicQueueLock.then(fn, fn);
    this.publicQueueLock = next.then(
      () => undefined,
      () => undefined
    );
    return next;
  }

  private withRoomLock<T>(roomId: string, fn: () => Promise<T>): Promise<T> {
    const prev = this.roomLocks.get(roomId) ?? Promise.resolve();
    const next = prev.then(fn, fn);
    this.roomLocks.set(
      roomId,
      next.then(
        () => undefined,
        () => undefined
      )
    );
    return next;
  }

  async reservePublicSeat(
    displayName: string,
    roomName = "gravity_brawl"
  ): Promise<{ roomId: string; reservation: Awaited<ReturnType<typeof matchMaker.reserveSeatFor>> }> {
    return this.withPublicLock(async () => {
      let target: TrackedRoomRecord | undefined;
      for (const rec of this.rooms.values()) {
        if (
          rec.visibility === "public" &&
          rec.phase === "waiting" &&
          rec.occupiedOrReservedHumans < this.maxSlots
        ) {
          target = rec;
          break;
        }
      }

      if (!target) {
        const listing = await matchMaker.createRoom(roomName, {
          visibility: "public"
        });
        target = this.rooms.get(listing.roomId) ?? {
          roomId: listing.roomId,
          visibility: "public",
          roomCode: null,
          phase: "waiting",
          occupiedOrReservedHumans: 0,
          createdAtMs: Date.now()
        };
        if (!this.rooms.has(listing.roomId)) {
          this.rooms.set(listing.roomId, target);
        }
      }

      target.occupiedOrReservedHumans += 1;
      try {
        const listing = await matchMaker.getRoomById(target.roomId);
        const reservation = await matchMaker.reserveSeatFor(listing, {
          displayName,
          mode: "public"
        });
        return { roomId: target.roomId, reservation };
      } catch (err) {
        target.occupiedOrReservedHumans = Math.max(0, target.occupiedOrReservedHumans - 1);
        throw err;
      }
    });
  }

  async createPrivateRoomAndReserve(
    displayName: string,
    roomName = "gravity_brawl"
  ): Promise<{
    roomCode: string;
    roomId: string;
    reservation: Awaited<ReturnType<typeof matchMaker.reserveSeatFor>>;
  }> {
    const roomCode = this.generateUniqueRoomCode();
    // Reserve code synchronously before awaiting createRoom to prevent concurrent code collisions
    this.codeToRoomId.set(roomCode, "__pending__");
    try {
      const listing = await matchMaker.createRoom(roomName, {
        visibility: "private",
        roomCode
      });
      const rec = this.rooms.get(listing.roomId);
      if (rec) {
        rec.occupiedOrReservedHumans += 1;
      }
      const reservation = await matchMaker.reserveSeatFor(listing, {
        displayName,
        mode: "private_create",
        roomCode
      });
      return { roomCode, roomId: listing.roomId, reservation };
    } catch (err) {
      if (this.codeToRoomId.get(roomCode) === "__pending__") {
        this.codeToRoomId.delete(roomCode);
      }
      throw err;
    }
  }

  async reservePrivateSeatByCode(
    rawCode: string,
    displayName: string
  ): Promise<{
    ok: true;
    roomCode: string;
    roomId: string;
    reservation: Awaited<ReturnType<typeof matchMaker.reserveSeatFor>>;
  } | {
    ok: false;
    status: number;
    code: string;
    message: string;
  }> {
    const rec = this.resolveCode(rawCode);
    if (!rec || rec.phase === "closed") {
      return {
        ok: false,
        status: 404,
        code: "ROOM_NOT_FOUND",
        message: "Room code not found or has expired."
      };
    }

    return this.withRoomLock(rec.roomId, async () => {
      if (rec.phase !== "waiting") {
        return {
          ok: false,
          status: 409,
          code: "MATCH_IN_PROGRESS",
          message: "Match is already in progress."
        };
      }
      if (rec.occupiedOrReservedHumans >= this.maxSlots) {
        return {
          ok: false,
          status: 409,
          code: "ROOM_FULL",
          message: "Room is already full (8/8 players)."
        };
      }

      rec.occupiedOrReservedHumans += 1;
      try {
        const listing = await matchMaker.getRoomById(rec.roomId);
        const reservation = await matchMaker.reserveSeatFor(listing, {
          displayName,
          mode: "private_join",
          roomCode: rec.roomCode ?? undefined
        });
        return {
          ok: true,
          roomCode: rec.roomCode!,
          roomId: rec.roomId,
          reservation
        };
      } catch {
        rec.occupiedOrReservedHumans = Math.max(0, rec.occupiedOrReservedHumans - 1);
        return {
          ok: false,
          status: 409,
          code: "ROOM_FULL",
          message: "Unable to reserve seat; room may be full."
        };
      }
    });
  }
}
