"use client";
// A forming squad: the code to share, who's in, and (creator) lock to start.

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Check, Copy, Crown, Dices, Share2 } from "lucide-react";
import { playApi, ApiError, type SquadView } from "@/lib/game/client/api";
import { Btn, C, Notice } from "../ui";

export function inviteText(code: string) {
  const link = `${window.location.origin}/play?join=${code}`;
  return `It's 2:13 AM on New Year's Eve and something is outside the door. I need people I'd trust with my life. Join my squad in Last Trip Standing (code ${code}): ${link}`;
}

export default function Lobby({ squad, onChange }: { squad: SquadView; onChange: (s: SquadView) => void }) {
  const router = useRouter();
  const [busy, setBusy] = useState<string | null>(null);
  const [confirm, setConfirm] = useState<"lock" | "leave" | null>(null);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState("");
  const enough = squad.members.length >= squad.min;
  const creatorName = squad.members.find((m) => m.isCreator)?.name ?? "The creator";

  async function act(action: "lock" | "leave" | "disband" | "rename") {
    setBusy(action);
    setError("");
    try {
      const r = await playApi.squadAction(squad.id, action);
      if (action === "leave" || action === "disband") { router.push("/play"); return; }
      onChange(r as SquadView);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "Something went wrong.");
    } finally {
      setBusy(null);
      setConfirm(null);
    }
  }

  async function share() {
    const text = inviteText(squad.code);
    if (navigator.share) {
      try { await navigator.share({ text }); return; } catch { /* cancelled */ return; }
    }
    window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, "_blank", "noopener");
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(squad.code);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch { /* clipboard blocked */ }
  }

  return (
    <div className="flex-1 flex flex-col pt-2">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-xs uppercase tracking-widest" style={{ color: C.dim }}>Your squad</p>
          <h1 className="text-3xl font-bold leading-tight mt-1 break-words">{squad.name}</h1>
        </div>
        {squad.isCreator && (
          <button onClick={() => act("rename")} disabled={busy != null} aria-label="New squad name"
            className="mt-5 w-10 h-10 shrink-0 rounded-full flex items-center justify-center" style={{ background: C.panel, border: `1px solid ${C.line}` }}>
            <Dices size={18} />
          </button>
        )}
      </div>

      <div className="mt-6 p-5 rounded-2xl text-center" style={{ background: C.panel, border: `1px solid ${C.line}` }}>
        <p className="text-xs uppercase tracking-widest" style={{ color: C.dim }}>Squad code</p>
        <button onClick={copy} className="mt-2 inline-flex items-center gap-3 text-4xl font-bold tracking-[0.3em]">
          {squad.code}
          {copied ? <Check size={18} style={{ color: "#4ade80" }} /> : <Copy size={18} style={{ color: C.faint }} />}
        </button>
        <div className="mt-4">
          <Btn onClick={share} className="flex items-center justify-center gap-2"><Share2 size={17} /> Invite friends</Btn>
        </div>
        <p className="mt-3 text-xs" style={{ color: C.faint }}>The location is a surprise until the game starts.</p>
      </div>

      <h2 className="mt-7 mb-3 text-xs font-semibold uppercase tracking-widest" style={{ color: C.dim }}>
        In the squad · {squad.members.length} of {squad.max}
      </h2>
      <ul className="space-y-2">
        {squad.members.map((m) => (
          <li key={m.memberId} className="flex items-center gap-3 px-4 py-3 rounded-xl" style={{ background: C.panel, border: `1px solid ${C.line}` }}>
            <span className="w-8 h-8 rounded-full flex items-center justify-center text-sm font-semibold" style={{ background: "rgba(255,96,22,0.15)", color: C.sunset }}>
              {m.name.slice(0, 1).toUpperCase()}
            </span>
            <span className="flex-1 truncate">{m.name}{m.isMe && <span style={{ color: C.faint }}> (you)</span>}</span>
            {m.isCreator && <Crown size={15} style={{ color: "#FFB001" }} aria-label="Created the squad" />}
          </li>
        ))}
        {Array.from({ length: squad.max - squad.members.length }, (_, i) => (
          <li key={`empty-${i}`} className="px-4 py-3 rounded-xl text-sm" style={{ border: `1px dashed ${C.line}`, color: C.faint }}>Empty seat</li>
        ))}
      </ul>

      {error && <div className="mt-4"><Notice tone="error">{error}</Notice></div>}

      <div className="mt-auto pt-8 space-y-3">
        {squad.isCreator ? (
          confirm === "lock" ? (
            <>
              <Notice>Nobody can join once the game starts. Everyone plays on their own phone, any time before 31 Dec, 11:59 PM.</Notice>
              <Btn onClick={() => act("lock")} disabled={busy != null}>{busy === "lock" ? "Starting…" : `Start with ${squad.members.length}`}</Btn>
              <Btn variant="ghost" onClick={() => setConfirm(null)}>Wait for more</Btn>
            </>
          ) : (
            <>
              <Btn onClick={() => setConfirm("lock")} disabled={!enough || busy != null}>
                {enough ? "Start the game" : `Need at least ${squad.min} to start`}
              </Btn>
              <button onClick={() => confirm === "leave" ? act("disband") : setConfirm("leave")} disabled={busy != null}
                className="w-full py-2 text-sm" style={{ color: confirm === "leave" ? C.blood : C.faint }}>
                {confirm === "leave" ? "Tap again to delete this squad" : "Delete squad"}
              </button>
            </>
          )
        ) : (
          <>
            <Notice>Waiting for {creatorName} to start the game. This page updates by itself.</Notice>
            <button onClick={() => confirm === "leave" ? act("leave") : setConfirm("leave")} disabled={busy != null}
              className="w-full py-2 text-sm" style={{ color: confirm === "leave" ? C.blood : C.faint }}>
              {confirm === "leave" ? "Tap again to leave" : "Leave squad"}
            </button>
          </>
        )}
      </div>
    </div>
  );
}
