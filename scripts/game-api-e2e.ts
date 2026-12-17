// End-to-end test of the game API over HTTP, against the local dev server
// running on the Neon `game-test` branch (launch config "mystrip-dev-testdb").
//
//   npx tsx scripts/game-api-e2e.ts
//
// Creates 5 throwaway accounts (@e2e.invalid), plays a full squad game through
// the real routes, runs the attacks from PLAN.md Phase 4, scans every response
// for leaks, then deletes everything it made.
import assert from "node:assert/strict";
import dotenv from "dotenv";

dotenv.config({ path: ".env.local", quiet: true });
const BASE = "http://localhost:3000";
if (!process.env.GAME_DB_URL || new URL(process.env.GAME_DB_URL).host === new URL(process.env.DATABASE_URL!).host) {
  throw new Error("Needs GAME_DB_URL (a branch), and the dev server on it.");
}

class Client {
  jar = new Map<string, string>();
  constructor(public label: string) {}
  private cookie() { return [...this.jar].map(([k, v]) => `${k}=${v}`).join("; "); }
  private keep(res: Response) {
    for (const c of res.headers.getSetCookie()) {
      const [kv] = c.split(";");
      const i = kv.indexOf("=");
      this.jar.set(kv.slice(0, i), kv.slice(i + 1));
    }
  }
  async req(method: string, path: string, body?: unknown, extra: Record<string, string> = {}) {
    const res = await fetch(BASE + path, {
      method,
      redirect: "manual",
      headers: { cookie: this.cookie(), ...(body !== undefined ? { "content-type": "application/json" } : {}), ...extra },
      body: body === undefined ? undefined : typeof body === "string" ? body : JSON.stringify(body),
    });
    this.keep(res);
    const text = await res.text();
    let data: unknown = text;
    try { data = JSON.parse(text); } catch { /* not json */ }
    return { status: res.status, data: data as Record<string, unknown> & Record<string, never>, text, headers: res.headers };
  }
  async login(email: string, password: string) {
    const { data } = await this.req("GET", "/api/auth/csrf");
    const form = new URLSearchParams({ email, password, csrfToken: String(data.csrfToken), json: "true" });
    const res = await fetch(BASE + "/api/auth/callback/credentials", {
      method: "POST", redirect: "manual",
      headers: { cookie: this.cookie(), "content-type": "application/x-www-form-urlencoded" },
      body: form,
    });
    this.keep(res);
    const s = await this.req("GET", "/api/auth/session");
    assert.ok((s.data as { user?: unknown }).user, `${this.label} logged in`);
  }
}

const results: string[] = [];
const pass = (s: string) => { results.push("PASS  " + s); };
const secretsSeen: string[] = [];
function scan(label: string, text: string, extraForbidden: string[] = []) {
  for (const s of [...secretsSeen, ...extraForbidden]) assert.ok(!text.includes(s), `${label} leaked ${s.slice(0, 12)}…`);
}

async function main() {
  const tag = crypto.randomUUID().slice(0, 6);
  const password = "E2e-" + crypto.randomUUID();
  const clients: Client[] = [];
  const userIds: string[] = [];
  try {
    // Accounts are made straight in the test database and given a signed session
    // (email signup/login have their own rate limits and were tested in Phase 3).
    const { neon } = await import("@neondatabase/serverless");
    const { encode } = await import("@auth/core/jwt");
    const sqlDb = neon(process.env.GAME_DB_URL!);
    for (let i = 0; i < 5; i++) {
      const c = new Client(`P${i}`);
      const email = `e2e-${tag}-${i}@e2e.invalid`;
      const [u] = await sqlDb.query("insert into users (full_name, email) values ($1, $2) returning id", [`Tester ${i}`, email]);
      userIds.push(String(u.id));
      const token = await encode({
        token: { sub: u.id, id: u.id, name: `Tester ${i}`, email, role: "user", college: "" },
        secret: process.env.AUTH_SECRET!, salt: "authjs.session-token", maxAge: 3600,
      });
      c.jar.set("authjs.session-token", token);
      void password;
      const wa = `9${String(100000000 + Math.floor(Math.random() * 899999999))}`;
      secretsSeen.push(email, `+91${wa}`);
      const reg = `E2E${tag}${i}`.toUpperCase();
      const p = await c.req("PUT", "/api/play/profile", { fullName: `Tester ${i}`, whatsapp: wa, isMuj: true, studyYear: 2, branch: "CSE", registrationNo: reg });
      assert.equal(p.status, 200, p.text);
      secretsSeen.push(reg); // registration numbers never appear in game responses
      if (i === 0) {
        const cross = await c.req("PUT", "/api/play/profile", { fullName: "x" }, { origin: "https://evil.example" });
        assert.equal(cross.status, 403, "cross-site profile save");
      }
      clients.push(c);
    }
    secretsSeen.push(...userIds);
    pass("5 throwaway players with sessions; profiles saved through the API");

    const anon = new Client("anon");
    assert.equal((await anon.req("GET", "/api/play/squads")).status, 401);
    pass("not logged in → 401");

    // Create, then 4 players join at the same instant: exactly 3 get in.
    const created = await clients[0].req("POST", "/api/play/squads");
    assert.equal(created.status, 200, created.text);
    const squadId = String(created.data.id);
    const codeStr = String(created.data.code);
    const joins = await Promise.all(clients.slice(1).map((c) => c.req("POST", "/api/play/squads/join", { code: codeStr.toLowerCase() })));
    const ok = joins.filter((j) => j.status === 200).length;
    const full = joins.filter((j) => j.data?.code === "squad_full").length;
    assert.equal(ok, 3, joins.map((j) => j.status).join(","));
    assert.equal(full, 1);
    const outsider = clients[1 + joins.findIndex((j) => j.status !== 200)];
    const insiders = [clients[0], ...clients.slice(1).filter((c) => c !== outsider)];
    pass("4 simultaneous joins → 3 in, 1 'squad full'");

    // Outsider can't see or touch it; garbage ids; cross-site POST blocked.
    for (const path of ["", "/turn", "/council", "/reveal"]) {
      const r = await outsider.req("GET", `/api/play/squads/${squadId}${path}`);
      assert.equal(r.status, 404, path);
    }
    assert.equal((await outsider.req("POST", `/api/play/squads/${squadId}/turn`, { questionId: "1.1", choice: "A" })).status, 404);
    assert.equal((await insiders[0].req("GET", `/api/play/squads/not-a-uuid`)).status, 404);
    assert.equal((await insiders[0].req("POST", `/api/play/squads/${squadId}`, { action: "lock" }, { origin: "https://evil.example" })).status, 403);
    assert.equal((await insiders[0].req("POST", `/api/play/squads/${squadId}`, { action: "lock" }, { origin: "null" })).status, 403);
    assert.equal((await insiders[0].req("POST", `/api/play/squads/${squadId}`, "{not json")).status, 400);
    assert.equal((await insiders[0].req("POST", `/api/play/squads/${squadId}`, { action: "x".repeat(3000) })).status, 413);
    pass("outsider gets 404 everywhere; bad ids 404; cross-site and Origin: null 403; cross-site profile save 403; bad JSON 400; oversized 413");

    // Admin routes don't exist for players (404, not 403: nothing to discover).
    for (const path of ["", "/squads", "/shares", "/export", "/draw"]) {
      assert.equal((await insiders[0].req("GET", `/api/admin/game${path}`)).status, 404, `admin GET ${path}`);
    }
    assert.equal((await insiders[0].req("POST", "/api/admin/game/draw", { action: "dryrun", rank: 1 }, { origin: BASE })).status, 404);
    assert.equal((await anon.req("GET", "/api/admin/game/export")).status, 404);
    pass("admin API: 404 for players and logged-out visitors");

    assert.equal((await insiders[1].req("POST", `/api/play/squads/${squadId}`, { action: "lock" })).data.code, "not_creator");
    const lock = await insiders[0].req("POST", `/api/play/squads/${squadId}`, { action: "lock" });
    assert.equal(lock.data.status, "playing");
    assert.equal((await outsider.req("POST", "/api/play/squads/join", { code: codeStr })).data.code, "squad_locked");
    pass("only the creator locks; nobody joins after the lock");

    assert.equal((await insiders[0].req("GET", `/api/play/squads/${squadId}/council`)).data.code, "not_now");
    assert.equal((await insiders[0].req("GET", `/api/play/squads/${squadId}/reveal`)).data.code, "not_now");
    assert.equal((await insiders[0].req("POST", `/api/play/squads/${squadId}/council`, { vote: "TRUST" })).data.code, "not_now");
    pass("Council, votes and reveal refused before their time");

    // Play everyone through. First turn: attacks.
    const intro = await insiders[0].req("GET", `/api/play/squads/${squadId}/turn`);
    assert.equal(intro.data.kind, "INTRO", "a chapter starts with its intro (no clock)");
    assert.ok(!intro.text.includes("question"));
    const first = await insiders[0].req("POST", `/api/play/squads/${squadId}/turn`, { start: 1 });
    assert.equal(first.data.kind, "QUESTION");
    assert.equal(first.headers.get("cache-control"), "private, no-store");
    scan("turn", first.text, ["SAFE", "FATAL", "\"HIT\"", "outcome"]);
    const qid = String((first.data.question as { id: string }).id);
    assert.equal((await insiders[0].req("POST", `/api/play/squads/${squadId}/turn`, { questionId: "7.1", choice: "A" })).data.code, "wrong_question");
    const twice = await Promise.all([1, 2, 3].map(() => insiders[0].req("POST", `/api/play/squads/${squadId}/turn`, { questionId: qid, choice: "B" })));
    assert.ok(twice.every((t) => t.status === 200));
    const gist = (t: { data: Record<string, unknown> }) => JSON.stringify([t.data.outcome, t.data.line, t.data.hearts, (t.data.next as { question?: { id: string } } | undefined)?.question?.id]);
    assert.ok(twice.every((t) => gist(t) === gist(twice[0])), "3 parallel answers → one result");
    pass("intro first, start issues the question; no outcomes leak; wrong question refused; 3 parallel answers → 1 result");

    let turns = 0;
    const timings: number[] = [];
    for (const c of insiders) {
      let t = await c.req("GET", `/api/play/squads/${squadId}/turn`);
      for (let i = 0; i < 30; i++) {
        if (t.data.kind === "INTRO") {
          t = await c.req("POST", `/api/play/squads/${squadId}/turn`, { start: t.data.chapter });
          continue;
        }
        turns++;
        scan("turn", t.text, t.data.kind === "QUESTION" ? ["SAFE", "FATAL", "outcome"] : []);
        if (t.data.kind === "QUESTION") {
          const t0 = Date.now();
          const r = await c.req("POST", `/api/play/squads/${squadId}/turn`, { questionId: (t.data.question as { id: string }).id, choice: "ABCD"[i % 4] });
          timings.push(Date.now() - t0);
          assert.equal(r.status, 200, r.text);
          scan("answer", r.text, ["SAFE\",\"chapter", "FATAL\",\"chapter"]);
          if (r.data.finished) break;
          t = r.data.next ? { ...r, data: r.data.next as typeof r.data, text: JSON.stringify(r.data.next) } : await c.req("GET", `/api/play/squads/${squadId}/turn`);
        } else if (t.data.kind === "BITE") {
          const r = await c.req("POST", `/api/play/squads/${squadId}/turn`, { bite: "HIDDEN" });
          assert.equal(r.status, 200, r.text);
          t = r.data.next ? { ...r, data: r.data.next as typeof r.data, text: JSON.stringify(r.data.next) } : await c.req("GET", `/api/play/squads/${squadId}/turn`);
        } else break;
      }
    }
    timings.sort((a, b) => a - b);
    pass(`all 4 played to the end over HTTP, one request per move (${turns} moves; answer+next p50 ${timings[timings.length >> 1]} ms, p90 ${timings[Math.floor(timings.length * 0.9)]} ms)`);

    let squad = await insiders[0].req("GET", `/api/play/squads/${squadId}`);
    scan("squad", squad.text);
    if (squad.data.status === "council") {
      const views = await Promise.all(insiders.map((c) => c.req("GET", `/api/play/squads/${squadId}/council`)));
      const clues = views.map((v) => JSON.stringify(v.data.clues));
      assert.ok(clues.every((c) => c === clues[0]), "same clues for everyone");
      for (const v of views) scan("council", v.text);
      for (const [i, c] of insiders.entries()) {
        const r = await c.req("POST", `/api/play/squads/${squadId}/council`, { vote: i === 0 ? (views[0].data.choices as { value: string }[])[0].value : "TRUST" });
        assert.equal(r.status, 200, r.text);
      }
      pass("Council: same clues for all, 4 votes cast");
      squad = await insiders[0].req("GET", `/api/play/squads/${squadId}`);
    } else {
      pass(`Council skipped (status ${squad.data.status}: a confession reveals straight away)`);
    }
    assert.equal(squad.data.status, "revealed");
    const reveal = await insiders[1].req("GET", `/api/play/squads/${squadId}/reveal`);
    assert.equal(reveal.status, 200);
    scan("reveal", reveal.text);
    assert.equal((reveal.data.fates as unknown[]).length, 4);
    pass(`reveal: "${reveal.data.title}", ${reveal.data.survivalRate}% survived, no ids/emails/WhatsApp in any response`);

    assert.equal((await insiders[1].req("POST", `/api/play/squads/${squadId}/reveal`, { instagram: "@tester.one" })).status, 200);
    assert.equal((await insiders[1].req("POST", `/api/play/squads/${squadId}/reveal`, { instagram: "<script>" })).status, 400);
    pass("share claim accepted after the reveal; junk handle refused");

    // Each finisher's own ₹100 coupon is in their own view only; nobody sees
    // another player's coupon code or share handle in any response.
    const views = await Promise.all(insiders.map((c) => c.req("GET", `/api/play/squads/${squadId}`)));
    const codes = views.map((v) => (v.data.myCoupon as { code?: string } | null)?.code ?? null);
    const finished = codes.filter(Boolean).length;
    assert.equal(new Set(codes.filter(Boolean)).size, finished, "coupon codes are per person");
    for (const [i, c] of insiders.entries()) {
      const others = codes.filter((x, j) => x && j !== i) as string[];
      if (i !== 1) others.push("tester.one");
      for (const path of ["", "/reveal"]) scan(`P${i} ${path || "squad"}`, (await c.req("GET", `/api/play/squads/${squadId}${path}`)).text, others);
      scan(`P${i} list`, (await c.req("GET", "/api/play/squads")).text, others);
    }
    scan("outsider list", (await outsider.req("GET", "/api/play/squads")).text, codes.filter(Boolean) as string[]);
    pass(`coupons: ${finished} finishers each see only their own code; no one sees another's coupon or share handle`);

    // Rate limit: the read limit is 60 a minute per player.
    const burst = await Promise.all(Array.from({ length: 70 }, () => outsider.req("GET", "/api/play/squads")));
    const limitedCount = burst.filter((b) => b.status === 429).length;
    assert.ok(limitedCount >= 5, `70 reads in a burst → ${limitedCount} refused`);
    assert.equal(burst.find((b) => b.status === 429)?.data.code, "rate_limited");
    pass(`rate limit: 70 reads at once → ${70 - limitedCount} served, ${limitedCount} refused with 429`);

    // Cron endpoint: hidden without the secret, works with it.
    assert.equal((await anon.req("POST", "/api/play/cron")).status, 404);
    assert.equal((await anon.req("POST", "/api/play/cron", undefined, { "x-cron-secret": "wrong" })).status, 404);
    const cron = await anon.req("POST", "/api/play/cron", undefined, { "x-cron-secret": process.env.CRON_SECRET! });
    assert.equal(cron.status, 200);
    pass(`cron: 404 without the secret, runs with it (settled ${cron.data.settled})`);
  } finally {
    // Clean up through the database (test branch only).
    const { neon } = await import("@neondatabase/serverless");
    const sql = neon(process.env.GAME_DB_URL!);
    const ids = (await sql.query("select id from users where email like $1", [`e2e-${tag}-%@e2e.invalid`])).map((r) => r.id);
    // E2E_KEEP=1 leaves the accounts and squad on the test branch (e.g. to look at the admin pages); delete them after.
    if (process.env.E2E_KEEP === "1") console.log(`kept ${ids.length} test accounts: emails e2e-${tag}-*@e2e.invalid`);
    else if (ids.length) {
      await sql.query("delete from game_squads where creator_id = any($1)", [ids]);
      await sql.query("delete from game_members where user_id = any($1)", [ids]);
      await sql.query("delete from coupons where user_id = any($1)", [ids]);
      await sql.query("delete from users where id = any($1)", [ids]);
    }
    console.log(results.join("\n"));
    if (process.env.E2E_KEEP !== "1") console.log(`cleaned up ${ids.length} test accounts`);
  }
}

main().catch((e) => { console.error("FAIL", e instanceof Error ? e.message : e); process.exit(1); });
