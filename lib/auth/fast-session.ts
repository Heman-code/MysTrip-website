// Cheap session reads for hot paths (game polling, proxy, /api/auth/session).
//
// NextAuth's auth() builds its whole request pipeline and decrypts the session
// cookie (HKDF + JWE) on every call: ~8-10 ms of CPU, which on the Workers Free
// plan (10 ms per request) is the whole budget. Here the cookie is decrypted
// with the same function and key NextAuth uses, once, and the result is kept in
// this isolate's memory until the token expires. A player's phone polling every
// few seconds then pays for a Map lookup, not a decryption.
//
// The cache key is the cookie value itself, so only someone holding that exact
// (valid, unexpired) cookie gets its session back. Nothing here writes cookies:
// sign-in, sign-out, updates and the daily cookie refresh stay with NextAuth.

import { decode, type JWT } from "next-auth/jwt";

const BASE_NAMES = ["__Secure-authjs.session-token", "authjs.session-token"];
const MAX_ENTRIES = 2000;

export interface FastSession {
  id: string;
  role: string;
  token: JWT;
}

type CookieJar = { getAll(): { name: string; value: string }[] };

const cache = new Map<string, { s: FastSession | null; until: number }>();

/** The session cookie (re-joined if NextAuth split it into .0, .1 chunks) and its name, which is also the key's salt. */
function readCookie(jar: CookieJar): { name: string; value: string } | null {
  const all = jar.getAll();
  for (const name of BASE_NAMES) {
    const whole = all.find((c) => c.name === name);
    if (whole?.value) return { name, value: whole.value };
    const chunks = all
      .filter((c) => c.name.startsWith(`${name}.`) && /^\d+$/.test(c.name.slice(name.length + 1)))
      .sort((a, b) => Number(a.name.slice(name.length + 1)) - Number(b.name.slice(name.length + 1)));
    if (chunks.length) return { name, value: chunks.map((c) => c.value).join("") };
  }
  return null;
}

/** True when the request carries a session cookie at all (valid or not). */
export function hasSessionCookie(jar: CookieJar): boolean {
  return readCookie(jar) !== null;
}

/** The signed-in user, or null. Same answer as auth(), minus the cost. */
export async function readSession(jar: CookieJar): Promise<FastSession | null> {
  const c = readCookie(jar);
  if (!c) return null;
  const key = `${c.name}=${c.value}`;
  const now = Date.now();
  const hit = cache.get(key);
  if (hit && hit.until > now) return hit.s;

  let s: FastSession | null = null;
  let until = now + 60_000; // remember a bad cookie briefly, so junk can't make us decrypt in a loop
  try {
    const secret = process.env.AUTH_SECRET ?? process.env.NEXTAUTH_SECRET ?? "";
    const token = await decode({ token: c.value, secret, salt: c.name });
    const id = typeof token?.id === "string" ? token.id : "";
    if (token && id) {
      s = { id, role: typeof token.role === "string" ? token.role : "user", token };
      until = typeof token.exp === "number" ? token.exp * 1000 : now + 60_000;
    }
  } catch {
    s = null; // expired, tampered or from an old secret: treated as signed out
  }
  if (cache.size >= MAX_ENTRIES) cache.delete(cache.keys().next().value!);
  cache.set(key, { s, until });
  return s;
}
