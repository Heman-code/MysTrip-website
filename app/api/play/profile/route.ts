import { NextRequest, NextResponse } from "next/server";
import { and, eq, ne } from "drizzle-orm";
import { readSession } from "@/lib/auth/fast-session";
import { db } from "@/lib/db";
import { users } from "@/lib/db/schema";
import { withDbRetry } from "@/lib/db/withRetry";
import { gameProfileRatelimit } from "@/lib/ratelimit";
import { sameSite } from "@/lib/game/service/http";
import { validateProfile, isProfileComplete, isPrizeProfile, MUJ_COLLEGE } from "@/lib/game/profile";

// The signed-in player's own contest profile. Nothing here ever returns
// another person's data. Never cached.
export const dynamic = "force-dynamic";
const noStore = { "Cache-Control": "private, no-store" };

const PROFILE_COLS = {
  fullName: users.fullName,
  email: users.email,
  whatsapp: users.whatsapp,
  college: users.college,
  studyYear: users.studyYear,
  branch: users.branch,
  registrationNo: users.registrationNo,
  collegeVerifiedAt: users.collegeVerifiedAt,
};

function shape(u: { fullName: string; email: string; whatsapp: string | null; college: string | null; studyYear: number | null; branch: string | null; registrationNo: string | null; collegeVerifiedAt: Date | null }) {
  return {
    fullName: u.fullName,
    email: u.email,
    whatsapp: u.whatsapp,
    isMuj: u.whatsapp ? u.college === MUJ_COLLEGE : null, // unknown until first save
    college: u.college,
    studyYear: u.studyYear,
    branch: u.branch,
    registrationNo: u.registrationNo,
    complete: isProfileComplete(u),
    prizeEligible: isPrizeProfile(u),
    collegeVerified: !!u.collegeVerifiedAt,
  };
}

export async function GET(req: NextRequest) {
  const session = await readSession(req.cookies);
  if (!session?.id) return NextResponse.json({ error: "Please log in." }, { status: 401, headers: noStore });
  try {
    const [u] = await withDbRetry(() => db.select(PROFILE_COLS).from(users).where(eq(users.id, session.id)).limit(1));
    if (!u) return NextResponse.json({ error: "Please log in." }, { status: 401, headers: noStore });
    return NextResponse.json(shape(u), { headers: noStore });
  } catch {
    return NextResponse.json({ error: "We couldn't reach the database. Please try again." }, { status: 503, headers: noStore });
  }
}

export async function PUT(req: NextRequest) {
  const session = await readSession(req.cookies);
  const userId = session?.id;
  if (!userId) return NextResponse.json({ error: "Please log in." }, { status: 401, headers: noStore });
  if (!sameSite(req)) return NextResponse.json({ error: "Forbidden." }, { status: 403, headers: noStore });

  const { success } = await gameProfileRatelimit.limit(userId);
  if (!success) return NextResponse.json({ error: "Too many saves. Try again in a few minutes." }, { status: 429, headers: noStore });

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Bad request." }, { status: 400, headers: noStore });
  }
  if (!body || typeof body !== "object") return NextResponse.json({ error: "Bad request." }, { status: 400, headers: noStore });

  const v = validateProfile(body);
  if (!v.ok) return NextResponse.json({ error: "Please fix the highlighted fields.", fields: v.errors }, { status: 400, headers: noStore });
  const p = v.value;

  try {
    const [current] = await db.select({ registrationNo: users.registrationNo, collegeVerifiedAt: users.collegeVerifiedAt }).from(users).where(eq(users.id, userId)).limit(1);
    if (!current) return NextResponse.json({ error: "Please log in." }, { status: 401, headers: noStore });
    // Once the college has checked someone's ID, the registration number is locked.
    if (current.collegeVerifiedAt && current.registrationNo !== p.registrationNo) {
      return NextResponse.json({ error: "Your registration number is verified and can't be changed.", fields: { registrationNo: "Verified, can't be changed." } }, { status: 409, headers: noStore });
    }

    // One WhatsApp number per account (DESIGN-DECISIONS C3). The registration
    // number is also unique in the database itself (users_registration_no_idx).
    const [taken] = await db.select({ id: users.id }).from(users).where(and(eq(users.whatsapp, p.whatsapp), ne(users.id, userId))).limit(1);
    if (taken) {
      return NextResponse.json({ error: "That WhatsApp number is already on another MysTrip account.", fields: { whatsapp: "Already used by another account." } }, { status: 409, headers: noStore });
    }

    const [u] = await db.update(users).set(p).where(eq(users.id, userId)).returning(PROFILE_COLS);
    return NextResponse.json(shape(u), { headers: noStore });
  } catch (err) {
    const e = err as { code?: string; cause?: { code?: string } };
    if (e.code === "23505" || e.cause?.code === "23505") {
      return NextResponse.json({ error: "That registration number is already on another MysTrip account.", fields: { registrationNo: "Already used by another account." } }, { status: 409, headers: noStore });
    }
    console.error("[play/profile] save failed");
    return NextResponse.json({ error: "Couldn't save. Please try again." }, { status: 503, headers: noStore });
  }
}
