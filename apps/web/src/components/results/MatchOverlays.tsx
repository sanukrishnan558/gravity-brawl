"use client";

import {
  DEFAULT_GAME_CONFIG,
  PLAYER_PALETTE,
  type MatchEndedEvent,
  type RoomSnapshot,
  type RoundEndedEvent
} from "@gravity-brawl/shared";

interface MatchOverlaysProps {
  snapshot: RoomSnapshot;
  lastRoundEnded: RoundEndedEvent | null;
  lastMatchEnded: MatchEndedEvent | null;
  hasVotedRematch: boolean;
  onToggleRematch: () => void;
  onStartWithBots: () => void;
  onMainMenu: () => void;
}

export function MatchOverlays({
  snapshot,
  lastRoundEnded,
  lastMatchEnded,
  hasVotedRematch,
  onToggleRematch,
  onStartWithBots,
  onMainMenu
}: MatchOverlaysProps) {
  if (snapshot.phase === "round_results") {
    const winnerSlot =
      snapshot.winnerSlot ?? (lastRoundEnded ? lastRoundEnded.winnerSlot : null);
    const winnerName =
      winnerSlot !== null
        ? snapshot.slots[winnerSlot]?.displayName ?? `Pilot #${winnerSlot + 1}`
        : null;
    const secondsLeft = Math.max(
      1,
      Math.ceil(snapshot.phaseTimerTicks / DEFAULT_GAME_CONFIG.tickRateHz)
    );

    return (
      <div
        role="dialog"
        aria-label="Round Results"
        data-testid="round-results-overlay"
        className="fixed inset-0 z-30 flex items-center justify-center bg-space-950/70 p-4 backdrop-blur-sm"
      >
        <div className="max-w-md w-full rounded-2xl border border-cyan-400/60 bg-[#060913]/92 p-6 text-center backdrop-blur-md shadow-neon-cyan">
          <p className="text-xs font-bold uppercase tracking-widest text-cyan-300">
            Round {snapshot.roundNumber} Complete
          </p>
          <h2 className="mt-1 text-3xl font-black text-white">
            {winnerName ? `${winnerName} Wins the Round!` : "Round Draw — 0 Points"}
          </h2>
          <p className="mt-2 text-sm text-slate-200">Next round starting in {secondsLeft}s...</p>

          <ul className="mt-4 space-y-1.5 text-left text-sm">
            {snapshot.slots
              .filter((s) => s.participantType !== "empty")
              .sort((a, b) => b.roundWins - a.roundWins)
              .slice(0, 5)
              .map((s) => (
                <li
                  key={s.slotIndex}
                  className="flex items-center justify-between rounded-lg bg-space-950 px-3 py-1.5"
                >
                  <span className="font-semibold text-slate-100">{s.displayName}</span>
                  <span className="font-black text-amber-300">
                    {s.roundWins} / {snapshot.matchTargetWins} wins
                  </span>
                </li>
              ))}
          </ul>
        </div>
      </div>
    );
  }

  if (snapshot.phase === "match_results") {
    const championSlot =
      snapshot.winnerSlot ?? (lastMatchEnded ? lastMatchEnded.winnerSlot : 0);
    const champion = snapshot.slots[championSlot];
    const rematchSec = Math.ceil(
      snapshot.phaseTimerTicks / DEFAULT_GAME_CONFIG.tickRateHz
    );

    return (
      <div
        role="dialog"
        aria-label="Match Results"
        data-testid="match-results-overlay"
        className="fixed inset-0 z-30 flex items-center justify-center bg-space-950/80 p-4 backdrop-blur-sm"
      >
        <div className="max-w-lg w-full rounded-2xl border border-amber-400/75 bg-[#060913]/92 p-6 sm:p-8 text-center backdrop-blur-md shadow-neon-amber">
          <p className="text-xs font-bold uppercase tracking-widest text-amber-300">
            Match Complete
          </p>
          <h2 className="mt-1 text-3xl sm:text-4xl font-black text-white">
            🏆 {champion?.displayName ?? "Champion"} Wins!
          </h2>

          {snapshot.visibility === "public" && (
            <p className="mt-2 text-sm text-cyan-200">
              Public Rematch window: {rematchSec}s remaining
            </p>
          )}

          <ul className="mt-5 space-y-2 text-left">
            {snapshot.slots
              .filter((s) => s.participantType !== "empty")
              .sort((a, b) => b.roundWins - a.roundWins || b.eliminations - a.eliminations)
              .map((s) => {
                const palette = PLAYER_PALETTE[s.colorIndex % PLAYER_PALETTE.length]!;
                return (
                  <li
                    key={s.slotIndex}
                    className="flex items-center justify-between rounded-xl border border-slate-700 bg-space-950 px-3.5 py-2 text-sm"
                  >
                    <span className="flex items-center gap-2 font-semibold text-white">
                      <span
                        aria-hidden="true"
                        className="inline-block h-3 w-3 rounded-full"
                        style={{ backgroundColor: palette.hex }}
                      />
                      {s.displayName}
                    </span>
                    <span className="text-xs font-bold text-slate-200">
                      <span className="text-amber-300">{s.roundWins} wins</span> ·{" "}
                      <span>{s.eliminations} KOs</span>
                    </span>
                  </li>
                );
              })}
          </ul>

          <div className="mt-6 flex flex-col sm:flex-row gap-3">
            <button
              type="button"
              onClick={onToggleRematch}
              className={`flex-1 rounded-xl px-5 py-3 text-base font-extrabold transition ${
                hasVotedRematch
                  ? "bg-lime-400 text-space-950 hover:bg-lime-300"
                  : "bg-cyan-400 text-space-950 hover:bg-cyan-300"
              }`}
            >
              {hasVotedRematch ? "Rematch Ready ✓ (Click to Cancel)" : "Rematch"}
            </button>

            {snapshot.visibility === "public" && hasVotedRematch && (
              <button
                type="button"
                onClick={onStartWithBots}
                className="rounded-xl border border-cyan-400/60 bg-space-800 px-4 py-3 text-sm font-bold text-cyan-200 hover:bg-space-700"
              >
                Start with Bots
              </button>
            )}

            <button
              type="button"
              onClick={onMainMenu}
              className="rounded-xl border border-slate-500 bg-space-950 px-5 py-3 text-sm font-bold text-slate-100 hover:bg-space-800"
            >
              Main Menu
            </button>
          </div>
        </div>
      </div>
    );
  }

  return null;
}
