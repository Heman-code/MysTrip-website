// Answer resolution: hearts, deaths, flags and narrator lines
// (Bible: "Game system", chapter notes, "The Bite", decision log #5).
// Pure: takes a RunState, returns a new one. Never mutates its input.

import type {
  AnyQuestion, Ch1Option, Ch2Option, Ch3Option, Ch3Question, Ch4Option, Ch5Option, Ch5Question,
  ChapterNo, Outcome, Stranger, TellOption,
} from "../content/types";
import {
  BITE, CH5_FAIL_TEMPLATE, FALLBACK_LINE, NEEDED, NO_ITEM_NAME, RULES, STANDARD_LOUD_LINE,
  STRANGER_LOCKED_DEATH_LINE, STRANGER_RETURN, TIMEOUT_LINE,
} from "../content/story";
import { getLocation } from "../content/locations";
import { fill, locationVars, withArticle, type Vars } from "../content/fill";
import { chance, type Rng } from "./rng";
import type { BiteChoice, Choice, RunState } from "./state";

export class GameRuleError extends Error {}

export interface ResolveResult {
  state: RunState;
  outcome: Outcome;
  /** Filled narrator line for HIT/FATAL; null for SAFE (SAFE shows no line). */
  line: string | null;
  died: boolean;
}

const KEYS = ["A", "B", "C", "D"] as const;

/** Every placeholder a run's text can use. */
export function runVars(state: RunState): Vars {
  const loc = getLocation(state.locationId);
  if (!loc) throw new GameRuleError(`unknown location ${state.locationId}`);
  return { ...locationVars(loc), stranger: state.flags.strangerName ?? "stranger" };
}

function clone(s: RunState): RunState {
  return { ...s, flags: { ...s.flags }, tells: [...s.tells], answers: [...s.answers] };
}

/** Apply an outcome to a (cloned) state: hearts, death, next chapter, log. */
function settle(
  s: RunState, chapter: ChapterNo, questionId: string, choice: Choice,
  outcome: Outcome, rawLine: string | undefined,
): ResolveResult {
  const line = outcome === "SAFE" ? null : fill(rawLine ?? FALLBACK_LINE[outcome], runVars(s));
  s.hearts = outcome === "FATAL" ? 0 : outcome === "HIT" ? s.hearts - 1 : s.hearts;
  const died = s.hearts <= 0;
  if (died) {
    s.hearts = 0;
    s.alive = false;
    s.chapter = 8;
    s.death = { chapter, questionId, line: line! };
  } else {
    s.chapter = chapter === 7 ? 8 : ((chapter + 1) as ChapterNo);
    if (chapter === 4 && s.flags.noise === "QUIET") s.silentWalker = true;
  }
  s.answers.push({ chapter, questionId, choice, outcome, heartsAfter: s.hearts, line });
  return { state: s, outcome, line, died };
}

function assertCanAnswer(state: RunState, chapter: ChapterNo) {
  if (!state.alive) throw new GameRuleError("dead players don't answer");
  if (state.chapter !== chapter) throw new GameRuleError(`run is at chapter ${state.chapter}, not ${chapter}`);
  if (chapter === 6 && (state.pendingBite || state.bite)) throw new GameRuleError("bitten player plays The Bite, not a Chapter 6 question");
  if (chapter === 7 && !state.strangerApplied) throw new GameRuleError("Chapter 7 stranger scene must be applied first");
}

/**
 * Resolve one answer. `choice` is the option key, or "TIMEOUT" when the
 * server's deadline passed ("You froze.": always a HIT, see decision log #5).
 */
export function resolveAnswer(state: RunState, chapter: ChapterNo, q: AnyQuestion, choice: Choice): ResolveResult {
  assertCanAnswer(state, chapter);
  const s = clone(state);
  const timeout = choice === "TIMEOUT";
  const i = timeout ? -1 : KEYS.indexOf(choice);
  if (!timeout && i < 0) throw new GameRuleError(`bad choice ${String(choice)}`);

  switch (chapter) {
    case 1: {
      const o = q.options[i] as Ch1Option | undefined;
      s.flags.noise = o ? o.noise : "LOUD";
      return timeout ? settle(s, 1, q.id, choice, "HIT", TIMEOUT_LINE) : settle(s, 1, q.id, choice, o!.outcome, o!.line);
    }
    case 2: {
      const o = q.options[i] as Ch2Option | undefined;
      if (o) {
        s.flags.item = o.item;
        s.flags.itemName = o.itemName;
        s.flags.vial = !!o.vial;
      }
      return timeout ? settle(s, 2, q.id, choice, "HIT", TIMEOUT_LINE) : settle(s, 2, q.id, choice, o!.outcome, undefined);
    }
    case 3: {
      const o = q.options[i] as Ch3Option | undefined;
      const stranger: Stranger = o?.stranger ?? "IGNORED";
      s.flags.stranger = stranger;
      s.flags.strangerName = o?.stranger ? (q as Ch3Question).strangerName ?? null : null;
      if (o?.scratched) s.flags.scratched = true;
      return timeout ? settle(s, 3, q.id, choice, "HIT", TIMEOUT_LINE) : settle(s, 3, q.id, choice, o!.outcome, o!.line);
    }
    case 4: {
      if (timeout) return settle(s, 4, q.id, choice, "HIT", TIMEOUT_LINE);
      const o = q.options[i] as Ch4Option;
      const quiet = s.flags.noise === "QUIET";
      const outcome = quiet ? o.quiet : o.loud;
      let line = (quiet ? o.quietLine : o.loudLine) ?? o.line;
      if (line === "STANDARD") line = STANDARD_LOUD_LINE;
      return settle(s, 4, q.id, choice, outcome, line);
    }
    case 5: {
      if (timeout) return settle(s, 5, q.id, choice, "HIT", TIMEOUT_LINE);
      const q5 = q as Ch5Question;
      const o = q5.options[i] as Ch5Option;
      if (o.kind === "use") {
        if (s.flags.item === q5.keyItem) return settle(s, 5, q.id, choice, "SAFE", undefined);
        const failLine = o.line ?? fill(CH5_FAIL_TEMPLATE, {
          needed: NEEDED[q5.keyItem],
          item_name: s.flags.itemName ? withArticle(s.flags.itemName) : NO_ITEM_NAME,
        });
        return settle(s, 5, q.id, choice, o.onMiss, failLine);
      }
      if (o.scratched) s.flags.scratched = true;
      return settle(s, 5, q.id, choice, o.outcome, o.line);
    }
    case 6:
    case 7: {
      const o = q.options[i] as TellOption | undefined;
      let outcome: Outcome = timeout ? "HIT" : o!.outcome;
      let line = timeout ? TIMEOUT_LINE : o!.line;
      if (o?.tell) s.tells.push(o.tell);
      if (o?.tradesItem) s.flags.tradedItem = true;
      // A stranger you helped guides you: any HIT in Chapter 7 becomes SAFE.
      if (chapter === 7 && s.flags.stranger === "HELPED" && outcome === "HIT") {
        outcome = "SAFE";
        line = undefined;
      }
      return settle(s, chapter, q.id, choice, outcome, line);
    }
  }
}

// ── Chapter 7 opening: the stranger comes back ─────────────────────────────

export interface StrangerScene {
  state: RunState;
  scene: Stranger;
  /** Filled scene text to show before the Chapter 7 question. */
  text: string;
  died: boolean;
}

/** Apply exactly once, before the Chapter 7 question is issued. */
export function applyStrangerReturn(state: RunState): StrangerScene {
  if (!state.alive || state.chapter !== 7) throw new GameRuleError("stranger scene is for living players at Chapter 7");
  if (state.strangerApplied) throw new GameRuleError("stranger scene already applied");
  const s = clone(state);
  s.strangerApplied = true;
  const scene = s.flags.stranger;
  const vars = runVars(s);
  const text = fill(STRANGER_RETURN[scene], vars);
  let died = false;
  if (scene === "LOCKED") {
    s.hearts -= 1;
    if (s.hearts <= 0) {
      died = true;
      s.hearts = 0;
      s.alive = false;
      s.chapter = 8;
      s.death = { chapter: 7, questionId: "STRANGER", line: fill(STRANGER_LOCKED_DEATH_LINE, vars) };
    }
  }
  return { state: s, scene, text, died };
}

// ── The Bite ───────────────────────────────────────────────────────────────

/** 30% for a living player reaching Chapter 6, unless the squad already has a bite. */
export function rollBite(squadAlreadyBitten: boolean, rng: Rng): boolean {
  return !squadAlreadyBitten && chance(rng, RULES.biteChance);
}

export function markBitten(state: RunState): RunState {
  if (!state.alive || state.chapter !== 6 || state.bite || state.pendingBite) throw new GameRuleError("only a living player entering Chapter 6 can be bitten");
  return { ...clone(state), pendingBite: true };
}

/** The Bite scene has no timer and no outcome; it only records the choice. */
export function resolveBite(state: RunState, choice: BiteChoice): RunState {
  if (!state.pendingBite) throw new GameRuleError("no bite pending");
  if (choice !== "CONFESSED" && choice !== "HIDDEN") throw new GameRuleError(`bad bite choice ${String(choice)}`);
  const s = clone(state);
  s.pendingBite = false;
  s.bite = choice;
  s.chapter = 7;
  s.answers.push({ chapter: 6, questionId: "BITE", choice, outcome: "SAFE", heartsAfter: s.hearts, line: null });
  return s;
}

/** Filled forced clue cards for a hidden liar. */
export function forcedLiarTells(state: RunState): string[] {
  return BITE.forcedTells.map((t) => fill(t, runVars(state)));
}
