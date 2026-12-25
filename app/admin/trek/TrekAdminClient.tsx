"use client";
// Himalayan trek registrations: who's in, who has paid part, who has paid full.

import { useEffect, useState, type ReactNode } from "react";
import { AlertTriangle, Check, Copy, Download, RefreshCw } from "lucide-react";
import { formatCurrency } from "@/lib/utils";
import { ageOn, AMOUNT, EXPERIENCE, FITNESS, KIND_LABEL, money, payOptions, TREK, YEARS, type AdminTrekRow } from "@/lib/trek/trek";

const heading = { fontFamily: "'Clash Display', sans-serif" };
const btn = "px-3.5 py-2 rounded-xl text-sm font-bold disabled:opacity-50 transition-opacity hover:opacity-85";
const STATE = {
  full: { label: "Paid in full", color: "#047857", bg: "#D1FAE5" },
  part: { label: "Part paid", color: "#92400E", bg: "#FEF3C7" },
  unpaid: { label: "Not paid", color: "#991B1B", bg: "#FEE2E2" },
} as const;

type Filter = "all" | "check" | "unpaid" | "part" | "full" | "removed";
const isChecking = (r: AdminTrekRow) => r.payments.some((p) => p.status === "pending");
const onHold = (r: AdminTrekRow) => r.hasCondition && !r.healthClearedAt;
const matches: Record<Filter, (r: AdminTrekRow) => boolean> = {
  all: (r) => r.seat !== null,
  check: (r) => r.seat !== null && (isChecking(r) || onHold(r)),
  unpaid: (r) => r.seat !== null && money(r.payments).state === "unpaid",
  part: (r) => r.seat !== null && money(r.payments).state === "part",
  full: (r) => r.seat !== null && money(r.payments).state === "full",
  removed: (r) => r.seat === null,
};
const FILTERS: [Filter, string][] = [["all", "Everyone"], ["check", "Needs you"], ["unpaid", "Not paid"], ["part", "Part paid"], ["full", "Paid in full"], ["removed", "Removed"]];
const when = (iso: string) => new Date(iso).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });

export default function TrekAdminClient() {
  const [rows, setRows] = useState<AdminTrekRow[] | null>(null);
  const [filter, setFilter] = useState<Filter>("all");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [copied, setCopied] = useState(false);

  const call = async (path: string, body?: object) => {
    setBusy(true);
    setError("");
    try {
      const r = await fetch(`/api/admin/trek${path}`, body ? { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) } : { cache: "no-store" });
      const data = await r.json();
      if (r.ok) setRows(data.rows);
      else setError(data.error ?? "That didn't work. Try again.");
    } catch {
      setError("Network error. Try again.");
    } finally {
      setBusy(false);
    }
  };
  // eslint-disable-next-line react-hooks/set-state-in-effect -- first load
  useEffect(() => { void call(""); }, []);

  const going = rows?.filter(matches.all) ?? [];
  const totals = going.reduce((t, r) => { const m = money(r.payments); return { paid: t.paid + m.paid, due: t.due + m.due, checking: t.checking + m.checking }; }, { paid: 0, due: 0, checking: 0 });
  const tiles: [string, string][] = [
    ["Registered", `${going.length} / ${TREK.seats}`],
    ["Paid in full", String(going.filter(matches.full).length)],
    ["Part paid", String(going.filter(matches.part).length)],
    ["Received", formatCurrency(totals.paid)],
    ["Still to come", formatCurrency(totals.due)],
  ];
  const shown = rows?.filter(matches[filter]) ?? [];

  return (
    <div className="min-h-screen" style={{ background: "#F9F7F4" }}>
      <div style={{ background: "#0B1210" }} className="pt-20 pb-8 text-white">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
          <a href="/admin" className="text-sm text-white/60 hover:text-white">← Admin</a>
          <div className="mt-3 flex flex-wrap items-end justify-between gap-4">
            <div>
              <h1 className="text-2xl sm:text-3xl font-bold" style={heading}>Himalayan Trek</h1>
              <p className="text-sm text-white/60 mt-1">{TREK.title}, 22–27 January 2027. Balance due before 17 January.</p>
            </div>
            <div className="flex flex-wrap gap-2">
              <button className={`${btn} inline-flex items-center gap-2`} style={{ background: "#FF6016" }}
                onClick={() => navigator.clipboard.writeText(`${window.location.origin}${TREK.path}`).then(() => { setCopied(true); setTimeout(() => setCopied(false), 2000); }, () => {})}>
                {copied ? <Check size={15} /> : <Copy size={15} />} {copied ? "Copied" : "Copy registration link"}
              </button>
              <a href="/api/admin/trek?format=csv" download className={`${btn} inline-flex items-center gap-2 bg-white/10`}><Download size={15} /> CSV</a>
              <button onClick={() => call("")} disabled={busy} className={`${btn} inline-flex items-center gap-2 bg-white/10`}><RefreshCw size={15} className={busy ? "animate-spin" : ""} /> Refresh</button>
            </div>
          </div>
        </div>
      </div>

      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <dl className="grid grid-cols-2 lg:grid-cols-5 gap-3">
          {tiles.map(([label, value]) => (
            <div key={label} className="bg-white rounded-2xl border border-gray-100 p-4 flex flex-col-reverse justify-end">
              <dt className="text-sm text-gray-500">{label}</dt>
              <dd className="text-2xl font-bold text-gray-900" style={heading}>{rows ? value : "–"}</dd>
            </div>
          ))}
        </dl>
        {totals.checking > 0 && <p className="mt-3 text-sm text-gray-600">{formatCurrency(totals.checking)} is waiting for you to check. It counts as received only after you confirm it.</p>}

        <div className="mt-6 flex gap-2 overflow-x-auto no-scrollbar -mx-4 px-4 sm:mx-0 sm:px-0">
          {FILTERS.map(([f, label]) => (
            <button key={f} onClick={() => setFilter(f)} aria-pressed={filter === f} className="px-4 py-2 rounded-full text-sm font-semibold whitespace-nowrap flex-shrink-0"
              style={filter === f ? { background: "#0B1210", color: "#fff" } : { background: "#fff", color: "#4b5563", border: "1px solid #e5e7eb" }}>
              {label} ({rows?.filter(matches[f]).length ?? 0})
            </button>
          ))}
        </div>

        {error && <p role="alert" className="mt-4 px-4 py-3 rounded-xl text-sm bg-red-50 border border-red-200 text-red-800">{error}</p>}
        <div className="mt-4 space-y-4">
          {!rows && !error && <p className="text-gray-500 py-10 text-center">Loading…</p>}
          {rows && shown.length === 0 && (
            <p className="bg-white rounded-2xl border border-gray-100 p-10 text-center text-gray-500">
              {rows.length === 0 ? "No one has registered yet. Copy the registration link and send it to your 15." : "No one here."}
            </p>
          )}
          {shown.map((r) => <Person key={r.id} r={r} busy={busy} call={call} />)}
        </div>
      </div>
    </div>
  );
}

function Person({ r, busy, call }: { r: AdminTrekRow; busy: boolean; call: (path: string, body?: object) => Promise<void> }) {
  const m = money(r.payments);
  const state = STATE[m.state];
  const age = ageOn(r.dateOfBirth, TREK.startDate);
  const removed = r.seat === null;
  const act = (body: object) => call(`/${r.id}`, body);

  const confirmRecord = (kind: keyof typeof AMOUNT) => {
    if (window.confirm(`Record ${formatCurrency(AMOUNT[kind])} (${KIND_LABEL[kind].toLowerCase()}) as received from ${r.fullName}? Only do this if the money is already with you.`)) void act({ action: "record", kind });
  };

  return (
    <article className="bg-white rounded-2xl border border-gray-100 p-5 sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-gray-900">{r.fullName}</h2>
          <p className="text-sm text-gray-500">{r.registrationNo} · {YEARS.find(([y]) => y === r.studyYear)?.[1]} · {r.branch}</p>
        </div>
        <div className="sm:text-right">
          <span className="inline-block text-sm font-bold px-3 py-1 rounded-full" style={{ background: state.bg, color: state.color }}>{state.label}</span>
          <p className="text-sm text-gray-600 mt-1">{formatCurrency(m.paid)} of {formatCurrency(TREK.price)}{m.due > 0 && m.paid > 0 ? `, ${formatCurrency(m.due)} left` : ""}</p>
        </div>
      </div>

      {(r.hasCondition || age < 18) && (
        <div className="mt-4 rounded-xl px-4 py-3 text-sm bg-amber-50 border border-amber-200 text-amber-950 space-y-2">
          {age < 18 && <p className="flex gap-2"><AlertTriangle size={16} className="mt-0.5 flex-shrink-0" /> Will be {age} on departure day. Get a parent&apos;s written consent.</p>}
          {r.hasCondition && (
            <>
              <p className="flex gap-2"><AlertTriangle size={16} className="mt-0.5 flex-shrink-0" /><span><strong>Medical condition:</strong> <span className="whitespace-pre-wrap break-words">{r.medicalNotes}</span></span></p>
              {r.healthClearedAt ? <p className="pl-6">Cleared to go on {when(r.healthClearedAt)}.</p> : (
                <div className="pl-6">
                  <p className="mb-2">They can&apos;t pay until you&apos;ve spoken to them and cleared them.</p>
                  <button disabled={busy} className={`${btn} bg-amber-900 text-white`} onClick={() => window.confirm(`Clear ${r.fullName} for the trek? They'll be able to pay.`) && void act({ action: "clear_health" })}>Clear for the trek</button>
                </div>
              )}
            </>
          )}
        </div>
      )}

      {r.payments.length > 0 && (
        <ul className="mt-4 divide-y divide-gray-100 border-y border-gray-100">
          {r.payments.map((p) => (
            <li key={p.id} className="py-3 flex flex-wrap items-center gap-x-4 gap-y-3">
              {p.hasScreenshot && (
                <a href={`/api/admin/trek/payments/${p.id}/screenshot`} target="_blank" rel="noopener noreferrer" className="flex-shrink-0">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={`/api/admin/trek/payments/${p.id}/screenshot`} alt={`${r.fullName}'s ${KIND_LABEL[p.kind].toLowerCase()} screenshot, opens full size`} loading="lazy" className="w-16 h-16 object-cover rounded-lg border border-gray-200" />
                </a>
              )}
              <div className="flex-1 min-w-[180px]">
                <p className="font-semibold text-gray-900">{formatCurrency(p.amount)} <span className="font-normal text-gray-600">{KIND_LABEL[p.kind]}</span></p>
                <p className="text-sm text-gray-500">
                  {p.status === "pending" ? "Waiting for you to check" : p.status === "verified" ? (p.method === "manual" ? "Recorded by an admin" : "Confirmed") : `Rejected${p.rejectReason ? `: ${p.rejectReason}` : ""}`} · {when(p.createdAt)}
                </p>
              </div>
              {p.status === "pending" ? (
                <div className="flex gap-2">
                  <button disabled={busy} className={`${btn} text-white`} style={{ background: "#047857" }} onClick={() => call(`/payments/${p.id}`, { action: "verify" })}>Confirm {formatCurrency(p.amount)}</button>
                  <button disabled={busy} className={`${btn} bg-red-50 text-red-700`} onClick={() => {
                    const reason = window.prompt(`Why are you rejecting this payment? ${r.fullName} will see this.`, "We couldn't find this payment");
                    if (reason !== null) void call(`/payments/${p.id}`, { action: "reject", reason });
                  }}>Reject</button>
                </div>
              ) : (
                <button disabled={busy} className="text-sm font-semibold text-gray-500 underline underline-offset-4 hover:text-gray-900" onClick={() => window.confirm("Undo this and put the payment back to waiting?") && void call(`/payments/${p.id}`, { action: "reopen" })}>Undo</button>
              )}
            </li>
          ))}
        </ul>
      )}

      <dl className="mt-4 grid sm:grid-cols-2 lg:grid-cols-3 gap-x-6 gap-y-2 text-sm">
        <Info label="WhatsApp"><a className="underline underline-offset-2" target="_blank" rel="noopener noreferrer" href={`https://wa.me/${r.whatsapp.replace("+", "")}`}>{r.whatsapp}</a></Info>
        <Info label="Parent / guardian">{r.guardianName}, <a className="underline underline-offset-2" href={`tel:${r.guardianPhone}`}>{r.guardianPhone}</a></Info>
        <Info label="Email">{r.email}</Info>
        <Info label="Age, gender">{age}, {r.gender}</Info>
        <Info label="Blood group">{r.bloodGroup}</Info>
        <Info label="Trekking">{EXPERIENCE[r.experience]}</Info>
        <Info label="5 km in 40 min">{FITNESS[r.fitness]}</Info>
        <Info label="Allergies / food">{r.allergies ?? "None given"}</Info>
        <Info label="Gear to arrange">{[...r.gear, ...(r.gearNotes ? [r.gearNotes] : [])].join(", ") || "None"}</Info>
        <Info label="Agreed to all terms">{when(r.agreedAt)}</Info>
      </dl>

      <div className="mt-4 pt-4 border-t border-gray-100 flex flex-wrap items-center gap-2">
        {!removed && payOptions(r.payments, 0).map((k) => (
          <button key={k} disabled={busy} onClick={() => confirmRecord(k)} className={`${btn} bg-gray-100 text-gray-800`}>Record {formatCurrency(AMOUNT[k])} received</button>
        ))}
        {removed ? <button disabled={busy} onClick={() => act({ action: "restore" })} className={`${btn} bg-gray-900 text-white`}>Put back on the trek</button> : (
          <button disabled={busy} className={`${btn} text-red-700 sm:ml-auto`} onClick={() => window.confirm(`Remove ${r.fullName} from the trek? This frees their spot. Their details and payment records are kept, and you can put them back.`) && void act({ action: "remove" })}>Remove from trek</button>
        )}
      </div>
    </article>
  );
}

function Info({ label, children }: { label: string; children: ReactNode }) {
  return <div className="min-w-0"><dt className="text-gray-500">{label}</dt><dd className="text-gray-900 break-words">{children}</dd></div>;
}
