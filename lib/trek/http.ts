// Plumbing for /api/trek/* and /api/admin/trek/*. SERVER ONLY.
// Session → (admins: role re-read from the database) → same-site check →
// size-limited JSON body → no-store. Health details pass through here, so
// errors never log the body.

import { NextResponse, type NextRequest } from "next/server";
import { eq } from "drizzle-orm";
import { isAdminRole } from "@/lib/admin-auth";
import { readSession } from "@/lib/auth/fast-session";
import { db } from "@/lib/db";
import { users } from "@/lib/db/schema";
import { withDbRetry } from "@/lib/db/withRetry";
import { sameSite } from "@/lib/game/service/http";

export class TrekError extends Error {
  constructor(message: string, readonly status = 400, readonly fields?: Record<string, string>) { super(message); }
}

export interface TrekUser { id: string; email: string; role: string | null; fullName: string; whatsapp: string | null; registrationNo: string | null; studyYear: number | null; branch: string | null }
export interface TrekCtx { user: TrekUser; body: Record<string, unknown>; url: URL; id: string }

const json = (data: unknown, status = 200) => NextResponse.json(data, { status, headers: { "Cache-Control": "private, no-store" } });
const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

/** The unique index a failed write ran into, if that's why it failed. */
export function violated(err: unknown): string | null {
  const e = err as { code?: string; constraint?: string; cause?: { code?: string; constraint?: string } };
  const pg = e?.code === "23505" ? e : e?.cause?.code === "23505" ? e.cause : null;
  return pg ? (pg.constraint ?? "unknown") : null;
}

export function trekRoute(opts: { admin?: boolean; maxBody?: number }, handler: (ctx: TrekCtx) => Promise<unknown>) {
  return async (req: NextRequest, route: { params: Promise<object | undefined> }): Promise<Response> => {
    const session = await readSession(req.cookies);
    if (!session) return json({ error: "Please log in." }, 401);
    try {
      const [user] = await withDbRetry(() => db.select({
        id: users.id, email: users.email, role: users.role, fullName: users.fullName, whatsapp: users.whatsapp,
        registrationNo: users.registrationNo, studyYear: users.studyYear, branch: users.branch,
      }).from(users).where(eq(users.id, session.id)).limit(1));
      if (!user) return json({ error: "Please log in." }, 401);
      if (opts.admin && !isAdminRole(user.role)) return json({ error: "Not found" }, 404);

      const { id = "" } = ((await route.params) ?? {}) as { id?: string }; // undefined on routes without [id]
      if (id && !UUID.test(id)) return json({ error: "Not found" }, 404);

      let body: Record<string, unknown> = {};
      if (req.method !== "GET") {
        if (!sameSite(req, true)) return json({ error: "Forbidden." }, 403);
        const max = opts.maxBody ?? 16_384;
        if (Number(req.headers.get("content-length") ?? 0) > max) return json({ error: "That's too large to send." }, 413);
        const raw = await req.text();
        if (raw.length > max) return json({ error: "That's too large to send." }, 413);
        try { body = JSON.parse(raw); } catch { return json({ error: "Bad request." }, 400); }
        if (!body || typeof body !== "object" || Array.isArray(body)) return json({ error: "Bad request." }, 400);
      }
      const out = await handler({ user, body, url: new URL(req.url), id });
      return out instanceof Response ? out : json(out ?? { ok: true });
    } catch (err) {
      if (err instanceof TrekError) return json({ error: err.message, fields: err.fields }, err.status);
      const e = err as { code?: string; cause?: { code?: string; message?: string } };
      console.error("[trek] error", e?.cause?.code ?? e?.code ?? "", e?.cause?.message ?? (err instanceof Error ? err.name : "unknown"));
      return json({ error: "Something went wrong. Try again in a moment." }, 503);
    }
  };
}
