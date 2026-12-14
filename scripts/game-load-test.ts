// Load test for Last Trip Standing: N players in squads of 3, all playing at
// once through the real HTTP API, against a server on the Neon `game-test`
// branch. Counts requests per game, latency and errors, then deletes
// everything it made.
//
//   BASE=http://localhost:8787 PLAYERS=300 npx tsx scripts/game-load-test.ts
//
// Accounts are made straight in the test database (same as game-api-e2e.ts).
// Refuses to run if GAME_DB_URL is the production database.
import dotenv from "dotenv";

dotenv.config({ path: ".env.local", quiet: true });
const BASE = process.env.BASE ?? "http://localhost:8787";
const PLAYERS = Number(process.env.PLAYERS ?? 300);
const THINK_MS = Number(process.env.THINK_MS ?? 1500); // average pause before each answer
if (!process.env.GAME_DB_URL || new URL(process.env.GAME_DB_URL).host === new URL(process.env.DATABASE_URL!).host) {
  throw new Error("Needs GAME_DB_URL (a test branch) and a server running on it.");
}

type Res = { status: number; data: Record<string, unknown> };
const stats = { requests: 0, byRoute: new Map<string, number[]>(), errors: new Map<string, number>() };
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const think = () => sleep(THINK_MS * (0.4 + Math.random() * 1.2));

async function req(token: string, method: string, path: string, body?: unknown, route = path): Promise<Res> {
  for (let attempt = 0; ; attempt++) {
    const t0 = performance.now();
    stats.requests++;
    let status = 0;
    let data: Record<string, unknown> = {};
    try {
      const r = await fetch(BASE + path, {
        method,
        headers: { cookie: `authjs.session-token=${token}`, origin: BASE, ...(body ? { "content-type": "application/json" } : {}) },
        body: body ? JSON.stringify(body) : undefined,
      });
      status = r.status;
      data = await r.json().catch(() => ({}));
    } catch {
      status = -1;
    }
    const ms = performance.now() - t0;
    const key = `${method} ${route}`;
    (stats.byRoute.get(key) ?? stats.byRoute.set(key, []).get(key)!).push(ms);
    if (status === 200) return { status, data };
    const errKey = `${key} → ${status} ${String(data.code ?? "")}${status === 409 ? ` "${String(data.error ?? "")}"` : ""}`;
    stats.errors.set(errKey, (stats.errors.get(errKey) ?? 0) + 1);
    // Same as the real client: back off and retry 429/503/network errors.
    if ((status === 429 || status === 503 || status === -1) && attempt < 6) {
      await sleep(800 * 1.6 ** attempt);
      continue;
    }
    return { status, data };
  }
}

async function playRun(token: string, id: string) {
  const base = `/api/play/squads/${id}`;
  let t = await req(token, "GET", `${base}/turn`, undefined, "squad/turn");
  for (let i = 0; i < 40 && t.status === 200; i++) {
    const v = t.data;
    if (v.kind === "INTRO") {
      await sleep(800);
      t = await req(token, "POST", `${base}/turn`, { start: v.chapter }, "squad/turn (start)");
    } else if (v.kind === "QUESTION") {
      await think();
      const r = await req(token, "POST", `${base}/turn`, { questionId: (v.question as { id: string }).id, choice: "ABCD"[Math.floor(Math.random() * 4)] }, "squad/turn (answer)");
      if (r.status !== 200 || r.data.finished) return;
      t = r.data.next ? { status: 200, data: r.data.next as Record<string, unknown> } : await req(token, "GET", `${base}/turn`, undefined, "squad/turn");
    } else if (v.kind === "BITE") {
      await think();
      const r = await req(token, "POST", `${base}/turn`, { bite: Math.random() < 0.5 ? "HIDDEN" : "CONFESSED" }, "squad/turn (bite)");
      t = r.data.next ? { status: 200, data: r.data.next as Record<string, unknown> } : await req(token, "GET", `${base}/turn`, undefined, "squad/turn");
    } else return;
  }
}

async function squadGame(tokens: string[]) {
  const created = await req(tokens[0], "POST", "/api/play/squads", undefined, "squads (create)");
  if (created.status !== 200) return false;
  const id = String(created.data.id);
  for (const t of tokens.slice(1)) await req(t, "POST", "/api/play/squads/join", { code: created.data.code }, "join");
  await req(tokens[0], "POST", `/api/play/squads/${id}`, { action: "lock" }, "squad (lock)");
  await Promise.all(tokens.map((t) => playRun(t, id)));
  // Then what the screens do: a squad refresh each, the Council, the reveal.
  const s = await Promise.all(tokens.map((t) => req(t, "GET", `/api/play/squads/${id}`, undefined, "squad")));
  if (s[0].data.status === "council") {
    const c = await Promise.all(tokens.map((t) => req(t, "GET", `/api/play/squads/${id}/council`, undefined, "council")));
    await Promise.all(tokens.map(async (t, i) => {
      await think();
      const choices = (c[i].data.choices as { value: string }[] | undefined) ?? [{ value: "TRUST" }];
      await req(t, "POST", `/api/play/squads/${id}/council`, { vote: choices[Math.floor(Math.random() * choices.length)].value }, "council (vote)");
    }));
  }
  const after = await Promise.all(tokens.map((t) => req(t, "GET", `/api/play/squads/${id}`, undefined, "squad")));
  if (after[0].data.status !== "revealed") return false;
  await Promise.all(tokens.map((t) => req(t, "GET", `/api/play/squads/${id}/reveal`, undefined, "reveal")));
  return true;
}

const pct = (xs: number[], p: number) => Math.round([...xs].sort((a, b) => a - b)[Math.min(xs.length - 1, Math.floor(xs.length * p))]);

async function main() {
  const { neon } = await import("@neondatabase/serverless");
  const { encode } = await import("@auth/core/jwt");
  const sql = neon(process.env.GAME_DB_URL!);
  const tag = crypto.randomUUID().slice(0, 6);
  try {
    const rows = await sql.query(
      `insert into users (full_name, email, whatsapp, college, registration_no)
       select 'Load ' || g, 'load-' || $1 || '-' || g || '@load.invalid', '+91' || (7000000000 + g)::text || '', 'Other', null
         from generate_series(1, $2::int) g returning id, full_name, email`, [tag, PLAYERS]);
    const tokens = await Promise.all(rows.map((u) => encode({
      token: { sub: u.id, id: u.id, name: u.full_name, email: u.email, role: "user", college: "" },
      secret: process.env.AUTH_SECRET!, salt: "authjs.session-token", maxAge: 7200,
    })));
    const squads: string[][] = [];
    for (let i = 0; i + 3 <= tokens.length; i += 3) squads.push(tokens.slice(i, i + 3));
    console.log(`${PLAYERS} players, ${squads.length} squads of 3, think ~${THINK_MS} ms, against ${BASE}`);

    const t0 = Date.now();
    const done = await Promise.all(squads.map(async (s, i) => { await sleep(Math.random() * 5000 + i * 0); return squadGame(s); }));
    const secs = (Date.now() - t0) / 1000;

    const all = [...stats.byRoute.values()].flat();
    console.log(`\n${done.filter(Boolean).length}/${squads.length} squads reached the reveal in ${secs.toFixed(0)} s`);
    console.log(`${stats.requests} API requests = ${(stats.requests / squads.length).toFixed(1)} per squad game, ${(stats.requests / (squads.length * 3)).toFixed(1)} per player; peak ~${(stats.requests / secs).toFixed(0)} req/s`);
    console.log(`latency all: p50 ${pct(all, 0.5)} ms, p90 ${pct(all, 0.9)} ms, p99 ${pct(all, 0.99)} ms`);
    for (const [k, v] of [...stats.byRoute].sort((a, b) => b[1].length - a[1].length)) {
      console.log(`  ${k.padEnd(28)} n=${String(v.length).padStart(5)}  p50 ${pct(v, 0.5)} ms  p90 ${pct(v, 0.9)} ms`);
    }
    console.log(stats.errors.size ? "non-200 responses (retried like the real client):" : "no errors");
    for (const [k, n] of stats.errors) console.log(`  ${k}: ${n}`);
  } finally {
    const ids = (await sql.query("select id from users where email like $1", [`load-${tag}-%@load.invalid`])).map((r) => r.id);
    if (ids.length) {
      await sql.query("delete from game_squads where creator_id = any($1)", [ids]);
      await sql.query("delete from game_members where user_id = any($1)", [ids]);
      await sql.query("delete from coupons where user_id = any($1)", [ids]);
      await sql.query("delete from users where id = any($1)", [ids]);
    }
    console.log(`cleaned up ${ids.length} load-test accounts`);
  }
}

main().catch((e) => { console.error("FAIL", e instanceof Error ? e.message : e); process.exit(1); });
