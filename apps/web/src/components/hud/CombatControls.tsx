"use client";

import { DEFAULT_GAME_CONFIG } from "@gravity-brawl/shared";

interface CircularAbilityButtonProps {
  testId: string;
  label: string;
  ariaLabel: string;
  keyHint: string;
  cooldownTicks: number;
  maxCooldownTicks: number;
  disabled: boolean;
  accent: "cyan" | "amber";
  reducedMotion: boolean;
  onTrigger: () => void;
}

function CircularAbilityButton({
  testId,
  label,
  ariaLabel,
  keyHint,
  cooldownTicks,
  maxCooldownTicks,
  disabled,
  accent,
  reducedMotion,
  onTrigger
}: CircularAbilityButtonProps) {
  const ready = cooldownTicks <= 0;
  const clampedTicks = Math.max(0, cooldownTicks);
  const progress = ready
    ? 1
    : Math.max(0, Math.min(1, 1 - clampedTicks / Math.max(1, maxCooldownTicks)));
  const remainingSec = (clampedTicks / DEFAULT_GAME_CONFIG.tickRateHz).toFixed(1);

  // SVG ring geometry
  const radius = 28;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference * (1 - progress);

  const isCyan = accent === "cyan";
  const ringStroke = ready
    ? isCyan
      ? "#38bdf8"
      : "#f59e0b"
    : isCyan
      ? "#0284c7"
      : "#b45309";

  const borderClasses = ready && !disabled
    ? isCyan
      ? "border-sky-400/70 bg-[#0d1624]/94 text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.12),0_6px_18px_rgba(2,6,23,0.75)] hover:bg-[#132136] hover:border-sky-300"
      : "border-amber-400/70 bg-[#1a150e]/94 text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.12),0_6px_18px_rgba(2,6,23,0.75)] hover:bg-[#261d11] hover:border-amber-300"
    : "border-slate-600/80 bg-[#0a1019]/92 text-slate-200 shadow-[inset_0_1px_0_rgba(255,255,255,0.06)]";

  const statusTextClass = ready && !disabled
    ? isCyan
      ? "text-sky-200"
      : "text-amber-200"
    : "text-slate-300";

  return (
    <div className="flex flex-col items-center gap-1">
      <button
        type="button"
        data-testid={testId}
        aria-label={ariaLabel}
        disabled={disabled}
        onPointerDown={(e) => {
          if (disabled) return;
          e.preventDefault();
          onTrigger();
        }}
        onClick={(e) => {
          // Handle keyboard Enter/Space activations cleanly without double-firing on mouse pointer
          if (!disabled && e.detail === 0) {
            onTrigger();
          }
        }}
        className={`relative flex h-16 w-16 md:h-20 md:w-20 touch-none select-none flex-col items-center justify-center rounded-full border bg-[#060913]/92 transition-transform ${
          reducedMotion ? "" : "active:scale-95"
        } disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-300 ${borderClasses}`}
      >
        <svg
          aria-hidden="true"
          viewBox="0 0 64 64"
          className="pointer-events-none absolute inset-0 h-full w-full -rotate-90"
        >
          <circle
            cx="32"
            cy="32"
            r={radius}
            fill="none"
            stroke="rgba(148, 163, 184, 0.18)"
            strokeWidth="4"
          />
          <circle
            cx="32"
            cy="32"
            r={radius}
            fill="none"
            stroke={ringStroke}
            strokeWidth="4"
            strokeLinecap="round"
            strokeDasharray={circumference}
            strokeDashoffset={dashOffset}
          />
        </svg>

        <span className="relative z-10 text-[11px] md:text-xs font-black tracking-wider text-white">
          {label}
        </span>
        <span
          className={`relative z-10 text-[10px] md:text-[11px] font-extrabold tabular-nums ${statusTextClass}`}
        >
          {ready ? "READY" : `${remainingSec}s`}
        </span>
      </button>

      <span className="hidden md:inline-block rounded-md border border-slate-700/80 bg-[#060913]/85 px-1.5 py-0.5 text-[10px] font-bold tracking-wider text-slate-200">
        {keyHint}
      </span>
    </div>
  );
}

interface CombatControlsProps {
  disabled: boolean;
  dashCooldownTicks: number;
  shoveCooldownTicks: number;
  reducedMotion?: boolean;
  onDash: () => void;
  onShove: () => void;
}

export function CombatControls({
  disabled,
  dashCooldownTicks,
  shoveCooldownTicks,
  reducedMotion = false,
  onDash,
  onShove
}: CombatControlsProps) {
  return (
    <div
      data-testid="hud-cooldowns"
      aria-label="Combat Controls"
      className="pointer-events-auto fixed bottom-2 right-2 sm:bottom-4 sm:right-4 z-30 flex items-end gap-3 pb-[env(safe-area-inset-bottom)] pr-[env(safe-area-inset-right)]"
    >
      <CircularAbilityButton
        testId="touch-dash-btn"
        label="DASH"
        ariaLabel="Dash"
        keyHint="SPACE"
        cooldownTicks={dashCooldownTicks}
        maxCooldownTicks={DEFAULT_GAME_CONFIG.dashCooldownTicks}
        disabled={disabled}
        accent="cyan"
        reducedMotion={reducedMotion}
        onTrigger={onDash}
      />
      <CircularAbilityButton
        testId="touch-shove-btn"
        label="SHOVE"
        ariaLabel="Shove"
        keyHint="E · CLICK"
        cooldownTicks={shoveCooldownTicks}
        maxCooldownTicks={DEFAULT_GAME_CONFIG.shoveCooldownTicks}
        disabled={disabled}
        accent="amber"
        reducedMotion={reducedMotion}
        onTrigger={onShove}
      />
    </div>
  );
}
