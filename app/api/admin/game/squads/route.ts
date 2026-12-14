import { adminRoute } from "@/lib/game/admin/http";

export const dynamic = "force-dynamic";

/** Latest 200 squads; ?status=revealed, ?code=ABC123. */
export const GET = adminRoute(({ svc, url }) =>
  svc.squads({ status: url.searchParams.get("status") ?? undefined, code: url.searchParams.get("code") ?? undefined }));
