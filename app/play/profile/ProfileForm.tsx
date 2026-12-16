"use client";

import { useEffect, useState, type CSSProperties, type ReactNode } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRight } from "lucide-react";
import { BRANCH_SUGGESTIONS } from "@/lib/game/profile";

type Fields = Partial<Record<"fullName" | "whatsapp" | "isMuj" | "college" | "studyYear" | "branch" | "registrationNo", string>>;

interface Form {
  fullName: string;
  whatsapp: string;
  isMuj: boolean | null;
  college: string;
  studyYear: string;
  branch: string;
  registrationNo: string;
}

const inputStyle: CSSProperties = { background: "rgba(255,255,255,0.05)", border: "1.5px solid rgba(255,255,255,0.08)" };
const inputClass = "w-full px-4 py-3.5 rounded-xl text-white text-sm outline-none placeholder:text-white/20 focus:border-[#FF6016]";

function Field({ label, error, hint, children }: { label: string; error?: string; hint?: string; children: ReactNode }) {
  return (
    <div data-invalid={error ? "true" : undefined}>
      <label className="block text-xs font-semibold text-white/50 uppercase tracking-widest mb-2">{label}</label>
      {children}
      {error ? <p className="text-xs mt-1.5" style={{ color: "#f87171" }}>{error}</p> : hint ? <p className="text-xs mt-1.5 text-white/35">{hint}</p> : null}
    </div>
  );
}

/**
 * The contest details. As a page (/play/profile, editing later) or embedded in
 * the game just before Chapter 1, where it's asked for the first time.
 */
export default function ProfileForm({ embedded = false, onSaved }: { embedded?: boolean; onSaved?: () => void }) {
  const router = useRouter();
  const [form, setForm] = useState<Form>({ fullName: "", whatsapp: "", isMuj: null, college: "", studyYear: "", branch: "", registrationNo: "" });
  const [verified, setVerified] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [fields, setFields] = useState<Fields>({});

  useEffect(() => {
    let live = true;
    fetch("/api/play/profile", { cache: "no-store" })
      .then(async (r) => {
        if (r.status === 401) { router.replace("/auth/login?callbackUrl=/play/profile"); return; }
        const p = await r.json();
        if (!live || !r.ok) { if (live) setError(p.error ?? "Couldn't load your profile."); return; }
        setForm({
          fullName: p.fullName ?? "",
          whatsapp: p.whatsapp ? String(p.whatsapp).replace(/^\+91/, "") : "",
          isMuj: p.isMuj,
          college: p.isMuj ? "" : (p.college ?? ""),
          studyYear: p.studyYear ? String(p.studyYear) : "",
          branch: p.branch ?? "",
          registrationNo: p.registrationNo ?? "",
        });
        setVerified(!!p.collegeVerified);
      })
      .catch(() => live && setError("Network error. Please refresh."))
      .finally(() => live && setLoading(false));
    return () => { live = false; };
  }, [router]);

  const set = (k: keyof Form) => (e: { target: { value: string } }) => setForm((f) => ({ ...f, [k]: e.target.value }));

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError("");
    setFields({});
    try {
      const r = await fetch("/api/play/profile", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...form, studyYear: form.studyYear ? Number(form.studyYear) : null }),
      });
      const p = await r.json();
      if (!r.ok) {
        setError(p.error ?? "Couldn't save.");
        setFields(p.fields ?? {});
        // Bring the first problem into view (on a phone it's usually off-screen).
        requestAnimationFrame(() => {
          const bad = document.querySelector<HTMLElement>('[data-invalid="true"]');
          bad?.scrollIntoView({ behavior: "smooth", block: "center" });
          bad?.querySelector<HTMLElement>("input, select")?.focus({ preventScroll: true });
        });
        return;
      }
      if (onSaved) { onSaved(); return; }
      // Back to the game (keeping a squad code they came in with). Only /play paths, never an outside URL.
      const next = new URLSearchParams(window.location.search).get("next") ?? "";
      router.push(/^\/play(\/[A-Za-z0-9-]*)?(\?join=[A-Za-z0-9]{1,8})?$/.test(next) ? next : "/play");
      router.refresh();
    } catch {
      setError("Network error. Please try again.");
    } finally {
      setSaving(false);
    }
  }

  const choice = (on: boolean): CSSProperties => ({
    background: on ? "rgba(255,96,22,0.12)" : "rgba(255,255,255,0.05)",
    border: `1.5px solid ${on ? "#FF6016" : "rgba(255,255,255,0.08)"}`,
  });

  return (
    <Wrap embedded={embedded}>
        <p className="text-xs font-bold uppercase tracking-[0.2em] mb-3" style={{ color: "#FF6016" }}>{embedded ? "One last thing" : "Last Trip Standing"}</p>
        <h1 className="text-3xl font-bold text-white mb-2" style={{ fontFamily: "'Clash Display', sans-serif" }}>{embedded ? "Before 2:13 AM." : "Before the trip begins."}</h1>
        <p className="text-white/55 text-sm mb-8">
          {embedded
            ? "So we know who survived, and where to send the Udaipur trip if your squad wins. 30 seconds. Your squad only sees your name."
            : "Tell us who you are. Your WhatsApp number is only used to reach you if you win, and other players never see it."}
        </p>

        {loading ? (
          <div className="h-40 flex items-center justify-center"><span className="w-6 h-6 border-2 border-white/20 border-t-white rounded-full animate-spin" /></div>
        ) : (
          <form onSubmit={save} className="space-y-5" noValidate>
            <Field label="Your name" error={fields.fullName} hint="Shown to your squad.">
              <input className={inputClass} style={inputStyle} value={form.fullName} onChange={set("fullName")} autoComplete="name" maxLength={60} required />
            </Field>

            <Field label="WhatsApp number" error={fields.whatsapp}>
              <div className="flex gap-2">
                <span className="px-4 py-3.5 rounded-xl text-white/50 text-sm" style={inputStyle}>+91</span>
                <input className={inputClass} style={inputStyle} value={form.whatsapp} onChange={set("whatsapp")} inputMode="tel" autoComplete="tel-national" placeholder="98765 43210" maxLength={14} required />
              </div>
            </Field>

            <Field label="Do you study at Manipal University Jaipur?" error={fields.isMuj} hint="Anyone can play. Prizes are for MUJ students.">
              <div className="grid grid-cols-2 gap-3">
                {([true, false] as const).map((v) => (
                  <button key={String(v)} type="button" onClick={() => setForm((f) => ({ ...f, isMuj: v }))}
                    className="py-3.5 rounded-xl text-sm font-semibold text-white" style={choice(form.isMuj === v)} aria-pressed={form.isMuj === v}>
                    {v ? "Yes, MUJ" : "No"}
                  </button>
                ))}
              </div>
            </Field>

            {form.isMuj === true && (
              <>
                <div className="grid grid-cols-2 gap-3">
                  <Field label="Year" error={fields.studyYear}>
                    <select className={inputClass} style={inputStyle} value={form.studyYear} onChange={set("studyYear")} required>
                      <option value="">Pick</option>
                      {[1, 2, 3, 4, 5].map((y) => <option key={y} value={y}>Year {y}</option>)}
                    </select>
                  </Field>
                  <Field label="Branch" error={fields.branch}>
                    <input className={inputClass} style={inputStyle} value={form.branch} onChange={set("branch")} list="ltd-branches" maxLength={80} required />
                    <datalist id="ltd-branches">{BRANCH_SUGGESTIONS.map((b) => <option key={b} value={b} />)}</datalist>
                  </Field>
                </div>
                <Field label="Registration number" error={fields.registrationNo}
                  hint={verified ? "Verified by MysTrip. Can't be changed." : "As on your college ID. Winners show their ID to claim the prize."}>
                  <input className={inputClass} style={inputStyle} value={form.registrationNo} onChange={set("registrationNo")} autoCapitalize="characters" maxLength={24} disabled={verified} required />
                </Field>
              </>
            )}

            {form.isMuj === false && (
              <Field label="College (optional)" error={fields.college}>
                <input className={inputClass} style={inputStyle} value={form.college} onChange={set("college")} maxLength={80} />
              </Field>
            )}

            {error && (
              <div className="px-4 py-3 rounded-xl text-sm" style={{ background: "rgba(239,68,68,0.08)", border: "1.5px solid rgba(239,68,68,0.2)", color: "#f87171" }}>{error}</div>
            )}

            <button type="submit" disabled={saving}
              className="w-full py-4 rounded-xl font-bold text-white flex items-center justify-center gap-2 disabled:opacity-70 active:scale-95 transition-all"
              style={{ background: "#FF6016" }}>
              {saving ? <span className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" /> : <>{embedded ? "Start Chapter 1" : "Save and continue"} <ArrowRight size={16} /></>}
            </button>
            <p className="text-xs text-white/30 text-center">
              See what we collect and why in our <Link href="/privacy" className="underline">privacy policy</Link>.
            </p>
          </form>
        )}
    </Wrap>
  );
}

function Wrap({ embedded, children }: { embedded: boolean; children: ReactNode }) {
  if (embedded) return <div className="py-6 lts-rise">{children}</div>;
  return (
    <main className="min-h-screen flex justify-center px-6 py-20" style={{ background: "#0B1210" }}>
      <div className="max-w-md w-full">{children}</div>
    </main>
  );
}
