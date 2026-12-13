// One player's run through one squad game. Stored as JSON on the server;
// never sent to the browser as-is (see view.ts for what the browser gets).

import type { ChapterNo, Item, LocationId, Noise, OptionKey, Outcome, Stranger } from "../content/types";
import { RULES } from "../content/story";

export type BiteChoice = "CONFESSED" | "HIDDEN";
export type Choice = OptionKey | "TIMEOUT";

export interface RunFlags {
  noise: Noise | null;
  item: Item | null;
  itemName: string | null;
  /** Picked a vial in Chapter 2. */
  vial: boolean;
  /** Gave the Chapter 2 item away in 7.4 (the vial goes with it). */
  tradedItem: boolean;
  stranger: Stranger;
  strangerName: string | null;
  scratched: boolean;
}

export interface AnswerRecord {
  chapter: ChapterNo;
  questionId: string;
  choice: Choice | BiteChoice;
  outcome: Outcome;
  heartsAfter: number;
  /** Narrator line shown for a HIT/FATAL, already filled. Null when SAFE. */
  line: string | null;
}

export interface RunState {
  locationId: LocationId;
  hearts: number;
  alive: boolean;
  /** Next chapter to play; 8 once the run is over (survived or died). */
  chapter: ChapterNo | 8;
  death: { chapter: ChapterNo; questionId: string; line: string } | null;
  flags: RunFlags;
  /** TELL clue texts this player produced in Chapters 6–7 (unfilled). */
  tells: string[];
  /** Server rolled a bite on reaching Chapter 6; waiting for confess/hide. */
  pendingBite: boolean;
  bite: BiteChoice | null;
  /** Chapter 7's stranger scene has been applied (exactly once). */
  strangerApplied: boolean;
  /** QUIET and alive after Chapter 4 (badge). */
  silentWalker: boolean;
  answers: AnswerRecord[];
}

export function newRun(locationId: LocationId): RunState {
  return {
    locationId,
    hearts: RULES.startHearts,
    alive: true,
    chapter: 1,
    death: null,
    flags: {
      noise: null, item: null, itemName: null, vial: false, tradedItem: false,
      stranger: "IGNORED", strangerName: null, scratched: false,
    },
    tells: [],
    pendingBite: false,
    bite: null,
    strangerApplied: false,
    silentWalker: false,
    answers: [],
  };
}

export const isFinished = (s: RunState) => s.chapter === 8;
/** Holds the antidote at the Council (alive or dead; not if traded away). */
export const holdsVial = (s: RunState) => s.flags.vial && !s.flags.tradedItem;
