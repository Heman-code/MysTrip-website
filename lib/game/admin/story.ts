// Admin only: what happened in one squad, player by player, in plain words.
// Pure (no I/O) so it's unit-tested; lib/game/admin/service.ts feeds it rows.
// Shows secrets (who was bitten, who lied) even before the reveal: admin eyes only.

import type { SquadResult } from "../engine/council";
import { holdsVial, type RunState } from "../engine/state";
import { BADGES } from "../content/story";
import { getLocation } from "../content/locations";

export type StorySquadRow = {
  id: string; code: string; name: string; status: string; locationId: string;
  creatorId: string; result: SquadResult | null;
  createdAt: string | Date; lockedAt: string | Date | null; revealedAt: string | Date | null;
};

export type StoryMemberRow = {
  id: string; userId: string; displayName: string; fullName: string;
  state: RunState; finishedAt: string | Date | null; startedAt: string | Date | null;
  vote: string | null; duoChoice: string | null;
  shareHandle: string | null; shareVerified: boolean;
};

export type Tone = "good" | "bad" | "warn" | "plain";

export interface StoryMember {
  memberId: string;
  name: string;
  fullName: string;
  isCreator: boolean;
  /** "Chapter 4 of 7", "Finished", "Not started". */
  progress: string;
  hearts: number;
  alive: boolean;
  /** One line: how their night went. */
  fate: { text: string; tone: Tone };
  /** How they died (the narrator line), when they did. */
  death: string | null;
  bite: "CONFESSED" | "HIDDEN" | null;
  vial: boolean;
  /** "Voted for Riya", "Trusted everyone", "Stayed with Kabir", "Left Kabir". */
  vote: string | null;
  /** After the reveal: still in the prize draw? */
  inDraw: boolean | null;
  badges: string[];
  instagram: string | null;
}

export interface SquadStory {
  id: string; code: string; name: string; status: string; location: string;
  title: string | null; survivalRate: number | null;
  createdAt: string; lockedAt: string | null; revealedAt: string | null;
  /** Short lines for the squad as a whole: the bite, the Council, the ending. */
  headline: string[];
  members: StoryMember[];
}

const iso = (d: string | Date | null) => (d == null ? null : new Date(d).toISOString());

export function squadStory(squad: StorySquadRow, rows: StoryMemberRow[]): SquadStory {
  const r = squad.result;
  const byMember = new Map(rows.map((m) => [m.id, m]));
  const nameOf = (memberId: string | null | undefined) => (memberId && byMember.get(memberId)?.displayName) || "someone who left";
  const duo = rows.length === 2;
  const revealed = squad.status === "revealed" && r != null;

  const members: StoryMember[] = rows.map((m) => {
    const s = m.state;
    const finished = m.finishedAt != null;
    const progress = finished ? "Finished" : m.startedAt == null ? "Not started" : `Chapter ${Math.min(Number(s.chapter), 7)} of 7`;
    const death = s.death ? s.death.line : null;
    const isRemoved = revealed && r.removed === m.id;
    const left = revealed && r.duoLeavers.includes(m.id);
    const inDraw = revealed ? r.stays.includes(m.id) : null;

    let fate: StoryMember["fate"];
    if (s.bite === "HIDDEN") {
      fate = !revealed ? { text: "Bitten, and hiding it", tone: "warn" }
        : isRemoved || !r.liarWins ? { text: "Hid the bite and got caught", tone: "bad" }
        : { text: "Hid the bite and fooled the squad", tone: "warn" };
    } else if (s.bite === "CONFESSED") {
      fate = !revealed ? { text: "Bitten, and confessed", tone: "warn" }
        : r.cured ? { text: "Confessed the bite and was cured", tone: "good" }
        : { text: "Confessed the bite, no cure was found", tone: "bad" };
    } else if (s.pendingBite) {
      fate = { text: "Just bitten, choosing what to tell the squad", tone: "warn" };
    } else if (isRemoved) {
      fate = { text: "Innocent, but voted out by the squad", tone: "bad" };
    } else if (!s.alive) {
      fate = { text: `Died in Chapter ${s.death?.chapter ?? "?"}`, tone: "bad" };
    } else if (finished) {
      fate = { text: revealed && r.survivors.includes(m.id) ? "Made it to 2027" : "Survived the night", tone: "good" };
    } else {
      fate = { text: m.startedAt == null ? "Hasn't started yet" : "Still playing", tone: "plain" };
    }
    if (left) fate = { text: `${fate.text}; left their partner behind`, tone: fate.tone === "good" ? "warn" : fate.tone };

    let vote: string | null = null;
    if (duo && m.duoChoice) {
      const partner = rows.find((x) => x.id !== m.id);
      vote = m.duoChoice === "LEAVE" ? `Left ${partner?.displayName ?? "their partner"}` : `Stayed with ${partner?.displayName ?? "their partner"}`;
    } else if (m.vote) {
      vote = m.vote === "TRUST" ? "Trusted everyone" : `Voted for ${nameOf(m.vote)}`;
    }

    return {
      memberId: m.id,
      name: m.displayName,
      fullName: m.fullName,
      isCreator: m.userId === squad.creatorId,
      progress,
      hearts: s.hearts,
      alive: s.alive,
      fate,
      death,
      bite: s.bite,
      vial: holdsVial(s),
      vote,
      inDraw,
      badges: revealed ? (r.badges[m.id] ?? []).map((b) => BADGES[b]) : [],
      instagram: m.shareHandle ? `@${m.shareHandle.replace(/^@/, "")}${m.shareVerified ? " ✓" : " (unchecked)"}` : null,
    };
  });

  const headline: string[] = [];
  const bitten = rows.find((m) => m.state.bite != null || m.state.pendingBite);
  if (bitten) {
    const how = bitten.state.bite === "HIDDEN" ? "and hid it from the squad" : bitten.state.bite === "CONFESSED" ? "and confessed" : "";
    headline.push(`${bitten.displayName} was bitten ${how}`.trim() + ".");
  } else if (rows.some((m) => m.finishedAt != null)) {
    headline.push(rows.every((m) => m.finishedAt != null) ? "Nobody was bitten." : "No bite so far.");
  }
  if (revealed) {
    if (r.kind === "CONFESSED") headline.push(r.cured ? `A vial was found (${r.vialHolders.map(nameOf).join(", ")}): cured.` : "No vial in anyone's bag: no cure.");
    if (duo) {
      if (r.duoLeavers.length) headline.push(`${r.duoLeavers.map(nameOf).join(" and ")} chose to leave.`);
      else if (r.kind !== "CONFESSED") headline.push("They stayed together.");
    } else if (r.kind !== "CONFESSED") {
      headline.push(r.removed ? `The squad voted out ${nameOf(r.removed)}${r.kind === "HIDDEN" && r.removed !== r.bitten ? " (innocent)" : ""}.` : "The Council couldn't agree on anyone.");
    }
    if (r.kind === "HIDDEN") headline.push(r.liarWins ? `${nameOf(r.bitten)} got away with the lie: the only one left in the draw.` : `The liar, ${nameOf(r.bitten)}, was caught.`);
    headline.push(`${r.survivors.length} of ${rows.length} made it to 2027 (${r.survivalRate}%).`);
  } else if (squad.status === "council") {
    headline.push(`At the Campfire Council: ${rows.filter((m) => m.vote || m.duoChoice).length} of ${rows.length} have voted.`);
  }

  return {
    id: squad.id, code: squad.code, name: squad.name, status: squad.status,
    location: getLocation(squad.locationId)?.name ?? squad.locationId,
    title: r?.title ?? null, survivalRate: r?.survivalRate ?? null,
    createdAt: iso(squad.createdAt)!, lockedAt: iso(squad.lockedAt), revealedAt: iso(squad.revealedAt),
    headline, members,
  };
}
