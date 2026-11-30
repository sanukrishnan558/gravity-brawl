import {
  DEFAULT_GAME_CONFIG,
  GRAVITY_CYCLE,
  type GameConfig,
  type GravityState
} from "@gravity-brawl/shared";

export interface SeededRng {
  next(): number;
  getState(): number;
}

/**
 * Deterministic Mulberry32 PRNG.
 */
export function createSeededRng(seed: number): SeededRng {
  let a = seed >>> 0;
  return {
    next(): number {
      a = (a + 0x6d2b79f5) >>> 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    },
    getState(): number {
      return a;
    }
  };
}

export interface CombatantSimState {
  slotIndex: number;
  alive: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  aimX: number;
  aimY: number;
  dashActiveTicks: number;
  dashCooldownTicks: number;
  shoveActiveTicks: number;
  shoveCooldownTicks: number;
  shoveHitMask: number;
  lastShoverSlot: number | null;
  lastShoveTick: number | null;
}

export interface SlotScoreState {
  slotIndex: number;
  roundWins: number;
  eliminations: number;
  activeInMatch: boolean;
}

export interface MatchSimulationState {
  serverTick: number;
  roundNumber: number;
  gravity: GravityState;
  combatants: CombatantSimState[];
  slots: SlotScoreState[];
  roundEnded: boolean;
  roundWinnerSlot: number | null;
  isDraw: boolean;
  matchWinnerSlot: number | null;
}

export function createInitialGravityState(): GravityState {
  return {
    direction: GRAVITY_CYCLE[0] ?? "down",
    nextDirection: GRAVITY_CYCLE[1] ?? "left",
    phaseElapsedTicks: 0,
    warningActive: false
  };
}

export function createCombatantSpawn(
  slotIndex: number,
  config: GameConfig = DEFAULT_GAME_CONFIG,
  alive = true
): CombatantSimState {
  const angle = (slotIndex / config.maxSlots) * Math.PI * 2;
  const x = Math.cos(angle) * config.spawnRingRadius;
  const y = Math.sin(angle) * config.spawnRingRadius;
  // Aim inward toward arena center (0, 0)
  const aimX = -Math.cos(angle);
  const aimY = -Math.sin(angle);

  return {
    slotIndex,
    alive,
    x,
    y,
    vx: 0,
    vy: 0,
    aimX,
    aimY,
    dashActiveTicks: 0,
    dashCooldownTicks: 0,
    shoveActiveTicks: 0,
    shoveCooldownTicks: 0,
    shoveHitMask: 0,
    lastShoverSlot: null,
    lastShoveTick: null
  };
}

export function createInitialMatchState(
  config: GameConfig = DEFAULT_GAME_CONFIG,
  activeSlots: boolean[] = Array.from({ length: config.maxSlots }, () => true)
): MatchSimulationState {
  const slots: SlotScoreState[] = [];
  const combatants: CombatantSimState[] = [];

  for (let i = 0; i < config.maxSlots; i++) {
    const active = activeSlots[i] ?? false;
    slots.push({
      slotIndex: i,
      roundWins: 0,
      eliminations: 0,
      activeInMatch: active
    });
    combatants.push(createCombatantSpawn(i, config, active));
  }

  return {
    serverTick: 0,
    roundNumber: 1,
    gravity: createInitialGravityState(),
    combatants,
    slots,
    roundEnded: false,
    roundWinnerSlot: null,
    isDraw: false,
    matchWinnerSlot: null
  };
}

export function resetRoundState(
  state: MatchSimulationState,
  config: GameConfig = DEFAULT_GAME_CONFIG,
  activeSlots?: boolean[]
): void {
  state.gravity = createInitialGravityState();
  state.roundEnded = false;
  state.roundWinnerSlot = null;
  state.isDraw = false;

  for (let i = 0; i < config.maxSlots; i++) {
    const slot = state.slots[i];
    const active = activeSlots ? (activeSlots[i] ?? false) : (slot?.activeInMatch ?? true);
    if (slot) {
      slot.activeInMatch = active;
    }
    state.combatants[i] = createCombatantSpawn(i, config, active);
  }
}
