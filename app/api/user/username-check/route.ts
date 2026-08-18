import { NextRequest, NextResponse } from "next/server";
import { and, eq, ne } from "drizzle-orm";
import { auth } from "@/auth";
import { db } from "@/lib/db";
import { users } from "@/lib/db/schema";
import { isValidUsername } from "@/lib/username";

export async function GET(req: NextRequest) {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "You must be logged in." }, { status: 401 });
  }
  const userId = session.user.id;

  const raw = req.nextUrl.searchParams.get("u") ?? "";
  const username = raw.trim().toLowerCase();

  if (!isValidUsername(username)) {
    return NextResponse.json({ available: false, reason: "invalid" });
  }

  const [taken] = await db
    .select({ id: users.id })
    .from(users)
    .where(and(eq(users.username, username), ne(users.id, userId)))
    .limit(1);

  return NextResponse.json({ available: !taken });
}
