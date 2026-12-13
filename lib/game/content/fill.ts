// Placeholder filling. `{key}` inserts vars.key; `{Key}` inserts it with the
// first letter capitalised. An unknown placeholder throws, so a typo in the
// content can never reach a player as a literal "{stret}".

import type { LocationRow } from "./locations";

export type Vars = Record<string, string | number>;

const PLACEHOLDER = /\{([A-Za-z_]+)\}/g;

export class UnknownPlaceholderError extends Error {
  constructor(public readonly key: string, public readonly template: string) {
    super(`Unknown placeholder {${key}} in: ${template}`);
  }
}

export function placeholdersIn(template: string): string[] {
  return [...template.matchAll(PLACEHOLDER)].map((m) => m[1]);
}

export function fill(template: string, vars: Vars): string {
  return template.replace(PLACEHOLDER, (_, key: string) => {
    if (key in vars) return String(vars[key]);
    const lower = key[0].toLowerCase() + key.slice(1);
    if (key !== lower && lower in vars) {
      const v = String(vars[lower]);
      return v.charAt(0).toUpperCase() + v.slice(1);
    }
    throw new UnknownPlaceholderError(key, template);
  });
}

/** The location's placeholders, including the host's pronouns. */
export function locationVars(loc: LocationRow): Vars {
  const she = loc.hostPronoun === "she";
  return {
    ...loc.fill,
    he: she ? "she" : "he",
    his: she ? "her" : "his",
    him: she ? "her" : "him",
  };
}

/** "a" or "an" + noun, for "You packed {item_name}". */
export function withArticle(noun: string): string {
  if (/^(nothing|something|some )/i.test(noun)) return noun;
  return /^[aeiou]/i.test(noun) ? `an ${noun}` : `a ${noun}`;
}
