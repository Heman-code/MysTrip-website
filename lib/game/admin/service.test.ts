// The admin draw end to end on the real migrations (PGlite): readiness,
// dry run, the three prizes in order, declines and redraws, "already won",
// coupons, share review, the export, and that every stored pick re-runs.
import { test, describe, beforeEach } from "node:test";
import assert from "node:assert/strict";
import type { PGlite } from "@electric-sql/pglite";
import { freshGameDb } from "../store/testdb";
import { MUJ_COLLEGE } from "../profile";
import { newRun } from "../engine/state";
import { GameError } from "../service/errors";
import { AdminService } from "./service";
import { drawLabel, pickSquad } from "./draw";

const HOUR = 3_600_000;
let db: PGlite;
let users: string[];
let clock: number;
let closesAt: number;
let admin: AdminService;
let tripId: string;

const code = async (p: Promise<unknown>) => {
  try { await p; return "ok"; } catch (e) { if (e instanceof GameError) return e.code; throw e; }
};

/** A revealed squad. `members` are user indexes; `stays` defaults to everyone. */
async function revealedSquad(name: string, members: number[], opts: { stays?: number[]; shares?: number[]; status?: string } = {}) {
  const [sq] = (await db.query<{ id: string }>(
    `INSERT INTO game_squads (code, name, creator_id, location_id) VALUES ($1, $2, $3, 'goa') RETURNING id`,
    [Math.random().toString(36).slice(2, 8).toUpperCase().replace(/[01OI]/g, "A").padEnd(6, "Z"), name, users[members[0]]])).rows;
  const memberIds: Record<number, string> = {};
  for (const u of members) {
    const state = { ...newRun("goa"), chapter: 8 };
    memberIds[u] = (await db.query<{ id: string }>(
      `INSERT INTO game_members (squad_id, user_id, display_name, state, chapter, finished_at, started_at)
       VALUES ($1, $2, $3, $4, 8, now(), now()) RETURNING id`, [sq.id, users[u], `Player ${u}`, JSON.stringify(state)])).rows[0].id;
  }
  for (const u of opts.shares ?? []) {
    await db.query(`UPDATE game_members SET share_handle = 'h${u}', share_claimed_at = now(), share_verified_at = now() WHERE id = $1`, [memberIds[u]]);
  }
  const stays = (opts.stays ?? members).map((u) => memberIds[u]);
  const status = opts.status ?? "revealed";
  await db.query(
    `UPDATE game_squads SET status = $2::varchar, locked_at = now(), revealed_at = CASE WHEN $2::varchar = 'revealed' THEN now() END,
            result = CASE WHEN $2::varchar = 'revealed' THEN $3::jsonb END WHERE id = $1`,
    [sq.id, status, JSON.stringify({ stays, title: "Unbreakable Tribe" })]);
  return { id: sq.id, memberIds };
}

async function setup() {
  ({ db, users } = await freshGameDb(12));
  // Users 0–9 are MUJ students with a registration number; 10–11 are not.
  for (const [i, u] of users.entries()) {
    await db.query(`UPDATE users SET whatsapp = '+919800000000', college = $2, registration_no = $3 WHERE id = $1`,
      [u, i < 10 ? MUJ_COLLEGE : "Elsewhere", i < 10 ? `REG${1000 + i}` : null]);
  }
  tripId = (await db.query<{ id: string }>(`INSERT INTO trips (slug, title) VALUES ('udaipur-kite', 'Udaipur Kite Festival') RETURNING id`)).rows[0].id;
  clock = Date.now();
  closesAt = clock + HOUR;
  admin = new AdminService((await import("../store/testdb")).pgliteSql(db), () => clock, closesAt);
}

describe("admin draw", () => {
  beforeEach(setup);

  test("full draw: readiness, dry run, three prizes, already-won, declines, redraw, coupons", async () => {
    const A = await revealedSquad("A", [0, 1, 2], { shares: [0, 1] });   // 3 entries
    await revealedSquad("B", [3, 4]);                                      // 1 entry
    await revealedSquad("C", [5, 10], { stays: [5, 10] });                 // one MUJ chit
    await revealedSquad("D", [6, 7, 8], { stays: [6] });                   // 7, 8 voted out
    await revealedSquad("E", [10, 11]);                                    // no MUJ: never drawn
    const late = await revealedSquad("F", [9, 0], { status: "playing" });

    // Before 31 Dec 23:59: only a dry run, and it stores nothing.
    assert.equal(await code(admin.draw(1, "a@x", false)), "not_now");
    const dry = await admin.draw(1, "a@x", true);
    assert.ok(["A", "B", "C", "D"].includes(dry.squadName));
    assert.equal(dry.totalEntries, 3 + 1 + 1 + 1);
    assert.equal((await db.query(`SELECT 1 FROM game_draws`)).rows.length, 0);

    // After the close, a squad still playing blocks the real draw.
    clock = closesAt + 1;
    const ready = await admin.readyForFinalDraw();
    assert.equal(ready.ok, false);
    await db.query(`UPDATE game_squads SET status = 'expired' WHERE id = $1`, [late.id]);
    assert.deepEqual(await admin.readyForFinalDraw(), { ok: true });

    // Prize 1.
    const d1 = await admin.draw(1, "a@x", false);
    assert.equal(await code(admin.draw(1, "a@x", false)), "not_now", "drawn once only");
    assert.equal(await code(admin.draw(2, "a@x", false)), "not_now", "prize 2 waits for prize 1's winner");
    assert.equal(await code(admin.recordWinner(1, users[11])), "bad_request", "not on the chits");
    const w1 = d1.chits[0].userId;
    await admin.recordWinner(1, w1);
    assert.equal(await code(admin.recordWinner(1, d1.chits.at(-1)!.userId)), d1.chits.length > 1 ? "not_now" : "bad_request");
    assert.equal(await code(admin.issuePrizeCoupons(1, tripId)), "not_now", "coupons wait for the ID check");
    await admin.confirmWinner(1);
    assert.ok((await db.query<{ v: unknown }>(`SELECT college_verified_at AS v FROM users WHERE id = $1`, [w1])).rows[0].v);

    // Prize 2: never the same squad again; the prize-1 winner is off every other squad's chits.
    const d2 = await admin.draw(2, "a@x", false);
    assert.notEqual(d2.squadId, d1.squadId);
    assert.ok(!d2.pool.some((c) => c.id === d1.squadId), "prize 1's squad isn't in prize 2's pool");
    assert.ok(!d2.chits.some((c) => c.userId === w1));
    // Decline everyone on prize 2's chits, then redraw.
    assert.equal(await code(admin.redraw(2, "a@x")), "not_now", "names still on the chits");
    for (const c of d2.chits) {
      await admin.recordWinner(2, c.userId);
      assert.equal(await code(admin.declineWinner(2, "", "a@x")), "bad_request", "needs a reason");
      await admin.declineWinner(2, "Can't travel 14-17 Jan", "a@x");
      assert.equal(await code(admin.recordWinner(2, c.userId)), "bad_request", "declined names can't be picked again");
    }
    const d2b = await admin.redraw(2, "a@x");
    assert.ok(!d2b.pool.some((c) => c.id === d1.squadId || c.id === d2.squadId), "a redraw skips every squad drawn before");
    assert.notEqual(d2b.squadId, d2.squadId);
    assert.notEqual(d2b.squadId, d1.squadId);
    await admin.recordWinner(2, d2b.chits[0].userId);
    await admin.confirmWinner(2);

    // Prize 3, then coupons.
    const left = await admin.draw(3, "a@x", false).catch((e) => e);
    if (!(left instanceof GameError)) {
      await admin.recordWinner(3, left.chits[0].userId);
      await admin.confirmWinner(3);
      await admin.issuePrizeCoupons(3, null);
    }

    assert.equal(await code(admin.issuePrizeCoupons(1, null)), "bad_request", "the free trip needs the trip");
    const issued = await admin.issuePrizeCoupons(1, tripId);
    const again = await admin.issuePrizeCoupons(1, tripId);
    assert.deepEqual(again, issued, "repeating issues nothing new");
    const rows = (await db.query<{ user_id: string; pct: number; cap: string; trip_id: string | null; source: string }>(
      `SELECT user_id, discount_percent AS pct, max_discount_amount::text AS cap, trip_id, source FROM coupons WHERE source LIKE 'lts:draw:1:%'`)).rows;
    const win = rows.find((r) => r.user_id === w1)!;
    assert.deepEqual([win.pct, win.trip_id, win.source], [100, tripId, "lts:draw:1:winner"]);
    for (const r of rows.filter((r) => r.user_id !== w1)) assert.deepEqual([r.pct, r.cap, r.trip_id], [100, "1000.00", null]);
    assert.equal(rows.length, d1.chits.length);
    assert.equal(await code(admin.declineWinner(1, "late", "a@x")), "not_now", "no declines after coupons");

    // Every stored pick re-runs to the same squad from its seed and pool.
    const stored = (await db.query<{ rank: number; squad_id: string; seed: string; pool: { id: string; entries: number }[]; notes: string }>(
      `SELECT prize_rank AS rank, squad_id, seed, pool, notes FROM game_draws`)).rows;
    for (const s of stored) {
      const redraws = JSON.parse(s.notes).previous.length;
      assert.equal(await pickSquad(s.pool, s.seed, drawLabel(s.rank, redraws)), s.squad_id, `prize ${s.rank} re-runs`);
    }

    const state = await admin.drawState();
    assert.equal(state.ranks[0].drawn!.winner!.reg, (await db.query<{ r: string }>(`SELECT registration_no AS r FROM users WHERE id = $1`, [w1])).rows[0].r);
    assert.ok(state.ranks[1].drawn!.redraws === 1);
    void A;
  });

  test("share review: tick or reject before the draw; fixed after it starts", async () => {
    const s = await revealedSquad("A", [0, 1]);
    const later = await revealedSquad("B", [2, 3]);
    await db.query(`UPDATE game_members SET share_handle = 'y', share_claimed_at = now() WHERE id = $1`, [later.memberIds[2]]);
    await db.query(`UPDATE game_members SET share_handle = 'x', share_claimed_at = now() WHERE id = ANY($1::uuid[])`, [Object.values(s.memberIds)]);
    assert.equal((await admin.shareClaims()).length, 3);
    await admin.reviewShare(s.memberIds[0], true, "a@x");
    assert.equal(await code(admin.reviewShare(s.memberIds[0], true, "a@x")), "not_now", "already reviewed");
    await admin.reviewShare(s.memberIds[1], false, "a@x");
    const claims = await admin.shareClaims();
    assert.equal(claims.length, 2);
    assert.equal(claims.find((c) => c.verifiedAt)!.verifiedBy, "a@x");
    assert.equal((await admin.entries())[0].entries, 2);
    assert.equal(await code(admin.reviewShare("nope", true, "a@x")), "bad_request");

    clock = closesAt + 1;
    await admin.draw(1, "a@x", false);
    assert.equal(await code(admin.reviewShare(later.memberIds[2], true, "a@x")), "not_now", "a pending claim can't be ticked once drawing starts");
  });

  test("eligibility export: a row per member with the reason; no spreadsheet formulas", async () => {
    await revealedSquad("=HYPERLINK(\"x\")", [0, 10, 11], { stays: [0, 10] });
    const out = await admin.eligibilityCsv();
    const lines = out.trim().split("\n");
    assert.equal(lines[0], "squad_code,squad_name,entries,verified_shares,in_draw,player,registration_no,status");
    assert.equal(lines.length, 3, "two eligible members (11 was voted out)");
    assert.ok(lines.every((l, i) => i === 0 || l.split(",")[1].startsWith("\"'=")), "formula defused");
    assert.match(out, /Player 0,REG1000,on chits/);
    assert.match(out, /Player 10,,"eligible, not MUJ"/);
  });

  test("finisher coupon backfill: once per finisher", async () => {
    await revealedSquad("A", [0, 1]);
    await revealedSquad("B", [0, 2]);
    assert.equal(await admin.issueFinisherCoupons(), 3);
    assert.equal(await admin.issueFinisherCoupons(), 0);
    const s = await admin.stats();
    assert.equal(s.coupons, 3);
    assert.equal(s.finishers, 3);
    assert.equal(s.squads.revealed, 2);
  });
});
