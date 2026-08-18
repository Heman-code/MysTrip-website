import NextAuth from "next-auth";
import Credentials from "next-auth/providers/credentials";
import { db } from "@/lib/db";
import { users } from "@/lib/db/schema";
import { eq } from "drizzle-orm";
import bcrypt from "bcryptjs";
import { authRatelimit } from "@/lib/ratelimit";

export const { handlers, signIn, signOut, auth } = NextAuth({
  providers: [
    Credentials({
      credentials: {
        email: { label: "Email", type: "email" },
        password: { label: "Password", type: "password" },
      },
      async authorize(credentials, request) {
        if (!credentials?.email || !credentials?.password) return null;

        const ip =
          request?.headers?.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "unknown";
        const { success } = await authRatelimit.limit(`login:${ip}`);
        if (!success) return null;

        const [user] = await db
          .select()
          .from(users)
          .where(eq(users.email, credentials.email as string))
          .limit(1);

        if (!user || !user.passwordHash) return null;

        const valid = await bcrypt.compare(
          credentials.password as string,
          user.passwordHash
        );
        if (!valid) return null;

        return {
          id: user.id,
          name: user.fullName,
          email: user.email,
          image: user.avatarUrl ?? null,
          college: user.college ?? "",
          role: user.role ?? "user",
        };
      },
    }),
  ],
  session: { strategy: "jwt" },
  callbacks: {
    jwt({ token, user, trigger, session }) {
      if (user) {
        token.id = user.id;
        token.college = (user as { college?: string }).college ?? "";
        token.role = (user as { role?: string }).role ?? "user";
      }
      // Fires when the client calls useSession().update({...}) after a
      // profile/avatar save — lets the name/photo refresh without a re-login.
      if (trigger === "update" && session) {
        const update = session as { name?: string; image?: string | null };
        if (update.name) token.name = update.name;
        if ("image" in update) token.picture = update.image;
      }
      return token;
    },
    session({ session, token }) {
      if (session.user) {
        session.user.id = token.id as string;
        (session.user as { college?: string }).college = token.college as string;
        (session.user as { role?: string }).role = token.role as string;
      }
      return session;
    },
  },
  pages: {
    signIn: "/auth/login",
    error: "/auth/login",
  },
});
