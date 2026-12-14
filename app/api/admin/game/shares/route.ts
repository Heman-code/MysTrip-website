import { adminRoute } from "@/lib/game/admin/http";

export const dynamic = "force-dynamic";

/** Instagram share claims, pending first. */
export const GET = adminRoute(({ svc }) => svc.shareClaims());

/** { memberId, ok: true } ticks a claim (story seen); ok: false rejects it (the player can claim again). */
export const POST = adminRoute(async ({ svc, body, admin }) => {
  await svc.reviewShare(body.memberId, body.ok, admin.email);
  return { ok: true };
});
