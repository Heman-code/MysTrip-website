"use client";
// Browser side of /api/play/*. Retries network failures and rate limits with
// backoff (slow 3G, a tunnel, a lift), so a flaky connection pauses the game
// instead of breaking it. Game writes are idempotent on the server, so a
// retried request can never count twice.

import type { AnswerView, CouncilView, RevealResponse, SquadListItem, SquadView, TurnView } from "@/lib/game/service/service";

export type { AnswerView, CouncilView, RevealResponse, SquadListItem, SquadView, TurnView };

export class ApiError extends Error {
  constructor(public status: number, public code: string, message: string) {
    super(message);
  }
}

type Listener = (state: { offline: boolean; paused?: boolean }) => void;
const listeners = new Set<Listener>();
/** Lets the game show a "Reconnecting…" strip while requests are being retried. */
export function onConnection(fn: Listener): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}
const announce = (offline: boolean, paused = false) => listeners.forEach((l) => l({ offline, paused }));

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function call<T>(method: "GET" | "POST", path: string, body?: unknown): Promise<T> {
  let wait = 800;
  for (let attempt = 0; ; attempt++) {
    let res: Response;
    try {
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), 20_000);
      res = await fetch(`/api/play${path}`, {
        method,
        cache: "no-store",
        headers: body === undefined ? undefined : { "content-type": "application/json" },
        body: body === undefined ? undefined : JSON.stringify(body),
        signal: ctrl.signal,
      }).finally(() => clearTimeout(timer));
    } catch {
      // Offline or timed out: keep trying (the server keeps the game exactly where it was).
      announce(true);
      await sleep(wait);
      wait = Math.min(wait * 1.6, 6000);
      continue;
    }
    const data = await res.json().catch(() => ({}));
    if (res.ok) {
      if (attempt > 0) announce(false);
      return data as T;
    }
    if (res.status === 503 && data.code === "paused") {
      // Kill switch on: wait it out (however long), then carry on exactly where we were.
      announce(true, true);
      await sleep(15_000);
      continue;
    }
    if ((res.status === 429 || res.status === 503) && attempt < 6) {
      announce(true);
      await sleep(wait);
      wait = Math.min(wait * 1.6, 6000);
      continue;
    }
    announce(false);
    if (res.status === 401) {
      // Session expired mid-game: a full page load to the login page (the game resumes after).
      window.location.replace(`/auth/login?callbackUrl=${encodeURIComponent(window.location.pathname + window.location.search)}`);
    }
    throw new ApiError(res.status, data.code ?? "error", data.error ?? "Something went wrong.");
  }
}

export const playApi = {
  listSquads: () => call<SquadListItem[]>("GET", "/squads"),
  createSquad: () => call<SquadView>("POST", "/squads"),
  joinSquad: (code: string) => call<SquadView>("POST", "/squads/join", { code }),
  squad: (id: string) => call<SquadView>("GET", `/squads/${id}`),
  squadAction: (id: string, action: "lock" | "leave" | "disband" | "rename" | "remove", memberId?: string) =>
    call<SquadView | { ok: true }>("POST", `/squads/${id}`, { action, memberId }),
  turn: (id: string) => call<TurnView>("GET", `/squads/${id}/turn`),
  start: (id: string, chapter: number) => call<TurnView>("POST", `/squads/${id}/turn`, { start: chapter }),
  answer: (id: string, questionId: string, choice: "A" | "B" | "C" | "D" | "TIMEOUT") =>
    call<AnswerView>("POST", `/squads/${id}/turn`, { questionId, choice }),
  bite: (id: string, bite: "CONFESSED" | "HIDDEN") => call<AnswerView>("POST", `/squads/${id}/turn`, { bite }),
  council: (id: string) => call<CouncilView>("GET", `/squads/${id}/council`),
  vote: (id: string, vote: string) => call<{ revealed: boolean; council: CouncilView | null }>("POST", `/squads/${id}/council`, { vote }),
  reveal: (id: string) => call<RevealResponse>("GET", `/squads/${id}/reveal`),
  claimShare: (id: string, instagram: string) => call<{ ok: true }>("POST", `/squads/${id}/reveal`, { instagram }),
};
