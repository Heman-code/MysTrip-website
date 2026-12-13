// Plays whole squads through the real engine with random players.
// Used by the tests (invariants) and scripts/game-simulate.ts (the report).

import type { AnyQuestion, ChapterNo, OptionKey, Outcome } from "../content/types";
import type { LocationRow } from "../content/locations";
import { chance, pick, shuffle, type Rng } from "./rng";
import { newRun, type Choice, type RunState } from "./state";
import { drawLocation, selectQuestion } from "./select";
import { applyStrangerReturn, markBitten, resolveAnswer, resolveBite, rollBite } from "./resolve";
import { councilMode, pickClues, resolveSquad, type DuoChoice, type Member, type SquadResult, type VoteTarget } from "./council";

export interface SimOptions {
  /** Chance a player lets the timer run out on a question. */
  timeoutRate: number;
  /** Chance a bitten player hides it. */
  hideRate: number;
  /** Chance a duo member answers Trust. */
  duoTrustRate: number;
  /**
   * Chance a player sees through the question and picks a SAFE option (when
   * one exists for them). 0 = pure random clicking; real players sit above 0
   * because many traps are horror-movie mistakes.
   */
  skill: number;
}

export const DEFAULT_SIM: SimOptions = { timeoutRate: 0.05, hideRate: 0.6, duoTrustRate: 0.75, skill: 0 };

export interface SimSquad {
  location: LocationRow;
  members: Member[];
  /** Did every member reach Chapter 6 alive? (the Bible's bite odds assume so) */
  allReachedCh6: boolean;
  clues: string[];
  result: SquadResult;
  questionIds: string[];
}

const RANK: Record<Outcome, number> = { SAFE: 0, HIT: 1, FATAL: 2 };

/** The options with the best outcome for this player right now (SAFE > HIT > FATAL). */
function bestOptions(s: RunState, ch: ChapterNo, q: AnyQuestion): OptionKey[] {
  const keys = ["A", "B", "C", "D"] as const;
  const ranks = keys.map((k) => RANK[resolveAnswer(s, ch, q, k).outcome]);
  const best = Math.min(...ranks);
  return keys.filter((_, i) => ranks[i] === best);
}

export function simulateSquad(size: number, rng: Rng, opts: SimOptions = DEFAULT_SIM): SimSquad {
  const location = drawLocation(rng);
  const ids = Array.from({ length: size }, (_, i) => `p${i + 1}`);
  const runs = new Map<string, RunState>();
  const questionIds: string[] = [];
  let squadBitten = false;
  let reachedCh6 = 0;

  // Members play on their own time: a random order is equivalent for the bite rule.
  for (const id of shuffle(rng, ids)) {
    let s = newRun(location.id);
    while (s.alive && s.chapter !== 8) {
      const ch = s.chapter as ChapterNo;
      if (ch === 6) {
        reachedCh6++;
        if (rollBite(squadBitten, rng)) {
          squadBitten = true;
          s = resolveBite(markBitten(s), chance(rng, opts.hideRate) ? "HIDDEN" : "CONFESSED");
          continue;
        }
      }
      if (ch === 7 && !s.strangerApplied) {
        s = applyStrangerReturn(s).state;
        if (!s.alive) break;
      }
      const q = selectQuestion(ch, location, rng);
      questionIds.push(q.id);
      const keys = ["A", "B", "C", "D"] as const;
      const choice: Choice = chance(rng, opts.timeoutRate)
        ? "TIMEOUT"
        : chance(rng, opts.skill) ? pick(rng, bestOptions(s, ch, q)) : pick(rng, keys);
      s = resolveAnswer(s, ch, q, choice).state;
    }
    runs.set(id, s);
  }

  const members: Member[] = ids.map((id) => ({ id, run: runs.get(id)! }));
  const mode = councilMode(members);
  const votes: Record<string, VoteTarget> = {};
  const duo: Record<string, DuoChoice> = {};
  if (mode === "VOTE") {
    for (const id of ids) votes[id] = pick(rng, [...ids.filter((x) => x !== id), "TRUST"]);
  } else if (mode === "DUO") {
    for (const id of ids) duo[id] = chance(rng, opts.duoTrustRate) ? "TRUST" : "LEAVE";
  }
  const clues = pickClues(members, rng);
  const result = resolveSquad({ members, votes, duo });
  return { location, members, allReachedCh6: reachedCh6 === size, clues, result, questionIds };
}
