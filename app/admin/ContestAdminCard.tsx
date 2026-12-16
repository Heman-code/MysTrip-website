"use client";
// Last Trip Standing at the top of the admin Overview: live numbers and the
// way into the contest admin (/admin/game: squads, share claims, the draw).

import { useEffect, useState } from "react";
import { ArrowRight, Trophy } from "lucide-react";

interface Stats { players: number; finishers: number; squads: Record<string, number>; sharesPending: number }

export default function ContestAdminCard() {
  const [s, setS] = useState<Stats | null>(null);
  useEffect(() => {
    let live = true;
    fetch("/api/admin/game", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => live && setS(d))
      .catch(() => {});
    return () => { live = false; };
  }, []);
  const squads = s ? Object.values(s.squads).reduce((a, b) => a + b, 0) : null;
  const tiles: [string, number | null][] = [
    ["Players", s?.players ?? null],
    ["Squads", squads],
    ["Finished", s?.finishers ?? null],
    ["Share claims waiting", s?.sharesPending ?? null],
  ];
  return (
    <a href="/admin/game" className="group block rounded-2xl p-6 text-white transition-transform hover:-translate-y-0.5"
      style={{ background: "linear-gradient(135deg, #0B1210, #1a1410)", border: "1px solid rgba(255,96,22,0.35)" }}>
      <div className="flex items-start justify-between gap-4">
        <div>
          <p className="inline-flex items-center gap-2 text-[11px] font-bold uppercase tracking-[0.2em]" style={{ color: "#FF6016" }}>
            <span className="w-1.5 h-1.5 rounded-full animate-pulse" style={{ background: "#FF6016" }} /> Contest · live
          </p>
          <h2 className="mt-2 text-xl font-bold flex items-center gap-2" style={{ fontFamily: "'Clash Display', sans-serif" }}>
            <Trophy size={19} style={{ color: "#FF6016" }} /> Last Trip Standing
          </h2>
          <p className="text-sm text-white/50 mt-1">Squads, Instagram share claims, the 1 January draw and coupons.</p>
        </div>
        <span className="hidden sm:inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-sm font-bold flex-shrink-0" style={{ background: "#FF6016" }}>
          Open contest admin <ArrowRight size={15} className="group-hover:translate-x-0.5 transition-transform" />
        </span>
      </div>
      <div className="mt-5 grid grid-cols-2 sm:grid-cols-4 gap-3">
        {tiles.map(([label, n]) => (
          <div key={label} className="rounded-xl px-4 py-3" style={{ background: "rgba(255,255,255,0.05)" }}>
            <p className="text-2xl font-bold" style={{ fontFamily: "'Clash Display', sans-serif" }}>{n ?? "–"}</p>
            <p className="text-xs text-white/45">{label}</p>
          </div>
        ))}
      </div>
      <p className="sm:hidden mt-4 text-sm font-bold" style={{ color: "#FF6016" }}>Open contest admin →</p>
    </a>
  );
}
