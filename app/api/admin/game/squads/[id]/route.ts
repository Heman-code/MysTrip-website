import { adminRoute } from "@/lib/game/admin/http";

export const dynamic = "force-dynamic";

/** One squad's story, player by player (admin only). */
export const GET = adminRoute(({ svc, url }) => svc.squadStory(url.pathname.split("/").pop()));
