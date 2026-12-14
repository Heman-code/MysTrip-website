import { adminRoute } from "@/lib/game/admin/http";

export const dynamic = "force-dynamic";

/** Live counts. */
export const GET = adminRoute(({ svc }) => svc.stats());
