import { NextRequest, NextResponse } from "next/server";
import { and, eq, sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { auth } from "@/auth";
import { db } from "@/lib/db";
import { coupons, registrations, trips, users } from "@/lib/db/schema";
import { getDbTripBySlug, revalidateTripsCache } from "@/lib/db/trips";
import { claimCoupon, computeDiscount, couponFitsTrip, releaseCoupon } from "@/lib/coupons";
import { computeAmbassadorDiscount, computeCommission } from "@/lib/ambassadors";
import { getActiveAmbassadorByCode } from "@/lib/referral";
import { extractGaClientId } from "@/lib/ga4-server";

const MAX_SCREENSHOT_BASE64_LENGTH = 5_600_000; // ~4MB decoded

export async function POST(req: NextRequest) {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Please log in to register." }, { status: 401 });
  }

  const body = await req.json();
  const {
    slug,
    fullName,
    whatsappNumber,
    guardianPhone,
    collegeRegNumber,
    couponCode,
    paymentScreenshot,
  } = body ?? {};

  const trip = slug ? await getDbTripBySlug(slug) : null;
  if (!trip || !trip.registrationOpen) {
    return NextResponse.json({ error: "Registration is not open for this trip." }, { status: 400 });
  }
  if ((trip.bookedSlots ?? 0) >= trip.maxSlots) {
    return NextResponse.json({ error: "This trip is full. Please check back for the next batch." }, { status: 409 });
  }

  // Re-validate the coupon authoritatively — never trust a client-sent amount.
  // Since the QR they already paid was generated with this same discount, a
  // coupon that's gone invalid between quote and submit must fail loudly
  // rather than silently charge a different amount than what was actually paid.
  let finalAmount = Number(trip.basePrice);
  let discountAmount = 0;
  let coupon: typeof coupons.$inferSelect | null = null;
  let referralCode: string | null = null;
  let referredAmbassadorId: string | null = null;
  let referralCommissionSnapshot: number | null = null;

  if (typeof couponCode === "string" && couponCode.trim()) {
    const [found] = await db
      .select()
      .from(coupons)
      .where(eq(coupons.code, couponCode.trim().toUpperCase()))
      .limit(1);

    if (found) {
      if (found.userId !== session.user.id || found.isUsed || !couponFitsTrip(found, trip.id)) {
        return NextResponse.json(
          { error: "That coupon is no longer valid. Please go back and reapply, or continue without it." },
          { status: 409 }
        );
      }
      coupon = found;
      const result = computeDiscount(Number(trip.basePrice), found.discountPercent, Number(found.maxDiscountAmount));
      discountAmount = result.discountAmount;
      finalAmount = result.finalAmount;
    } else {
      // Not a coupon — the same input doubles as an ambassador referral code.
      const ambassador = await getActiveAmbassadorByCode(couponCode);
      if (!ambassador) {
        return NextResponse.json(
          { error: "That code is no longer valid. Please go back and reapply, or continue without it." },
          { status: 409 }
        );
      }
      const result = computeAmbassadorDiscount(Number(trip.basePrice), ambassador);
      discountAmount = result.discountAmount;
      finalAmount = result.finalAmount;
      referralCode = ambassador.referralCode;
      referredAmbassadorId = ambassador.id;
      // Snapshotted now, at the ambassador's terms as of this booking — if the
      // admin edits commission terms before this registration is confirmed,
      // the payout created at confirm time must still reflect what applied
      // when the customer actually booked, not whatever is live later.
      referralCommissionSnapshot = computeCommission(Number(trip.basePrice), result.finalAmount, ambassador);
    }
  }

  const requiredFields = { whatsappNumber, guardianPhone, collegeRegNumber };
  for (const [key, value] of Object.entries(requiredFields)) {
    if (typeof value !== "string" || !value.trim()) {
      return NextResponse.json({ error: `Missing required field: ${key}` }, { status: 400 });
    }
  }

  // A coupon that covers the whole price (the Last Trip Standing free trip)
  // leaves nothing to pay, so there's no payment screenshot to ask for.
  const nothingToPay = finalAmount === 0 && coupon !== null;
  if (!nothingToPay) {
    if (typeof paymentScreenshot !== "string" || !paymentScreenshot.startsWith("data:image/")) {
      return NextResponse.json({ error: "Please upload a payment screenshot." }, { status: 400 });
    }
    if (paymentScreenshot.length > MAX_SCREENSHOT_BASE64_LENGTH) {
      return NextResponse.json({ error: "Screenshot is too large. Please upload an image under 4MB." }, { status: 400 });
    }
  }

  const dbTripId = trip.id;

  const [existing] = await db
    .select({ id: registrations.id, bookingStatus: registrations.bookingStatus })
    .from(registrations)
    .where(and(eq(registrations.userId, session.user.id), eq(registrations.tripId, dbTripId)))
    .limit(1);

  if (existing && existing.bookingStatus !== "canceled" && existing.bookingStatus !== "refunded") {
    return NextResponse.json({ error: "You've already registered for this trip." }, { status: 409 });
  }

  if (typeof fullName === "string" && fullName.trim()) {
    await db.update(users).set({ fullName: fullName.trim() }).where(eq(users.id, session.user.id));
  }

  const gaClientId = extractGaClientId(req.cookies.get("_ga")?.value);

  // Atomically claim a slot before creating the registration — the WHERE
  // condition makes this a single conditional statement at the DB level, so
  // two people submitting for the last seat at the same instant can't both
  // succeed (the earlier plain "+1 with no condition" update, run after the
  // insert, had exactly that race).
  // The coupon is claimed first, atomically, so the same coupon can never pay
  // for two bookings (two tabs, a double tap); it's released if the seat isn't.
  if (coupon && !(await claimCoupon(coupon.id, session.user.id))) {
    return NextResponse.json(
      { error: "That coupon is no longer valid. Please go back and reapply, or continue without it." },
      { status: 409 }
    );
  }

  const [slotClaim] = await db
    .update(trips)
    .set({ bookedSlots: sql`${trips.bookedSlots} + 1` })
    .where(and(eq(trips.id, dbTripId), sql`${trips.bookedSlots} < ${trips.maxSlots}`))
    .returning({ id: trips.id });

  if (!slotClaim) {
    if (coupon) await releaseCoupon(coupon.id);
    return NextResponse.json({ error: "This trip is full. Please check back for the next batch." }, { status: 409 });
  }

  let registration: { id: string };
  try {
    [registration] = await db
      .insert(registrations)
      .values({
        userId: session.user.id,
        tripId: dbTripId,
        bookingStatus: "pending_payment",
        amount: finalAmount.toString(),
        discountApplied: discountAmount > 0,
        discountAmount: discountAmount.toString(),
        couponId: coupon?.id ?? null,
        referralCode,
        referredAmbassadorId,
        referralCommissionSnapshot: referralCommissionSnapshot !== null ? referralCommissionSnapshot.toString() : null,
        whatsappNumber: whatsappNumber.trim(),
        guardianPhone: guardianPhone.trim(),
        collegeRegNumber: collegeRegNumber.trim(),
        paymentScreenshot: nothingToPay ? null : paymentScreenshot,
        gaClientId,
      })
      .returning({ id: registrations.id });
  } catch (err) {
    if (coupon) await releaseCoupon(coupon.id);
    await db.update(trips).set({ bookedSlots: sql`greatest(${trips.bookedSlots} - 1, 0)` }).where(eq(trips.id, dbTripId));
    throw err;
  }

  revalidatePath("/", "layout");
  revalidateTripsCache();
  revalidatePath("/trips");
  revalidatePath("/sundarone");
  revalidatePath(`/trips/${trip.slug}`);

  if (coupon) {
    await db
      .update(coupons)
      .set({ usedOnRegistrationId: registration.id })
      .where(eq(coupons.id, coupon.id));
  }

  return NextResponse.json({ ok: true, registrationId: registration.id }, { status: 201 });
}
