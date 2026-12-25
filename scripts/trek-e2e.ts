// End-to-end check of the Himalayan trek API on the Neon `game-test` branch.
// Needs the test-database dev server (node scripts/dev-testdb.mjs) on :3000.
// Makes throwaway @trek-test.invalid users and deletes them afterwards.
//   npx tsx scripts/trek-e2e.ts            (E2E_KEEP=/path/out.json keeps them, for trying the pages by hand)
//   npx tsx scripts/trek-e2e.ts clean
import assert from "node:assert/strict";
import fs from "node:fs";
import dotenv from "dotenv";
import { PROMISES } from "../lib/trek/trek";

dotenv.config({ path: ".env.local", quiet: true });
const BASE = process.env.BASE_URL ?? "http://localhost:3000";
const PNG = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==";

async function main() {
  const url = process.env.GAME_DB_URL;
  if (!url || new URL(url).host === new URL(process.env.DATABASE_URL!).host) throw new Error("GAME_DB_URL must be a test branch.");
  const { neon } = await import("@neondatabase/serverless");
  const { encode } = await import("@auth/core/jwt");
  const sql = neon(url);
  const clean = async () => {
    const users = "select id from users where email like '%@trek-test.invalid'";
    await sql.query(`delete from trek_payments where registration_id in (select id from trek_registrations where user_id in (${users}))`);
    await sql.query(`delete from trek_registrations where user_id in (${users})`);
    await sql.query("delete from users where email like '%@trek-test.invalid'");
  };
  await clean();
  if (process.argv[2] === "clean") return console.log("cleaned");

  const tag = crypto.randomUUID().slice(0, 4);
  const people = await Promise.all(Array.from({ length: 18 }, async (_, i) => {
    const email = `t${i}-${tag}@trek-test.invalid`, name = `Trekker ${"ABCDEFGHIJKLMNOPQR"[i]}`, role = i === 0 ? "admin" : "user";
    const [u] = await sql.query("insert into users (full_name, email, role) values ($1, $2, $3) returning id", [name, email, role]);
    const token = await encode({ token: { sub: u.id, id: u.id, name, email, role }, secret: process.env.AUTH_SECRET!, salt: "authjs.session-token", maxAge: 6 * 3600 });
    return { name, token, i };
  }));
  type P = (typeof people)[number];
  const call = async (p: P | null, path: string, method = "GET", body?: unknown, origin = BASE) => {
    const r = await fetch(BASE + path, { method, headers: { ...(p && { cookie: `authjs.session-token=${p.token}` }), ...(body !== undefined && { "content-type": "application/json", origin }) }, body: body === undefined ? undefined : JSON.stringify(body) });
    const type = r.headers.get("content-type") ?? "";
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    return { status: r.status, type, data: (type.includes("json") ? await r.json() : await r.text()) as any };
  };
  const form = (p: P, patch = {}) => ({
    fullName: p.name, whatsapp: `98765432${String(p.i).padStart(2, "0")}`, registrationNo: `TREK${tag}${1000 + p.i}`, studyYear: "2", branch: "CSE", dateOfBirth: "2006-05-01", gender: "Male", bloodGroup: "B+",
    guardianName: "Parent Name", guardianPhone: "9812345678", experience: "day", fitness: "ready", hasCondition: false, medicalNotes: "", allergies: "", gear: ["Trekking poles"], gearNotes: "", promises: PROMISES.map((x) => x.key), ...patch,
  });
  const [admin, a, b, c, d] = people;
  const list = async () => (await call(admin, "/api/admin/trek")).data.rows as { id: string; fullName: string; seat: number | null; payments: { id: string; kind: string; status: string }[] }[];
  const row = async (p: P) => (await list()).find((r) => r.fullName === p.name)!;

  // Who can get in
  assert.equal((await call(null, "/api/trek")).status, 401);
  assert.equal((await call(null, "/api/admin/trek")).status, 401);
  assert.equal((await call(a, "/api/admin/trek")).status, 404);
  assert.equal((await call(a, "/api/trek", "POST", form(a), "https://evil.example")).status, 403);
  assert.equal((await call(a, "/api/trek/payments", "POST", { kind: "deposit", screenshot: PNG })).status, 409);
  const missing = await call(a, "/api/trek", "POST", form(a, { promises: [] }));
  assert.equal(missing.status, 400); assert.ok(missing.data.fields.promises);

  // Part payment: deposit, reject, resend, confirm, balance, confirm
  const reg = await call(a, "/api/trek", "POST", form(a));
  assert.equal(reg.status, 200); assert.deepEqual(reg.data.registration.options, ["deposit", "full"]);
  assert.match(reg.data.upi.uris.deposit, /am=4000\.00/); assert.match(reg.data.upi.uris.full, /am=14999\.00/);
  assert.equal((await call(a, "/api/trek", "POST", form(a))).status, 409);
  assert.equal((await call(b, "/api/trek", "POST", form(b, { registrationNo: form(a).registrationNo }))).status, 409);
  assert.equal((await call(a, "/api/trek/payments", "POST", { kind: "balance", screenshot: PNG })).status, 409);
  assert.equal((await call(a, "/api/trek/payments", "POST", { kind: "deposit", screenshot: "data:image/svg+xml;base64,AAAA" })).status, 400);
  const twice = await Promise.all([1, 2].map(() => call(a, "/api/trek/payments", "POST", { kind: "deposit", screenshot: PNG })));
  assert.deepEqual(twice.map((r) => r.status).sort(), [200, 409], "a double tap records one payment");
  let pay = (await row(a)).payments[0];
  assert.equal((await call(a, `/api/admin/trek/payments/${pay.id}`, "PATCH", { action: "verify" })).status, 404, "trekkers can't confirm themselves");
  assert.equal((await call(a, `/api/admin/trek/payments/${pay.id}/screenshot`)).status, 404);
  assert.equal((await call(admin, `/api/admin/trek/payments/${pay.id}/screenshot`)).type, "image/png");
  assert.equal((await call(admin, `/api/admin/trek/payments/${pay.id}`, "PATCH", { action: "reject", reason: "Wrong amount" })).status, 200);
  assert.equal((await call(a, "/api/trek")).data.registration.payments[0].rejectReason, "Wrong amount");
  assert.equal((await call(a, "/api/trek/payments", "POST", { kind: "deposit", screenshot: PNG })).status, 200);
  assert.equal((await call(admin, `/api/admin/trek/payments/${pay.id}`, "PATCH", { action: "reopen" })).status, 409, "can't reopen what was re-sent");
  pay = (await row(a)).payments[1];
  assert.equal((await call(admin, `/api/admin/trek/payments/${pay.id}`, "PATCH", { action: "verify" })).status, 200);
  assert.equal((await call(admin, `/api/admin/trek/payments/${pay.id}`, "PATCH", { action: "verify" })).status, 409);
  assert.deepEqual((await call(a, "/api/trek")).data.registration.options, ["balance"]);
  assert.equal((await call(a, "/api/trek/payments", "POST", { kind: "balance", screenshot: PNG })).status, 200);
  assert.deepEqual((await call(a, "/api/trek")).data.registration.options, []);

  // Medical condition: no payment until cleared. Then a payment recorded by hand.
  const held = await call(c, "/api/trek", "POST", form(c, { hasCondition: true, medicalNotes: "=Asthma, uses an inhaler" }));
  assert.equal(held.data.registration.healthHold, true); assert.equal(held.data.upi, null);
  assert.equal((await call(c, "/api/trek/payments", "POST", { kind: "full", screenshot: PNG })).status, 409);
  const cId = (await row(c)).id;
  assert.equal((await call(admin, `/api/admin/trek/${cId}`, "PATCH", { action: "clear_health" })).status, 200);
  assert.deepEqual((await call(c, "/api/trek")).data.registration.options, ["deposit", "full"]);
  assert.equal((await call(admin, `/api/admin/trek/${cId}`, "PATCH", { action: "record", kind: "full" })).status, 200);
  assert.equal((await call(admin, `/api/admin/trek/${cId}`, "PATCH", { action: "record", kind: "deposit" })).status, 409);

  // 13 seats left, 15 people at once
  const rush = await Promise.all(people.slice(3).filter((p) => p !== c).concat(b).map((p) => call(p, "/api/trek", "POST", form(p))));
  assert.equal(rush.filter((r) => r.status === 200).length, 13, "exactly 13 of 15 get in");
  assert.equal(rush.filter((r) => r.status === 409).length, rush.length - 13);
  assert.equal(new Set((await list()).map((r) => r.seat)).size, 15);

  // Remove frees the seat; the removed person can't pay; restore needs a free seat
  assert.equal((await call(admin, `/api/admin/trek/${cId}`, "PATCH", { action: "remove" })).status, 200);
  const gone = (await call(c, "/api/trek")).data;
  assert.equal(gone.registration.removed, true); assert.deepEqual(gone.registration.options, []);
  assert.equal((await call(admin, `/api/admin/trek/${cId}`, "PATCH", { action: "restore" })).status, 200);

  const csv = await call(admin, "/api/admin/trek?format=csv");
  assert.match(csv.type, /text\/csv/); assert.match(csv.data, /"'=Asthma/);
  assert.equal((await call(d, "/api/admin/trek?format=csv")).status, 404);
  console.log("All trek API checks passed.");

  if (process.env.E2E_KEEP) {
    // Leave room for a fresh registration by hand.
    await sql.query("delete from trek_registrations where seat > 9 and user_id in (select id from users where email like '%@trek-test.invalid') and id not in (select registration_id from trek_payments)");
    const taken = new Set((await list()).map((r) => r.fullName));
    fs.writeFileSync(process.env.E2E_KEEP, JSON.stringify({ admin, part: a, fresh: people.slice(1).filter((p) => !taken.has(p.name)) }), { mode: 0o600 });
  } else await clean();
}
main().catch((e) => { console.error(e); process.exit(1); });
