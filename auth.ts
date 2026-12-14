import NextAuth from "next-auth";
import Credentials from "next-auth/providers/credentials";
import Google from "next-auth/providers/google";
import { db } from "@/lib/db";
import { users } from "@/lib/db/schema";
import { eq } from "drizzle-orm";
import bcrypt from "bcryptjs";
import { authRatelimit } from "@/lib/ratelimit";
import { isUsableGoogleProfile, signInWithGoogle, type GoogleProfile } from "@/lib/auth/google-account";

// Google sign-in switches on only when its keys are configured, so a missing
// secret can never break email login.
export const googleEnabled = !!(process.env.AUTH_GOOGLE_ID && process.env.AUTH_GOOGLE_SECRET);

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
    ...(googleEnabled ? [Google] : []),
  ],
  session: { strategy: "jwt" },
  callbacks: {
    signIn({ account, profile }) {
      // Only Google accounts whose email Google has verified.
      if (account?.provider === "google") return isUsableGoogleProfile(profile as GoogleProfile);
      return true;
    },
    async jwt({ token, user, account, profile, trigger, session }) {
      if (account?.provider === "google" && isUsableGoogleProfile(profile as GoogleProfile)) {
        // Map the Google identity onto the MysTrip account with the same email.
        const u = await signInWithGoogle(profile as GoogleProfile & { email: string });
        token.id = u.id;
        token.name = u.name;
        token.email = u.email;
        token.picture = u.image;
        token.college = u.college;
        token.role = u.role;
      } else if (user) {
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
