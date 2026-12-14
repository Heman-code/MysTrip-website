// Test helper: a fresh in-memory Postgres (PGlite) with the real game migration.
import fs from "node:fs";
import path from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { guarded, type GameSql } from "./sql";

const MIGRATION = path.join(process.cwd(), "lib/db/migrations/0001_last_trip_standing.sql");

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
  // Minimal stand-in for the existing users table; the migration adds its own columns.
  await db.exec(`CREATE TABLE users (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), full_name varchar(255) NOT NULL, email varchar(255) NOT NULL UNIQUE)`);
  await db.exec(fs.readFileSync(MIGRATION, "utf8"));
  const users: string[] = [];
  for (let i = 0; i < userCount; i++) {
    users.push((await db.query<{ id: string }>(`INSERT INTO users (full_name, email) VALUES ($1, $2) RETURNING id`, [`U${i}`, `u${i}@x.in`])).rows[0].id);
  }
  return { db, sql: pgliteSql(db), users };
}
