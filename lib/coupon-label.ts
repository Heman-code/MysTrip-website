// How a coupon reads to a person. Pure: safe in client components.
// Coupons are "percent off, capped": Rs 100 off is 100% capped at 100, and a
// cap of NO_CAP means no cap (the free Udaipur trip is 100% with NO_CAP).

export const NO_CAP = 1_000_000;

const rupees = (n: number) => `₹${Math.round(n).toLocaleString("en-IN")}`;

export function couponLabel(discountPercent: number, maxDiscountAmount: number): string {
  if (discountPercent >= 100) return maxDiscountAmount >= NO_CAP ? "Free trip" : `${rupees(maxDiscountAmount)} off`;
  if (maxDiscountAmount >= NO_CAP) return `${discountPercent}% off`;
  return `${discountPercent}% off, up to ${rupees(maxDiscountAmount)}`;
}
