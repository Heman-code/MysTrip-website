import { screenshotResponse } from "@/lib/screenshot";
import { TrekError, trekRoute } from "@/lib/trek/http";
import { paymentScreenshot } from "@/lib/trek/store";

export const GET = trekRoute({ admin: true }, async ({ id }) => {
  const res = screenshotResponse(await paymentScreenshot(id));
  if (!res) throw new TrekError("Not found", 404);
  return res;
});
