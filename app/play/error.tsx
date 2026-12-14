"use client";

import { useEffect } from "react";
import Link from "next/link";

// A crash inside the game shows this (not the site-wide page). The game lives
// on the server, so a reload always puts the player back exactly where they were.
export default function PlayError({ error }: { error: Error & { digest?: string } }) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <div className="fixed inset-0 z-[80] flex flex-col items-center justify-center text-center px-6 text-white" style={{ background: "#0B1210" }}>
      <p className="text-xs uppercase tracking-[0.3em]" style={{ color: "#FF6016" }}>Static on the line</p>
      <h1 className="mt-3 text-3xl font-bold">Something glitched.</h1>
      <p className="mt-3 text-sm max-w-xs" style={{ color: "rgba(255,255,255,0.55)" }}>
        Your game is saved. Reload and you&apos;ll be right where you were.
      </p>
      <button onClick={() => window.location.reload()} className="mt-8 w-full max-w-xs py-4 rounded-2xl font-semibold" style={{ background: "#FF6016" }}>
        Reload
      </button>
      <Link href="/play" className="mt-4 text-sm" style={{ color: "rgba(255,255,255,0.4)" }}>All your squads</Link>
    </div>
  );
}
