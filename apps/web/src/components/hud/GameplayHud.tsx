"use client";

import {
  DEFAULT_GAME_CONFIG,
  PLAYER_PALETTE,
  type GravityDirection,
  type RoomSnapshot
} from "@gravity-brawl/shared";

interface GameplayHudProps {
  snapshot: RoomSnapshot;
  mySlotIndex: number;
  isSpectator?: boolean;
  onOpenSettings: () => void;
  onLeaveRoom: () => void;
}

function directionArrow(dir: GravityDirection): { arrow: string; label: string } {
  switch (dir) {
    case "down":
      return { arrow: "↓", label: "DOWN" };
    case "left":
      return { arrow: "←", label: "LEFT" };
    case "up":
      return { arrow: "↑", label: "UP" };
    case "right":
      return { arrow: "→", label: "RIGHT" };
  }
}

export function GameplayHud({
  snapshot,
  mySlotIndex,
  isSpectator = false,
  onOpenSettings,
  onLeaveRoom
}: GameplayHudProps) {
  const activeCombatants = snapshot.combatants.filter((c) => {
    const slot = snapshot.slots[c.slotIndex];
    return slot && slot.participantType !== "empty";
  });
  const aliveCount = activeCombatants.filter((c) => c.alive).length;
  const remainingTicks = Math.max(
    0,
    DEFAULT_GAME_CONFIG.gravityPhaseTicks - snapshot.gravity.phaseElapsedTicks
  );
  const remainingSec = (remainingTicks / DEFAULT_GAME_CONFIG.tickRateHz).toFixed(1);
  const currentGrav = directionArrow(snapshot.gravity.direction);
  const nextGrav = directionArrow(snapshot.gravity.nextDirection);

  const myCombatant = snapshot.combatants[mySlotIndex];
  const dashPct = myCombatant
    ? Math.max(
        0,
        Math.min(
          100,
          100 - (myCombatant.dashCooldownTicks / DEFAULT_GAME_CONFIG.dashCooldownTicks) * 100
        )
      )
    : 0;
  const shovePct = myCombatant
    ? Math.max(
        0,
        Math.min(
          100,
          100 - (myCombatant.shoveCooldownTicks / DEFAULT_GAME_CONFIG.shoveCooldownTicks) * 100
        )
      )
    : 0;

  return (
    <div className="pointer-events-none fixed inset-0 z-20 flex flex-col justify-between p-2 sm:p-4">
      {/* Top Bar: Round Info, Gravity Telemetry & Actions */}
      <div className="flex flex-wrap items-start justify-between gap-1.5 sm:gap-2">
        <div
          data-testid="hud-round-status"
          className="pointer-events-auto rounded-xl border border-slate-700 bg-space-950/90 px-2.5 py-1.5 sm:px-3 sm:py-2 text-xs sm:text-sm shadow-lg"
        >
          <div className="font-extrabold text-white">
            R{snapshot.roundNumber} · First to {snapshot.matchTargetWins}
          </div>
          <div className="text-cyan-200 font-semibold" data-testid="hud-survivors-count">
            Alive: {aliveCount}/{activeCombatants.length}
          </div>
        </div>

        {/* Center Gravity Direction & Countdown */}
        <div
          data-testid="hud-gravity-panel"
          className={`pointer-events-auto flex items-center gap-2 sm:gap-3 rounded-xl border-2 px-2.5 py-1.5 sm:px-3.5 sm:py-2 shadow-lg ${
            snapshot.gravity.warningActive
              ? "border-amber-300 bg-amber-950/95 text-amber-100"
              : "border-cyan-400/70 bg-space-950/90 text-white"
          }`}
        >
          <span
            aria-hidden="true"
            className="inline-flex h-7 w-7 sm:h-8 sm:w-8 items-center justify-center rounded-lg bg-space-800 text-lg sm:text-xl font-black text-cyan-200"
          >
            {currentGrav.arrow}
          </span>
          <div>
            <div className="text-[11px] sm:text-xs font-bold uppercase tracking-wider text-slate-100">
              Grav: <span data-testid="hud-gravity-dir">{currentGrav.label}</span>
              {snapshot.gravity.warningActive ? ` → ${nextGrav.arrow}` : ""}
            </div>
            <div className="text-xs sm:text-sm font-black tabular-nums" data-testid="hud-gravity-timer">
              Shift in {remainingSec}s
            </div>
          </div>
        </div>

        <div className="pointer-events-auto flex items-center gap-1.5 sm:gap-2">
          <button
            type="button"
            onClick={onOpenSettings}
            className="rounded-lg border border-slate-500 bg-space-950/95 px-2.5 py-1.5 text-xs font-bold text-slate-100 hover:bg-space-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-300"
          >
            Settings
          </button>
          <button
            type="button"
            onClick={onLeaveRoom}
            className="rounded-lg border border-rose-400/70 bg-space-950/95 px-2.5 py-1.5 text-xs font-bold text-rose-100 hover:bg-rose-950/80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-300"
          >
            Leave
          </button>
        </div>
      </div>

      {/* Prominent 2-Second Non-Color-Only Gravity Warning Banner */}
      {snapshot.gravity.warningActive && snapshot.phase === "playing" && (
        <div
          role="status"
          aria-live="polite"
          data-testid="hud-gravity-warning"
          className="mx-auto rounded-2xl border-2 border-amber-300 bg-amber-950/95 px-4 py-2 text-center shadow-2xl"
        >
          <p className="text-xs sm:text-base font-black tracking-wide text-amber-100">
            ⚠ GRAVITY SHIFTING TO {nextGrav.arrow} {nextGrav.label} IN {remainingSec}s!
          </p>
        </div>
      )}

      {/* Countdown Overlay */}
      {snapshot.phase === "countdown" && (
        <div
          data-testid="hud-round-countdown"
          className="mx-auto rounded-2xl border-2 border-cyan-300 bg-space-950/95 px-5 py-3 text-center shadow-2xl"
        >
          <p className="text-xs font-bold uppercase tracking-widest text-cyan-200">
            Round {snapshot.roundNumber}
          </p>
          <p className="text-2xl sm:text-3xl font-black text-white">
            Starting in {Math.max(1, Math.ceil(snapshot.phaseTimerTicks / DEFAULT_GAME_CONFIG.tickRateHz))}
          </p>
        </div>
      )}

      {/* Bottom Row: Roster Scores + Ability Cooldowns (spaced above mobile TouchControls on <768px) */}
      <div className="mb-32 md:mb-0 flex flex-col sm:flex-row items-stretch sm:items-end justify-between gap-2">
        <ul
          aria-label="Combatant Scoreboard"
          data-testid="hud-scoreboard"
          className="pointer-events-auto grid grid-cols-2 sm:grid-cols-4 gap-1 rounded-xl border border-slate-700 bg-space-950/90 p-1.5 sm:p-2 text-[11px] sm:text-xs shadow-lg"
        >
          {snapshot.slots
            .filter((s) => s.participantType !== "empty")
            .map((slot) => {
              const combatant = snapshot.combatants[slot.slotIndex];
              const alive = combatant?.alive ?? false;
              const palette = PLAYER_PALETTE[slot.colorIndex % PLAYER_PALETTE.length]!;
              return (
                <li
                  key={slot.slotIndex}
                  className={`flex items-center justify-between gap-1 rounded-lg px-2 py-1 ${
                    alive ? "bg-space-800 text-white" : "bg-space-950/80 text-slate-300 line-through"
                  } ${slot.slotIndex === mySlotIndex ? "ring-1 ring-cyan-300" : ""}`}
                >
                  <span className="flex items-center gap-1 truncate">
                    <span
                      aria-hidden="true"
                      className="inline-block h-2.5 w-2.5 shrink-0 rounded-full"
                      style={{ backgroundColor: palette.hex }}
                    />
                    <span className="truncate max-w-[66px] sm:max-w-[78px]">{slot.displayName}</span>
                  </span>
                  <span className="flex items-center gap-1 shrink-0 font-black tabular-nums">
                    <span className="sr-only">{alive ? "Alive" : "Eliminated"}</span>
                    <span className="text-amber-300">
                      {slot.roundWins}/{snapshot.matchTargetWins}
                    </span>
                  </span>
                </li>
              );
            })}
        </ul>

        {!isSpectator && myCombatant && (
          <div
            data-testid="hud-cooldowns"
            className="pointer-events-auto hidden md:flex items-center gap-3 rounded-xl border border-slate-700 bg-space-950/90 px-3.5 py-2 text-xs shadow-lg"
          >
            <div className="w-24">
              <div className="flex justify-between font-bold text-cyan-200 mb-1">
                <span>DASH</span>
                <span>{myCombatant.dashCooldownTicks === 0 ? "READY" : "WAIT"}</span>
              </div>
              <div className="h-2 w-full overflow-hidden rounded-full bg-space-800">
                <div className="h-full bg-cyan-400 transition-all" style={{ width: `${dashPct}%` }} />
              </div>
            </div>
            <div className="w-24">
              <div className="flex justify-between font-bold text-amber-200 mb-1">
                <span>SHOVE</span>
                <span>{myCombatant.shoveCooldownTicks === 0 ? "READY" : "WAIT"}</span>
              </div>
              <div className="h-2 w-full overflow-hidden rounded-full bg-space-800">
                <div className="h-full bg-amber-400 transition-all" style={{ width: `${shovePct}%` }} />
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
