import { NextRequest, NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { auth } from "@/auth";
import { db } from "@/lib/db";
import { registrations } from "@/lib/db/schema";
import { isAdminRole } from "@/lib/admin-auth";
import { screenshotResponse } from "@/lib/screenshot";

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

  return screenshotResponse(row?.paymentScreenshot) ?? NextResponse.json({ error: "Not found" }, { status: 404 });
}
