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
  reducedMotion?: boolean;
  onOpenSettings: () => void;
  onLeaveRoom: () => void;
}

function directionMeta(dir: GravityDirection): { arrow: string; label: string; deg: number } {
  switch (dir) {
    case "down":
      return { arrow: "↓", label: "DOWN", deg: 0 };
    case "left":
      return { arrow: "←", label: "LEFT", deg: 90 };
    case "up":
      return { arrow: "↑", label: "UP", deg: 180 };
    case "right":
      return { arrow: "→", label: "RIGHT", deg: -90 };
  }
}

function formatMatchClock(serverTick: number): string {
  const totalSec = Math.max(0, Math.floor(serverTick / DEFAULT_GAME_CONFIG.tickRateHz));
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

export function GameplayHud({
  snapshot,
  mySlotIndex,
  isSpectator = false,
  reducedMotion = false,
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
  const phaseProgressPct = Math.max(
    0,
    Math.min(100, (snapshot.gravity.phaseElapsedTicks / DEFAULT_GAME_CONFIG.gravityPhaseTicks) * 100)
  );

  const currentGrav = directionMeta(snapshot.gravity.direction);
  const nextGrav = directionMeta(snapshot.gravity.nextDirection);
  const warningActive = snapshot.gravity.warningActive && snapshot.phase === "playing";

  const mySlot = mySlotIndex >= 0 ? snapshot.slots[mySlotIndex] : undefined;
  const myWins = mySlot?.roundWins ?? 0;

  return (
    <div className="pointer-events-none fixed inset-0 z-20 flex flex-col justify-between hud-safe-padding">
      {/* Top Bar Grid: Top-Left Gravity, Top-Center Match Info (wraps row 2 on <768px), Top-Right Actions */}
      <header className="grid grid-cols-2 md:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-start gap-2 md:gap-3">
        {/* Top-Left: Gravity Status Card */}
        <section
          aria-label="Gravity Status"
          data-testid="hud-gravity-panel"
          className={`pointer-events-auto order-1 justify-self-start flex items-center gap-2.5 sm:gap-3 rounded-xl border px-2.5 py-2 sm:px-3.5 sm:py-2.5 transition-colors shadow-[inset_0_1px_0_rgba(255,255,255,0.08),0_10px_28px_rgba(2,6,23,0.75)] ${
            warningActive
              ? "border-amber-400/80 bg-[#1f1609]/94 text-amber-100"
              : "border-slate-500/60 bg-[#0b111b]/94 text-white"
          }`}
        >
          <div
            aria-hidden="true"
            className={`relative flex h-9 w-9 sm:h-11 sm:w-11 shrink-0 items-center justify-center rounded-lg border ${
              warningActive
                ? `border-amber-400/70 bg-amber-950/70 text-amber-200 ${reducedMotion ? "" : "animate-pulse"}`
                : "border-slate-600/80 bg-[#131d2e] text-sky-200"
            }`}
          >
            <svg
              viewBox="0 0 24 24"
              className="h-5 w-5 sm:h-6 sm:w-6 transition-transform duration-300"
              style={{ transform: `rotate(${currentGrav.deg}deg)` }}
              fill="none"
              stroke="currentColor"
              strokeWidth="2.6"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <line x1="12" y1="4" x2="12" y2="19" />
              <polyline points="6 13 12 19 18 13" />
            </svg>
          </div>

          <div className="min-w-0">
            <div className="flex items-center gap-1.5 text-[10px] sm:text-xs font-extrabold uppercase tracking-wider text-slate-200">
              <span>Gravity</span>
              <span
                data-testid="hud-gravity-dir"
                className={warningActive ? "text-amber-200" : "text-cyan-200"}
              >
                {currentGrav.label}
              </span>
              {warningActive && (
                <span className="rounded bg-amber-400/25 px-1 py-0.5 text-[9px] sm:text-[10px] font-black text-amber-200">
                  → {nextGrav.arrow} {nextGrav.label}
                </span>
              )}
            </div>

            <div
              data-testid="hud-gravity-timer"
              className="text-xs sm:text-sm font-black tabular-nums text-white"
            >
              Shift in {remainingSec}s
            </div>

            <div className="mt-1 h-1.5 w-24 sm:w-32 overflow-hidden rounded-full bg-slate-800/90">
              <div
                className={`h-full transition-all duration-100 ${
                  warningActive ? "bg-amber-300" : "bg-cyan-400"
                }`}
                style={{ width: `${phaseProgressPct}%` }}
              />
            </div>
          </div>
        </section>

        {/* Top-Center: Match Info (Timer, Round, First-to-3 Progress & Alive Count) */}
        <section
          aria-label="Match Information"
          data-testid="hud-round-status"
          className="pointer-events-auto order-3 col-span-2 justify-self-center md:order-2 md:col-span-1 flex flex-wrap items-center justify-center gap-2 sm:gap-3.5 rounded-xl border border-slate-500/60 bg-[#0b111b]/94 px-3 py-1.5 sm:px-4 sm:py-2 shadow-[inset_0_1px_0_rgba(255,255,255,0.08),0_10px_28px_rgba(2,6,23,0.75)]"
        >
          <div className="flex items-center gap-1.5 pr-2 border-r border-slate-700/80">
            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-300">TIME</span>
            <span
              data-testid="hud-match-timer"
              className="text-xs sm:text-sm font-black tabular-nums text-white"
            >
              {formatMatchClock(snapshot.serverTick)}
            </span>
          </div>

          <div className="flex items-center gap-1.5 pr-2 border-r border-slate-700/80">
            <span className="text-xs sm:text-sm font-black text-white">
              R{snapshot.roundNumber}
            </span>
            <span className="hidden sm:inline text-[11px] font-semibold text-slate-300">
              · First to {snapshot.matchTargetWins}
            </span>
          </div>

          <div className="flex items-center gap-1.5 pr-2 border-r border-slate-700/80">
            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-300">YOU</span>
            <div className="flex items-center gap-1" aria-hidden="true">
              {Array.from({ length: snapshot.matchTargetWins }, (_, idx) => (
                <span
                  key={idx}
                  aria-hidden="true"
                  className={`inline-block h-2.5 w-2.5 rounded-full border ${
                    idx < myWins
                      ? "border-amber-200 bg-amber-400 shadow-[0_0_8px_rgba(251,191,36,0.7)]"
                      : "border-slate-600 bg-slate-900"
                  }`}
                />
              ))}
            </div>
            <span className="text-xs font-black tabular-nums text-amber-200">
              {myWins}/{snapshot.matchTargetWins}
            </span>
          </div>

          <div
            data-testid="hud-survivors-count"
            className="text-xs sm:text-sm font-extrabold tabular-nums text-cyan-200"
          >
            Alive: {aliveCount}/{activeCombatants.length}
          </div>
        </section>

        {/* Top-Right: Game Actions Toolbar */}
        <nav
          aria-label="Game Actions"
          className="pointer-events-auto order-2 md:order-3 justify-self-end flex items-center gap-1.5 rounded-xl border border-slate-500/60 bg-[#0b111b]/94 p-1 sm:p-1.5 shadow-[inset_0_1px_0_rgba(255,255,255,0.08),0_10px_28px_rgba(2,6,23,0.75)]"
        >
          <button
            type="button"
            onClick={onOpenSettings}
            className={`inline-flex items-center gap-1.5 rounded-xl border border-slate-600/80 bg-[#0d1426]/90 px-2.5 py-1.5 sm:px-3 text-xs font-bold text-slate-100 transition hover:border-cyan-400/70 hover:bg-[#14203b] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-300 ${
              reducedMotion ? "" : "active:scale-95"
            }`}
          >
            <svg
              aria-hidden="true"
              viewBox="0 0 24 24"
              className="h-3.5 w-3.5 text-cyan-200"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.2"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <circle cx="12" cy="12" r="3" />
              <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09a1.65 1.65 0 0 0-1-1.51 1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09a1.65 1.65 0 0 0 1.51-1 1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9c.26.6.85 1 1.51 1H21a2 2 0 1 1 0 4h-.09c-.66 0-1.25.4-1.51 1z" />
            </svg>
            <span>Settings</span>
          </button>

          <button
            type="button"
            onClick={onLeaveRoom}
            className={`inline-flex items-center gap-1.5 rounded-xl border border-rose-400/60 bg-rose-950/60 px-2.5 py-1.5 sm:px-3 text-xs font-bold text-rose-100 transition hover:border-rose-300 hover:bg-rose-900/75 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-300 ${
              reducedMotion ? "" : "active:scale-95"
            }`}
          >
            <svg
              aria-hidden="true"
              viewBox="0 0 24 24"
              className="h-3.5 w-3.5 text-rose-200"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.2"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
              <polyline points="16 17 21 12 16 7" />
              <line x1="21" y1="12" x2="9" y2="12" />
            </svg>
            <span>Leave</span>
          </button>
        </nav>
      </header>

      {/* Center Floating Alerts (2s Gravity Warning + Round Countdown) */}
      <div className="pointer-events-none flex flex-col items-center justify-center gap-2 my-auto">
        {warningActive && (
          <div
            role="status"
            aria-live="polite"
            data-testid="hud-gravity-warning"
            className="rounded-2xl border-2 border-amber-300 bg-[#1a1004]/90 px-4 py-2 text-center backdrop-blur-none shadow-neon-amber"
          >
            <p className="text-xs sm:text-base font-black tracking-wide text-amber-100">
              ⚠ GRAVITY SHIFTING TO {nextGrav.arrow} {nextGrav.label} IN {remainingSec}s!
            </p>
          </div>
        )}

        {snapshot.phase === "countdown" && (
          <div
            data-testid="hud-round-countdown"
            className="rounded-2xl border-2 border-cyan-300/90 bg-[#060913]/90 px-6 py-4 text-center backdrop-blur-none shadow-neon-cyan"
          >
            <p className="text-xs font-bold uppercase tracking-widest text-cyan-200">
              Round {snapshot.roundNumber}
            </p>
            <p className="mt-0.5 text-2xl sm:text-3xl font-black text-white tabular-nums">
              Starting in{" "}
              {Math.max(1, Math.ceil(snapshot.phaseTimerTicks / DEFAULT_GAME_CONFIG.tickRateHz))}
            </p>
          </div>
        )}
      </div>

      {/* Left-Side Player Leaderboard on >=768px Desktop/Tablet; Compact Above-Touch Bar on <768px Mobile */}
      <aside
        aria-label="Player Leaderboard"
        className="mb-[98px] sm:mb-28 md:mb-0 md:fixed md:left-4 md:top-28 md:w-60 lg:w-64"
      >
        <div className="pointer-events-auto rounded-xl border border-slate-500/60 bg-[#0b111b]/94 p-1.5 sm:p-2 md:p-2.5 shadow-[inset_0_1px_0_rgba(255,255,255,0.08),0_10px_28px_rgba(2,6,23,0.75)]">
          <div className="hidden md:flex items-center justify-between border-b border-slate-800 pb-1.5 mb-2 px-1">
            <span className="text-[11px] font-black uppercase tracking-widest text-slate-200">
              Leaderboard
            </span>
            <span className="text-[11px] font-bold text-cyan-200 tabular-nums">
              {aliveCount}/{activeCombatants.length} LIVE
            </span>
          </div>

          <ul
            aria-label="Combatant Scoreboard"
            data-testid="hud-scoreboard"
            className="grid grid-cols-4 md:grid-cols-1 gap-1 md:gap-1.5 text-[10px] sm:text-xs"
          >
            {snapshot.slots
              .filter((s) => s.participantType !== "empty")
              .map((slot) => {
                const combatant = snapshot.combatants[slot.slotIndex];
                const alive = combatant?.alive ?? false;
                const isSelf = slot.slotIndex === mySlotIndex;
                const palette = PLAYER_PALETTE[slot.colorIndex % PLAYER_PALETTE.length]!;
                return (
                  <li
                    key={slot.slotIndex}
                    className={`flex items-center justify-between gap-1 md:gap-2 rounded-xl border px-1.5 py-1 md:px-2.5 md:py-1.5 transition-colors ${
                      alive
                        ? isSelf
                          ? "border-cyan-300/90 bg-[#0d1c36]/95 text-white shadow-[0_0_12px_rgba(34,211,238,0.22)]"
                          : "border-slate-800/90 bg-[#0c1324]/90 text-slate-100"
                        : "border-slate-800/50 bg-[#070b15]/75 text-slate-300 opacity-75"
                    }`}
                  >
                    <span className="flex items-center gap-1 md:gap-2 min-w-0">
                      <span
                        aria-hidden="true"
                        className="inline-flex h-4 w-4 md:h-5 md:w-5 shrink-0 items-center justify-center rounded-md text-[9px] md:text-[10px] font-black text-space-950"
                        style={{ backgroundColor: palette.hex }}
                      >
                        {palette.emblem}
                      </span>
                      <span
                        className={`truncate font-bold max-w-[46px] sm:max-w-[70px] md:max-w-[92px] ${
                          alive ? "" : "line-through text-slate-300"
                        }`}
                      >
                        {slot.displayName}
                      </span>
                      {isSelf && (
                        <span className="hidden md:inline-block rounded bg-cyan-400/20 border border-cyan-400/50 px-1 py-0.5 text-[9px] font-black text-cyan-200">
                          YOU
                        </span>
                      )}
                    </span>

                    <span className="flex items-center gap-1.5 shrink-0 font-black tabular-nums">
                      <span
                        className={`hidden md:inline-block rounded px-1.5 py-0.5 text-[9px] font-extrabold ${
                          alive
                            ? "bg-emerald-500/20 text-emerald-200"
                            : "bg-slate-800 text-slate-300"
                        }`}
                      >
                        {alive ? "LIVE" : "OUT"}
                      </span>
                      <span className="sr-only">{alive ? "Alive" : "Eliminated"}</span>
                      <span className="text-amber-200">
                        {slot.roundWins}/{snapshot.matchTargetWins}
                      </span>
                    </span>
                  </li>
                );
              })}
          </ul>
        </div>
      </aside>

      {/* Bottom-left desktop control hint strip (when joystick is not active) */}
      {!isSpectator && (
        <div className="hidden md:flex fixed bottom-4 left-4 z-20 items-center gap-2 rounded-xl border border-slate-800/80 bg-[#060913]/75 px-3 py-1.5 text-[11px] font-semibold text-slate-300 backdrop-blur-sm">
          <span>WASD / Arrows Move</span>
          <span aria-hidden="true">·</span>
          <span>Mouse Aim</span>
        </div>
      )}
    </div>
  );
}
