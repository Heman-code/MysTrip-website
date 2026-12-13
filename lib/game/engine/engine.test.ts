// Engine tests. Each test names the Bible section (or decision) it checks.
import { test, describe } from "node:test";
import assert from "node:assert/strict";
import { CORE } from "../content/questions-core";
import { getLocation, LOCATIONS } from "../content/locations";
import { locationVars } from "../content/fill";
import type { AnyQuestion, ChapterNo, Ch3Question } from "../content/types";
import { BITE, COUNCIL, LIAR_WINS_TITLE, STANDARD_LOUD_LINE, TIMEOUT_LINE } from "../content/story";
import {
  applyPlayerCap, applyStrangerReturn, assertValidVote, chitCandidates, drawLocation, drawPool, drawSquads,
  entriesFor, GameRuleError, holdsVial, markBitten, newRun, normaliseCode, pickClues, resolveAnswer,
  resolveBite, resolveSquad, rollBite, seededRng, selectQuestion, squadCode, squadName, tallyVotes,
  toPublicQuestion, answerDeadline, CODE_ALPHABET, type Member, type RunState,
} from "./index";
import { simulateSquad } from "./simulate";

const q = (ch: ChapterNo, id: string) => (CORE[ch] as AnyQuestion[]).find((x) => x.id === id)!;
const loc = (id: string) => getLocation(id)!;

/** A run positioned at `chapter` with the given overrides (for focused tests). */
function at(chapter: ChapterNo, over: Partial<RunState> = {}, flags: Partial<RunState["flags"]> = {}, locationId = "goa"): RunState {
  const s = newRun(locationId as RunState["locationId"]);
  return { ...s, chapter, ...over, flags: { ...s.flags, ...flags }, strangerApplied: chapter === 7 ? true : s.strangerApplied };
}
/** Play the run to the end, always picking A (or the given picker). */
function finished(over: Partial<RunState> = {}, flags: Partial<RunState["flags"]> = {}): RunState {
  return { ...at(1, over, flags), chapter: 8, ...over };
}
const member = (id: string, run: RunState): Member => ({ id, run });

describe("Hearts (Bible: Game system › Hearts)", () => {
  test("every player starts with 3 hearts at Chapter 1", () => {
    const s = newRun("goa");
    assert.equal(s.hearts, 3);
    assert.equal(s.chapter, 1);
  });

  test("HIT costs one heart, FATAL kills, 0 hearts = dead in that chapter", () => {
    const hit = resolveAnswer(at(3), 3, q(3, "3.5"), "C"); // banister: HIT
    assert.equal(hit.state.hearts, 2);
    assert.equal(hit.state.chapter, 4);
    const fatal = resolveAnswer(at(3), 3, q(3, "3.5"), "A"); // lift: FATAL
    assert.equal(fatal.died, true);
    assert.deepEqual(fatal.state.death, { chapter: 3, questionId: "3.5", line: "The power went at the second floor. So did you." });
    const last = resolveAnswer(at(3, { hearts: 1 }), 3, q(3, "3.5"), "C");
    assert.equal(last.died, true);
    assert.equal(last.state.chapter, 8);
  });

  test("no player can die in Chapters 1–2, even timing out on both (G6)", () => {
    for (const q1 of CORE[1]) for (const c1 of ["A", "B", "C", "D", "TIMEOUT"] as const) {
      const r1 = resolveAnswer(newRun("goa"), 1, q1, c1);
      assert.equal(r1.died, false);
      for (const q2 of CORE[2]) {
        const r2 = resolveAnswer(r1.state, 2, q2, "TIMEOUT");
        assert.equal(r2.died, false);
        assert.ok(r2.state.hearts >= 1);
      }
    }
  });

  test("SAFE shows no line; HIT/FATAL always has one", () => {
    assert.equal(resolveAnswer(at(3), 3, q(3, "3.5"), "B").line, null);
    for (const ch of [3, 5, 6, 7] as ChapterNo[]) for (const qq of CORE[ch] as AnyQuestion[]) for (const k of ["A", "B", "C", "D"] as const) {
      const r = resolveAnswer(at(ch, {}, { item: "LIGHT", itemName: "torch" }), ch, qq, k);
      if (r.outcome !== "SAFE") assert.ok(r.line && !r.line.includes("{"), `${qq.id}${k}`);
    }
  });

  test("input state is never mutated", () => {
    const s = at(3);
    const before = JSON.stringify(s);
    resolveAnswer(s, 3, q(3, "3.1"), "A");
    assert.equal(JSON.stringify(s), before);
  });
});

describe("Difficulty (G15)", () => {
  test("no Chapter 5 'Use what you took' option can kill on its own", () => {
    for (const qq of [...CORE[5], ...getLocation("muj-ghs")!.pack![5]]) for (const o of qq.options) {
      if (o.kind === "use") assert.equal(o.onMiss, "HIT", qq.id);
    }
  });
});

describe("Order and guards", () => {
  test("answering the wrong chapter, or while dead, throws", () => {
    assert.throws(() => resolveAnswer(newRun("goa"), 2, q(2, "2.1"), "A"), GameRuleError);
    const dead = resolveAnswer(at(3), 3, q(3, "3.5"), "A").state;
    assert.throws(() => resolveAnswer(dead, 4, q(4, "4.1"), "A"), GameRuleError);
  });
  test("bad choice throws", () => {
    assert.throws(() => resolveAnswer(newRun("goa"), 1, q(1, "1.1"), "E" as "A"), GameRuleError);
  });
});

describe("Timer (Bible: Pacing; decision #5)", () => {
  test("timeout = HIT with 'You froze.' and the chapter's default flag", () => {
    const r1 = resolveAnswer(newRun("goa"), 1, q(1, "1.2"), "TIMEOUT");
    assert.equal(r1.outcome, "HIT");
    assert.equal(r1.line, TIMEOUT_LINE);
    assert.equal(r1.state.flags.noise, "LOUD");
    const r2 = resolveAnswer(at(2), 2, q(2, "2.1"), "TIMEOUT");
    assert.equal(r2.state.flags.item, null);
    assert.equal(r2.state.flags.vial, false);
    const r3 = resolveAnswer(at(3), 3, q(3, "3.1"), "TIMEOUT");
    assert.equal(r3.state.flags.stranger, "IGNORED");
  });
  test("deadline = issue time + reading beat + 15 s + grace (G2, G3)", () => {
    const pq = toPublicQuestion(q(1, "1.1"), 1, locationVars(loc("goa")));
    assert.ok(pq.readMs >= 2000 && pq.readMs <= 6000);
    assert.equal(answerDeadline(1000, pq), 1000 + pq.readMs + 15000 + 4000);
  });
});

describe("Flags", () => {
  test("Ch1 sets NOISE (Bible: Flags)", () => {
    assert.equal(resolveAnswer(newRun("goa"), 1, q(1, "1.1"), "B").state.flags.noise, "QUIET");
    assert.equal(resolveAnswer(newRun("goa"), 1, q(1, "1.1"), "A").state.flags.noise, "LOUD");
  });
  test("Ch2 sets ITEM; VIAL only on MED vial options; all SAFE", () => {
    for (const qq of CORE[2]) qq.options.forEach((o, i) => {
      const r = resolveAnswer(at(2), 2, qq, (["A", "B", "C", "D"] as const)[i]);
      assert.equal(r.outcome, "SAFE");
      assert.equal(r.state.flags.item, o.item);
      assert.equal(r.state.flags.vial, !!o.vial);
    });
  });
  test("Ch3 sets STRANGER + name; questions without one leave IGNORED", () => {
    const r = resolveAnswer(at(3), 3, q(3, "3.1"), "A").state.flags;
    assert.deepEqual([r.stranger, r.strangerName, r.scratched], ["HELPED", "backpacker", true]);
    const n = resolveAnswer(at(3), 3, q(3, "3.7"), "A").state.flags;
    assert.deepEqual([n.stranger, n.strangerName], ["IGNORED", null]);
  });
  test("Ch4: LOUD players who hide get the standard line; QUIET players are fine", () => {
    const loud = resolveAnswer(at(4, {}, { noise: "LOUD" }), 4, q(4, "4.1"), "C");
    assert.equal(loud.outcome, "FATAL");
    assert.equal(loud.line, STANDARD_LOUD_LINE);
    const quiet = resolveAnswer(at(4, {}, { noise: "QUIET" }), 4, q(4, "4.1"), "C");
    assert.equal(quiet.outcome, "SAFE");
    assert.equal(quiet.state.silentWalker, true);
  });
  test("Ch4: every core question has an option SAFE for both QUIET and LOUD (S1)", () => {
    for (const qq of CORE[4]) {
      const safe = qq.options.some((_, i) => ["QUIET", "LOUD"].every((noise) =>
        resolveAnswer(at(4, {}, { noise: noise as "QUIET" }), 4, qq, (["A", "B", "C", "D"] as const)[i]).outcome === "SAFE"));
      assert.ok(safe, qq.id);
    }
  });
  test("Ch5: matching item is SAFE; wrong item fails with a line naming what you packed", () => {
    const ok = resolveAnswer(at(5, {}, { item: "LIGHT", itemName: "torch" }), 5, q(5, "5.1"), "A");
    assert.equal(ok.outcome, "SAFE");
    const bad = resolveAnswer(at(5, {}, { item: "TOOL", itemName: "electric kettle" }), 5, q(5, "5.1"), "A");
    assert.equal(bad.outcome, "HIT"); // G15: a wrong Chapter 2 grab costs a heart, never a life
    assert.equal(bad.line, "You reached into your bag for a light. You packed an electric kettle. Chapter 2 called. It wants a word.");
    const none = resolveAnswer(at(5), 5, q(5, "5.2"), "A");
    assert.match(none.line!, /You packed nothing at all\./);
  });
  test("Ch6/7 TELLs are collected", () => {
    const r = resolveAnswer(at(6), 6, q(6, "6.3"), "D");
    assert.deepEqual(r.state.tells, ["Someone pretended to be asleep."]);
  });
});

describe("Chapter 7 stranger (Bible: Chapter 7)", () => {
  test("stranger scene must come first and only once", () => {
    const s = { ...at(7), strangerApplied: false };
    assert.throws(() => resolveAnswer(s, 7, q(7, "7.2"), "A"), GameRuleError);
    const applied = applyStrangerReturn(s).state;
    assert.throws(() => applyStrangerReturn(applied), GameRuleError);
  });
  test("HELPED: any HIT becomes SAFE, including a timeout (G5)", () => {
    const s = at(7, {}, { stranger: "HELPED", strangerName: "kid" });
    assert.equal(resolveAnswer(s, 7, q(7, "7.2"), "A").outcome, "SAFE");
    assert.equal(resolveAnswer(s, 7, q(7, "7.2"), "TIMEOUT").outcome, "SAFE");
    assert.equal(resolveAnswer(s, 7, q(7, "7.6"), "C").outcome, "FATAL"); // FATAL stays FATAL
  });
  test("LOCKED: lose a heart before the question; at 1 heart that's death (S9)", () => {
    const base = { ...at(7, {}, { stranger: "LOCKED", strangerName: "delivery guy" }), strangerApplied: false };
    const two = applyStrangerReturn(base);
    assert.equal(two.state.hearts, 2);
    assert.match(two.text, /The delivery guy you locked out/);
    const one = applyStrangerReturn({ ...base, hearts: 1 });
    assert.equal(one.died, true);
    assert.equal(one.state.death!.line, "You locked the delivery guy out in Chapter 3. They remembered.");
  });
  test("7.4A trading your item gives away the vial (S7)", () => {
    const s = at(7, {}, { item: "MED", itemName: "medical kit", vial: true });
    const r = resolveAnswer(s, 7, q(7, "7.4"), "A");
    assert.equal(holdsVial(r.state), false);
    assert.equal(holdsVial(resolveAnswer(s, 7, q(7, "7.4"), "D").state), true);
  });
  test("finishing Chapter 7 alive ends the run", () => {
    const r = resolveAnswer(at(7), 7, q(7, "7.2"), "B");
    assert.equal(r.state.chapter, 8);
    assert.equal(r.state.alive, true);
  });
});

describe("The Bite (Bible: The bite, The Bite)", () => {
  test("30% unless the squad already has a bite", () => {
    const rng = seededRng(7);
    let n = 0;
    for (let i = 0; i < 20000; i++) if (rollBite(false, rng)) n++;
    assert.ok(Math.abs(n / 20000 - 0.3) < 0.015, String(n / 20000));
    for (let i = 0; i < 1000; i++) assert.equal(rollBite(true, rng), false);
  });
  test("bitten player skips the Ch6 question and goes to Ch7", () => {
    const b = markBitten(at(6));
    assert.throws(() => resolveAnswer(b, 6, q(6, "6.1"), "A"), GameRuleError);
    const r = resolveBite(b, "HIDDEN");
    assert.equal(r.chapter, 7);
    assert.equal(r.bite, "HIDDEN");
  });
  test("only a living player entering Chapter 6 can be bitten", () => {
    assert.throws(() => markBitten(at(5)), GameRuleError);
    assert.throws(() => resolveBite(at(6), "HIDDEN"), GameRuleError);
  });
});

describe("Question selection (Bible: Question selection, Location packs)", () => {
  test("never repeats a question from the last game when it can avoid it", () => {
    const rng = seededRng(1);
    for (const ch of [1, 2, 3, 4, 5, 6, 7] as ChapterNo[]) {
      const seen = new Set(CORE[ch].slice(0, 8).map((x) => x.id));
      for (let i = 0; i < 200; i++) assert.equal(selectQuestion(ch, loc("goa"), rng, seen).id, CORE[ch][8].id);
    }
  });
  test("pack questions about 60% of the time where a pack exists; never elsewhere", () => {
    const rng = seededRng(2);
    let pack = 0;
    for (let i = 0; i < 10000; i++) if (selectQuestion(4, loc("muj-ghs"), rng).id.startsWith("GHS")) pack++;
    assert.ok(Math.abs(pack / 10000 - 0.6) < 0.02, String(pack / 10000));
    for (let i = 0; i < 2000; i++) assert.ok(!selectQuestion(4, loc("goa"), rng).id.startsWith("GHS"));
  });
  test("location odds: secret location about 2%", () => {
    const rng = seededRng(3);
    let secret = 0;
    for (let i = 0; i < 50000; i++) if (drawLocation(rng).secret) secret++;
    assert.ok(Math.abs(secret / 50000 - 0.02) < 0.003, String(secret / 50000));
  });
});

describe("What the browser sees (rule 2, C1)", () => {
  test("public question has only id, chapter, text, labels, timings — for every question and location", () => {
    for (const l of LOCATIONS) for (const ch of [1, 2, 3, 4, 5, 6, 7] as ChapterNo[]) {
      for (const qq of [...CORE[ch], ...(l.pack?.[ch] ?? [])] as AnyQuestion[]) {
        const pq = toPublicQuestion(qq, ch, locationVars(l));
        assert.deepEqual(Object.keys(pq).sort(), ["chapter", "id", "options", "readMs", "text", "timerMs"]);
        assert.ok(pq.options.length === 4 && pq.options.every((o) => typeof o === "string" && !o.includes("{")));
        assert.ok(!pq.text.includes("{"));
      }
    }
  });
});

describe("Votes (Bible: The vote)", () => {
  const ids = ["a", "b", "c", "d"];
  test("plurality removes; tie or Trust on top removes nobody; missing = Trust", () => {
    assert.equal(tallyVotes(ids, { a: "b", c: "b", d: "TRUST", b: "a" }), "b");
    assert.equal(tallyVotes(ids, { a: "b", b: "a", c: "b", d: "a" }), null);
    assert.equal(tallyVotes(ids, { a: "TRUST", b: "TRUST", c: "a" }), null); // d missing = TRUST
    assert.equal(tallyVotes(["a", "b", "c"], { a: "c", b: "c" }), "c"); // c missing = TRUST: 2 vs 1
  });
  test("you can't vote for yourself or a stranger", () => {
    assert.throws(() => assertValidVote(ids, "a", "a"), GameRuleError);
    assert.throws(() => assertValidVote(ids, "a", "z"), GameRuleError);
    assert.doesNotThrow(() => assertValidVote(ids, "a", "TRUST"));
  });
});

describe("Squad result tables (Bible: Campfire Council, Duos, Survival rate)", () => {
  const alive = () => finished();
  const dead = () => finished({ alive: false, hearts: 0 });
  const liarRun = () => finished({ bite: "HIDDEN" });

  test("liar voted out → everyone except the liar", () => {
    const r = resolveSquad({ members: [member("L", liarRun()), member("a", alive()), member("b", alive())], votes: { a: "L", b: "L", L: "a" } });
    assert.deepEqual(r.stays, ["a", "b"]);
    assert.equal(r.liarWins, false);
    assert.equal(r.survivalRate, 67);
    assert.equal(r.title, "Two-Thirds Club");
  });
  test("liar, innocent voted out → only the liar; Betrayed From Within", () => {
    const r = resolveSquad({ members: [member("L", liarRun()), member("a", alive()), member("b", alive())], votes: { a: "b", L: "b", b: "L" } });
    assert.deepEqual(r.stays, ["L"]);
    assert.equal(r.title, LIAR_WINS_TITLE);
    assert.equal(r.survivalRate, 33);
  });
  test("liar, Trust everyone or a tie → only the liar", () => {
    const r = resolveSquad({ members: [member("L", liarRun()), member("a", alive()), member("b", alive()), member("c", alive())], votes: { a: "L", b: "c" } });
    assert.deepEqual(r.stays, ["L"]);
  });
  test("dead liar who wins: 0% survival, still alone in the draw (G7)", () => {
    const r = resolveSquad({ members: [member("L", finished({ bite: "HIDDEN", alive: false, hearts: 0 })), member("a", alive()), member("b", alive())], votes: {} });
    assert.deepEqual(r.stays, ["L"]);
    assert.equal(r.survivalRate, 0);
    assert.equal(r.title, LIAR_WINS_TITLE);
  });
  test("no liar, Trust → everyone; dead members stay in the draw but don't survive", () => {
    const r = resolveSquad({ members: [member("a", alive()), member("b", alive()), member("c", alive()), member("d", dead())], votes: {} });
    assert.deepEqual(r.stays, ["a", "b", "c", "d"]);
    assert.equal(r.survivalRate, 75);
    assert.equal(r.title, "Almost Legends");
  });
  test("no liar, someone voted out → everyone except them (Paranoia also kills)", () => {
    const r = resolveSquad({ members: [member("a", alive()), member("b", alive()), member("c", alive())], votes: { a: "c", b: "c" } });
    assert.deepEqual(r.stays, ["a", "b"]);
    assert.equal(r.removed, "c");
  });
  test("confessed + a vial anywhere (even dead, even self) → everyone, Hero badge", () => {
    const withGhostVial = resolveSquad({ members: [member("B", finished({ bite: "CONFESSED" })), member("a", finished({ alive: false, hearts: 0 }, { vial: true })), member("b", alive())] });
    assert.equal(withGhostVial.cured, true);
    assert.deepEqual(withGhostVial.stays, ["B", "a", "b"]);
    assert.ok(withGhostVial.badges.B.includes("hero"));
    const self = resolveSquad({ members: [member("B", finished({ bite: "CONFESSED" }, { vial: true })), member("a", alive())] });
    assert.equal(self.cured, true);
  });
  test("confessed, no vial → everyone minus the bitten player", () => {
    const r = resolveSquad({ members: [member("B", finished({ bite: "CONFESSED" })), member("a", alive()), member("b", alive())] });
    assert.equal(r.cured, false);
    assert.deepEqual(r.stays, ["a", "b"]);
    assert.deepEqual(r.survivors, ["a", "b"]);
  });
  test("a vial traded away in 7.4 doesn't cure (S7)", () => {
    const r = resolveSquad({ members: [member("B", finished({ bite: "CONFESSED" })), member("a", finished({}, { vial: true, tradedItem: true }))] });
    assert.equal(r.cured, false);
    assert.deepEqual(r.vialTraders, ["a"]);
  });
  test("duo table: liar/Trust, liar/Leave, clean/Trust, clean/Leave; liar's answer is a decoy", () => {
    const L = member("L", liarRun()), p = member("p", alive());
    assert.deepEqual(resolveSquad({ members: [L, p], duo: { p: "TRUST", L: "LEAVE" } }).stays, ["L"]);
    assert.deepEqual(resolveSquad({ members: [L, p], duo: { p: "LEAVE", L: "TRUST" } }).stays, ["p"]);
    const a = member("a", alive()), b = member("b", alive());
    assert.deepEqual(resolveSquad({ members: [a, b], duo: { a: "TRUST", b: "TRUST" } }).stays, ["a", "b"]);
    assert.deepEqual(resolveSquad({ members: [a, b], duo: { a: "TRUST", b: "LEAVE" } }).stays, []); // decision #6
    assert.equal(resolveSquad({ members: [a, b], duo: { a: "LEAVE" } }).title, "Zombie Food Collective");
  });
  test("unfinished members never stay; an unfinished liar counts as removed (decision #3, G9)", () => {
    const unfinished = { ...at(4) };
    const r = resolveSquad({ members: [member("a", alive()), member("b", alive()), member("u", unfinished)] });
    assert.deepEqual(r.stays, ["a", "b"]);
    const liarGone = resolveSquad({ members: [member("L", { ...at(7), bite: "HIDDEN" }), member("a", alive()), member("b", alive())] });
    assert.deepEqual(liarGone.stays, ["a", "b"]);
    assert.equal(liarGone.liarWins, false);
  });
  test("badges: ghost voter, stranger's friend, silent walker, antidote", () => {
    const r = resolveSquad({
      members: [
        member("g", dead()),
        member("s", finished({ silentWalker: true }, { stranger: "HELPED", vial: true })),
        member("x", alive()),
      ],
      votes: { g: "TRUST" },
    });
    assert.deepEqual(r.badges.g, ["ghost"]);
    assert.deepEqual(r.badges.s, ["antidote", "strangersFriend", "silentWalker"]);
  });
});

describe("Clue cards (Bible: Clue cards; G1)", () => {
  const liarRun = (tells: string[] = []) => finished({ bite: "HIDDEN", tells });
  test("always 3 cards, no placeholders left; confessed squads get none", () => {
    const rng = seededRng(5);
    for (let i = 0; i < 500; i++) {
      const cards = pickClues([member("L", liarRun()), member("a", finished()), member("b", finished())], rng);
      assert.equal(cards.length, 3);
      assert.equal(new Set(cards).size, 3);
      assert.ok(cards.every((c) => !c.includes("{")));
    }
    assert.deepEqual(pickClues([member("B", finished({ bite: "CONFESSED" })), member("a", finished())], rng), []);
  });
  test("liar squads: 1 or 2 cards from the liar, never 0 or 3", () => {
    const rng = seededRng(6);
    const innocentTells = ["Someone pretended to be asleep.", "Someone has a hidden stash.", "Someone is hiding a working phone."];
    const liarTells = ["Someone drifted to the back of the line at the checkpoint."];
    const seen = new Set<number>();
    for (let i = 0; i < 2000; i++) {
      const members = [member("L", liarRun(liarTells)), member("a", finished({ tells: innocentTells.slice(0, 2) })), member("b", finished({ tells: innocentTells.slice(2) }))];
      const cards = pickClues(members, rng);
      const fromLiar = cards.filter((c) => !innocentTells.includes(c) && !COUNCIL.redHerrings.includes(c as never)).length;
      seen.add(fromLiar);
    }
    assert.deepEqual([...seen].sort(), [1, 2]);
  });
  test("no-liar squads see a bite-style decoy about 35% of the time", () => {
    const rng = seededRng(8);
    const vars = locationVars(loc("goa"));
    const forced = new Set(BITE.forcedTells.map((t) => t.replace("{weather}", String(vars.weather))));
    let decoys = 0;
    for (let i = 0; i < 10000; i++) {
      const cards = pickClues([member("a", finished()), member("b", finished()), member("c", finished())], rng);
      if (cards.some((c) => forced.has(c))) decoys++;
    }
    assert.ok(Math.abs(decoys / 10000 - 0.35) < 0.02, String(decoys / 10000));
  });
});

describe("Draw (Bible: Prizes, Draw eligibility; decisions #2, #4; G13)", () => {
  test("a player counts only in their first 5 revealed squads; the squad keeps its entry via others", () => {
    const squads = Array.from({ length: 7 }, (_, i) => ({ id: `s${i}`, revealedAt: i, size: 2, stays: i === 6 ? ["solo"] : ["solo", `f${i}`], verifiedSharers: [] }));
    squads[5].stays = ["solo"]; // squad 6 has only the capped player
    const counted = applyPlayerCap(squads);
    assert.deepEqual(counted.get("s4"), ["solo", "f4"]);
    assert.deepEqual(counted.get("s5"), []);
    const pool = drawPool(squads).map((e) => e.id);
    assert.ok(!pool.includes("s5") && !pool.includes("s6") && pool.includes("s4"));
  });
  test("entries = 1 + verified sharers, at most +4 and at most squad size", () => {
    assert.equal(entriesFor({ id: "x", revealedAt: 0, size: 4, stays: [], verifiedSharers: ["a", "b", "c", "d", "d"] }), 5);
    assert.equal(entriesFor({ id: "x", revealedAt: 0, size: 2, stays: [], verifiedSharers: ["a", "b", "c"] }), 3);
  });
  test("draw picks distinct squads, weighted by entries", () => {
    const rng = seededRng(9);
    let heavy = 0;
    for (let i = 0; i < 10000; i++) {
      const picked = drawSquads([{ id: "light", entries: 1 }, { id: "heavy", entries: 5 }, { id: "mid", entries: 2 }], 3, rng);
      assert.equal(new Set(picked).size, 3);
      if (picked[0] === "heavy") heavy++;
    }
    assert.ok(Math.abs(heavy / 10000 - 5 / 8) < 0.02, String(heavy / 10000));
  });
  test("chits skip anyone who already won", () => {
    assert.deepEqual(chitCandidates(["a", "b", "c"], new Set(["b"])), ["a", "c"]);
  });
});

describe("Codes and names (C4, G10)", () => {
  test("codes use the unambiguous alphabet and normalise from user input", () => {
    const rng = seededRng(10);
    for (let i = 0; i < 500; i++) {
      const c = squadCode(rng);
      assert.match(c, new RegExp(`^[${CODE_ALPHABET}]{6}$`));
      assert.equal(normaliseCode(` ${c.slice(0, 3).toLowerCase()}-${c.slice(3)} `), c);
    }
    assert.equal(normaliseCode("ABCD0O"), null);
    assert.equal(normaliseCode("ABC"), null);
  });
  test("squad names look right", () => {
    assert.match(squadName(seededRng(11)), /^The [A-Z][\w-]+ [A-Z][\w ]+$/);
  });
});

describe("Whole-squad invariants (simulation, 5,000 squads)", () => {
  test("no Ch1–2 deaths, valid survival rates, Chapter 3 names in Chapter 7, stays ⊆ squad", () => {
    const rng = seededRng(12);
    const rates = new Set([0, 25, 33, 50, 67, 75, 100]);
    for (let i = 0; i < 5000; i++) {
      const sq = simulateSquad(2 + (i % 3), rng);
      for (const m of sq.members) {
        assert.ok(!m.run.death || m.run.death.chapter >= 3, "died in Ch1–2");
        assert.equal(m.run.chapter, 8);
        assert.ok(m.run.hearts >= 0 && m.run.hearts <= 3);
        if (m.run.bite) assert.ok(m.run.answers.some((a) => a.questionId === "BITE"));
        if (m.run.flags.stranger !== "IGNORED") {
          const ch3 = m.run.answers.find((a) => a.chapter === 3)!;
          assert.equal(m.run.flags.strangerName, ((CORE[3] as Ch3Question[]).concat(loc("muj-ghs").pack![3]).find((x) => x.id === ch3.questionId))!.strangerName);
        }
      }
      assert.ok(rates.has(sq.result.survivalRate), String(sq.result.survivalRate));
      assert.ok(sq.members.filter((m) => m.run.bite).length <= 1, "two bites in one squad");
      const ids = new Set(sq.members.map((m) => m.id));
      assert.ok(sq.result.stays.every((id) => ids.has(id)));
      assert.ok(sq.result.survivors.every((id) => sq.result.stays.includes(id)));
    }
  });
});
