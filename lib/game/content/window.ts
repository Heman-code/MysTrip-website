// When Last Trip Standing is open. Tiny on purpose: the website's navbar,
// homepage and popup import it, and must not pull in the whole story.

export const LTS_WINDOW = {
  /** All times IST. */
  startsAt: "2026-12-14T00:00:00+05:30",
  closesAt: "2026-12-31T23:59:00+05:30",
} as const;

/** True while squads can play. */
export function contestLive(now = Date.now()): boolean {
  return now >= Date.parse(LTS_WINDOW.startsAt) && now < Date.parse(LTS_WINDOW.closesAt);
}

/** Whole days until it closes (0 on the last day). */
export function daysLeft(now = Date.now()): number {
  return Math.max(0, Math.floor((Date.parse(LTS_WINDOW.closesAt) - now) / 86_400_000));
}
