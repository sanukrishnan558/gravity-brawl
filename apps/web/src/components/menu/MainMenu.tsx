"use client";

import { NameInput } from "./NameInput";

interface MainMenuProps {
  displayName: string;
  onDisplayNameChange: (name: string) => void;
  nameError: string | null;
  busy: boolean;
  statusError: string | null;
  onQuickPlay: () => void;
  onCreatePrivate: () => void;
  onOpenJoinPrivate: () => void;
  onOpenSettings: () => void;
}

export function MainMenu({
  displayName,
  onDisplayNameChange,
  nameError,
  busy,
  statusError,
  onQuickPlay,
  onCreatePrivate,
  onOpenJoinPrivate,
  onOpenSettings
}: MainMenuProps) {
  return (
    <section
      aria-label="Gravity Brawl Main Menu"
      className="max-w-lg w-full rounded-2xl border-2 border-cyan-500/40 bg-space-900/95 p-6 sm:p-8 shadow-2xl"
    >
      <header className="text-center mb-6">
        <p className="text-xs font-bold uppercase tracking-widest text-cyan-300">
          Zero-G 8-Player Arena Brawler
        </p>
        <h1 className="mt-1 text-4xl sm:text-5xl font-black tracking-tight text-white">
          GRAVITY <span className="text-cyan-300">BRAWL</span>
        </h1>
        <p className="mt-2 text-sm text-slate-200">
          Gravity shifts every 15 seconds. Dash, shove rivals out, first to 3 round wins takes the crown.
        </p>
      </header>

      <div className="space-y-5">
        <NameInput value={displayName} onChange={onDisplayNameChange} error={nameError} />

        {statusError && (
          <div
            role="alert"
            className="rounded-xl border border-rose-400/50 bg-rose-950/70 px-4 py-2.5 text-sm font-medium text-rose-200"
          >
            {statusError}
          </div>
        )}

        <div className="grid grid-cols-1 gap-3">
          <button
            type="button"
            disabled={busy}
            onClick={onQuickPlay}
            className="w-full rounded-xl bg-cyan-400 px-5 py-3.5 text-base font-extrabold text-space-950 shadow-lg transition hover:bg-cyan-300 disabled:opacity-50"
          >
            {busy ? "Connecting..." : "Quick Play (Public Matchmaking)"}
          </button>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <button
              type="button"
              disabled={busy}
              onClick={onCreatePrivate}
              className="rounded-xl border-2 border-fuchsia-400/60 bg-space-800 px-4 py-3 text-sm font-bold text-white transition hover:bg-space-700 disabled:opacity-50"
            >
              Create Private Room
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={onOpenJoinPrivate}
              className="rounded-xl border-2 border-lime-400/60 bg-space-800 px-4 py-3 text-sm font-bold text-white transition hover:bg-space-700 disabled:opacity-50"
            >
              Join Private Room
            </button>
          </div>

          <button
            type="button"
            onClick={onOpenSettings}
            className="w-full rounded-xl border border-slate-500 bg-space-950 px-4 py-2.5 text-sm font-semibold text-slate-100 transition hover:bg-space-800"
          >
            Settings &amp; Controls
          </button>
        </div>
      </div>
    </section>
  );
}
