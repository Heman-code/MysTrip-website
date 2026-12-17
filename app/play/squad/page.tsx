import type { Metadata } from "next";
import SquadFromUrl from "./SquadFromUrl";

// Pre-built: every /play/<squad id> is served from this one page (proxy.ts
// rewrites them here), so a game page load costs ~5 ms of CPU, not ~40.
export const metadata: Metadata = {
  title: "Your squad · Last Trip Standing",
  robots: { index: false, follow: false },
};

export default function SquadShellPage() {
  return <SquadFromUrl />;
}
