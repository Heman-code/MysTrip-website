// Checks Google sign-in account mapping against the Neon `game-test` branch.
//   npx tsx scripts/game-google-account-test.ts   (with the DNS preload locally)
// Refuses production. Uses @google-test.invalid emails and deletes them after.
import assert from "node:assert/strict";
import dotenv from "dotenv";
dotenv.config({ path: ".env.local", quiet: true });
const prodHost = new URL(process.env.DATABASE_URL!).host;
if (!process.env.GAME_DB_URL || new URL(process.env.GAME_DB_URL).host === prodHost) throw new Error("Needs GAME_DB_URL (a branch).");
process.env.DATABASE_URL = process.env.GAME_DB_URL;

async function main() {
  const { db } = await import("../lib/db");
  const { users, coupons } = await import("../lib/db/schema");
  const { signInWithGoogle } = await import("../lib/auth/google-account");
  const { eq, like, inArray } = await import("drizzle-orm");
  const tag = crypto.randomUUID().slice(0, 6);
  const mail = (k: string) => `${k}-${tag}@google-test.invalid`;
  const welcome = async (id: string) =>
    (await db.select({ t: coupons.type }).from(coupons).where(eq(coupons.userId, id))).map((c) => c.t);
  const out: string[] = [];
  try {
    // 1. Brand-new person → new account, one welcome_new coupon.
    const a = await signInWithGoogle({ email: mail("New"), email_verified: true, name: "New Person" });
    assert.equal(a.email, mail("new"), "email stored lowercase");
    assert.deepEqual(await welcome(a.id), ["welcome_new"]);
    // …signing in again → same account, no second coupon.
    const a2 = await signInWithGoogle({ email: mail("new"), email_verified: true, name: "New Person" });
    assert.equal(a2.id, a.id);
    assert.deepEqual(await welcome(a.id), ["welcome_new"]);
    out.push("PASS new person: account created once, one welcome coupon, repeat sign-in is the same account");

    // 2. Existing email+password account → same account, no extra coupon.
    const [pw] = await db.insert(users).values({ fullName: "Has Password", email: mail("pw"), passwordHash: "x" }).returning();
    const b = await signInWithGoogle({ email: mail("pw"), email_verified: true, name: "Google Name" });
    assert.equal(b.id, pw.id);
    assert.equal(b.name, "Has Password", "existing name kept");
    assert.deepEqual(await welcome(pw.id), []);
    out.push("PASS existing email account: Google signs into it, name kept, no new coupon");

    // 3. Imported past traveller (no password, no coupon) → activated in place, returning coupon.
    const [legacy] = await db.insert(users).values({ fullName: "Old Traveller", email: mail("legacy") }).returning();
    const c = await signInWithGoogle({ email: mail("legacy"), email_verified: true, name: "x", picture: "https://lh3.googleusercontent.com/p" });
    assert.equal(c.id, legacy.id);
    assert.deepEqual(await welcome(legacy.id), ["welcome_returning"]);
    assert.equal(c.image, "https://lh3.googleusercontent.com/p");
    out.push("PASS imported traveller: same row (trip history kept), returning-traveller coupon, photo added");

    // 4. Two first sign-ins at the same instant → one account.
    const [r1, r2] = await Promise.all([
      signInWithGoogle({ email: mail("race"), email_verified: true, name: "Racer" }),
      signInWithGoogle({ email: mail("race"), email_verified: true, name: "Racer" }),
    ]);
    const rows = await db.select({ id: users.id }).from(users).where(eq(users.email, mail("race")));
    assert.equal(rows.length, 1);
    assert.equal(r1.id, r2.id);
    assert.equal((await welcome(r1.id)).length, 1);
    out.push("PASS simultaneous first sign-ins: 1 account, 1 welcome coupon");

    // 5. Someone tries email signup with a Google-only account's address (needs the local dev server).
    const res = await fetch("http://localhost:3000/api/auth/signup", {
      method: "POST", headers: { "content-type": "application/json" },
      body: JSON.stringify({ name: "Attacker", email: mail("new"), password: "attacker-password-1" }),
    });
    assert.equal(res.status, 409);
    const [still] = await db.select({ pw: users.passwordHash, name: users.fullName }).from(users).where(eq(users.email, mail("new")));
    assert.equal(still.pw, null);
    assert.equal(still.name, "New Person");
    out.push("PASS email signup can't take over a Google-only account (409, nothing changed)");

    // 6. Imported traveller can still activate by email signup, as before.
    const [legacy2] = await db.insert(users).values({ fullName: "Old Two", email: mail("legacy2") }).returning();
    const res2 = await fetch("http://localhost:3000/api/auth/signup", {
      method: "POST", headers: { "content-type": "application/json" },
      body: JSON.stringify({ name: "Old Two", email: mail("legacy2"), password: "legacy-password-1" }),
    });
    assert.equal(res2.status, 201);
    assert.deepEqual(await welcome(legacy2.id), ["welcome_returning"]);
    out.push("PASS imported traveller can still sign up by email (unchanged behaviour)");
  } finally {
    const ids = (await db.select({ id: users.id }).from(users).where(like(users.email, `%-${tag}@google-test.invalid`))).map((r) => r.id);
    if (ids.length) {
      await db.delete(coupons).where(inArray(coupons.userId, ids));
      await db.delete(users).where(inArray(users.id, ids));
    }
    console.log(out.join("\n"));
  }
}
main().catch((e) => { console.error("FAIL", e instanceof Error ? e.message : e); process.exit(1); });
