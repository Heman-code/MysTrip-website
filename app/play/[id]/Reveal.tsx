"use client";
// The reveal: the Council's story told one line at a time, then everyone's
// fate, the squad title, your draw status, the squad card and the share bonus.

import { useEffect, useState } from "react";
import Link from "next/link";
import { Award, Camera, Check, Download, Share2, Ticket } from "lucide-react";
import { playApi, ApiError, type RevealResponse } from "@/lib/game/client/api";
import { drawCard, fateStatus, shareCard } from "@/lib/game/client/card";
import { buzz, play } from "@/lib/game/client/sound";
import { Btn, C, CouponCard, Notice, Spinner, Story } from "../ui";
import type { SquadView } from "@/lib/game/client/api";

export default function Reveal({ squadId, coupon }: { squadId: string; coupon: SquadView["myCoupon"] }) {
  const [r, setR] = useState<RevealResponse | null>(null);
  const [error, setError] = useState("");
  const [line, setLine] = useState(0);
  const seenKey = `lts:revealed:${squadId}`;
  const [skip] = useState(() => typeof sessionStorage !== "undefined" && sessionStorage.getItem(seenKey) === "1");

  useEffect(() => {
    playApi.reveal(squadId).then(setR, (e) => setError(e instanceof ApiError ? e.message : "Couldn't load your fate."));
  }, [squadId]);

  if (error) return <div className="flex-1 flex flex-col justify-center gap-4"><Notice tone="error">{error}</Notice></div>;
  if (!r) return <div className="flex-1 flex items-center justify-center"><Spinner /></div>;

  // Told one line at a time (a refresh in the same tab goes straight to the result).
  if (!skip && line < r.lines.length) {
    const last = line === r.lines.length - 1;
    return (
      <Story footer={
        <Btn onClick={() => {
          play(last ? "boom" : "sting");
          if (last) { buzz([60, 40, 120]); sessionStorage.setItem(seenKey, "1"); }
          setLine(line + 1);
        }}>{last ? "See who made it" : "Continue"}</Btn>
      }>
        <div className="space-y-4">
          {r.lines.slice(0, line + 1).map((l, i) => (
            <p key={i} className={`leading-relaxed ${i === line ? "text-2xl font-semibold lts-rise" : "text-base"}`} style={{ color: i === line ? C.text : C.faint, textShadow: "0 2px 18px rgba(0,0,0,.8)" }}>{l}</p>
          ))}
        </div>
      </Story>
    );
  }

  return <Result r={r} squadId={squadId} coupon={coupon} />;
}

function Result({ r, squadId, coupon }: { r: RevealResponse; squadId: string; coupon: SquadView["myCoupon"] }) {
  const me = r.fates.find((f) => f.memberId === r.meMemberId);
  return (
    <div className="flex-1 flex flex-col pt-4 pb-4">
      <p className="text-xs uppercase tracking-[0.3em]" style={{ color: C.dim }}>{r.squadName}</p>
      <h1 className="mt-2 text-5xl font-bold leading-[0.95] lts-title" style={{ color: C.sunset, textShadow: "0 4px 30px rgba(0,0,0,.6)" }}>{r.title}</h1>
      <p className="mt-3 text-lg">{r.survivalRate}% made it to 2027</p>

      <ul className="mt-6 space-y-2">
        {r.fates.map((f) => {
          const ok = f.finished && f.alive && f.stays;
          return (
            <li key={f.memberId} className="px-4 py-3 rounded-xl" style={{ background: C.panel, border: `1px solid ${f.memberId === r.meMemberId ? "rgba(255,96,22,0.4)" : C.line}` }}>
              <div className="flex items-center gap-3">
                <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ background: ok ? "#4ade80" : f.alive && f.finished ? "#FFB001" : C.blood }} />
                <span className="flex-1 font-semibold truncate">{f.name}{f.memberId === r.meMemberId && <span style={{ color: C.faint }}> (you)</span>}</span>
                <span className="text-xs text-right" style={{ color: C.dim }}>{fateStatus(f)}</span>
              </div>
              {f.badges.length > 0 && (
                <div className="mt-2 flex flex-wrap gap-1.5 pl-5">
                  {f.badges.map((b) => (
                    <span key={b} className="text-[11px] px-2 py-0.5 rounded-full flex items-center gap-1" style={{ background: "rgba(255,176,1,0.12)", color: "#FFB001" }}><Award size={11} />{b}</span>
                  ))}
                </div>
              )}
            </li>
          );
        })}
      </ul>

      <div className="mt-5 p-4 rounded-2xl flex gap-3" style={r.meInDraw
        ? { background: "rgba(74,222,128,0.08)", border: "1px solid rgba(74,222,128,0.3)" }
        : { background: C.panel, border: `1px solid ${C.line}` }}>
        <Ticket size={20} className="shrink-0 mt-0.5" style={{ color: r.meInDraw ? "#4ade80" : C.faint }} />
        <p className="text-sm leading-relaxed" style={{ color: C.dim }}>
          {r.meInDraw
            ? <><b className="text-white">You&apos;re in the 1 January draw</b> from this squad{me && !me.alive ? ", even as a ghost: your squad didn't leave you behind" : ""}. Prizes are for MUJ students; we check before the draw.</>
            : <>You didn&apos;t make it to the trucks this time, so this squad doesn&apos;t put you in the draw. Another squad might.</>}
        </p>
      </div>

      <p className="mt-6 text-sm italic leading-relaxed" style={{ color: C.faint }}>{r.closing}</p>

      <ShareCard r={r} squadId={squadId} />

      <CouponCard coupon={coupon} />

      <div className="mt-6 grid gap-2">
        <Link href="/play"><Btn variant="ghost">Play with another squad</Btn></Link>
      </div>
    </div>
  );
}

function ShareCard({ r, squadId }: { r: RevealResponse; squadId: string }) {
  const [blob, setBlob] = useState<Blob | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [status, setStatus] = useState<"" | "shared" | "downloaded">("");
  const [handle, setHandle] = useState(r.myShare?.handle ?? "");
  const [claimed, setClaimed] = useState(r.myShare);
  const [claimError, setClaimError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let url: string | null = null;
    let live = true;
    drawCard(r).then((b) => {
      if (!live) return;
      url = URL.createObjectURL(b);
      setBlob(b);
      setPreview(url);
    }, () => {});
    return () => { live = false; if (url) URL.revokeObjectURL(url); };
  }, [r]);

  async function share() {
    if (!blob) return;
    const s = await shareCard(blob, r.squadName);
    if (s !== "cancelled") setStatus(s);
  }

  async function claim(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setClaimError("");
    try {
      await playApi.claimShare(squadId, handle);
      setClaimed({ handle: handle.trim().replace(/^@/, "").toLowerCase(), verified: false });
    } catch (err) {
      setClaimError(err instanceof ApiError ? err.message : "Couldn't save. Try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mt-8">
      <h2 className="text-xs font-semibold uppercase tracking-widest mb-3" style={{ color: C.dim }}>Your squad card</h2>
      <div className="rounded-2xl overflow-hidden mx-auto" style={{ width: "62%", aspectRatio: "9 / 16", background: C.panel, border: `1px solid ${C.line}` }}>
        {/* eslint-disable-next-line @next/next/no-img-element -- a local blob: URL */}
        {preview ? <img src={preview} alt={`${r.squadName}: ${r.title}`} className="w-full h-full object-cover" /> : <div className="w-full h-full flex items-center justify-center"><Spinner /></div>}
      </div>
      <div className="mt-4">
        <Btn onClick={share} disabled={!blob} className="flex items-center justify-center gap-2">
          {status === "downloaded" ? <><Download size={17} /> Saved, now post it to your story</> : <><Share2 size={17} /> Share to your story</>}
        </Btn>
      </div>

      <div className="mt-5 p-4 rounded-2xl" style={{ background: C.panel, border: `1px solid ${C.line}` }}>
        <p className="text-sm font-semibold flex items-center gap-2"><Camera size={16} /> Share bonus</p>
        {claimed ? (
          <p className="mt-2 text-sm flex items-center gap-2" style={{ color: claimed.verified ? "#4ade80" : C.dim }}>
            <Check size={15} /> {claimed.verified ? `Verified for @${claimed.handle}.` : `Claimed as @${claimed.handle}. We'll check your story.`}
          </p>
        ) : (
          <form onSubmit={claim} className="mt-2 space-y-2">
            <p className="text-xs leading-relaxed" style={{ color: C.dim }}>Posted the card on your story and tagged @mystrip.in? Tell us your username: each member who shares gives your squad one extra entry in the draw (up to 4). We check every story.</p>
            <div className="flex gap-2">
              <input value={handle} onChange={(e) => setHandle(e.target.value.slice(0, 31))} placeholder="your.username" autoCapitalize="none" autoComplete="off" spellCheck={false}
                className="flex-1 min-w-0 px-3 py-3 rounded-xl text-sm outline-none bg-black/30" style={{ border: `1.5px solid ${C.line}` }} />
              <button type="submit" disabled={busy || !handle.trim()} className="px-4 rounded-xl text-sm font-semibold disabled:opacity-40" style={{ background: C.sunset }}>Claim</button>
            </div>
            {claimError && <p className="text-xs" style={{ color: "#f87171" }}>{claimError}</p>}
          </form>
        )}
      </div>
    </div>
  );
}
