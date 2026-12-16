// Game service tests: whole games on the real migration (PGlite), a fake
// clock, and the attacks from PLAN.md Phase 4.
import { test, describe, beforeEach } from "node:test";
import assert from "node:assert/strict";
import type { PGlite } from "@electric-sql/pglite";
import { freshGameDb } from "../store/testdb";
import { GameStore } from "../store/repo";
import { seededRng, type Rng } from "../engine/rng";
import { GameService, DEFAULT_CONFIG, type Player, type TurnView, type GameConfig } from "./service";
import { GameError } from "./errors";

const HOUR = 3_600_000;
// The database stamps lock/Council times with its own clock, so the fake clock
// starts at real time and the contest window is moved around it.
let CONFIG: GameConfig;

let db: PGlite;
let users: string[];
let clock: number;
let store: GameStore;
let svc: GameService;
let players: Player[];

async function setup(rng: Rng = seededRng(7), config: Partial<GameConfig> = {}) {
  ({ db, users } = await freshGameDb(8));
  store = new GameStore((await import("../store/testdb")).pgliteSql(db));
  clock = Date.now();
  CONFIG = { ...DEFAULT_CONFIG, startsAt: clock - HOUR, closesAt: clock + 10 * 24 * HOUR, ...config };
  svc = new GameService(store, rng, () => clock, CONFIG);
  players = users.map((u, i) => ({ userId: u, displayName: `Player ${i}`, profileComplete: true }));
}

const code = async (p: Promise<unknown>) => {
  try { await p; return "ok"; } catch (e) { if (e instanceof GameError) return e.code; throw e; }
};

async function lockedSquad(n: number) {
  const sq = await svc.createSquad(players[0]);
  for (let i = 1; i < n; i++) await svc.joinSquad(players[i], sq.code);
  await svc.lockSquad(sq.id, users[0]);
  return sq;
}

/** The player's current scene, starting the chapter if it's waiting at its intro. */
async function turn(squadId: string, userId: string): Promise<TurnView> {
  const t = await svc.getTurn(squadId, userId);
  return t.kind === "INTRO" ? svc.startTurn(squadId, userId, t.chapter) : t;
}

/** Plays one member to the end. `pick` chooses an option per question; bites follow `bite`. */
async function playThrough(squadId: string, userId: string, pick: (t: Extract<TurnView, { kind: "QUESTION" }>) => "A" | "B" | "C" | "D" = () => "A", bite: "CONFESSED" | "HIDDEN" = "HIDDEN") {
  const seen: TurnView[] = [];
  for (let i = 0; i < 20; i++) {
    const t = await turn(squadId, userId);
    seen.push(t);
    if (t.kind === "QUESTION") await svc.answer(squadId, userId, t.question.id, pick(t));
    else if (t.kind === "BITE") await svc.chooseBite(squadId, userId, bite);
    else return { last: t, seen };
  }
  throw new Error("run never finished");
}

describe("lobby", () => {
  beforeEach(() => setup());

  test("create, join by code (any case/spaces), view, lock", async () => {
    const sq = await svc.createSquad(players[0]);
    assert.equal(sq.members.length, 1);
    assert.equal(sq.location, null, "location stays a surprise until the lock");
    const joined = await svc.joinSquad(players[1], ` ${sq.code.toLowerCase().slice(0, 3)} ${sq.code.toLowerCase().slice(3)} `);
    assert.equal(joined.id, sq.id);
    assert.equal((await svc.joinSquad(players[1], sq.code)).members.length, 2, "joining twice is harmless");
    const locked = await svc.lockSquad(sq.id, users[0]);
    assert.equal(locked.status, "playing");
    assert.ok(locked.location);
  });

  test("attacks: other squad's id, random id, garbage id, non-creator lock, 5th member", async () => {
    const sq = await svc.createSquad(players[0]);
    assert.equal(await code(svc.getSquad(sq.id, users[5])), "not_found", "non-member gets the same answer as no squad");
    assert.equal(await code(svc.getSquad("00000000-0000-4000-8000-000000000000", users[0])), "not_found");
    assert.equal(await code(svc.getSquad("'; DROP TABLE users; --", users[0])), "not_found");
    for (const i of [1, 2, 3]) await svc.joinSquad(players[i], sq.code);
    assert.equal(await code(svc.joinSquad(players[4], sq.code)), "squad_full");
    assert.equal(await code(svc.lockSquad(sq.id, users[1])), "not_creator");
    assert.equal(await code(svc.joinSquad(players[4], "ZZZZZZ")), "not_found");
    assert.equal(await code(svc.joinSquad(players[4], "!!")), "bad_request");
  });

  test("profile, contest window, squad limits", async () => {
    // No details needed to make or join a squad; they're asked for before Chapter 1.
    const open = await svc.createSquad({ ...players[0], profileComplete: false });
    await svc.disbandSquad(open.id, users[0]);
    const now = clock;
    clock = CONFIG.startsAt - 1;
    assert.equal(await code(svc.createSquad(players[0])), "not_open");
    clock = CONFIG.closesAt;
    assert.equal(await code(svc.createSquad(players[0])), "closed");
    clock = now;
    for (let i = 0; i < 3; i++) await svc.createSquad(players[0]);
    assert.equal(await code(svc.createSquad(players[0])), "too_many_squads");
    const other = await svc.createSquad(players[1]);
    assert.equal(await code(svc.joinSquad(players[0], other.code)), "too_many_squads");
    assert.equal((await svc.getSquad(other.id, users[1])).members.length, 1, "over-limit join was undone");
  });

  test("leave / disband rules", async () => {
    const sq = await svc.createSquad(players[0]);
    await svc.joinSquad(players[1], sq.code);
    assert.equal(await code(svc.leaveSquad(sq.id, users[0])), "not_creator");
    await svc.leaveSquad(sq.id, users[1]);
    assert.equal(await code(svc.disbandSquad(sq.id, users[1])), "not_found");
    await svc.disbandSquad(sq.id, users[0]);
    assert.equal(await code(svc.getSquad(sq.id, users[0])), "not_found");
    const locked = await lockedSquad(2);
    assert.equal(await code(svc.leaveSquad(locked.id, users[1])), "squad_locked");
  });
});

describe("playing", () => {
  beforeEach(() => setup());

  test("intro first (no clock), then start issues; refresh returns the same question and the timer keeps running", async () => {
    const sq = await lockedSquad(2);
    const intro = await svc.getTurn(sq.id, users[0]);
    assert.ok(intro.kind === "INTRO");
    assert.ok(intro.opening && intro.opening.length >= 3, "chapter 1 starts with the opening screens");
    assert.ok(!JSON.stringify(intro).includes("question"), "the intro carries no question");
    assert.equal((await svc.getTurn(sq.id, users[0])).kind, "INTRO", "reading the intro issues nothing");
    clock += 60_000; // a slow reader: the clock hasn't started
    const stale = await svc.startTurn(sq.id, users[0], 4);
    assert.equal(stale.kind, "INTRO", "starting the wrong chapter just gets the right intro");
    assert.equal(await code(svc.startTurn(sq.id, users[0], "1")), "bad_request");
    assert.equal(await code(svc.startTurn(sq.id, users[0], 1, { profileComplete: false })), "profile_required");
    const a = await svc.startTurn(sq.id, users[0], 1);
    assert.ok(a.kind === "QUESTION");
    assert.equal(a.remainingMs, a.question.readMs + a.question.timerMs + 4000, "full time from the start");
    clock += 5000;
    const b = await svc.getTurn(sq.id, users[0]);
    const c = await svc.startTurn(sq.id, users[0], 1);
    assert.ok(b.kind === "QUESTION" && c.kind === "QUESTION");
    assert.equal(b.question.id, a.question.id);
    assert.equal(c.question.id, a.question.id, "starting twice doesn't re-roll");
    assert.equal(a.remainingMs - b.remainingMs, 5000);
  });

  test("an answer brings the next chapter's intro, not its question", async () => {
    const sq = await lockedSquad(2);
    const t = await turn(sq.id, users[0]);
    assert.ok(t.kind === "QUESTION");
    const r = await svc.answer(sq.id, users[0], t.question.id, "B");
    if (!r.finished) {
      assert.equal(r.next?.kind, "INTRO");
      assert.equal(r.next?.kind === "INTRO" && r.next.chapter, 2);
      assert.equal(r.next?.kind === "INTRO" && r.next.opening, null);
    }
  });

  test("TIMEOUT from the client counts as frozen even inside the deadline", async () => {
    const sq = await lockedSquad(2);
    const t = await turn(sq.id, users[0]);
    assert.ok(t.kind === "QUESTION");
    const r = await svc.answer(sq.id, users[0], t.question.id, "TIMEOUT");
    assert.equal(r.timedOut, true);
    assert.equal(r.line, "You froze.");
  });

  test("question view leaks nothing: no outcomes, lines, flags or ids", async () => {
    const sq = await lockedSquad(2);
    const t = await turn(sq.id, users[0]);
    const json = JSON.stringify(t);
    for (const bad of ["SAFE", "HIT", "FATAL", "outcome", "noise", "item", "vial", "stranger\":", "userId", users[0], users[1]]) {
      assert.ok(!json.includes(bad), `leaked ${bad}`);
    }
    assert.deepEqual(Object.keys((t as Extract<TurnView, { kind: "QUESTION" }>).question).sort(), ["chapter", "id", "options", "readMs", "text", "timerMs"]);
  });

  test("attacks: wrong question, bad choice, double answer returns the first result", async () => {
    const sq = await lockedSquad(2);
    const t = await turn(sq.id, users[0]);
    assert.ok(t.kind === "QUESTION");
    assert.equal(await code(svc.answer(sq.id, users[0], "9.9", "A")), "wrong_question");
    assert.equal(await code(svc.answer(sq.id, users[0], t.question.id, "E")), "bad_request");
    assert.equal(await code(svc.answer(sq.id, users[5], t.question.id, "A")), "not_found", "outsider can't answer");
    const first = await svc.answer(sq.id, users[0], t.question.id, "A");
    const again = await svc.answer(sq.id, users[0], t.question.id, "D");
    assert.deepEqual(again, first, "second tap gets the first result, not a new one");
    const parallel = await Promise.all([1, 2, 3].map(async () => {
      const n = await turn(sq.id, users[0]);
      return n.kind === "QUESTION" ? n.question.id : n.kind;
    }));
    assert.equal(new Set(parallel).size, 1, "parallel refreshes agree on one question");
  });

  test("server timer: after the deadline any answer is 'You froze.'", async () => {
    const sq = await lockedSquad(2);
    const t = await turn(sq.id, users[0]);
    assert.ok(t.kind === "QUESTION");
    clock += t.remainingMs + 1;
    const r = await svc.answer(sq.id, users[0], t.question.id, "A");
    assert.equal(r.timedOut, true);
    assert.equal(r.outcome, "HIT");
    assert.equal(r.line, "You froze.");
  });

  test("council and reveal can't be read early; votes rejected before the Council", async () => {
    const sq = await lockedSquad(3);
    assert.equal(await code(svc.getCouncil(sq.id, users[0])), "not_now");
    assert.equal(await code(svc.getReveal(sq.id, users[0])), "not_now");
    assert.equal(await code(svc.vote(sq.id, users[0], "TRUST")), "not_now");
  });
});

describe("whole games", () => {
  test("trio, no bite: everyone plays, Council opens once, same clues for all, votes, reveal", async () => {
    await setup(seededRng(5)); // seed 5: three players, no bite (checked below)
    const sq = await lockedSquad(3);
    for (const u of users.slice(0, 3)) {
      const { last } = await playThrough(sq.id, u);
      assert.ok(last.kind === "FINISHED" || last.kind === "COUNCIL" || last.kind === "REVEALED");
    }
    const status = (await svc.getSquad(sq.id, users[0])).status;
    assert.equal(status, "council", "this seed must reach a real vote");
    const views = await Promise.all(users.slice(0, 3).map((u) => svc.getCouncil(sq.id, u)));
    assert.ok(views.every((v) => JSON.stringify(v.clues) === JSON.stringify(views[0].clues)), "same clues for everyone");
    assert.equal(views[0].clues.length, 3);
    assert.ok(!views[0].choices.some((c) => c.value === views[0].choices.find((x) => x.label === "Player 0")?.value), "you can't vote for yourself");
    assert.equal(await code(svc.vote(sq.id, users[0], "not-a-member")), "bad_request");
    assert.equal(await code(svc.vote(sq.id, users[0], views[0].choices[0].value)), "ok");
    assert.equal(await code(svc.vote(sq.id, users[0], "TRUST")), "ok", "a second vote is ignored, not an error");
    assert.equal((await svc.getCouncil(sq.id, users[0])).myAnswer, views[0].choices[0].value, "first vote kept");
    await svc.vote(sq.id, users[1], "TRUST");
    const last = await svc.vote(sq.id, users[2], "TRUST");
    assert.equal(last.revealed, true);
    const rv = await svc.getReveal(sq.id, users[0]);
    assert.equal(rv.fates.length, 3);
    assert.ok(rv.title && rv.lines.length >= 3);
    const json = JSON.stringify(rv);
    for (const u of users) assert.ok(!json.includes(u), "no user ids in the reveal");
  });

  test("forced bite (rng always low): exactly one bite, the liar flow, duo", async () => {
    await setup(() => 0.01);
    const sq = await lockedSquad(2);
    const a = await playThrough(sq.id, users[0], () => "A", "HIDDEN");
    const b = await playThrough(sq.id, users[1], () => "A", "HIDDEN");
    const bites = [...a.seen, ...b.seen].filter((t) => t.kind === "BITE").length;
    const squad = await store.getSquad(sq.id);
    // Living players reaching Chapter 6 with rng 0.01 always roll a bite, but only one can be claimed.
    assert.equal(bites, 1, "rng 0.01 must produce exactly one bite");
    assert.ok(squad!.bittenUserId);
    assert.equal(squad!.status, "council", "a hidden bite goes to the vote");
    {
      const v = await svc.getCouncil(sq.id, users[0]);
      assert.equal(v.mode, "DUO");
      await svc.vote(sq.id, users[0], "TRUST");
      const r = await svc.vote(sq.id, users[1], "LEAVE");
      assert.equal(r.revealed, true);
    }
    assert.equal((await svc.getSquad(sq.id, users[0])).status, "revealed");
  });

  test("confession: no vote, straight to the reveal", async () => {
    await setup(() => 0.01);
    const sq = await lockedSquad(3);
    for (const u of users.slice(0, 3)) await playThrough(sq.id, u, () => "A", "CONFESSED");
    const s = await store.getSquad(sq.id);
    assert.ok(s!.bittenUserId, "rng 0.01 must produce a bite");
    assert.equal(s!.status, "revealed");
    assert.equal(s!.result!.kind, "CONFESSED");
  });

  test("two last votes at the same moment: both succeed, no error for the slower one", async () => {
    await setup(seededRng(5));
    const sq = await lockedSquad(3);
    for (const u of users.slice(0, 3)) await playThrough(sq.id, u);
    const before = await store.getSquad(sq.id);
    if (before!.status !== "council") return; // this seed confessed; covered elsewhere
    await svc.vote(sq.id, users[0], "TRUST");
    // P1's vote lands, then P2's vote closes the Council before P1's request reads it back.
    const realGet = svc.getCouncil.bind(svc);
    svc.getCouncil = async (id, uid) => { await svc.vote(sq.id, users[2], "TRUST"); svc.getCouncil = realGet; return realGet(id, uid); };
    const r = await svc.vote(sq.id, users[1], "TRUST");
    assert.equal(r.revealed, true);
    assert.equal((await store.getSquad(sq.id))!.status, "revealed");
  });

  test("confession: a reveal left half-way (crash after the Council opened) finishes on the next look", async () => {
    await setup(() => 0.01);
    const sq = await lockedSquad(3);
    for (const u of users.slice(0, 2)) await playThrough(sq.id, u, () => "A", "CONFESSED");
    // The last finisher's request dies between opening the Council and the reveal.
    const real = (svc as unknown as { finalize: unknown }).finalize;
    (svc as unknown as { finalize: unknown }).finalize = async () => { throw new Error("worker killed"); };
    await assert.rejects(playThrough(sq.id, users[2], () => "A", "CONFESSED"));
    (svc as unknown as { finalize: unknown }).finalize = real;
    assert.equal((await store.getSquad(sq.id))!.status, "council", "left half-way");
    // Anyone opening the squad (or the Council) finishes it: no empty vote screen.
    assert.equal(await code(svc.getCouncil(sq.id, users[1])), "not_now");
    assert.equal((await svc.getSquad(sq.id, users[0])).status, "revealed");
    assert.equal((await svc.getReveal(sq.id, users[2])).title.length > 0, true);
  });
});

describe("deadlines", () => {
  test("Council closes 24 h after opening; missing votes = Trust everyone", async () => {
    await setup(seededRng(5));
    const sq = await lockedSquad(3);
    for (const u of users.slice(0, 3)) await playThrough(sq.id, u);
    assert.equal((await store.getSquad(sq.id))!.status, "council");
    const v = await svc.getCouncil(sq.id, users[0]);
    await svc.vote(sq.id, users[0], v.choices[0].value);
    clock += 25 * HOUR;
    await svc.getSquad(sq.id, users[1]);
    const s = await store.getSquad(sq.id);
    assert.equal(s!.status, "revealed");
  });

  test("31 Dec: forming squads expire, playing squads reveal (unfinished don't make it), play stops", async () => {
    await setup(seededRng(9));
    const forming = await svc.createSquad(players[0]);
    const playing = await lockedSquad(3);
    await playThrough(playing.id, users[0]);
    clock = CONFIG.closesAt + 1;
    assert.equal((await svc.getTurn(forming.id, users[0])).kind, "EXPIRED");
    assert.equal((await svc.getTurn(playing.id, users[1])).kind, "REVEALED");
    const rv = await svc.getReveal(playing.id, users[1]);
    assert.ok(rv.fates.filter((f) => !f.finished).every((f) => !f.stays), "unfinished members aren't in the draw");
    assert.equal(rv.meInDraw, false);
  });

  test("cron sweep resolves due squads without anyone opening them", async () => {
    await setup(seededRng(3));
    const sq = await lockedSquad(2);
    const f = await svc.createSquad(players[4]);
    clock = CONFIG.closesAt + 1;
    assert.equal(await svc.sweepDeadlines(), 2);
    assert.equal((await store.getSquad(sq.id))!.status, "revealed");
    assert.equal((await store.getSquad(f.id))!.status, "expired");
    assert.equal(await svc.sweepDeadlines(), 0, "nothing left");
  });
});

describe("idle removal (G8)", () => {
  test("creator removes a never-started member after 48 h; Council can then open", async () => {
    await setup(seededRng(4));
    const sq = await lockedSquad(3);
    await playThrough(sq.id, users[0]);
    await playThrough(sq.id, users[1]);
    const view = await svc.getSquad(sq.id, users[0]);
    const idle = view.members.find((m) => m.name === "Player 2")!;
    assert.equal(await code(svc.removeIdleMember(sq.id, users[1], idle.memberId)), "not_creator");
    assert.equal(await code(svc.removeIdleMember(sq.id, users[0], idle.memberId)), "not_now", "too soon");
    await db.query(`UPDATE game_squads SET locked_at = now() - interval '49 hours' WHERE id = $1`, [sq.id]);
    const after = await svc.removeIdleMember(sq.id, users[0], idle.memberId);
    assert.equal(after.members.length, 2);
    assert.ok(["council", "revealed"].includes(after.status), "the two finished players aren't stuck waiting");
  });
});

describe("finisher coupon", () => {
  beforeEach(() => setup());

  test("Rs 100 coupon only after finishing, once per person across squads, safe when requested at once", async () => {
    const a = await lockedSquad(2);
    assert.equal((await svc.getSquad(a.id, users[0])).myCoupon, null, "not before finishing");
    await playThrough(a.id, users[0]);
    const [v1, v2, v3] = await Promise.all([0, 1, 2].map(() => svc.getSquad(a.id, users[0])));
    assert.match(v1.myCoupon!.code, /^LTS-[A-HJ-NP-Z2-9]{8}$/);
    assert.equal(v1.myCoupon!.label, "₹100 off");
    assert.equal(v2.myCoupon!.code, v1.myCoupon!.code);
    assert.equal(v3.myCoupon!.code, v1.myCoupon!.code);
    assert.equal((await svc.getSquad(a.id, users[1])).myCoupon, null, "the partner hasn't finished");

    // A second squad finished by the same player: still the same single coupon.
    const sq = await svc.createSquad(players[0]);
    await svc.joinSquad(players[2], sq.code);
    await svc.lockSquad(sq.id, users[0]);
    await playThrough(sq.id, users[0]);
    assert.equal((await svc.getSquad(sq.id, users[0])).myCoupon!.code, v1.myCoupon!.code);

    const rows = (await db.query<{ n: number; pct: number; cap: string; type: string }>(
      `SELECT count(*)::int AS n, min(discount_percent) AS pct, min(max_discount_amount)::text AS cap, min(type::text) AS type FROM coupons WHERE user_id = $1`, [users[0]])).rows[0];
    assert.deepEqual(rows, { n: 1, pct: 100, cap: "100.00", type: "game_finisher" });
  });
});
