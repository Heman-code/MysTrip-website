"use client";
import PlayHub from "../PlayHub";
import { useJoinCode } from "../url";

/** Signed-in /play (rewritten here by proxy.ts). Waits for the ?join= code before showing the hub. */
export default function HubFromUrl() {
  const join = useJoinCode();
  if (join === undefined) return <div className="min-h-screen" style={{ background: "#0B1210" }} />;
  return <PlayHub key={join ?? ""} join={join} />;
}
