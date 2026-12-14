// Local dev server pointed at the Neon `game-test` branch instead of production,
// so local testing never writes to the live database. Usage: node scripts/dev-testdb.mjs
import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

const env = Object.fromEntries(
  fs.readFileSync(".env.local", "utf8").split("\n")
    .map((l) => l.match(/^([A-Z0-9_]+)=(.*)$/)).filter(Boolean).map((m) => [m[1], m[2].replace(/^"(.*)"$/, "$1")]),
);
if (!env.GAME_DB_URL) { console.error("GAME_DB_URL missing in .env.local"); process.exit(1); }
if (new URL(env.GAME_DB_URL).host === new URL(env.DATABASE_URL).host) { console.error("GAME_DB_URL is production; refusing."); process.exit(1); }

const child = spawn(process.execPath, [path.resolve("node_modules/next/dist/bin/next"), "dev", "-p", process.env.PORT ?? "3000"], {
  stdio: "inherit",
  env: {
    ...process.env,
    DATABASE_URL: env.GAME_DB_URL,
    NODE_OPTIONS: "--require ./scripts/dns-neon-preload.cjs",
    // Test copy only: the game is playable now, before the 20 Dec launch.
    LTS_STARTS_AT: new Date(Date.now() - 3600e3).toISOString(),
    // Test copy only: the admin draw treats the contest as closed, so the real
    // draw steps can be practised here. (The game itself ignores this.)
    LTS_CLOSES_AT: new Date(Date.now() - 60e3).toISOString(),
  },
});
child.on("exit", (code) => process.exit(code ?? 0));
for (const sig of ["SIGINT", "SIGTERM"]) process.on(sig, () => child.kill(sig));
