"use client";
// The game pages are pre-built once (cheap to serve on the Workers Free plan)
// and proxy.ts rewrites /play and /play/<squad id> onto them. So the squad id
// and the ?join= code can't come from the server: they're read from the
// browser's address bar once the page is running. During the build (and the
// first, hydrating render) these return undefined/null; see the Next docs,
// "Avoid hydration mismatch with rewrites".

import { useSyncExternalStore } from "react";
import { usePathname } from "next/navigation";

const noop = () => () => {};

/** False while building/hydrating, true once the page runs in the browser. */
export function useHydrated(): boolean {
  return useSyncExternalStore(noop, () => true, () => false);
}

const JOIN_RE = /^[A-Za-z0-9]{6}$/;

/** The ?join= invite code: undefined until known, null when there isn't one. */
export function useJoinCode(): string | null | undefined {
  const hydrated = useHydrated();
  if (!hydrated) return undefined;
  const v = new URLSearchParams(window.location.search).get("join");
  return v && JOIN_RE.test(v) ? v.toUpperCase() : null;
}

/** /play/<id> → id (null until known). Follows client-side navigation between squads. */
export function useSquadId(): string | null {
  const hydrated = useHydrated();
  const path = usePathname();
  return hydrated ? (path.split("/")[2] ?? "") : null;
}
