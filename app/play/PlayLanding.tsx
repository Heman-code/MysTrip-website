"use client";
// Logged out: hook first, ask later.
//
//  1. The offer, in one glance: win a free Udaipur trip, 10 minutes, bring
//     your squad, and the curiosity line.
//  2. A real taste with no sign-up: the 2:13 AM text, then one timed decision
//     with hearts, sound and a consequence (a teaser scene that is not in the
//     real game, so it gives nothing away).
//  3. Only then: "you'll need a squad", with one-tap Google sign-in.
// Details (WhatsApp, college) are asked for later, just before Chapter 1.

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Ticket, Timer, Trophy, Users } from "lucide-react";
import { Btn, C, GameScreen, Hearts, SceneArt, SceneMood, Story, StoryText } from "./ui";
import GoogleButton from "@/components/auth/GoogleButton";
import { buzz, play } from "@/lib/game/client/sound";
import { trackEvent } from "@/lib/analytics";

type Outcome = "SAFE" | "HIT" | "FATAL";
const TEASER = {
  text: "2:14 AM. Something is scratching at your door. Slow. Patient. Your friend is already reaching for the handle.",
  options: [
    { text: "Grab their wrist. Nobody opens anything.", outcome: "SAFE", line: "The scratching stops. A minute later you hear it start again, two doors down. Good call." },
    { text: "Shout \"Who's there?\"", outcome: "HIT", line: "Silence. Then the whole door shudders. It knows exactly where you are now." },
    { text: "Look through the peephole", outcome: "HIT", line: "An eye is already pressed to the other side. You don't sleep again tonight." },
    { text: "Open it a crack, just to check", outcome: "FATAL", line: "It was waiting for exactly that." },
  ] as { text: string; outcome: Outcome; line: string }[],
  timeout: "You froze. Out there, freezing is the most dangerous thing you can do.",
};
const READ_MS = 2600;
const TIMER_MS = 15000;

type Stage = "hook" | "story" | "question" | "result" | "squad";

const day = (ms: number) => new Date(ms).toLocaleDateString("en-IN", { day: "numeric", month: "short", timeZone: "Asia/Kolkata" });

export default function PlayLanding({ screens, join, closesAt }: { screens: string[]; join: string | null; startsAt: number; closesAt: number }) {
  const [stage, setStage] = useState<Stage>("hook");
  const [i, setI] = useState(0);
  const [hearts, setHearts] = useState(3);
  const [picked, setPicked] = useState<number | "timeout" | null>(null);
  const back = join ? `/play?join=${join}` : "/play";
  const enc = encodeURIComponent(back);

  // Deferred a tick: the invite code is filled in just after the first render
  // (see app/play/url.ts), and the view should be counted once, with it.
  useEffect(() => {
    const t = setTimeout(() => trackEvent("lts_landing_view", { invited: !!join }), 0);
    return () => clearTimeout(t);
  }, [join]);

  const go = (s: Stage) => {
    setStage(s);
    if (s === "story") trackEvent("lts_teaser_start");
    if (s === "squad") trackEvent("lts_teaser_done", { outcome: picked === "timeout" ? "TIMEOUT" : picked == null ? "SKIPPED" : TEASER.options[picked].outcome });
  };

  const result = picked == null ? null : picked === "timeout" ? { outcome: "HIT" as Outcome, line: TEASER.timeout } : TEASER.options[picked];
  const dead = stage === "result" && result?.outcome === "FATAL";

  return (
    <GameScreen top={stage === "question" || stage === "result" ? <Hearts n={hearts} /> : null}>
      <SceneArt art="udaipur" />
      <SceneMood phase={stage === "squad" ? 7 : stage === "hook" ? "night" : 1} focus={stage === "question"} black={dead} />

      {stage === "hook" && (
        <div className="flex-1 flex flex-col justify-center gap-7 py-6">
          <div>
            <p className="text-xs tracking-[0.3em] uppercase mb-4 flex items-center gap-2" style={{ color: C.sunset }}>
              <span className="w-1.5 h-1.5 rounded-full animate-pulse" style={{ background: C.sunset }} />
              New Year contest · open now
            </p>
            <h1 className="text-5xl font-bold leading-[0.95] lts-title" style={{ textShadow: "0 4px 30px rgba(0,0,0,.6)" }}>Last Trip<br />Standing</h1>
            <p className="mt-5 text-2xl font-semibold leading-snug lts-rise" style={{ animationDelay: ".5s" }}>
              Win a free trip to <span style={{ color: C.sunset }}>Udaipur</span>.
            </p>
            <p className="mt-2 text-[15px] italic lts-rise" style={{ color: C.dim, animationDelay: ".8s" }}>Not everyone makes it to 2027.</p>
          </div>

          <div className="grid grid-cols-3 gap-2 text-center text-xs lts-rise" style={{ color: C.dim, animationDelay: "1s" }}>
            {([[Timer, "10 minutes", "that's it"], [Users, "Your squad", "2–4 friends"], [Ticket, "Free", "to play"]] as const).map(([Icon, a, b]) => (
              <div key={a} className="py-3 rounded-xl" style={{ background: C.panel, border: `1px solid ${C.line}` }}>
                <Icon size={16} className="mx-auto mb-1" style={{ color: C.sunset }} />
                <div className="text-sm font-semibold text-white">{a}</div>{b}
              </div>
            ))}
          </div>

          {join && (
            <div className="px-4 py-3 rounded-xl text-sm lts-drop-in" style={{ background: "rgba(255,96,22,0.12)", border: "1px solid rgba(255,96,22,0.35)" }}>
              Your friends are waiting for you in squad <b className="tracking-widest">{join}</b>.
            </div>
          )}

          <div className="space-y-3 lts-rise" style={{ animationDelay: "1.2s" }}>
            {join ? (
              <>
                <Btn onClick={() => go("squad")}>Join their squad</Btn>
                <Btn variant="ghost" onClick={() => go("story")}>Try the first scene first</Btn>
              </>
            ) : (
              <>
                <Btn onClick={() => go("story")}>Play the first scene</Btn>
                <p className="text-center text-xs" style={{ color: C.faint }}>No sign-up. 30 seconds. Sound on if you can.</p>
              </>
            )}
            <div className="flex justify-center gap-5 pt-1 text-xs" style={{ color: C.dim }}>
              <Link href="/contest" className="underline underline-offset-2">How it works &amp; prizes</Link>
              <a href={`/auth/login?callbackUrl=${enc}`} className="underline underline-offset-2">Sign in</a>
            </div>
          </div>
          <p className="text-center text-[11px]" style={{ color: C.faint }}>Open till {day(closesAt)} · Winners drawn live on 1 Jan</p>
        </div>
      )}

      {stage === "story" && (
        <Story footer={<>
          <div className="flex gap-1.5 mb-4">
            {screens.map((_, k) => <span key={k} className="h-1 flex-1 rounded-full" style={{ background: k <= i ? C.sunset : C.line }} />)}
          </div>
          <Btn variant="ghost" onClick={() => { if (i < screens.length - 1) setI(i + 1); else { play("handle"); go("question"); } }}>
            {i < screens.length - 1 ? "Next" : "Wake up"}
          </Btn>
        </>}>
          <StoryText key={i} text={screens[i]} />
        </Story>
      )}

      {stage === "question" && (
        <Decision onPick={(k) => {
          setPicked(k);
          const o = k === "timeout" ? "HIT" : TEASER.options[k].outcome;
          if (o === "HIT") { setHearts(2); play("hit"); buzz(120); }
          else if (o === "FATAL") { setHearts(0); play("fatal"); buzz([200, 80, 300]); }
          else play("safe");
          trackEvent("lts_teaser_answer", { outcome: k === "timeout" ? "TIMEOUT" : o });
          setTimeout(() => setStage("result"), 900);
        }} />
      )}

      {stage === "result" && result && (
        <Story className={result.outcome === "HIT" ? "lts-shake" : ""} footer={<Btn onClick={() => go("squad")}>Continue</Btn>}>
          <p className="text-xs uppercase tracking-[0.3em] lts-rise" style={{ color: result.outcome === "SAFE" ? "#7FD1A0" : C.blood, animationDelay: dead ? ".8s" : "0s" }}>
            {result.outcome === "SAFE" ? "Safe" : result.outcome === "HIT" ? "You lost a heart" : "You died"}
          </p>
          <p className="mt-4 text-xl leading-relaxed lts-rise" style={{ animationDelay: dead ? "1.1s" : ".15s", textShadow: "0 2px 18px rgba(0,0,0,.8)" }}>{result.line}</p>
          {dead && <p className="mt-4 text-sm lts-rise" style={{ color: C.dim, animationDelay: "1.8s" }}>In the real game, that&apos;s it for you. Your squad has to make it without you.</p>}
        </Story>
      )}

      {stage === "squad" && (
        <div className="flex-1 flex flex-col justify-center gap-6 py-6">
          <div className="lts-rise">
            <p className="text-xs uppercase tracking-[0.3em]" style={{ color: C.sunset }}>{picked == null ? "Last Trip Standing" : "That was one decision"}</p>
            <h2 className="mt-3 text-3xl font-bold leading-tight">You can&apos;t survive this night alone.</h2>
            <p className="mt-3 text-[15px] leading-relaxed" style={{ color: C.dim }}>
              Seven chapters. Three hearts. One of your friends might get bitten and hide it.
              At sunrise, the Campfire Council decides who to trust.
            </p>
          </div>

          <div className="p-4 rounded-2xl space-y-2.5 text-sm lts-rise" style={{ background: C.panel, border: `1px solid ${C.line}`, animationDelay: ".3s" }}>
            <p className="flex gap-3"><Trophy size={17} className="shrink-0 mt-0.5" style={{ color: C.sunset }} /><span>Finish with your squad and you&apos;re in the draw for a <b>free Udaipur Kite Festival trip</b>.</span></p>
            <p className="flex gap-3"><Ticket size={17} className="shrink-0 mt-0.5" style={{ color: C.sunset }} /><span>Everyone who finishes gets <b>₹100 off</b> their next MysTrip.</span></p>
          </div>

          <div className="space-y-3 lts-rise" style={{ animationDelay: ".5s" }}>
            <GoogleButton callbackUrl={back} label={join ? "Join with Google" : "Get my squad together with Google"} />
            <a href={`/auth/signup?callbackUrl=${enc}`} className="block">
              <Btn variant="ghost" tabIndex={-1}>Sign up with email</Btn>
            </a>
            <p className="text-center text-xs" style={{ color: C.dim }}>
              Already on MysTrip? <a href={`/auth/login?callbackUrl=${enc}`} className="underline underline-offset-2 text-white">Sign in</a>
            </p>
          </div>
          <p className="text-center text-[11px]" style={{ color: C.faint }}>Free. Anyone can play; prizes are for MUJ students. <Link href="/terms#contest" className="underline">Rules</Link></p>
        </div>
      )}
    </GameScreen>
  );
}

/** The teaser decision: a reading beat, then 15 seconds, with the same pressure as the real thing. */
function Decision({ onPick }: { onPick: (k: number | "timeout") => void }) {
  const [now, setNow] = useState(0);
  const [chosen, setChosen] = useState<number | "timeout" | null>(null);
  const start = useRef(0);
  const lastBeat = useRef(99);
  const done = useRef(false);

  useEffect(() => {
    start.current = performance.now();
    let raf = 0;
    const loop = () => { setNow(performance.now() - start.current); raf = requestAnimationFrame(loop); };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, []);

  const choosing = now >= READ_MS;
  const left = Math.max(0, TIMER_MS - (now - READ_MS));
  const secs = Math.ceil(left / 1000);
  const urgent = choosing && left < 5000 && chosen == null;

  useEffect(() => {
    if (!choosing || chosen != null) return;
    if (left <= 0 && !done.current) { done.current = true; setChosen("timeout"); onPick("timeout"); return; }
    if (secs <= 5 && secs !== lastBeat.current) { lastBeat.current = secs; play("pulse"); buzz(secs <= 3 ? 40 : 25); }
  }, [choosing, chosen, left, secs, onPick]);

  const pick = (k: number) => {
    if (!choosing || done.current) return;
    done.current = true;
    setChosen(k);
    onPick(k);
  };

  return (
    <div className="flex-1 flex flex-col pt-4">
      {urgent && <div className="lts-urgent-edge" />}
      <div className="flex items-center justify-between text-xs uppercase tracking-[0.3em]" style={{ color: C.dim }}>
        <span>A taste of the night</span>
      </div>
      <div className="mt-3 h-1.5 rounded-full overflow-hidden" style={{ background: C.line }}>
        <div className="h-full rounded-full" style={{
          width: `${choosing ? (left / TIMER_MS) * 100 : 100}%`, background: urgent ? C.blood : C.sunset, opacity: choosing ? 1 : 0.25,
          boxShadow: choosing ? `0 0 10px ${urgent ? C.blood : C.sunset}` : "none",
        }} />
      </div>
      <p className="mt-1 h-5 text-right text-xs tabular-nums" style={{ color: urgent ? C.blood : C.dim }}>{choosing && chosen == null ? `${secs}s` : ""}</p>
      <p className="mt-3 text-[21px] leading-snug font-medium lts-rise" style={{ textShadow: "0 2px 18px rgba(0,0,0,.8)" }}>{TEASER.text}</p>
      <div className="mt-auto pt-6 pb-2 space-y-2.5">
        {choosing && TEASER.options.map((o, k) => (
          <button key={k} onClick={() => pick(k)} disabled={chosen != null}
            className="w-full text-left px-4 py-4 rounded-2xl text-[15px] leading-snug transition active:scale-[0.98] lts-rise"
            style={{
              animationDelay: `${k * 70}ms`,
              background: chosen === k ? "rgba(255,96,22,0.16)" : C.panel,
              border: `1px solid ${chosen === k ? C.sunset : C.line}`,
              opacity: chosen != null && chosen !== k ? 0.4 : 1,
            }}>
            {o.text}
          </button>
        ))}
      </div>
    </div>
  );
}
