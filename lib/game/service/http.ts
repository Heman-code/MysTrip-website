// Shared plumbing for the /api/play/* routes. SERVER ONLY.
// Every game route goes through `gameRoute`: session → same-site check →
// rate limit → small JSON body → service call → safe error → no-store.

import { NextResponse, type NextRequest } from "next/server";
import { eq } from "drizzle-orm";
import { Ratelimit } from "@upstash/ratelimit";
import { Redis } from "@upstash/redis";
import { readSession } from "@/lib/auth/fast-session";
import { db } from "@/lib/db";
import { users } from "@/lib/db/schema";
import { isProfileComplete } from "@/lib/game/profile";
import { cryptoRng } from "@/lib/game/engine/rng";
import { GameStore } from "@/lib/game/store/repo";
import { neonGameSql, GameDbError } from "@/lib/game/store/sql";
import { GameService, DEFAULT_CONFIG, type Player } from "./service";
import { GameError } from "./errors";

const NO_STORE = { "Cache-Control": "private, no-store" };
const MAX_BODY = 2048;

export type Limit = "lobby" | "play" | "read";

/**
 * Kill switch: set the Worker secret GAME_ENABLED to "false" to pause every
 * game request (no rebuild; `wrangler secret put` takes effect in seconds).
 * Players see "paused, your game is saved" and carry on when it's switched back.
 * Admin pages keep working.
 */
export function gamePaused(): boolean {
  return process.env.GAME_ENABLED === "false";
}

/** True when the request's Origin is this site (or absent, as on same-origin GETs). */
export function sameSite(req: NextRequest, required = false): boolean {
  const origin = req.headers.get("origin");
  if (!origin) return !required;
  try {
    return new URL(origin).host === req.headers.get("host");
  } catch {
    return false; // "null" (sandboxed frames, some redirects) or junk
  }
}

let limiters: Record<Limit, Ratelimit> | null = null;
function limiter(kind: Limit): Ratelimit {
  limiters ??= (() => {
    const redis = new Redis({ url: process.env.UPSTASH_REDIS_REST_URL!, token: process.env.UPSTASH_REDIS_REST_TOKEN! });
    // Fixed windows: one Redis command per request (keeps us well inside Upstash's free tier).
    const make = (n: number, w: `${number} ${"s" | "m"}`, prefix: string) =>
      new Ratelimit({ redis, limiter: Ratelimit.fixedWindow(n, w), prefix, ephemeralCache: new Map() });
    return {
      lobby: make(20, "10 m", "rl:lts:lobby"), // create / join / lock / leave
      play: make(90, "1 m", "rl:lts:play"),    // turns and answers: a game is ~20 requests
      read: make(60, "1 m", "rl:lts:read"),    // squad, council, reveal polling
    };
  })();
  return limiters[kind];
}

export function gameService(): Promise<GameService> {
  return neonGameSql(process.env.DATABASE_URL!).then((sql) => {
    // LTS_STARTS_AT lets a preview deployment open the game early for testing. Never set in production.
    const early = process.env.LTS_STARTS_AT ? Date.parse(process.env.LTS_STARTS_AT) : NaN;
    const config = Number.isFinite(early) ? { ...DEFAULT_CONFIG, startsAt: early } : DEFAULT_CONFIG;
    return new GameService(new GameStore(sql), cryptoRng(), Date.now, config);
  });
}

export interface Ctx {
  userId: string;
  body: Record<string, unknown>;
  svc: GameService;
  /** Display name + profile check, loaded only when a route needs it. */
  player(): Promise<Player>;
}

function json(data: unknown, status = 200) {
  return NextResponse.json(data, { status, headers: NO_STORE });
}

export function gameRoute(limit: Limit, handler: (ctx: Ctx) => Promise<unknown>) {
  return async (req: NextRequest): Promise<NextResponse> => {
    if (gamePaused()) {
      return NextResponse.json(
        { error: "The game is paused for a few minutes. Your progress is saved.", code: "paused" },
        { status: 503, headers: { ...NO_STORE, "Retry-After": "30" } },
      );
    }
    const session = await readSession(req.cookies);
    const userId = session?.id;
    if (!userId) return json({ error: "Please log in to play.", code: "unauthorized" }, 401);

    // Same-site only. (Session cookies are SameSite=Lax too; this is the second lock.)
    if (req.method !== "GET" && !sameSite(req)) return json({ error: "Forbidden.", code: "forbidden" }, 403);

    // Lobby actions (create / join / lock) wait for the rate limit first. Play and
    // read requests check it at the same time as the game work, to save a round trip:
    // their writes are idempotent, so an over-limit request is merely refused late.
    const limited = limiter(limit).limit(userId).then((r) => !r.success, () => false);
    if (limit === "lobby" && (await limited)) return json({ error: "Slow down a little and try again.", code: "rate_limited" }, 429);

    let body: Record<string, unknown> = {};
    if (req.method !== "GET") {
      const text = await req.text();
      if (text.length > MAX_BODY) return json({ error: "Request too large.", code: "bad_request" }, 413);
      if (text) {
        try {
          const parsed = JSON.parse(text);
          if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) body = parsed;
          else return json({ error: "Bad request.", code: "bad_request" }, 400);
        } catch {
          return json({ error: "Bad request.", code: "bad_request" }, 400);
        }
      }
    }

    try {
      const svc = await gameService();
      const player = async (): Promise<Player> => {
        const [u] = await db
          .select({ fullName: users.fullName, whatsapp: users.whatsapp })
          .from(users).where(eq(users.id, userId)).limit(1);
        if (!u) throw new GameError("profile_required", "Complete your player profile first.");
        return { userId, displayName: u.fullName.slice(0, 60), profileComplete: isProfileComplete(u) };
      };
      const [data, over] = await Promise.all([handler({ userId, body, svc, player }), limited]);
      if (over) return json({ error: "Slow down a little and try again.", code: "rate_limited" }, 429);
      return json(data ?? { ok: true });
    } catch (err) {
      if (err instanceof GameError) return json({ error: err.message, code: err.code }, err.status);
      if (err instanceof GameDbError) {
        console.error("[lts] db guard", err.code);
        return json({ error: "Something changed at the same moment. Try again.", code: "conflict" }, 409);
      }
      console.error("[lts] error", err instanceof Error ? err.message : "unknown");
      return json({ error: "Something went wrong. Try again in a moment.", code: "server_error" }, 503);
    }
  };
}
