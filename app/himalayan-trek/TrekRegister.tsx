"use client";

import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRight, Check, Clock, Copy, Upload } from "lucide-react";
import { formatCurrency } from "@/lib/utils";
import {
  AMOUNT, BLOOD_GROUPS, CONDITIONS, EXPERIENCE, FITNESS, GEAR, GENDERS, KIND_LABEL, money, PROMISES, TREK, validateTrekForm, WHATSAPP_URL, YEARS,
  type FormErrors, type MyTrek, type PayKind, type TrekForm,
} from "@/lib/trek/trek";

const LOGIN = `/auth/login?callbackUrl=${encodeURIComponent(TREK.path + "#register")}`;
const control = "w-full px-4 py-3.5 rounded-xl text-white text-base sm:text-sm outline-none bg-white/5 border-[1.5px] border-white/15 placeholder:text-white/35 focus:border-[#FF6016] [color-scheme:dark]";
const primary = "w-full py-4 rounded-xl font-bold text-white transition-opacity hover:opacity-90 disabled:opacity-50 flex items-center justify-center gap-2";
const orange = { background: "#FF6016" };

const EMPTY: TrekForm = {
  fullName: "", whatsapp: "", registrationNo: "", studyYear: "", branch: "", dateOfBirth: "", gender: "", bloodGroup: "", guardianName: "", guardianPhone: "",
  experience: "", fitness: "", hasCondition: null, medicalNotes: "", allergies: "", gear: [], gearNotes: "", promises: [],
};
const STEPS: { title: string; intro: string; fields: (keyof TrekForm)[] }[] = [
  { title: "First, who are you?", intro: "Fill these in as they appear on your ID. We need these for permits, stays and emergencies.", fields: ["fullName", "whatsapp", "registrationNo", "studyYear", "branch", "dateOfBirth", "gender", "bloodGroup", "guardianName", "guardianPhone"] },
  { title: "Now be honest with us", intro: "Health, fitness and gear. Only the MysTrip team and your trek leaders see this, and it's how we look after all 15 of you.", fields: ["experience", "fitness", "hasCondition", "medicalNotes", "allergies", "gear", "gearNotes"] },
  { title: "Promise us this", intro: "Read each line slowly and tick it only if it's true.", fields: ["promises"] },
];

/** Shrinks a screenshot in the browser: a 4 MB photo becomes ~200 KB, still readable. */
async function shrink(file: File): Promise<string> {
  const url = URL.createObjectURL(file);
  try {
    const img = new window.Image();
    img.src = url;
    await img.decode();
    const scale = Math.min(1, 1600 / Math.max(img.naturalWidth, img.naturalHeight));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(img.naturalWidth * scale);
    canvas.height = Math.round(img.naturalHeight * scale);
    const ctx = canvas.getContext("2d")!;
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL("image/jpeg", 0.8);
  } finally {
    URL.revokeObjectURL(url);
  }
}

export default function TrekRegister() {
  const [me, setMe] = useState<MyTrek | "loading" | "signed-out" | "error">("loading");
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let live = true;
    fetch("/api/trek", { cache: "no-store" })
      .then(async (r) => {
        const next = r.status === 401 ? "signed-out" as const : r.ok ? ((await r.json()) as MyTrek) : "error" as const;
        if (live) setMe(next);
      })
      .catch(() => live && setMe("error"));
    return () => { live = false; };
  }, [attempt]);

  if (me === "loading") return <Panel title="Register"><p className="text-white/60" role="status">Loading your registration…</p></Panel>;
  if (me === "error") {
    return (
      <Panel title="Register">
        <p className="text-white/70 mb-6">We couldn&apos;t load your registration. Check your connection and try again.</p>
        <button className={primary} style={orange} onClick={() => { setMe("loading"); setAttempt((n) => n + 1); }}>Try again</button>
      </Panel>
    );
  }
  if (me === "signed-out") {
    return (
      <Panel title="You in, or you in?">
        <p className="text-white/70 mb-6 leading-relaxed">Sign in to lock your spot. You&apos;ll come back to this same page to pay your balance and see when we&apos;ve confirmed your payment.</p>
        <Link href={LOGIN} className={primary} style={orange}>Sign in or create an account <ArrowRight size={16} /></Link>
      </Panel>
    );
  }
  if (me.registration) return <Status me={me} reg={me.registration} onChange={setMe} />;
  if (me.seatsLeft <= 0) {
    return <Panel title="All 15 spots are taken"><p className="text-white/70 leading-relaxed">If you were selected and haven&apos;t registered yet, message us on WhatsApp and we&apos;ll sort it out.</p></Panel>;
  }
  return <Form me={me} onDone={setMe} />;
}

function Panel({ title, children }: { title: string; children: ReactNode }) {
  return <div><h2 className="text-3xl sm:text-4xl font-bold leading-tight mb-4">{title}</h2>{children}</div>;
}

function ErrorBox({ children }: { children: ReactNode }) {
  return <p role="alert" className="px-4 py-3 rounded-xl text-sm" style={{ background: "rgba(239,68,68,0.1)", border: "1.5px solid rgba(239,68,68,0.3)", color: "#fca5a5" }}>{children}</p>;
}

// ─── The form ────────────────────────────────────────────────────────────────

function Form({ me, onDone }: { me: MyTrek; onDone: (m: MyTrek) => void }) {
  const [form, setForm] = useState<TrekForm>({ ...EMPTY, ...me.prefill });
  const [step, setStep] = useState(0);
  const [errors, setErrors] = useState<FormErrors>({});
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const top = useRef<HTMLDivElement>(null);
  const router = useRouter();

  const set = <K extends keyof TrekForm>(k: K, v: TrekForm[K]) => {
    setForm((f) => ({ ...f, [k]: v }));
    setErrors((e) => ({ ...e, [k]: undefined }));
  };
  const input = (k: "fullName" | "whatsapp" | "registrationNo" | "branch" | "dateOfBirth" | "guardianName" | "guardianPhone") => ({
    value: form[k], onChange: (e: { target: { value: string } }) => set(k, e.target.value), className: control,
  });
  const goTo = (n: number) => {
    setStep(n);
    requestAnimationFrame(() => top.current?.scrollIntoView({ behavior: "smooth", block: "start" }));
  };
  const showErrors = (all: FormErrors) => {
    setErrors(all);
    requestAnimationFrame(() => {
      const bad = document.querySelector<HTMLElement>('#register [data-invalid="true"]');
      bad?.scrollIntoView({ behavior: "smooth", block: "center" });
      bad?.querySelector<HTMLElement>("input, select, textarea")?.focus({ preventScroll: true });
    });
  };

  const next = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    const v = validateTrekForm({ ...form });
    const all: FormErrors = v.ok ? {} : v.errors;
    const here = Object.fromEntries(STEPS[step].fields.filter((f) => all[f]).map((f) => [f, all[f]]));
    if (Object.keys(here).length) return showErrors(here);
    if (step < STEPS.length - 1) return goTo(step + 1);

    setSaving(true);
    try {
      const r = await fetch("/api/trek", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(form) });
      const data = await r.json();
      if (r.ok) return onDone(data);
      if (r.status === 401) return router.push(LOGIN);
      setError(data.error ?? "Couldn't save. Please try again.");
      const fields: FormErrors = data.fields ?? {};
      const at = STEPS.findIndex((s) => s.fields.some((f) => fields[f]));
      if (at >= 0) { setStep(at); showErrors(fields); }
    } catch {
      setError("Network error. Your answers are still here, so just try again.");
    } finally {
      setSaving(false);
    }
  };

  const s = STEPS[step];
  return (
    <div ref={top} className="scroll-mt-24">
      <p className="text-sm font-semibold mb-2" style={{ color: "#FFB001" }}>Step {step + 1} of 4</p>
      <div className="flex gap-1.5 mb-6" aria-hidden>{[0, 1, 2, 3].map((i) => <span key={i} className="h-1 flex-1 rounded-full" style={{ background: i <= step ? "#FF6016" : "rgba(255,255,255,0.15)" }} />)}</div>
      <Panel title={s.title}><p className="text-white/70 leading-relaxed">{s.intro}</p></Panel>

      <form onSubmit={next} noValidate className="mt-8 space-y-6">
        {step === 0 && (
          <>
            <Field label="Full name" error={errors.fullName}>{(id) => <input id={id} autoComplete="name" {...input("fullName")} />}</Field>
            <p className="text-sm text-white/60">Registering as <span className="text-white">{me.email}</span></p>
            <Field label="WhatsApp number" error={errors.whatsapp}>{(id) => <input id={id} type="tel" autoComplete="tel" placeholder="98765 43210" {...input("whatsapp")} />}</Field>
            <div className="grid sm:grid-cols-2 gap-6">
              <Field label="College registration number" error={errors.registrationNo}>{(id) => <input id={id} autoCapitalize="characters" {...input("registrationNo")} />}</Field>
              <Field label="Year of study" error={errors.studyYear}>{(id) => <Select id={id} value={form.studyYear} onChange={(v) => set("studyYear", v)} options={YEARS.map(([y, l]) => [String(y), l])} />}</Field>
              <Field label="Course and branch" error={errors.branch}>{(id) => <input id={id} placeholder="B.Tech CSE" {...input("branch")} />}</Field>
              <Field label="Date of birth" error={errors.dateOfBirth}>{(id) => <input id={id} type="date" {...input("dateOfBirth")} />}</Field>
              <Field label="Gender" hint="For sharing rooms and tents" error={errors.gender}>{(id) => <Select id={id} value={form.gender} onChange={(v) => set("gender", v)} options={GENDERS.map((g) => [g, g])} />}</Field>
              <Field label="Blood group" error={errors.bloodGroup}>{(id) => <Select id={id} value={form.bloodGroup} onChange={(v) => set("bloodGroup", v)} options={BLOOD_GROUPS.map((g) => [g, g])} />}</Field>
              <Field label="Parent or guardian's name" error={errors.guardianName}>{(id) => <input id={id} {...input("guardianName")} />}</Field>
              <Field label="Their phone number" hint="Our emergency contact" error={errors.guardianPhone}>{(id) => <input id={id} type="tel" {...input("guardianPhone")} />}</Field>
            </div>
          </>
        )}

        {step === 1 && (
          <>
            <Choices legend="Have you trekked before?" error={errors.experience} value={form.experience} onChange={(v) => set("experience", v)} options={Object.entries(EXPERIENCE)} />
            <Choices legend="Can you jog 5 km in about 40 minutes today?" error={errors.fitness} value={form.fitness} onChange={(v) => set("fitness", v)} options={Object.entries(FITNESS)}
              hint={form.fitness && form.fitness !== "ready" ? "Start today: jog or climb stairs most days until we leave. You'll need it on summit day." : undefined} />
            <Choices legend="Do you have, or have you had, any of these?" detail={`This means ${CONDITIONS}, or anything else a doctor would want to know before you go to 15,000 ft.`} error={errors.hasCondition}
              value={form.hasCondition === null ? "" : form.hasCondition ? "yes" : "no"} onChange={(v) => set("hasCondition", v === "yes")} options={[["no", "No, none of these"], ["yes", "Yes, I need to tell you something"]]} />
            {form.hasCondition && (
              <Field label="What is it, and do you take any medicine for it?" hint="We'll talk to you before you pay anything." error={errors.medicalNotes}>
                {(id) => <textarea id={id} rows={4} value={form.medicalNotes} onChange={(e) => set("medicalNotes", e.target.value)} className={control} />}
              </Field>
            )}
            <Field label="Allergies or food needs (optional)" hint="All meals on the trek are vegetarian." error={errors.allergies}>
              {(id) => <textarea id={id} rows={2} value={form.allergies} onChange={(e) => set("allergies", e.target.value)} className={control} />}
            </Field>
            <fieldset>
              <legend className="font-semibold">Want us to arrange any rental gear? (optional)</legend>
              <p className="text-sm text-white/60 mt-1 mb-3">Rent isn&apos;t part of the trek cost. Leave this blank if you have your own gear or will rent on the spot.</p>
              <div className="grid sm:grid-cols-2 gap-2.5">
                {GEAR.map((g) => (
                  <Tick key={g} type="checkbox" checked={form.gear.includes(g)} onChange={(on) => set("gear", on ? [...form.gear, g] : form.gear.filter((x) => x !== g))}>{g}</Tick>
                ))}
              </div>
            </fieldset>
            <Field label="Sizes, or anything else you need (optional)" error={errors.gearNotes}>
              {(id) => <input id={id} placeholder="Shoes UK 9, jacket L" value={form.gearNotes} onChange={(e) => set("gearNotes", e.target.value)} className={control} />}
            </Field>
          </>
        )}

        {step === 2 && (
          <fieldset data-invalid={errors.promises ? "true" : undefined} className="space-y-2.5">
            <legend className="sr-only">Your promises</legend>
            {PROMISES.map((p) => (
              <Tick key={p.key} type="checkbox" checked={form.promises.includes(p.key)} onChange={(on) => set("promises", on ? [...form.promises, p.key] : form.promises.filter((x) => x !== p.key))}>{p.text}</Tick>
            ))}
            <p className="text-sm text-white/60 pt-2">
              Read the <a href="#terms" className="underline underline-offset-4 text-white">trek terms</a>, <Link href="/terms" target="_blank" className="underline underline-offset-4 text-white">MysTrip&apos;s Terms</Link> and
              our <Link href="/privacy" target="_blank" className="underline underline-offset-4 text-white">Privacy Policy</Link>.
            </p>
            {errors.promises && <p role="alert" className="text-sm" style={{ color: "#fca5a5" }}>{errors.promises}</p>}
          </fieldset>
        )}

        {error && <ErrorBox>{error}</ErrorBox>}
        <div className="flex gap-3">
          {step > 0 && <button type="button" onClick={() => { setError(""); goTo(step - 1); }} className="px-6 py-4 rounded-xl font-semibold text-white/80 border-[1.5px] border-white/20 hover:bg-white/5">Back</button>}
          <button type="submit" disabled={saving} className={primary} style={orange}>
            {saving ? "Saving…" : step < 2 ? <>Continue <ArrowRight size={16} /></> : form.hasCondition ? "Submit my details" : <>Agree and go to payment <ArrowRight size={16} /></>}
          </button>
        </div>
      </form>
    </div>
  );
}

function Field({ label, hint, error, children }: { label: string; hint?: string; error?: string; children: (id: string) => ReactNode }) {
  const id = useId();
  return (
    <div data-invalid={error ? "true" : undefined}>
      <label htmlFor={id} className="block font-semibold mb-2">{label}</label>
      {children(id)}
      {error ? <p role="alert" className="text-sm mt-1.5" style={{ color: "#fca5a5" }}>{error}</p> : hint ? <p className="text-sm mt-1.5 text-white/60">{hint}</p> : null}
    </div>
  );
}

function Select({ id, value, onChange, options }: { id: string; value: string; onChange: (v: string) => void; options: [string, string][] }) {
  return (
    <select id={id} value={value} onChange={(e) => onChange(e.target.value)} className={control}>
      <option value="" disabled>Choose…</option>
      {options.map(([v, l]) => <option key={v} value={v} className="text-black">{l}</option>)}
    </select>
  );
}

function Tick({ type, name, checked, onChange, children }: { type: "checkbox" | "radio"; name?: string; checked: boolean; onChange: (on: boolean) => void; children: ReactNode }) {
  return (
    <label className="flex items-start gap-3 rounded-xl px-4 py-3.5 cursor-pointer border-[1.5px] transition-colors focus-within:border-[#FF6016]"
      style={checked ? { background: "rgba(255,96,22,0.12)", borderColor: "#FF6016" } : { background: "rgba(255,255,255,0.03)", borderColor: "rgba(255,255,255,0.15)" }}>
      <input type={type} name={name} checked={checked} onChange={(e) => onChange(e.target.checked)} className="mt-0.5 w-[18px] h-[18px] flex-shrink-0 accent-[#FF6016]" />
      <span className="text-sm text-white/85 leading-relaxed">{children}</span>
    </label>
  );
}

function Choices({ legend, detail, hint, error, value, onChange, options }: { legend: string; detail?: string; hint?: string; error?: string; value: string; onChange: (v: string) => void; options: [string, string][] }) {
  const name = useId();
  return (
    <fieldset data-invalid={error ? "true" : undefined}>
      <legend className="font-semibold">{legend}</legend>
      {detail && <p className="text-sm text-white/70 mt-1 leading-relaxed">{detail}</p>}
      <div className="mt-3 grid gap-2.5">{options.map(([v, l]) => <Tick key={v} type="radio" name={name} checked={value === v} onChange={() => onChange(v)}>{l}</Tick>)}</div>
      {error ? <p role="alert" className="text-sm mt-1.5" style={{ color: "#fca5a5" }}>{error}</p> : hint ? <p className="text-sm mt-2 text-white/70">{hint}</p> : null}
    </fieldset>
  );
}

// ─── After registering: where you stand, and paying ──────────────────────────

function Status({ me, reg, onChange }: { me: MyTrek; reg: NonNullable<MyTrek["registration"]>; onChange: (m: MyTrek) => void }) {
  const m = money(reg.payments);
  const first = reg.fullName.split(" ")[0];

  if (reg.removed) return <Panel title="Your registration isn't active"><p className="text-white/70 leading-relaxed">Message us on WhatsApp if you think that&apos;s a mistake.</p></Panel>;
  if (reg.healthHold) {
    return (
      <Panel title={`Thanks for being honest, ${first}`}>
        <p className="text-white/75 leading-relaxed mb-6">We&apos;ve saved your details and we&apos;re holding your spot. Because you told us about a medical condition, we want to talk to you before you pay. Message us now, or wait for our call. Payment opens on this page once we&apos;ve spoken.</p>
        <a href={WHATSAPP_URL} target="_blank" rel="noopener noreferrer" className={primary} style={orange}>Message the team on WhatsApp</a>
      </Panel>
    );
  }

  const title = m.state === "full" ? `See you at the MUJ gate, ${first}` : m.state === "part" ? `You're going to the Himalaya, ${first}` : m.checking ? "We're checking your payment" : `One last step, ${first}`;
  const body =
    m.state === "full" ? "You've paid in full and your place on the trek is confirmed. We leave early on 22 January. Until then: train, break in those shoes, and warn your family about the photos."
    : m.checking ? "We usually confirm within 24 hours. You don't need to pay this again. Come back to this page to see the update."
    : m.state === "part" ? `Your spot is booked. Pay the remaining ${formatCurrency(m.due)} before 17 January and you're all set.`
    : "Your details are saved. Pay to book your spot, and it's really happening.";
  // Newest last; a rejected payment is only worth showing until it's been sent again.
  const shown = reg.payments.filter((p, i) => p.status !== "rejected" || !reg.payments.slice(i + 1).some((q) => q.status !== "rejected"));

  return (
    <div>
      <Panel title={title}><p className="text-white/75 leading-relaxed">{body}</p></Panel>
      <div className="mt-8 rounded-2xl p-5 sm:p-6 bg-white/5 border border-white/10">
        <div className="flex justify-between items-baseline gap-4">
          <p><span className="text-2xl font-bold" style={{ fontFamily: "'Clash Display', sans-serif" }}>{formatCurrency(m.paid)}</span> <span className="text-white/60">confirmed</span></p>
          <p className="text-white/60 text-sm">of {formatCurrency(TREK.price)}</p>
        </div>
        <div className="mt-3 h-2 rounded-full bg-white/10 overflow-hidden flex" aria-hidden>
          <span style={{ width: `${(m.paid / TREK.price) * 100}%`, background: "#10b981" }} />
          <span style={{ width: `${(m.checking / TREK.price) * 100}%`, background: "#FFB001" }} />
        </div>
        {shown.length > 0 && (
          <ul className="mt-5 space-y-3">
            {shown.map((p) => (
              <li key={p.id} className="text-sm">
                <div className="flex justify-between gap-4">
                  <span>{KIND_LABEL[p.kind]}, {formatCurrency(p.amount)}</span>
                  <span className="font-semibold inline-flex items-center gap-1.5 flex-shrink-0" style={{ color: p.status === "verified" ? "#34d399" : p.status === "pending" ? "#FFB001" : "#fca5a5" }}>
                    {p.status === "verified" ? <><Check size={14} /> Confirmed</> : p.status === "pending" ? <><Clock size={14} /> Being checked</> : "Not accepted"}
                  </span>
                </div>
                {p.status === "rejected" && <p className="mt-1 text-white/70">{p.rejectReason ? `Reason: ${p.rejectReason}. ` : "We couldn't match this payment. "}Send it again below, or message us.</p>}
              </li>
            ))}
          </ul>
        )}
      </div>
      {me.upi && reg.options.length > 0 && <Pay key={reg.options.join()} options={reg.options} upi={me.upi} onDone={onChange} />}
      {reg.gear.length > 0 && <p className="mt-6 text-sm text-white/70">Gear you asked us to arrange: {reg.gear.join(", ")}. Need to change it? Message us.</p>}
    </div>
  );
}

function Pay({ options, upi, onDone }: { options: PayKind[]; upi: NonNullable<MyTrek["upi"]>; onDone: (m: MyTrek) => void }) {
  const [kind, setKind] = useState<PayKind | null>(null);
  const [qr, setQr] = useState<{ kind: PayKind; src: string } | null>(null);
  const [shot, setShot] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");
  const file = useRef<HTMLInputElement>(null);
  const uri = kind ? upi.uris[kind] : undefined;

  useEffect(() => {
    if (!kind || !uri) return;
    let live = true;
    // Drawn in the browser, so the server doesn't spend time on it.
    import("qrcode").then((q) => q.toDataURL(uri, { margin: 1, width: 440 })).then((src) => live && setQr({ kind, src })).catch(() => {});
    return () => { live = false; };
  }, [kind, uri]);

  const pick = async (f: File | undefined) => {
    setError("");
    if (!f) return;
    try {
      setShot(await shrink(f));
    } catch {
      setError("We couldn't open that file. Please choose a JPG or PNG screenshot.");
    }
  };

  const send = async () => {
    setError("");
    if (!shot) return setError("Add your payment screenshot first.");
    setSending(true);
    try {
      const r = await fetch("/api/trek/payments", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ kind, screenshot: shot }) });
      const data = await r.json();
      if (!r.ok) return setError(data.error ?? "Couldn't send it. Please try again.");
      onDone(data);
      document.getElementById("register")?.scrollIntoView({ behavior: "smooth" });
    } catch {
      setError("Network error. Don't pay again, just send the screenshot again.");
    } finally {
      setSending(false);
    }
  };

  const CHOICE: Record<"deposit" | "full", string> = {
    deposit: `Books your spot. The other ${formatCurrency(TREK.balance)} is due before 17 January.`,
    full: "One and done. Nothing left but the packing.",
  };

  return (
    <div className="mt-8">
      {/* The balance stays behind a button, so nobody who has just paid sees another QR code and pays again. */}
      {options[0] === "balance" ? !kind && (
        <button type="button" onClick={() => setKind("balance")} className={primary} style={orange}>Pay the balance, {formatCurrency(TREK.balance)}</button>
      ) : (
        <>
          <h3 className="text-xl font-bold mb-4">{options.length > 1 ? "How do you want to pay?" : "Pay to book your spot"}</h3>
          <div className="grid sm:grid-cols-2 gap-3" role="group" aria-label="Payment option">
            {options.map((k) => k !== "balance" && (
              <button key={k} type="button" aria-pressed={kind === k} onClick={() => { setKind(k); setError(""); }}
                className="text-left rounded-2xl p-5 border-[1.5px] transition-colors"
                style={kind === k ? { background: "rgba(255,96,22,0.12)", borderColor: "#FF6016" } : { background: "rgba(255,255,255,0.03)", borderColor: "rgba(255,255,255,0.15)" }}>
                <span className="block text-sm font-semibold text-white/80">{k === "deposit" ? "Book my spot" : "Pay in full"}</span>
                <span className="block text-3xl font-bold my-1" style={{ fontFamily: "'Clash Display', sans-serif" }}>{formatCurrency(AMOUNT[k])}</span>
                <span className="block text-sm text-white/70">{CHOICE[k]}</span>
              </button>
            ))}
          </div>
        </>
      )}

      {kind && (
        <div className="mt-6 rounded-2xl p-5 sm:p-6 bg-white/5 border border-white/10 space-y-5">
          <p className="font-semibold">1. Pay {formatCurrency(AMOUNT[kind])} by UPI{kind === "balance" ? ", before 17 January" : ""}</p>
          <div className="bg-white rounded-xl p-3 w-fit mx-auto min-h-[244px] min-w-[244px]">
            {qr?.kind === kind && <Image src={qr.src} alt={`UPI QR code for ${formatCurrency(AMOUNT[kind])}`} width={220} height={220} unoptimized />}
          </div>
          <p className="text-center text-sm text-white/70">The QR code already has the amount. On your phone? Copy the UPI ID and pay exactly {formatCurrency(AMOUNT[kind])}.</p>
          <div className="flex items-center gap-2 rounded-xl px-4 py-3 bg-white/5 border border-white/10">
            <span className="flex-1 text-sm font-mono break-all">{upi.id}</span>
            <button type="button" className="flex items-center gap-1.5 text-sm font-bold px-3 py-2 rounded-full flex-shrink-0" style={{ background: "rgba(255,96,22,0.15)", color: "#FF8A50" }}
              onClick={() => navigator.clipboard.writeText(upi.id).then(() => { setCopied(true); setTimeout(() => setCopied(false), 2000); }, () => {})}>
              {copied ? <Check size={14} /> : <Copy size={14} />} {copied ? "Copied" : "Copy"}
            </button>
          </div>

          <p className="font-semibold pt-2">2. Send us the payment screenshot</p>
          <input ref={file} type="file" accept="image/*" className="hidden" aria-label="Payment screenshot" onChange={(e) => { void pick(e.target.files?.[0]); e.target.value = ""; }} />
          <button type="button" onClick={() => file.current?.click()} className="w-full rounded-xl border-[1.5px] border-dashed border-white/25 hover:border-white/50 p-4 flex items-center justify-center gap-3 text-sm font-semibold">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            {shot ? <><img src={shot} alt="Your payment screenshot" className="h-20 rounded-lg" /> Change screenshot</> : <><Upload size={16} /> Choose screenshot</>}
          </button>
          {error && <ErrorBox>{error}</ErrorBox>}
          <button type="button" onClick={send} disabled={sending} className={primary} style={orange}>{sending ? "Sending…" : `I've paid ${formatCurrency(AMOUNT[kind])}, send for confirmation`}</button>
        </div>
      )}
    </div>
  );
}
