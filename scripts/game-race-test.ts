// Real concurrency test for the game store, through the production code path
// (Neon over HTTP). Fires simultaneous requests and checks the invariants.
//
//   GAME_DB_URL=<Neon BRANCH url, migration applied> npx tsx scripts/game-race-test.ts
//
// Refuses to run against the production database. Creates throwaway users
// (emails end in @race.invalid) and squads, and deletes them afterwards.
import assert from "node:assert/strict";
import dotenv from "dotenv";
import { neonGameSql } from "../lib/game/store/sql";
import { GameStore } from "../lib/game/store/repo";
import { cryptoRng } from "../lib/game/engine/rng";

dotenv.config({ path: ".env.local" });
const target = process.env.GAME_DB_URL;
if (!target) throw new Error("Set GAME_DB_URL to a Neon branch.");
if (new URL(target).host === new URL(process.env.DATABASE_URL ?? "http://none").host) {
  throw new Error("Refusing: GAME_DB_URL is the production database. Use a branch.");
}

async function main(target: string) {
const sql = await neonGameSql(target);
const store = new GameStore(sql);
const rng = cryptoRng();
const tag = crypto.randomUUID().slice(0, 8);
const users: string[] = [];
const squads: string[] = [];
const results: string[] = [];
const report = (name: string, ok: boolean, detail: string) => {
  results.push(`${ok ? "PASS" : "FAIL"}  ${name}: ${detail}`);
  assert.ok(ok, `${name}: ${detail}`);
};

try {
  for (let i = 0; i < 12; i++) {
    const [u] = await sql.query<{ id: string }>(
      `INSERT INTO users (full_name, email) VALUES ($1, $2) RETURNING id`, [`Race ${i}`, `race-${tag}-${i}@race.invalid`]);
    users.push(u.id);
  }

  // 1. Eleven people join a squad at the same instant: exactly 4 members.
  const sq = await store.createSquad(users[0], "R0", rng);
  squads.push(sq.id);
  const joins = await Promise.allSettled(users.slice(1).map((u, i) => store.joinSquad(sq.code, u, `R${i + 1}`)));
  const members = await store.getMembers(sq.id);
  report("11 simultaneous joins", members.length === 4,
    `${members.length} members, ${joins.filter((j) => j.status === "fulfilled").length} joins accepted`);

  // 2. Lock while two others try to join: never more than 4, never joined after lock.
  const [lock] = await Promise.all([store.lockSquad(sq.id, users[0]), store.joinSquad(sq.code, users[10], "X").catch(() => null)]);
  report("lock during joins", lock === "ok" && (await store.getMembers(sq.id)).length === 4, `lock=${lock}`);

  // 3. All four members claim the bite at once, five times each: exactly one bite.
  const bites = await Promise.all(members.flatMap((m) => Array.from({ length: 5 }, () => store.claimBite(sq.id, m.userId))));
  report("20 simultaneous bite claims", bites.filter(Boolean).length === 1, `${bites.filter(Boolean).length} won`);

  // 4. Same answer saved from 10 tabs at once: exactly one save wins.
  const m0 = members[0];
  const saves = await Promise.all(Array.from({ length: 10 }, () => store.saveRun(m0.id, m0.version, m0.state, null)));
  report("10 simultaneous saves", saves.filter((v) => v !== null).length === 1, `${saves.filter((v) => v !== null).length} won`);

  // 5. Everyone finishes at once and each tries to open the Council: opened exactly once.
  const fresh = await store.getMembers(sq.id);
  await Promise.all(fresh.map((m) => store.saveRun(m.id, m.version, { ...m.state, chapter: 8 }, null)));
  const opens = await Promise.all(fresh.flatMap((m, i) => [store.openCouncil(sq.id, [`c${i}`]), store.openCouncil(sq.id, [`d${i}`])]));
  const after = (await store.getSquad(sq.id))!;
  report("8 simultaneous Council opens", opens.filter((o) => o === "ok").length === 1 && after.status === "council",
    `${opens.filter((o) => o === "ok").length} opened, status ${after.status}`);

  // 6. Each member double-votes at once: one vote each.
  const votes = await Promise.all(fresh.flatMap((m) => [store.castVote(m.id, "TRUST"), store.castVote(m.id, "TRUST")]));
  report("double votes", votes.filter(Boolean).length === 4, `${votes.filter(Boolean).length} recorded`);

  // 7. Reveal from 4 members at once: exactly one result stored.
  const reveals = await Promise.all(fresh.map(() => store.reveal(sq.id, { title: "race" } as never, 4)));
  report("4 simultaneous reveals", reveals.filter((r) => r === "ok").length === 1, reveals.join(","));

  // 8. Creator removes an idle member at the instant that member starts playing.
  const sq2 = await store.createSquad(users[0], "R0", rng);
  squads.push(sq2.id);
  for (const u of users.slice(4, 7)) await store.joinSquad(sq2.code, u, "Y");
  await store.lockSquad(sq2.id, users[0]);
  const idle = (await store.getMembership(sq2.id, users[4]))!;
  const [removed, started] = await Promise.all([
    store.removeIdleMember(sq2.id, users[0], users[4], 0),
    store.saveRun(idle.id, idle.version, idle.state, null),
  ]);
  const stillThere = (await store.getMembership(sq2.id, users[4])) !== null;
  const consistent = (removed === "ok" && started === null && !stillThere) || (removed === "started" && started !== null && stillThere);
  report("remove vs start", consistent, `remove=${removed}, start=${started === null ? "lost" : "won"}, member ${stillThere ? "kept" : "removed"}`);
} finally {
  for (const id of squads) await sql.query(`DELETE FROM game_squads WHERE id = $1`, [id]).catch(() => {});
  await sql.query(`DELETE FROM users WHERE email LIKE $1`, [`race-${tag}-%@race.invalid`]).catch(() => {});
  console.log(results.join("\n"));
}
}

main(target).catch((err) => { console.error(err instanceof Error ? err.message : err); process.exit(1); });
