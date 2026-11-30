"use client";

import dynamic from "next/dynamic";
import type { PhaserArenaProps } from "./PhaserCanvasImpl";

const PhaserCanvasImpl = dynamic(() => import("./PhaserCanvasImpl"), {
  ssr: false,
  loading: () => (
    <div className="w-full h-full flex items-center justify-center bg-space-950 text-cyan-300 text-sm">
      Initializing Orbital Arena...
    </div>
  )
});

export function PhaserArena(props: PhaserArenaProps) {
  return <PhaserCanvasImpl {...props} />;
}
