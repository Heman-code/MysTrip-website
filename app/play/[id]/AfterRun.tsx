"use client";
// After your own run: your end screen, who in the squad has finished, a
// WhatsApp nudge for the ones who haven't, and the hand-off to the Council
// (Council.tsx and Reveal.tsx take it from there), plus your finisher coupon.

import { useEffect } from "react";
import Link from "next/link";
import { Check, Flame, Hourglass, MessageCircle, Skull } from "lucide-react";
import { playApi, type SquadView, type TurnView } from "@/lib/game/client/api";
import { Btn, C, CouponCard, Notice } from "../ui";

export default function AfterRun({ squad, view, onSquad, onFire }: {
  squad: SquadView;
  view: TurnView;
  onSquad: (s: SquadView) => void;
  /** Go on to the Council or the reveal. */
  onFire: () => void;
}) {
  const waitingFor = squad.members.filter((m) => !m.finished);

  // Keep the squad fresh while waiting for the others (paused when the tab is hidden).
  useEffect(() => {
    if (squad.status !== "playing") return;
    const tick = () => { if (document.visibilityState === "visible") playApi.squad(squad.id).then(onSquad, () => {}); };
    const t = setInterval(tick, 15_000);
    document.addEventListener("visibilitychange", tick);
    return () => { clearInterval(t); document.removeEventListener("visibilitychange", tick); };
  }, [squad.id, squad.status, onSquad]);

  function nudge() {
    const names = waitingFor.map((m) => m.name.split(" ")[0]).join(", ");
    const text = `${names}: the rest of us made it to sunrise (well, some of us). The Campfire Council can't start until you finish Last Trip Standing. ${window.location.origin}/play/${squad.id}`;
    window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, "_blank", "noopener");
  }

  if (view.kind === "EXPIRED" || squad.status === "expired") {
    return <Center><Notice>This squad never started before the deadline, so it expired.</Notice><Back /></Center>;
  }

  const fin = view.kind === "FINISHED" ? view : null;
  return (
    <div className="flex-1 flex flex-col pt-4">
      {fin && (
        <>
          {fin.prelude && <p className="text-lg leading-relaxed" style={{ color: C.dim }}>{fin.prelude}</p>}
          <div className={fin.prelude ? "mt-6" : ""}>
            {fin.alive
              ? <p className="text-xs uppercase tracking-[0.3em]" style={{ color: "#4ade80" }}>You made it to sunrise</p>
              : <p className="text-xs uppercase tracking-[0.3em] flex items-center gap-2" style={{ color: C.blood }}><Skull size={14} /> Ghost</p>}
            <p className="mt-3 text-xl leading-relaxed">{fin.endScreen}</p>
            <CouponCard coupon={squad.myCoupon} />
          </div>
        </>
      )}

      {squad.status === "council" || squad.status === "revealed" ? (
        <div className="mt-10 p-5 rounded-2xl" style={{ background: "rgba(255,96,22,0.08)", border: "1px solid rgba(255,96,22,0.3)" }}>
          <Flame size={22} style={{ color: C.sunset }} />
          <h2 className="mt-3 text-2xl font-bold">{squad.status === "council" ? "The Campfire is lit" : "The Council has spoken"}</h2>
          <p className="mt-2 text-sm" style={{ color: C.dim }}>
            {squad.status === "council" ? "Everyone has finished. Time to decide who you trust." : "Your squad's fate is ready."}
          </p>
          <div className="mt-5"><Btn onClick={onFire}>{squad.status === "council" ? "Go to the Campfire" : "See your fate"}</Btn></div>
        </div>
      ) : (
        <>
          <h2 className="mt-10 mb-3 text-xs font-semibold uppercase tracking-widest" style={{ color: C.dim }}>{squad.name}</h2>
          <ul className="space-y-2">
            {squad.members.map((m) => (
              <li key={m.memberId} className="flex items-center gap-3 px-4 py-3 rounded-xl" style={{ background: C.panel, border: `1px solid ${C.line}` }}>
                <span className="flex-1 truncate">{m.name}{m.isMe && <span style={{ color: C.faint }}> (you)</span>}</span>
                {m.finished
                  ? <span className="flex items-center gap-1 text-xs" style={{ color: "#4ade80" }}><Check size={14} /> Finished</span>
                  : <span className="flex items-center gap-1 text-xs" style={{ color: C.faint }}><Hourglass size={13} /> {m.started ? "Playing" : "Not started"}</span>}
              </li>
            ))}
          </ul>
          {waitingFor.length > 0 && (
            <>
              <p className="mt-4 text-sm" style={{ color: C.dim }}>
                The Campfire Council opens when everyone has finished. Unfinished players at 31 Dec, 11:59 PM don&apos;t make it.
              </p>
              <div className="mt-auto pt-8">
                <Btn variant="ghost" onClick={nudge} className="flex items-center justify-center gap-2"><MessageCircle size={17} /> Chase them on WhatsApp</Btn>
              </div>
            </>
          )}
        </>
      )}
      <div className={waitingFor.length > 0 && squad.status === "playing" ? "pt-3" : "mt-auto pt-8"}><Back /></div>
    </div>
  );
}

function Center({ children }: { children: React.ReactNode }) {
  return <div className="flex-1 flex flex-col justify-center gap-4">{children}</div>;
}

function Back() {
  return <Link href="/play" className="block text-center text-sm py-3" style={{ color: C.faint }}>All your squads</Link>;
}
