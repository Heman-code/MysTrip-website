"use client";
// Shared pieces for the Last Trip Standing screens. The game covers the whole
// viewport (above the site navbar) so a phone shows nothing but the story.

import { useEffect, useState, useSyncExternalStore, type ButtonHTMLAttributes, type ReactNode } from "react";
import Link from "next/link";
import { Heart, Ticket, Volume2, VolumeX, WifiOff } from "lucide-react";
import { onConnection } from "@/lib/game/client/api";
import { setSound, soundPreference } from "@/lib/game/client/sound";

export const C = {
  bg: "#0B1210",
  panel: "rgba(255,255,255,0.04)",
  line: "rgba(255,255,255,0.08)",
  sunset: "#FF6016",
  blood: "#E5484D",
  text: "rgba(255,255,255,0.92)",
  dim: "rgba(255,255,255,0.55)",
  faint: "rgba(255,255,255,0.3)",
};

export function GameScreen({ children, top }: { children: ReactNode; top?: ReactNode }) {
  // Lock the page behind the overlay so iOS doesn't scroll the site underneath.
  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { document.body.style.overflow = prev; };
  }, []);
  return (
    <div className="fixed inset-0 z-[80] flex flex-col text-white" style={{ background: C.bg, height: "100dvh" }}>
      <div className="flex items-center justify-between px-4 h-14 shrink-0" style={{ paddingTop: "env(safe-area-inset-top)" }}>
        <Link href="/play" className="text-xs font-semibold tracking-[0.2em] uppercase" style={{ color: C.dim }}>
          Last Trip Standing
        </Link>
        <div className="flex items-center gap-3">
          {top}
          <SoundToggle />
        </div>
      </div>
      <ConnectionStrip />
      <div className="flex-1 overflow-y-auto overscroll-contain no-scrollbar">
        <div className="mx-auto w-full max-w-md min-h-full flex flex-col px-5 pb-8" style={{ paddingBottom: "max(2rem, env(safe-area-inset-bottom))" }}>
          {children}
        </div>
      </div>
    </div>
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
    <div className="h-6 shrink-0 flex items-center justify-center text-[11px] gap-1.5 transition-opacity"
      style={{ opacity: offline ? 1 : 0, color: C.dim }} aria-live="polite">
      {offline && (paused
        ? <>Game paused for a few minutes… your game is saved</>
        : <><WifiOff size={12} /> Reconnecting… your game is saved</>)}
    </div>
  );
}

export function Hearts({ n }: { n: number }) {
  return (
    <div className="flex items-center gap-1" aria-label={`${n} hearts left`}>
      {[0, 1, 2].map((i) => (
        <Heart key={i} size={16} strokeWidth={2.2}
          style={{ color: i < n ? C.blood : C.faint, fill: i < n ? C.blood : "transparent", transition: "all .4s" }} />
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
