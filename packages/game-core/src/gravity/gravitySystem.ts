import {
  DEFAULT_GAME_CONFIG,
  GRAVITY_CYCLE,
  type GameConfig,
  type GravityDirection,
  type GravityState
} from "@gravity-brawl/shared";

export function getGravityVector(direction: GravityDirection): { gx: number; gy: number } {
  switch (direction) {
    case "down":
      return { gx: 0, gy: 1 };
    case "left":
      return { gx: -1, gy: 0 };
    case "up":
      return { gx: 0, gy: -1 };
    case "right":
      return { gx: 1, gy: 0 };
  }
}

export function getNextGravityDirection(direction: GravityDirection): GravityDirection {
  const idx = GRAVITY_CYCLE.indexOf(direction);
  const nextIdx = (idx + 1) % GRAVITY_CYCLE.length;
  return GRAVITY_CYCLE[nextIdx] ?? "down";
}

export interface GravityStepResult {
  shifted: boolean;
  warningStarted: boolean;
}

/**
 * Advances the 15-second (900-tick) gravity phase.
 * Phase 1 starts at tick 0; final 2.0 s (ticks 780..899) enable warningActive;
 * new gravity direction activates on the exact 900-tick boundary without teleporting entities.
 */
export function stepGravityState(
  gravity: GravityState,
  config: GameConfig = DEFAULT_GAME_CONFIG
): GravityStepResult {
  const warningThreshold = config.gravityPhaseTicks - config.gravityWarningTicks;
  const nextElapsed = gravity.phaseElapsedTicks + 1;

  if (nextElapsed >= config.gravityPhaseTicks) {
    const newDirection = gravity.nextDirection;
    gravity.direction = newDirection;
    gravity.nextDirection = getNextGravityDirection(newDirection);
    gravity.phaseElapsedTicks = 0;
    gravity.warningActive = false;
    return { shifted: true, warningStarted: false };
  }

  gravity.phaseElapsedTicks = nextElapsed;
  const wasWarning = gravity.warningActive;
  gravity.warningActive = nextElapsed >= warningThreshold;

  return {
    shifted: false,
    warningStarted: !wasWarning && gravity.warningActive
  };
}
