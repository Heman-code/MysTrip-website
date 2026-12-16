"use client";
// The squad page: lobby while forming, the run while playing, then the
// after-run screen. Driven by the server's view of the squad, never by
// anything kept in the browser.

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { playApi, ApiError, type SquadView, type TurnView } from "@/lib/game/client/api";
import { GameScreen, Hearts, Notice, SceneArt, SceneMood, Spinner } from "../ui";
import { artFor } from "../scene/Scene";
import Lobby from "./Lobby";
import Game from "./Game";
import AfterRun from "./AfterRun";
import Council from "./Council";
import Reveal from "./Reveal";

export default function SquadGame({ id }: { id: string }) {
  const [squad, setSquad] = useState<SquadView | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [hearts, setHearts] = useState<number | null>(null);
  const [ended, setEnded] = useState<TurnView | null>(null);

  useEffect(() => {
    let live = true;
    playApi.squad(id).then((s) => live && setSquad(s), (e) => live && setError(e instanceof ApiError && e.status === 404
      ? "This squad doesn't exist, or you're not in it."
      : e instanceof ApiError ? e.message : "Couldn't load the squad."));
    return () => { live = false; };
  }, [id]);

  // While forming, watch for friends joining and for the creator starting the game.
  const forming = squad?.status === "forming";
  useEffect(() => {
    if (!forming) return;
    const tick = () => { if (document.visibilityState === "visible") playApi.squad(id).then(setSquad, () => {}); };
    const t = setInterval(tick, 5000);
    document.addEventListener("visibilitychange", tick);
    return () => { clearInterval(t); document.removeEventListener("visibilitychange", tick); };
  }, [forming, id]);

  const refresh = useCallback(() => { playApi.squad(id).then(setSquad, () => {}); }, [id]);

  const onEnd = useCallback((v: TurnView) => {
    setEnded(v);
    // Show yourself as finished at once; the refresh below brings the rest.
    setSquad((s) => s && {
      ...s,
      me: { ...s.me, finished: true },
      members: s.members.map((m) => (m.isMe ? { ...m, started: true, finished: true } : m)),
    });
    // The run is over: refresh the squad for the finished ticks (and Council status).
    playApi.squad(id).then(setSquad, () => {});
  }, [id]);

  let body: React.ReactNode;
  if (error) {
    body = <div className="flex-1 flex flex-col justify-center gap-4"><Notice tone="error">{error}</Notice>
      <Link href="/play" className="text-center text-sm underline">Back to your squads</Link></div>;
  } else if (!squad) {
    body = <div className="flex-1 flex items-center justify-center"><Spinner /></div>;
  } else if (squad.status === "forming") {
    body = <Lobby squad={squad} onChange={setSquad} />;
  } else if (squad.status === "revealed") {
    body = <Reveal squadId={id} coupon={squad.myCoupon} />;
  } else if (squad.status === "council") {
    body = <Council squad={squad} onRevealed={refresh} />;
  } else if (ended || squad.status === "expired") {
    body = <AfterRun squad={squad} view={ended ?? { kind: "EXPIRED" }} onSquad={setSquad} onFire={refresh} />;
  } else if (squad.me.finished) {
    // Arrived on a finished run: fetch our end screen (or the Council / reveal state).
    body = <EndLoader id={id} onEnd={onEnd} />;
  } else {
    body = <Game squadId={id} onHearts={setHearts} onEnd={onEnd} />;
  }

  return (
    <GameScreen top={hearts != null && squad?.status === "playing" && !ended ? <Hearts n={hearts} /> : null}>
      {/* The location is a surprise until the squad starts: until then, the night road. */}
      <SceneArt art={squad && squad.status !== "forming" ? artFor(squad.location) : "road"} />
      {squad?.status === "revealed" ? <SceneMood phase="reveal" />
        : squad?.status === "council" ? <SceneMood phase="council" fire={squad.members.length} />
        : (ended || squad?.status === "expired" || squad?.me.finished) ? <SceneMood phase="dawn" />
        : squad?.status !== "playing" ? <SceneMood phase="night" /> : null}
      {body}
    </GameScreen>
  );
}

function EndLoader({ id, onEnd }: { id: string; onEnd: (v: TurnView) => void }) {
  useEffect(() => { playApi.turn(id).then(onEnd, () => onEnd({ kind: "COUNCIL" })); }, [id, onEnd]);
  return <div className="flex-1 flex items-center justify-center"><Spinner /></div>;
}
