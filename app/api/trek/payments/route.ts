import { isScreenshot } from "@/lib/screenshot";
import { TrekError, trekRoute } from "@/lib/trek/http";
import { myTrek, submitPayment } from "@/lib/trek/store";

export const dynamic = "force-dynamic";

/** Send proof of a payment. It counts once an admin verifies it. */
export const POST = trekRoute({ maxBody: 5_700_000 }, async ({ user, body }) => {
  if (!isScreenshot(body.screenshot)) throw new TrekError("Please add your payment screenshot (a JPG or PNG image).");
  await submitPayment(user, body.kind, body.screenshot);
  return myTrek(user);
});
