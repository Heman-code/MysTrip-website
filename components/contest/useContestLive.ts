"use client";
import { useSyncExternalStore } from "react";
import { contestLive, daysLeft } from "@/lib/game/content/window";

const never = () => () => {};

/** Whether Last Trip Standing is open right now (the website's promos hide themselves after it closes). */
export function useContestLive(): boolean {
  return useSyncExternalStore(never, () => contestLive(), () => contestLive());
}

export function useDaysLeft(): number {
  return useSyncExternalStore(never, () => daysLeft(), () => daysLeft());
}

/** "Last day" / "1 day left" / "12 days left". */
export function daysLeftLabel(n: number): string {
  return n <= 0 ? "Last day" : n === 1 ? "1 day left" : `${n} days left`;
}
