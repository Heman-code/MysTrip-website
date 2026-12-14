// Last Trip Standing prizes (Bible, "Prizes"). Every prize is a coupon:
// "percent off, capped" like the site's other coupons, one per booking.
import { NO_CAP } from "../coupon-label";

export interface CouponSpec {
  discountPercent: number;
  maxDiscountAmount: number;
  /** Only valid on the prize trip (picked by the admin when issuing). */
  prizeTripOnly: boolean;
}

/** Every player who finishes a game, once per person (DESIGN-DECISIONS G12). */
export const FINISHER: CouponSpec = { discountPercent: 100, maxDiscountAmount: 100, prizeTripOnly: false };
export const FINISHER_SOURCE = "lts:finisher";

/** Per drawn squad: the name picked from the chits, and every other eligible member (G11). */
export const PRIZES: Record<1 | 2 | 3, { winner: CouponSpec; squad: CouponSpec; title: string }> = {
  1: { title: "Free Udaipur Kite Festival trip", winner: { discountPercent: 100, maxDiscountAmount: NO_CAP, prizeTripOnly: true }, squad: { discountPercent: 100, maxDiscountAmount: 1000, prizeTripOnly: false } },
  2: { title: "50% off Udaipur", winner: { discountPercent: 50, maxDiscountAmount: NO_CAP, prizeTripOnly: true }, squad: { discountPercent: 100, maxDiscountAmount: 1000, prizeTripOnly: false } },
  3: { title: "₹1,000 off", winner: { discountPercent: 100, maxDiscountAmount: 1000, prizeTripOnly: false }, squad: { discountPercent: 100, maxDiscountAmount: 200, prizeTripOnly: false } },
};

export const prizeSource = (rank: 1 | 2 | 3, role: "winner" | "squad") => `lts:draw:${rank}:${role}`;

const CODE_CHARS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; // no 0/O/1/I

/** e.g. LTS-7KQ2MX. Cryptographically random. */
export function couponCode(prefix: "LTS" | "LTSWIN"): string {
  const bytes = crypto.getRandomValues(new Uint8Array(8));
  return `${prefix}-${[...bytes].map((b) => CODE_CHARS[b % 32]).join("")}`;
}
