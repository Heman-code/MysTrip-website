import { test, describe } from "node:test";
import assert from "node:assert/strict";
import { squadStory, type StoryMemberRow, type StorySquadRow } from "./story";
import { newRun, type RunState } from "../engine/state";
import { resolveSquad, type DuoChoice, type VoteTarget } from "../engine/council";

type Opts = Partial<Pick<RunState, "alive" | "hearts" | "bite" | "pendingBite">> & { vial?: boolean; died?: number; unfinished?: boolean; vote?: string; duo?: DuoChoice };

function run(o: Opts): RunState {
  const r = newRun("udaipur");
  r.chapter = o.unfinished ? 3 : 8;
  if (o.died) { r.alive = false; r.hearts = 0; r.death = { chapter: o.died as 3, questionId: "q", line: "The door gave way." }; }
  if (o.bite) r.bite = o.bite;
  if (o.pendingBite) r.pendingBite = true;
  if (o.vial) r.flags.vial = true;
  return r;
}

function make(names: string[], opts: Record<string, Opts>, status = "revealed") {
  const rows: StoryMemberRow[] = names.map((n) => {
    const o = opts[n] ?? {};
    return {
      id: `m-${n}`, userId: `u-${n}`, displayName: n, fullName: `${n} Sharma`, state: run(o),
      finishedAt: o.unfinished ? null : "2026-12-17T10:00:00Z", startedAt: "2026-12-17T09:50:00Z",
      vote: o.vote ? (o.vote === "TRUST" ? "TRUST" : `m-${o.vote}`) : null, duoChoice: o.duo ?? null,
      shareHandle: null, shareVerified: false,
    };
  });
  const votes: Record<string, VoteTarget> = {};
  const duo: Record<string, DuoChoice> = {};
  for (const r of rows) { if (r.vote) votes[r.id] = r.vote; if (r.duoChoice) duo[r.id] = r.duoChoice as DuoChoice; }
  const result = status === "revealed" ? resolveSquad({ members: rows.map((r) => ({ id: r.id, run: r.state })), votes, duo }) : null;
  const squad: StorySquadRow = {
    id: "s1", code: "ABC234", name: "The Test Squad", status, locationId: "udaipur", creatorId: "u-Asha", result,
    createdAt: "2026-12-17T09:00:00Z", lockedAt: "2026-12-17T09:45:00Z", revealedAt: status === "revealed" ? "2026-12-17T11:00:00Z" : null,
  };
  return squadStory(squad, rows);
}
const fate = (s: ReturnType<typeof make>, n: string) => s.members.find((m) => m.name === n)!.fate.text;

describe("admin squad story", () => {
  test("liar caught: voted out by the squad", () => {
    const s = make(["Asha", "Ben", "Chi"], { Asha: { bite: "HIDDEN", vote: "Ben" }, Ben: { vote: "Asha" }, Chi: { vote: "Asha" } });
    assert.equal(fate(s, "Asha"), "Hid the bite and got caught");
    assert.equal(s.members.find((m) => m.name === "Ben")!.vote, "Voted for Asha");
    assert.ok(s.headline.includes("Asha was bitten and hid it from the squad."));
    assert.ok(s.headline.includes("The liar, Asha, was caught."));
    assert.equal(s.members.find((m) => m.name === "Asha")!.inDraw, false);
    assert.equal(s.members.find((m) => m.name === "Ben")!.inDraw, true);
  });

  test("liar got away: an innocent was voted out", () => {
    const s = make(["Asha", "Ben", "Chi"], { Asha: { bite: "HIDDEN", vote: "Ben" }, Ben: { vote: "Chi" }, Chi: { vote: "Ben" } });
    // Ben gets 2 votes (Asha, Chi).
    assert.equal(fate(s, "Asha"), "Hid the bite and fooled the squad");
    assert.equal(fate(s, "Ben"), "Innocent, but voted out by the squad");
    assert.ok(s.headline.some((h) => h.includes("voted out Ben (innocent)")));
    assert.ok(s.headline.some((h) => h.includes("Asha got away with the lie")));
  });

  test("confession with a vial: cured, everyone stays", () => {
    const s = make(["Asha", "Ben"], { Asha: { bite: "CONFESSED" }, Ben: { vial: true } });
    assert.equal(fate(s, "Asha"), "Confessed the bite and was cured");
    assert.ok(s.headline.some((h) => h.startsWith("A vial was found (Ben)")));
    assert.ok(s.members.every((m) => m.inDraw));
    assert.ok(s.members.find((m) => m.name === "Ben")!.vial);
  });

  test("death shows the chapter and the line, and dying doesn't drop you from the draw", () => {
    const s = make(["Asha", "Ben", "Chi"], { Ben: { died: 5, vote: "TRUST" }, Asha: { vote: "TRUST" }, Chi: { vote: "TRUST" } });
    const ben = s.members.find((m) => m.name === "Ben")!;
    assert.equal(ben.fate.text, "Died in Chapter 5");
    assert.equal(ben.death, "The door gave way.");
    assert.equal(ben.vote, "Trusted everyone");
    assert.equal(fate(s, "Asha"), "Made it to 2027");
  });

  test("duo: leaving an innocent partner", () => {
    const s = make(["Asha", "Ben"], { Asha: { duo: "LEAVE" }, Ben: { duo: "TRUST" } });
    assert.equal(s.members.find((m) => m.name === "Asha")!.vote, "Left Ben");
    assert.match(fate(s, "Asha"), /left their partner behind/);
    assert.ok(s.headline.includes("Asha chose to leave."));
  });

  test("still playing: secrets marked, no draw status yet", () => {
    const s = make(["Asha", "Ben"], { Asha: { bite: "HIDDEN" }, Ben: { unfinished: true } }, "playing");
    assert.equal(fate(s, "Asha"), "Bitten, and hiding it");
    assert.equal(fate(s, "Ben"), "Still playing");
    assert.equal(s.members[0].inDraw, null);
    assert.equal(s.members[1].progress, "Chapter 3 of 7");
    assert.equal(s.title, null);
  });
});
