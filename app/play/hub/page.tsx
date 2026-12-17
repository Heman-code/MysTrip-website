import type { Metadata } from "next";
import HubFromUrl from "./HubFromUrl";

// Pre-built: served for signed-in visits to /play (proxy.ts rewrites them here).
export const metadata: Metadata = {
  title: "Last Trip Standing · Win a free Udaipur trip",
  robots: { index: false, follow: false },
};

export default function PlayHubPage() {
  return <HubFromUrl />;
}
