// Plumbing for /api/admin/game/*. SERVER ONLY.
// Every request: session → role re-read from the database (a demoted admin's
// old login token isn't enough) → same-site check → small JSON body → no-store.

import { NextResponse, type NextRequest } from "next/server";
import { eq } from "drizzle-orm";
import { readSession } from "@/lib/auth/fast-session";
import { db } from "@/lib/db";
import { users } from "@/lib/db/schema";
import { isAdminRole, isSuperAdminRole } from "@/lib/admin-auth";
import { neonGameSql, GameDbError } from "@/lib/game/store/sql";
import { DEFAULT_CONFIG } from "@/lib/game/service/service";
import { GameError } from "@/lib/game/service/errors";
import { sameSite } from "@/lib/game/service/http";
import { AdminService } from "./service";

const NO_STORE = { "Cache-Control": "private, no-store" };
const MAX_BODY = 4096;

export interface AdminCtx {
  admin: { id: string; email: string; superAdmin: boolean };
  body: Record<string, unknown>;
  url: URL;
  svc: AdminService;
}

const json = (data: unknown, status = 200) => NextResponse.json(data, { status, headers: NO_STORE });

/** The real draw closes with the contest; LTS_CLOSES_AT may move it on a preview deploy (never in production). */
export function contestClosesAt(): number {
  const override = process.env.LTS_CLOSES_AT ? Date.parse(process.env.LTS_CLOSES_AT) : NaN;
  return Number.isFinite(override) ? override : DEFAULT_CONFIG.closesAt;
}

export function adminRoute(handler: (ctx: AdminCtx) => Promise<unknown>) {
  return async (req: NextRequest): Promise<Response> => {
    const session = await readSession(req.cookies);
    const userId = session?.id;
    if (!userId) return json({ error: "Not found" }, 404);
    const [me] = await db.select({ role: users.role, email: users.email }).from(users).where(eq(users.id, userId)).limit(1);
    if (!me || !isAdminRole(me.role)) return json({ error: "Not found" }, 404);

    if (req.method !== "GET") {
      if (!sameSite(req, true)) return json({ error: "Forbidden." }, 403);
    }
    let body: Record<string, unknown> = {};
    if (req.method !== "GET") {
      const text = await req.text();
      if (text.length > MAX_BODY) return json({ error: "Request too large." }, 413);
      try {
        const parsed = text ? JSON.parse(text) : {};
        if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return json({ error: "Bad request." }, 400);
        body = parsed;
      } catch {
        return json({ error: "Bad request." }, 400);
      }
    }

    try {
      const svc = new AdminService(await neonGameSql(process.env.DATABASE_URL!), Date.now, contestClosesAt());
      const out = await handler({ admin: { id: userId, email: me.email, superAdmin: isSuperAdminRole(me.role) }, body, url: new URL(req.url), svc });
      return out instanceof Response ? out : json(out ?? { ok: true });
    } catch (err) {
      if (err instanceof GameError) return json({ error: err.message, code: err.code }, err.status);
      if (err instanceof GameDbError) return json({ error: "Something changed at the same moment. Reload and try again.", code: "conflict" }, 409);
      console.error("[lts-admin] error", err instanceof Error ? err.message : "unknown");
      return json({ error: "Something went wrong. Try again in a moment." }, 503);
    }
  };
}

export function requireSuperAdmin(ctx: AdminCtx) {
  if (!ctx.admin.superAdmin) throw new GameError("not_creator", "Only a super admin can do this.");
}
