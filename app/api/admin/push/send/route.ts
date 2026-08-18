import { NextRequest, NextResponse } from "next/server";
import { inArray } from "drizzle-orm";
import { auth } from "@/auth";
import { db } from "@/lib/db";
import { pushSubscriptions } from "@/lib/db/schema";
import { isAdminRole } from "@/lib/admin-auth";
import { sendPush, isPushConfigured } from "@/lib/push";

export async function GET() {
  const session = await auth();
  const role = (session?.user as { role?: string } | undefined)?.role;
  if (!session || !isAdminRole(role)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }
  const rows = await db.select({ id: pushSubscriptions.id }).from(pushSubscriptions);
  return NextResponse.json({ subscriberCount: rows.length, configured: isPushConfigured() });
}

export async function POST(req: NextRequest) {
  const session = await auth();
  const role = (session?.user as { role?: string } | undefined)?.role;
  if (!session || !isAdminRole(role)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  if (!isPushConfigured()) {
    return NextResponse.json({ error: "Push notifications aren't configured yet (missing VAPID keys)." }, { status: 400 });
  }

  const body = await req.json();
  const { title, body: message, url } = body ?? {};
  if (typeof title !== "string" || !title.trim() || typeof message !== "string" || !message.trim()) {
    return NextResponse.json({ error: "Title and message are required." }, { status: 400 });
  }

  const subs = await db.select().from(pushSubscriptions);

  let sent = 0;
  let failed = 0;
  const goneIds: string[] = [];

  await Promise.all(
    subs.map(async (sub) => {
      const result = await sendPush(
        { endpoint: sub.endpoint, p256dh: sub.p256dh, auth: sub.auth },
        { title: title.trim(), body: message.trim(), url: typeof url === "string" && url ? url : undefined }
      );
      if (result === "sent") sent += 1;
      else if (result === "gone") goneIds.push(sub.id);
      else failed += 1;
    })
  );

  if (goneIds.length > 0) {
    await db.delete(pushSubscriptions).where(inArray(pushSubscriptions.id, goneIds));
  }

  return NextResponse.json({ sent, failed, pruned: goneIds.length, total: subs.length });
}
