import { trekRoute } from "@/lib/trek/http";
import { myTrek, register } from "@/lib/trek/store";

export const dynamic = "force-dynamic";

/** The signed-in person's own registration and what they can pay next. */
export const GET = trekRoute({}, ({ user }) => myTrek(user));

/** Register: details, health answers and promises. Takes one of the 15 seats. */
export const POST = trekRoute({}, async ({ user, body }) => {
  await register(user, body);
  return myTrek(user);
});
