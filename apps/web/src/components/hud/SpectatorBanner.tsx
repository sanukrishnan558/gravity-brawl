"use client";

interface SpectatorBannerProps {
  isSpectator: boolean;
  reconnecting: boolean;
  reconnectError: string | null;
  slotRoundWins: number;
  matchTargetWins: number;
  onCancelReconnect: () => void;
}

export function SpectatorBanner({
  isSpectator,
  reconnecting,
  reconnectError,
  slotRoundWins,
  matchTargetWins,
  onCancelReconnect
}: SpectatorBannerProps) {
  if (!reconnecting && !reconnectError && !isSpectator) {
    return null;
  }

  return (
    <div className="pointer-events-none fixed inset-x-0 top-24 sm:top-20 z-30 flex flex-col items-center gap-2 px-3">
      {reconnecting && (
        <div
          role="status"
          aria-live="assertive"
          data-testid="reconnect-banner"
          className="pointer-events-auto flex flex-wrap items-center justify-center gap-3 rounded-2xl border border-amber-400/70 bg-[#060913]/90 px-4 py-2 text-xs sm:text-sm font-bold text-amber-100 backdrop-blur-md shadow-arcade-panel"
        >
          <span aria-hidden="true">↻</span>
          <span>Connection lost — reconnecting to your match slot...</span>
          <button
            type="button"
            onClick={onCancelReconnect}
            className="rounded-lg border border-slate-500 bg-space-800 px-2.5 py-1 text-xs font-extrabold text-white transition hover:bg-space-700 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-300"
          >
            Cancel
          </button>
        </div>
      )}

      {reconnectError && !reconnecting && (
        <div
          role="alert"
          data-testid="reconnect-error-banner"
          className="pointer-events-auto flex flex-wrap items-center justify-center gap-3 rounded-2xl border border-rose-400/70 bg-rose-950/90 px-4 py-2 text-xs sm:text-sm font-bold text-rose-100 backdrop-blur-md shadow-arcade-panel"
        >
          <span>⚠ {reconnectError}</span>
          <button
            type="button"
            onClick={onCancelReconnect}
            className="rounded-lg border border-rose-300 bg-rose-900 px-2.5 py-1 text-xs font-extrabold text-white transition hover:bg-rose-800 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-300"
          >
            Main Menu
          </button>
        </div>
      )}

      {isSpectator && !reconnecting && (
        <div
          role="status"
          aria-live="polite"
          data-testid="spectator-banner"
          className="pointer-events-auto rounded-2xl border border-cyan-400/60 bg-[#060913]/90 px-4 py-2 text-center text-xs sm:text-sm font-bold text-cyan-100 backdrop-blur-md shadow-neon-cyan"
        >
          <span>
            SPECTATING ACTIVE ROUND — A replacement bot holds your slot ({slotRoundWins}/
            {matchTargetWins} wins). You regain control next round.
          </span>
        </div>
      )}
    </div>
  );
}
