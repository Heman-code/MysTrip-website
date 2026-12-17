"use client";
// Last Trip Standing admin: live counts, squads, Instagram share review, and
// the 1 January draw (one prize at a time: draw the squad → record the name
// pulled from the chits live → confirm after the college ID check → coupons).

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import type { SquadStory, Tone } from "@/lib/game/admin/story";
import { ArrowLeft, Check, ChevronDown, Copy, Download, Dice5, RefreshCw, ShieldCheck, Ticket, X } from "lucide-react";

const DISPLAY = { fontFamily: "'Clash Display', sans-serif" };
const tabs = ["Overview", "Squads", "Share claims", "Draw"] as const;

async function api<T>(path: string, body?: unknown): Promise<T> {
  const res = await fetch(`/api/admin/game${path}`, body === undefined
    ? { cache: "no-store" }
    : { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error ?? `Request failed (${res.status})`);
  return data as T;
}

type Stats = {
  profiles: number; mujProfiles: number; players: number; finishers: number; runsStarted: number; runsFinished: number;
  sharesPending: number; sharesVerified: number; coupons: number; couponsUsed: number;
  squads: Record<string, number>; titles: { title: string; n: number }[]; contestClosesAt: number;
};
type Squad = { id: string; code: string; name: string; status: string; location: string; title: string | null; members: number; finished: number; players: string[]; createdAt: string; revealedAt: string | null };
type Claim = { memberId: string; handle: string; player: string; squad: string; code: string; claimedAt: string; verifiedAt: string | null; verifiedBy: string | null };
type Chit = { userId: string; name: string; status?: string };
type DrawResult = { squadId: string; squadName: string; squadCode: string; chits: Chit[]; seed: string; label: string; pool: { id: string; entries: number }[]; totalEntries: number };
type RankState = {
  rank: 1 | 2 | 3;
  prize: string;
  drawn: null | {
    squad: { id: string; code: string; name: string };
    entries: number | null; seed: string; label: string; poolSize: number; totalEntries: number; drawnAt: string; drawnBy: string;
    chits: Chit[];
    declined: { name: string; reason: string; at: string; by: string }[];
    redraws: number;
    winner: null | { name?: string; email?: string; whatsapp?: string | null; reg?: string | null; college?: string | null; confirmedAt: string | null };
    coupons: { source: string; code: string; name: string; used: boolean; label: string }[];
  };
};
type DrawState = { ready: { ok: boolean; reason?: string }; pool: { squads: number; entries: number }; ranks: RankState[]; trips: { id: string; title: string; slug: string }[] };

export default function GameAdminClient({ superAdmin }: { superAdmin: boolean }) {
  const [tab, setTab] = useState(0);
  return (
    <div className="min-h-screen" style={{ background: "#F9F7F4" }}>
      <div style={{ background: "#0B1210" }} className="pt-16 pb-6 sm:pt-20 sm:pb-10">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
          <Link href="/admin" className="inline-flex items-center gap-1.5 text-xs text-white/50 hover:text-white mb-4"><ArrowLeft size={13} /> Dashboard</Link>
          <div className="flex items-center gap-3 mb-6">
            <span className="text-xs font-bold px-3 py-1 rounded-full uppercase tracking-widest" style={{ background: "rgba(255,96,22,0.15)", color: "#FF6016", border: "1px solid rgba(255,96,22,0.25)" }}>
              Admin
            </span>
            <h1 className="text-2xl font-bold text-white" style={DISPLAY}>Last Trip Standing</h1>
          </div>
          <div className="flex gap-1 overflow-x-auto scrollbar-none -mx-4 px-4 sm:mx-0 sm:px-0">
            {tabs.map((t, i) => (
              <button key={t} onClick={() => setTab(i)}
                className="px-4 py-2 sm:px-5 sm:py-2.5 rounded-full text-xs sm:text-sm font-semibold flex-shrink-0 whitespace-nowrap"
                style={i === tab ? { background: "#FF6016", color: "#fff" } : { background: "rgba(255,255,255,0.06)", color: "rgba(255,255,255,0.55)" }}>
                {t}
              </button>
            ))}
          </div>
        </div>
      </div>
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {tab === 0 && <Overview />}
        {tab === 1 && <Squads />}
        {tab === 2 && <Shares />}
        {tab === 3 && <Draw superAdmin={superAdmin} />}
      </div>
    </div>
  );
}

// ── Shared bits ──────────────────────────────────────────────────────────────

function Card({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  return <div className={`bg-white rounded-2xl border border-gray-100 p-6 ${className}`}>{children}</div>;
}

function Err({ msg }: { msg: string }) {
  return msg ? <p className="text-sm text-red-600 bg-red-50 border border-red-100 rounded-xl px-4 py-3">{msg}</p> : null;
}

function Button({ children, onClick, disabled, tone = "plain", className = "" }: {
  children: React.ReactNode; onClick?: () => void; disabled?: boolean; tone?: "plain" | "primary" | "danger"; className?: string;
}) {
  const style = tone === "primary" ? "bg-[#FF6016] text-white border-[#FF6016] hover:opacity-90"
    : tone === "danger" ? "bg-white text-red-600 border-red-200 hover:bg-red-50"
    : "bg-white text-gray-800 border-gray-200 hover:bg-gray-50";
  return (
    <button type="button" onClick={onClick} disabled={disabled}
      className={`inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-sm font-semibold border transition disabled:opacity-40 ${style} ${className}`}>
      {children}
    </button>
  );
}

/** Irreversible actions: the first tap arms it, the second (within 4 s) does it. No browser dialogs. */
function ConfirmButton({ label, confirm, onConfirm, disabled, tone = "primary" }: {
  label: React.ReactNode; confirm: string; onConfirm: () => void; disabled?: boolean; tone?: "primary" | "danger";
}) {
  const [armed, setArmed] = useState(false);
  useEffect(() => {
    if (!armed) return;
    const t = setTimeout(() => setArmed(false), 4000);
    return () => clearTimeout(t);
  }, [armed]);
  return (
    <Button tone={tone} disabled={disabled} onClick={() => { if (armed) { setArmed(false); onConfirm(); } else setArmed(true); }}>
      {armed ? confirm : label}
    </Button>
  );
}

const when = (iso: string | null) => (iso ? new Date(iso).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit", timeZone: "Asia/Kolkata" }) : "–");

// ── Overview ─────────────────────────────────────────────────────────────────

function Overview() {
  const [s, setS] = useState<Stats | null>(null);
  const [error, setError] = useState("");
  const load = useCallback(() => { api<Stats>("").then(setS, (e) => setError(e.message)); }, []);
  useEffect(() => {
    load();
    const t = setInterval(load, 30_000);
    return () => clearInterval(t);
  }, [load]);

  if (error) return <Err msg={error} />;
  if (!s) return <p className="text-sm text-gray-400">Loading…</p>;
  const tiles = [
    ["Players", s.players, `${s.profiles} profiles · ${s.mujProfiles} MUJ`],
    ["Finished a game", s.finishers, `${s.runsFinished} of ${s.runsStarted} runs finished`],
    ["Squads", Object.values(s.squads).reduce((a, b) => a + b, 0), Object.entries(s.squads).map(([k, v]) => `${v} ${k}`).join(" · ") || "none yet"],
    ["Share claims", s.sharesPending, `waiting · ${s.sharesVerified} verified`],
    ["Contest coupons", s.coupons, `${s.couponsUsed} used at checkout`],
  ] as const;
  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {tiles.map(([label, value, sub]) => (
          <Card key={label}>
            <p className="text-3xl font-bold text-gray-900" style={DISPLAY}>{value}</p>
            <p className="text-sm font-semibold text-gray-700 mt-1">{label}</p>
            <p className="text-xs text-gray-400 mt-1">{sub}</p>
          </Card>
        ))}
      </div>
      <Card>
        <h2 className="font-bold text-gray-900 mb-3" style={DISPLAY}>Squad titles so far</h2>
        {s.titles.length === 0 ? <p className="text-sm text-gray-400">No squads revealed yet.</p> : (
          <ul className="grid sm:grid-cols-2 gap-x-8 gap-y-1.5 text-sm">
            {s.titles.map((t) => <li key={t.title} className="flex justify-between"><span className="text-gray-700">{t.title}</span><span className="font-semibold">{t.n}</span></li>)}
          </ul>
        )}
        <p className="text-xs text-gray-400 mt-4">Contest closes {new Date(s.contestClosesAt).toLocaleString("en-IN", { timeZone: "Asia/Kolkata" })} IST. Refreshes every 30 s.</p>
      </Card>
    </div>
  );
}

// ── Squads ───────────────────────────────────────────────────────────────────

function Squads() {
  const [status, setStatus] = useState("");
  const [q, setQ] = useState("");
  const [rows, setRows] = useState<Squad[] | null>(null);
  const [error, setError] = useState("");
  const [open, setOpen] = useState<string | null>(null);
  const load = useCallback(() => {
    const p = new URLSearchParams();
    if (status) p.set("status", status);
    if (q.trim()) p.set("q", q.trim());
    api<Squad[]>(`/squads?${p}`).then((r) => { setRows(r); setError(""); }, (e) => setError(e.message));
  }, [status, q]);
  useEffect(() => { const t = setTimeout(load, 250); return () => clearTimeout(t); }, [load]);

  return (
    <Card>
      <input value={q} onChange={(e) => setQ(e.target.value.slice(0, 40))} placeholder="Search a player, squad name or code"
        className="w-full px-3.5 py-2.5 rounded-xl border border-gray-200 text-sm mb-3" />
      <div className="flex gap-2 mb-4 overflow-x-auto scrollbar-none -mx-1 px-1">
        {["", "forming", "playing", "council", "revealed", "expired"].map((s) => (
          <button key={s} onClick={() => setStatus(s)} className="px-3 py-1.5 rounded-full text-xs font-semibold border flex-shrink-0"
            style={s === status ? { background: "#0B1210", color: "#fff", borderColor: "#0B1210" } : { borderColor: "#e5e7eb", color: "#4b5563" }}>
            {s || "All"}
          </button>
        ))}
      </div>
      <Err msg={error} />
      {!rows ? <p className="text-sm text-gray-400">Loading…</p> : rows.length === 0 ? <p className="text-sm text-gray-400">No squads.</p> : (
        <div className="divide-y divide-gray-100">
          {rows.map((r) => (
            <div key={r.id}>
              <button onClick={() => setOpen(open === r.id ? null : r.id)} className="w-full text-left py-3 flex items-start gap-3">
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-bold text-gray-900 text-sm">{r.name}</span>
                    <span className="font-mono text-[11px] px-1.5 py-0.5 rounded bg-gray-100 text-gray-600">{r.code}</span>
                    <StatusChip status={r.status} />
                  </div>
                  <p className="text-sm text-gray-600 mt-1 truncate">{r.players.length ? r.players.join(", ") : "No players"}</p>
                  <p className="text-xs text-gray-400 mt-0.5">
                    {r.finished}/{r.members} finished{r.title ? ` · ${r.title}` : ""} · <span className="capitalize">{r.location.replace(/-/g, " ")}</span> · {when(r.createdAt)}
                  </p>
                </div>
                <ChevronDown size={18} className={`text-gray-400 mt-1 flex-shrink-0 transition-transform ${open === r.id ? "rotate-180" : ""}`} />
              </button>
              {open === r.id && <SquadStoryView id={r.id} />}
            </div>
          ))}
          {rows.length === 200 && <p className="text-xs text-gray-400 pt-3">Showing the latest 200. Search or filter to find others.</p>}
        </div>
      )}
    </Card>
  );
}

const STATUS_COLORS: Record<string, [string, string]> = {
  forming: ["#EEF2FF", "#4338CA"], playing: ["#FFF7ED", "#C2410C"], council: ["#FEF3C7", "#92400E"],
  revealed: ["#ECFDF5", "#047857"], expired: ["#F3F4F6", "#6B7280"],
};
function StatusChip({ status }: { status: string }) {
  const [bg, fg] = STATUS_COLORS[status] ?? STATUS_COLORS.expired;
  return <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full" style={{ background: bg, color: fg }}>{status}</span>;
}

const TONES: Record<Tone, string> = { good: "#047857", bad: "#B91C1C", warn: "#B45309", plain: "#4B5563" };

function SquadStoryView({ id }: { id: string }) {
  const [s, setS] = useState<SquadStory | null>(null);
  const [error, setError] = useState("");
  useEffect(() => { api<SquadStory>(`/squads/${id}`).then(setS, (e) => setError(e.message)); }, [id]);
  if (error) return <div className="pb-4"><Err msg={error} /></div>;
  if (!s) return <p className="text-sm text-gray-400 pb-4">Loading…</p>;
  return (
    <div className="pb-4">
      {s.headline.length > 0 && (
        <div className="rounded-xl p-3.5 mb-3 text-sm leading-relaxed" style={{ background: "#0B1210", color: "rgba(255,255,255,0.85)" }}>
          {s.title && <p className="font-bold mb-1" style={{ color: "#FFB001" }}>{s.title}</p>}
          {s.headline.map((h) => <p key={h}>{h}</p>)}
        </div>
      )}
      {s.status !== "revealed" && s.members.some((m) => m.bite) && (
        <p className="text-xs text-amber-700 mb-2">Not revealed yet: keep the bite secret from the squad.</p>
      )}
      <div className="grid gap-2 sm:grid-cols-2">
        {s.members.map((m) => (
          <div key={m.memberId} className="rounded-xl border border-gray-100 p-3.5 bg-gray-50/60">
            <div className="flex items-baseline justify-between gap-2">
              <p className="font-bold text-gray-900 text-sm">
                {m.name}{m.isCreator && <span className="ml-1.5 text-[10px] font-semibold text-gray-400 uppercase">creator</span>}
              </p>
              <span className="text-xs" style={{ color: m.alive ? "#DC2626" : "#9CA3AF" }} title={`${m.hearts} hearts`}>
                {m.alive ? "♥".repeat(Math.max(0, m.hearts)) || "♡" : "✕ dead"}
              </span>
            </div>
            <p className="text-xs text-gray-400">{m.fullName} · {m.progress}</p>
            <p className="text-sm font-semibold mt-2" style={{ color: TONES[m.fate.tone] }}>{m.fate.text}</p>
            {m.death && <p className="text-xs text-gray-500 mt-1 italic">{m.death}</p>}
            <div className="flex flex-wrap gap-1.5 mt-2">
              {m.vote && <Tag>{m.vote}</Tag>}
              {m.vial && <Tag>Had a vial</Tag>}
              {m.inDraw != null && <Tag strong={m.inDraw}>{m.inDraw ? "In the draw" : "Out of the draw"}</Tag>}
              {m.badges.map((b) => <Tag key={b}>{b}</Tag>)}
              {m.instagram && <Tag>{m.instagram}</Tag>}
            </div>
          </div>
        ))}
      </div>
      <p className="text-[11px] text-gray-400 mt-2">
        {s.location} · created {when(s.createdAt)}{s.lockedAt ? ` · started ${when(s.lockedAt)}` : ""}{s.revealedAt ? ` · revealed ${when(s.revealedAt)}` : ""}
      </p>
    </div>
  );
}

function Tag({ children, strong }: { children: React.ReactNode; strong?: boolean }) {
  return (
    <span className="text-[11px] px-2 py-0.5 rounded-full border"
      style={strong ? { background: "#ECFDF5", borderColor: "#A7F3D0", color: "#047857" } : { background: "#fff", borderColor: "#E5E7EB", color: "#4B5563" }}>
      {children}
    </span>
  );
}

// ── Share claims ─────────────────────────────────────────────────────────────

function Shares() {
  const [rows, setRows] = useState<Claim[] | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const load = useCallback(() => { api<Claim[]>("/shares").then(setRows, (e) => setError(e.message)); }, []);
  useEffect(() => { load(); }, [load]);

  async function review(memberId: string, ok: boolean) {
    setBusy(memberId);
    setError("");
    try { await api("/shares", { memberId, ok }); load(); } catch (e) { setError((e as Error).message); } finally { setBusy(null); }
  }

  const pending = rows?.filter((r) => !r.verifiedAt) ?? [];
  const done = rows?.filter((r) => r.verifiedAt) ?? [];
  return (
    <div className="space-y-6">
      <Card>
        <h2 className="font-bold text-gray-900 mb-1" style={DISPLAY}>Waiting for a check ({pending.length})</h2>
        <p className="text-sm text-gray-400 mb-4">Open @mystrip.in&apos;s story mentions on Instagram. Tick a claim once you&apos;ve seen that username&apos;s story with the card; reject it if there&apos;s no such story (the player can claim again). Each verified member adds one draw entry to their squad. Claims are fixed once the draw starts.</p>
        <Err msg={error} />
        {!rows ? <p className="text-sm text-gray-400">Loading…</p> : pending.length === 0 ? <p className="text-sm text-gray-400">Nothing waiting.</p> : (
          <ul className="divide-y divide-gray-100">
            {pending.map((c) => (
              <li key={c.memberId} className="py-3 flex flex-wrap items-center gap-3">
                <a href={`https://www.instagram.com/${encodeURIComponent(c.handle)}/`} target="_blank" rel="noopener noreferrer" className="font-mono font-semibold text-[#FF6016] hover:underline">@{c.handle}</a>
                <span className="text-sm text-gray-600">{c.player} · {c.squad} <span className="font-mono text-gray-400">{c.code}</span></span>
                <span className="text-xs text-gray-400">{when(c.claimedAt)}</span>
                <span className="ml-auto flex gap-2">
                  <Button disabled={busy === c.memberId} onClick={() => review(c.memberId, true)}><Check size={15} className="text-green-600" /> Seen it</Button>
                  <Button tone="danger" disabled={busy === c.memberId} onClick={() => review(c.memberId, false)}><X size={15} /> Not found</Button>
                </span>
              </li>
            ))}
          </ul>
        )}
      </Card>
      {done.length > 0 && (
        <Card>
          <h2 className="font-bold text-gray-900 mb-3" style={DISPLAY}>Verified ({done.length})</h2>
          <ul className="text-sm divide-y divide-gray-100">
            {done.map((c) => <li key={c.memberId} className="py-2 flex gap-3"><span className="font-mono">@{c.handle}</span><span className="text-gray-500">{c.player} · {c.squad}</span><span className="ml-auto text-xs text-gray-400">{c.verifiedBy} · {when(c.verifiedAt)}</span></li>)}
          </ul>
        </Card>
      )}
    </div>
  );
}

// ── Draw ─────────────────────────────────────────────────────────────────────

function Draw({ superAdmin }: { superAdmin: boolean }) {
  const [s, setS] = useState<DrawState | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [dry, setDry] = useState<DrawResult | null>(null);
  const [note, setNote] = useState("");
  const load = useCallback(() => { api<DrawState>("/draw").then(setS, (e) => setError(e.message)); }, []);
  useEffect(() => { load(); }, [load]);

  async function act<T>(body: Record<string, unknown>, then?: (r: T) => void) {
    setBusy(true);
    setError("");
    setNote("");
    try {
      const r = await api<T>("/draw", body);
      if (body.action !== "dryrun") setDry(null);
      then?.(r);
      load();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  if (!s) return error ? <Err msg={error} /> : <p className="text-sm text-gray-400">Loading…</p>;
  const nextRank = s.ranks.find((r) => !r.drawn)?.rank ?? null;
  // A prize can be drawn once the one before it has a winner (a past winner can't win again).
  const canDrawNext = nextRank === 1 || (nextRank != null && !!s.ranks[nextRank - 2].drawn?.winner);
  return (
    <div className="space-y-6">
      <Card>
        <div className="flex flex-wrap items-start gap-4">
          <div className="flex-1 min-w-[240px]">
            <h2 className="font-bold text-gray-900" style={DISPLAY}>The 1 January draw</h2>
            <p className="text-sm text-gray-500 mt-1">
              {s.pool.squads} squads in the draw, {s.pool.entries} entries in all. Squads are picked at random, weighted by entries, from a recorded seed:
              anyone can re-run a pick with <code className="text-xs bg-gray-100 px-1 rounded">npm run game:verify-draw</code>.
            </p>
            <p className={`text-sm mt-2 font-semibold ${s.ready.ok ? "text-green-700" : "text-amber-700"}`}>
              {s.ready.ok ? "Ready: the contest is closed and every squad is settled." : s.ready.reason}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <a href="/api/admin/game/export" className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-semibold border border-gray-200 bg-white hover:bg-gray-50"><Download size={15} /> Eligibility CSV</a>
            {superAdmin && <Button disabled={busy} onClick={() => act<{ settled: number }>({ action: "settle" }, (r) => setNote(`Settled ${r.settled} squad(s).`))}><RefreshCw size={15} /> Settle all squads</Button>}
            {superAdmin && <Button disabled={busy} onClick={() => act<{ issued: number }>({ action: "finisher" }, (r) => setNote(`Issued ${r.issued} missing finisher coupon(s).`))}><Ticket size={15} /> Missing finisher coupons</Button>}
          </div>
        </div>
        {note && <p className="text-sm text-green-700 mt-3">{note}</p>}
        <div className="mt-3"><Err msg={error} /></div>
      </Card>

      {nextRank && (
        <Card className="border-dashed">
          <div className="flex flex-wrap items-center gap-3">
            <p className="text-sm text-gray-600 flex-1 min-w-[220px]">Practice: a dry run makes the same kind of pick from live data and stores nothing.</p>
            <Button disabled={busy} onClick={() => act<DrawResult>({ action: "dryrun", rank: nextRank }, setDry)}><Dice5 size={15} /> Dry run prize {nextRank}</Button>
          </div>
          {dry && (
            <div className="mt-4 text-sm bg-gray-50 rounded-xl p-4">
              <p><b>{dry.squadName}</b> <span className="font-mono text-gray-500">{dry.squadCode}</span>, from {dry.pool.length} squads / {dry.totalEntries} entries.</p>
              <p className="mt-1 text-gray-600">Chits: {dry.chits.map((c) => c.name).join(", ") || "none"}</p>
              <p className="mt-1 text-xs text-gray-400 font-mono break-all">seed {dry.seed} · {dry.label}</p>
            </div>
          )}
        </Card>
      )}

      {s.ranks.map((r) => <RankCard key={r.rank} r={r} canDraw={r.rank === nextRank && canDrawNext} ready={s.ready.ok} superAdmin={superAdmin} busy={busy} act={act} trips={s.trips} />)}
    </div>
  );
}

function RankCard({ r, canDraw, ready, superAdmin, busy, act, trips }: {
  r: RankState; canDraw: boolean; ready: boolean; superAdmin: boolean; busy: boolean;
  act: <T>(body: Record<string, unknown>, then?: (r: T) => void) => Promise<void>;
  trips: DrawState["trips"];
}) {
  const [reason, setReason] = useState("");
  const [tripId, setTripId] = useState(() => trips.find((t) => /udaipur/i.test(t.slug))?.id ?? "");
  const d = r.drawn;
  const needsTrip = r.rank !== 3;
  const left = d?.chits.filter((c) => c.status === "in") ?? [];

  return (
    <Card>
      <div className="flex items-baseline gap-3 flex-wrap">
        <span className="text-xs font-bold px-2.5 py-1 rounded-full bg-gray-900 text-white">Prize {r.rank}</span>
        <h3 className="font-bold text-gray-900" style={DISPLAY}>{r.prize}</h3>
        <span className="text-xs text-gray-400">+ {r.rank === 3 ? "₹200" : "₹1,000"} off for the squad&apos;s other eligible members</span>
      </div>

      {!d && (
        <div className="mt-4">
          {superAdmin && canDraw
            ? <ConfirmButton label={<><Dice5 size={15} /> Draw prize {r.rank}</>} confirm={`Tap again: draw prize ${r.rank} for real`} disabled={busy || !ready} onConfirm={() => act({ action: "draw", rank: r.rank })} />
            : <p className="text-sm text-gray-400">{canDraw ? "Only a super admin can draw." : "Waiting for the earlier prize."}</p>}
        </div>
      )}

      {d && (
        <div className="mt-4 grid lg:grid-cols-2 gap-6">
          <div>
            <p className="text-lg font-semibold">{d.squad.name} <span className="font-mono text-sm text-gray-400">{d.squad.code}</span></p>
            <p className="text-sm text-gray-500">{d.entries === 1 ? "1 entry" : `${d.entries ?? "?"} entries`} · drawn from {d.poolSize} squads / {d.totalEntries} entries · {when(d.drawnAt)} by {d.drawnBy}{d.redraws ? ` · redrawn ${d.redraws}×` : ""}</p>
            <p className="text-xs text-gray-400 font-mono break-all mt-1 flex gap-1.5 items-start">
              <button title="Copy seed" onClick={() => navigator.clipboard?.writeText(d.seed)}><Copy size={12} className="mt-0.5" /></button>
              seed {d.seed} · {d.label}
            </p>

            <h4 className="text-xs font-semibold uppercase tracking-wider text-gray-400 mt-5 mb-2">Chits (write these, fold, pick one live)</h4>
            <ul className="space-y-1.5">
              {d.chits.map((c) => (
                <li key={c.userId} className="flex items-center gap-3 text-sm">
                  <span className={`flex-1 ${c.status !== "in" && c.status !== "winner" ? "line-through text-gray-400" : ""}`}>{c.name}</span>
                  <span className="text-xs text-gray-400">{c.status === "in" ? "" : c.status}</span>
                  {superAdmin && !d.winner && c.status === "in" && (
                    <ConfirmButton tone="primary" label="Pulled this name" confirm="Tap again to record" disabled={busy} onConfirm={() => act({ action: "winner", rank: r.rank, userId: c.userId })} />
                  )}
                </li>
              ))}
            </ul>
            {d.declined.length > 0 && (
              <ul className="mt-3 text-xs text-gray-500 space-y-1">
                {d.declined.map((x, i) => <li key={i}>Declined: {x.name}: {x.reason} ({x.by}, {when(x.at)})</li>)}
              </ul>
            )}
            {superAdmin && !d.winner && left.length === 0 && (
              <div className="mt-4">
                <p className="text-sm text-amber-700 mb-2">Nobody left on this squad&apos;s chits: draw the next squad for this prize (G14).</p>
                <ConfirmButton label={<><RefreshCw size={15} /> Redraw squad</>} confirm="Tap again to redraw" disabled={busy} onConfirm={() => act({ action: "redraw", rank: r.rank })} />
              </div>
            )}
          </div>

          <div>
            {d.winner ? (
              <div className="rounded-xl border border-gray-100 p-4">
                <p className="text-xs uppercase tracking-wider text-gray-400">Winner</p>
                <p className="text-lg font-semibold mt-1">{d.winner.name}</p>
                <dl className="text-sm text-gray-600 mt-2 space-y-0.5">
                  <div>Email: {d.winner.email}</div>
                  <div>WhatsApp: {d.winner.whatsapp ?? "–"}</div>
                  <div>Registration no: <span className="font-mono">{d.winner.reg ?? "–"}</span></div>
                  <div>College: {d.winner.college ?? "–"}</div>
                </dl>
                {d.winner.confirmedAt ? (
                  <p className="mt-3 text-sm text-green-700 flex items-center gap-1.5"><ShieldCheck size={15} /> ID checked, confirmed {when(d.winner.confirmedAt)}</p>
                ) : superAdmin && (
                  <div className="mt-4 space-y-3">
                    <p className="text-xs text-gray-500">Match the college ID card to the name and registration number above, and check they can travel 14–17 Jan.</p>
                    <ConfirmButton label={<><ShieldCheck size={15} /> ID checked: confirm</>} confirm="Tap again to confirm" disabled={busy} onConfirm={() => act({ action: "confirm", rank: r.rank })} />
                  </div>
                )}
                {superAdmin && d.coupons.length === 0 && (
                  <div className="mt-4 pt-4 border-t border-gray-100 flex flex-wrap gap-2 items-center">
                    <input value={reason} onChange={(e) => setReason(e.target.value.slice(0, 200))} placeholder="Why can't they take it?" className="flex-1 min-w-[180px] px-3 py-2 rounded-lg border border-gray-200 text-sm" />
                    <ConfirmButton tone="danger" label="Can't take it" confirm="Tap again: back to the chits" disabled={busy || !reason.trim()} onConfirm={() => act({ action: "decline", rank: r.rank, reason })} />
                  </div>
                )}
              </div>
            ) : (
              <p className="text-sm text-gray-400">Pull a name from the chits live, then record it here.</p>
            )}

            {d.winner?.confirmedAt && (
              <div className="mt-4 rounded-xl border border-gray-100 p-4">
                <p className="text-xs uppercase tracking-wider text-gray-400 mb-2">Coupons</p>
                {d.coupons.length === 0 && superAdmin && (
                  <div className="flex flex-wrap gap-2 items-center">
                    {needsTrip && (
                      <select value={tripId} onChange={(e) => setTripId(e.target.value)} className="px-3 py-2 rounded-lg border border-gray-200 text-sm max-w-[260px]">
                        <option value="">Prize trip…</option>
                        {trips.map((t) => <option key={t.id} value={t.id}>{t.title}</option>)}
                      </select>
                    )}
                    <ConfirmButton label={<><Ticket size={15} /> Issue coupons</>} confirm="Tap again to issue" disabled={busy || (needsTrip && !tripId)} onConfirm={() => act({ action: "coupons", rank: r.rank, tripId: needsTrip ? tripId : null })} />
                  </div>
                )}
                {d.coupons.length > 0 && (
                  <ul className="text-sm space-y-1">
                    {d.coupons.map((c) => (
                      <li key={c.code} className="flex gap-3">
                        <span className="flex-1">{c.name} {c.source.endsWith(":winner") && <b className="text-[#FF6016]">(winner)</b>}</span>
                        <span className="text-xs text-gray-500">{c.label}</span>
                        <span className="font-mono">{c.code}</span>
                        <span className="text-xs text-gray-400 w-10">{c.used ? "used" : ""}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            )}
          </div>
        </div>
      )}
    </Card>
  );
}
