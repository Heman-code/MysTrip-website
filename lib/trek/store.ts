// Database access for the Himalayan trek. SERVER ONLY.

import { and, asc, eq, inArray, isNotNull, sql } from "drizzle-orm";
import { db } from "@/lib/db";
import { trekPayments, trekRegistrations, users } from "@/lib/db/schema";
import { buildUpiUri, UPI_ID } from "@/lib/upi";
import { TrekError, violated, type TrekUser } from "./http";
import { AMOUNT, KIND_LABEL, payOptions, TREK, validateTrekForm, type AdminTrekRow, type MyTrek, type PayKind } from "./trek";

const paymentCols = {
  id: trekPayments.id, registrationId: trekPayments.registrationId, kind: trekPayments.kind, amount: trekPayments.amount, status: trekPayments.status,
  method: trekPayments.method, rejectReason: trekPayments.rejectReason, createdAt: trekPayments.createdAt,
  // Never the image itself: 15 people's screenshots don't belong in a list query.
  hasScreenshot: sql<boolean>`${trekPayments.screenshot} is not null`,
};
type PaymentRow = { registrationId: string; createdAt: Date; hasScreenshot: boolean; id: string; kind: PayKind; amount: number; status: "pending" | "verified" | "rejected"; method: string; rejectReason: string | null };
const paymentView = (p: PaymentRow) => ({ id: p.id, kind: p.kind, amount: p.amount, status: p.status, method: p.method, rejectReason: p.rejectReason, createdAt: p.createdAt.toISOString() });

async function takenSeats(): Promise<Set<number>> {
  const rows = await db.select({ seat: trekRegistrations.seat }).from(trekRegistrations)
    .where(and(eq(trekRegistrations.trek, TREK.id), isNotNull(trekRegistrations.seat)));
  return new Set(rows.map((r) => r.seat!));
}

/** Runs `write` with a free seat; if someone else takes that seat first, tries the next one. */
async function withSeat<T>(write: (seat: number) => Promise<T>): Promise<T> {
  for (let attempt = 0; attempt <= TREK.seats; attempt++) {
    const taken = await takenSeats();
    const seat = Array.from({ length: TREK.seats }, (_, i) => i + 1).find((s) => !taken.has(s));
    if (!seat) break;
    try {
      return await write(seat);
    } catch (err) {
      if (violated(err) !== "trek_reg_seat_idx") throw err;
    }
  }
  throw new TrekError(`All ${TREK.seats} spots are taken.`, 409);
}

async function myRegistration(userId: string) {
  const [reg] = await db.select().from(trekRegistrations)
    .where(and(eq(trekRegistrations.trek, TREK.id), eq(trekRegistrations.userId, userId))).limit(1);
  if (!reg) return null;
  const payments = await db.select(paymentCols).from(trekPayments).where(eq(trekPayments.registrationId, reg.id)).orderBy(asc(trekPayments.createdAt));
  const removed = reg.seat === null;
  // Someone who declared a medical condition talks to the team before paying a non-refundable amount.
  const healthHold = reg.hasCondition && !reg.healthClearedAt;
  return { reg, payments, removed, healthHold, options: removed || healthHold ? [] : payOptions(payments, Date.now()) };
}

export async function myTrek(user: TrekUser): Promise<MyTrek> {
  const mine = await myRegistration(user.id);
  return {
    email: user.email,
    seatsLeft: mine ? 0 : TREK.seats - (await takenSeats()).size,
    prefill: {
      fullName: user.fullName, whatsapp: user.whatsapp?.replace(/^\+91/, "") ?? "", registrationNo: user.registrationNo ?? "",
      studyYear: user.studyYear ? String(user.studyYear) : "", branch: user.branch ?? "",
    },
    registration: mine && {
      fullName: mine.reg.fullName, removed: mine.removed, healthHold: mine.healthHold, gear: mine.reg.gear,
      payments: mine.payments.map(paymentView), options: mine.options,
    },
    upi: mine?.options.length
      ? { id: UPI_ID, uris: Object.fromEntries(mine.options.map((k) => [k, buildUpiUri(AMOUNT[k], `Trek ${KIND_LABEL[k]} ${mine.reg.registrationNo}`)])) }
      : null,
  };
}

export async function register(user: TrekUser, input: Record<string, unknown>) {
  const v = validateTrekForm(input);
  if (!v.ok) throw new TrekError("Please fix the highlighted answers.", 400, v.errors);
  try {
    await withSeat((seat) => db.insert(trekRegistrations).values({ ...v.value, trek: TREK.id, userId: user.id, seat, termsVersion: TREK.termsVersion }));
  } catch (err) {
    const index = violated(err);
    if (index === "trek_reg_number_idx") throw new TrekError("That registration number is already registered for this trek.", 409, { registrationNo: "Already registered. If that wasn't you, message us." });
    if (index === "trek_reg_user_idx") throw new TrekError("You've already registered. Refresh the page.", 409);
    throw err;
  }
}

export async function submitPayment(user: TrekUser, kind: unknown, screenshot: string) {
  const mine = await myRegistration(user.id);
  if (!mine) throw new TrekError("Fill in your details first.", 409);
  const option = mine.options.find((k) => k === kind);
  if (!option) throw new TrekError("That payment isn't open right now. Refresh the page to see where you stand.", 409);
  await insertPayment({ registrationId: mine.reg.id, kind: option, amount: AMOUNT[option], screenshot });
}

async function insertPayment(row: typeof trekPayments.$inferInsert) {
  try {
    await db.insert(trekPayments).values(row);
  } catch (err) {
    if (violated(err)) throw new TrekError("That payment is already recorded. Refresh the page.", 409);
    throw err;
  }
}

// ─── Admin ───────────────────────────────────────────────────────────────────

export async function adminList(): Promise<AdminTrekRow[]> {
  const regs = await db.select({ reg: trekRegistrations, email: users.email }).from(trekRegistrations)
    .innerJoin(users, eq(trekRegistrations.userId, users.id))
    .where(eq(trekRegistrations.trek, TREK.id)).orderBy(asc(trekRegistrations.createdAt));
  const payments: PaymentRow[] = regs.length
    ? await db.select(paymentCols).from(trekPayments).where(inArray(trekPayments.registrationId, regs.map((r) => r.reg.id))).orderBy(asc(trekPayments.createdAt))
    : [];
  return regs.map(({ reg, email }) => ({
    id: reg.id, seat: reg.seat, email, fullName: reg.fullName, whatsapp: reg.whatsapp, registrationNo: reg.registrationNo, studyYear: reg.studyYear,
    branch: reg.branch, dateOfBirth: reg.dateOfBirth, gender: reg.gender, bloodGroup: reg.bloodGroup, guardianName: reg.guardianName,
    guardianPhone: reg.guardianPhone, experience: reg.experience, fitness: reg.fitness, hasCondition: reg.hasCondition, medicalNotes: reg.medicalNotes,
    allergies: reg.allergies, healthClearedAt: reg.healthClearedAt?.toISOString() ?? null, gear: reg.gear, gearNotes: reg.gearNotes,
    agreedAt: reg.agreedAt.toISOString(), createdAt: reg.createdAt.toISOString(),
    payments: payments.filter((p) => p.registrationId === reg.id).map((p) => ({ ...paymentView(p), hasScreenshot: p.hasScreenshot })),
  }));
}

export async function adminRegistrationAction(adminId: string, id: string, action: unknown, kind: unknown) {
  const mine = and(eq(trekRegistrations.id, id), eq(trekRegistrations.trek, TREK.id));
  const [reg] = await db.select({ seat: trekRegistrations.seat }).from(trekRegistrations).where(mine).limit(1);
  if (!reg) throw new TrekError("Not found", 404);

  if (action === "remove") {
    await db.update(trekRegistrations).set({ seat: null }).where(mine);
  } else if (action === "restore") {
    if (reg.seat === null) await withSeat((seat) => db.update(trekRegistrations).set({ seat }).where(mine));
  } else if (action === "clear_health") {
    await db.update(trekRegistrations).set({ healthClearedAt: new Date() }).where(mine);
  } else if (action === "record") {
    // Money that came in outside the page (cash, a direct UPI transfer).
    const payments = await db.select(paymentCols).from(trekPayments).where(eq(trekPayments.registrationId, id));
    // An admin may still accept a late booking amount, so the deadline doesn't apply here.
    const option = payOptions(payments, 0).find((k) => k === kind);
    if (!option) throw new TrekError("That payment is already recorded or waiting for review.", 409);
    await insertPayment({ registrationId: id, kind: option, amount: AMOUNT[option], status: "verified", method: "manual", reviewedBy: adminId, reviewedAt: new Date() });
  } else {
    throw new TrekError("Invalid action");
  }
}

export async function adminPaymentAction(adminId: string, id: string, action: unknown, reason: unknown) {
  const next = action === "verify" ? "verified" : action === "reject" ? "rejected" : action === "reopen" ? "pending" : null;
  if (!next) throw new TrekError("Invalid action");
  // Conditional, so two admins acting at once can't undo each other.
  const from = next === "pending" ? inArray(trekPayments.status, ["verified", "rejected"]) : eq(trekPayments.status, "pending");
  let done: { id: string }[];
  try {
    done = await db.update(trekPayments).set({
      status: next,
      rejectReason: next === "rejected" && typeof reason === "string" ? reason.trim().slice(0, 200) || null : null,
      reviewedBy: next === "pending" ? null : adminId,
      reviewedAt: next === "pending" ? null : new Date(),
    }).where(and(eq(trekPayments.id, id), from)).returning({ id: trekPayments.id });
  } catch (err) {
    if (violated(err)) throw new TrekError("They've sent this payment again since. Review the newer one.", 409);
    throw err;
  }
  if (!done.length) throw new TrekError("Someone already reviewed this payment. Refresh to see the latest.", 409);
}

export async function paymentScreenshot(id: string): Promise<string | null> {
  const [row] = await db.select({ screenshot: trekPayments.screenshot }).from(trekPayments).where(eq(trekPayments.id, id)).limit(1);
  return row?.screenshot ?? null;
}
