"use client";
// The living backdrop behind every Last Trip Standing screen: a sky that moves
// from 2 AM to sunrise across the chapters, the moon and stars, the squad's
// location drawn as a moonlit silhouette (public/play/art/*.svg, made by
// scripts/game-art.ts), its weather, drifting fog, a few shuffling figures on
// the horizon when the streets get bad, and the campfire at the Council.
//
// Cheap on low-end phones: static SVGs, CSS transforms and opacity only (no
// filters, no canvas), and every animation stops for prefers-reduced-motion.

import { memo, type CSSProperties } from "react";

export type Phase = "night" | 1 | 2 | 3 | 4 | 5 | 6 | 7 | "dawn" | "council" | "reveal";
export type Weather = "snow" | "rain" | "fog" | "mist" | "dust" | "haze" | "clear";

export interface SceneState {
  /** Art file name (location id), or "road" before the location is known. */
  art: string;
  phase: Phase;
  /** Dim the art behind a timed question so the words come first. */
  focus?: boolean;
  /** Campfire with this many people sitting round it. */
  fire?: number;
  /** Cut to black (FATAL). */
  black?: boolean;
}

/** Location name (as the API sends it) → art file. */
export function artFor(location: string | null | undefined): string {
  if (!location) return "road";
  if (location.startsWith("MUJ")) return "muj-ghs";
  const id = location.toLowerCase().split(/[ ,]/)[0];
  return id in WEATHER ? id : "road";
}

const WEATHER: Record<string, Weather> = {
  manali: "snow", ladakh: "snow", kashmir: "fog", meghalaya: "rain", rishikesh: "mist", goa: "haze",
  jaisalmer: "dust", udaipur: "clear", mumbai: "haze", kerala: "fog", "muj-ghs": "mist", road: "clear",
};

export function weatherFor(art: string): Weather {
  return WEATHER[art] ?? "clear";
}

/** Sky top → middle → horizon, and how much night is left (stars, moon). */
const SKY: Record<string, { sky: [string, string, string]; night: number; glow?: string; tint?: string }> = {
  night: { sky: ["#03070A", "#0B161B", "#24404A"], night: 1 },
  1: { sky: ["#03070A", "#0B161B", "#24404A"], night: 1 },
  2: { sky: ["#04080B", "#0B151A", "#223C45"], night: 1 },
  3: { sky: ["#04070A", "#0A1418", "#20363F"], night: 0.9 },
  4: { sky: ["#05080B", "#0D1418", "#2A2E30"], night: 0.8, glow: "rgba(240,138,69,0.07)" },
  5: { sky: ["#070608", "#130D10", "#3A1E20"], night: 0.7, tint: "rgba(120,20,30,0.10)" },
  6: { sky: ["#060A14", "#111B2D", "#34456A"], night: 0.45 },
  7: { sky: ["#121826", "#33303D", "#7E5443"], night: 0.05, glow: "rgba(255,150,90,0.30)" },
  dawn: { sky: ["#121826", "#33303D", "#7E5443"], night: 0.05, glow: "rgba(255,150,90,0.30)" },
  council: { sky: ["#151A26", "#3B3440", "#8C5A45"], night: 0.1, glow: "rgba(255,140,70,0.28)" },
  reveal: { sky: ["#1D2433", "#4B4350", "#A56B4C"], night: 0, glow: "rgba(255,170,110,0.35)" },
};

export const Scene = memo(function Scene({ art, phase, focus, fire, black }: SceneState) {
  const p = SKY[String(phase)] ?? SKY.night;
  const weather = weatherFor(art);
  const walkers = phase === 4 || phase === 5;
  const style: CSSProperties = {
    background: `linear-gradient(to bottom, ${p.sky[0]} 0%, ${p.sky[1]} 45%, ${p.sky[2]} 78%)`,
  };
  return (
    <div className="lts-scene" aria-hidden style={style}>
      {p.night > 0 && <div className="lts-stars" style={{ opacity: p.night }} />}
      {p.night > 0.3 && (
        <div className="lts-moon" style={{ top: `${8 + (1 - p.night) * 14}%`, opacity: Math.min(1, p.night + 0.2) }} />
      )}
      {p.glow && <div className="lts-sunglow" style={{ background: `radial-gradient(70% 45% at 50% 100%, ${p.glow}, transparent 70%)` }} />}
      {(weather === "fog" || weather === "mist") && <div className="lts-fog lts-fog-back" />}
      <div className="lts-art" style={{ opacity: focus ? 0.55 : 1 }}>
        {/* eslint-disable-next-line @next/next/no-img-element -- static SVG art, no resizing needed */}
        <img src={`/play/art/${art}.svg`} alt="" decoding="async" />
        {walkers && (
          <div className="lts-walkers">
            {[0, 1, 2].map((i) => (
              // eslint-disable-next-line @next/next/no-img-element
              <img key={i} src="/play/art/walker.svg" alt="" className={`lts-walker lts-walker-${i}`} />
            ))}
          </div>
        )}
        {fire != null && <Campfire people={fire} />}
      </div>
      {weather !== "clear" && <div className={`lts-wx lts-wx-${weather}`}><i /><i /></div>}
      {(weather === "fog" || weather === "mist" || weather === "haze") && <div className={`lts-fog lts-fog-front lts-fog-${weather}`} />}
      {p.tint && <div className="lts-tint" style={{ background: p.tint }} />}
      <div className="lts-shade" />
      <div className="lts-black" style={{ opacity: black ? 1 : 0 }} />
    </div>
  );
});

/** The Council fire: flames, glow, rising embers, and the squad sitting round it. */
function Campfire({ people }: { people: number }) {
  const seats = [-150, 150, -95, 95].slice(0, Math.max(0, Math.min(4, people)));
  return (
    <div className="lts-fire">
      <div className="lts-fire-glow" />
      <svg viewBox="-200 -120 400 160" className="lts-fire-svg">
        {seats.map((x, i) => (
          <path key={i} fill="#07090A" transform={`translate(${x} 0) scale(${x < 0 ? 1 : -1} 1)`}
            d="M-14 -62 a11 11 0 1 1 0.1 0 Z M-26 -44 Q-12 -52 2 -42 L10 -14 L30 -12 L32 0 L-22 0 Q-30 -20 -26 -44 Z" />
        ))}
        <path fill="#0B0D0E" d="M-60 2 L58 -14 L62 -6 L-56 10 Z M-58 -12 L60 4 L56 12 L-62 -4 Z" />
        <g className="lts-flames">
          <path className="lts-flame lts-flame-a" fill="#C2582A" d="M0 -4 C-34 -10 -30 -46 -8 -70 C-12 -44 6 -46 4 -66 C26 -40 34 -12 0 -4 Z" />
          <path className="lts-flame lts-flame-b" fill="#E58A3A" d="M2 -6 C-20 -10 -18 -34 -2 -52 C-2 -34 12 -36 10 -48 C22 -30 22 -10 2 -6 Z" />
          <path className="lts-flame lts-flame-c" fill="#F6C27A" d="M1 -6 C-9 -8 -8 -20 0 -30 C2 -20 10 -22 8 -28 C12 -18 10 -8 1 -6 Z" />
        </g>
      </svg>
      <div className="lts-embers"><i /><i /><i /><i /><i /><i /></div>
    </div>
  );
}
