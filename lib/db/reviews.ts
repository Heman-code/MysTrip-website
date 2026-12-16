// Approved reviews for the homepage. Only travellers with a real booking can
// review (api/reviews checks it), and an admin approves each one first.
import { desc, eq } from "drizzle-orm";
import { revalidateTag, unstable_cache } from "next/cache";
import { db } from "@/lib/db";
import { reviews, trips, users } from "@/lib/db/schema";

export const REVIEWS_CACHE_TAG = "approved-reviews";

export interface PublicReview {
  id: string;
  /** First name and last initial only. */
  name: string;
  college: string;
  text: string;
  rating: number;
  trip: string;
  /** Month and year of the trip, e.g. "Oct 2026". */
  batch: string;
}

function shortName(full: string): string {
  const parts = full.trim().split(/\s+/);
  return parts.length > 1 ? `${parts[0]} ${parts[parts.length - 1][0].toUpperCase()}.` : parts[0];
}

/** Worth featuring: at least a short sentence, not just an emoji or "-_-". */
function hasWords(body: string): boolean {
  return (body.match(/\p{L}/gu) ?? []).length >= 12;
}

async function getApprovedReviews(limit = 6): Promise<PublicReview[]> {
  const rows = await db
    .select({ id: reviews.id, rating: reviews.rating, body: reviews.body, fullName: users.fullName, college: users.college, trip: trips.title, tripDate: trips.tripDate })
    .from(reviews)
    .innerJoin(users, eq(users.id, reviews.userId))
    .innerJoin(trips, eq(trips.id, reviews.tripId))
    .where(eq(reviews.isApproved, true))
    .orderBy(desc(reviews.createdAt))
    .limit(30);
  return rows.filter((r) => hasWords(r.body)).slice(0, limit).map((r) => ({
    id: r.id,
    name: shortName(r.fullName),
    college: r.college ?? "",
    text: r.body,
    rating: Math.max(1, Math.min(5, r.rating)),
    trip: r.trip,
    batch: new Date(r.tripDate).toLocaleDateString("en-IN", { month: "short", year: "numeric", timeZone: "Asia/Kolkata" }),
  }));
}

export const getCachedApprovedReviews = unstable_cache(getApprovedReviews, ["approved-reviews"], { tags: [REVIEWS_CACHE_TAG], revalidate: 3600 });

/** After an admin approves a review, so it shows on the homepage. */
export function revalidateReviewsCache() {
  revalidateTag(REVIEWS_CACHE_TAG, { expire: 0 });
}
