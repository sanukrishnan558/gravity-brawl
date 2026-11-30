import {
  DEFAULT_GAME_CONFIG,
  clampMoveVector,
  normalizeAimVector,
  type ActionInput,
  type CombatantSnapshot,
  type GameConfig,
  type GravityState
} from "@gravity-brawl/shared";
import { getGravityVector } from "../gravity/gravitySystem.js";
import type { SeededRng } from "../engine/state.js";

export interface BotPublicView {
  serverTick: number;
  gravity: GravityState;
  combatants: readonly CombatantSnapshot[];
}

/**
 * AI bot controller operating exclusively on public room snapshot data
 * and emitting the exact same normalized ActionInput contract as human players.
 */
export function decideBotAction(
  view: BotPublicView,
  selfSlot: number,
  config: GameConfig = DEFAULT_GAME_CONFIG,
  rng?: SeededRng
): ActionInput {
  const self = view.combatants[selfSlot];
  if (!self || !self.alive) {
    return {
      seq: view.serverTick,
      moveX: 0,
      moveY: 0,
      aimX: 1,
      aimY: 0,
      dash: false,
      shove: false
    };
  }

  const distFromCenter = Math.hypot(self.x, self.y);
  const { gx, gy } = getGravityVector(view.gravity.direction);
  const nextGrav = view.gravity.warningActive
    ? getGravityVector(view.gravity.nextDirection)
    : { gx: 0, gy: 0 };

  // Find nearest alive opponent
  let nearest: CombatantSnapshot | null = null;
  let nearestDist = Number.POSITIVE_INFINITY;
  for (const other of view.combatants) {
    if (!other.alive || other.slotIndex === selfSlot) continue;
    const d = Math.hypot(other.x - self.x, other.y - self.y);
    if (d < nearestDist) {
      nearestDist = d;
      nearest = other;
    }
  }

  let steerX = -gx * 0.2 - nextGrav.gx * 0.1;
  let steerY = -gy * 0.2 - nextGrav.gy * 0.1;

  // Inward recovery near the arena edge
  const edgeRatio = distFromCenter / config.arenaRadius;
  if (edgeRatio > 0.78) {
    const inv = distFromCenter > 1e-4 ? 1 / distFromCenter : 0;
    const weight = edgeRatio > 0.9 ? 2.4 : 1.3;
    steerX += -self.x * inv * weight;
    steerY += -self.y * inv * weight;
  }

  let aimX = self.aimX;
  let aimY = self.aimY;
  let wantDash = false;
  let wantShove = false;

  // Emergency dash back toward arena center only when critically close to rim
  const radialOutVel =
    distFromCenter > 1e-4 ? (self.vx * self.x + self.vy * self.y) / distFromCenter : 0;
  if (edgeRatio > 0.88 && radialOutVel > 160 && self.dashCooldownTicks === 0 && (!rng || rng.next() < 0.7)) {
    const inv = 1 / distFromCenter;
    steerX = -self.x * inv;
    steerY = -self.y * inv;
    wantDash = true;
  }

  // Prefer targeting opponents who are closer to the outer rim for decisive ring-outs
  let bestTarget: CombatantSnapshot | null = nearest;
  let bestScore = Number.NEGATIVE_INFINITY;
  for (const other of view.combatants) {
    if (!other.alive || other.slotIndex === selfSlot) continue;
    const d = Math.hypot(other.x - self.x, other.y - self.y);
    const targetEdgeBonus = Math.hypot(other.x, other.y) * 0.6;
    const score = targetEdgeBonus - d;
    if (score > bestScore) {
      bestScore = score;
      bestTarget = other;
    }
  }

  if (bestTarget) {
    const dx = bestTarget.x - self.x;
    const dy = bestTarget.y - self.y;
    const targetDist = Math.hypot(dx, dy);
    const invD = targetDist > 1e-4 ? 1 / targetDist : 1;
    const toTargetX = dx * invD;
    const toTargetY = dy * invD;

    aimX = toTargetX;
    aimY = toTargetY;

    // Pursue & flank target aggressively
    if (edgeRatio < 0.86) {
      const tangentSign = selfSlot % 2 === 0 ? 1 : -1;
      const flank = 0.25 * tangentSign;
      const jitter = rng ? (rng.next() - 0.5) * 0.35 : 0;
      steerX += toTargetX * 1.35 - toTargetY * flank + jitter;
      steerY += toTargetY * 1.35 + toTargetX * flank - jitter;
    }

    if (targetDist <= config.shoveRange * 0.98 && self.shoveCooldownTicks === 0) {
      wantShove = true;
    } else if (
      !wantDash &&
      edgeRatio < 0.72 &&
      targetDist > config.shoveRange * 1.15 &&
      targetDist < config.shoveRange * 4.0 &&
      self.dashCooldownTicks === 0 &&
      (rng ? rng.next() < 0.28 : view.serverTick % 16 === selfSlot)
    ) {
      wantDash = true;
    }
  }

  const clampedMove = clampMoveVector(steerX, steerY);
  const normAim = normalizeAimVector(aimX, aimY, self.aimX, self.aimY);

  return {
    seq: view.serverTick,
    moveX: clampedMove.moveX,
    moveY: clampedMove.moveY,
    aimX: normAim.aimX,
    aimY: normAim.aimY,
    dash: wantDash,
    shove: wantShove
  };
}
