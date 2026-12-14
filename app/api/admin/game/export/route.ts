import { adminRoute } from "@/lib/game/admin/http";

export const dynamic = "force-dynamic";

/** Eligibility export (CSV): every member of every revealed squad, and why they are or aren't on the chits. */
export const GET = adminRoute(async ({ svc }) => {
  const csv = await svc.eligibilityCsv();
  const stamp = new Date().toISOString().slice(0, 16).replace(/[:T]/g, "-");
  return new Response(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="lts-eligibility-${stamp}.csv"`,
      "Cache-Control": "private, no-store",
    },
  });
});
