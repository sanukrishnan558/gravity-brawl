import { DEFAULT_GAME_CONFIG, type GameConfig } from "@gravity-brawl/shared";
import type { MatchSimulationState } from "../engine/state.js";

export interface RoundEvaluationResult {
  roundEnded: boolean;
  winnerSlot: number | null;
  isDraw: boolean;
  matchWinnerSlot: number | null;
}

/**
 * Evaluates round survival:
 * - 1 survivor -> awards +1 roundWin to surviving slot; match ends when slot reaches matchTargetWins (3).
 * - 0 survivors (simultaneous elimination on same tick) -> draw awarding 0 points to all slots.
 */
export function evaluateRoundOutcome(
  state: MatchSimulationState,
  config: GameConfig = DEFAULT_GAME_CONFIG
): RoundEvaluationResult {
  if (state.roundEnded) {
    return {
      roundEnded: true,
      winnerSlot: state.roundWinnerSlot,
      isDraw: state.isDraw,
      matchWinnerSlot: state.matchWinnerSlot
    };
  }

  const aliveSlots: number[] = [];
  for (const c of state.combatants) {
    if (c.alive) {
      aliveSlots.push(c.slotIndex);
    }
  }

  if (aliveSlots.length > 1) {
    return {
      roundEnded: false,
      winnerSlot: null,
      isDraw: false,
      matchWinnerSlot: null
    };
  }

  state.roundEnded = true;

  if (aliveSlots.length === 1) {
    const winnerSlot = aliveSlots[0]!;
    const slot = state.slots[winnerSlot];
    if (slot) {
      slot.roundWins += 1;
      if (slot.roundWins >= config.matchTargetWins) {
        state.matchWinnerSlot = winnerSlot;
      }
    }
    state.roundWinnerSlot = winnerSlot;
    state.isDraw = false;
  } else {
    // Simultaneous elimination draw: 0 points awarded to all slots
    state.roundWinnerSlot = null;
    state.isDraw = true;
  }

  return {
    roundEnded: true,
    winnerSlot: state.roundWinnerSlot,
    isDraw: state.isDraw,
    matchWinnerSlot: state.matchWinnerSlot
  };
}
