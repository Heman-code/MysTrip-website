// Campfire Council, squad result, survival rate, title, badges
// (Bible: "Campfire Council", "Survival rate", "Draw eligibility",
// "Endings and reveal"; DESIGN-DECISIONS.md G1, G7, G9, L5).

import { BADGES, COUNCIL, LIAR_WINS_TITLE, TITLES } from "../content/story";
import { fill } from "../content/fill";
import { chance, pick, sample, shuffle, type Rng } from "./rng";
import { forcedLiarTells, runVars, GameRuleError } from "./resolve";
import { holdsVial, isFinished, type RunState } from "./state";

export interface Member {
  id: string;
  run: RunState;
}

export type VoteTarget = string | "TRUST";
export type DuoChoice = "TRUST" | "LEAVE";
export type BadgeKey = keyof typeof BADGES;

const uniq = (xs: string[]) => [...new Set(xs)];

export const findLiar = (members: Member[]) => members.find((m) => m.run.bite === "HIDDEN");
export const findConfessed = (members: Member[]) => members.find((m) => m.run.bite === "CONFESSED");

/** Is there a vote (3–4), a duo question (2), or nothing (someone confessed)? */
export function councilMode(members: Member[]): "VOTE" | "DUO" | "NONE" {
  if (findConfessed(members)) return "NONE";
  return members.length === 2 ? "DUO" : "VOTE";
}

/**
 * Three anonymous clue cards, the same for every member (store the result).
 * Liar squads: 1–2 cards from the liar (forced tells + their own tells), the
 * rest from innocents. No-liar squads: innocents' tells, and 35% of the time
 * one bite-style decoy so the forced cards never prove a liar exists.
 * Gaps are filled with red herrings. Confessed squads get no cards.
 */
export function pickClues(members: Member[], rng: Rng): string[] {
  if (members.length === 0 || findConfessed(members)) return [];
  const vars = runVars(members[0].run);
  const liar = findLiar(members);
  const n = COUNCIL.cardsPerSquad;

  const ownCards = (m: Member) => [
    ...m.run.tells,
    ...(m.run.flags.scratched ? [pick(rng, COUNCIL.scratchedTells)] : []),
  ];
  const innocentPool = uniq(members.filter((m) => m !== liar).flatMap(ownCards));

  let cards: string[];
  if (liar) {
    const liarPool = uniq([...forcedLiarTells(liar.run), ...ownCards(liar)]);
    const fromLiar = sample(rng, liarPool, chance(rng, 0.5) ? 1 : 2);
    cards = [...fromLiar, ...sample(rng, innocentPool.filter((c) => !fromLiar.includes(c)), n - fromLiar.length)];
  } else {
    cards = sample(rng, innocentPool, n);
    if (chance(rng, COUNCIL.decoyBiteTellChance)) {
      const decoy = fill(pick(rng, [...COUNCIL.decoyBiteTells]), vars);
      cards = [decoy, ...cards.filter((c) => c !== decoy)].slice(0, n);
    }
  }
  const herrings = shuffle(rng, COUNCIL.redHerrings.filter((h) => !cards.includes(h)));
  while (cards.length < n && herrings.length) cards.push(herrings.pop()!);
  return shuffle(rng, cards.map((c) => fill(c, vars)));
}

/** Validates one vote: another member, or Trust everyone. */
export function assertValidVote(memberIds: string[], voterId: string, target: VoteTarget) {
  if (!memberIds.includes(voterId)) throw new GameRuleError("voter is not in the squad");
  if (target === voterId) throw new GameRuleError("you can't vote for yourself");
  if (target !== "TRUST" && !memberIds.includes(target)) throw new GameRuleError("vote target is not in the squad");
}

/**
 * Plurality vote. Missing votes count as Trust everyone. A tie for the top,
 * or Trust everyone on top, removes nobody.
 */
export function tallyVotes(memberIds: string[], votes: Record<string, VoteTarget>): string | null {
  const counts = new Map<VoteTarget, number>();
  for (const id of memberIds) {
    const t = votes[id] ?? "TRUST";
    counts.set(t, (counts.get(t) ?? 0) + 1);
  }
  const ranked = [...counts].sort((a, b) => b[1] - a[1]);
  const [top, second] = ranked;
  if (second && second[1] === top[1]) return null;
  return top[0] === "TRUST" ? null : top[0];
}

export interface SquadResult {
  kind: "NO_BITE" | "CONFESSED" | "HIDDEN";
  bitten: string | null;
  /** Confessed squads: was a vial found? */
  cured: boolean | null;
  vialHolders: string[];
  /** Picked a vial but traded it away in 7.4. */
  vialTraders: string[];
  removed: string | null;
  duoLeavers: string[];
  liarWins: boolean;
  /** Still in the draw (before the per-player cap and MUJ check). */
  stays: string[];
  survivors: string[];
  /** 0, 25, 33, 50, 67, 75 or 100. */
  survivalRate: number;
  title: string;
  badges: Record<string, BadgeKey[]>;
}

export interface SquadInput {
  members: Member[];
  /** Squads of 3–4. */
  votes?: Record<string, VoteTarget>;
  /** Duos: each member's answer about their partner. Missing = TRUST. */
  duo?: Record<string, DuoChoice>;
}

export function resolveSquad({ members, votes = {}, duo = {} }: SquadInput): SquadResult {
  const size = members.length;
  if (size < 2 || size > 4) throw new GameRuleError(`squad size ${size}`);
  const ids = members.map((m) => m.id);
  const liar = findLiar(members);
  const confessed = findConfessed(members);
  const vialHolders = members.filter((m) => holdsVial(m.run)).map((m) => m.id);
  const vialTraders = members.filter((m) => m.run.flags.vial && m.run.flags.tradedItem).map((m) => m.id);

  let stays: string[];
  let removed: string | null = null;
  let liarWins = false;
  let cured: boolean | null = null;
  const duoLeavers = ids.filter((id) => duo[id] === "LEAVE");

  if (confessed) {
    // No vote: the bag search. Any member's vial, alive or dead, cures (decision #7: self too).
    cured = vialHolders.length > 0;
    stays = cured ? ids : ids.filter((id) => id !== confessed.id);
  } else if (liar && !isFinished(liar.run)) {
    // Deadline case: the liar never finished, so never made it to the trucks.
    removed = liar.id;
    stays = ids.filter((id) => id !== liar.id);
  } else if (liar) {
    if (size === 2) {
      const partner = ids.find((id) => id !== liar.id)!;
      // The liar's own duo answer is a decoy and changes nothing.
      if (duo[partner] === "LEAVE") stays = [partner];
      else { stays = [liar.id]; liarWins = true; }
    } else {
      removed = tallyVotes(ids, votes);
      liarWins = removed !== liar.id;
      stays = liarWins ? [liar.id] : ids.filter((id) => id !== liar.id);
    }
  } else if (size === 2) {
    stays = duoLeavers.length ? [] : ids; // "You left an innocent friend."
  } else {
    removed = tallyVotes(ids, votes);
    stays = ids.filter((id) => id !== removed);
  }

  // Unfinished members (deadline) never stay (decision #3).
  const byId = new Map(members.map((m) => [m.id, m]));
  stays = stays.filter((id) => isFinished(byId.get(id)!.run));
  const survivors = stays.filter((id) => byId.get(id)!.run.alive);
  const survivalRate = Math.round((100 * survivors.length) / size);
  const title = liarWins ? LIAR_WINS_TITLE : TITLES[survivalRate];
  if (!title) throw new GameRuleError(`no title for ${survivalRate}%`);

  const badges: Record<string, BadgeKey[]> = {};
  for (const m of members) {
    const b: BadgeKey[] = [];
    if (m.run.bite === "CONFESSED") b.push("hero");
    if (holdsVial(m.run)) b.push("antidote");
    if (!m.run.alive && (m.id in votes || m.id in duo)) b.push("ghost");
    if (m.run.flags.stranger === "HELPED") b.push("strangersFriend");
    if (m.run.silentWalker) b.push("silentWalker");
    badges[m.id] = b;
  }

  return {
    kind: confessed ? "CONFESSED" : liar ? "HIDDEN" : "NO_BITE",
    bitten: (confessed ?? liar)?.id ?? null,
    cured, vialHolders, vialTraders, removed, duoLeavers, liarWins,
    stays, survivors, survivalRate, title, badges,
  };
}
