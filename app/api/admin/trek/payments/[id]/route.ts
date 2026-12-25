import { trekRoute } from "@/lib/trek/http";
import { adminList, adminPaymentAction } from "@/lib/trek/store";

/** verify · reject (with `reason`, shown to the trekker) · reopen (undo). */
export const PATCH = trekRoute({ admin: true }, async ({ user, id, body }) => {
  await adminPaymentAction(user.id, id, body.action, body.reason);
  return { rows: await adminList() };
});
