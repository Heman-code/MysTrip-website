// The 1 January draw, as pure functions (Bible "Draw eligibility" + "Prizes").
//
//   * Every revealed squad with at least one eligible MUJ member enters, with
//     1 entry + 1 per member whose Instagram share was verified (max +4).
//   * Eligible member = finished and still in the draw after the Council
//     (result.stays). Only a player's first 5 revealed squads count for them
//     (decision #4, G13): the cap removes the player, not the squad.
//   * Chits = eligible members who are MUJ students (registration number on
//     file); college ID is checked before a prize is confirmed.
//   * Squads are picked weighted by entries, without replacement. A player
//     who already won can't win again: a squad whose chits are all past
//     winners is skipped.
//
// The pick is reproducible: HMAC-SHA256(seed, "lts-draw:<rank>") picks a
// point on the line of entries, candidates sorted by squad id. The seed and
// the candidate list are stored with each pick, so anyone can re-run it
// (scripts/game-verify-draw.ts) and get the same squad.

import { isPrizeProfile } from "../profile";
import { RULES } from "../content/story";

export interface DrawSquad {
  id: string;
  name: string;
  revealedAt: number;
  /** Member ids still in the draw after the Council (SquadResult.stays). */
  stays: string[];
}

export interface DrawMember {
  memberId: string;
  squadId: string;
  userId: string;
  name: string;
  finished: boolean;
  shareVerified: boolean;
}

export interface DrawUser {
  userId: string;
  college: string | null;
  registrationNo: string | null;
}

export interface Chit { userId: string; name: string }

export interface SquadEntry {
  squadId: string;
  name: string;
  entries: number;
  shares: number;
  /** In the draw for this squad (before the MUJ check). */
  eligible: Chit[];
  /** Eligible members left out because of the 5-squad cap. */
  capped: Chit[];
  /** MUJ members among the eligible: the names on the chits. */
  chits: Chit[];
}

export interface Candidate { id: string; entries: number }

export function buildEntries(squads: DrawSquad[], members: DrawMember[], users: DrawUser[]): SquadEntry[] {
  const userById = new Map(users.map((u) => [u.userId, u]));
  const squadById = new Map(squads.map((s) => [s.id, s]));

  // Which of each player's revealed squads count: the first N by reveal time.
  const counted = new Set<string>(); // `${squadId}:${userId}`
  const byUser = new Map<string, DrawSquad[]>();
  for (const m of members) {
    const s = squadById.get(m.squadId);
    if (!s) continue;
    byUser.set(m.userId, [...(byUser.get(m.userId) ?? []), s]);
  }
  for (const [userId, list] of byUser) {
    list.sort((a, b) => a.revealedAt - b.revealedAt || a.id.localeCompare(b.id));
    for (const s of list.slice(0, RULES.drawSquadCapPerPlayer)) counted.add(`${s.id}:${userId}`);
  }

  return squads.map((s) => {
    const ms = members.filter((m) => m.squadId === s.id);
    const stays = new Set(s.stays);
    const inDraw = ms.filter((m) => m.finished && stays.has(m.memberId));
    const eligible = inDraw.filter((m) => counted.has(`${s.id}:${m.userId}`));
    const capped = inDraw.filter((m) => !counted.has(`${s.id}:${m.userId}`));
    const chit = (m: DrawMember): Chit => ({ userId: m.userId, name: m.name });
    const shares = Math.min(RULES.maxShareBonus, ms.filter((m) => m.shareVerified).length);
    return {
      squadId: s.id,
      name: s.name,
      shares,
      entries: 1 + shares,
      eligible: eligible.map(chit),
      capped: capped.map(chit),
      chits: eligible.filter((m) => {
        const u = userById.get(m.userId);
        return !!u && isPrizeProfile(u);
      }).map(chit),
    };
  });
}

/** Squads that can still be drawn: not drawn before, with at least one chit that hasn't won. Sorted by id. */
export function candidates(entries: SquadEntry[], drawn: Set<string>, winners: Set<string>): Candidate[] {
  return entries
    .filter((e) => !drawn.has(e.squadId) && e.chits.some((c) => !winners.has(c.userId)))
    .map((e) => ({ id: e.squadId, entries: e.entries }))
    .sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
}

/** 64 hex characters from the platform's secure random source. */
export function newSeed(): string {
  return [...crypto.getRandomValues(new Uint8Array(32))].map((b) => b.toString(16).padStart(2, "0")).join("");
}

/** A number in [0, 1) from the seed and the draw label: HMAC-SHA256, first 48 bits. */
export async function seededPoint(seed: string, label: string): Promise<number> {
  if (!/^[0-9a-f]{64}$/.test(seed)) throw new Error("seed must be 64 hex characters");
  const key = await crypto.subtle.importKey("raw", hexBytes(seed), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const mac = new Uint8Array(await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(label)));
  let n = 0;
  for (let i = 0; i < 6; i++) n = n * 256 + mac[i];
  return n / 2 ** 48;
}

/** Weighted pick (by entries). Candidates must already be sorted by id (see `candidates`). */
export async function pickSquad(pool: Candidate[], seed: string, label: string): Promise<string> {
  const total = pool.reduce((t, c) => t + c.entries, 0);
  if (total === 0) throw new Error("nobody to draw");
  let point = Math.floor((await seededPoint(seed, label)) * total);
  for (const c of pool) {
    if (point < c.entries) return c.id;
    point -= c.entries;
  }
  return pool[pool.length - 1].id;
}

export const drawLabel = (rank: number, attempt = 0) => (attempt ? `lts-draw:${rank}:redraw-${attempt}` : `lts-draw:${rank}`);

function hexBytes(hex: string): Uint8Array<ArrayBuffer> {
  const out = new Uint8Array(new ArrayBuffer(hex.length / 2));
  for (let i = 0; i < out.length; i++) out[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  return out;
}
