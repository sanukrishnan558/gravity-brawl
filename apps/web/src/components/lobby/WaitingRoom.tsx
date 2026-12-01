"use client";

import { useState } from "react";
import { DEFAULT_GAME_CONFIG, PLAYER_PALETTE, type RoomSnapshot } from "@gravity-brawl/shared";

interface WaitingRoomProps {
  snapshot: RoomSnapshot;
  mySlotIndex: number;
  onHostStartMatch: () => void;
  onStartWithBots: () => void;
  onLeaveRoom: () => void;
}

export function WaitingRoom({
  snapshot,
  mySlotIndex,
  onHostStartMatch,
  onStartWithBots,
  onLeaveRoom
}: WaitingRoomProps) {
  const [copied, setCopied] = useState(false);

  const isHost = snapshot.hostSlot === mySlotIndex;
  const isPrivate = snapshot.visibility === "private";
  const humanCount = snapshot.slots.filter((s) => s.participantType === "human").length;
  const botFillCount = Math.max(0, DEFAULT_GAME_CONFIG.maxSlots - humanCount);
  const queueSeconds = Math.ceil(snapshot.phaseTimerTicks / DEFAULT_GAME_CONFIG.tickRateHz);

  const handleCopyCode = async () => {
    if (!snapshot.roomCode || typeof navigator === "undefined" || !navigator.clipboard) return;
    try {
      await navigator.clipboard.writeText(snapshot.roomCode);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard blocked in headless/unprivileged context
    }
  };

  return (
    <section
      aria-label="Waiting Room"
      className="max-w-2xl w-full rounded-2xl border-2 border-cyan-500/40 bg-space-900/95 p-6 sm:p-8 shadow-2xl"
    >
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 border-b border-slate-700 pb-4">
        <div>
          <p className="text-xs font-bold uppercase tracking-widest text-cyan-300">
            {isPrivate ? "Private Waiting Room" : "Public Matchmaking Lobby"}
          </p>
          <h2 className="mt-1 text-2xl font-extrabold text-white">
            {humanCount} / {DEFAULT_GAME_CONFIG.maxSlots} Pilots Connected
          </h2>
          <p className="text-sm text-slate-300">
            {botFillCount > 0
              ? `${botFillCount} AI bot${botFillCount === 1 ? "" : "s"} will fill empty slots before Round 1.`
              : "Full 8-pilot human lobby ready!"}
          </p>
        </div>

        {isPrivate && snapshot.roomCode ? (
          <div className="flex items-center gap-3 rounded-xl border border-fuchsia-400/50 bg-space-950 px-4 py-2.5">
            <div>
              <span className="block text-[11px] font-semibold uppercase tracking-wider text-slate-300">
                Room Code
              </span>
              <span
                data-testid="waiting-room-code"
                className="text-2xl font-black tracking-[0.25em] text-fuchsia-300"
              >
                {snapshot.roomCode}
              </span>
            </div>
            <button
              type="button"
              onClick={handleCopyCode}
              className="rounded-lg bg-fuchsia-500/20 border border-fuchsia-400/50 px-3 py-1.5 text-xs font-bold text-fuchsia-200 hover:bg-fuchsia-500/30"
            >
              {copied ? "Copied!" : "Copy"}
            </button>
          </div>
        ) : (
          <div className="rounded-xl border border-cyan-400/40 bg-space-950 px-4 py-2.5 text-right">
            <span className="block text-[11px] font-semibold uppercase tracking-wider text-slate-300">
              Auto-Start With Bots
            </span>
            <span className="text-2xl font-black text-cyan-300">{queueSeconds}s</span>
          </div>
        )}
      </div>

      <ul aria-label="Lobby Roster" className="mt-5 grid grid-cols-1 sm:grid-cols-2 gap-2.5">
        {snapshot.slots.map((slot) => {
          const palette = PLAYER_PALETTE[slot.colorIndex % PLAYER_PALETTE.length]!;
          const occupied = slot.participantType === "human";
          const isMe = slot.slotIndex === mySlotIndex;
          return (
            <li
              key={slot.slotIndex}
              className="flex items-center justify-between rounded-xl border border-slate-700 bg-space-950/90 px-3.5 py-2.5"
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <span
                  aria-hidden="true"
                  className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-bold text-space-950"
                  style={{ backgroundColor: occupied ? palette.hex : "#334155" }}
                >
                  {occupied ? palette.emblem : "🤖"}
                </span>
                <span className="truncate text-sm font-semibold text-slate-100">
                  {occupied ? slot.displayName : `AI Bot Slot #${slot.slotIndex + 1}`}
                  {isMe ? " (You)" : ""}
                </span>
              </div>
              {slot.isHost && (
                <span className="ml-2 shrink-0 rounded-md bg-amber-400/20 border border-amber-400/50 px-2 py-0.5 text-xs font-bold text-amber-200">
                  HOST
                </span>
              )}
            </li>
          );
        })}
      </ul>

      <div className="mt-6 flex flex-col sm:flex-row gap-3">
        {isPrivate ? (
          isHost ? (
            <button
              type="button"
              onClick={onHostStartMatch}
              className="flex-1 rounded-xl bg-cyan-400 px-5 py-3 text-base font-extrabold text-space-950 hover:bg-cyan-300"
            >
              Start Match
            </button>
          ) : (
            <div className="flex-1 rounded-xl border border-slate-700 bg-space-950 px-4 py-3 text-center text-sm font-medium text-slate-200">
              Waiting for host to start match...
            </div>
          )
        ) : (
          <button
            type="button"
            onClick={onStartWithBots}
            className="flex-1 rounded-xl bg-cyan-400 px-5 py-3 text-base font-extrabold text-space-950 hover:bg-cyan-300"
          >
            Start with Bots Now
          </button>
        )}

        <button
          type="button"
          onClick={onLeaveRoom}
          className="rounded-xl border border-rose-400/50 bg-space-950 px-5 py-3 text-sm font-bold text-rose-200 hover:bg-rose-950/60"
        >
          Leave Room
        </button>
      </div>
    </section>
  );
}
