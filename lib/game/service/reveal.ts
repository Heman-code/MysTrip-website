// Turns a stored SquadResult into the lines and fates the reveal screen shows.
// Pure. Uses display names only; never user ids.

import { BADGES, BITE, COUNCIL, REVEAL } from "../content/story";
import { fill } from "../content/fill";
import type { SquadResult } from "../engine/council";
import type { RunState } from "../engine/state";

export interface RevealMember {
  memberId: string;
  name: string;
  run: RunState;
}

export interface Fate {
  memberId: string;
  name: string;
  finished: boolean;
  alive: boolean;
  hearts: number;
  diedInChapter: number | null;
  line: string;
  badges: string[];
  stays: boolean;
}

export interface RevealView {
  lines: string[];
  fates: Fate[];
  title: string;
  survivalRate: number;
  closing: string;
}

export function buildReveal(result: SquadResult, members: RevealMember[]): RevealView {
  const byId = new Map(members.map((m) => [m.memberId, m]));
  const name = (id: string | null | undefined) => (id && byId.get(id)?.name) || "nobody";
  const lines: string[] = [REVEAL.start];
  const bitten = result.bitten ? byId.get(result.bitten) : undefined;

  if (result.kind === "NO_BITE") {
    lines.push(REVEAL.noBite);
    if (result.removed) lines.push(fill(REVEAL.noBiteVotedOut, { name: name(result.removed) }), COUNCIL.paranoiaLine);
    else if (result.duoLeavers.length) lines.push(COUNCIL.duoLeftInnocent);
    else lines.push(REVEAL.noBiteTrusted);
  } else if (result.kind === "CONFESSED") {
    lines.push(REVEAL.bite, fill(REVEAL.confessed, { name: name(result.bitten) }));
    lines.push(result.cured
      ? fill(REVEAL.confessedCured, { name: name(result.bitten), vial_holder: name(result.vialHolders[0]) })
      : fill(REVEAL.confessedUncured, { name: name(result.bitten) }));
  } else {
    lines.push(REVEAL.bite, fill(REVEAL.hidden, { name: name(result.bitten) }));
    if (members.length > 2) lines.push(fill(REVEAL.hiddenVote, { voted: name(result.removed) }));
    lines.push(fill(result.liarWins ? REVEAL.hiddenWrong : REVEAL.hiddenRight, { name: name(result.bitten) }));
    if (bitten && !bitten.run.alive) lines.push(BITE.liarDiedLine);
    if (result.bitten && result.vialHolders.includes(result.bitten)) lines.push(fill(REVEAL.vialPsSelf, { name: name(result.bitten) }));
    else if (result.vialHolders.length) lines.push(fill(REVEAL.vialPs, { vial_holder: name(result.vialHolders[0]) }));
    else if (result.vialTraders.length) lines.push(fill(REVEAL.vialPsTraded, { vial_holder: name(result.vialTraders[0]) }));
  }

  const fates: Fate[] = members.map((m) => {
    const r = m.run;
    const finished = r.chapter === 8;
    const died = !r.alive && r.death;
    return {
      memberId: m.memberId,
      name: m.name,
      finished,
      alive: r.alive,
      hearts: r.hearts,
      diedInChapter: died ? r.death!.chapter : null,
      line: !finished
        ? `${m.name}: never made it to the Campfire.`
        : died
          ? fill(REVEAL.fateDied, { name: m.name, n: r.death!.chapter, death_line: r.death!.line })
          : fill(REVEAL.fateSurvived, { name: m.name, hearts: r.hearts }),
      badges: (result.badges[m.memberId] ?? []).map((b) => BADGES[b]),
      stays: result.stays.includes(m.memberId),
    };
  });

  return { lines, fates, title: result.title, survivalRate: result.survivalRate, closing: REVEAL.closing };
}
