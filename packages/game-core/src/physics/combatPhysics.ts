import {
  DEFAULT_GAME_CONFIG,
  clampMoveVector,
  normalizeAimVector,
  type ActionInput,
  type CombatEvent,
  type GameConfig
} from "@gravity-brawl/shared";
import { getGravityVector } from "../gravity/gravitySystem.js";
import type { CombatantSimState, MatchSimulationState } from "../engine/state.js";

const EMPTY_INPUT: ActionInput = {
  seq: 0,
  moveX: 0,
  moveY: 0,
  aimX: 1,
  aimY: 0,
  dash: false,
  shove: false
};

export interface PhysicsStepOutput {
  events: CombatEvent[];
  eliminatedThisTick: number[];
}

function resolveCircleCollisions(
  combatants: CombatantSimState[],
  playerRadius: number
): void {
  const minDist = playerRadius * 2;
  const minDistSq = minDist * minDist;

  for (let i = 0; i < combatants.length; i++) {
    const a = combatants[i];
    if (!a || !a.alive) continue;

    for (let j = i + 1; j < combatants.length; j++) {
      const b = combatants[j];
      if (!b || !b.alive) continue;

      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const distSq = dx * dx + dy * dy;

      if (distSq >= minDistSq) continue;

      const dist = Math.sqrt(distSq);
      const nx = dist > 1e-6 ? dx / dist : 1;
      const ny = dist > 1e-6 ? dy / dist : 0;
      const overlap = minDist - dist;

      // Separate equally
      a.x -= nx * (overlap * 0.5);
      a.y -= ny * (overlap * 0.5);
      b.x += nx * (overlap * 0.5);
      b.y += ny * (overlap * 0.5);

      // Relative velocity along contact normal
      const rvx = b.vx - a.vx;
      const rvy = b.vy - a.vy;
      const velAlongNormal = rvx * nx + rvy * ny;
      if (velAlongNormal > 0) continue;

      const restitution = 0.65;
      const impulse = (-(1 + restitution) * velAlongNormal) * 0.5;
      a.vx -= impulse * nx;
      a.vy -= impulse * ny;
      b.vx += impulse * nx;
      b.vy += impulse * ny;
    }
  }
}

function checkShoveHits(
  state: MatchSimulationState,
  attacker: CombatantSimState,
  config: GameConfig,
  events: CombatEvent[]
): void {
  const cosThreshold = Math.cos((config.shoveHalfAngleDeg * Math.PI) / 180);
  const range = config.shoveRange;

  for (let j = 0; j < state.combatants.length; j++) {
    if (j === attacker.slotIndex) continue;
    const target = state.combatants[j];
    if (!target || !target.alive) continue;

    // Single-hit guarantee per shove activation
    const bit = 1 << j;
    if ((attacker.shoveHitMask & bit) !== 0) continue;

    const dx = target.x - attacker.x;
    const dy = target.y - attacker.y;
    const dist = Math.hypot(dx, dy);
    if (dist > range) continue;

    const dirX = dist > 1e-6 ? dx / dist : attacker.aimX;
    const dirY = dist > 1e-6 ? dy / dist : attacker.aimY;
    const dot = dirX * attacker.aimX + dirY * attacker.aimY;
    if (dot < cosThreshold && dist > config.playerRadius * 1.25) continue;

    attacker.shoveHitMask |= bit;
    target.vx += attacker.aimX * config.shoveImpulse;
    target.vy += attacker.aimY * config.shoveImpulse;
    target.lastShoverSlot = attacker.slotIndex;
    target.lastShoveTick = state.serverTick;

    events.push({
      tick: state.serverTick,
      kind: "shove_hit",
      sourceSlot: attacker.slotIndex,
      targetSlot: target.slotIndex
    });
  }
}

/**
 * Advances combatant kinematics, dash/shove abilities, circle collisions, and boundary eliminations
 * in canonical slotIndex (0..7) order with sub-stepped movement to prevent dash tunneling.
 */
export function stepCombatants(
  state: MatchSimulationState,
  inputs: readonly (ActionInput | undefined)[],
  config: GameConfig = DEFAULT_GAME_CONFIG
): PhysicsStepOutput {
  const events: CombatEvent[] = [];
  const eliminatedThisTick: number[] = [];
  const dt = config.dtSeconds;
  const { gx, gy } = getGravityVector(state.gravity.direction);
  const dampingFactor = Math.exp(-config.linearDamping * dt);

  // 1. Canonical input application, cooldown updates, and ability triggers
  for (let i = 0; i < state.combatants.length; i++) {
    const c = state.combatants[i];
    if (!c || !c.alive) continue;

    const rawInput = inputs[i] ?? EMPTY_INPUT;
    const { moveX, moveY } = clampMoveVector(rawInput.moveX, rawInput.moveY);
    const { aimX, aimY } = normalizeAimVector(rawInput.aimX, rawInput.aimY, c.aimX, c.aimY);
    c.aimX = aimX;
    c.aimY = aimY;

    if (c.dashCooldownTicks > 0) c.dashCooldownTicks--;
    if (c.dashActiveTicks > 0) c.dashActiveTicks--;
    if (c.shoveCooldownTicks > 0) c.shoveCooldownTicks--;
    if (c.shoveActiveTicks > 0) c.shoveActiveTicks--;

    // Trigger Dash
    if (rawInput.dash && c.dashCooldownTicks === 0 && c.dashActiveTicks === 0) {
      const moveMag = Math.hypot(moveX, moveY);
      const dashDirX = moveMag > 0.05 ? moveX / moveMag : aimX;
      const dashDirY = moveMag > 0.05 ? moveY / moveMag : aimY;
      c.vx = dashDirX * config.dashSpeed;
      c.vy = dashDirY * config.dashSpeed;
      c.dashActiveTicks = config.dashDurationTicks;
      c.dashCooldownTicks = config.dashCooldownTicks;
      events.push({
        tick: state.serverTick,
        kind: "dash",
        sourceSlot: c.slotIndex
      });
    }

    // Trigger Shove
    if (rawInput.shove && c.shoveCooldownTicks === 0 && c.shoveActiveTicks === 0) {
      c.shoveActiveTicks = config.shoveActiveTicks;
      c.shoveCooldownTicks = config.shoveCooldownTicks;
      c.shoveHitMask = 0;
    }

    // Normal propulsion + gravity when not actively dashing
    if (c.dashActiveTicks === 0) {
      const projOnMove =
        Math.hypot(moveX, moveY) > 1e-4 ? (c.vx * moveX + c.vy * moveY) / Math.hypot(moveX, moveY) : 0;
      if (projOnMove < config.maxMoveSpeed) {
        c.vx += moveX * config.moveAccel * dt;
        c.vy += moveY * config.moveAccel * dt;
      }
      c.vx += gx * config.gravityAccel * dt;
      c.vy += gy * config.gravityAccel * dt;
      c.vx *= dampingFactor;
      c.vy *= dampingFactor;
    } else {
      // Gravity still gently curves dash without overriding dash speed burst
      c.vx += gx * config.gravityAccel * dt * 0.35;
      c.vy += gy * config.gravityAccel * dt * 0.35;
    }
  }

  // 2. Sub-stepped integration + collision resolution (prevents high-speed dash tunneling)
  let maxSpeed = 0;
  for (const c of state.combatants) {
    if (!c.alive) continue;
    const speed = Math.hypot(c.vx, c.vy);
    if (speed > maxSpeed) maxSpeed = speed;
  }
  const maxStepDistance = maxSpeed * dt;
  const subSteps = Math.max(
    1,
    Math.min(8, Math.ceil(maxStepDistance / (config.playerRadius * 0.5)))
  );
  const subDt = dt / subSteps;

  for (let step = 0; step < subSteps; step++) {
    for (const c of state.combatants) {
      if (!c.alive) continue;
      c.x += c.vx * subDt;
      c.y += c.vy * subDt;
    }
    resolveCircleCollisions(state.combatants, config.playerRadius);
  }

  // 3. Active shove hit detection (in canonical 0..7 slot order)
  for (const c of state.combatants) {
    if (!c.alive || c.shoveActiveTicks <= 0) continue;
    checkShoveHits(state, c, config, events);
  }

  // 4. Arena boundary elimination check (center at 0,0)
  for (const c of state.combatants) {
    if (!c.alive) continue;
    if (Math.hypot(c.x, c.y) > config.arenaRadius) {
      c.alive = false;
      eliminatedThisTick.push(c.slotIndex);

      let attributedShover: number | undefined;
      if (
        c.lastShoverSlot !== null &&
        c.lastShoveTick !== null &&
        state.serverTick - c.lastShoveTick <= config.shoveAttributionTicks
      ) {
        attributedShover = c.lastShoverSlot;
        const shoverSlot = state.slots[attributedShover];
        if (shoverSlot) {
          shoverSlot.eliminations += 1;
        }
      }

      events.push({
        tick: state.serverTick,
        kind: "eliminated",
        sourceSlot: c.slotIndex,
        targetSlot: attributedShover
      });
    }
  }

  return { events, eliminatedThisTick };
}
