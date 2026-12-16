"use client";
// Shared pieces for the Last Trip Standing screens. The game covers the whole
// viewport (above the site navbar) so a phone shows nothing but the story.

import { createContext, useCallback, useContext, useEffect, useState, useSyncExternalStore, type ButtonHTMLAttributes, type ReactNode } from "react";
import Link from "next/link";
import { Heart, Ticket, Volume2, VolumeX, WifiOff } from "lucide-react";
import { onConnection } from "@/lib/game/client/api";
import { setAmbience, setSound, soundPreference } from "@/lib/game/client/sound";
import { Scene, type SceneState } from "./scene/Scene";

export const C = {
  bg: "#0B1210",
  // Panels sit over the scene art, so they're dark glass rather than a white tint.
  panel: "rgba(8,13,15,0.66)",
  line: "rgba(255,255,255,0.10)",
  sunset: "#FF6016",
  blood: "#E5484D",
  text: "rgba(255,255,255,0.92)",
  dim: "rgba(255,255,255,0.55)",
  faint: "rgba(255,255,255,0.3)",
};

type Mood = Omit<SceneState, "art">;
const SceneCtx = createContext<{ art(a: string): void; mood(m: Mood): void }>({ art() {}, mood() {} });

/** Which location art to draw (set once the squad's location is known). */
export function useSceneArt(art: string) {
  const ctx = useContext(SceneCtx);
  useEffect(() => { ctx.art(art); }, [art, ctx]);
}

/** The moment a screen is showing: time of night, focus, campfire, cut to black. */
export function useSceneMood(m: Mood) {
  const ctx = useContext(SceneCtx);
  const { phase, focus, fire, black } = m;
  useEffect(() => { ctx.mood({ phase, focus, fire, black }); }, [ctx, phase, focus, fire, black]);
}

/** Ambient bed per place and moment (all synthesised, see sound.ts). */
function ambienceFor(s: SceneState): string {
  if (s.black) return "none";
  if (s.fire != null) return "fire";
  if (s.phase === 7 || s.phase === "dawn" || s.phase === "reveal") return "dawn";
  const byArt: Record<string, string> = {
    manali: "wind", ladakh: "wind", jaisalmer: "wind", meghalaya: "rain", kashmir: "water", udaipur: "water",
    rishikesh: "river", goa: "sea", mumbai: "sea", kerala: "night", "muj-ghs": "night", road: "night",
  };
  return byArt[s.art] ?? "night";
}

export function GameScreen({ children, top }: { children: ReactNode; top?: ReactNode }) {
  // Lock the page behind the overlay so iOS doesn't scroll the site underneath.
  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { document.body.style.overflow = prev; };
  }, []);
  const [scene, setScene] = useState<SceneState>({ art: "road", phase: "night" });
  const art = useCallback((a: string) => setScene((s) => (s.art === a ? s : { ...s, art: a })), []);
  const mood = useCallback((m: Mood) => setScene((s) => ({ art: s.art, ...m })), []);
  const [ctx] = useState(() => ({ art, mood }));
  const sound = useSoundPref();
  const amb = ambienceFor(scene);
  // Always tell the engine (it stays silent while sound is off, and remembers for when it's on).
  useEffect(() => { setAmbience(amb); }, [amb, sound]);
  useEffect(() => () => setAmbience("none"), []);
  return (
    <SceneCtx.Provider value={ctx}>
    <div className="fixed inset-0 z-[80] flex flex-col text-white" style={{ background: C.bg, height: "100dvh" }}>
      <Scene {...scene} />
      <div className="relative z-10 flex items-center justify-between px-4 h-14 shrink-0" style={{ paddingTop: "env(safe-area-inset-top)" }}>
        <Link href="/play" className="text-xs font-semibold tracking-[0.2em] uppercase" style={{ color: C.dim }}>
          Last Trip Standing
        </Link>
        <div className="flex items-center gap-3">
          {top}
          <SoundToggle />
        </div>
      </div>
      <ConnectionStrip />
      <div className="relative z-10 flex-1 overflow-y-auto overscroll-contain no-scrollbar">
        <div className="mx-auto w-full max-w-md min-h-full flex flex-col px-5 pb-8" style={{ paddingBottom: "max(2rem, env(safe-area-inset-bottom))" }}>
          {children}
        </div>
      </div>
    </div>
    </SceneCtx.Provider>
  );
}

const subscribeSound = (fn: () => void) => {
  window.addEventListener("lts-sound", fn);
  return () => window.removeEventListener("lts-sound", fn);
};

export function useSoundPref() {
  return useSyncExternalStore(subscribeSound, soundPreference, () => null);
}

export function chooseSound(on: boolean) {
  setSound(on);
  window.dispatchEvent(new Event("lts-sound"));
}

function SoundToggle() {
  const pref = useSoundPref();
  const onNow = pref === "on";
  return (
    <button
      type="button"
      onClick={() => chooseSound(!onNow)}
      aria-label={onNow ? "Mute sound" : "Turn sound on"}
      className="w-9 h-9 rounded-full flex items-center justify-center"
      style={{ background: C.panel, border: `1px solid ${C.line}` }}
    >
      {onNow ? <Volume2 size={16} /> : <VolumeX size={16} style={{ color: C.dim }} />}
    </button>
  );
}

function ConnectionStrip() {
  const [offline, setOffline] = useState(false);
  const [paused, setPaused] = useState(false);
  useEffect(() => onConnection(({ offline, paused }) => { setOffline(offline); setPaused(!!paused); }), []);
  // Fixed height either way, so the page never jumps when the strip appears.
  return (
    <div className="relative z-10 h-6 shrink-0 flex items-center justify-center text-[11px] gap-1.5 transition-opacity"
      style={{ opacity: offline ? 1 : 0, color: C.dim }} aria-live="polite">
      {offline && (paused
        ? <>Game paused for a few minutes… your game is saved</>
        : <><WifiOff size={12} /> Reconnecting… your game is saved</>)}
    </div>
  );
}

export function Hearts({ n }: { n: number }) {
  // The heart you just lost jolts and drains (derived from the previous count).
  const [prev, setPrev] = useState(n);
  const [lost, setLost] = useState<number | null>(null);
  if (n !== prev) {
    setLost(n < prev ? n : null);
    setPrev(n);
  }
  return (
    <div className="flex items-center gap-1" aria-label={`${n} hearts left`}>
      {[0, 1, 2].map((i) => (
        <Heart key={i === lost ? `lost-${n}` : i} size={16} strokeWidth={2.2} className={i === lost ? "lts-heart-lost" : ""}
          style={{ color: i < n ? C.blood : C.faint, fill: i < n ? C.blood : "transparent", transition: "all .6s", filter: i < n ? "drop-shadow(0 0 4px rgba(229,72,77,.5))" : "none" }} />
      ))}
    </div>
  );
}

export function Btn({ variant = "primary", className = "", ...p }: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: "primary" | "ghost" | "danger" }) {
  const style = variant === "primary"
    ? { background: C.sunset, color: "#fff", border: "1px solid transparent" }
    : variant === "danger"
      ? { background: "transparent", color: C.blood, border: `1px solid rgba(229,72,77,0.35)` }
      : { background: C.panel, color: C.text, border: `1px solid ${C.line}` };
  return (
    <button {...p}
      className={`w-full py-4 rounded-2xl text-[15px] font-semibold transition active:scale-[0.98] disabled:opacity-40 disabled:active:scale-100 ${className}`}
      style={{ ...style, ...p.style }} />
  );
}

/**
 * A story screen: text centred in the space above, buttons in a fixed-height
 * band at the bottom, so a button never moves between screens (no mis-taps).
 */
export function Story({ children, footer, className = "" }: { children: ReactNode; footer?: ReactNode; className?: string }) {
  return (
    <div className={`flex-1 flex flex-col ${className}`}>
      <div className="flex-1 flex flex-col justify-center py-6">{children}</div>
      <div className="min-h-[152px] flex flex-col justify-end gap-2.5">{footer}</div>
    </div>
  );
}

export function Notice({ children, tone = "dim" }: { children: ReactNode; tone?: "dim" | "error" }) {
  return (
    <div className="px-4 py-3 rounded-xl text-sm"
      style={tone === "error"
        ? { background: "rgba(229,72,77,0.08)", border: "1px solid rgba(229,72,77,0.25)", color: "#f87171" }
        : { background: C.panel, border: `1px solid ${C.line}`, color: C.dim }}>
      {children}
    </div>
  );
}

export function Spinner() {
  return <div className="w-6 h-6 rounded-full border-2 border-white/15 border-t-white/70 animate-spin" aria-label="Loading" />;
}

/** The Rs 100 finisher coupon: tap to copy the code. */
export function CouponCard({ coupon }: { coupon: { code: string; label: string; used: boolean } | null }) {
  const [copied, setCopied] = useState(false);
  if (!coupon) return null;
  return (
    <button type="button" disabled={coupon.used}
      onClick={() => navigator.clipboard?.writeText(coupon.code).then(() => { setCopied(true); setTimeout(() => setCopied(false), 1500); }, () => {})}
      className="w-full mt-6 p-4 rounded-2xl text-left flex items-center gap-3 disabled:opacity-60"
      style={{ background: "rgba(255,96,22,0.08)", border: "1.5px dashed rgba(255,96,22,0.45)" }}>
      <Ticket size={20} className="shrink-0" style={{ color: C.sunset }} />
      <span className="flex-1 min-w-0">
        <span className="block text-sm font-semibold">{coupon.used ? "Coupon used" : `${coupon.label} your next MysTrip trip`}</span>
        <span className="block text-xs mt-0.5" style={{ color: C.dim }}>For finishing. Apply it when you book.</span>
      </span>
      <span className="font-mono text-sm px-2.5 py-1.5 rounded-lg" style={{ background: "rgba(0,0,0,0.3)" }}>{copied ? "Copied" : coupon.code}</span>
    </button>
  );
}

/** Set the scene from inside a screen's JSX (for components that render GameScreen themselves). */
export function SceneArt({ art }: { art: string }) {
  useSceneArt(art);
  return null;
}
export function SceneMood(m: Omit<SceneState, "art">) {
  useSceneMood(m);
  return null;
}

/** A message from the unknown number, drawn as a phone notification. */
export function PhoneNotice({ text, when = "now", className = "" }: { text: string; when?: string; className?: string }) {
  return (
    <div className={`rounded-2xl px-4 py-3 lts-drop-in ${className}`}
      style={{ background: "rgba(28,32,36,0.92)", border: `1px solid ${C.line}`, boxShadow: "0 12px 40px rgba(0,0,0,.5)" }}>
      <div className="lts-buzz">
        <div className="flex items-center gap-2 text-[11px]" style={{ color: C.dim }}>
          <span className="w-4 h-4 rounded-[5px] flex items-center justify-center text-[9px] font-bold" style={{ background: "#2FB65A", color: "#fff" }}>✉</span>
          <span className="font-semibold tracking-wide uppercase">Messages</span>
          <span className="ml-auto">{when}</span>
        </div>
        <p className="mt-1.5 text-[13px] font-semibold">Unknown number</p>
        <p className="text-[15px] leading-snug">{text}</p>
      </div>
    </div>
  );
}

const UNKNOWN = /^([\s\S]*?)One message from an unknown number:\s*"([^"]+)"\s*([\s\S]*)$/;

/**
 * One story screen's words. Two screens get pictures: the unknown-number
 * text arrives as a notification, and the Tribe Leader speaks with his badge.
 */
export function StoryText({ text, className = "" }: { text: string; className?: string }) {
  const m = UNKNOWN.exec(text);
  const size = text.length > 320 ? "text-lg" : "text-xl";
  if (m) {
    return (
      <div className={className}>
        <p className={`${size} leading-relaxed lts-rise`}>{m[1].replace(/Your phone buzzes\.\s*$/, "").trim()} Your phone buzzes.</p>
        <PhoneNotice text={m[2]} when="2:13 AM" className="mt-6" />
        {m[3] && <p className="mt-6 text-lg leading-relaxed lts-rise" style={{ color: C.dim, animationDelay: "1.6s" }}>{m[3]}</p>}
      </div>
    );
  }
  if (text.startsWith("I'm the Tribe Leader")) {
    return (
      <div className={className}>
        <div className="flex items-center gap-3 mb-5 lts-rise">
          {/* eslint-disable-next-line @next/next/no-img-element -- tiny static logo */}
          <img src="/logo-mark.webp" alt="" width={40} height={40} className="w-10 h-10 rounded-full" style={{ background: "#fff", boxShadow: "0 0 0 3px rgba(255,96,22,.35)" }} />
          <div>
            <p className="text-sm font-semibold">The Tribe Leader</p>
            <p className="text-xs" style={{ color: C.dim }}>Your narrator tonight</p>
          </div>
        </div>
        <p className={`${size} leading-relaxed lts-rise`} style={{ animationDelay: ".25s" }}>{text}</p>
      </div>
    );
  }
  return <p className={`${size} leading-relaxed lts-rise ${className}`}>{text}</p>;
}
