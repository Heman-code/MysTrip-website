import type { NextRequest } from "next/server";
import { gameRoute } from "@/lib/game/service/http";
import { GameError } from "@/lib/game/service/errors";

export const dynamic = "force-dynamic";
type P = { params: Promise<{ id: string }> };

/** Squad status (members see names and finished ticks only). */
export async function GET(req: NextRequest, { params }: P) {
  const { id } = await params;
  return gameRoute("read", ({ svc, userId }) => svc.getSquad(id, userId))(req);
}

/** { action: "lock" | "leave" | "disband" | "rename" | "remove", memberId? } */
export async function POST(req: NextRequest, { params }: P) {
  const { id } = await params;
  return gameRoute("lobby", async ({ svc, userId, body }) => {
    switch (body.action) {
      case "lock": return svc.lockSquad(id, userId);
      case "leave": await svc.leaveSquad(id, userId); return { ok: true };
      case "disband": await svc.disbandSquad(id, userId); return { ok: true };
      case "rename": return svc.renameSquad(id, userId);
      case "remove": return svc.removeIdleMember(id, userId, String(body.memberId ?? ""));
      default: throw new GameError("bad_request", "Unknown action.");
    }
  })(req);
}
