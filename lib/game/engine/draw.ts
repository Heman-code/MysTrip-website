// Draw entries and the weighted squad draw (Bible: "Play limits", "Prizes",
// "Draw eligibility"; decision log #2, #4; DESIGN-DECISIONS.md G13, G14).

import { RULES } from "../content/story";
import { weightedPick, type Rng } from "./rng";

export interface RevealedSquad {
  id: string;
  revealedAt: number;
  size: number;
  /** SquadResult.stays: members still in the draw after the game. */
  stays: string[];
  /** Members whose story share was ticked off by an admin. */
  verifiedSharers: string[];
}

/**
 * Decision #4: each player counts in the draw only for their first 5
 * revealed squads. Returns squad id → members that count. A squad keeps its
 * entry as long as any member still counts (G13).
 */
export function applyPlayerCap(squads: RevealedSquad[], cap: number = RULES.drawSquadCapPerPlayer): Map<string, string[]> {
  const used = new Map<string, number>();
  const out = new Map<string, string[]>();
  const ordered = [...squads].sort((a, b) => a.revealedAt - b.revealedAt || a.id.localeCompare(b.id));
  for (const sq of ordered) {
    const counted = sq.stays.filter((p) => {
      const n = used.get(p) ?? 0;
      if (n >= cap) return false;
      used.set(p, n + 1);
      return true;
    });
    out.set(sq.id, counted);
  }
  return out;
}

/** 1 entry + 1 per member with a verified story share, at most +4. */
export function entriesFor(sq: RevealedSquad): number {
  const sharers = new Set(sq.verifiedSharers).size;
  return 1 + Math.min(sharers, RULES.maxShareBonus, sq.size);
}

export interface DrawPoolEntry { id: string; entries: number }

/** Squads that can be drawn: at least one counted member. */
export function drawPool(squads: RevealedSquad[]): DrawPoolEntry[] {
  const counted = applyPlayerCap(squads);
  return squads
    .filter((sq) => (counted.get(sq.id) ?? []).length > 0)
    .map((sq) => ({ id: sq.id, entries: entriesFor(sq) }));
}

/** Pick `k` distinct squads, weighted by entries, in prize order. */
export function drawSquads(pool: DrawPoolEntry[], k: number, rng: Rng): string[] {
  const left = [...pool];
  const picked: string[] = [];
  while (picked.length < k && left.length) {
    const p = weightedPick(rng, left, (e) => e.entries);
    picked.push(p.id);
    left.splice(left.indexOf(p), 1);
  }
  return picked;
}

/** Names for the live chits: counted members who haven't already won a prize. */
export function chitCandidates(counted: string[], alreadyWon: ReadonlySet<string>): string[] {
  return counted.filter((p) => !alreadyWon.has(p));
}
