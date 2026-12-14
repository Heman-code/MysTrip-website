// Store tests: the real migration file on a real Postgres engine (PGlite).
// PGlite runs one query at a time, so true races are tested on a Neon branch
// (scripts/game-race-test.ts); these tests prove every guard and code path.
import { test, describe, before } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { GameStore, type IssuedQuestion } from "./repo";
import { guarded, GameDbError, type GameSql } from "./sql";
import { seededRng } from "../engine/rng";
import type { SquadResult } from "../engine/council";

const MIGRATION = path.join(process.cwd(), "lib/db/migrations/0001_last_trip_standing.sql");

function pgliteSql(db: PGlite): GameSql {
  return {
    query: (text, params = []) => guarded(async () => (await db.query(text, params)).rows as never),
    batch: (statements) => guarded(async () => {
      await db.transaction(async (tx) => {
        for (const s of statements) await tx.query(s.text, s.params ?? []);
      });
    }),
  };
}

let db: PGlite;
let store: GameStore;
const rng = seededRng(42);
const users: string[] = [];

async function fresh() {
  db = new PGlite();
  // Minimal stand-in for the existing users table; the migration adds its own columns.
  await db.exec(`CREATE TABLE users (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), full_name varchar(255) NOT NULL, email varchar(255) NOT NULL UNIQUE)`);
  await db.exec(fs.readFileSync(MIGRATION, "utf8"));
  store = new GameStore(pgliteSql(db));
  users.length = 0;
  for (let i = 0; i < 6; i++) {
    users.push((await db.query<{ id: string }>(`INSERT INTO users (full_name, email) VALUES ($1, $2) RETURNING id`, [`U${i}`, `u${i}@x.in`])).rows[0].id);
  }
}

const code = async (p: Promise<unknown>) => {
  try { await p; return "ok"; } catch (e) { return e instanceof GameDbError ? e.code : `other: ${(e as Error).message}`; }
};

async function squadOf(n: number) {
  const sq = await store.createSquad(users[0], "Asha", rng);
  for (let i = 1; i < n; i++) await store.joinSquad(sq.code, users[i], `P${i}`);
  return sq;
}

describe("creating and joining", () => {
  before(fresh);
  test("create: code, name, location, creator is the first member", async () => {
    const sq = await store.createSquad(users[0], "Asha", rng);
    assert.match(sq.code, /^[A-HJ-NP-Z2-9]{6}$/);
    assert.match(sq.name, /^The /);
    assert.equal(sq.status, "forming");
    const members = await store.getMembers(sq.id);
    assert.equal(members.length, 1);
    assert.equal(members[0].userId, users[0]);
    assert.equal(members[0].state.locationId, sq.locationId);
    assert.equal(members[0].version, 0);
  });
  test("join, join again (not an error), unknown code, 5th member", async () => {
    const sq = await store.createSquad(users[0], "Asha", rng);
    assert.deepEqual(await store.joinSquad(sq.code, users[1], "B"), { squadId: sq.id, already: false });
    assert.deepEqual(await store.joinSquad(sq.code, users[1], "B"), { squadId: sq.id, already: true });
    assert.equal(await code(store.joinSquad("ZZZZZZ", users[2], "C")), "not_found");
    await store.joinSquad(sq.code, users[2], "C");
    await store.joinSquad(sq.code, users[3], "D");
    assert.equal(await code(store.joinSquad(sq.code, users[4], "E")), "squad_full");
    assert.equal((await store.getMembers(sq.id)).length, 4);
  });
  test("the database itself refuses a 5th member, even bypassing the store", async () => {
    const sq = await squadOf(4);
    const err = await code(guarded(() => db.query(`INSERT INTO game_members (squad_id, user_id, display_name, state) VALUES ($1, $2, 'x', '{}')`, [sq.id, users[5]])));
    assert.equal(err, "squad_full");
  });
});

describe("leaving, disbanding, locking", () => {
  before(fresh);
  test("a member can leave before the lock; the creator can't", async () => {
    const sq = await squadOf(3);
    assert.equal(await store.leaveSquad(sq.id, users[2]), true);
    assert.equal(await code(store.leaveSquad(sq.id, users[0])), "creator_cannot_leave");
  });
  test("lock: too few, not the creator, ok, then no joins or leaves", async () => {
    const solo = await store.createSquad(users[0], "Asha", rng);
    assert.equal(await store.lockSquad(solo.id, users[0]), "too_few");
    const sq = await squadOf(2);
    assert.equal(await store.lockSquad(sq.id, users[1]), "not_creator");
    assert.equal(await store.lockSquad(sq.id, users[0]), "ok");
    assert.equal(await store.lockSquad(sq.id, users[0]), "not_forming");
    assert.equal(await code(store.joinSquad(sq.code, users[3], "D")), "squad_locked");
    assert.equal(await code(store.leaveSquad(sq.id, users[1])), "squad_locked");
    assert.equal((await store.getSquad(sq.id))!.status, "playing");
  });
  test("disband: creator only, only before the lock", async () => {
    const sq = await squadOf(2);
    assert.equal(await store.disbandSquad(sq.id, users[1]), false);
    assert.equal(await store.disbandSquad(sq.id, users[0]), true);
    assert.equal(await store.getSquad(sq.id), null);
    const locked = await squadOf(2);
    await store.lockSquad(locked.id, users[0]);
    assert.equal(await store.disbandSquad(locked.id, users[0]), false);
  });
  test("rename re-rolls before the lock only", async () => {
    const sq = await squadOf(2);
    assert.match((await store.renameSquad(sq.id, users[0], rng))!, /^The /);
    assert.equal(await store.renameSquad(sq.id, users[1], rng), null);
  });
  test("a member row can't be moved to another user", async () => {
    const sq = await squadOf(2);
    const err = await code(guarded(() => db.query(`UPDATE game_members SET user_id = $2 WHERE squad_id = $1 AND user_id = $3`, [sq.id, users[5], users[1]])));
    assert.equal(err, "member_identity_immutable");
  });
});

describe("removing an idle member (G8)", () => {
  before(fresh);
  test("only after the idle window, never-started members, 2+ left, creator only", async () => {
    const sq = await squadOf(3);
    await store.lockSquad(sq.id, users[0]);
    assert.equal(await store.removeIdleMember(sq.id, users[0], users[2], 48), "too_soon");
    assert.equal(await store.removeIdleMember(sq.id, users[1], users[2], 0), "not_creator");
    assert.equal(await store.removeIdleMember(sq.id, users[0], users[0], 0), "is_creator");
    const m1 = (await store.getMembership(sq.id, users[1]))!;
    await store.saveRun(m1.id, m1.version, m1.state, null); // member 1 starts playing
    assert.equal(await store.removeIdleMember(sq.id, users[0], users[1], 0), "started");
    assert.equal(await store.removeIdleMember(sq.id, users[0], users[2], 0), "ok");
    assert.equal((await store.getMembers(sq.id)).length, 2);
    const two = await squadOf(2);
    await store.lockSquad(two.id, users[0]);
    assert.equal(await store.removeIdleMember(two.id, users[0], users[1], 0), "too_few");
  });
  test("ordinary deletes after the lock are still refused", async () => {
    const sq = await squadOf(3);
    await store.lockSquad(sq.id, users[0]);
    assert.equal(await code(store.leaveSquad(sq.id, users[2])), "squad_locked");
  });
});

describe("runs, bite, council, reveal", () => {
  before(fresh);
  test("saveRun is compare-and-swap; finishing sets finished_at", async () => {
    const sq = await squadOf(2);
    await store.lockSquad(sq.id, users[0]);
    const m = (await store.getMembership(sq.id, users[0]))!;
    const q: IssuedQuestion = { kind: "QUESTION", chapter: 1, questionId: "1.1", issuedAt: 1, deadline: 2 };
    assert.equal(await store.saveRun(m.id, 0, m.state, q), 1);
    assert.equal(await store.saveRun(m.id, 0, m.state, null), null, "stale version must lose");
    const after = (await store.getMembership(sq.id, users[0]))!;
    assert.deepEqual(after.currentQuestion, q);
    assert.ok(after.startedAt && !after.finishedAt);
    assert.equal(await store.saveRun(m.id, 1, { ...m.state, chapter: 8 }, null), 2);
    assert.ok((await store.getMembership(sq.id, users[0]))!.finishedAt);
  });
  test("one bite per squad, only members, only while playing", async () => {
    const forming = await squadOf(2);
    assert.equal(await store.claimBite(forming.id, users[1]), false);
    const sq = await squadOf(3);
    await store.lockSquad(sq.id, users[0]);
    assert.equal(await code(store.claimBite(sq.id, users[5])), "bitten_not_member");
    assert.equal(await store.claimBite(sq.id, users[1]), true);
    assert.equal(await store.claimBite(sq.id, users[2]), false);
    assert.equal(await code(guarded(() => db.query(`UPDATE game_squads SET bitten_user_id = NULL WHERE id = $1`, [sq.id]))), "bite_is_permanent");
  });
  test("council waits for everyone; votes are write-once and only in council; reveal is final", async () => {
    const sq = await squadOf(3);
    await store.lockSquad(sq.id, users[0]);
    const members = await store.getMembers(sq.id);
    assert.equal(await store.castVote(members[0].id, "TRUST"), false, "no voting before the Council");
    await store.saveRun(members[0].id, 0, { ...members[0].state, chapter: 8 }, null);
    assert.equal(await store.openCouncil(sq.id, ["a", "b", "c"]), "unfinished");
    for (const m of members.slice(1)) await store.saveRun(m.id, 0, { ...m.state, chapter: 8 }, null);
    assert.equal(await store.openCouncil(sq.id, ["a", "b", "c"]), "ok");
    assert.equal(await store.openCouncil(sq.id, ["x", "y", "z"]), "not_playing");
    assert.deepEqual((await store.getSquad(sq.id))!.clues, ["a", "b", "c"]);

    assert.equal(await store.castVote(members[0].id, members[1].id), true);
    assert.equal(await store.castVote(members[0].id, "TRUST"), false, "votes are write-once");
    const result = { title: "Unbreakable Tribe" } as SquadResult;
    assert.equal(await store.reveal(sq.id, result, 0), "stale", "result must reflect every stored vote");
    assert.equal(await store.reveal(sq.id, result, 1), "ok");
    assert.equal(await store.reveal(sq.id, result, 1), "already_revealed");
    assert.equal(await code(guarded(() => db.query(`UPDATE game_squads SET result = '{}' WHERE id = $1`, [sq.id]))), "result_is_final");
    assert.equal(await store.castVote(members[1].id, "TRUST"), false, "no voting after the reveal");
  });
  test("deadline reveal straight from playing (decision #3)", async () => {
    const sq = await squadOf(2);
    await store.lockSquad(sq.id, users[0]);
    assert.equal(await store.reveal(sq.id, {} as SquadResult, 0), "bad_status");
    assert.equal(await store.reveal(sq.id, {} as SquadResult, 0, true), "ok");
  });
  test("share claims only after the reveal", async () => {
    const sq = await squadOf(2);
    await store.lockSquad(sq.id, users[0]);
    const [m] = await store.getMembers(sq.id);
    assert.equal(await store.claimShare(m.id, "asha.travels"), false);
    await store.reveal(sq.id, {} as SquadResult, 0, true);
    assert.equal(await store.claimShare(m.id, "asha.travels"), true);
  });
});

describe("lobby helpers and deadline", () => {
  before(fresh);
  test("listSquadsForUser, lastGameQuestionIds, expireUnlocked", async () => {
    const a = await squadOf(2);
    const b = await squadOf(3);
    const list = await store.listSquadsForUser(users[1]);
    assert.deepEqual(list.map((s) => s.id).sort(), [a.id, b.id].sort());
    assert.equal(list.find((s) => s.id === b.id)!.memberCount, 3);

    await store.lockSquad(a.id, users[0]);
    const ma = (await store.getMembership(a.id, users[1]))!;
    const played = { ...ma.state, answers: [{ chapter: 1, questionId: "1.4", choice: "A", outcome: "SAFE", heartsAfter: 3, line: null }] } as typeof ma.state;
    await store.saveRun(ma.id, 0, played, null);
    const mb = (await store.getMembership(b.id, users[1]))!;
    assert.deepEqual([...(await store.lastGameQuestionIds(users[1], mb.id))], ["1.4"]);

    assert.equal(await store.expireUnlocked(), 1); // b is still forming
    assert.equal((await store.getSquad(b.id))!.status, "expired");
    assert.equal((await store.getSquad(a.id))!.status, "playing");
  });
});
