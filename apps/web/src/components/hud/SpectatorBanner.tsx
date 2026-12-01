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
    <div className="pointer-events-none fixed inset-x-0 top-16 z-30 flex flex-col items-center gap-2 px-3">
      {reconnecting && (
        <div
          role="status"
          aria-live="assertive"
          data-testid="reconnect-banner"
          className="pointer-events-auto flex flex-wrap items-center justify-center gap-3 rounded-xl border-2 border-amber-300 bg-space-950/95 px-4 py-2 text-xs sm:text-sm font-bold text-amber-100 shadow-2xl"
        >
          <span aria-hidden="true">↻</span>
          <span>Connection lost — reconnecting to your match slot...</span>
          <button
            type="button"
            onClick={onCancelReconnect}
            className="rounded-lg border border-slate-500 bg-space-800 px-2.5 py-1 text-xs font-extrabold text-white hover:bg-space-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-300"
          >
            Cancel
          </button>
        </div>
      )}

      {reconnectError && !reconnecting && (
        <div
          role="alert"
          data-testid="reconnect-error-banner"
          className="pointer-events-auto flex flex-wrap items-center justify-center gap-3 rounded-xl border-2 border-rose-400 bg-rose-950/95 px-4 py-2 text-xs sm:text-sm font-bold text-rose-100 shadow-2xl"
        >
          <span>⚠ {reconnectError}</span>
          <button
            type="button"
            onClick={onCancelReconnect}
            className="rounded-lg border border-rose-300 bg-rose-900 px-2.5 py-1 text-xs font-extrabold text-white hover:bg-rose-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-300"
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
          className="pointer-events-auto rounded-xl border-2 border-cyan-300 bg-space-950/95 px-4 py-2 text-center text-xs sm:text-sm font-bold text-cyan-100 shadow-xl"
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
