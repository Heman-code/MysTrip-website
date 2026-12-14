// Google sign-in → MysTrip account. SERVER ONLY.
//
// Same email = same account (PLAN.md Phase 3):
//   • an account made with email + password → Google signs into it;
//   • a past traveller imported before the website existed (row with no
//     password and no welcome coupon) → becomes their real account in place,
//     exactly like email signup does, so their trip history stays attached;
//   • nobody with that email → a new account.
// A first-time account gets the welcome coupon once, like email signup.
// Google has proved the person owns the address (email_verified), so this is
// the one place where an existing row can be claimed without a password.
import { and, eq, inArray } from "drizzle-orm";
import { db } from "@/lib/db";
import { coupons, users } from "@/lib/db/schema";
import { issueWelcomeCoupon } from "@/lib/coupons";
import { generateUniqueUsername } from "@/lib/username";

export interface GoogleProfile {
  email?: string | null;
  email_verified?: boolean | null;
  name?: string | null;
  picture?: string | null;
}

export interface SessionUser {
  id: string;
  name: string;
  email: string;
  image: string | null;
  college: string;
  role: string;
}

export function isUsableGoogleProfile(p: GoogleProfile | undefined): p is GoogleProfile & { email: string } {
  return !!p && p.email_verified === true && typeof p.email === "string" && p.email.includes("@");
}

/** True once a row is a real account: it has a password or has been given its welcome coupon. */
export async function isActivatedAccount(userId: string, passwordHash: string | null): Promise<boolean> {
  if (passwordHash) return true;
  const [c] = await db
    .select({ id: coupons.id })
    .from(coupons)
    .where(and(eq(coupons.userId, userId), inArray(coupons.type, ["welcome_new", "welcome_returning"])))
    .limit(1);
  return !!c;
}

async function findByEmail(email: string) {
  const [u] = await db.select().from(users).where(eq(users.email, email)).limit(1);
  return u;
}

export async function signInWithGoogle(profile: GoogleProfile & { email: string }): Promise<SessionUser> {
  const email = profile.email.toLowerCase().trim();
  const name = (profile.name ?? "").trim().slice(0, 255) || email.split("@")[0];
  const picture = profile.picture?.slice(0, 500) ?? null;

  let user = await findByEmail(email);
  let isNew = false;
  let lostRace = false;
  if (!user) {
    try {
      [user] = await db
        .insert(users)
        .values({ fullName: name, email, avatarUrl: picture, username: await generateUniqueUsername(name) })
        .returning();
      isNew = true;
    } catch {
      // Two first sign-ins at once: the other one created the row.
      user = await findByEmail(email);
      if (!user) throw new Error("google sign-in: could not create account");
      lostRace = true; // the winning sign-in issues the welcome coupon
    }
  }

  if (!isNew && !lostRace && !(await isActivatedAccount(user.id, user.passwordHash))) {
    // Imported traveller signing in for the first time: activate in place.
    if (!user.avatarUrl && picture) {
      [user] = await db.update(users).set({ avatarUrl: picture }).where(eq(users.id, user.id)).returning();
    }
    await issueWelcomeCoupon(user.id, true);
  } else if (isNew) {
    await issueWelcomeCoupon(user.id, false);
  }

  return {
    id: user.id,
    name: user.fullName,
    email: user.email,
    image: user.avatarUrl ?? null,
    college: user.college ?? "",
    role: user.role ?? "user",
  };
}
