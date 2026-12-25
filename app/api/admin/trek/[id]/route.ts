import { trekRoute } from "@/lib/trek/http";
import { adminList, adminRegistrationAction } from "@/lib/trek/store";

/** remove · restore · clear_health · record (with `kind`: money received outside the page). */
export const PATCH = trekRoute({ admin: true }, async ({ user, id, body }) => {
  await adminRegistrationAction(user.id, id, body.action, body.kind);
  return { rows: await adminList() };
});
