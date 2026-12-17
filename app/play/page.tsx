import type { Metadata } from "next";
import { OPENING, RULES } from "@/lib/game/content/story";
import LandingFromUrl from "./LandingFromUrl";

export const metadata: Metadata = {
  title: "Last Trip Standing · Win a free Udaipur trip",
  description: "Win a free Udaipur trip. A 10-minute zombie survival game for you and your squad. Not everyone makes it to 2027. Free, 14–31 December.",
  openGraph: {
    title: "Last Trip Standing · Win a free Udaipur trip",
    description: "10 minutes. Bring your squad. Not everyone makes it to 2027.",
    url: "https://www.mystrip.in/play",
    images: [{ url: "/og/contest.png", width: 1200, height: 630, alt: "Win a free trip to Udaipur. Last Trip Standing, MysTrip's New Year contest." }],
  },
  twitter: {
    card: "summary_large_image",
    title: "Win a free Udaipur trip · Last Trip Standing",
    description: "10 minutes. Bring your squad. Not everyone makes it to 2027.",
    images: ["/og/contest.png"],
  },
  alternates: { canonical: "https://www.mystrip.in/play" },
};

// The no-sign-up teaser is set in Udaipur, the prize (a squad's real location is drawn later).
// Just the first two opening screens: the night, then the 2:13 AM text.
const TEASER_VARS: Record<string, string> = { location: "Udaipur", stay: "rooftop guesthouse" };
const teaser = OPENING.screens.slice(0, 2).map((s) => s.replace(/\{(\w+)\}/g, (_, k: string) => TEASER_VARS[k] ?? ""));

// Pre-built. Signed-in visitors never see this page: proxy.ts rewrites
// their /play to /play/hub. The ?join= code is read in the browser.
export default function PlayPage() {
  return <LandingFromUrl screens={teaser} startsAt={Date.parse(RULES.startsAt)} closesAt={Date.parse(RULES.closesAt)} />;
}
