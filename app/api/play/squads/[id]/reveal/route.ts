import type { NextRequest } from "next/server";
import { gameRoute } from "@/lib/game/service/http";

export const dynamic = "force-dynamic";
type P = { params: Promise<{ id: string }> };

/** The squad's fate (only after the Council has spoken). */
export async function GET(req: NextRequest, { params }: P) {
  const { id } = await params;
  return gameRoute("read", ({ svc, userId }) => svc.getReveal(id, userId))(req);
}

/** Share bonus claim: { instagram: "handle" } (an admin checks it). */
export async function POST(req: NextRequest, { params }: P) {
  const { id } = await params;
  return gameRoute("lobby", async ({ svc, userId, body }) => {
    await svc.claimShare(id, userId, body.instagram);
    return { ok: true };
  })(req);
}
