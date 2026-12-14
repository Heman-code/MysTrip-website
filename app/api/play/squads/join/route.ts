import { gameRoute } from "@/lib/game/service/http";

export const dynamic = "force-dynamic";

/** Join by code: { code }. */
export const POST = gameRoute("lobby", async ({ svc, player, body }) => svc.joinSquad(await player(), String(body.code ?? "")));
