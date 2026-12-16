"use client";
// The contest invite on the homepage (and the top of /contest): the moonlit
// Udaipur scene from the game, the offer in one line, three reasons it's
// easy, and the curiosity line. Hides itself once the contest has closed.

import Link from "next/link";
import { ArrowRight, Ticket, Timer, Users } from "lucide-react";
import { Scene } from "@/app/play/scene/Scene";
import { trackEvent } from "@/lib/analytics";
import { daysLeftLabel, useContestLive, useDaysLeft } from "./useContestLive";

export const CONTEST_HOOKS = [
  { icon: Timer, title: "10 minutes", body: "Seven chapters, on your phone" },
  { icon: Users, title: "Bring your squad", body: "2 to 4 friends" },
  { icon: Ticket, title: "Free to play", body: "No booking needed" },
] as const;

export default function ContestSection({ place = "home", heading = "h2" }: { place?: string; heading?: "h1" | "h2" }) {
  const live = useContestLive();
  const days = useDaysLeft();
  if (!live) return null;
  const H = heading;

  return (
    <section id="contest" className="relative overflow-hidden text-white" style={{ background: "#03070A" }}>
      <Scene art="udaipur" phase="night" />
      <div className="relative z-10 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-16 pb-44 sm:pt-24 sm:pb-56">
        <div className="max-w-xl">
          <p className="inline-flex items-center gap-2 text-[11px] sm:text-xs font-bold uppercase tracking-[0.25em] px-3 py-1.5 rounded-full"
            style={{ background: "rgba(30,14,8,0.9)", color: "#FF6016", border: "1px solid rgba(255,96,22,0.3)" }}>
            <span className="w-1.5 h-1.5 rounded-full animate-pulse" style={{ background: "#FF6016" }} />
            New Year contest · {daysLeftLabel(days)}
          </p>
          <H className="mt-5 text-4xl sm:text-6xl font-bold leading-[1.02]" style={{ fontFamily: "'Clash Display', sans-serif", letterSpacing: "-0.02em", textShadow: "0 4px 30px rgba(0,0,0,.5)" }}>
            Win a free trip<br />to <span style={{ color: "#FF6016" }}>Udaipur</span>.
          </H>
          <p className="mt-4 text-base sm:text-lg leading-relaxed" style={{ color: "rgba(255,255,255,0.72)" }}>
            <b className="text-white">Last Trip Standing</b> is a zombie survival story you play with your friends.
            Get your squad through the night and you&apos;re in the draw.
          </p>
          <p className="mt-3 text-base italic" style={{ color: "rgba(255,255,255,0.5)" }}>Not everyone makes it to 2027.</p>

          <div className="mt-7 grid grid-cols-3 gap-2 sm:gap-3 max-w-md">
            {CONTEST_HOOKS.map(({ icon: Icon, title, body }) => (
              <div key={title} className="p-3 rounded-2xl" style={{ background: "rgba(8,13,15,0.66)", border: "1px solid rgba(255,255,255,0.1)" }}>
                <Icon size={17} style={{ color: "#FF6016" }} />
                <p className="mt-2 text-sm font-bold leading-tight">{title}</p>
                <p className="mt-0.5 text-[11px] leading-snug" style={{ color: "rgba(255,255,255,0.5)" }}>{body}</p>
              </div>
            ))}
          </div>

          <div className="mt-8 flex flex-wrap items-center gap-3">
            <Link href="/play" onClick={() => trackEvent("contest_cta_click", { place, cta: "play" })}
              className="group inline-flex items-center gap-2 px-7 py-4 rounded-full font-bold text-white transition-all hover:opacity-90 active:scale-95"
              style={{ background: "#FF6016", boxShadow: "0 10px 40px rgba(255,96,22,0.35)" }}>
              Play now, it&apos;s free <ArrowRight size={16} className="group-hover:translate-x-0.5 transition-transform" />
            </Link>
            {place !== "contest" && (
              <Link href="/contest" onClick={() => trackEvent("contest_cta_click", { place, cta: "how" })}
                className="inline-flex items-center px-6 py-4 rounded-full font-semibold text-white/80 hover:text-white transition-colors"
                style={{ border: "1px solid rgba(255,255,255,0.18)" }}>
                How it works
              </Link>
            )}
          </div>
          <p className="mt-4 text-xs" style={{ color: "rgba(255,255,255,0.4)" }}>Try the first scene without signing up. Prizes for MUJ students, drawn live on 1 January.</p>
        </div>
      </div>
    </section>
  );
}
