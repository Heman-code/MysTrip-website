import { NextRequest, NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { auth } from "@/auth";
import { db } from "@/lib/db";
import { registrations } from "@/lib/db/schema";
import { isAdminRole } from "@/lib/admin-auth";

// Uploads only have to start with data:image/, so an SVG could be stored; it
// must not be served from our own origin, where its scripts would run.
const SERVABLE_TYPES = new Set(["image/png", "image/jpeg", "image/jpg", "image/webp", "image/gif", "image/heic", "image/heif"]);

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const session = await auth();
  const role = (session?.user as { role?: string } | undefined)?.role;
  if (!session || !isAdminRole(role)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const { id } = await params;
  const [row] = await db
    .select({ paymentScreenshot: registrations.paymentScreenshot })
    .from(registrations)
    .where(eq(registrations.id, id))
    .limit(1);

  const match = row?.paymentScreenshot?.match(/^data:([^;,]+);base64,/);
  if (!row?.paymentScreenshot || !match || !SERVABLE_TYPES.has(match[1])) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  const bytes = Buffer.from(row.paymentScreenshot.slice(match[0].length), "base64");
  return new NextResponse(bytes, {
    headers: {
      "Content-Type": match[1],
      "Cache-Control": "private, max-age=86400",
    },
  });
}
