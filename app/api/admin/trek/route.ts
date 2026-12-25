import { trekRoute } from "@/lib/trek/http";
import { adminList } from "@/lib/trek/store";
import { trekCsv } from "@/lib/trek/csv";

export const dynamic = "force-dynamic";

/** Every trek registration with its payments. ?format=csv downloads the same list. */
export const GET = trekRoute({ admin: true }, async ({ url }) => {
  const rows = await adminList();
  if (url.searchParams.get("format") !== "csv") return { rows };
  return new Response(trekCsv(rows), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="himalayan-trek-${new Date().toISOString().slice(0, 10)}.csv"`,
      "Cache-Control": "private, no-store",
    },
  });
});
