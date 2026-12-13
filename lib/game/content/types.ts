// Content types for "Last Trip Standing".
//
// SERVER ONLY. These objects carry outcome codes, flags and the trap lines.
// Nothing from lib/game/content may be imported by a client component or
// returned whole from an API: the browser gets question text and option
// labels only (see docs/last-trip-standing/PLAN.md, rule 2).

export type Outcome = "SAFE" | "HIT" | "FATAL";
export type Item = "LIGHT" | "KEY" | "MED" | "TOOL";
export type Noise = "QUIET" | "LOUD";
export type Stranger = "HELPED" | "IGNORED" | "LOCKED";
export type ChapterNo = 1 | 2 | 3 | 4 | 5 | 6 | 7;
export type OptionKey = "A" | "B" | "C" | "D";

/** Chapter 1: sets NOISE. */
export interface Ch1Option {
  label: string;
  outcome: Outcome;
  noise: Noise;
  line?: string;
}

/** Chapter 2: sets ITEM (and VIAL on some MED options). Always SAFE. */
export interface Ch2Option {
  label: string;
  outcome: "SAFE";
  item: Item;
  /** Short noun for the Chapter 5 failure line: "You packed a {item_name}." */
  itemName: string;
  vial?: true;
}

/** Chapter 3: may set STRANGER and SCRATCHED. */
export interface Ch3Option {
  label: string;
  outcome: Outcome;
  stranger?: Stranger;
  scratched?: true;
  line?: string;
}

/**
 * Chapter 4: outcome depends on NOISE from Chapter 1.
 * `line` is shared; `quietLine` / `loudLine` override it for one side.
 * `loudLine: "STANDARD"` means the doc's standard LOUD-hider line.
 */
export interface Ch4Option {
  label: string;
  quiet: Outcome;
  loud: Outcome;
  line?: string;
  quietLine?: string;
  loudLine?: string | "STANDARD";
}

/** Chapter 5 "Use what you took from the room" option. */
export interface Ch5UseOption {
  kind: "use";
  label: string;
  /**
   * Outcome when the player's ITEM is not the question's key item. Always HIT
   * (DESIGN-DECISIONS.md G15): the Chapter 2 grab is blind, so it may cost a
   * heart but never a life on its own.
   */
  onMiss: "HIT";
  /** Overrides the failure template when present. */
  line?: string;
}

export interface Ch5PlainOption {
  kind?: "plain";
  label: string;
  outcome: Outcome;
  scratched?: true;
  line?: string;
}

export type Ch5Option = Ch5UseOption | Ch5PlainOption;

/** Chapters 6 and 7: may produce a TELL (anonymous clue card). */
export interface TellOption {
  label: string;
  outcome: Outcome;
  tell?: string;
  line?: string;
  /** Chapter 7.4: the player hands over their Chapter 2 item (and any VIAL). */
  tradesItem?: true;
}

interface QuestionBase<O> {
  /** Stable id, e.g. "1.3" or "GHS-G4.1". Stored with every answer. */
  id: string;
  text: string;
  options: [O, O, O, O];
}

export interface Ch3Question extends QuestionBase<Ch3Option> {
  /** Who {stranger} is in Chapter 7, when this question can set STRANGER. */
  strangerName?: string;
}

export interface Ch5Question extends QuestionBase<Ch5Option> {
  keyItem: Item;
}

export interface ChapterPools {
  1: QuestionBase<Ch1Option>[];
  2: QuestionBase<Ch2Option>[];
  3: Ch3Question[];
  4: QuestionBase<Ch4Option>[];
  5: Ch5Question[];
  6: QuestionBase<TellOption>[];
  7: QuestionBase<TellOption>[];
}

export type Ch1Question = ChapterPools[1][number];
export type Ch2Question = ChapterPools[2][number];
export type Ch4Question = ChapterPools[4][number];
export type TellQuestion = ChapterPools[6][number];
export type AnyQuestion = ChapterPools[ChapterNo][number];

/** Partial pools: a location pack has 2 questions per chapter. */
export type PackPools = { [C in ChapterNo]: ChapterPools[C] };

export type LocationId =
  | "manali" | "goa" | "jaisalmer" | "kashmir" | "meghalaya" | "rishikesh"
  | "udaipur" | "ladakh" | "mumbai" | "kerala" | "muj-ghs";

/** Placeholders every question may use; each location fills all of them. */
export interface Placeholders {
  location: string;
  stay: string;
  host: string;
  street: string;
  landmark: string;
  ride: string;
  weather: string;
}

export interface Location {
  id: LocationId;
  /** Relative draw weight in tenths of a percent (98 = 9.8%). Sums to 1000. */
  weight: number;
  secret: boolean;
  fill: Placeholders;
  /** Replaces the normal opening when present (secret location). */
  intro?: string;
  /** 14 location questions, 2 per chapter. Absent until the pack is written. */
  pack?: PackPools;
}
