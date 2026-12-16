import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/auth";
import { db } from "@/lib/db";
import { reviews } from "@/lib/db/schema";
import { eq } from "drizzle-orm";
import { isAdminRole } from "@/lib/admin-auth";
import { revalidateReviewsCache } from "@/lib/db/reviews";

export async function PATCH(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const session = await auth();
  const role = (session?.user as { role?: string } | undefined)?.role;
  if (!session || !isAdminRole(role)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const { id } = await params;
  await db.update(reviews).set({ isApproved: true }).where(eq(reviews.id, id));
  revalidateReviewsCache();
  return NextResponse.json({ ok: true });
}
