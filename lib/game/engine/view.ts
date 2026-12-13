// What the browser is allowed to see, and the server-side timer.
// Rule: the browser gets question text and option labels. Nothing else.

import type { AnyQuestion, ChapterNo } from "../content/types";
import { RULES, TIMER_SECONDS } from "../content/story";
import { fill, type Vars } from "../content/fill";

export interface PublicQuestion {
  id: string;
  chapter: ChapterNo;
  text: string;
  options: [string, string, string, string];
  /** Question shown alone for this long before the options and timer. */
  readMs: number;
  timerMs: number;
}

const wordCount = (s: string) => s.split(/\s+/).filter(Boolean).length;

export function readBeatMs(text: string): number {
  const ms = (wordCount(text) / RULES.readWordsPerSecond) * 1000;
  return Math.round(Math.min(RULES.readMaxMs, Math.max(RULES.readMinMs, ms)));
}

export function toPublicQuestion(q: AnyQuestion, chapter: ChapterNo, vars: Vars): PublicQuestion {
  const text = fill(q.text, vars);
  return {
    id: q.id,
    chapter,
    text,
    options: q.options.map((o) => fill(o.label, vars)) as PublicQuestion["options"],
    readMs: readBeatMs(text),
    timerMs: TIMER_SECONDS * 1000,
  };
}

/**
 * Latest server time at which an answer still counts. Anything later is
 * "You froze." The grace covers slow mobile networks.
 */
export function answerDeadline(issuedAtMs: number, q: PublicQuestion): number {
  return issuedAtMs + q.readMs + q.timerMs + RULES.timerGraceMs;
}
