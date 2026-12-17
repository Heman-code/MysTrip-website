import { readSession } from "@/lib/auth/fast-session";
import { NextResponse, type NextRequest } from "next/server";
import { db } from "@/lib/db";
import { referralClicks } from "@/lib/db/schema";
import { REFERRAL_COOKIE, getActiveAmbassadorByCode } from "@/lib/referral";
import { isAdminRole } from "@/lib/admin-auth";

const REFERRAL_COOKIE_MAX_AGE = 60 * 60 * 24 * 30; // 30 days

// Reads the session with the cached fast reader (lib/auth/fast-session.ts), not
// NextAuth's auth() wrapper: same answer, a fraction of the CPU. The cookie's
// daily refresh happens in /api/auth/session, which every page load calls.
async function withAuth(req: NextRequest) {
  const session = await readSession(req.cookies);
  const isLoggedIn = !!session;
  const { pathname, searchParams } = req.nextUrl;

  const needsLogin = pathname.startsWith("/dashboard") || pathname.startsWith("/plan") || pathname.endsWith("/register") || (pathname.startsWith("/play/") && !pathname.startsWith("/play/art/"));
  // /play/art/* is the game's scenery, also used on public pages: never behind sign-in.

  if (needsLogin && !isLoggedIn) {
    const loginUrl = new URL("/auth/login", req.url);
    loginUrl.searchParams.set("callbackUrl", pathname);
    return NextResponse.redirect(loginUrl);
  }

  if (pathname.startsWith("/admin")) {
    const role = session?.role;
    if (!isLoggedIn || !isAdminRole(role)) {
      return NextResponse.redirect(new URL("/", req.url));
    }
  }

  // Referral link capture: cheap early-return for the vast majority of
  // requests that don't carry a ?ref= — only the rare referred visit pays
  // for the ambassador lookup + click log below.
  const ref = searchParams.get("ref");
  if (ref) {
    const ambassador = await getActiveAmbassadorByCode(ref);
    if (ambassador) {
      const tripSlug = pathname.startsWith("/trips/") ? pathname.split("/")[2] || null : null;
      await db.insert(referralClicks).values({ ambassadorId: ambassador.id, tripSlug });

      const res = pass(req, isLoggedIn);
      res.cookies.set(REFERRAL_COOKIE, ambassador.referralCode, {
        maxAge: REFERRAL_COOKIE_MAX_AGE,
        httpOnly: false,
        sameSite: "lax",
        secure: process.env.NODE_ENV === "production",
        path: "/",
      });
      return res;
    }
  }
  return pass(req, isLoggedIn);
}

const SQUAD_PATH = /^\/play\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * The game pages are pre-built (see app/play/url.ts): rendering them per visit
 * cost ~40 ms of CPU, four times the Workers Free budget. Signed-in /play is
 * served from /play/hub, and every /play/<squad id> from /play/squad; the
 * browser keeps its own URL. Everything else carries on as requested.
 */
function pass(req: NextRequest, isLoggedIn: boolean): NextResponse {
  const { pathname } = req.nextUrl;
  const to = !isLoggedIn ? null : pathname === "/play" ? "/play/hub" : SQUAD_PATH.test(pathname) ? "/play/squad" : null;
  if (!to) return NextResponse.next();
  const url = req.nextUrl.clone();
  url.pathname = to;
  return NextResponse.rewrite(url);
}

// Public pages are served from the ISR cache for everyone, so an ordinary visit
// to one shouldn't pay to decrypt a session it never reads. Only protected
// paths and referred visits (?ref=) go through the full handler above.
export default function proxy(req: NextRequest) {
  const { pathname, searchParams } = req.nextUrl;
  const isPublic = pathname === "/" || (pathname.startsWith("/trips") && !pathname.endsWith("/register"));
  if (isPublic && !searchParams.has("ref")) return NextResponse.next();
  return withAuth(req);
}

export const config = {
  matcher: ["/", "/dashboard/:path*", "/admin/:path*", "/plan/:path*", "/trips/:path*", "/play/:path*"],
};
