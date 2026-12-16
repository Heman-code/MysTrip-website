"use client";
// A small "Win a free Udaipur trip" invite pill, for the top of the hero.

import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { trackEvent } from "@/lib/analytics";
import { useContestLive } from "./useContestLive";

export default function ContestChip({ place }: { place: string }) {
  const live = useContestLive();
  if (!live) return null;
  return (
    <Link href="/play" onClick={() => trackEvent("contest_cta_click", { place, cta: "chip" })}
      className="group inline-flex items-center gap-2 pl-2 pr-3.5 py-1.5 rounded-full text-xs sm:text-sm font-semibold text-white backdrop-blur-sm transition-all hover:scale-[1.02]"
      style={{ background: "rgba(8,13,15,0.6)", border: "1px solid rgba(255,96,22,0.45)", boxShadow: "0 0 24px rgba(255,96,22,0.18)" }}>
      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider" style={{ background: "#FF6016" }}>Contest</span>
      <span>Win a free Udaipur trip · 10 min game</span>
      <ArrowRight size={14} className="text-[#FF6016] group-hover:translate-x-0.5 transition-transform" />
    </Link>
  );
}
