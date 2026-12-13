// Content checker: tests the question bank against the Bible's own rules.
//
// errors   = the engine would misbehave or a player would see broken text.
//            Must be zero before the engine is built on top.
// warnings = the Bible's writing rules (word limits, missing narrator lines,
//            fairness). Each one needs a writer's fix or an explicit OK.

import type {
  AnyQuestion, ChapterNo, ChapterPools, Ch1Option, Ch2Option, Ch3Option, Ch3Question,
  Ch4Option, Ch5Question, Item, Outcome, TellOption,
} from "./types";
import { CORE } from "./questions-core";
import { LOCATIONS, type LocationRow } from "./locations";
import * as STORY from "./story";
import { fill, locationVars, UnknownPlaceholderError } from "./fill";

export interface Issue { where: string; rule: string; detail: string }
export interface Report { errors: Issue[]; warnings: Issue[]; stats: Record<string, number> }

const CHAPTERS: ChapterNo[] = [1, 2, 3, 4, 5, 6, 7];
const ITEMS: Item[] = ["LIGHT", "KEY", "MED", "TOOL"];
const LIMITS = { question: 45, option: 12, line: 30 } as const; // "under N words"
const GORE = /\b(blood|bloody|gore|gory|guts|flesh|corpses?|severed|entrails|brains?)\b/i;
const HINGLISH = /\b(bhai|yaar|beta|arre|acc?ha|padhai|karo|chalo)\b/i;
const DOUBLE_ARTICLE = /\b(the|a|an) (the|a|an)\b/i;

/** Placeholders the engine fills at runtime (not from the location table). */
const ENGINE_VARS = {
  code: "ABC123", n: 3, hearts: 2, death_line: "x.", name: "Asha", voted: "Ravi",
  vial_holder: "Kabir", stranger: "backpacker", needed: "a key", item_name: "a candle",
};

const words = (s: string) => s.split(/\s+/).filter((w) => /[\p{L}\p{N}]/u.test(w)).length;

export function checkContent(): Report {
  const errors: Issue[] = [];
  const warnings: Issue[] = [];
  const stats: Record<string, number> = {};
  const err = (where: string, rule: string, detail: string) => errors.push({ where, rule, detail });
  const warn = (where: string, rule: string, detail: string) => warnings.push({ where, rule, detail });
  const seenIds = new Set<string>();

  /** Fill `text` for every location; check placeholders, articles, length, words. */
  function checkText(where: string, kind: keyof typeof LIMITS | "story", text: string, locs: readonly LocationRow[], extra = {}) {
    let longest = 0;
    for (const loc of locs) {
      let out: string;
      try {
        out = fill(text, { ...locationVars(loc), ...extra });
      } catch (e) {
        if (e instanceof UnknownPlaceholderError) { err(where, "placeholder", `{${e.key}} has no value (${loc.id})`); return; }
        throw e;
      }
      if (DOUBLE_ARTICLE.test(out)) err(where, "grammar", `"${out.match(DOUBLE_ARTICLE)![0]}" in ${loc.id}: ${out}`);
      longest = Math.max(longest, words(out));
    }
    if (kind !== "story" && longest >= LIMITS[kind]) {
      warn(where, "length", `${kind} is ${longest} words; the Bible says under ${LIMITS[kind]}`);
    }
    if (GORE.test(text)) warn(where, "no-gore", `"${text.match(GORE)![0]}": ${text}`);
    if (kind === "option" && HINGLISH.test(text)) warn(where, "no-hinglish-in-options", text);
  }

  function missingLine(where: string, outcome: Outcome, line: string | undefined, side = "") {
    if (outcome !== "SAFE" && !line) warn(where, "narrator-line", `${outcome}${side} has no narrator line (fallback is used)`);
  }

  function checkPools(source: string, pools: ChapterPools, expected: number, locs: readonly LocationRow[]) {
    for (const ch of CHAPTERS) {
      const qs = pools[ch] as AnyQuestion[];
      if (qs.length !== expected) err(`${source} ch${ch}`, "pool-size", `${qs.length} questions, expected ${expected}`);
      stats[`questions`] = (stats.questions ?? 0) + qs.length;

      for (const q of qs) {
        const at = `${source} ${q.id}`;
        if (seenIds.has(q.id)) err(at, "unique-id", "duplicate question id");
        seenIds.add(q.id);
        if (q.options.length !== 4) err(at, "four-options", `${q.options.length} options`);
        checkText(at, "question", q.text, locs);
        q.options.forEach((o, i) => {
          const oat = `${at}${"ABCD"[i]}`;
          checkText(oat, "option", o.label, locs);
          for (const l of [(o as { line?: string }).line, (o as Ch4Option).quietLine, (o as Ch4Option).loudLine]) {
            if (l && l !== "STANDARD") checkText(oat, "line", l, locs);
          }
        });

        if (ch === 1 || ch === 3 || ch === 6 || ch === 7) {
          const opts = q.options as (Ch1Option | Ch3Option | TellOption)[];
          if (ch === 1 && opts.some((o) => o.outcome === "FATAL")) err(at, "no-fatal-ch1-2", "FATAL option in Chapter 1");
          if (!opts.some((o) => o.outcome === "SAFE")) warn(at, "safe-for-everyone", "no SAFE option");
          opts.forEach((o, i) => missingLine(`${at}${"ABCD"[i]}`, o.outcome, o.line));
        }

        if (ch === 2) {
          const opts = q.options as Ch2Option[];
          const items = new Set(opts.map((o) => o.item));
          if (items.size !== 4 || !ITEMS.every((it) => items.has(it))) err(at, "all-four-items", `items: ${[...items].join(", ")}`);
          if (opts.some((o) => (o.outcome as string) !== "SAFE")) err(at, "no-fatal-ch1-2", "Chapter 2 options must all be SAFE");
          opts.forEach((o, i) => {
            if (o.vial && o.item !== "MED") err(`${at}${"ABCD"[i]}`, "vial-in-med", "VIAL on a non-MED option");
            if (!o.itemName.trim()) err(`${at}${"ABCD"[i]}`, "item-name", "missing itemName");
          });
          const vials = opts.filter((o) => o.vial).length;
          stats[`${source}:vialQuestions`] = (stats[`${source}:vialQuestions`] ?? 0) + (vials ? 1 : 0);
        }

        if (ch === 3) {
          const q3 = q as Ch3Question;
          const sets = q3.options.some((o) => o.stranger);
          if (sets !== !!q3.strangerName) err(at, "stranger-name", sets ? "sets STRANGER but has no strangerName" : "strangerName without STRANGER options");
          if (sets && !q3.options.every((o) => o.stranger)) err(at, "stranger-all-options", "every option must set STRANGER when the question does");
          if (sets) stats[`${source}:strangerQuestions`] = (stats[`${source}:strangerQuestions`] ?? 0) + 1;
        }

        if (ch === 4) {
          const opts = q.options as Ch4Option[];
          if (!opts.some((o) => o.quiet === "SAFE" && o.loud === "SAFE")) {
            warn(at, "safe-for-everyone", "no option is SAFE for both QUIET and LOUD players");
          }
          opts.forEach((o, i) => {
            missingLine(`${at}${"ABCD"[i]}`, o.quiet, o.quietLine ?? o.line, " (QUIET)");
            missingLine(`${at}${"ABCD"[i]}`, o.loud, o.loudLine ?? o.line, " (LOUD)");
          });
        }

        if (ch === 5) {
          const q5 = q as Ch5Question;
          const uses = q5.options.filter((o) => o.kind === "use");
          if (uses.length !== 1) err(at, "one-use-option", `${uses.length} "Use what you took" options`);
          const plain = q5.options.filter((o) => o.kind !== "use") as Extract<(typeof q5.options)[number], { outcome: Outcome }>[];
          if (!plain.some((o) => o.outcome === "HIT")) err(at, "item-free-hit", "no HIT option that works without an item");
          q5.options.forEach((o, i) => { if (o.kind !== "use") missingLine(`${at}${"ABCD"[i]}`, o.outcome, o.line); });
          stats[`${source}:key:${q5.keyItem}`] = (stats[`${source}:key:${q5.keyItem}`] ?? 0) + 1;
        }
      }
    }
  }

  // ── Core pool and packs ──
  checkPools("core", CORE, 9, LOCATIONS);
  if (stats["core:vialQuestions"] !== 6) err("core ch2", "vial-count", `${stats["core:vialQuestions"]} VIAL questions, the Bible says 6`);
  if (stats["core:strangerQuestions"] !== 5) err("core ch3", "stranger-count", `${stats["core:strangerQuestions"]} STRANGER questions, the Bible says 5`);

  for (const loc of LOCATIONS) {
    if (!loc.pack) continue;
    checkPools(loc.id, loc.pack, 2, [loc]);
    const keys = loc.pack[5].map((q) => q.keyItem);
    if (new Set(keys).size !== keys.length) err(`${loc.id} ch5`, "pack-key-items", `two Chapter 5 questions share key item ${keys[0]}`);
  }

  // ── Locations ──
  const total = LOCATIONS.reduce((s, l) => s + l.weight, 0);
  if (total !== 1000) err("locations", "weights", `weights sum to ${total}, expected 1000`);
  if (LOCATIONS.length !== 11) err("locations", "count", `${LOCATIONS.length} locations, expected 11`);
  const secret = LOCATIONS.filter((l) => l.secret);
  if (secret.length !== 1 || secret[0].weight !== 20) err("locations", "secret", "expected exactly one secret location at 2%");
  for (const l of LOCATIONS) if (l.secret && !l.intro) err(l.id, "secret-intro", "secret location needs its own intro");
  stats.packs = LOCATIONS.filter((l) => l.pack).length;

  // ── Story text: every placeholder must resolve ──
  const story: [string, string][] = [
    ...STORY.OPENING.screens.map((s, i) => [`opening ${i + 1}`, s] as [string, string]),
    ["after login", STORY.OPENING.afterFirstLogin],
    ...CHAPTERS.map((c) => [`cold open ${c}`, STORY.CHAPTERS[c].coldOpen] as [string, string]),
    ["ch5 fail", STORY.CH5_FAIL_TEMPLATE],
    ...Object.entries(STORY.STRANGER_RETURN).map(([k, v]) => [`stranger ${k}`, v] as [string, string]),
    ["bite", STORY.BITE.scene], ...STORY.BITE.forcedTells.map((t) => ["forced tell", t] as [string, string]),
    ["council", STORY.COUNCIL.opening],
    ...Object.entries(STORY.END_SCREENS).map(([k, v]) => [`end ${k}`, v] as [string, string]),
    ...Object.entries(STORY.REVEAL).map(([k, v]) => [`reveal ${k}`, v] as [string, string]),
  ];
  for (const [where, text] of story) checkText(where, "story", text, LOCATIONS, ENGINE_VARS);

  stats.errors = errors.length;
  stats.warnings = warnings.length;
  return { errors, warnings, stats };
}
