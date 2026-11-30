import {
  DEFAULT_GAME_CONFIG,
  type ActionInput,
  type CombatEvent,
  type GameConfig
} from "@gravity-brawl/shared";
import { stepGravityState } from "../gravity/gravitySystem.js";
import { stepCombatants } from "../physics/combatPhysics.js";
import { evaluateRoundOutcome } from "../rules/matchRules.js";
import type { MatchSimulationState } from "./state.js";

export interface SimulationStepResult {
  tick: number;
  events: CombatEvent[];
  gravityShifted: boolean;
  warningStarted: boolean;
  roundEnded: boolean;
  roundWinnerSlot: number | null;
  isDraw: boolean;
  matchWinnerSlot: number | null;
}

/**
 * Advances one deterministic 60 Hz simulation tick.
 */
export function stepSimulation(
  state: MatchSimulationState,
  inputs: readonly (ActionInput | undefined)[],
  config: GameConfig = DEFAULT_GAME_CONFIG
): SimulationStepResult {
  if (state.roundEnded) {
    return {
      tick: state.serverTick,
      events: [],
      gravityShifted: false,
      warningStarted: false,
      roundEnded: true,
      roundWinnerSlot: state.roundWinnerSlot,
      isDraw: state.isDraw,
      matchWinnerSlot: state.matchWinnerSlot
    };
  }

  state.serverTick += 1;
  const gravityResult = stepGravityState(state.gravity, config);
  const physicsResult = stepCombatants(state, inputs, config);
  const outcome = evaluateRoundOutcome(state, config);

  return {
    tick: state.serverTick,
    events: physicsResult.events,
    gravityShifted: gravityResult.shifted,
    warningStarted: gravityResult.warningStarted,
    roundEnded: outcome.roundEnded,
    roundWinnerSlot: outcome.winnerSlot,
    isDraw: outcome.isDraw,
    matchWinnerSlot: outcome.matchWinnerSlot
  };
}
