import { test, describe } from "node:test";
import assert from "node:assert/strict";
import { buildEntries, candidates, drawLabel, newSeed, pickSquad, seededPoint, type DrawMember, type DrawSquad, type DrawUser } from "./draw";
import { MUJ_COLLEGE } from "../profile";

const SEED = "a".repeat(64);
const muj = (userId: string): DrawUser => ({ userId, college: MUJ_COLLEGE, registrationNo: `REG${userId}1234` });
const other = (userId: string): DrawUser => ({ userId, college: "Somewhere Else", registrationNo: null });

function squad(id: string, memberUsers: string[], opts: { stays?: string[]; revealedAt?: number; shares?: number; unfinished?: string[] } = {}) {
  const s: DrawSquad = { id, name: `Squad ${id}`, revealedAt: opts.revealedAt ?? 0, stays: (opts.stays ?? memberUsers).map((u) => `${id}-${u}`) };
  const ms: DrawMember[] = memberUsers.map((u, i) => ({
    memberId: `${id}-${u}`, squadId: id, userId: u, name: `Name ${u}`,
    finished: !(opts.unfinished ?? []).includes(u), shareVerified: i < (opts.shares ?? 0),
  }));
  return { s, ms };
}

function build(list: ReturnType<typeof squad>[], users: DrawUser[]) {
  return buildEntries(list.map((x) => x.s), list.flatMap((x) => x.ms), users);
}

describe("draw entries", () => {
  test("1 entry + 1 per verified share, at most +4", () => {
    const e = build([squad("a", ["u1", "u2"], { shares: 2 }), squad("b", ["u3", "u4", "u5", "u6"], { shares: 4 })], ["u1", "u2", "u3", "u4", "u5", "u6"].map(muj));
    assert.deepEqual(e.map((x) => x.entries), [3, 5]);
  });

  test("only members who stay and finished go on the chits; non-MUJ never do", () => {
    const [e] = build([squad("a", ["u1", "u2", "u3", "u4"], { stays: ["u1", "u2", "u4"], unfinished: ["u4"] })], [muj("u1"), other("u2"), muj("u3"), muj("u4")]);
    assert.deepEqual(e.eligible.map((c) => c.userId), ["u1", "u2"]);
    assert.deepEqual(e.chits.map((c) => c.userId), ["u1"]);
  });

  test("a squad with no MUJ chits can't be drawn", () => {
    const e = build([squad("a", ["u1", "u2"])], [other("u1"), other("u2")]);
    assert.deepEqual(candidates(e, new Set(), new Set()), []);
  });

  test("5-squad cap: a player's 6th squad drops them, not the squad (G13)", () => {
    const list = [1, 2, 3, 4, 5, 6].map((i) => squad(`s${i}`, ["p", `f${i}`], { revealedAt: i }));
    const e = build(list, ["p", "f1", "f2", "f3", "f4", "f5", "f6"].map(muj));
    for (const x of e.slice(0, 5)) assert.ok(x.chits.some((c) => c.userId === "p"));
    assert.ok(!e[5].chits.some((c) => c.userId === "p"));
    assert.deepEqual(e[5].capped.map((c) => c.userId), ["p"]);
    assert.deepEqual(e[5].chits.map((c) => c.userId), ["f6"], "the squad still enters through the friend");
  });

  test("the cap goes by reveal time, not by list order", () => {
    const list = [6, 5, 4, 3, 2, 1].map((t, i) => squad(`s${i}`, ["p"], { revealedAt: t }));
    const e = build(list, [muj("p")]);
    assert.equal(e[0].chits.length, 0, "revealed last → the 6th");
    assert.equal(e[5].chits.length, 1);
  });
});

describe("the pick", () => {
  test("same seed + same pool → same squad; candidates are sorted so input order doesn't matter", async () => {
    const e = build([squad("c", ["u1"]), squad("a", ["u2"], { shares: 1 }), squad("b", ["u3"])], ["u1", "u2", "u3"].map(muj));
    const pool = candidates(e, new Set(), new Set());
    assert.deepEqual(pool.map((c) => c.id), ["a", "b", "c"]);
    const first = await pickSquad(pool, SEED, drawLabel(1));
    for (let i = 0; i < 5; i++) assert.equal(await pickSquad(pool, SEED, drawLabel(1)), first);
    const reversed = candidates([...e].reverse(), new Set(), new Set());
    assert.equal(await pickSquad(reversed, SEED, drawLabel(1)), first);
  });

  test("drawn squads and squads with only past winners are skipped", () => {
    const e = build([squad("a", ["u1"]), squad("b", ["u2", "u3"]), squad("c", ["u4"])], ["u1", "u2", "u3", "u4"].map(muj));
    assert.deepEqual(candidates(e, new Set(["a"]), new Set(["u4"])).map((c) => c.id), ["b"]);
    assert.deepEqual(candidates(e, new Set(["a"]), new Set(["u4", "u2"])).map((c) => c.id), ["b"], "u3 is still on b's chits");
  });

  test("weights work: over 20,000 seeds a 4-entry squad is drawn ~4× as often as a 1-entry squad", async () => {
    const pool = [{ id: "a", entries: 1 }, { id: "b", entries: 4 }];
    let b = 0;
    const N = 20_000;
    for (let i = 0; i < N; i++) if ((await pickSquad(pool, newSeed(), drawLabel(1))) === "b") b++;
    assert.ok(Math.abs(b / N - 0.8) < 0.02, `b drawn ${(100 * b / N).toFixed(1)}%`);
  });

  test("seed must be 64 hex chars; points are in [0, 1) and differ by label", async () => {
    await assert.rejects(seededPoint("xyz", "l"));
    const p1 = await seededPoint(SEED, drawLabel(1));
    const p2 = await seededPoint(SEED, drawLabel(2));
    assert.ok(p1 >= 0 && p1 < 1 && p2 >= 0 && p2 < 1 && p1 !== p2);
    assert.match(newSeed(), /^[0-9a-f]{64}$/);
  });
});
