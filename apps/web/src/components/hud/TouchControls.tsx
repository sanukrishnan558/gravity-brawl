"use client";

import { useEffect, useRef, useState } from "react";

interface TouchControlsProps {
  disabled?: boolean;
  onMoveVector: (move: { x: number; y: number }) => void;
}

export function TouchControls({
  disabled = false,
  onMoveVector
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

  const maxRadius = 32;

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
      aria-label="Virtual Touch Joystick"
      className="pointer-events-none fixed bottom-2 left-2 sm:bottom-4 sm:left-4 z-30 pb-[env(safe-area-inset-bottom)] pl-[env(safe-area-inset-left)]"
    >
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
        className="pointer-events-auto relative flex h-24 w-24 touch-none select-none items-center justify-center rounded-full border border-slate-500/70 bg-[#0a1019]/92 shadow-[inset_0_1px_0_rgba(255,255,255,0.1),0_8px_22px_rgba(2,6,23,0.75)]"
      >
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-3 rounded-full border border-slate-600/60"
        />
        <div
          aria-hidden="true"
          style={{ transform: `translate(${knobOffset.x}px, ${knobOffset.y}px)` }}
          className="h-10 w-10 rounded-full border-2 border-slate-200 bg-sky-500/90 shadow-lg"
        />
      </div>
    </div>
  );
}
