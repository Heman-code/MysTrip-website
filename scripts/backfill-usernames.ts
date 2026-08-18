// One-off backfill: assigns a unique username to every existing user row
// created before the username column existed. Run once after pushing the
// schema change: `npx tsx scripts/backfill-usernames.ts`

import { config } from "dotenv";
config({ path: ".env.local" });

async function main() {
  // Imported after env is loaded — lib/db reads DATABASE_URL at import time.
  const { eq, isNull } = await import("drizzle-orm");
  const { db } = await import("@/lib/db");
  const { users } = await import("@/lib/db/schema");
  const { generateUniqueUsername } = await import("@/lib/username");

  const rows = await db
    .select({ id: users.id, fullName: users.fullName })
    .from(users)
    .where(isNull(users.username));

  console.log(`Found ${rows.length} user(s) without a username.`);

  for (const row of rows) {
    const username = await generateUniqueUsername(row.fullName);
    await db.update(users).set({ username }).where(eq(users.id, row.id));
    console.log(`  ${row.id} -> ${username}`);
  }
}

main()
  .then(() => {
    console.log("Done.");
    process.exit(0);
  })
  .catch((err) => {
    console.error(err);
    process.exit(1);
  });
