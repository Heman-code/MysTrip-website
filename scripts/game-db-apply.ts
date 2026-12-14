// Applies lib/db/migrations/0001_last_trip_standing.sql to the database in GAME_DB_URL.
//
//   GAME_DB_URL=<branch url> npx tsx scripts/game-db-apply.ts            # a Neon branch
//   GAME_DB_URL=<prod url>   npx tsx scripts/game-db-apply.ts --production --i-made-a-backup
//
// Refuses production unless both flags are given, refuses to run twice, and
// never prints the connection string.
import fs from "node:fs";
import path from "node:path";
import dotenv from "dotenv";
import { Pool, neonConfig } from "@neondatabase/serverless";

dotenv.config({ path: ".env.local" });
neonConfig.webSocketConstructor = WebSocket;

const target = process.env.GAME_DB_URL;
if (!target) throw new Error("Set GAME_DB_URL to the database to migrate.");
const host = (u: string | undefined) => (u ? new URL(u).host : "");
const isProduction = host(target) === host(process.env.DATABASE_URL);
const args = new Set(process.argv.slice(2));
if (isProduction && !(args.has("--production") && args.has("--i-made-a-backup"))) {
  throw new Error("GAME_DB_URL is the production database. Make a Neon backup branch first, then pass --production --i-made-a-backup.");
}

const file = path.join(process.cwd(), "lib/db/migrations/0001_last_trip_standing.sql");
async function main() {
const pool = new Pool({ connectionString: target });
try {
  const { rows } = await pool.query(`SELECT to_regclass('public.game_squads') IS NOT NULL AS applied`);
  if (rows[0].applied) {
    console.log("Already applied: game_squads exists. Nothing done.");
  } else {
    await pool.query(fs.readFileSync(file, "utf8")); // the file has its own BEGIN/COMMIT
    const check = await pool.query(
      `SELECT (SELECT count(*) FROM information_schema.tables WHERE table_name IN ('game_squads','game_members','game_draws'))::int AS tables,
              (SELECT count(*) FROM pg_proc WHERE proname LIKE 'game_%')::int AS functions,
              (SELECT count(*) FROM pg_trigger WHERE tgname LIKE 'game_%')::int AS triggers`);
    console.log(`Applied to ${isProduction ? "PRODUCTION" : "branch"} ${host(target)}:`, check.rows[0], "(expect 3 tables, 8 functions, 4 triggers)");
  }
} finally {
  await pool.end();
}
}

main().catch((err) => { console.error(err instanceof Error ? err.message : err); process.exit(1); });
