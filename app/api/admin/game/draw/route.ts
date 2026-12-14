import { db } from "@/lib/db";
import { trips } from "@/lib/db/schema";
import { desc } from "drizzle-orm";
import { adminRoute, requireSuperAdmin } from "@/lib/game/admin/http";
import { gameService } from "@/lib/game/service/http";
import { GameError } from "@/lib/game/service/errors";

export const dynamic = "force-dynamic";

/** Draw state for the three prizes, plus trips to pick the prize trip from. */
export const GET = adminRoute(async ({ svc }) => {
  const [state, tripList] = await Promise.all([
    svc.drawState(),
    db.select({ id: trips.id, title: trips.title, slug: trips.slug }).from(trips).orderBy(desc(trips.tripDate)).limit(30),
  ]);
  return { ...state, trips: tripList };
});

/**
 * { action, rank?, userId?, reason?, tripId? }
 *   dryrun   any admin: same pick from live data, nothing stored
 *   draw | winner | confirm | decline | redraw | coupons | finisher | settle   super admin only
 */
export const POST = adminRoute(async (ctx) => {
  const { svc, body, admin } = ctx;
  const a = body.action;
  if (a === "dryrun") return svc.draw(body.rank, admin.email, true);
  requireSuperAdmin(ctx);
  switch (a) {
    case "draw": return svc.draw(body.rank, admin.email, false);
    case "winner": await svc.recordWinner(body.rank, body.userId); return { ok: true };
    case "confirm": await svc.confirmWinner(body.rank); return { ok: true };
    case "decline": await svc.declineWinner(body.rank, body.reason, admin.email); return { ok: true };
    case "redraw": return svc.redraw(body.rank, admin.email);
    case "coupons": return { issued: await svc.issuePrizeCoupons(body.rank, body.tripId ?? null) };
    case "finisher": return { issued: await svc.issueFinisherCoupons() };
    case "settle": return { settled: await (await gameService()).sweepDeadlines(500) };
    default: throw new GameError("bad_request", "Unknown action.");
  }
});
