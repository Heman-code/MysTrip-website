// A tiny SQL interface so the game store runs on Neon (production, HTTP)
// and on PGlite (tests) with the exact same SQL. Parameters are always
// passed separately: no string building, no injection.

export type Row = Record<string, unknown>;

export interface Statement {
  text: string;
  params?: unknown[];
}

export interface GameSql {
  query<R extends Row = Row>(text: string, params?: unknown[]): Promise<R[]>;
  /** Runs the statements in order, in one transaction: all or nothing. */
  batch(statements: Statement[]): Promise<void>;
}

/** Error raised by the database's game guards (`RAISE EXCEPTION 'game:...'`) or a unique index. */
export class GameDbError extends Error {
  constructor(public readonly code: string, message?: string) {
    super(message ?? code);
  }
}

/** Normalises driver errors: 'game:squad_full' → GameDbError('squad_full'); 23505 → 'duplicate'. */
export function toGameDbError(err: unknown): unknown {
  const e = err as { message?: string; code?: string; constraint?: string };
  const m = e?.message?.match(/game:([a-z_]+)/);
  if (m) return new GameDbError(m[1], e.message);
  if (e?.code === "23505") return new GameDbError("duplicate", e.constraint ?? e.message);
  return err;
}

export async function guarded<T>(fn: () => Promise<T>): Promise<T> {
  try {
    return await fn();
  } catch (err) {
    throw toGameDbError(err);
  }
}

/** Production adapter: Neon over HTTP (works on Cloudflare Workers). */
export async function neonGameSql(connectionString: string): Promise<GameSql> {
  const { neon } = await import("@neondatabase/serverless");
  const sql = neon(connectionString);
  return {
    query: <R extends Row = Row>(text: string, params: unknown[] = []) =>
      guarded(async () => (await sql.query(text, params)) as R[]),
    batch: (statements) =>
      guarded(async () => {
        await sql.transaction(statements.map((s) => sql.query(s.text, s.params ?? [])));
      }),
  };
}
