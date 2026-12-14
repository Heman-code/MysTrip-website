import { NextRequest, NextResponse } from "next/server";
import { and, eq, sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { auth } from "@/auth";
import { db } from "@/lib/db";
import { payouts, registrations, trips } from "@/lib/db/schema";
import { sendServerEvent } from "@/lib/ga4-server";
import { isAdminRole } from "@/lib/admin-auth";
import { revalidateTripsCache } from "@/lib/db/trips";
import { releaseCoupon } from "@/lib/coupons";

export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const session = await auth();
  const role = (session?.user as { role?: string } | undefined)?.role;
  if (!session || !isAdminRole(role)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const { id } = await params;
  const { action } = await req.json();
  if (action !== "confirm" && action !== "reject") {
    return NextResponse.json({ error: "Invalid action" }, { status: 400 });
  }

  const [registration] = await db
    .select({
      tripId: registrations.tripId,
      bookingStatus: registrations.bookingStatus,
      amount: registrations.amount,
      gaClientId: registrations.gaClientId,
      referredAmbassadorId: registrations.referredAmbassadorId,
      referralCommissionSnapshot: registrations.referralCommissionSnapshot,
      couponId: registrations.couponId,
    })
    .from(registrations)
    .where(eq(registrations.id, id))
    .limit(1);

  if (!registration) {
    return NextResponse.json({ error: "Registration not found" }, { status: 404 });
  }
  if (registration.bookingStatus !== "pending_payment") {
    return NextResponse.json({ error: "Registration already reviewed" }, { status: 409 });
  }

  // Conditional, so two admins reviewing the same booking can't both act on it.
  const reviewed = await db
    .update(registrations)
    .set({ bookingStatus: action === "confirm" ? "confirmed" : "canceled" })
    .where(and(eq(registrations.id, id), eq(registrations.bookingStatus, "pending_payment")))
    .returning({ id: registrations.id });
  if (reviewed.length === 0) {
    return NextResponse.json({ error: "Registration already reviewed" }, { status: 409 });
  }

  if (action === "confirm") {
    const [trip] = await db
      .select({ slug: trips.slug, title: trips.title })
      .from(trips)
      .where(eq(trips.id, registration.tripId))
      .limit(1);
    // The definitive revenue conversion — fired here (not at submission time)
    // because this is the moment an admin actually verified the payment.
    await sendServerEvent(registration.gaClientId, "purchase", {
      transaction_id: id,
      currency: "INR",
      value: Number(registration.amount),
      items: trip ? [{ item_id: trip.slug, item_name: trip.title, price: Number(registration.amount) }] : [],
    });

    // Same reasoning for the ambassador payout: only created once the payment
    // is actually verified, using the commission snapshotted at booking time
    // (not the ambassador's possibly-since-edited live terms).
    if (registration.referredAmbassadorId && registration.referralCommissionSnapshot !== null) {
      await db.insert(payouts).values({
        ambassadorId: registration.referredAmbassadorId,
        registrationId: id,
        amount: registration.referralCommissionSnapshot,
        status: "pending",
      });
    }
  }

  if (action === "reject") {
    await db
      .update(trips)
      .set({ bookedSlots: sql`greatest(${trips.bookedSlots} - 1, 0)` })
      .where(eq(trips.id, registration.tripId));

    // The payment wasn't verified, so the booking never used the coupon: give it back.
    if (registration.couponId) await releaseCoupon(registration.couponId);

    const [trip] = await db.select({ slug: trips.slug }).from(trips).where(eq(trips.id, registration.tripId)).limit(1);
    revalidatePath("/", "layout");
    revalidateTripsCache();
    revalidatePath("/trips");
    revalidatePath("/sundarone");
    if (trip) revalidatePath(`/trips/${trip.slug}`);
  }

  return NextResponse.json({ ok: true });
}
