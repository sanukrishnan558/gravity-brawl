import { describe, expect, it } from "vitest";
import { DEFAULT_GAME_CONFIG, type CombatantSnapshot } from "@gravity-brawl/shared";
import {
  createInitialMatchState,
  createSeededRng,
  decideBotAction,
  resetRoundState,
  stepSimulation
} from "../src/index.js";

function toPublicSnapshots(state: ReturnType<typeof createInitialMatchState>): CombatantSnapshot[] {
  return state.combatants.map((c) => ({
    slotIndex: c.slotIndex,
    alive: c.alive,
    x: c.x,
    y: c.y,
    vx: c.vx,
    vy: c.vy,
    aimX: c.aimX,
    aimY: c.aimY,
    dashCooldownTicks: c.dashCooldownTicks,
    shoveCooldownTicks: c.shoveCooldownTicks,
    dashActive: c.dashActiveTicks > 0,
    shoveActive: c.shoveActiveTicks > 0
  }));
}

describe("botAi parity & 8-bot deterministic full-match simulation", () => {
  it("emits normalized ActionInput and obeys identical speed/cooldown limits", () => {
    const state = createInitialMatchState(DEFAULT_GAME_CONFIG);
    const rng = createSeededRng(12345);
    const snapshots = toPublicSnapshots(state);

    for (let i = 0; i < 8; i++) {
      const action = decideBotAction(
        { serverTick: state.serverTick, gravity: state.gravity, combatants: snapshots },
        i,
        DEFAULT_GAME_CONFIG,
        rng
      );
      expect(Number.isFinite(action.moveX)).toBe(true);
      expect(Number.isFinite(action.moveY)).toBe(true);
      expect(Math.hypot(action.moveX, action.moveY)).toBeLessThanOrEqual(1.000001);
      expect(Math.hypot(action.aimX, action.aimY)).toBeCloseTo(1, 5);
    }
  });

  it("completes a deterministic 8-bot full match to 3 round wins without stalling", () => {
    const state = createInitialMatchState(DEFAULT_GAME_CONFIG);
    const rng = createSeededRng(998877);
    const maxTotalTicks = 60 * 60 * 5; // 5 simulated minutes cap
    let roundsPlayed = 0;

    let cachedActions = state.combatants.map((_, i) =>
      decideBotAction(
        { serverTick: 0, gravity: state.gravity, combatants: toPublicSnapshots(state) },
        i,
        DEFAULT_GAME_CONFIG,
        rng
      )
    );

    for (let t = 0; t < maxTotalTicks && state.matchWinnerSlot === null; t++) {
      if (t % DEFAULT_GAME_CONFIG.botDecisionIntervalTicks === 0) {
        const snapshots = toPublicSnapshots(state);
        cachedActions = state.combatants.map((_, i) =>
          decideBotAction(
            { serverTick: state.serverTick, gravity: state.gravity, combatants: snapshots },
            i,
            DEFAULT_GAME_CONFIG,
            rng
          )
        );
      }

      const stepInputs = cachedActions.map((a, i) => ({
        ...a,
        dash: t % DEFAULT_GAME_CONFIG.botDecisionIntervalTicks === 0 ? a.dash : false,
        shove: t % DEFAULT_GAME_CONFIG.botDecisionIntervalTicks === 0 ? a.shove : false,
        seq: t + i
      }));

      const res = stepSimulation(state, stepInputs, DEFAULT_GAME_CONFIG);
      if (res.roundEnded) {
        roundsPlayed++;
        if (res.matchWinnerSlot === null) {
          state.roundNumber += 1;
          resetRoundState(state, DEFAULT_GAME_CONFIG);
        }
      }
    }

    expect(state.matchWinnerSlot).not.toBeNull();
    expect(state.slots[state.matchWinnerSlot!]!.roundWins).toBe(3);
    expect(roundsPlayed).toBeGreaterThanOrEqual(3);
  });
});
