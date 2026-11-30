import { describe, expect, it } from "vitest";
import { DEFAULT_GAME_CONFIG, type ActionInput } from "@gravity-brawl/shared";
import { createInitialMatchState, resetRoundState } from "../src/engine/state.js";
import { stepSimulation } from "../src/engine/stepSimulation.js";

const IDLE: ActionInput = {
  seq: 0,
  moveX: 0,
  moveY: 0,
  aimX: 1,
  aimY: 0,
  dash: false,
  shove: false
};

describe("matchRules & stepSimulation (draws, first-to-3 wins, determinism)", () => {
  it("resolves simultaneous final elimination on the same tick as a draw with 0 round wins to all slots", () => {
    const state = createInitialMatchState(DEFAULT_GAME_CONFIG);
    // Eliminate slots 2..7 beforehand; place slots 0 and 1 just past rim on the same tick
    for (let i = 2; i < 8; i++) {
      state.combatants[i]!.alive = false;
    }
    state.combatants[0]!.x = DEFAULT_GAME_CONFIG.arenaRadius + 5;
    state.combatants[0]!.y = 0;
    state.combatants[1]!.x = -(DEFAULT_GAME_CONFIG.arenaRadius + 5);
    state.combatants[1]!.y = 0;

    const result = stepSimulation(state, Array.from({ length: 8 }, () => IDLE), DEFAULT_GAME_CONFIG);
    expect(result.roundEnded).toBe(true);
    expect(result.isDraw).toBe(true);
    expect(result.roundWinnerSlot).toBeNull();
    expect(result.matchWinnerSlot).toBeNull();
    for (const slot of state.slots) {
      expect(slot.roundWins).toBe(0);
    }
  });

  it("awards match victory immediately when the first player reaches 3 round wins", () => {
    const state = createInitialMatchState(DEFAULT_GAME_CONFIG);

    for (let r = 1; r <= 3; r++) {
      state.roundNumber = r;
      resetRoundState(state, DEFAULT_GAME_CONFIG);
      for (let i = 1; i < 8; i++) {
        const angle = (i / 8) * Math.PI * 2;
        state.combatants[i]!.x = Math.cos(angle) * (DEFAULT_GAME_CONFIG.arenaRadius + 60);
        state.combatants[i]!.y = Math.sin(angle) * (DEFAULT_GAME_CONFIG.arenaRadius + 60);
      }
      state.combatants[0]!.x = 0;
      state.combatants[0]!.y = 0;

      const res = stepSimulation(state, Array.from({ length: 8 }, () => IDLE), DEFAULT_GAME_CONFIG);
      expect(res.roundEnded).toBe(true);
      expect(res.isDraw).toBe(false);
      expect(res.roundWinnerSlot).toBe(0);
      expect(state.slots[0]!.roundWins).toBe(r);
      if (r < 3) {
        expect(res.matchWinnerSlot).toBeNull();
      } else {
        expect(res.matchWinnerSlot).toBe(0);
      }
    }
  });

  it("produces deterministic trajectories within 1e-6 across identical inputs", () => {
    const runMatch = () => {
      const state = createInitialMatchState(DEFAULT_GAME_CONFIG);
      for (let tick = 0; tick < 300 && !state.roundEnded; tick++) {
        const inputs = state.combatants.map((c, idx) => ({
          seq: tick,
          moveX: Math.cos((tick + idx) * 0.05),
          moveY: Math.sin((tick + idx) * 0.07),
          aimX: Math.cos(idx),
          aimY: Math.sin(idx),
          dash: tick % 130 === idx * 10,
          shove: tick % 80 === idx * 5
        }));
        stepSimulation(state, inputs, DEFAULT_GAME_CONFIG);
      }
      return state;
    };

    const a = runMatch();
    const b = runMatch();

    for (let i = 0; i < 8; i++) {
      expect(Math.abs(a.combatants[i]!.x - b.combatants[i]!.x)).toBeLessThanOrEqual(1e-6);
      expect(Math.abs(a.combatants[i]!.y - b.combatants[i]!.y)).toBeLessThanOrEqual(1e-6);
      expect(a.combatants[i]!.alive).toBe(b.combatants[i]!.alive);
    }
    expect(a.gravity).toEqual(b.gravity);
  });
});
