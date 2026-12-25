// Applies a migration (Last Trip Standing 0001/0002, Himalayan trek 0003) to the database in GAME_DB_URL.
//
//   GAME_DB_URL=<branch url> npx tsx scripts/game-db-apply.ts [0001|0002|0003]            # a Neon branch
//   GAME_DB_URL=<prod url>   npx tsx scripts/game-db-apply.ts 0002 --production --i-made-a-backup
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

const which = args.has("0003") ? "0003" : args.has("0002") ? "0002" : "0001";
const MIGRATIONS = {
  "0001": {
    file: "0001_last_trip_standing.sql",
    applied: `SELECT to_regclass('public.game_squads') IS NOT NULL AS applied`,
  },
  "0002": {
    file: "0002_lts_coupons.sql",
    applied: `SELECT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'coupons' AND column_name = 'source') AS applied`,
    check: `SELECT (SELECT count(*) FROM information_schema.columns WHERE table_name = 'coupons' AND column_name IN ('trip_id','source'))::int AS columns,
                   (SELECT count(*) FROM pg_enum e JOIN pg_type t ON t.oid = e.enumtypid WHERE t.typname = 'coupon_type' AND e.enumlabel LIKE 'game_%')::int AS coupon_types,
                   (SELECT count(*) FROM pg_indexes WHERE indexname = 'coupons_user_source_idx')::int AS indexes`,
    expect: "(expect 2 columns, 2 coupon types, 1 index)",
  },
  "0003": {
    file: "0003_himalayan_trek.sql",
    applied: `SELECT to_regclass('public.trek_registrations') IS NOT NULL AS applied`,
    check: `SELECT (SELECT count(*) FROM information_schema.tables WHERE table_name IN ('trek_registrations','trek_payments'))::int AS tables,
                   (SELECT count(*) FROM pg_indexes WHERE indexname LIKE 'trek_%_idx')::int AS indexes`,
    expect: "(expect 2 tables, 6 indexes)",
  },
} as const;
const file = path.join(process.cwd(), "lib/db/migrations", MIGRATIONS[which].file);
async function main() {
const pool = new Pool({ connectionString: target });
try {
  const { rows } = await pool.query(MIGRATIONS[which].applied);
  if (rows[0].applied) {
    console.log(`Already applied: ${MIGRATIONS[which].file}. Nothing done.`);
  } else if (which !== "0001") {
    await pool.query(fs.readFileSync(file, "utf8"));
    const m = MIGRATIONS[which];
    const check = await pool.query(m.check);
    console.log(`Applied ${which} to ${isProduction ? "PRODUCTION" : "branch"} ${host(target)}:`, check.rows[0], m.expect);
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
