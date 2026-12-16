"use client";
// Logged in: your squads, create one, or join with a code.

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ChevronRight, Users } from "lucide-react";
import { playApi, ApiError, type SquadListItem } from "@/lib/game/client/api";
import { GameScreen, Btn, C, Notice, SceneArt, Spinner } from "./ui";

const STATUS: Record<SquadListItem["status"], string> = {
  forming: "Waiting for the squad",
  playing: "In progress",
  council: "Campfire Council",
  revealed: "Fate revealed",
  expired: "Expired",
};

export default function PlayHub({ join }: { join: string | null }) {
  const router = useRouter();
  const [squads, setSquads] = useState<SquadListItem[] | null>(null);
  const [code, setCode] = useState(join ?? "");
  const [busy, setBusy] = useState<"create" | "join" | null>(null);
  const [error, setError] = useState<{ text: string; profile?: boolean } | null>(null);

  useEffect(() => {
    playApi.listSquads().then(setSquads, () => setSquads([]));
  }, []);

  function fail(e: unknown) {
    if (e instanceof ApiError) setError({ text: e.message, profile: e.code === "profile_required" });
    else setError({ text: "Something went wrong. Try again." });
    setBusy(null);
  }

  async function create() {
    setBusy("create");
    setError(null);
    try {
      const s = await playApi.createSquad();
      router.push(`/play/${s.id}`);
    } catch (e) { fail(e); }
  }

  async function joinSquad(e?: React.FormEvent) {
    e?.preventDefault();
    const c = code.replace(/[^A-Za-z0-9]/g, "").toUpperCase();
    if (c.length !== 6) { setError({ text: "Squad codes have 6 letters and numbers." }); return; }
    setBusy("join");
    setError(null);
    try {
      const s = await playApi.joinSquad(c);
      router.push(`/play/${s.id}`);
    } catch (e) { fail(e); }
  }

  const profileHref = `/play/profile?next=${encodeURIComponent(join ? `/play?join=${join}` : "/play")}`;

  return (
    <GameScreen>
      <SceneArt art="udaipur" />
      <div className="pt-4 pb-6">
        <p className="text-xs uppercase tracking-[0.3em] mb-3" style={{ color: C.sunset }}>Last Trip Standing</p>
        <h1 className="text-4xl font-bold leading-[1.05] lts-rise">{join ? "Your squad is waiting." : "Get your squad together."}</h1>
        <p className="mt-3 text-sm leading-relaxed" style={{ color: C.dim }}>
          {join
            ? "Join with the code below. The night starts when your squad's creator says go."
            : "Make a squad and send the code to 1–3 friends. Finish the night together to get into the Udaipur trip draw."}
        </p>
      </div>

      {error && (
        <div className="mb-4">
          <Notice tone="error">
            {error.text}{" "}
            {error.profile && <Link href={profileHref} className="underline font-semibold">Complete your profile →</Link>}
          </Notice>
        </div>
      )}

      {!join && <>
        <Btn onClick={create} disabled={busy != null}>{busy === "create" ? "Creating…" : "Create a squad"}</Btn>
        <div className="my-5 flex items-center gap-3 text-xs" style={{ color: C.faint }}>
          <span className="h-px flex-1" style={{ background: C.line }} /> got a code from a friend? <span className="h-px flex-1" style={{ background: C.line }} />
        </div>
      </>}

      <form onSubmit={joinSquad} className="p-4 rounded-2xl space-y-3" style={{ background: C.panel, border: `1px solid ${join ? "rgba(255,96,22,0.4)" : C.line}` }}>
        <label htmlFor="code" className="block text-xs font-semibold uppercase tracking-widest" style={{ color: C.dim }}>
          {join ? "You were invited to" : "Join with a code"}
        </label>
        <input id="code" value={code} onChange={(e) => setCode(e.target.value.toUpperCase().slice(0, 8))}
          inputMode="text" autoCapitalize="characters" autoComplete="off" spellCheck={false} placeholder="ABC123"
          className="w-full px-4 py-3.5 rounded-xl text-2xl tracking-[0.35em] font-semibold text-center outline-none bg-black/30 placeholder:text-white/15"
          style={{ border: `1.5px solid ${C.line}` }} />
        <Btn type="submit" variant={join ? "primary" : "ghost"} disabled={busy != null}>{busy === "join" ? "Joining…" : "Join squad"}</Btn>
      </form>

      {join && <>
        <div className="my-5 flex items-center gap-3 text-xs" style={{ color: C.faint }}>
          <span className="h-px flex-1" style={{ background: C.line }} /> or <span className="h-px flex-1" style={{ background: C.line }} />
        </div>
        <Btn variant="ghost" onClick={create} disabled={busy != null}>{busy === "create" ? "Creating…" : "Create your own squad"}</Btn>
      </>}

      <h2 className="mt-10 mb-3 text-xs font-semibold uppercase tracking-widest" style={{ color: C.dim }}>Your squads</h2>
      {squads == null ? (
        <div className="py-6 flex justify-center"><Spinner /></div>
      ) : squads.length === 0 ? (
        <p className="text-sm" style={{ color: C.faint }}>None yet.</p>
      ) : (
        <ul className="space-y-2">
          {squads.map((s) => (
            <li key={s.id}>
              <Link href={`/play/${s.id}`} className="flex items-center gap-3 p-4 rounded-2xl" style={{ background: C.panel, border: `1px solid ${C.line}` }}>
                <div className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0" style={{ background: "rgba(255,96,22,0.12)", color: C.sunset }}><Users size={18} /></div>
                <div className="flex-1 min-w-0">
                  <div className="font-semibold truncate">{s.name}</div>
                  <div className="text-xs mt-0.5" style={{ color: C.dim }}>{STATUS[s.status]} · {s.memberCount} of 4 · {s.code}</div>
                </div>
                <ChevronRight size={18} style={{ color: C.faint }} />
              </Link>
            </li>
          ))}
        </ul>
      )}
      <div className="mt-auto pt-10 text-center">
        <Link href="/play/profile?next=/play" className="text-xs underline" style={{ color: C.faint }}>Edit player profile</Link>
      </div>
    </GameScreen>
  );
}
