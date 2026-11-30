import type { Metadata } from "next";
import type { ReactNode } from "react";
import "./globals.css";

export const metadata: Metadata = {
  title: "Gravity Brawl — 8-Player Arena Brawler",
  description: "Browser-based 8-player 2D multiplayer arena brawler with shifting gravity."
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body className="bg-space-950 text-slate-100 antialiased selection:bg-cyan-400 selection:text-space-950">
        {children}
      </body>
    </html>
  );
}
