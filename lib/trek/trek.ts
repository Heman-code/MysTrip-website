// Annual Himalayan Trek, January 2027: the facts, the money rules and the form
// validation. Pure, shared by the page, the API (authoritative) and the admin.

import { normaliseRegistrationNo, normaliseWhatsapp } from "@/lib/game/profile";

export const TREK = {
  id: "himalayan-2027",
  path: "/himalayan-trek",
  title: "Kuari Pass + Pangarchulla Peak",
  startDate: "2027-01-22",
  seats: 15, // also a CHECK in migration 0003
  price: 14999,
  deposit: 4000,
  balance: 10999,
  /** The balance must be in before 17 January, IST. */
  balanceDue: Date.parse("2027-01-17T00:00:00+05:30"),
  termsVersion: "2026-12-25",
} as const;

export const WHATSAPP_URL = "https://wa.me/918822068322";

// ─── Money ───────────────────────────────────────────────────────────────────

export type PayKind = "deposit" | "balance" | "full";
export type PayStatus = "pending" | "verified" | "rejected";
export interface PaymentLike { kind: PayKind; amount: number; status: PayStatus }

export const AMOUNT: Record<PayKind, number> = { deposit: TREK.deposit, balance: TREK.balance, full: TREK.price };
export const KIND_LABEL: Record<PayKind, string> = { deposit: "Booking amount", balance: "Balance", full: "Full payment" };

export type MoneyState = "unpaid" | "part" | "full";

/** Only payments an admin has verified count as paid. */
export function money(payments: PaymentLike[]) {
  const sum = (s: PayStatus) => payments.filter((p) => p.status === s).reduce((t, p) => t + p.amount, 0);
  const paid = sum("verified");
  const state: MoneyState = paid >= TREK.price ? "full" : paid > 0 ? "part" : "unpaid";
  return { paid, checking: sum("pending"), due: Math.max(TREK.price - paid, 0), state };
}

/** What can be paid next. Rejected payments don't count, so they can be sent again. */
export function payOptions(payments: PaymentLike[], now: number): PayKind[] {
  const live = new Set(payments.filter((p) => p.status !== "rejected").map((p) => p.kind));
  if (live.has("full")) return [];
  if (live.has("deposit")) return live.has("balance") ? [] : ["balance"];
  if (live.has("balance")) return ["deposit"];
  return now < TREK.balanceDue ? ["deposit", "full"] : ["full"];
}

// ─── Form ────────────────────────────────────────────────────────────────────

export const YEARS: [number, string][] = [[1, "1st year"], [2, "2nd year"], [3, "3rd year"], [4, "4th year"], [5, "5th year"], [6, "Postgraduate"]];
export const GENDERS = ["Female", "Male", "Other", "Prefer not to say"];
export const BLOOD_GROUPS = ["A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-", "Don't know"];
export const EXPERIENCE: Record<string, string> = {
  first: "This is my first trek",
  day: "I've done day treks",
  multiday: "I've done a multi-day trek",
  snow: "I've trekked in snow or above 10,000 ft",
};
export const FITNESS: Record<string, string> = {
  ready: "Yes, comfortably",
  close: "Almost, I'm training for it",
  not_yet: "Not yet",
};
export const GEAR = ["Trekking shoes", "Trekking poles", "Padded jacket", "Trek pants", "Waterproof gloves"];

export const CONDITIONS =
  "heart or blood pressure problems, asthma or any lung condition, epilepsy or fainting, diabetes, a bleeding disorder, altitude sickness on an earlier trip, pregnancy, or a surgery, fracture or serious joint injury in the last year";

export const PROMISES: { key: string; text: string }[] = [
  { key: "honest", text: "My health answers are true and complete. I'm not hiding any condition, injury, medicine or allergy from MysTrip, and I'll tell the team if anything changes before we leave." },
  { key: "fit", text: "I'm physically and mentally fit for a moderate-to-difficult winter trek, including a 2 AM summit start in snow and sub-zero cold." },
  { key: "parents", text: "My parents or guardian know about this trek: the dates, the route and the risks. They've agreed to me going, and MysTrip can call them." },
  { key: "risk", text: "I understand that high-altitude trekking carries real risks, including altitude sickness, frostbite, falls and sudden weather, and I'm choosing to take them." },
  { key: "leader", text: "On the mountain, the trek leader's decision is final, including turning back, changing the route or sending me down. The summit isn't guaranteed." },
  { key: "conduct", text: "No smoking, alcohol or drugs at any point on the trip, no wandering off alone, and no harassment of any kind." },
  { key: "payment", text: "I've read the payment and cancellation terms on this page, and I agree to them and to MysTrip's Terms." },
];

export interface TrekForm {
  fullName: string;
  whatsapp: string;
  registrationNo: string;
  studyYear: string;
  branch: string;
  dateOfBirth: string;
  gender: string;
  bloodGroup: string;
  guardianName: string;
  guardianPhone: string;
  experience: string;
  fitness: string;
  hasCondition: boolean | null;
  medicalNotes: string;
  allergies: string;
  gear: string[];
  gearNotes: string;
  promises: string[];
}
export type FormErrors = Partial<Record<keyof TrekForm, string>>;

const text = (v: unknown) => (typeof v === "string" ? v.normalize("NFKC").trim() : "");
const line = (v: unknown) => text(v).replace(/\s+/g, " ");
const NAME_OK = /^\p{L}[\p{L}\p{M} .'-]{1,79}$/u;

/** A parent may have a foreign number; those need the + and country code. */
function normaliseAnyPhone(v: unknown): string | null {
  const indian = normaliseWhatsapp(v);
  if (indian) return indian;
  const s = line(v).replace(/[\s\-()]/g, "");
  return /^\+(?!91)[1-9]\d{7,14}$/.test(s) ? s : null;
}

/** Whole years old on a date (both YYYY-MM-DD). */
export function ageOn(dob: string, on: string): number {
  const [y, m, d] = dob.split("-").map(Number);
  const [Y, M, D] = on.split("-").map(Number);
  return Y - y - (M < m || (M === m && D < d) ? 1 : 0);
}

export function validateTrekForm(input: Record<string, unknown>) {
  const errors: FormErrors = {};

  const fullName = line(input.fullName);
  if (!NAME_OK.test(fullName)) errors.fullName = "Enter your full name.";
  const whatsapp = normaliseWhatsapp(input.whatsapp);
  if (!whatsapp) errors.whatsapp = "Enter a 10-digit Indian mobile number.";
  const registrationNo = normaliseRegistrationNo(input.registrationNo);
  if (!registrationNo) errors.registrationNo = "Enter it as it appears on your college ID.";
  const studyYear = Number(input.studyYear);
  if (!YEARS.some(([y]) => y === studyYear)) errors.studyYear = "Pick your year.";
  const branch = line(input.branch);
  if (branch.length < 2 || branch.length > 100) errors.branch = "Enter your course and branch.";

  const dateOfBirth = text(input.dateOfBirth);
  const parsed = /^\d{4}-\d{2}-\d{2}$/.test(dateOfBirth) ? new Date(`${dateOfBirth}T00:00:00Z`) : null;
  const real = parsed && !Number.isNaN(parsed.getTime()) && parsed.toISOString().startsWith(dateOfBirth);
  const age = real ? ageOn(dateOfBirth, TREK.startDate) : -1;
  if (age < 15 || age > 70) errors.dateOfBirth = "Check your date of birth.";

  const gender = text(input.gender);
  if (!GENDERS.includes(gender)) errors.gender = "Pick one.";
  const bloodGroup = text(input.bloodGroup);
  if (!BLOOD_GROUPS.includes(bloodGroup)) errors.bloodGroup = "Pick one.";
  const guardianName = line(input.guardianName);
  if (!NAME_OK.test(guardianName)) errors.guardianName = "Enter your parent or guardian's name.";
  const guardianPhone = normaliseAnyPhone(input.guardianPhone);
  if (!guardianPhone) errors.guardianPhone = "Enter a valid number. Outside India, start with + and the country code.";
  else if (guardianPhone === whatsapp) errors.guardianPhone = "This has to be a different number from yours.";

  const experience = text(input.experience);
  if (!Object.hasOwn(EXPERIENCE, experience)) errors.experience = "Pick one.";
  const fitness = text(input.fitness);
  if (!Object.hasOwn(FITNESS, fitness)) errors.fitness = "Pick one.";
  if (typeof input.hasCondition !== "boolean") errors.hasCondition = "Answer yes or no.";
  const hasCondition = input.hasCondition === true;
  const medicalNotes = text(input.medicalNotes);
  if (hasCondition && medicalNotes.length < 5) errors.medicalNotes = "Tell us what it is and any medicine you take.";
  else if (medicalNotes.length > 1000) errors.medicalNotes = "Keep it under 1,000 characters.";
  const allergies = text(input.allergies);
  if (allergies.length > 500) errors.allergies = "Keep it under 500 characters.";
  const gear = Array.isArray(input.gear) ? GEAR.filter((g) => (input.gear as unknown[]).includes(g)) : [];
  const gearNotes = text(input.gearNotes);
  if (gearNotes.length > 500) errors.gearNotes = "Keep it under 500 characters.";
  const ticked = Array.isArray(input.promises) ? (input.promises as unknown[]) : [];
  if (!PROMISES.every((p) => ticked.includes(p.key))) errors.promises = "Read and tick every line to continue.";

  if (Object.keys(errors).length) return { ok: false as const, errors };
  return {
    ok: true as const,
    value: {
      fullName, whatsapp: whatsapp!, registrationNo: registrationNo!, studyYear, branch, dateOfBirth, gender, bloodGroup,
      guardianName, guardianPhone: guardianPhone!, experience, fitness, hasCondition,
      medicalNotes: medicalNotes || null, allergies: allergies || null, gear, gearNotes: gearNotes || null,
    },
  };
}

// ─── What the API returns ────────────────────────────────────────────────────

export interface PaymentView extends PaymentLike { id: string; method: string; rejectReason: string | null; createdAt: string }
export interface MyTrek {
  email: string;
  seatsLeft: number;
  prefill: { fullName: string; whatsapp: string; registrationNo: string; studyYear: string; branch: string };
  registration: null | { fullName: string; removed: boolean; healthHold: boolean; gear: string[]; payments: PaymentView[]; options: PayKind[] };
  /** Only once there's something to pay: the UPI ID and a payment URI per option. */
  upi: null | { id: string; uris: Partial<Record<PayKind, string>> };
}
export interface AdminTrekRow {
  id: string; seat: number | null; email: string; fullName: string; whatsapp: string; registrationNo: string; studyYear: number; branch: string;
  dateOfBirth: string; gender: string; bloodGroup: string; guardianName: string; guardianPhone: string; experience: string; fitness: string;
  hasCondition: boolean; medicalNotes: string | null; allergies: string | null; healthClearedAt: string | null;
  gear: string[]; gearNotes: string | null; agreedAt: string; createdAt: string;
  payments: (PaymentView & { hasScreenshot: boolean })[];
}
