import { describe, expect, it } from "vitest";
import { DEFAULT_GAME_CONFIG, type ActionInput } from "@gravity-brawl/shared";
import { createInitialMatchState } from "../src/engine/state.js";
import { stepCombatants } from "../src/physics/combatPhysics.js";

function makeInput(partial: Partial<ActionInput> = {}): ActionInput {
  return {
    seq: 1,
    moveX: 0,
    moveY: 0,
    aimX: 1,
    aimY: 0,
    dash: false,
    shove: false,
    ...partial
  };
}

describe("combatPhysics (movement, dash, shove, anti-tunneling, elimination attribution)", () => {
  it("enforces dash duration and server-side cooldown without allowing spam", () => {
    const state = createInitialMatchState(DEFAULT_GAME_CONFIG);
    const inputs = Array.from({ length: 8 }, () => makeInput());
    inputs[0] = makeInput({ moveX: 1, moveY: 0, aimX: 1, aimY: 0, dash: true });

    const out1 = stepCombatants(state, inputs, DEFAULT_GAME_CONFIG);
    const p0 = state.combatants[0]!;
    expect(p0.dashActiveTicks).toBe(DEFAULT_GAME_CONFIG.dashDurationTicks);
    expect(p0.dashCooldownTicks).toBe(DEFAULT_GAME_CONFIG.dashCooldownTicks);
    expect(out1.events.some((e) => e.kind === "dash" && e.sourceSlot === 0)).toBe(true);

    // Spam dash on immediately following tick -> decrements and must not retrigger
    state.serverTick++;
    const out2 = stepCombatants(state, inputs, DEFAULT_GAME_CONFIG);
    expect(p0.dashActiveTicks).toBe(DEFAULT_GAME_CONFIG.dashDurationTicks - 1);
    expect(p0.dashCooldownTicks).toBe(DEFAULT_GAME_CONFIG.dashCooldownTicks - 1);
    expect(out2.events.some((e) => e.kind === "dash" && e.sourceSlot === 0)).toBe(false);
  });

  it("applies shove impulse only once per activation via shoveHitMask and attributes ring-out within 5s", () => {
    const state = createInitialMatchState(DEFAULT_GAME_CONFIG);
    // Position slot 0 and slot 1 near the right rim
    const p0 = state.combatants[0]!;
    const p1 = state.combatants[1]!;
    p0.x = DEFAULT_GAME_CONFIG.arenaRadius - 60;
    p0.y = 0;
    p1.x = DEFAULT_GAME_CONFIG.arenaRadius - 18;
    p1.y = 0;
    // Move others safely to center
    for (let i = 2; i < 8; i++) {
      state.combatants[i]!.x = 0;
      state.combatants[i]!.y = (i - 5) * 50;
    }

    const inputs = Array.from({ length: 8 }, () => makeInput());
    inputs[0] = makeInput({ aimX: 1, aimY: 0, shove: true });

    let shoveHits = 0;
    for (let t = 0; t < 20 && p1.alive; t++) {
      state.serverTick = t;
      const out = stepCombatants(
        state,
        t === 0 ? inputs : Array.from({ length: 8 }, () => makeInput()),
        DEFAULT_GAME_CONFIG
      );
      shoveHits += out.events.filter((e) => e.kind === "shove_hit" && e.sourceSlot === 0 && e.targetSlot === 1).length;
    }

    expect(shoveHits).toBe(1);
    expect(p1.alive).toBe(false);
    expect(state.slots[0]!.eliminations).toBe(1);
  });

  it("prevents high-velocity dash tunneling through an opponent directly in the path", () => {
    const cfg = { ...DEFAULT_GAME_CONFIG, dashSpeed: 2800 }; // Extreme speed (> playerRadius per tick)
    const state = createInitialMatchState(cfg);
    for (let i = 2; i < 8; i++) {
      state.combatants[i]!.x = -300;
      state.combatants[i]!.y = (i - 4) * 50;
    }
    const p0 = state.combatants[0]!;
    const p1 = state.combatants[1]!;
    p0.x = 0;
    p0.y = 0;
    p1.x = 46; // Directly ahead within 1 tick at 2800 px/s (~46.6 px/tick)
    p1.y = 0;

    const inputs = Array.from({ length: 8 }, () => makeInput());
    inputs[0] = makeInput({ moveX: 1, moveY: 0, aimX: 1, aimY: 0, dash: true });
    stepCombatants(state, inputs, cfg);

    // Sub-stepped collision transfers momentum to p1 instead of tunneling cleanly past
    expect(p1.vx).toBeGreaterThan(0);
    expect(p0.x).toBeLessThan(p1.x);
  });
});
