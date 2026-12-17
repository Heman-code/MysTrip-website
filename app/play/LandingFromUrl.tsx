"use client";
import PlayLanding from "./PlayLanding";
import { useJoinCode } from "./url";

/** Signed-out /play: the pre-built landing, with the ?join= code filled in once the page runs. */
export default function LandingFromUrl(props: { screens: string[]; startsAt: number; closesAt: number }) {
  const join = useJoinCode();
  return <PlayLanding {...props} join={join ?? null} />;
}
