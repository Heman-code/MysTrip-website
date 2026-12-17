"use client";
import SquadGame from "../[id]/SquadGame";
import { GameScreen, Spinner } from "../ui";
import { useSquadId } from "../url";

/** /play/<squad id> (rewritten here by proxy.ts): the id comes from the address bar. */
export default function SquadFromUrl() {
  const id = useSquadId();
  if (!id) return <GameScreen><div className="flex-1 flex items-center justify-center"><Spinner /></div></GameScreen>;
  return <SquadGame key={id} id={id} />;
}
