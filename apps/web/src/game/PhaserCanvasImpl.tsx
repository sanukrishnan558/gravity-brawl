"use client";

import { useEffect, useRef } from "react";
import * as Phaser from "phaser";
import type { ActionInput, CombatEvent, RoomSnapshot } from "@gravity-brawl/shared";
import { ArenaScene } from "./ArenaScene";

export interface PhaserArenaProps {
  snapshot: RoomSnapshot | null;
  mySlotIndex: number;
  reducedMotion: boolean;
  lastCombatEvent: CombatEvent | null;
  touchMove?: { x: number; y: number };
  touchDashNonce?: number;
  touchShoveNonce?: number;
  onInputSample: (input: Omit<ActionInput, "seq">) => void;
  onFpsSample?: (fps: number) => void;
}

export default function PhaserCanvasImpl({
  snapshot,
  mySlotIndex,
  reducedMotion,
  lastCombatEvent,
  touchMove,
  touchDashNonce,
  touchShoveNonce,
  onInputSample,
  onFpsSample
}: PhaserArenaProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const sceneRef = useRef<ArenaScene | null>(null);
  const inputCbRef = useRef(onInputSample);
  const fpsCbRef = useRef(onFpsSample);

  inputCbRef.current = onInputSample;
  fpsCbRef.current = onFpsSample;

  useEffect(() => {
    const parent = containerRef.current;
    if (!parent) return;

    const scene = new ArenaScene();
    sceneRef.current = scene;

    const game = new Phaser.Game({
      type: Phaser.CANVAS,
      parent,
      width: 1144,
      height: 1144,
      backgroundColor: "#060913",
      scale: {
        mode: Phaser.Scale.FIT,
        autoCenter: Phaser.Scale.CENTER_BOTH
      },
      scene: [scene]
    });

    scene.setBridge({
      mySlotIndex,
      reducedMotion,
      onInputSample: (inp) => inputCbRef.current(inp),
      onFpsSample: (fps) => fpsCbRef.current?.(fps)
    });

    return () => {
      sceneRef.current = null;
      game.destroy(true);
    };
    // Mount once per arena session
  }, []);

  useEffect(() => {
    sceneRef.current?.setBridge({
      mySlotIndex,
      reducedMotion,
      onInputSample: (inp) => inputCbRef.current(inp),
      onFpsSample: (fps) => fpsCbRef.current?.(fps)
    });
  }, [mySlotIndex, reducedMotion]);

  useEffect(() => {
    if (snapshot) {
      sceneRef.current?.pushSnapshot(snapshot);
    }
  }, [snapshot]);

  useEffect(() => {
    if (lastCombatEvent) {
      sceneRef.current?.handleCombatEvent(lastCombatEvent);
    }
  }, [lastCombatEvent]);

  useEffect(() => {
    if (touchMove) {
      sceneRef.current?.setTouchMove(touchMove.x, touchMove.y);
    }
  }, [touchMove]);

  useEffect(() => {
    if (touchDashNonce && touchDashNonce > 0) {
      sceneRef.current?.triggerTouchDash();
    }
  }, [touchDashNonce]);

  useEffect(() => {
    if (touchShoveNonce && touchShoveNonce > 0) {
      sceneRef.current?.triggerTouchShove();
    }
  }, [touchShoveNonce]);

  return (
    <div
      ref={containerRef}
      data-testid="phaser-arena-container"
      className="w-full h-full flex items-center justify-center overflow-hidden"
    />
  );
}
