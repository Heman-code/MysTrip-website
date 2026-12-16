"use client";
// The Campfire Council: the same three clue cards for everyone, then a
// private, write-once vote (3–4) or the duo question. Everyone sees the same
// screen, the bitten player included, so it gives nothing away.

import { useCallback, useEffect, useState } from "react";
import { Flame, MessageCircle, Search } from "lucide-react";
import { playApi, ApiError, type CouncilView, type SquadView } from "@/lib/game/client/api";
import { buzz, play } from "@/lib/game/client/sound";
import { Btn, C, Notice, Spinner, Story } from "../ui";

export default function Council({ squad, onRevealed }: { squad: SquadView; onRevealed: () => void }) {
  const [view, setView] = useState<CouncilView | null>(null);
  const [error, setError] = useState("");
  const [shown, setShown] = useState(0); // how many clue cards are face up
  const [picked, setPicked] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(() => {
    playApi.council(squad.id).then(setView, (e) => {
      if (e instanceof ApiError && e.code === "not_now") onRevealed();
      else setError(e instanceof ApiError ? e.message : "Couldn't load the Council.");
    });
  }, [onRevealed, squad.id]);

  useEffect(() => { load(); }, [load]);

  // After voting: watch for the others (paused while the tab is hidden).
  const waiting = view?.myAnswer != null;
  useEffect(() => {
    if (!waiting) return;
    const tick = () => { if (document.visibilityState === "visible") load(); };
    const t = setInterval(tick, 10_000);
    document.addEventListener("visibilitychange", tick);
    return () => { clearInterval(t); document.removeEventListener("visibilitychange", tick); };
  }, [waiting, load]);

  async function cast() {
    if (!picked) return;
    setBusy(true);
    setError("");
    try {
      play("fire");
      buzz(60);
      const r = await playApi.vote(squad.id, picked);
      if (r.revealed) onRevealed();
      else setView(r.council);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "Couldn't send your vote.");
    } finally {
      setBusy(false);
    }
  }

  if (error) return <div className="flex-1 flex flex-col justify-center gap-4"><Notice tone="error">{error}</Notice><Btn variant="ghost" onClick={() => window.location.reload()}>Try again</Btn></div>;
  if (!view) return <div className="flex-1 flex items-center justify-center"><Spinner /></div>;

  // 1. The fire, then the cards one at a time.
  if (view.myAnswer == null && shown <= view.clues.length) {
    if (shown === 0) {
      return (
        <Story footer={<Btn onClick={() => { play("flip"); setShown(1); }}>Look at the clues</Btn>}>
          <Flame size={28} style={{ color: C.sunset }} />
          <p className="mt-3 text-xs uppercase tracking-[0.3em]" style={{ color: C.sunset }}>The Campfire Council</p>
          <p className="mt-4 text-xl leading-relaxed lts-rise" style={{ textShadow: "0 2px 18px rgba(0,0,0,.8)" }}>{view.opening}</p>
        </Story>
      );
    }
    return (
      <Story footer={
        <Btn onClick={() => { if (shown < view.clues.length) play("flip"); setShown(shown + 1); }}>{shown < view.clues.length ? "Next clue" : "Decide"}</Btn>
      }>
        <p className="text-xs uppercase tracking-[0.3em] flex items-center gap-2" style={{ color: C.dim }}><Search size={13} /> Clue {Math.min(shown, view.clues.length)} of {view.clues.length}</p>
        <div className="mt-5 space-y-3">
          {view.clues.slice(0, shown).map((c, i) => (
            <div key={i} className={`p-5 rounded-2xl text-lg leading-snug ${i === shown - 1 ? "lts-drop-in" : ""}`}
              style={{ background: "#F3EADB", color: "#2A2118", transform: `rotate(${[-1.2, 0.8, -0.5][i % 3]}deg)`, opacity: i === shown - 1 ? 1 : 0.55, boxShadow: "0 10px 30px rgba(0,0,0,.45), inset 0 0 40px rgba(120,80,30,.12)" }}>
              {c}
            </div>
          ))}
        </div>
      </Story>
    );
  }

  // 3. Voted: wait for the rest.
  if (view.myAnswer != null) {
    const mine = view.choices.find((c) => c.value === view.myAnswer)?.label ?? "";
    const left = view.total - view.answered;
    const nudge = () => {
      const text = `The Campfire is lit and ${left === 1 ? "one of us hasn't" : `${left} of us haven't`} decided yet. Last Trip Standing: ${window.location.origin}/play/${squad.id}`;
      window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, "_blank", "noopener");
    };
    return (
      <Story footer={left > 0 ? <Btn variant="ghost" onClick={nudge} className="flex items-center justify-center gap-2"><MessageCircle size={17} /> Hurry them on WhatsApp</Btn> : null}>
        <Flame size={28} style={{ color: C.sunset }} />
        <p className="mt-4 text-xs uppercase tracking-[0.3em]" style={{ color: C.dim }}>Your answer is in</p>
        <p className="mt-2 text-2xl font-bold">{view.mode === "DUO" ? mine : view.myAnswer === "TRUST" ? "You trusted everyone." : `You chose to leave ${mine}.`}</p>
        <p className="mt-6 text-sm" style={{ color: C.dim }}>
          {view.answered} of {view.total} have decided. The fate is revealed when everyone has, or at {closesText(view.closesAt)} at the latest.
          Nobody sees anyone else&apos;s vote.
        </p>
      </Story>
    );
  }

  // 2. Decide (write-once, so confirm first).
  const label = view.choices.find((c) => c.value === picked)?.label;
  return (
    <div className="flex-1 flex flex-col pt-4">
      <p className="text-xs uppercase tracking-[0.3em]" style={{ color: C.sunset }}>The Campfire Council</p>
      <h2 className="mt-3 text-2xl font-bold leading-snug">{view.prompt}</h2>
      <details className="mt-4 text-sm" style={{ color: C.dim }}>
        <summary className="cursor-pointer">The clues</summary>
        <ul className="mt-2 space-y-1.5 list-disc pl-5">{view.clues.map((c, i) => <li key={i}>{c}</li>)}</ul>
      </details>
      <div className="mt-6 grid gap-2.5">
        {view.choices.map((c) => (
          <button key={c.value} onClick={() => { play("tap"); setPicked(c.value); }}
            className="w-full text-left px-4 py-4 rounded-2xl text-[15px] transition active:scale-[0.98]"
            style={{ background: picked === c.value ? "rgba(255,96,22,0.18)" : C.panel, border: `1.5px solid ${picked === c.value ? C.sunset : C.line}` }}>
            {c.label}
          </button>
        ))}
      </div>
      <div className="mt-auto pt-8 space-y-2">
        <p className="text-center text-xs h-4" style={{ color: C.faint }}>{picked ? "You can't change this once it's sent." : "Only you see your choice."}</p>
        <Btn onClick={cast} disabled={!picked || busy}>
          {busy ? "Sending…" : !picked ? "Choose" : view.mode === "DUO" ? `${label}, final answer` : picked === "TRUST" ? "Trust everyone, final answer" : `Leave ${label} behind`}
        </Btn>
      </div>
    </div>
  );
}

function closesText(ms: number) {
  return new Date(ms).toLocaleString("en-IN", { weekday: "short", hour: "numeric", minute: "2-digit", timeZone: "Asia/Kolkata" });
}
