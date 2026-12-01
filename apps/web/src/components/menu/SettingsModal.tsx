"use client";

import { useEffect, useRef } from "react";

interface SettingsModalProps {
  open: boolean;
  muted: boolean;
  reducedMotion: boolean;
  onToggleMute: () => void;
  onToggleReducedMotion: () => void;
  onClose: () => void;
}

export function SettingsModal({
  open,
  muted,
  reducedMotion,
  onToggleMute,
  onToggleReducedMotion,
  onClose
}: SettingsModalProps) {
  const closeButtonRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    if (!open) return;
    closeButtonRef.current?.focus();
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        onClose();
      }
    };
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="settings-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-space-950/85 p-4 backdrop-blur-sm"
    >
      <div className="max-h-[90vh] overflow-y-auto max-w-lg w-full rounded-2xl border-2 border-cyan-400/60 bg-space-900 p-6 shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-700 pb-3">
          <h2 id="settings-modal-title" className="text-xl font-extrabold text-white">
            Settings &amp; Control Guide
          </h2>
          <button
            ref={closeButtonRef}
            type="button"
            onClick={onClose}
            aria-label="Close Settings"
            className="rounded-lg border border-slate-500 bg-space-950 px-3 py-1 text-sm font-bold text-slate-100 hover:bg-space-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-300"
          >
            Close
          </button>
        </div>

        <div className="mt-4 space-y-4">
          <div className="flex items-center justify-between rounded-xl border border-slate-700 bg-space-950 p-3.5">
            <div>
              <p className="text-sm font-bold text-white">Mute Sound Effects</p>
              <p className="text-xs text-slate-300">
                Disable procedural gravity warning, dash, and shove audio cues.
              </p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={muted}
              aria-label="Mute Audio"
              onClick={onToggleMute}
              className={`rounded-lg px-4 py-2 text-xs font-extrabold ${
                muted ? "bg-amber-400 text-space-950" : "bg-space-800 text-slate-100"
              }`}
            >
              {muted ? "Muted" : "Sound On"}
            </button>
          </div>

          <div className="flex items-center justify-between rounded-xl border border-slate-700 bg-space-950 p-3.5">
            <div>
              <p className="text-sm font-bold text-white">Reduced Motion</p>
              <p className="text-xs text-slate-300">
                Suppress screen shake and intense flash animations while preserving directional cues.
              </p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={reducedMotion}
              aria-label="Reduced Motion"
              onClick={onToggleReducedMotion}
              className={`rounded-lg px-4 py-2 text-xs font-extrabold ${
                reducedMotion ? "bg-cyan-400 text-space-950" : "bg-space-800 text-slate-100"
              }`}
            >
              {reducedMotion ? "Enabled" : "Off"}
            </button>
          </div>

          <section aria-label="Control Guide" className="rounded-xl border border-slate-700 bg-space-950 p-4">
            <h3 className="text-sm font-extrabold uppercase tracking-wider text-cyan-300">
              Control Guide
            </h3>
            <dl className="mt-2.5 space-y-2 text-xs sm:text-sm text-slate-200">
              <div className="flex justify-between gap-4">
                <dt className="font-bold text-white">Keyboard Move</dt>
                <dd>W A S D or Arrow Keys</dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="font-bold text-white">Keyboard Dash</dt>
                <dd>Space or Shift</dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="font-bold text-white">Keyboard / Mouse Shove</dt>
                <dd>E Key or Left Mouse Click</dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="font-bold text-white">Mouse Aim</dt>
                <dd>Move Pointer (or auto-aims with movement)</dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="font-bold text-white">Mobile / Touch</dt>
                <dd>On-screen Virtual Stick + Dash &amp; Shove Buttons</dd>
              </div>
            </dl>
          </section>
        </div>
      </div>
    </div>
  );
}
