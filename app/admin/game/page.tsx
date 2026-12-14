import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { eq } from "drizzle-orm";
import { auth } from "@/auth";
import { db } from "@/lib/db";
import { users } from "@/lib/db/schema";
import { isAdminRole, isSuperAdminRole } from "@/lib/admin-auth";
import GameAdminClient from "./GameAdminClient";

export const metadata: Metadata = { title: "Last Trip Standing · Admin", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

export default async function GameAdminPage() {
  const session = await auth();
  const userId = session?.user?.id;
  if (!userId) redirect("/");
  // The role is re-read from the database, as the API does.
  const [me] = await db.select({ role: users.role }).from(users).where(eq(users.id, userId)).limit(1);
  if (!me || !isAdminRole(me.role)) redirect("/");
  return <GameAdminClient superAdmin={isSuperAdminRole(me.role)} />;
}
