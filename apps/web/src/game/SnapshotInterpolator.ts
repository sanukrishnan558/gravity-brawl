import type { CombatantSnapshot } from "@gravity-brawl/shared";

interface SnapshotFrame {
  receivedAtMs: number;
  combatants: Map<number, CombatantSnapshot>;
}

export interface InterpolatedCombatant {
  slotIndex: number;
  alive: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  aimX: number;
  aimY: number;
  dashActive: boolean;
  shoveActive: boolean;
}

/**
 * Buffers recent authoritative server snapshots and smoothly interpolates combatant transforms
 * at display refresh rates (~75 ms interpolation delay).
 */
export class SnapshotInterpolator {
  private readonly buffer: SnapshotFrame[] = [];
  private readonly delayMs: number;

  constructor(delayMs = 75) {
    this.delayMs = delayMs;
  }

  push(combatants: CombatantSnapshot[], nowMs: number = performance.now()): void {
    const map = new Map<number, CombatantSnapshot>();
    for (const c of combatants) {
      map.set(c.slotIndex, { ...c });
    }
    this.buffer.push({ receivedAtMs: nowMs, combatants: map });
    while (this.buffer.length > 10) {
      this.buffer.shift();
    }
  }

  clear(): void {
    this.buffer.length = 0;
  }

  sample(nowMs: number = performance.now()): InterpolatedCombatant[] {
    if (this.buffer.length === 0) return [];
    if (this.buffer.length === 1) {
      return Array.from(this.buffer[0]!.combatants.values());
    }

    const renderTime = nowMs - this.delayMs;
    let prev = this.buffer[0]!;
    let next = this.buffer[this.buffer.length - 1]!;

    if (renderTime <= prev.receivedAtMs) {
      return Array.from(prev.combatants.values());
    }
    if (renderTime >= next.receivedAtMs) {
      return Array.from(next.combatants.values());
    }

    for (let i = 0; i < this.buffer.length - 1; i++) {
      const a = this.buffer[i]!;
      const b = this.buffer[i + 1]!;
      if (renderTime >= a.receivedAtMs && renderTime <= b.receivedAtMs) {
        prev = a;
        next = b;
        break;
      }
    }

    const span = Math.max(1, next.receivedAtMs - prev.receivedAtMs);
    const t = Math.max(0, Math.min(1, (renderTime - prev.receivedAtMs) / span));
    const result: InterpolatedCombatant[] = [];

    for (const [slotIndex, b] of next.combatants) {
      const a = prev.combatants.get(slotIndex);
      if (!a || !a.alive || !b.alive) {
        result.push({ ...b });
        continue;
      }

      const x = a.x + (b.x - a.x) * t;
      const y = a.y + (b.y - a.y) * t;
      const aimX = a.aimX + (b.aimX - a.aimX) * t;
      const aimY = a.aimY + (b.aimY - a.aimY) * t;
      const aimMag = Math.hypot(aimX, aimY) || 1;

      result.push({
        slotIndex,
        alive: b.alive,
        x,
        y,
        vx: a.vx + (b.vx - a.vx) * t,
        vy: a.vy + (b.vy - a.vy) * t,
        aimX: aimX / aimMag,
        aimY: aimY / aimMag,
        dashActive: b.dashActive,
        shoveActive: b.shoveActive
      });
    }

    return result;
  }
}
