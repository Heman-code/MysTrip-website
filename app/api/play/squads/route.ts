import { gameRoute } from "@/lib/game/service/http";

export const dynamic = "force-dynamic";

/** Your squads (lobby). */
export const GET = gameRoute("read", ({ svc, userId }) => svc.listSquads(userId));

/** Create a squad. */
export const POST = gameRoute("lobby", async ({ svc, player }) => svc.createSquad(await player()));
