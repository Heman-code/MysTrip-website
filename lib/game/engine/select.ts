// Question selection (Bible: "Question selection", "Location packs").

import type { AnyQuestion, ChapterNo } from "../content/types";
import type { LocationRow } from "../content/locations";
import { CORE } from "../content/questions-core";
import { RULES } from "../content/story";
import { LOCATIONS } from "../content/locations";
import { chance, pick, weightedPick, type Rng } from "./rng";

/** The squad creator's random location: 10 × 9.8% + the secret one at 2%. */
export function drawLocation(rng: Rng): LocationRow {
  return weightedPick(rng, LOCATIONS, (l) => l.weight);
}

/**
 * One question for `chapter`: the location's pack 60% of the time (when it
 * has one), otherwise the core pool. Never a question in `seen` (the player's
 * previous game) unless every candidate has been seen.
 */
export function selectQuestion(
  chapter: ChapterNo,
  location: LocationRow,
  rng: Rng,
  seen: ReadonlySet<string> = new Set(),
): AnyQuestion {
  const core = CORE[chapter] as AnyQuestion[];
  const pack = (location.pack?.[chapter] ?? []) as AnyQuestion[];
  const fresh = (qs: AnyQuestion[]) => qs.filter((q) => !seen.has(q.id));

  const first = pack.length && chance(rng, RULES.packChance) ? pack : core;
  const second = first === pack ? core : pack;
  const pool = [fresh(first), fresh(second), first].find((p) => p.length > 0)!;
  return pick(rng, pool);
}

/** Look a stored question id back up (ids are unique across all pools). */
export function findQuestion(chapter: ChapterNo, id: string, location: LocationRow): AnyQuestion | undefined {
  const pools = [CORE[chapter], location.pack?.[chapter] ?? []] as AnyQuestion[][];
  return pools.flat().find((q) => q.id === id);
}
