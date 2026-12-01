"use client";

import { useState, type FormEvent } from "react";
import { normalizeRoomCode } from "@gravity-brawl/shared";

interface PrivateRoomPanelProps {
  busy: boolean;
  error: string | null;
  onJoinByCode: (code: string) => void;
  onBack: () => void;
}

export function PrivateRoomPanel({
  busy,
  error,
  onJoinByCode,
  onBack
}: PrivateRoomPanelProps) {
  const [code, setCode] = useState("");

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    onJoinByCode(normalizeRoomCode(code));
  };

  return (
    <section
      aria-label="Join Private Room"
      className="max-w-md w-full rounded-2xl border-2 border-lime-400/50 bg-space-900/95 p-6 sm:p-8 shadow-2xl"
    >
      <h2 className="text-2xl font-extrabold text-white">Join Private Room</h2>
      <p className="mt-1 text-sm text-slate-200">
        Enter the 4-character uppercase code shared by your room host.
      </p>

      <form onSubmit={handleSubmit} className="mt-5 space-y-4">
        <div>
          <label htmlFor="private-room-code" className="block text-sm font-semibold text-slate-100 mb-1.5">
            4-Character Room Code
          </label>
          <input
            id="private-room-code"
            type="text"
            maxLength={4}
            value={code}
            onChange={(e) => setCode(normalizeRoomCode(e.target.value))}
            placeholder="K7QM"
            autoComplete="off"
            className="w-full rounded-xl border border-slate-600 bg-space-950 px-4 py-3 text-center text-2xl font-black tracking-[0.35em] text-cyan-300 placeholder-slate-500 uppercase focus:border-cyan-400 focus:outline-none"
          />
        </div>

        {error && (
          <div
            role="alert"
            className="rounded-xl border border-rose-400/50 bg-rose-950/70 px-4 py-2.5 text-sm font-medium text-rose-200"
          >
            {error}
          </div>
        )}

        <div className="flex flex-col sm:flex-row gap-3">
          <button
            type="submit"
            disabled={busy || normalizeRoomCode(code).length !== 4}
            className="flex-1 rounded-xl bg-lime-400 px-5 py-3 text-base font-extrabold text-space-950 transition hover:bg-lime-300 disabled:opacity-50"
          >
            {busy ? "Joining..." : "Join Room"}
          </button>
          <button
            type="button"
            onClick={onBack}
            className="rounded-xl border border-slate-500 bg-space-950 px-4 py-3 text-sm font-semibold text-slate-100 hover:bg-space-800"
          >
            Back
          </button>
        </div>
      </form>
    </section>
  );
}
