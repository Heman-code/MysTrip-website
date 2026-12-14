// Game data access. SERVER ONLY.
//
// Every write that could race is a single statement (or one batched
// transaction) whose safety Postgres guarantees, backed by the guards in
// lib/db/migrations/0001_last_trip_standing.sql:
//   join / leave        → triggers lock the squad row and count fresh
//   lock / council / reveal → functions lock the squad row first
//   bite                → "set only if nobody is bitten" (re-checked on the latest row)
//   run state           → compare-and-swap on `version`
//   vote                → "set only if not voted yet, while the Council is open"
// No function here checks who the caller is: the API layer does that first.

import type { RunState } from "../engine/state";
import type { SquadResult, VoteTarget, DuoChoice } from "../engine/council";
import { newRun } from "../engine/state";
import { drawLocation } from "../engine/select";
import { squadCode, squadName } from "../engine/names";
import type { Rng } from "../engine/rng";
import { GameDbError, type GameSql } from "./sql";

export type SquadStatus = "forming" | "playing" | "council" | "revealed" | "expired";

/** The question (or scene) a run is currently on, stored so a refresh can't re-roll it. */
export interface IssuedQuestion {
  kind: "QUESTION" | "BITE";
  chapter: number;
  questionId: string;
  issuedAt: number;
  /** Server time after which an answer counts as "You froze." Null for the Bite (no timer). */
  deadline: number | null;
}

export interface SquadRow {
  id: string;
  code: string;
  name: string;
  creatorId: string;
  locationId: string;
  status: SquadStatus;
  bittenUserId: string | null;
  clues: string[] | null;
  result: SquadResult | null;
  lockedAt: number | null;
  councilOpenedAt: number | null;
  revealedAt: number | null;
  createdAt: number;
}

export interface MemberRow {
  id: string;
  squadId: string;
  userId: string;
  displayName: string;
  state: RunState;
  version: number;
  chapter: number;
  currentQuestion: IssuedQuestion | null;
  finishedAt: number | null;
  vote: VoteTarget | null;
  duoChoice: DuoChoice | null;
  shareHandle: string | null;
  shareClaimedAt: number | null;
  shareVerifiedAt: number | null;
  joinedAt: number;
  startedAt: number | null;
}

export interface SquadContext {
  squad: SquadRow;
  me: MemberRow;
  total: number;
  unfinished: number;
  answered: number;
  /** Question ids from the player's previous game (only when asked for). */
  seen: Set<string>;
}

const SQUAD_COLS = `id, code, name, creator_id AS "creatorId", location_id AS "locationId", status,
  bitten_user_id AS "bittenUserId", clues, result, locked_at AS "lockedAt",
  council_opened_at AS "councilOpenedAt", revealed_at AS "revealedAt", created_at AS "createdAt"`;

const MEMBER_COLS = `id, squad_id AS "squadId", user_id AS "userId", display_name AS "displayName",
  state, version, chapter, current_question AS "currentQuestion", finished_at AS "finishedAt",
  vote, duo_choice AS "duoChoice", share_handle AS "shareHandle", share_claimed_at AS "shareClaimedAt",
  share_verified_at AS "shareVerifiedAt", joined_at AS "joinedAt", started_at AS "startedAt"`;

/** Drivers return timestamps as Date or string, and jsonb as object or string. */
const ms = (v: unknown): number | null => (v == null ? null : new Date(v as string | Date).getTime());
const json = <T>(v: unknown): T => (typeof v === "string" ? (JSON.parse(v) as T) : (v as T));

function toSquad(r: Record<string, unknown>): SquadRow {
  return {
    ...(r as unknown as SquadRow),
    clues: r.clues == null ? null : json<string[]>(r.clues),
    result: r.result == null ? null : json<SquadResult>(r.result),
    lockedAt: ms(r.lockedAt),
    councilOpenedAt: ms(r.councilOpenedAt),
    revealedAt: ms(r.revealedAt),
    createdAt: ms(r.createdAt)!,
  };
}

function toMember(r: Record<string, unknown>): MemberRow {
  return {
    ...(r as unknown as MemberRow),
    state: json<RunState>(r.state),
    version: Number(r.version),
    chapter: Number(r.chapter),
    currentQuestion: r.currentQuestion == null ? null : json<IssuedQuestion>(r.currentQuestion),
    finishedAt: ms(r.finishedAt),
    shareClaimedAt: ms(r.shareClaimedAt),
    shareVerifiedAt: ms(r.shareVerifiedAt),
    joinedAt: ms(r.joinedAt)!,
    startedAt: ms(r.startedAt),
  };
}

export class GameStore {
  constructor(private readonly sql: GameSql) {}

  // ── Squads ────────────────────────────────────────────────────────────────

  /** New squad with a random location, code and name; the creator is its first member. */
  async createSquad(userId: string, displayName: string, rng: Rng): Promise<SquadRow> {
    const location = drawLocation(rng);
    const state = JSON.stringify(newRun(location.id));
    for (let attempt = 0; attempt < 5; attempt++) {
      const id = crypto.randomUUID();
      try {
        await this.sql.batch([
          {
            text: `INSERT INTO game_squads (id, code, name, creator_id, location_id) VALUES ($1, $2, $3, $4, $5)`,
            params: [id, squadCode(rng), squadName(rng), userId, location.id],
          },
          {
            text: `INSERT INTO game_members (squad_id, user_id, display_name, state) VALUES ($1, $2, $3, $4::jsonb)`,
            params: [id, userId, displayName, state],
          },
        ]);
        return (await this.getSquad(id))!;
      } catch (err) {
        // A code collision (~1 in a billion per squad) just tries another code.
        if (err instanceof GameDbError && err.code === "duplicate" && err.message.includes("code")) continue;
        throw err;
      }
    }
    throw new GameDbError("code_exhausted");
  }

  /**
   * Join by code. Throws GameDbError: not_found | squad_locked | squad_full.
   * Joining a squad you're already in is not an error.
   */
  async joinSquad(code: string, userId: string, displayName: string): Promise<{ squadId: string; already: boolean }> {
    const [sq] = await this.sql.query<{ id: string; locationId: string; status: SquadStatus; isMember: boolean }>(
      `SELECT s.id, s.location_id AS "locationId", s.status,
              EXISTS (SELECT 1 FROM game_members m WHERE m.squad_id = s.id AND m.user_id = $2) AS "isMember"
         FROM game_squads s WHERE s.code = $1`,
      [code, userId],
    );
    if (!sq) throw new GameDbError("not_found");
    if (sq.isMember) return { squadId: sq.id, already: true };
    if (sq.status !== "forming") throw new GameDbError("squad_locked");
    try {
      await this.sql.query(
        `INSERT INTO game_members (squad_id, user_id, display_name, state) VALUES ($1, $2, $3, $4::jsonb)`,
        [sq.id, userId, displayName, JSON.stringify(newRun(sq.locationId as RunState["locationId"]))],
      );
      return { squadId: sq.id, already: false };
    } catch (err) {
      if (err instanceof GameDbError && err.code === "duplicate") return { squadId: sq.id, already: true };
      throw err;
    }
  }

  /** Leave before the lock. The creator can't leave (disband instead). */
  async leaveSquad(squadId: string, userId: string): Promise<boolean> {
    const rows = await this.sql.query(
      `DELETE FROM game_members WHERE squad_id = $1 AND user_id = $2 RETURNING id`, [squadId, userId]);
    return rows.length === 1;
  }

  /** Creator deletes a squad that hasn't been locked. */
  async disbandSquad(squadId: string, userId: string): Promise<boolean> {
    const rows = await this.sql.query(
      `DELETE FROM game_squads WHERE id = $1 AND creator_id = $2 AND status = 'forming' RETURNING id`, [squadId, userId]);
    return rows.length === 1;
  }

  /** Creator re-rolls the generated name before the lock. */
  async renameSquad(squadId: string, userId: string, rng: Rng): Promise<string | null> {
    const [row] = await this.sql.query<{ name: string }>(
      `UPDATE game_squads SET name = $3 WHERE id = $1 AND creator_id = $2 AND status = 'forming' RETURNING name`,
      [squadId, userId, squadName(rng)]);
    return row?.name ?? null;
  }

  /** 'ok' | 'not_found' | 'not_creator' | 'not_forming' | 'too_few' */
  async lockSquad(squadId: string, userId: string): Promise<string> {
    const [row] = await this.sql.query<{ r: string }>(`SELECT game_lock_squad($1, $2) AS r`, [squadId, userId]);
    return row.r;
  }

  /**
   * Creator removes a locked member who never started (DESIGN-DECISIONS G8).
   * 'ok' | 'not_found' | 'not_creator' | 'not_playing' | 'is_creator' | 'not_member' | 'started' | 'too_soon' | 'too_few'
   */
  async removeIdleMember(squadId: string, creatorId: string, memberUserId: string, idleHours: number): Promise<string> {
    const [row] = await this.sql.query<{ r: string }>(
      `SELECT game_remove_idle_member($1, $2, $3, make_interval(hours => $4::int)) AS r`,
      [squadId, creatorId, memberUserId, idleHours]);
    return row.r;
  }

  /**
   * Everything one request needs, in ONE round trip (the database is far
   * from India, so round trips are what players feel): the squad, your
   * membership, member counts, and (when issuing a question) the question
   * ids from your previous game. Null if the squad doesn't exist or you're
   * not in it.
   */
  async loadContext(squadId: string, userId: string, withSeen: boolean): Promise<SquadContext | null> {
    const sq = SQUAD_COLS.split(",").map((c) => "s." + c.trim()).join(", ");
    const mm = MEMBER_COLS.split(/,(?![^(]*\))/).map((c) => {
      const [col, alias] = c.trim().split(/\s+AS\s+/i);
      return `m.${col} AS "m_${(alias ?? col).replace(/"/g, "")}"`;
    }).join(", ");
    const [r] = await this.sql.query(
      `SELECT ${sq}, ${mm},
              (SELECT count(*) FROM game_members x WHERE x.squad_id = s.id)::int AS "total",
              (SELECT count(*) FROM game_members x WHERE x.squad_id = s.id AND x.finished_at IS NULL)::int AS "unfinished",
              (SELECT count(*) FROM game_members x WHERE x.squad_id = s.id AND (x.vote IS NOT NULL OR x.duo_choice IS NOT NULL))::int AS "answered",
              CASE WHEN $3 THEN (SELECT p.state->'answers' FROM game_members p
                                  WHERE p.user_id = $2 AND p.id <> m.id AND p.started_at IS NOT NULL
                                  ORDER BY p.started_at DESC LIMIT 1) END AS "lastAnswers"
         FROM game_squads s JOIN game_members m ON m.squad_id = s.id AND m.user_id = $2
        WHERE s.id = $1`, [squadId, userId, withSeen]);
    if (!r) return null;
    const member: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(r)) if (k.startsWith("m_")) member[k.slice(2)] = v;
    const last = r.lastAnswers == null ? [] : json<{ questionId: string }[]>(r.lastAnswers);
    return {
      squad: toSquad(r),
      me: toMember(member),
      total: Number(r.total),
      unfinished: Number(r.unfinished),
      answered: Number(r.answered),
      seen: new Set(last.map((a) => a.questionId)),
    };
  }

  async getSquad(squadId: string): Promise<SquadRow | null> {
    const [r] = await this.sql.query(`SELECT ${SQUAD_COLS} FROM game_squads WHERE id = $1`, [squadId]);
    return r ? toSquad(r) : null;
  }

  async getMembers(squadId: string): Promise<MemberRow[]> {
    const rows = await this.sql.query(
      `SELECT ${MEMBER_COLS} FROM game_members WHERE squad_id = $1 ORDER BY joined_at, id`, [squadId]);
    return rows.map(toMember);
  }

  async getMembership(squadId: string, userId: string): Promise<MemberRow | null> {
    const [r] = await this.sql.query(
      `SELECT ${MEMBER_COLS} FROM game_members WHERE squad_id = $1 AND user_id = $2`, [squadId, userId]);
    return r ? toMember(r) : null;
  }

  /** The player's squads, newest first (for the lobby). */
  async listSquadsForUser(userId: string): Promise<(SquadRow & { memberCount: number })[]> {
    const rows = await this.sql.query(
      `SELECT ${SQUAD_COLS.split(",").map((c) => "s." + c.trim()).join(", ")},
              (SELECT count(*) FROM game_members x WHERE x.squad_id = s.id)::int AS "memberCount"
         FROM game_squads s JOIN game_members m ON m.squad_id = s.id
        WHERE m.user_id = $1 ORDER BY s.created_at DESC LIMIT 50`, [userId]);
    return rows.map((r) => ({ ...toSquad(r), memberCount: Number(r.memberCount) }));
  }

  /** Question ids from the player's most recently started game, to avoid repeats. */
  async lastGameQuestionIds(userId: string, exceptMemberId: string): Promise<Set<string>> {
    const [r] = await this.sql.query<{ state: unknown }>(
      `SELECT state FROM game_members WHERE user_id = $1 AND id <> $2 AND started_at IS NOT NULL
        ORDER BY started_at DESC LIMIT 1`, [userId, exceptMemberId]);
    if (!r) return new Set();
    return new Set(json<RunState>(r.state).answers.map((a) => a.questionId));
  }

  // ── Runs ──────────────────────────────────────────────────────────────────

  /**
   * Save a run only if nobody else saved it since we read it (two tabs, a
   * double tap). Returns the new version, or null if we lost the race —
   * the caller re-reads and returns what's stored.
   */
  async saveRun(memberId: string, expectedVersion: number, state: RunState, current: IssuedQuestion | null): Promise<number | null> {
    const [r] = await this.sql.query<{ version: number }>(
      `UPDATE game_members
          SET state = $3::jsonb, current_question = $4::jsonb, version = version + 1, chapter = $5::int,
              finished_at = CASE WHEN $5::int = 8 THEN coalesce(finished_at, now()) ELSE NULL END,
              started_at = coalesce(started_at, now())
        WHERE id = $1 AND version = $2
        RETURNING version`,
      [memberId, expectedVersion, JSON.stringify(state), current ? JSON.stringify(current) : null, state.chapter]);
    return r ? Number(r.version) : null;
  }

  /** At most one bite per squad: true only for the one caller that wins. */
  async claimBite(squadId: string, userId: string): Promise<boolean> {
    const rows = await this.sql.query(
      `UPDATE game_squads SET bitten_user_id = $2
        WHERE id = $1 AND bitten_user_id IS NULL AND status = 'playing' RETURNING id`, [squadId, userId]);
    return rows.length === 1;
  }

  // ── Council and reveal ────────────────────────────────────────────────────

  /** 'ok' | 'not_found' | 'not_playing' | 'unfinished' */
  async openCouncil(squadId: string, clues: string[]): Promise<string> {
    const [row] = await this.sql.query<{ r: string }>(
      `SELECT game_open_council($1, $2::jsonb) AS r`, [squadId, JSON.stringify(clues)]);
    return row.r;
  }

  /** Write-once vote while the Council is open. */
  async castVote(memberId: string, target: VoteTarget): Promise<boolean> {
    const rows = await this.sql.query(
      `UPDATE game_members SET vote = $2, voted_at = now()
        WHERE id = $1 AND vote IS NULL
          AND squad_id IN (SELECT id FROM game_squads WHERE status = 'council') RETURNING id`, [memberId, target]);
    return rows.length === 1;
  }

  /** Write-once duo answer while the Council is open. */
  async castDuo(memberId: string, choice: DuoChoice): Promise<boolean> {
    const rows = await this.sql.query(
      `UPDATE game_members SET duo_choice = $2
        WHERE id = $1 AND duo_choice IS NULL
          AND squad_id IN (SELECT id FROM game_squads WHERE status = 'council') RETURNING id`, [memberId, choice]);
    return rows.length === 1;
  }

  /**
   * Store the result once. `answers` = members who had voted / answered when
   * the result was computed. 'ok' | 'not_found' | 'already_revealed' | 'bad_status' | 'stale'
   */
  async reveal(squadId: string, result: SquadResult, answers: number, fromPlaying = false): Promise<string> {
    const [row] = await this.sql.query<{ r: string }>(
      `SELECT game_reveal($1, $2::jsonb, $3, $4) AS r`, [squadId, JSON.stringify(result), answers, fromPlaying]);
    return row.r;
  }

  // ── Sharing (draw bonus, decision #2) ─────────────────────────────────────

  /** Player says they shared the card from this Instagram handle. Only after the reveal. */
  async claimShare(memberId: string, handle: string): Promise<boolean> {
    const rows = await this.sql.query(
      `UPDATE game_members SET share_handle = $2, share_claimed_at = now()
        WHERE id = $1 AND share_verified_at IS NULL
          AND squad_id IN (SELECT id FROM game_squads WHERE status = 'revealed') RETURNING id`, [memberId, handle]);
    return rows.length === 1;
  }

  // ── Coupons ───────────────────────────────────────────────────────────────

  /**
   * The player's finisher coupon, issuing it if this is the first time we
   * ask. One statement: the unique (user, source) index makes a second
   * insert a no-op, so racing calls still produce exactly one coupon.
   */
  async finisherCoupon(userId: string, code: string, spec: { discountPercent: number; maxDiscountAmount: number }, source: string): Promise<{ code: string; used: boolean } | null> {
    const rows = await this.sql.query<{ code: string; used: boolean }>(
      `WITH ins AS (
         INSERT INTO coupons (user_id, code, type, discount_percent, max_discount_amount, source)
         VALUES ($1, $2, 'game_finisher', $3, $4, $5)
         ON CONFLICT (user_id, source) WHERE source IS NOT NULL DO NOTHING
         RETURNING code, is_used)
       SELECT code, coalesce(is_used, false) AS used FROM ins
       UNION ALL
       SELECT code, coalesce(is_used, false) FROM coupons WHERE user_id = $1 AND source = $5
       LIMIT 1`, [userId, code, spec.discountPercent, spec.maxDiscountAmount, source]);
    return rows[0] ?? null;
  }

  // ── Limits ────────────────────────────────────────────────────────────────

  /** How many squads the player is in that are still going, and how many they've created in total. */
  async squadCounts(userId: string): Promise<{ active: number; created: number }> {
    const [r] = await this.sql.query<{ active: number; created: number }>(
      `SELECT
         (SELECT count(*) FROM game_members m JOIN game_squads s ON s.id = m.squad_id
           WHERE m.user_id = $1 AND s.status IN ('forming', 'playing', 'council'))::int AS active,
         (SELECT count(*) FROM game_squads WHERE creator_id = $1)::int AS created`, [userId]);
    return { active: Number(r.active), created: Number(r.created) };
  }

  // ── Deadline ──────────────────────────────────────────────────────────────

  /** Squads whose Council window has run out, or (after the contest closes) every squad not yet revealed. */
  async squadsDueForDeadline(councilOlderThan: Date, contestClosed: boolean, limit = 200): Promise<{ id: string; status: SquadStatus }[]> {
    return this.sql.query<{ id: string; status: SquadStatus }>(
      `SELECT id, status FROM game_squads
        WHERE (status = 'council' AND council_opened_at <= $1)
           OR ($2 AND status IN ('forming', 'playing', 'council'))
        ORDER BY created_at LIMIT $3`, [councilOlderThan.toISOString(), contestClosed, limit]);
  }

  /** One squad that was never locked expires at the deadline. */
  async expireSquad(squadId: string): Promise<boolean> {
    const rows = await this.sql.query(`UPDATE game_squads SET status = 'expired' WHERE id = $1 AND status = 'forming' RETURNING id`, [squadId]);
    return rows.length === 1;
  }

  // ── Deadline (bulk) ───────────────────────────────────────────────────────

  /** 31 Dec 23:59: squads never locked expire. Returns how many. */
  async expireUnlocked(): Promise<number> {
    const rows = await this.sql.query(`UPDATE game_squads SET status = 'expired' WHERE status = 'forming' RETURNING id`);
    return rows.length;
  }
}
