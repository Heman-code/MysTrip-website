// Throwaway players on the Neon `game-test` branch, for trying the game in a
// browser. Never touches production (refuses unless GAME_DB_URL is a branch).
//
//   npx tsx scripts/game-test-players.ts make 3 /path/out.json   → users with complete MUJ profiles + session tokens
//   … make 6 /path/out.json --admin                              → the first one is a super admin (test branch only)
//   npx tsx scripts/game-test-players.ts clean                    → deletes every @play-test.invalid user and their squads
//
// A token goes in the `authjs.session-token` cookie on http://localhost:3000.
import fs from "node:fs";
import dotenv from "dotenv";

dotenv.config({ path: ".env.local", quiet: true });

async function main() {
  const db = process.env.GAME_DB_URL;
  if (!db || new URL(db).host === new URL(process.env.DATABASE_URL!).host) throw new Error("GAME_DB_URL must be a test branch.");
  const { neon } = await import("@neondatabase/serverless");
  const { encode } = await import("@auth/core/jwt");
  const sql = neon(db);
  const [cmd, n, out] = process.argv.slice(2);

  if (cmd === "clean") {
    const ids = (await sql.query("select id from users where email like '%@play-test.invalid'")).map((r) => r.id);
    if (ids.length) {
      await sql.query("delete from game_draws where winner_user_id = any($1) or squad_id in (select id from game_squads where creator_id = any($1))", [ids]);
      await sql.query("delete from game_squads where creator_id = any($1)", [ids]);
      await sql.query("delete from game_members where user_id = any($1)", [ids]);
      // Only cancelled test bookings (from checkout tests); seats were already given back.
      await sql.query("delete from registrations where user_id = any($1) and booking_status = 'canceled'", [ids]);
      await sql.query("delete from coupons where user_id = any($1)", [ids]);
      await sql.query("delete from users where id = any($1)", [ids]);
    }
    console.log(`deleted ${ids.length} test players`);
    return;
  }
  if (cmd !== "make" || !out) throw new Error("usage: make <n> <out.json> | clean");

  const tag = crypto.randomUUID().slice(0, 4);
  const role = (i: number) => (i === 0 && process.argv.includes("--admin") ? "super_admin" : "user");
  const names = ["Aarav Mehta", "Diya Sharma", "Kabir Singh", "Meera Iyer", "Rohan Das", "Sana Khan", "Ishaan Rao", "Tara Nair"];
  const players = [];
  for (let i = 0; i < Number(n); i++) {
    const email = `p${i}-${tag}@play-test.invalid`;
    const wa = `+919${String(Math.floor(100000000 + Math.random() * 899999999))}`;
    const [u] = await sql.query(
      `insert into users (full_name, email, whatsapp, college, study_year, branch, registration_no, role)
       values ($1, $2, $3, 'Manipal University Jaipur', 2, 'CSE', $4, $5) returning id`,
      [names[i % names.length], email, wa, `TEST${tag.toUpperCase()}${1000 + i}`, role(i)]);
    const token = await encode({
      token: { sub: u.id, id: u.id, name: names[i % names.length], email, role: role(i), college: "Manipal University Jaipur" },
      secret: process.env.AUTH_SECRET!, salt: "authjs.session-token", maxAge: 6 * 3600,
    });
    players.push({ id: u.id, name: names[i % names.length], token });
  }
  fs.writeFileSync(out, JSON.stringify(players), { mode: 0o600 });
  console.log(`made ${players.length} test players → ${out}`);
}

main().catch((e) => { console.error(e instanceof Error ? e.message : e); process.exit(1); });
