import type { GameConfig, GravityDirection } from "../types/game.js";

/**
 * Initial configurable defaults for Gravity Brawl MVP.
 * Fixed spec/constitution constants (15s gravity, 2s warning, 5s attribution, 10s grace, 3 wins, 8 slots)
 * sit alongside tunable physics parameters intended for playtest iteration.
 */
export const DEFAULT_GAME_CONFIG: Readonly<GameConfig> = {
  tickRateHz: 60,
  dtSeconds: 1 / 60,
  broadcastIntervalTicks: 3, // 20 Hz schema delta cadence
  botDecisionIntervalTicks: 4, // 15 Hz bot evaluation cadence
  maxSlots: 8,
  matchTargetWins: 3,
  gravityPhaseTicks: 900, // 15.0 s at 60 Hz
  gravityWarningTicks: 120, // final 2.0 s (ticks 780..899)
  shoveAttributionTicks: 300, // 5.0 s attribution window
  reconnectGraceTicks: 600, // 10.0 s reconnect grace
  publicQueueBackfillTicks: 600, // 10.0 s public queue wait before bot backfill
  publicRematchWaitTicks: 600, // 10.0 s public rematch vote window
  countdownTicks: 180, // 3.0 s round countdown
  roundResultsTicks: 180, // 3.0 s round results display
  waitingIdleTtlMs: 15 * 60 * 1000, // 15 min idle waiting room TTL
  privateCompletedTtlMs: 120 * 1000, // 120 s completed private room inactivity TTL

  // Tunable physics & combat defaults
  arenaRadius: 520,
  playerRadius: 22,
  spawnRingRadius: 280,
  gravityAccel: 340,
  moveAccel: 1150,
  linearDamping: 4.2,
  maxMoveSpeed: 310,
  dashSpeed: 760,
  dashDurationTicks: 10,
  dashCooldownTicks: 120,
  shoveRange: 78,
  shoveHalfAngleDeg: 55,
  shoveImpulse: 540,
  shoveActiveTicks: 4,
  shoveCooldownTicks: 72
};

export const GRAVITY_CYCLE: readonly GravityDirection[] = [
  "down",
  "left",
  "up",
  "right"
];

export interface PlayerPaletteEntry {
  index: number;
  name: string;
  hex: string;
  accentHex: string;
  emblem: string;
}

export const PLAYER_PALETTE: readonly PlayerPaletteEntry[] = [
  { index: 0, name: "Cyan", hex: "#22d3ee", accentHex: "#083344", emblem: "▲" },
  { index: 1, name: "Magenta", hex: "#f472b6", accentHex: "#500724", emblem: "◆" },
  { index: 2, name: "Lime", hex: "#a3e635", accentHex: "#1a2e05", emblem: "●" },
  { index: 3, name: "Amber", hex: "#fbbf24", accentHex: "#451a03", emblem: "■" },
  { index: 4, name: "Violet", hex: "#a78bfa", accentHex: "#2e1065", emblem: "★" },
  { index: 5, name: "Coral", hex: "#fb7185", accentHex: "#4c0519", emblem: "✚" },
  { index: 6, name: "Teal", hex: "#2dd4bf", accentHex: "#042f2e", emblem: "▼" },
  { index: 7, name: "Sky", hex: "#60a5fa", accentHex: "#172554", emblem: "✦" }
];
