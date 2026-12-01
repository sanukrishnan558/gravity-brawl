import crypto from "node:crypto";
import type { ServerSlotAuthRecord } from "./SchemaState.js";

interface InvalidAttemptBucket {
  windowStartMs: number;
  count: number;
}

export class ReconnectManager {
  private readonly invalidAttempts = new Map<string, InvalidAttemptBucket>();
  private readonly maxInvalidPerMinute: number;

  constructor(maxInvalidPerMinute = 5) {
    this.maxInvalidPerMinute = maxInvalidPerMinute;
  }

  issueToken(): { token: string; tokenHash: string } {
    const token = crypto.randomBytes(32).toString("base64url");
    return {
      token,
      tokenHash: this.hashToken(token)
    };
  }

  hashToken(token: string): string {
    return crypto.createHash("sha256").update(token, "utf8").digest("hex");
  }

  verifyToken(presentedToken: string, storedHash: string | null): boolean {
    if (!storedHash || !presentedToken) return false;
    const candidateHex = this.hashToken(presentedToken);
    const a = Buffer.from(candidateHex, "hex");
    const b = Buffer.from(storedHash, "hex");
    if (a.length !== b.length) return false;
    return crypto.timingSafeEqual(a, b);
  }

  rotateToken(record: ServerSlotAuthRecord): string {
    const { token, tokenHash } = this.issueToken();
    record.reconnectTokenHash = tokenHash;
    return token;
  }

  invalidateToken(record: ServerSlotAuthRecord): void {
    record.reconnectTokenHash = null;
    record.reservedHumanSessionId = null;
  }

  /**
   * Checks whether the caller is already rate-limited for invalid reconnect-token attempts.
   */
  isRateLimited(key: string, nowMs: number = Date.now()): boolean {
    const bucket = this.invalidAttempts.get(key);
    if (!bucket) return false;
    if (nowMs - bucket.windowStartMs >= 60_000) {
      this.invalidAttempts.delete(key);
      return false;
    }
    return bucket.count >= this.maxInvalidPerMinute;
  }

  /**
   * Records a failed reconnect-token attempt; returns false once limit is exceeded.
   */
  recordInvalidAttempt(key: string, nowMs: number = Date.now()): boolean {
    const bucket = this.invalidAttempts.get(key);
    if (!bucket || nowMs - bucket.windowStartMs >= 60_000) {
      this.invalidAttempts.set(key, { windowStartMs: nowMs, count: 1 });
      return 1 < this.maxInvalidPerMinute;
    }
    bucket.count += 1;
    return bucket.count < this.maxInvalidPerMinute;
  }

  clearInvalidAttempts(key: string): void {
    this.invalidAttempts.delete(key);
  }
}
