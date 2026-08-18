import { NextRequest, NextResponse } from "next/server";
import { and, eq, ne } from "drizzle-orm";
import { auth } from "@/auth";
import { db } from "@/lib/db";
import { users } from "@/lib/db/schema";
import { withDbRetry } from "@/lib/db/withRetry";
import { isValidUsername } from "@/lib/username";

export async function PATCH(req: NextRequest) {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "You must be logged in." }, { status: 401 });
  }
  const userId = session.user.id;

  const { fullName, username, phone, college } = await req.json();

  if (!fullName || typeof fullName !== "string" || !fullName.trim()) {
    return NextResponse.json({ error: "Name is required." }, { status: 400 });
  }

  const normalizedUsername = typeof username === "string" ? username.trim().toLowerCase() : "";
  if (!isValidUsername(normalizedUsername)) {
    return NextResponse.json(
      { error: "Username must be 3-20 characters — lowercase letters, numbers, and underscores only." },
      { status: 400 }
    );
  }

  const [taken] = await db
    .select({ id: users.id })
    .from(users)
    .where(and(eq(users.username, normalizedUsername), ne(users.id, userId)))
    .limit(1);

  if (taken) {
    return NextResponse.json({ error: "That username is already taken." }, { status: 409 });
  }

  try {
    await withDbRetry(() =>
      db
        .update(users)
        .set({
          fullName: fullName.trim(),
          username: normalizedUsername,
          phone: typeof phone === "string" ? phone.trim() || null : null,
          college: typeof college === "string" ? college.trim() || null : null,
        })
        .where(eq(users.id, userId))
    );
  } catch {
    return NextResponse.json({ error: "We couldn't reach the database. Please try again in a moment." }, { status: 503 });
  }

  return NextResponse.json({ ok: true, fullName: fullName.trim(), username: normalizedUsername });
}
