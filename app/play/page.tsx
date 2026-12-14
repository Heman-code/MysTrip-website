import type { Metadata } from "next";
import { auth } from "@/auth";
import { OPENING, RULES } from "@/lib/game/content/story";
import PlayLanding from "./PlayLanding";
import PlayHub from "./PlayHub";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Last Trip Standing · MysTrip",
  description: "A 10-minute zombie survival game for 2–4 friends. Seven chapters, three hearts, one of you might be bitten. 20–31 December.",
  openGraph: {
    title: "Last Trip Standing",
    description: "Seven chapters. Three hearts. One of you might not be who you think. Make it to 2027.",
    url: "https://mystrip.in/play",
  },
};

// Before a squad exists there's no location yet, so the teaser uses neutral words.
const TEASER_VARS: Record<string, string> = { location: "the mountains", stay: "homestay" };
const teaser = OPENING.screens.map((s) => s.replace(/\{(\w+)\}/g, (_, k: string) => TEASER_VARS[k] ?? ""));

const JOIN_RE = /^[A-Za-z0-9]{6}$/;

export default async function PlayPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const [session, sp] = await Promise.all([auth(), searchParams]);
  const join = typeof sp.join === "string" && JOIN_RE.test(sp.join) ? sp.join.toUpperCase() : null;
  if (!session?.user?.id) {
    return <PlayLanding screens={teaser} join={join} startsAt={Date.parse(RULES.startsAt)} closesAt={Date.parse(RULES.closesAt)} />;
  }
  return <PlayHub join={join} />;
}
