import { and, eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { coupons } from "@/lib/db/schema";

const WELCOME_TIERS = {
  welcome_new: { discountPercent: 5, maxDiscountAmount: "500" },
  welcome_returning: { discountPercent: 10, maxDiscountAmount: "1000" },
} as const;

function randomCode() {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; // no ambiguous 0/O/1/I
  let s = "";
  for (let i = 0; i < 6; i++) s += chars[Math.floor(Math.random() * chars.length)];
  return `WELCOME-${s}`;
}

async function uniqueCouponCode() {
  for (let i = 0; i < 8; i++) {
    const code = randomCode();
    const [existing] = await db.select({ id: coupons.id }).from(coupons).where(eq(coupons.code, code)).limit(1);
    if (!existing) return code;
  }
  // astronomically unlikely, but stay correct
  return `WELCOME-${crypto.randomUUID().slice(0, 8).toUpperCase()}`;
}

export async function issueWelcomeCoupon(userId: string, hasTraveledBefore: boolean) {
  const type = hasTraveledBefore ? "welcome_returning" : "welcome_new";
  const tier = WELCOME_TIERS[type];
  const code = await uniqueCouponCode();

  const [coupon] = await db
    .insert(coupons)
    .values({
      userId,
      code,
      type,
      discountPercent: tier.discountPercent,
      maxDiscountAmount: tier.maxDiscountAmount,
    })
    .returning();

  return coupon;
}

/** A coupon with a trip set only works on that trip. */
export function couponFitsTrip(coupon: { tripId: string | null }, tripId: string): boolean {
  return coupon.tripId == null || coupon.tripId === tripId;
}

/**
 * Marks an unused coupon used, atomically: of two bookings racing with the
 * same coupon, exactly one gets true. Call before taking the seat.
 */
export async function claimCoupon(couponId: string, userId: string): Promise<boolean> {
  const rows = await db
    .update(coupons)
    .set({ isUsed: true, usedAt: new Date() })
    .where(and(eq(coupons.id, couponId), eq(coupons.userId, userId), eq(coupons.isUsed, false)))
    .returning({ id: coupons.id });
  return rows.length === 1;
}

/** Undo claimCoupon when the booking it was claimed for didn't happen. */
export async function releaseCoupon(couponId: string): Promise<void> {
  await db.update(coupons).set({ isUsed: false, usedAt: null, usedOnRegistrationId: null }).where(eq(coupons.id, couponId));
}

export function computeDiscount(basePrice: number, discountPercent: number, maxDiscountAmount: number) {
  const raw = Math.round((basePrice * discountPercent) / 100);
  const discountAmount = Math.min(raw, maxDiscountAmount);
  const finalAmount = Math.max(basePrice - discountAmount, 0);
  return { discountAmount, finalAmount };
}
