import type { NextRequest } from "next/server";
import { gameRoute } from "@/lib/game/service/http";

export const dynamic = "force-dynamic";
type P = { params: Promise<{ id: string }> };

/** Clue cards and choices (only while the Council is open). */
export async function GET(req: NextRequest, { params }: P) {
  const { id } = await params;
  return gameRoute("read", ({ svc, userId }) => svc.getCouncil(id, userId))(req);
}

/** { vote: memberId | "TRUST" } for 3–4, { vote: "TRUST" | "LEAVE" } for duos. Write-once. */
export async function POST(req: NextRequest, { params }: P) {
  const { id } = await params;
  return gameRoute("play", ({ svc, userId, body }) => svc.vote(id, userId, body.vote))(req);
}
