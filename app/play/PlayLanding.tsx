"use client";
// Logged out: the three opening screens, then sign in to play.

import { useState } from "react";
import { GameScreen, Btn, C, Story, StoryText } from "./ui";
import { OPENING } from "@/lib/game/content/story";

const day = (ms: number) => new Date(ms).toLocaleDateString("en-IN", { day: "numeric", timeZone: "Asia/Kolkata" });
const month = (ms: number) => new Date(ms).toLocaleDateString("en-IN", { month: "short", timeZone: "Asia/Kolkata" });

export default function PlayLanding({ screens, join, startsAt, closesAt }: { screens: string[]; join: string | null; startsAt: number; closesAt: number }) {
  const [i, setI] = useState(-1);
  const back = join ? `/play?join=${join}` : "/play";
  const login = `/auth/login?callbackUrl=${encodeURIComponent(back)}`;

  return (
    <GameScreen>
      {i < 0 ? (
        <div className="flex-1 flex flex-col justify-center gap-8 py-8">
          <div>
            <p className="text-xs tracking-[0.3em] uppercase mb-4" style={{ color: C.sunset }}>MysTrip · New Year 2027</p>
            <h1 className="text-5xl font-bold leading-[0.95] lts-title" style={{ textShadow: "0 4px 30px rgba(0,0,0,.6)" }}>Last Trip<br />Standing</h1>
            <p className="mt-5 text-[15px] leading-relaxed" style={{ color: C.dim }}>
              A 10-minute zombie survival game for 2–4 friends. Seven chapters. Three hearts.
              One of you might not be who you think.
            </p>
          </div>
          {join && (
            <div className="px-4 py-3 rounded-xl text-sm" style={{ background: "rgba(255,96,22,0.1)", border: "1px solid rgba(255,96,22,0.3)" }}>
              A friend invited you to squad <b className="tracking-widest">{join}</b>.
            </div>
          )}
          <div className="grid grid-cols-3 gap-2 text-center text-xs" style={{ color: C.dim }}>
            {[["2–4", "friends"], ["10", "minutes"], [`${day(startsAt)}–${day(closesAt)} ${month(closesAt)}`, "play window"]].map(([a, b]) => (
              <div key={b} className="py-3 rounded-xl" style={{ background: C.panel, border: `1px solid ${C.line}` }}>
                <div className="text-base font-semibold text-white">{a}</div>{b}
              </div>
            ))}
          </div>
          <div className="space-y-3">
            <Btn onClick={() => setI(0)}>Begin</Btn>
            <a href={login} className="block text-center text-sm py-2" style={{ color: C.dim }}>Already know the story? Sign in</a>
          </div>
        </div>
      ) : (
        <Story footer={<>
          <div className="flex gap-1.5 mb-4">
            {screens.map((_, k) => <span key={k} className="h-1 flex-1 rounded-full" style={{ background: k <= i ? C.sunset : C.line }} />)}
          </div>
          {i < screens.length - 1
            ? <Btn variant="ghost" onClick={() => setI(i + 1)}>Next</Btn>
            : <a href={login}><Btn>{OPENING.buttonSignedOut}</Btn></a>}
        </>}>
          <StoryText key={i} text={screens[i]} />
        </Story>
      )}
    </GameScreen>
  );
}
