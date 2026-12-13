// Squad codes and squad names (DESIGN-DECISIONS.md G10, C4).

import { pick, type Rng } from "./rng";

/** No 0/O/1/I, so codes survive being read out loud or typed from a screenshot. */
export const CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
export const CODE_LENGTH = 6;

export function squadCode(rng: Rng): string {
  let s = "";
  for (let i = 0; i < CODE_LENGTH; i++) s += pick(rng, [...CODE_ALPHABET]);
  return s;
}

/** Uppercases, drops spaces/dashes; null if it can't be a code. */
export function normaliseCode(input: string): string | null {
  const c = input.toUpperCase().replace(/[\s-]/g, "");
  if (c.length !== CODE_LENGTH) return null;
  for (const ch of c) if (!CODE_ALPHABET.includes(ch)) return null;
  return c;
}

const FIRST = [
  "Maggi", "Midnight", "Last-Bench", "Overpacked", "Sleepless", "Chai-Powered", "Low-Battery",
  "Group-Chat", "Window-Seat", "Snack-Hoarding", "Late-Checkout", "Cheapest-Stay", "Wrong-Turn",
  "Sunrise-Trek", "One-Charger", "Power-Cut", "Lost-Luggage", "Back-Seat", "Two-Percent", "Unpacked",
] as const;
const SECOND = [
  "Survivors", "Tribe", "Nomads", "Wanderers", "Runaways", "Night Owls", "Backpackers",
  "Legends", "Rebels", "Defenders", "Gang", "Collective", "Crew", "Society",
] as const;

/** e.g. "The Low-Battery Nomads". The creator can re-roll; never free text. */
export function squadName(rng: Rng): string {
  return `The ${pick(rng, FIRST)} ${pick(rng, SECOND)}`;
}
