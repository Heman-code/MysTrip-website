import { eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { users } from "@/lib/db/schema";

const RESERVED_USERNAMES = new Set([
  "admin", "root", "support", "help", "mystrip", "sundarone",
  "settings", "dashboard", "api", "auth", "login", "signup",
  "about", "contact", "trips", "plan", "blog", "null", "undefined",
]);

const USERNAME_PATTERN = /^[a-z0-9_]{3,20}$/;

export function isValidUsername(username: string): boolean {
  return USERNAME_PATTERN.test(username) && !RESERVED_USERNAMES.has(username);
}

function slugifyForUsername(input: string): string {
  return input
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]+/g, "")
    .slice(0, 16);
}

export async function generateUniqueUsername(fullName: string): Promise<string> {
  const base = slugifyForUsername(fullName) || "traveller";
  const padded = base.length < 3 ? base.padEnd(3, "0") : base;

  for (let attempt = 0; attempt < 25; attempt++) {
    const candidate = attempt === 0 ? padded : `${padded}${Math.floor(1000 + Math.random() * 9000)}`;
    if (RESERVED_USERNAMES.has(candidate)) continue;

    const [existing] = await db
      .select({ id: users.id })
      .from(users)
      .where(eq(users.username, candidate))
      .limit(1);

    if (!existing) return candidate;
  }

  throw new Error("Could not generate a unique username after 25 attempts.");
}
