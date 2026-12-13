// Plays N random squads through the real engine and reports the numbers the
// Bible promises. Usage: npm run game:simulate -- [squads] [seed] [skill]
// skill 0 = pure random clicking; 0.3 ≈ a player who sometimes sees the trap.
import { seededRng } from "../lib/game/engine/rng";
import { simulateSquad, DEFAULT_SIM } from "../lib/game/engine/simulate";
import { holdsVial } from "../lib/game/engine/state";
import { BITE } from "../lib/game/content/story";

const N = Number(process.argv[2] ?? 100_000);
const rng = seededRng(Number(process.argv[3] ?? 2027));
const opts = { ...DEFAULT_SIM, skill: Number(process.argv[4] ?? 0) };
const pct = (a: number, b: number) => (b ? `${((100 * a) / b).toFixed(1)}%` : "-");

const bySize: Record<number, { n: number; bite: number; allCh6: number; biteAllCh6: number; vial: number }> = {
  2: { n: 0, bite: 0, allCh6: 0, biteAllCh6: 0, vial: 0 },
  3: { n: 0, bite: 0, allCh6: 0, biteAllCh6: 0, vial: 0 },
  4: { n: 0, bite: 0, allCh6: 0, biteAllCh6: 0, vial: 0 },
};
const deathsByChapter = new Map<number | string, number>();
let players = 0, survivedRun = 0, heartsLeft = 0, hidden = 0, confessed = 0, cured = 0, liarWins = 0;
let liarCaught = 0, decoySquads = 0, noLiarVoteSquads = 0, eligibleSquads = 0, staysTotal = 0, ghsQs = 0, ghsSquads = 0;
const rates = new Map<number, number>();
const titles = new Map<string, number>();
const t0 = Date.now();

for (let i = 0; i < N; i++) {
  const size = 2 + (i % 3);
  const sq = simulateSquad(size, rng, opts);
  const r = sq.result;
  const s = bySize[size];
  s.n++;
  if (r.bitten) s.bite++;
  if (sq.allReachedCh6) { s.allCh6++; if (r.bitten) s.biteAllCh6++; }
  if (sq.members.some((m) => holdsVial(m.run) || (m.run.flags.vial && m.run.flags.tradedItem))) s.vial++;

  for (const m of sq.members) {
    players++;
    if (m.run.alive) { survivedRun++; heartsLeft += m.run.hearts; }
    else deathsByChapter.set(m.run.death!.questionId === "STRANGER" ? "7 (stranger)" : m.run.death!.chapter, (deathsByChapter.get(m.run.death!.questionId === "STRANGER" ? "7 (stranger)" : m.run.death!.chapter) ?? 0) + 1);
  }
  if (r.kind === "HIDDEN") { hidden++; if (r.liarWins) liarWins++; else liarCaught++; }
  if (r.kind === "CONFESSED") { confessed++; if (r.cured) cured++; }
  if (r.kind === "NO_BITE" && size >= 3) {
    noLiarVoteSquads++;
    if (sq.clues.some((c) => BITE.forcedTells.some((f) => c.startsWith(f.split("{")[0])))) decoySquads++;
  }
  if (r.stays.length) eligibleSquads++;
  staysTotal += r.stays.length;
  rates.set(r.survivalRate, (rates.get(r.survivalRate) ?? 0) + 1);
  titles.set(r.title, (titles.get(r.title) ?? 0) + 1);
  if (sq.location.id === "muj-ghs") { ghsSquads++; ghsQs += sq.questionIds.filter((id) => id.startsWith("GHS")).length / sq.questionIds.length; }
}

const out: string[] = [];
out.push(`Simulated ${N.toLocaleString()} squads (${players.toLocaleString()} players), skill ${opts.skill}, ${opts.timeoutRate * 100}% timeouts, ${opts.hideRate * 100}% of bitten hide — ${Date.now() - t0} ms`);
out.push("\nBITE RATE (Bible: ~51% duos / 66% trios / 76% fours if everyone reaches Chapter 6)");
for (const size of [2, 3, 4]) {
  const s = bySize[size];
  out.push(`  size ${size}: ${pct(s.bite, s.n)} of all squads · ${pct(s.biteAllCh6, s.allCh6)} when all reach Ch6 (${pct(s.allCh6, s.n)} of squads do)`);
}
out.push("\nVIAL (Bible: ~45–50% of full squads have someone carrying it)");
for (const size of [2, 3, 4]) out.push(`  size ${size}: ${pct(bySize[size].vial, bySize[size].n)}`);
out.push(`  confessed squads cured: ${pct(cured, confessed)}`);
out.push("\nPLAYERS");
out.push(`  alive after Chapter 7: ${pct(survivedRun, players)} · average hearts left: ${(heartsLeft / Math.max(1, survivedRun)).toFixed(2)}`);
for (const ch of [1, 2, 3, 4, 5, 6, 7, "7 (stranger)"]) out.push(`  died in Chapter ${ch}: ${pct(deathsByChapter.get(ch) ?? 0, players)}`);
out.push("\nCOUNCIL");
out.push(`  hidden-bite squads: ${pct(hidden, N)} · liar caught ${pct(liarCaught, hidden)} · liar wins ${pct(liarWins, hidden)}`);
out.push(`  confessed squads: ${pct(confessed, N)}`);
out.push(`  no-liar squads (3–4) shown a bite-style decoy card: ${pct(decoySquads, noLiarVoteSquads)} (target 35%)`);
out.push(`  squads with someone still in the draw: ${pct(eligibleSquads, N)} · avg members in draw: ${(staysTotal / N).toFixed(2)}`);
out.push("\nSURVIVAL RATE");
for (const [k, v] of [...rates].sort((a, b) => b[0] - a[0])) out.push(`  ${String(k).padStart(3)}%: ${pct(v, N)}`);
out.push("\nTITLES");
for (const [k, v] of [...titles].sort((a, b) => b[1] - a[1])) out.push(`  ${k}: ${pct(v, N)}`);
out.push(`\nLOCATIONS: secret GHS ${pct(ghsSquads, N)} of squads (target 2%) · GHS pack questions ${pct(ghsQs, ghsSquads)} (target 60%)`);
console.log(out.join("\n"));
