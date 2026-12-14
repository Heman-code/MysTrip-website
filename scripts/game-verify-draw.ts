// Re-runs every recorded Last Trip Standing draw from its stored seed and
// candidate list and checks it picks the same squad. Read-only.
//
//   npm run game:verify-draw                  # the database in GAME_DB_URL, else DATABASE_URL
//   npm run game:verify-draw -- draws.json    # an exported copy: [{ rank, squadId, seed, pool, redraws }]
//
// Never prints a connection string.
import fs from "node:fs";
import dotenv from "dotenv";
import { drawLabel, pickSquad, type Candidate } from "../lib/game/admin/draw";

dotenv.config({ path: ".env.local" });

interface Recorded { rank: number; squadId: string; seed: string; pool: Candidate[]; redraws: number }

async function fromDb(): Promise<Recorded[]> {
  const { neon } = await import("@neondatabase/serverless");
  const url = process.env.GAME_DB_URL ?? process.env.DATABASE_URL;
  if (!url) throw new Error("Set GAME_DB_URL or DATABASE_URL.");
  const sql = neon(url);
  const rows = (await sql.query(`SELECT prize_rank AS rank, squad_id AS "squadId", seed, pool, notes FROM game_draws ORDER BY prize_rank`)) as
    { rank: number; squadId: string; seed: string; pool: Candidate[]; notes: string | null }[];
  return rows.map((r) => ({ ...r, redraws: r.notes ? (JSON.parse(r.notes).previous?.length ?? 0) : 0 }));
}

async function main() {
  const file = process.argv[2];
  const draws: Recorded[] = file ? JSON.parse(fs.readFileSync(file, "utf8")) : await fromDb();
  if (draws.length === 0) { console.log("No draws recorded yet."); return; }
  let ok = true;
  for (const d of draws) {
    const label = drawLabel(d.rank, d.redraws);
    const picked = await pickSquad(d.pool, d.seed, label);
    const total = d.pool.reduce((t, c) => t + c.entries, 0);
    const same = picked === d.squadId;
    ok &&= same;
    console.log(`Prize ${d.rank}: ${same ? "OK" : "MISMATCH"}  ${d.pool.length} squads / ${total} entries, label "${label}", picked ${picked}`);
  }
  if (!ok) process.exit(1);
}

main().catch((e) => { console.error(e instanceof Error ? e.message : e); process.exit(1); });
