// Every row of the Bible's eligibility tables, end to end through the
// service: finished runs are written straight into the (real-migration)
// database, then the Council opens, players vote through the public API,
// and the reveal is checked: who stays in the draw, the story lines, the title.
import { test, describe } from "node:test";
import assert from "node:assert/strict";
import { freshGameDb } from "../store/testdb";
import { GameStore } from "../store/repo";
import { seededRng } from "../engine/rng";
import { newRun, type RunState } from "../engine/state";
import type { LocationId } from "../content/types";
import { GameService, DEFAULT_CONFIG, type GameConfig } from "./service";
import { GameError } from "./errors";

const HOUR = 3_600_000;
const NAMES = ["Asha", "Bilal", "Chitra", "Dev"];

type Spec = {
  /** Per member: how their run ended. */
  runs: Array<{ dead?: boolean; bite?: "HIDDEN" | "CONFESSED"; vial?: boolean; unfinished?: boolean }>;
  /** Per member: vote (index of target, or "T" = Trust everyone) or duo answer. Missing = no vote. */
  votes?: Array<number | "T" | "TRUST" | "LEAVE" | undefined>;
  /** Close the contest instead of waiting for votes. */
  deadline?: boolean;
};

async function play(spec: Spec) {
  const n = spec.runs.length;
  const { db, sql, users } = await freshGameDb(n);
  const store = new GameStore(sql);
  let clock = Date.now();
  const config: GameConfig = { ...DEFAULT_CONFIG, startsAt: clock - HOUR, closesAt: clock + 24 * HOUR };
  const svc = new GameService(store, seededRng(1), () => clock, config);
  const players = users.map((u, i) => ({ userId: u, displayName: NAMES[i], profileComplete: true }));

  const sq = await svc.createSquad(players[0]);
  for (let i = 1; i < n; i++) await svc.joinSquad(players[i], sq.code);
  const locked = await svc.lockSquad(sq.id, users[0]);
  const loc = (await store.getSquad(sq.id))!.locationId as LocationId;
  const memberIds = Object.fromEntries(locked.members.map((m) => [m.name, m.memberId]));

  for (const [i, r] of spec.runs.entries()) {
    const base = newRun(loc);
    const state: RunState = {
      ...base,
      chapter: r.unfinished ? 4 : 8,
      alive: !r.dead,
      hearts: r.dead ? 0 : 2,
      death: r.dead ? { chapter: 5, questionId: "5.1", line: "The glass broke loudly." } : null,
      bite: r.bite ?? null,
      flags: { ...base.flags, vial: !!r.vial },
    };
    await db.query(
      `UPDATE game_members SET state = $1, chapter = $2, started_at = now(), finished_at = CASE WHEN $3 THEN NULL ELSE now() END
        WHERE squad_id = $4 AND user_id = $5`,
      [JSON.stringify(state), state.chapter, !!r.unfinished, sq.id, users[i]]);
    if (r.bite) await db.query(`UPDATE game_squads SET bitten_user_id = $1 WHERE id = $2`, [users[i], sq.id]);
  }

  // What the last finisher's answer would trigger.
  await (svc as unknown as { tryOpenCouncil(id: string): Promise<void> }).tryOpenCouncil(sq.id);

  let council = null;
  if ((await store.getSquad(sq.id))!.status === "council") {
    const views = await Promise.all(users.map((u) => svc.getCouncil(sq.id, u)));
    council = views;
    for (const [i, v] of (spec.votes ?? []).entries()) {
      if (v === undefined) continue;
      const target = v === "T" ? "TRUST" : typeof v === "number" ? memberIds[NAMES[v]] : v;
      await svc.vote(sq.id, users[i], target);
    }
  }
  if (spec.deadline) clock = config.closesAt + 1;
  const status = (await svc.getSquad(sq.id, users[0])).status;
  assert.equal(status, "revealed", "the squad must be revealed");
  const reveals = await Promise.all(users.map((u) => svc.getReveal(sq.id, u)));
  const r = reveals[0];
  const stays = r.fates.filter((f) => f.stays).map((f) => f.name);
  const text = r.lines.join(" ");
  return { r, reveals, stays, text, council, users, svc, sqId: sq.id };
}

describe("eligibility tables (Bible), end to end", () => {
  test("no bite, trio, everyone trusts → all stay", async () => {
    const { stays, text, r } = await play({ runs: [{}, {}, {}], votes: ["T", "T", "T"] });
    assert.deepEqual(stays, ["Asha", "Bilal", "Chitra"]);
    assert.match(text, /Nobody was bitten tonight\. .*trusted each other/);
    assert.equal(r.title, "Unbreakable Tribe");
  });

  test("no bite, trio, an innocent voted out → paranoia: they leave, the rest stay", async () => {
    const { stays, text } = await play({ runs: [{}, {}, {}], votes: [1, 0, 1] });
    assert.deepEqual(stays, ["Asha", "Chitra"]);
    assert.match(text, /voted out Bilal.*Paranoia also kills/);
  });

  test("no bite, four, tied vote → nobody removed", async () => {
    const { stays } = await play({ runs: [{}, {}, {}, {}], votes: [1, 0, 3, 2] });
    assert.deepEqual(stays, ["Asha", "Bilal", "Chitra", "Dev"]);
  });

  test("no bite, missing votes count as Trust everyone", async () => {
    const { stays } = await play({ runs: [{}, {}, {}], votes: [1], deadline: true });
    assert.deepEqual(stays, ["Asha", "Bilal", "Chitra"]);
  });

  test("no bite, duo, both trust → both stay", async () => {
    const { stays } = await play({ runs: [{}, {}], votes: ["TRUST", "TRUST"] });
    assert.deepEqual(stays, ["Asha", "Bilal"]);
  });

  test("no bite, duo, one leaves → nobody stays ('You left an innocent friend.')", async () => {
    const { stays, text } = await play({ runs: [{}, {}], votes: ["TRUST", "LEAVE"] });
    assert.deepEqual(stays, []);
    assert.match(text, /left an innocent friend/);
  });

  test("confessed + someone has the vial → cured, all stay, no vote", async () => {
    const { stays, text, council } = await play({ runs: [{ bite: "CONFESSED" }, { vial: true }, {}] });
    assert.equal(council, null, "a confession skips the vote");
    assert.deepEqual(stays, ["Asha", "Bilal", "Chitra"]);
    assert.match(text, /Asha told the truth\. Bilal had the antidote\. Asha lives\./);
  });

  test("confessed, the bitten player carries the vial themself → cured", async () => {
    const { stays } = await play({ runs: [{ bite: "CONFESSED", vial: true }, {}] });
    assert.deepEqual(stays, ["Asha", "Bilal"]);
  });

  test("confessed, no vial → the bitten player leaves", async () => {
    const { stays, text } = await play({ runs: [{}, { bite: "CONFESSED" }, {}] });
    assert.deepEqual(stays, ["Asha", "Chitra"]);
    assert.match(text, /Nobody had the antidote\. Bilal walked into the sunrise alone/);
  });

  test("hidden, trio, the vote catches the liar → the rest stay", async () => {
    const { stays, text } = await play({ runs: [{}, {}, { bite: "HIDDEN" }], votes: [2, 2, 0] });
    assert.deepEqual(stays, ["Asha", "Bilal"]);
    assert.match(text, /Chitra hid it\. You voted out\.\.\. Chitra\. Right call/);
  });

  test("hidden, four, the vote misses → the liar alone stays ('Betrayed From Within')", async () => {
    const { stays, r } = await play({ runs: [{ bite: "HIDDEN" }, {}, {}, {}], votes: [1, 2, 1, 1] });
    assert.deepEqual(stays, ["Asha"]);
    assert.equal(r.title, "Betrayed From Within");
  });

  test("hidden, trio, everyone trusts → the liar wins", async () => {
    const { stays } = await play({ runs: [{}, { bite: "HIDDEN" }, {}], votes: ["T", "T", "T"] });
    assert.deepEqual(stays, ["Bilal"]);
  });

  test("hidden, duo, partner leaves → partner stays; the liar's answer is a decoy", async () => {
    const { stays, council } = await play({ runs: [{ bite: "HIDDEN" }, {}], votes: ["LEAVE", "LEAVE"] });
    assert.deepEqual(stays, ["Bilal"]);
    // The liar sees exactly the same duo question as the partner.
    assert.deepEqual(council![0].choices, council![1].choices);
    assert.equal(council![0].prompt, council![1].prompt);
  });

  test("hidden, duo, partner trusts → the liar wins (liar's own Leave changes nothing)", async () => {
    const { stays } = await play({ runs: [{ bite: "HIDDEN" }, {}], votes: ["LEAVE", "TRUST"] });
    assert.deepEqual(stays, ["Asha"]);
  });

  test("hidden, the liar died before the end → still the liar's call; dead liar line", async () => {
    const { text } = await play({ runs: [{}, { bite: "HIDDEN", dead: true }, {}], votes: [1, 0, 1] });
    assert.match(text, /They turned\. Obviously\./);
  });

  test("deadline: the liar never finished → the rest stay", async () => {
    const { stays } = await play({ runs: [{}, { bite: "HIDDEN", unfinished: true }, {}], deadline: true });
    assert.deepEqual(stays, ["Asha", "Chitra"]);
  });

  test("deadline: an innocent never finished → they're out, the others stay", async () => {
    const { stays, r } = await play({ runs: [{}, {}, { unfinished: true }], deadline: true });
    assert.deepEqual(stays, ["Asha", "Bilal"]);
    assert.match(r.fates[2].line, /never made it to the Campfire/);
  });

  test("dead players still vote (Ghost Voter) and their vote counts", async () => {
    const { stays, r } = await play({ runs: [{ dead: true }, {}, { bite: "HIDDEN" }], votes: [2, 2, 0] });
    assert.deepEqual(stays, ["Asha", "Bilal"]);
    assert.ok(r.fates[0].badges.includes("Ghost Voter"));
  });
});

describe("council and reveal: privacy and rules", () => {
  test("the Council view never tells anyone who was bitten", async () => {
    const { council } = await play({ runs: [{}, { bite: "HIDDEN" }, {}], votes: ["T", "T", "T"] });
    for (const v of council!) {
      const json = JSON.stringify(v);
      for (const bad of ["HIDDEN", "bitten", "liar", "vial"]) assert.ok(!json.includes(bad), `council leaked ${bad}`);
      assert.equal(v.clues.length, 3);
    }
    assert.deepEqual(council![0].clues, council![1].clues, "everyone sees the same cards");
  });

  test("each player gets their own meInDraw; ids in the reveal are member ids only", async () => {
    const { reveals, users } = await play({ runs: [{}, { bite: "HIDDEN" }, {}], votes: [1, 0, 1] });
    assert.deepEqual(reveals.map((r) => r.meInDraw), [true, false, true]);
    for (const r of reveals) for (const u of users) assert.ok(!JSON.stringify(r).includes(u), "no user ids");
  });

  test("votes after the reveal are harmless; reading the Council after it is refused", async () => {
    const { svc, users, sqId } = await play({ runs: [{}, {}, {}], votes: ["T", "T", "T"] });
    assert.deepEqual(await svc.vote(sqId, users[0], "TRUST"), { revealed: true, council: null });
    await assert.rejects(svc.getCouncil(sqId, users[0]), (e) => e instanceof GameError && e.code === "not_now");
  });
});
