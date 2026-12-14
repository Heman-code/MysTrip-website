import { NextResponse, type NextRequest } from "next/server";
import { gameService, gamePaused } from "@/lib/game/service/http";

export const dynamic = "force-dynamic";

// Deadline backup, called by the Worker's cron trigger (worker.ts) every 30
// minutes. Closes Councils past their 24 hours and, after 31 Dec 23:59,
// settles every squad. Squads are also settled whenever anyone opens them,
// so this only catches squads nobody looks at. Needs CRON_SECRET.
function sameSecret(a: string, b: string): boolean {
  if (!a || a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

export async function POST(req: NextRequest) {
  const secret = process.env.CRON_SECRET ?? "";
  if (!secret || !sameSecret(req.headers.get("x-cron-secret") ?? "", secret)) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }
  if (gamePaused()) return NextResponse.json({ settled: 0, paused: true }, { headers: { "Cache-Control": "no-store" } });
  const svc = await gameService();
  const settled = await svc.sweepDeadlines(200);
  return NextResponse.json({ settled }, { headers: { "Cache-Control": "no-store" } });
}
