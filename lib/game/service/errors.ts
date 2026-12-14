// Errors the API turns into HTTP responses. The message is safe to show.

export type GameErrorCode =
  | "not_found"        // no such squad, or you're not in it (same answer: no probing)
  | "profile_required" // finish the contest profile first
  | "not_open"         // before the contest starts
  | "closed"           // after 31 Dec 23:59
  | "too_many_squads"
  | "squad_full"
  | "squad_locked"
  | "not_creator"
  | "too_few"
  | "bad_request"
  | "wrong_question"   // answering a question you weren't given
  | "conflict"         // lost a race; re-read and retry
  | "not_now";         // right request, wrong moment (e.g. voting before the Council)

const STATUS: Record<GameErrorCode, number> = {
  not_found: 404, profile_required: 403, not_open: 403, closed: 403, too_many_squads: 429,
  squad_full: 409, squad_locked: 409, not_creator: 403, too_few: 409, bad_request: 400,
  wrong_question: 409, conflict: 409, not_now: 409,
};

export class GameError extends Error {
  readonly status: number;
  constructor(public readonly code: GameErrorCode, message: string) {
    super(message);
    this.status = STATUS[code];
  }
}

export const notFound = () => new GameError("not_found", "Squad not found.");
