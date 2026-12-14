import { NextRequest, NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { auth } from "@/auth";
import { db } from "@/lib/db";
import { coupons, trips } from "@/lib/db/schema";
import { getDbTripBySlug } from "@/lib/db/trips";
import { getActiveAmbassadorByCode } from "@/lib/referral";

export async function POST(req: NextRequest) {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Please log in first." }, { status: 401 });
  }

  const { code, slug } = await req.json();
  if (typeof code !== "string" || !code.trim()) {
    return NextResponse.json({ error: "Enter a coupon code." }, { status: 400 });
  }

  const [coupon] = await db
    .select()
    .from(coupons)
    .where(eq(coupons.code, code.trim().toUpperCase()))
    .limit(1);

  if (coupon) {
    if (coupon.userId !== session.user.id) {
      return NextResponse.json({ error: "That coupon belongs to someone else's account." }, { status: 403 });
    }
    if (coupon.isUsed) {
      return NextResponse.json({ error: "That coupon's already been used." }, { status: 409 });
    }
    if (coupon.tripId) {
      const trip = typeof slug === "string" ? await getDbTripBySlug(slug) : null;
      if (!trip || trip.id !== coupon.tripId) {
        const [only] = await db.select({ title: trips.title }).from(trips).where(eq(trips.id, coupon.tripId)).limit(1);
        return NextResponse.json({ error: `That coupon only works on ${only?.title ?? "one specific trip"}.` }, { status: 400 });
      }
    }
    return NextResponse.json({
      ok: true,
      coupon: {
        code: coupon.code,
        discountPercent: coupon.discountPercent,
        maxDiscountAmount: Number(coupon.maxDiscountAmount),
      },
    });
  }

  // Not a coupon — the same input doubles as an ambassador referral code.
  const ambassador = await getActiveAmbassadorByCode(code);
  if (ambassador) {
    return NextResponse.json({
      ok: true,
      ambassador: {
        code: ambassador.referralCode,
        discountType: ambassador.discountType,
        discountValue: Number(ambassador.discountValue),
        discountMaxCap: ambassador.discountMaxCap !== null ? Number(ambassador.discountMaxCap) : null,
      },
    });
  }

  return NextResponse.json({ error: "That code doesn't exist. Double-check and try again." }, { status: 404 });
}
