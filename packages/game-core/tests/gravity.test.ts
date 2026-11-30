import { describe, expect, it } from "vitest";
import { DEFAULT_GAME_CONFIG } from "@gravity-brawl/shared";
import { createInitialMatchState } from "../src/engine/state.js";
import { getGravityVector, stepGravityState } from "../src/gravity/gravitySystem.js";

describe("gravitySystem (15s phase, 2s warning, clockwise cycle)", () => {
  it("starts Phase 1 with down gravity at round start and warns during seconds 13.0–15.0", () => {
    const state = createInitialMatchState(DEFAULT_GAME_CONFIG);
    const initialPositions = state.combatants.map((c) => ({ x: c.x, y: c.y }));

    expect(state.gravity.direction).toBe("down");
    expect(state.gravity.nextDirection).toBe("left");
    expect(state.gravity.phaseElapsedTicks).toBe(0);
    expect(state.gravity.warningActive).toBe(false);

    // Advance 779 ticks -> still no warning
    for (let t = 0; t < 779; t++) {
      const res = stepGravityState(state.gravity, DEFAULT_GAME_CONFIG);
      expect(res.shifted).toBe(false);
      expect(res.warningStarted).toBe(false);
    }
    expect(state.gravity.phaseElapsedTicks).toBe(779);
    expect(state.gravity.warningActive).toBe(false);

    // Tick 780 (13.0 s) triggers the 2.0-second warning while keeping current gravity active
    const warnTick = stepGravityState(state.gravity, DEFAULT_GAME_CONFIG);
    expect(warnTick.warningStarted).toBe(true);
    expect(warnTick.shifted).toBe(false);
    expect(state.gravity.warningActive).toBe(true);
    expect(state.gravity.direction).toBe("down");

    // Ticks 781..899 keep warningActive=true and direction="down"
    for (let t = 781; t < 900; t++) {
      const res = stepGravityState(state.gravity, DEFAULT_GAME_CONFIG);
      expect(res.shifted).toBe(false);
      expect(state.gravity.warningActive).toBe(true);
      expect(state.gravity.direction).toBe("down");
    }

    // Tick 900 (15.0 s boundary) activates "left", resets timer, clears warning
    const shiftTick = stepGravityState(state.gravity, DEFAULT_GAME_CONFIG);
    expect(shiftTick.shifted).toBe(true);
    expect(state.gravity.direction).toBe("left");
    expect(state.gravity.nextDirection).toBe("up");
    expect(state.gravity.phaseElapsedTicks).toBe(0);
    expect(state.gravity.warningActive).toBe(false);

    // Stepping gravity never teleports combatants
    expect(state.combatants.map((c) => ({ x: c.x, y: c.y }))).toEqual(initialPositions);
  });

  it("cycles clockwise through down -> left -> up -> right -> down across 4 full phases", () => {
    const state = createInitialMatchState(DEFAULT_GAME_CONFIG);
    const observed: string[] = [state.gravity.direction];

    for (let phase = 0; phase < 4; phase++) {
      for (let t = 0; t < DEFAULT_GAME_CONFIG.gravityPhaseTicks; t++) {
        stepGravityState(state.gravity, DEFAULT_GAME_CONFIG);
      }
      observed.push(state.gravity.direction);
    }

    expect(observed).toEqual(["down", "left", "up", "right", "down"]);
    expect(getGravityVector("down")).toEqual({ gx: 0, gy: 1 });
    expect(getGravityVector("left")).toEqual({ gx: -1, gy: 0 });
    expect(getGravityVector("up")).toEqual({ gx: 0, gy: -1 });
    expect(getGravityVector("right")).toEqual({ gx: 1, gy: 0 });
  });
});
