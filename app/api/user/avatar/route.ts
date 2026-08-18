import { NextRequest, NextResponse } from "next/server";
import { put, del } from "@vercel/blob";
import { eq } from "drizzle-orm";
import { auth } from "@/auth";
import { db } from "@/lib/db";
import { users } from "@/lib/db/schema";
import { withDbRetry } from "@/lib/db/withRetry";

const ALLOWED_TYPES = new Set(["image/jpeg", "image/png", "image/webp"]);
const MAX_BYTES = 4 * 1024 * 1024;

export async function POST(req: NextRequest) {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "You must be logged in." }, { status: 401 });
  }
  const userId = session.user.id;

  const formData = await req.formData();
  const file = formData.get("file");

  if (!(file instanceof File)) {
    return NextResponse.json({ error: "No file provided." }, { status: 400 });
  }
  if (!ALLOWED_TYPES.has(file.type)) {
    return NextResponse.json({ error: "Please upload a JPEG, PNG, or WebP image." }, { status: 400 });
  }
  if (file.size > MAX_BYTES) {
    return NextResponse.json({ error: "Image is too large. Please upload one under 4MB." }, { status: 400 });
  }

  const [existing] = await db
    .select({ avatarUrl: users.avatarUrl })
    .from(users)
    .where(eq(users.id, userId))
    .limit(1);

  const ext = file.type === "image/png" ? "png" : file.type === "image/webp" ? "webp" : "jpg";

  let blob;
  try {
    blob = await put(`avatars/${userId}-${Date.now()}.${ext}`, file, {
      access: "public",
      addRandomSuffix: false,
    });
  } catch (err) {
    console.error("[avatar upload]", err);
    return NextResponse.json({ error: "Upload failed. Please try again." }, { status: 502 });
  }

  try {
    await withDbRetry(() => db.update(users).set({ avatarUrl: blob.url }).where(eq(users.id, userId)));
  } catch {
    return NextResponse.json({ error: "We couldn't reach the database. Please try again in a moment." }, { status: 503 });
  }

  if (existing?.avatarUrl) {
    del(existing.avatarUrl).catch((err) => console.error("[avatar cleanup]", err));
  }

  return NextResponse.json({ ok: true, avatarUrl: blob.url });
}

export async function DELETE() {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "You must be logged in." }, { status: 401 });
  }
  const userId = session.user.id;

  const [existing] = await db
    .select({ avatarUrl: users.avatarUrl })
    .from(users)
    .where(eq(users.id, userId))
    .limit(1);

  try {
    await withDbRetry(() => db.update(users).set({ avatarUrl: null }).where(eq(users.id, userId)));
  } catch {
    return NextResponse.json({ error: "We couldn't reach the database. Please try again in a moment." }, { status: 503 });
  }

  if (existing?.avatarUrl) {
    del(existing.avatarUrl).catch((err) => console.error("[avatar cleanup]", err));
  }

  return NextResponse.json({ ok: true });
}
