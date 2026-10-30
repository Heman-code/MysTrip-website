import { and, asc, eq, gte, ne } from "drizzle-orm";
import { revalidateTag, unstable_cache } from "next/cache";
import { db } from "@/lib/db";
import { trips } from "@/lib/db/schema";

const FALLBACK_COVER = "/trips/hero-udaipur-cliff-group-2.webp";

// Normalized, already-defaulted shape for display components (cards, listings).
export interface TripCardData {
  id: string;
  slug: string;
  title: string;
  shortTitle: string;
  destination: string;
  state: string;
  category: string;
  source: string;
  startDate: string;
  endDate: string;
  departureTime: string | null;
  returnTime: string | null;
  basePrice: number;
  maxSlots: number;
  bookedSlots: number;
  coverImage: string;
  shortDescription: string;
  tagColor: string;
  tag: string;
  difficulty: string;
  registrationOpen: boolean;
}

export function toTripCardData(t: typeof trips.$inferSelect): TripCardData {
  return {
    id: t.id,
    slug: t.slug,
    title: t.title,
    shortTitle: t.shortTitle ?? t.title,
    destination: t.destination,
    state: t.state ?? "",
    category: t.category ?? "day_exploration",
    source: t.source ?? "mystrip",
    startDate: t.tripDate,
    endDate: t.returnDate ?? t.tripDate,
    departureTime: t.departureTime,
    returnTime: t.returnTime,
    basePrice: Number(t.basePrice),
    maxSlots: t.maxSlots,
    bookedSlots: t.bookedSlots ?? 0,
    coverImage: t.coverImage || FALLBACK_COVER,
    shortDescription: t.shortDescription ?? "",
    tagColor: t.tagColor || "#FF6016",
    tag: t.tag ?? "",
    difficulty: t.difficulty ?? "Easy",
    registrationOpen: !!t.registrationOpen,
  };
}

export async function getDbTripBySlug(slug: string) {
  const [trip] = await db.select().from(trips).where(eq(trips.slug, slug)).limit(1);
  return trip ?? null;
}

export async function getDbUpcomingTrips(source?: "mystrip" | "sundarone", limit?: number) {
  const today = new Date().toISOString().split("T")[0];
  const conditions = source
    ? and(gte(trips.tripDate, today), eq(trips.source, source), ne(trips.status, "executed"))
    : and(gte(trips.tripDate, today), ne(trips.status, "executed"));

  const query = db.select().from(trips).where(conditions).orderBy(asc(trips.tripDate));
  const rows = await query;
  return limit ? rows.slice(0, limit) : rows;
}

export async function getAllDbTripsForAdmin() {
  return db.select().from(trips).orderBy(asc(trips.tripDate));
}

// ─── Cached reads for public pages ───────────────────────────────────────────
// Every public page (via the root layout) used to hit Neon on each request,
// so bots and crawlers kept the compute awake 24/7 and exhausted the plan
// quota. These wrappers serve trip data from Next's data cache instead.
// Anything that writes to `trips` must call revalidateTripsCache().
// Admin views and the booking/payment APIs keep using the uncached versions
// above so slot and registration checks are always live.
//
// Note: cached results are JSON-serialized, so timestamp columns come back
// as ISO strings rather than Date objects.

export const TRIPS_CACHE_TAG = "trips";
// 3h, not 5min: trip mutations already purge via revalidateTripsCache(), so
// the timer only needs to roll past-dated trips off listings. A short timer
// meant hundreds of cache writes a day, which blows the Cloudflare KV free
// tier (1,000 writes/day).
const TRIPS_CACHE_OPTIONS = { tags: [TRIPS_CACHE_TAG], revalidate: 10800 };

export const getCachedTripBySlug = unstable_cache(getDbTripBySlug, ["trip-by-slug"], TRIPS_CACHE_OPTIONS);
export const getCachedUpcomingTrips = unstable_cache(getDbUpcomingTrips, ["upcoming-trips"], TRIPS_CACHE_OPTIONS);
export const getCachedAllTrips = unstable_cache(getAllDbTripsForAdmin, ["all-trips"], TRIPS_CACHE_OPTIONS);

// Called from route handlers after a trip mutation. `expire: 0` drops the
// entry immediately so the next visitor sees updated slot counts, not a
// stale-while-revalidate copy.
export function revalidateTripsCache() {
  revalidateTag(TRIPS_CACHE_TAG, { expire: 0 });
}
