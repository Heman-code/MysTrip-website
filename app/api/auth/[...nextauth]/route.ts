import type { NextRequest } from "next/server";
import { handlers } from "@/auth";
import { hasSessionCookie, readSession } from "@/lib/auth/fast-session";

const NO_CACHE = { "Cache-Control": "private, no-cache, no-store", Expires: "0", Pragma: "no-cache" };
const MAX_AGE_S = 30 * 24 * 60 * 60; // NextAuth's default session maxAge
const REFRESH_AFTER_MS = 24 * 60 * 60 * 1000; // NextAuth's default updateAge

/**
 * GET /api/auth/session is the busiest request on the site (every page load
 * asks it). NextAuth decrypts and re-encrypts the cookie each time; here we
 * answer from the cached decryption and only let NextAuth handle it (and
 * re-issue the cookie) when the token is over a day old, or anything is off.
 * Every other auth URL goes straight to NextAuth.
 */
export async function GET(req: NextRequest) {
  if (req.nextUrl.pathname === "/api/auth/session") {
    if (!hasSessionCookie(req.cookies)) return Response.json(null, { headers: NO_CACHE });
    const s = await readSession(req.cookies);
    const iat = typeof s?.token.iat === "number" ? s.token.iat * 1000 : 0;
    if (s && Date.now() - iat < REFRESH_AFTER_MS) {
      const t = s.token;
      // The same shape NextAuth's session action + our session callback return.
      const session = {
        user: { name: t.name, email: t.email, image: t.picture, id: s.id, college: t.college, role: s.role },
        expires: new Date(Date.now() + MAX_AGE_S * 1000).toISOString(),
      };
      return Response.json(session, { headers: NO_CACHE });
    }
  }
  return handlers.GET(req);
}

export const { POST } = handlers;
