import type { NextRequest } from "next/server";
import { gameRoute } from "@/lib/game/service/http";

export const dynamic = "force-dynamic";
type P = { params: Promise<{ id: string }> };

/** What to show now. A chapter not yet started comes back as its INTRO (no clock running). */
export async function GET(req: NextRequest, { params }: P) {
  const { id } = await params;
  return gameRoute("play", ({ svc, userId }) => svc.getTurn(id, userId))(req);
}

/**
 * { start: chapter } after the intro: issues the question (the clock starts now).
 * { questionId, choice: "A"–"D" | "TIMEOUT" }, or { bite: "CONFESSED" | "HIDDEN" }.
 */
export async function POST(req: NextRequest, { params }: P) {
  const { id } = await params;
  return gameRoute("play", async ({ svc, userId, body, player }) =>
    "start" in body ? svc.startTurn(id, userId, body.start, { profileComplete: (await player()).profileComplete })
    : "bite" in body ? svc.chooseBite(id, userId, body.bite)
    : svc.answer(id, userId, body.questionId, body.choice))(req);
}
