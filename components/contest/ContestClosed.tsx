"use client";
import { useContestLive } from "./useContestLive";

/** Shown on /contest after the play window closes, in place of the invite. */
export default function ContestClosed() {
  const live = useContestLive();
  if (live) return null;
  return (
    <section className="pt-32 pb-12 px-4 text-center" style={{ background: "#0B1210" }}>
      <h1 className="text-4xl font-bold text-white" style={{ fontFamily: "'Clash Display', sans-serif" }}>Last Trip Standing has closed.</h1>
      <p className="mt-3 text-white/60">Thanks for playing. Winners are drawn live on Instagram (@mystrip.in) on 1 January.</p>
    </section>
  );
}
