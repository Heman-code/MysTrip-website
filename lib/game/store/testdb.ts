// Test helper: a fresh in-memory Postgres (PGlite) with the real game migration.
import fs from "node:fs";
import path from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { guarded, type GameSql } from "./sql";

const MIGRATIONS = ["0001_last_trip_standing.sql", "0002_lts_coupons.sql"].map((f) => path.join(process.cwd(), "lib/db/migrations", f));

export function pgliteSql(db: PGlite): GameSql {
  return {
    query: (text, params = []) => guarded(async () => (await db.query(text, params)).rows as never),
    batch: (statements) => guarded(async () => {
      await db.transaction(async (tx) => {
        for (const s of statements) await tx.query(s.text, s.params ?? []);
      });
    }),
  };
}

export async function freshGameDb(userCount: number): Promise<{ db: PGlite; sql: GameSql; users: string[] }> {
  const db = new PGlite();
  // Minimal stand-ins for the site's existing tables; the migrations add their own columns.
  await db.exec(`
    CREATE TABLE users (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), full_name varchar(255) NOT NULL, email varchar(255) NOT NULL UNIQUE,
      role varchar(20) DEFAULT 'user', college varchar(255));
    CREATE TABLE trips (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), slug varchar(100) NOT NULL UNIQUE, title varchar(255) NOT NULL);
    CREATE TYPE coupon_type AS ENUM ('welcome_new', 'welcome_returning');
    CREATE TABLE coupons (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), user_id uuid NOT NULL REFERENCES users(id),
      code varchar(30) NOT NULL UNIQUE, type coupon_type NOT NULL, discount_percent integer NOT NULL,
      max_discount_amount numeric(10,2) NOT NULL, is_used boolean DEFAULT false, used_at timestamp,
      used_on_registration_id uuid, created_at timestamp DEFAULT now());
  `);
  for (const m of MIGRATIONS) await db.exec(fs.readFileSync(m, "utf8"));
  const users: string[] = [];
  for (let i = 0; i < userCount; i++) {
    users.push((await db.query<{ id: string }>(`INSERT INTO users (full_name, email) VALUES ($1, $2) RETURNING id`, [`U${i}`, `u${i}@x.in`])).rows[0].id);
  }
  return { db, sql: pgliteSql(db), users };
}
