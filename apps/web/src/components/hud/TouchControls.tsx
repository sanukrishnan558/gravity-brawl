"use client";

import { useEffect, useRef, useState } from "react";

interface TouchControlsProps {
  disabled?: boolean;
  dashReady: boolean;
  shoveReady: boolean;
  onMoveVector: (move: { x: number; y: number }) => void;
  onDash: () => void;
  onShove: () => void;
}

export function TouchControls({
  disabled = false,
  dashReady,
  shoveReady,
  onMoveVector,
  onDash,
  onShove
}: TouchControlsProps) {
  const [knobOffset, setKnobOffset] = useState({ x: 0, y: 0 });
  const [showOnViewport, setShowOnViewport] = useState(false);
  const activePointerId = useRef<number | null>(null);
  const padRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const evaluateVisibility = () => {
      const narrow = window.innerWidth < 768;
      const coarse =
        typeof window.matchMedia === "function" && window.matchMedia("(pointer: coarse)").matches;
      const touchCapable = "ontouchstart" in window || navigator.maxTouchPoints > 0;
      setShowOnViewport(narrow || coarse || touchCapable);
    };
    evaluateVisibility();
    window.addEventListener("resize", evaluateVisibility);
    return () => window.removeEventListener("resize", evaluateVisibility);
  }, []);

  if (!showOnViewport || disabled) {
    return null;
  }

  const maxRadius = 38;

  const updateStickFromPointer = (clientX: number, clientY: number) => {
    const pad = padRef.current;
    if (!pad) return;
    const rect = pad.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const dx = clientX - cx;
    const dy = clientY - cy;
    const dist = Math.hypot(dx, dy);
    const clampedDist = Math.min(dist, maxRadius);
    const nx = dist > 2 ? (dx / dist) * (clampedDist / maxRadius) : 0;
    const ny = dist > 2 ? (dy / dist) * (clampedDist / maxRadius) : 0;
    setKnobOffset({
      x: Math.round(nx * maxRadius),
      y: Math.round(ny * maxRadius)
    });
    onMoveVector({ x: Number(nx.toFixed(3)), y: Number(ny.toFixed(3)) });
  };

  const resetStick = () => {
    activePointerId.current = null;
    setKnobOffset({ x: 0, y: 0 });
    onMoveVector({ x: 0, y: 0 });
  };

  return (
    <div
      data-testid="touch-controls"
      aria-label="Touch Controls"
      className="pointer-events-none fixed inset-x-0 bottom-2 z-30 flex items-end justify-between px-4 pb-1"
    >
      {/* Left Virtual Movement Stick */}
      <div
        ref={padRef}
        role="application"
        aria-label="Virtual Movement Joystick"
        data-testid="touch-joystick"
        onPointerDown={(e) => {
          activePointerId.current = e.pointerId;
          e.currentTarget.setPointerCapture(e.pointerId);
          updateStickFromPointer(e.clientX, e.clientY);
        }}
        onPointerMove={(e) => {
          if (activePointerId.current === e.pointerId) {
            updateStickFromPointer(e.clientX, e.clientY);
          }
        }}
        onPointerUp={(e) => {
          if (activePointerId.current === e.pointerId) {
            resetStick();
          }
        }}
        onPointerCancel={resetStick}
        className="pointer-events-auto relative flex h-28 w-28 touch-none select-none items-center justify-center rounded-full border-2 border-cyan-400/70 bg-space-950/80 shadow-xl"
      >
        <div
          aria-hidden="true"
          style={{ transform: `translate(${knobOffset.x}px, ${knobOffset.y}px)` }}
          className="h-11 w-11 rounded-full border-2 border-white bg-cyan-400/90 shadow-lg"
        />
      </div>

      {/* Right Action Buttons (Dash + Shove) */}
      <div className="pointer-events-auto flex items-center gap-3">
        <button
          type="button"
          data-testid="touch-dash-btn"
          aria-label="Dash"
          onPointerDown={(e) => {
            e.preventDefault();
            onDash();
          }}
          onClick={onDash}
          className={`flex h-16 w-16 touch-none select-none flex-col items-center justify-center rounded-full border-2 text-xs font-black shadow-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-300 ${
            dashReady
              ? "border-cyan-300 bg-cyan-500 text-space-950"
              : "border-slate-500 bg-space-900/90 text-slate-200"
          }`}
        >
          <span>DASH</span>
          <span className="text-[10px] font-bold">{dashReady ? "RDY" : "WAIT"}</span>
        </button>

        <button
          type="button"
          data-testid="touch-shove-btn"
          aria-label="Shove"
          onPointerDown={(e) => {
            e.preventDefault();
            onShove();
          }}
          onClick={onShove}
          className={`flex h-16 w-16 touch-none select-none flex-col items-center justify-center rounded-full border-2 text-xs font-black shadow-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-200 ${
            shoveReady
              ? "border-amber-200 bg-amber-400 text-space-950"
              : "border-slate-500 bg-space-900/90 text-slate-200"
          }`}
        >
          <span>SHOVE</span>
          <span className="text-[10px] font-bold">{shoveReady ? "RDY" : "WAIT"}</span>
        </button>
      </div>
    </div>
  );
}
