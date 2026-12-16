"use client";
// One player's run. One request per step: GET turn once on load, then
// start (after each chapter's intro) and answer. Everything is stored on the
// server, so a refresh at any moment lands back on the same screen: an intro
// replays (no clock yet), a question resumes with the time it had left.

import { useCallback, useEffect, useRef, useState } from "react";
import { Skull } from "lucide-react";
import { playApi, ApiError, type AnswerView, type TurnView } from "@/lib/game/client/api";
import { buzz, play } from "@/lib/game/client/sound";
import { Btn, C, Notice, PhoneNotice, Spinner, Story, StoryText, chooseSound, useSceneMood, useSoundPref } from "../ui";
import { UNKNOWN_NUMBER_MESSAGE } from "@/lib/game/content/story";
import type { Phase } from "../scene/Scene";
import ProfileForm from "../profile/ProfileForm";

type Q = Extract<TurnView, { kind: "QUESTION" }>;
type Intro = Extract<TurnView, { kind: "INTRO" }>;
type Bite = Extract<TurnView, { kind: "BITE" }>;

/** Must match RULES.timerGraceMs on the server: the client's countdown ends this much earlier. */
const GRACE_MS = 4000;
const TITLE_MS = 2600;
const SMS_MS = 3800;
/** The night moving on, shown on each title card (Chapter 1's title is its time). */
const CLOCK: Record<number, string> = { 2: "2:16 AM", 3: "2:41 AM", 4: "3:18 AM", 5: "4:12 AM", 6: "4:40 AM", 7: "6:04 AM" };

type Stage =
  | { s: "loading" }
  | { s: "opening"; intro: Intro; i: number }
  | { s: "sms"; intro: Intro }
  | { s: "title"; intro: Intro }
  | { s: "cold"; intro: Intro }
  | { s: "question"; q: Q; start: number }
  | { s: "result"; r: AnswerView; hearts: number }
  | { s: "bite"; b: Bite }
  | { s: "end"; view: TurnView };

export default function Game({ squadId, onHearts, onEnd }: {
  squadId: string;
  onHearts: (n: number) => void;
  /** FINISHED / COUNCIL / REVEALED / EXPIRED / WAITING: handed back to the squad page. */
  onEnd: (view: TurnView) => void;
}) {
  const [stage, setStage] = useState<Stage>({ s: "loading" });
  const [error, setError] = useState("");
  const [chapter, setChapter] = useState(1);
  // Details are asked for here, the first time they're needed: just before Chapter 1.
  const [needDetails, setNeedDetails] = useState<number | null>(null);
  // Checked as the night begins (before Chapter 1's title), so the form comes
  // right after the opening, not in the middle of the chapter.
  const [details, setDetails] = useState<"unknown" | "ok" | "missing">("unknown");
  const atChapterOne = stage.s === "title" && stage.intro.chapter === 1;
  useEffect(() => {
    if (!atChapterOne || details !== "unknown") return;
    let live = true;
    fetch("/api/play/profile", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((p) => live && setDetails(p && (!p.fullName || !p.whatsapp) ? "missing" : "ok"))
      .catch(() => live && setDetails("ok")); // the server still checks when the chapter starts
    return () => { live = false; };
  }, [atChapterOne, details]);

  const show = useCallback((v: TurnView) => {
    setError("");
    if ("hearts" in v) onHearts(v.hearts);
    if ("chapter" in v) setChapter(v.chapter);
    switch (v.kind) {
      case "INTRO": {
        // A refresh in the same tab doesn't replay the opening screens.
        const seen = sessionStorage.getItem(`lts:opened:${squadId}`) === "1";
        // After Chapter 4 the unknown number texts again (Bible: Director's cut), once per run.
        const sms = v.chapter === 5 && sessionStorage.getItem(`lts:sms:${squadId}`) !== "1";
        setStage(v.opening?.length && !seen ? { s: "opening", intro: v, i: 0 } : sms ? { s: "sms", intro: v } : { s: "title", intro: v });
        break;
      }
      case "QUESTION": {
        const total = v.preludeMs + v.question.readMs + v.question.timerMs + GRACE_MS;
        const elapsed = Math.max(0, total - v.remainingMs);
        setStage({ s: "question", q: v, start: performance.now() - elapsed });
        break;
      }
      case "BITE": play(v.sound); setStage({ s: "bite", b: v }); break;
      default: onEnd(v); setStage({ s: "end", view: v });
    }
  }, [onEnd, onHearts, squadId]);

  // Network trouble is retried inside playApi; what reaches here is a real answer from the server.
  const fail = useCallback((e: unknown) => {
    if (e instanceof ApiError && (e.code === "conflict" || e.code === "wrong_question" || e.code === "not_now")) {
      // The server knows best: reload where we really are.
      playApi.turn(squadId).then(show, (e2) => setError(e2 instanceof ApiError ? e2.message : "Couldn't load the game."));
      return;
    }
    setError(e instanceof ApiError ? e.message : "Couldn't reach MysTrip.");
  }, [show, squadId]);

  useEffect(() => {
    let live = true;
    playApi.turn(squadId).then((v) => live && show(v), (e) => live && setError(e instanceof ApiError ? e.message : "Couldn't load the game."));
    return () => { live = false; };
  }, [show, squadId]);

  const start = useCallback(async (chapter: number) => {
    setStage({ s: "loading" });
    try { show(await playApi.start(squadId, chapter)); } catch (e) {
      if (e instanceof ApiError && e.code === "profile_required") { setNeedDetails(chapter); return; }
      fail(e);
    }
  }, [fail, show, squadId]);

  const answer = useCallback(async (q: Q, choice: "A" | "B" | "C" | "D" | "TIMEOUT") => {
    try {
      const r = await playApi.answer(squadId, q.question.id, choice);
      reactTo(r);
      setStage({ s: "result", r, hearts: r.hearts });
      onHearts(r.hearts);
    } catch (e) { fail(e); }
  }, [fail, onHearts, squadId]);

  const bite = useCallback(async (choice: "CONFESSED" | "HIDDEN") => {
    setStage({ s: "loading" });
    try {
      const r = await playApi.bite(squadId, choice);
      setStage({ s: "result", r, hearts: r.hearts });
    } catch (e) { fail(e); }
  }, [fail, squadId]);

  const next = useCallback((r: AnswerView) => {
    if (r.next) show(r.next);
    else { setStage({ s: "loading" }); playApi.turn(squadId).then(show, (e) => fail(e)); }
  }, [fail, show, squadId]);

  // The backdrop follows the story: the hour, focus while the clock runs, black on a death.
  const fatal = stage.s === "result" && (stage.r.outcome === "FATAL" || stage.r.died);
  const phase: Phase = stage.s === "opening" ? "night" : stage.s === "bite" ? 6 : stage.s === "sms" ? 5 : (chapter as Phase);
  useSceneMood({ phase, focus: stage.s === "question" || stage.s === "bite", black: fatal });

  if (atChapterOne && details !== "ok") {
    return details === "missing"
      ? <ProfileForm embedded onSaved={() => setDetails("ok")} />
      : <div className="flex-1 flex items-center justify-center"><Spinner /></div>;
  }

  if (needDetails != null) {
    return <ProfileForm embedded onSaved={() => { const c = needDetails; setNeedDetails(null); void start(c); }} />;
  }

  if (error) {
    return (
      <div className="flex-1 flex flex-col justify-center gap-4">
        <Notice tone="error">{error}</Notice>
        <Btn variant="ghost" onClick={() => window.location.reload()}>Try again</Btn>
      </div>
    );
  }

  switch (stage.s) {
    case "loading":
    case "end":
      return <div className="flex-1 flex items-center justify-center"><Spinner /></div>;
    case "opening":
      return <Opening stage={stage} onNext={() => {
        if (stage.i + 1 < stage.intro.opening!.length) { setStage({ ...stage, i: stage.i + 1 }); return; }
        sessionStorage.setItem(`lts:opened:${squadId}`, "1");
        setStage({ s: "title", intro: stage.intro });
      }} />;
    case "sms":
      return <Sms onDone={() => { sessionStorage.setItem(`lts:sms:${squadId}`, "1"); setStage({ s: "title", intro: stage.intro }); }} />;
    case "title":
      return <TitleCard intro={stage.intro} onDone={() => setStage({ s: "cold", intro: stage.intro })} />;
    case "cold":
      return <ColdOpen intro={stage.intro} onGo={() => start(stage.intro.chapter)} />;
    case "question":
      return <Question key={stage.q.question.id} q={stage.q} start={stage.start} onAnswer={(c) => answer(stage.q, c)} />;
    case "result":
      return <Result r={stage.r} onNext={() => next(stage.r)} />;
    case "bite":
      return <BiteScene b={stage.b} onChoose={bite} />;
  }
}

function reactTo(r: AnswerView) {
  if (r.outcome === "FATAL") { play("fatal"); buzz(450); }
  else if (r.outcome === "HIT") { play("hit"); buzz([90, 50, 90]); }
  else play("safe");
}

// ── Screens ───────────────────────────────────────────────────────────────

function SoundChoice() {
  const pref = useSoundPref();
  if (pref != null) return null;
  return (
    <div className="grid grid-cols-2 gap-2">
      <Btn onClick={() => chooseSound(true)}>Play with sound</Btn>
      <Btn variant="ghost" onClick={() => chooseSound(false)}>Silent</Btn>
    </div>
  );
}

function Opening({ stage, onNext }: { stage: Extract<Stage, { s: "opening" }>; onNext: () => void }) {
  const screens = stage.intro.opening!;
  const pref = useSoundPref();
  return (
    <Story footer={<>
      <div className="flex gap-1.5 mb-4">
        {screens.map((_, k) => <span key={k} className="h-1 flex-1 rounded-full" style={{ background: k <= stage.i ? C.sunset : C.line }} />)}
      </div>
      {stage.i === 0 && pref == null ? <SoundChoice /> : (
        <Btn variant={stage.i + 1 < screens.length ? "ghost" : "primary"} onClick={() => { play("tap"); onNext(); }}>
          {stage.i + 1 < screens.length ? "Next" : "Start Chapter 1"}
        </Btn>
      )}
    </>}>
      <StoryText key={stage.i} text={screens[stage.i]} />
    </Story>
  );
}

function Sms({ onDone }: { onDone: () => void }) {
  useEffect(() => {
    play("notify");
    buzz([70, 60, 70]);
    const t = setTimeout(onDone, SMS_MS);
    return () => clearTimeout(t);
  }, [onDone]);
  return (
    <button className="flex-1 flex flex-col justify-center text-left" onClick={onDone}>
      <p className="text-sm mb-4 lts-rise" style={{ color: C.dim }}>Your phone buzzes again.</p>
      <PhoneNotice text={UNKNOWN_NUMBER_MESSAGE} />
      <p className="mt-6 text-sm lts-rise" style={{ color: C.faint, animationDelay: "1.4s" }}>It means nothing. Or everything.</p>
    </button>
  );
}

function TitleCard({ intro, onDone }: { intro: Intro; onDone: () => void }) {
  useEffect(() => {
    play("boom");
    const cue = setTimeout(() => play(intro.sound), 350);
    const t = setTimeout(onDone, TITLE_MS);
    return () => { clearTimeout(t); clearTimeout(cue); };
  }, [intro, onDone]);
  return (
    <button className="flex-1 flex flex-col items-center justify-center text-center" onClick={onDone}>
      <p className="text-xs uppercase tracking-[0.4em] lts-rise" style={{ color: C.sunset }}>Chapter {intro.chapter}</p>
      <h2 className="mt-4 text-5xl font-bold lts-title" style={{ textShadow: "0 4px 30px rgba(0,0,0,.6)" }}>{intro.chapterTitle}</h2>
      {CLOCK[intro.chapter] && <p className="mt-4 text-sm tabular-nums tracking-widest lts-rise" style={{ color: C.dim, animationDelay: ".6s" }}>{CLOCK[intro.chapter]}</p>}
    </button>
  );
}

function ColdOpen({ intro, onGo }: { intro: Intro; onGo: () => void }) {
  const [ready, setReady] = useState(false);
  const pref = useSoundPref();
  useEffect(() => {
    const t = setTimeout(() => setReady(true), 1500);
    return () => clearTimeout(t);
  }, []);
  return (
    <Story footer={pref == null ? <SoundChoice /> : (
      <div style={{ opacity: ready ? 1 : 0, transition: "opacity .4s" }}>
        <Btn onClick={onGo} disabled={!ready}>I&apos;m ready</Btn>
        <p className="mt-3 text-center text-xs" style={{ color: C.faint }}>You&apos;ll have 15 seconds to choose.</p>
      </div>
    )}>
      <p className="text-xs uppercase tracking-[0.3em]" style={{ color: C.dim }}>Chapter {intro.chapter} · {intro.chapterTitle}</p>
      <p className="mt-5 text-xl leading-relaxed lts-rise" style={{ textShadow: "0 2px 18px rgba(0,0,0,.7)" }}>{intro.coldOpen}</p>
    </Story>
  );
}

function Question({ q, start, onAnswer }: { q: Q; start: number; onAnswer: (c: "A" | "B" | "C" | "D" | "TIMEOUT") => void }) {
  const [now, setNow] = useState(() => performance.now());
  const [chosen, setChosen] = useState<number | null>(null);
  const sent = useRef(false);
  const lastTick = useRef(-1);
  const { preludeMs } = q;
  const { readMs, timerMs } = q.question;

  const e = now - start;
  const phase = e < preludeMs ? "prelude" : e < preludeMs + readMs ? "read" : "choose";
  const left = Math.max(0, timerMs - (e - preludeMs - readMs));

  useEffect(() => {
    // 10 updates a second is smooth enough for the bar and easy on low-end phones.
    // Once you've picked, the clock on screen stops (the answer is on its way).
    if (chosen != null) return;
    const t = setInterval(() => setNow(performance.now()), 100);
    return () => clearInterval(t);
  }, [chosen]);

  useEffect(() => {
    if (phase !== "choose" || sent.current) return;
    const secs = Math.ceil(left / 1000);
    // Last 5 seconds: a heartbeat each second and a short buzz (Bible: Pacing and effects).
    if (secs <= 5 && secs !== lastTick.current && left > 0) { lastTick.current = secs; play("pulse"); buzz(secs <= 3 ? 40 : 25); }
    if (left <= 0) { sent.current = true; onAnswer("TIMEOUT"); }
  }, [phase, left, onAnswer]);

  const pick = (i: number) => {
    if (sent.current || phase !== "choose") return;
    sent.current = true;
    setChosen(i);
    play("tap");
    onAnswer((["A", "B", "C", "D"] as const)[i]);
  };

  if (phase === "prelude") {
    return (
      <div className="flex-1 flex flex-col justify-center">
        <p className="text-xl leading-relaxed lts-fade">{q.prelude}</p>
      </div>
    );
  }

  const urgent = phase === "choose" && left < 5000 && chosen == null;
  return (
    <div className="flex-1 flex flex-col pt-4 [@media(max-height:640px)]:pt-1">
      {urgent && <div className="lts-urgent-edge" />}
      <p className="text-xs uppercase tracking-[0.3em]" style={{ color: C.dim }}>Chapter {q.chapter} · {q.chapterTitle}</p>
      {/* Timer: always takes its space, so nothing moves when it starts. */}
      <div className="mt-4 [@media(max-height:640px)]:mt-2 h-1.5 rounded-full overflow-hidden" style={{ background: C.line }}>
        <div className="h-full rounded-full" style={{
          width: `${phase === "choose" ? (left / timerMs) * 100 : 100}%`,
          background: urgent ? C.blood : C.sunset,
          opacity: phase === "choose" ? 1 : 0.25,
          boxShadow: phase === "choose" ? `0 0 10px ${urgent ? C.blood : C.sunset}` : "none",
          transition: "width .1s linear, background .3s",
        }} />
      </div>
      <div className="h-6 mt-2 text-right text-sm tabular-nums font-semibold" style={{ color: urgent ? C.blood : C.dim }}>
        {phase === "choose" && chosen == null ? `${Math.ceil(left / 1000)}s` : ""}
      </div>
      {/* Short phones (iPhone SE): everything must fit without scrolling while the clock runs. */}
      <p className="mt-3 [@media(max-height:640px)]:mt-1 text-[21px] [@media(max-height:640px)]:text-lg leading-snug font-medium lts-rise" style={{ textShadow: "0 2px 18px rgba(0,0,0,.8)" }}>{q.question.text}</p>
      <div className="mt-auto pt-8 [@media(max-height:640px)]:pt-4 grid gap-2.5 [@media(max-height:640px)]:gap-2" style={{ opacity: phase === "choose" ? 1 : 0, transition: "opacity .35s", pointerEvents: phase === "choose" ? "auto" : "none" }}
        aria-hidden={phase !== "choose"}>
        {q.question.options.map((o, i) => (
          <button key={i} onClick={() => pick(i)} disabled={chosen != null}
            className={`w-full text-left px-4 py-4 [@media(max-height:640px)]:py-3 rounded-2xl text-[15px] [@media(max-height:640px)]:text-sm leading-snug transition active:scale-[0.98] ${phase === "choose" ? "lts-rise" : ""}`}
            style={{
              animationDelay: `${i * 70}ms`,
              background: chosen === i ? "rgba(255,96,22,0.18)" : C.panel,
              border: `1.5px solid ${chosen === i ? C.sunset : C.line}`,
              opacity: chosen != null && chosen !== i ? 0.35 : 1,
            }}>
            {o}
          </button>
        ))}
      </div>
    </div>
  );
}

function Result({ r, onNext }: { r: AnswerView; onNext: () => void }) {
  const [ready, setReady] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => setReady(true), r.outcome === "SAFE" ? 700 : 1400);
    return () => clearTimeout(t);
  }, [r]);
  const fatal = r.outcome === "FATAL" || r.died;
  const hit = r.outcome === "HIT";
  return (
    <Story className={hit ? "lts-shake" : ""} footer={
      <div style={{ opacity: ready ? 1 : 0, transition: "opacity .4s" }}>
        <Btn onClick={onNext} disabled={!ready}>{r.finished ? "See your squad" : "Continue"}</Btn>
      </div>
    }>
      {hit && <div className="fixed inset-0 pointer-events-none lts-flash" style={{ background: C.blood }} />}
      {fatal ? (
        <div className="lts-rise" style={{ animationDelay: ".5s" }}>
          <Skull size={40} style={{ color: C.blood }} />
          <h2 className="mt-5 text-4xl font-bold">You died.</h2>
        </div>
      ) : r.bite ? null : (
        <p className="text-xs uppercase tracking-[0.3em] lts-fade" style={{ color: hit ? C.blood : "#4ade80" }}>
          {r.timedOut ? "Too slow" : hit ? "You lost a heart" : "Still alive"}
        </p>
      )}
      {/* The end screen (which repeats a death line) follows on the squad screen. */}
      {r.line && <p className="mt-4 text-xl leading-relaxed lts-rise" style={{ animationDelay: fatal ? "1.1s" : ".15s", textShadow: "0 2px 18px rgba(0,0,0,.8)" }}>{r.line}</p>}
    </Story>
  );
}

function BiteScene({ b, onChoose }: { b: Bite; onChoose: (c: "CONFESSED" | "HIDDEN") => void }) {
  const [busy, setBusy] = useState(false);
  return (
    <Story footer={(["CONFESSED", "HIDDEN"] as const).map((c, i) => (
      <Btn key={c} variant={i === 0 ? "ghost" : "danger"} disabled={busy} onClick={() => { setBusy(true); onChoose(c); }}>
        {b.options[i]}
      </Btn>
    ))}>
      <p className="text-xs uppercase tracking-[0.3em]" style={{ color: C.blood }}>Chapter 6 · {b.chapterTitle}</p>
      <p className="mt-5 text-xl leading-relaxed lts-rise">{b.scene}</p>
      <p className="mt-4 text-xs" style={{ color: C.faint }}>Only you can see this. Take your time.</p>
    </Story>
  );
}
