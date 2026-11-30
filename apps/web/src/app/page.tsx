"use client";

export default function HomePage() {
  return (
    <main className="min-h-screen flex flex-col items-center justify-center p-4 bg-gradient-to-b from-space-950 via-space-900 to-space-950">
      <div className="max-w-xl w-full rounded-2xl border border-slate-700 bg-space-900/90 p-6 text-center shadow-2xl">
        <h1 className="text-3xl sm:text-4xl font-extrabold tracking-tight text-cyan-300">
          GRAVITY BRAWL
        </h1>
        <p className="mt-2 text-sm text-slate-200">
          8-Player Zero-G Orbital Arena — Initializing workspace shell.
        </p>
      </div>
    </main>
  );
}
