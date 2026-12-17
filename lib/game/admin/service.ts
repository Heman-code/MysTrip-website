// Admin side of Last Trip Standing: counts, squads, share-claim review,
// eligibility export, the 1 January draw and prize coupons. SERVER ONLY.
//
// The draw runs one prize at a time, because the chits are picked live on
// Instagram and a past winner can't win again:
//   draw(rank)         picks a squad (recorded seed + candidate list)
//   recordWinner(rank) the name pulled from that squad's chits
//   confirmWinner      after the college ID check
//   declineWinner      can't travel / ID check failed: pick another chit
//   redraw(rank)       only when that squad has no chits left (G14)
//   issuePrizeCoupons  winner + the squad's other eligible members (G11)
// Everything is guarded in SQL (WHERE … IS NULL), so a double click or two
// admins at once can't apply a step twice.

import type { GameSql } from "../store/sql";
import { GameDbError } from "../store/sql";
import { GameError } from "../service/errors";
import { MUJ_COLLEGE } from "../profile";
import { FINISHER, FINISHER_SOURCE, PRIZES, couponCode, prizeSource, type CouponSpec } from "../prizes";
import { couponLabel } from "../../coupon-label";
import { squadStory, type SquadStory, type StoryMemberRow, type StorySquadRow } from "./story";
import { buildEntries, candidates, drawLabel, newSeed, pickSquad, type Candidate, type Chit, type SquadEntry } from "./draw";

export type Rank = 1 | 2 | 3;
const RANKS: Rank[] = [1, 2, 3];

interface DrawNotes {
  /** The squad's chits when it was drawn. */
  chits: Chit[];
  /** Picked, then couldn't take the prize. */
  declined: { userId: string; name: string; reason: string; at: string; by: string }[];
  /** Squads drawn for this rank before a redraw, with what they were drawn from. */
  previous: { squadId: string; seed: string; pool: Candidate[]; at: string; declined: DrawNotes["declined"] }[];
}

interface DrawRow {
  rank: Rank;
  squadId: string;
  seed: string;
  pool: Candidate[];
  drawnBy: string;
  drawnAt: string;
  winnerUserId: string | null;
  winnerConfirmedAt: string | null;
  notes: DrawNotes;
}

export interface DrawResult {
  squadId: string;
  squadName: string;
  squadCode: string;
  chits: Chit[];
  seed: string;
  label: string;
  pool: Candidate[];
  totalEntries: number;
}

export class AdminService {
  constructor(
    private readonly sql: GameSql,
    private readonly now: () => number,
    private readonly closesAt: number,
  ) {}

  // ── Overview ─────────────────────────────────────────────────────────────

  async stats() {
    const [counts] = await this.sql.query<{
      profiles: number; mujProfiles: number; players: number; finishers: number; runsStarted: number; runsFinished: number;
      sharesPending: number; sharesVerified: number; coupons: number; couponsUsed: number;
    }>(
      `SELECT
         (SELECT count(*) FROM users WHERE whatsapp IS NOT NULL)::int AS profiles,
         (SELECT count(*) FROM users WHERE whatsapp IS NOT NULL AND college = $1 AND registration_no IS NOT NULL)::int AS "mujProfiles",
         (SELECT count(DISTINCT user_id) FROM game_members)::int AS players,
         (SELECT count(DISTINCT user_id) FROM game_members WHERE finished_at IS NOT NULL)::int AS finishers,
         (SELECT count(*) FROM game_members WHERE started_at IS NOT NULL)::int AS "runsStarted",
         (SELECT count(*) FROM game_members WHERE finished_at IS NOT NULL)::int AS "runsFinished",
         (SELECT count(*) FROM game_members WHERE share_claimed_at IS NOT NULL AND share_verified_at IS NULL)::int AS "sharesPending",
         (SELECT count(*) FROM game_members WHERE share_verified_at IS NOT NULL)::int AS "sharesVerified",
         (SELECT count(*) FROM coupons WHERE source LIKE 'lts:%')::int AS coupons,
         (SELECT count(*) FROM coupons WHERE source LIKE 'lts:%' AND is_used)::int AS "couponsUsed"`, [MUJ_COLLEGE]);
    const byStatus = await this.sql.query<{ status: string; n: number }>(`SELECT status, count(*)::int AS n FROM game_squads GROUP BY status`);
    const titles = await this.sql.query<{ title: string; n: number }>(
      `SELECT result->>'title' AS title, count(*)::int AS n FROM game_squads WHERE status = 'revealed' GROUP BY 1 ORDER BY 2 DESC`);
    return {
      ...counts,
      squads: Object.fromEntries(byStatus.map((r) => [r.status, r.n])) as Record<string, number>,
      titles,
      contestClosesAt: this.closesAt,
    };
  }

  /** Latest 200 squads with their players' names. `q` matches a squad code, a squad name or a player's name. */
  async squads(filter: { status?: string; code?: string; q?: string } = {}) {
    const status = ["forming", "playing", "council", "revealed", "expired"].includes(filter.status ?? "") ? filter.status! : null;
    const code = filter.code ? filter.code.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 6) : null;
    const q = (filter.q ?? "").trim().slice(0, 40);
    const like = q ? `%${q.replace(/[\\%_]/g, (c) => `\\${c}`)}%` : null;
    return this.sql.query<{
      id: string; code: string; name: string; status: string; location: string; title: string | null;
      members: number; finished: number; players: string[]; createdAt: string; revealedAt: string | null;
    }>(
      `SELECT s.id, s.code, s.name, s.status, s.location_id AS location, s.result->>'title' AS title,
              count(m.id)::int AS members, count(m.finished_at)::int AS finished,
              coalesce(array_agg(m.display_name ORDER BY m.joined_at) FILTER (WHERE m.id IS NOT NULL), '{}') AS players,
              s.created_at AS "createdAt", s.revealed_at AS "revealedAt"
         FROM game_squads s LEFT JOIN game_members m ON m.squad_id = s.id
        WHERE ($1::text IS NULL OR s.status = $1) AND ($2::text IS NULL OR s.code = $2)
          AND ($3::text IS NULL OR s.code ILIKE $3 OR s.name ILIKE $3 OR EXISTS (
                SELECT 1 FROM game_members mm JOIN users uu ON uu.id = mm.user_id
                 WHERE mm.squad_id = s.id AND (mm.display_name ILIKE $3 OR uu.full_name ILIKE $3)))
        GROUP BY s.id ORDER BY s.created_at DESC LIMIT 200`, [status, code, like]);
  }

  /** One squad, player by player: who died, who was bitten, who lied, who voted for whom. */
  async squadStory(id: unknown): Promise<SquadStory> {
    if (typeof id !== "string" || !UUID.test(id)) throw new GameError("not_found", "No such squad.");
    const [squads, members] = await Promise.all([
      this.sql.query<StorySquadRow>(
        `SELECT id, code, name, status, location_id AS "locationId", creator_id AS "creatorId", result,
                created_at AS "createdAt", locked_at AS "lockedAt", revealed_at AS "revealedAt"
           FROM game_squads WHERE id = $1`, [id]),
      this.sql.query<StoryMemberRow>(
        `SELECT m.id, m.user_id AS "userId", m.display_name AS "displayName", u.full_name AS "fullName", m.state,
                m.finished_at AS "finishedAt", m.started_at AS "startedAt", m.vote, m.duo_choice AS "duoChoice",
                m.share_handle AS "shareHandle", (m.share_verified_at IS NOT NULL) AS "shareVerified"
           FROM game_members m JOIN users u ON u.id = m.user_id
          WHERE m.squad_id = $1 ORDER BY m.joined_at`, [id]),
    ]);
    if (!squads[0]) throw new GameError("not_found", "No such squad.");
    return squadStory(squads[0], members);
  }

  // ── Instagram share claims ───────────────────────────────────────────────

  async shareClaims() {
    return this.sql.query<{ memberId: string; handle: string; player: string; squad: string; code: string; claimedAt: string; verifiedAt: string | null; verifiedBy: string | null }>(
      `SELECT m.id AS "memberId", m.share_handle AS handle, m.display_name AS player, s.name AS squad, s.code,
              m.share_claimed_at AS "claimedAt", m.share_verified_at AS "verifiedAt", m.share_verified_by AS "verifiedBy"
         FROM game_members m JOIN game_squads s ON s.id = m.squad_id
        WHERE m.share_claimed_at IS NOT NULL
        ORDER BY (m.share_verified_at IS NOT NULL), m.share_claimed_at
        LIMIT 500`);
  }

  /** Tick (seen the story) or reject (not found: the player can claim again). Closed once the draw starts. */
  async reviewShare(memberId: unknown, ok: unknown, admin: string): Promise<void> {
    if (typeof memberId !== "string" || !UUID.test(memberId) || typeof ok !== "boolean") throw new GameError("bad_request", "Bad request.");
    if (await this.drawStarted()) throw new GameError("not_now", "The draw has started, so entries are fixed.");
    const rows = ok
      ? await this.sql.query(`UPDATE game_members SET share_verified_at = now(), share_verified_by = $2
                                WHERE id = $1 AND share_claimed_at IS NOT NULL AND share_verified_at IS NULL RETURNING id`, [memberId, admin])
      : await this.sql.query(`UPDATE game_members SET share_handle = NULL, share_claimed_at = NULL
                                WHERE id = $1 AND share_claimed_at IS NOT NULL AND share_verified_at IS NULL RETURNING id`, [memberId]);
    if (rows.length !== 1) throw new GameError("not_now", "That claim was already reviewed.");
  }

  // ── Eligibility ──────────────────────────────────────────────────────────

  async entries(): Promise<SquadEntry[]> {
    const [squads, members, users] = await Promise.all([this.sql.query<{ id: string; name: string; revealedAt: string; stays: string[] }>(
      `SELECT id, name, revealed_at AS "revealedAt", result->'stays' AS stays
         FROM game_squads WHERE status = 'revealed' AND result IS NOT NULL`),
    this.sql.query<{ memberId: string; squadId: string; userId: string; name: string; finished: boolean; shareVerified: boolean }>(
      `SELECT m.id AS "memberId", m.squad_id AS "squadId", m.user_id AS "userId", m.display_name AS name,
              m.finished_at IS NOT NULL AS finished, m.share_verified_at IS NOT NULL AS "shareVerified"
         FROM game_members m JOIN game_squads s ON s.id = m.squad_id WHERE s.status = 'revealed'`),
    this.sql.query<{ userId: string; college: string | null; registrationNo: string | null }>(
      `SELECT id AS "userId", college, registration_no AS "registrationNo" FROM users
        WHERE id IN (SELECT m.user_id FROM game_members m JOIN game_squads s ON s.id = m.squad_id WHERE s.status = 'revealed')`)]);
    return buildEntries(
      squads.map((s) => ({ id: s.id, name: s.name, revealedAt: new Date(s.revealedAt).getTime(), stays: s.stays ?? [] })),
      members, users);
  }

  /** One row per member of every revealed squad: who is on the chits and why not. */
  async eligibilityCsv(): Promise<string> {
    const entries = await this.entries();
    const codes = new Map((await this.sql.query<{ id: string; code: string }>(`SELECT id, code FROM game_squads WHERE status = 'revealed'`)).map((r) => [r.id, r.code]));
    const regs = new Map((await this.sql.query<{ id: string; reg: string | null }>(
      `SELECT id, registration_no AS reg FROM users WHERE id IN (SELECT user_id FROM game_members)`)).map((r) => [r.id, r.reg]));
    const lines = [["squad_code", "squad_name", "entries", "verified_shares", "in_draw", "player", "registration_no", "status"].join(",")];
    for (const e of entries.sort((a, b) => a.name.localeCompare(b.name))) {
      const inDraw = e.chits.length > 0 ? "yes" : "no";
      const rows: [Chit, string][] = [
        ...e.chits.map((c): [Chit, string] => [c, "on chits"]),
        ...e.eligible.filter((c) => !e.chits.some((x) => x.userId === c.userId)).map((c): [Chit, string] => [c, "eligible, not MUJ"]),
        ...e.capped.map((c): [Chit, string] => [c, "over 5-squad cap"]),
      ];
      if (rows.length === 0) lines.push([codes.get(e.squadId) ?? "", e.name, e.entries, e.shares, inDraw, "", "", "nobody eligible"].map(csv).join(","));
      for (const [c, why] of rows) lines.push([codes.get(e.squadId) ?? "", e.name, e.entries, e.shares, inDraw, c.name, regs.get(c.userId) ?? "", why].map(csv).join(","));
    }
    return lines.join("\n") + "\n";
  }

  // ── The draw ─────────────────────────────────────────────────────────────

  async drawState() {
    // Independent reads, in parallel (each is a round trip to the database).
    const [rows, entries, squadRows, contactRows, couponRows, ready] = await Promise.all([
      this.draws(),
      this.entries(),
      this.sql.query<{ id: string; code: string; name: string }>(
        `SELECT id, code, name FROM game_squads WHERE id IN (SELECT squad_id FROM game_draws)`),
      this.sql.query<{ id: string; name: string; email: string; whatsapp: string | null; reg: string | null; college: string | null }>(
        `SELECT id, full_name AS name, email, whatsapp, registration_no AS reg, college FROM users
          WHERE id IN (SELECT winner_user_id FROM game_draws WHERE winner_user_id IS NOT NULL)`),
      this.sql.query<{ source: string; code: string; name: string; used: boolean; pct: number; cap: string }>(
        `SELECT c.source, c.code, u.full_name AS name, coalesce(c.is_used, false) AS used, c.discount_percent AS pct, c.max_discount_amount::text AS cap
           FROM coupons c JOIN users u ON u.id = c.user_id WHERE c.source LIKE 'lts:draw:%' ORDER BY c.source DESC, u.full_name`),
      this.readyForFinalDraw(),
    ]);
    const byId = new Map(entries.map((e) => [e.squadId, e]));
    const squadInfo = new Map(squadRows.map((r) => [r.id, r]));
    const contacts = new Map(contactRows.map((r) => [r.id, r]));
    const coupons = couponRows.map(({ pct, cap, ...c }) => ({ ...c, label: couponLabel(pct, Number(cap)) }));
    const pool = candidates(entries, new Set(), new Set());
    return {
      ready,
      pool: { squads: pool.length, entries: pool.reduce((t, c) => t + c.entries, 0) },
      ranks: RANKS.map((rank) => {
        const r = rows.find((x) => x.rank === rank);
        const otherWinners = new Set(rows.filter((x) => x.rank !== rank && x.winnerUserId).map((x) => x.winnerUserId!));
        const declined = new Set(r?.notes.declined.map((d) => d.userId) ?? []);
        return {
          rank,
          prize: PRIZES[rank].title,
          drawn: r ? {
            squad: squadInfo.get(r.squadId) ?? { id: r.squadId, code: "", name: "" },
            entries: byId.get(r.squadId)?.entries ?? null,
            seed: r.seed,
            label: drawLabel(rank, r.notes.previous.length),
            poolSize: r.pool.length,
            totalEntries: r.pool.reduce((t, c) => t + c.entries, 0),
            drawnAt: r.drawnAt,
            drawnBy: r.drawnBy,
            chits: r.notes.chits.map((c) => ({
              ...c,
              status: c.userId === r.winnerUserId ? "winner" : declined.has(c.userId) ? "declined" : otherWinners.has(c.userId) ? "won another prize" : "in",
            })),
            declined: r.notes.declined,
            redraws: r.notes.previous.length,
            winner: r.winnerUserId ? { ...contacts.get(r.winnerUserId), confirmedAt: r.winnerConfirmedAt } : null,
            coupons: coupons.filter((c) => c.source.startsWith(`lts:draw:${rank}:`)),
          } : null,
        };
      }),
    };
  }

  /**
   * Draw the squad for a prize. dryRun computes the same pick from live data
   * without storing anything (for practice before 1 January).
   */
  async draw(rank: unknown, admin: string, dryRun: boolean): Promise<DrawResult> {
    const r = asRank(rank);
    if (!dryRun) {
      const ready = await this.readyForFinalDraw();
      if (!ready.ok) throw new GameError("not_now", ready.reason);
    }
    const rows = await this.draws();
    if (!dryRun && rows.some((x) => x.rank === r)) throw new GameError("not_now", `Prize ${r} has already been drawn.`);
    for (const earlier of RANKS.filter((x) => x < r)) {
      const row = rows.find((x) => x.rank === earlier);
      if (!dryRun && !row?.winnerUserId) throw new GameError("not_now", `Finish prize ${earlier} first: draw it and record the winner.`);
    }
    const entries = await this.entries();
    const pool = candidates(entries, drawnSquads(rows), winners(rows));
    if (pool.length === 0) throw new GameError("not_now", "No squads left to draw.");
    const seed = newSeed();
    const label = drawLabel(r);
    const squadId = await pickSquad(pool, seed, label);
    const entry = entries.find((e) => e.squadId === squadId)!;
    const chits = entry.chits.filter((c) => !winners(rows).has(c.userId));

    if (!dryRun) {
      const notes: DrawNotes = { chits, declined: [], previous: [] };
      const ins = await this.sql.query(
        `INSERT INTO game_draws (prize_rank, squad_id, seed, pool, drawn_by, notes)
         VALUES ($1, $2, $3, $4::jsonb, $5, $6) ON CONFLICT (prize_rank) DO NOTHING RETURNING id`,
        [r, squadId, seed, JSON.stringify(pool), admin, JSON.stringify(notes)]);
      if (ins.length !== 1) throw new GameError("not_now", `Prize ${r} has already been drawn.`);
    }
    const [sq] = await this.sql.query<{ code: string; name: string }>(`SELECT code, name FROM game_squads WHERE id = $1`, [squadId]);
    return { squadId, squadName: sq.name, squadCode: sq.code, chits, seed, label, pool, totalEntries: pool.reduce((t, c) => t + c.entries, 0) };
  }

  /** The name pulled from the drawn squad's chits, live. */
  async recordWinner(rank: unknown, userId: unknown): Promise<void> {
    const r = asRank(rank);
    if (typeof userId !== "string" || !UUID.test(userId)) throw new GameError("bad_request", "Pick a name from the chits.");
    const rows = await this.draws();
    const row = rows.find((x) => x.rank === r);
    if (!row) throw new GameError("not_now", `Draw prize ${r} first.`);
    if (!row.notes.chits.some((c) => c.userId === userId)) throw new GameError("bad_request", "That name isn't on this squad's chits.");
    if (row.notes.declined.some((d) => d.userId === userId)) throw new GameError("bad_request", "That player already declined this prize.");
    if (winners(rows).has(userId)) throw new GameError("bad_request", "That player has already won a prize.");
    const up = await this.sql.query(`UPDATE game_draws SET winner_user_id = $2 WHERE prize_rank = $1 AND winner_user_id IS NULL RETURNING id`, [r, userId]);
    if (up.length !== 1) throw new GameError("not_now", "A winner is already recorded for this prize.");
  }

  /** College ID checked and the winner can travel: final. */
  async confirmWinner(rank: unknown): Promise<void> {
    const r = asRank(rank);
    const up = await this.sql.query<{ winner: string }>(
      `UPDATE game_draws SET winner_confirmed_at = now()
        WHERE prize_rank = $1 AND winner_user_id IS NOT NULL AND winner_confirmed_at IS NULL RETURNING winner_user_id AS winner`, [r]);
    if (up.length !== 1) throw new GameError("not_now", "Record a winner first (or it's already confirmed).");
    await this.sql.query(`UPDATE users SET college_verified_at = coalesce(college_verified_at, now()) WHERE id = $1`, [up[0].winner]);
  }

  /** The winner can't take it (can't travel 14–17 Jan, or the ID check failed): back to the chits. */
  async declineWinner(rank: unknown, reason: unknown, admin: string): Promise<void> {
    const r = asRank(rank);
    const why = typeof reason === "string" ? reason.trim().slice(0, 200) : "";
    if (!why) throw new GameError("bad_request", "Say why (it's kept with the draw record).");
    const row = (await this.draws()).find((x) => x.rank === r);
    if (!row?.winnerUserId) throw new GameError("not_now", "There's no winner to decline.");
    if (await this.prizeCouponsIssued(r)) throw new GameError("not_now", "Coupons for this prize are already issued.");
    const name = row.notes.chits.find((c) => c.userId === row.winnerUserId)?.name ?? "";
    const notes: DrawNotes = { ...row.notes, declined: [...row.notes.declined, { userId: row.winnerUserId, name, reason: why, at: new Date(this.now()).toISOString(), by: admin }] };
    const up = await this.sql.query(
      `UPDATE game_draws SET winner_user_id = NULL, winner_confirmed_at = NULL, notes = $3
        WHERE prize_rank = $1 AND winner_user_id = $2 RETURNING id`, [r, row.winnerUserId, JSON.stringify(notes)]);
    if (up.length !== 1) throw new GameError("not_now", "Something changed at the same moment. Reload.");
  }

  /** G14: nobody left on the drawn squad's chits → draw the next squad for this prize. */
  async redraw(rank: unknown, admin: string): Promise<DrawResult> {
    const r = asRank(rank);
    const rows = await this.draws();
    const row = rows.find((x) => x.rank === r);
    if (!row) throw new GameError("not_now", `Draw prize ${r} first.`);
    if (row.winnerUserId) throw new GameError("not_now", "This prize has a winner.");
    const won = winners(rows);
    const declined = new Set(row.notes.declined.map((d) => d.userId));
    if (row.notes.chits.some((c) => !declined.has(c.userId) && !won.has(c.userId))) {
      throw new GameError("not_now", "There are still names on this squad's chits. Pick one of them first.");
    }
    const entries = await this.entries();
    const pool = candidates(entries, drawnSquads(rows), won);
    if (pool.length === 0) throw new GameError("not_now", "No squads left to draw.");
    const seed = newSeed();
    const label = drawLabel(r, row.notes.previous.length + 1);
    const squadId = await pickSquad(pool, seed, label);
    const chits = entries.find((e) => e.squadId === squadId)!.chits.filter((c) => !won.has(c.userId));
    const notes: DrawNotes = {
      chits,
      declined: [],
      previous: [...row.notes.previous, { squadId: row.squadId, seed: row.seed, pool: row.pool, at: row.drawnAt, declined: row.notes.declined }],
    };
    const up = await this.sql.query(
      `UPDATE game_draws SET squad_id = $2, seed = $3, pool = $4::jsonb, drawn_by = $5, drawn_at = now(), notes = $6
        WHERE prize_rank = $1 AND squad_id = $7 AND winner_user_id IS NULL RETURNING id`,
      [r, squadId, seed, JSON.stringify(pool), admin, JSON.stringify(notes), row.squadId]);
    if (up.length !== 1) throw new GameError("not_now", "Something changed at the same moment. Reload.");
    const [sq] = await this.sql.query<{ code: string; name: string }>(`SELECT code, name FROM game_squads WHERE id = $1`, [squadId]);
    return { squadId, squadName: sq.name, squadCode: sq.code, chits, seed, label, pool, totalEntries: pool.reduce((t, c) => t + c.entries, 0) };
  }

  /**
   * Prize coupons: the confirmed winner's, and one for every other name that
   * was on the squad's chits (G11). Prizes 1–2 only work on the prize trip.
   * Safe to repeat: one coupon per player per prize source.
   */
  async issuePrizeCoupons(rank: unknown, tripId: unknown): Promise<{ name: string; code: string; label: string }[]> {
    const r = asRank(rank);
    const row = (await this.draws()).find((x) => x.rank === r);
    if (!row?.winnerUserId || !row.winnerConfirmedAt) throw new GameError("not_now", "Confirm the winner first.");
    const prize = PRIZES[r];
    let trip: string | null = null;
    if (prize.winner.prizeTripOnly) {
      if (typeof tripId !== "string" || !UUID.test(tripId)) throw new GameError("bad_request", "Choose the prize trip.");
      const [t] = await this.sql.query<{ id: string }>(`SELECT id FROM trips WHERE id = $1`, [tripId]);
      if (!t) throw new GameError("bad_request", "That trip doesn't exist.");
      trip = t.id;
    }
    await this.issue(row.winnerUserId, prize.winner, prizeSource(r, "winner"), "game_prize", prize.winner.prizeTripOnly ? trip : null, "LTSWIN");
    for (const c of row.notes.chits) {
      if (c.userId !== row.winnerUserId) await this.issue(c.userId, prize.squad, prizeSource(r, "squad"), "game_prize", null, "LTSWIN");
    }
    return (await this.sql.query<{ name: string; code: string; pct: number; cap: string }>(
      `SELECT u.full_name AS name, c.code, c.discount_percent AS pct, c.max_discount_amount::text AS cap
         FROM coupons c JOIN users u ON u.id = c.user_id WHERE c.source LIKE $1 ORDER BY c.source DESC, u.full_name`, [`lts:draw:${r}:%`]))
      .map((x) => ({ name: x.name, code: x.code, label: couponLabel(x.pct, Number(x.cap)) }));
  }

  /** Safety net for the automatic Rs 100 coupon: issues it to any finisher who doesn't have one. */
  async issueFinisherCoupons(): Promise<number> {
    const missing = await this.sql.query<{ id: string }>(
      `SELECT DISTINCT m.user_id AS id FROM game_members m
        WHERE m.finished_at IS NOT NULL
          AND NOT EXISTS (SELECT 1 FROM coupons c WHERE c.user_id = m.user_id AND c.source = $1)
        LIMIT 2000`, [FINISHER_SOURCE]);
    let n = 0;
    for (const u of missing) if (await this.issue(u.id, FINISHER, FINISHER_SOURCE, "game_finisher", null, "LTS")) n++;
    return n;
  }

  // ── Helpers ──────────────────────────────────────────────────────────────

  private async issue(userId: string, spec: CouponSpec, source: string, type: "game_finisher" | "game_prize", tripId: string | null, prefix: "LTS" | "LTSWIN"): Promise<boolean> {
    for (let i = 0; i < 3; i++) {
      try {
        const rows = await this.sql.query(
          `INSERT INTO coupons (user_id, code, type, discount_percent, max_discount_amount, trip_id, source)
           VALUES ($1, $2, $3::coupon_type, $4, $5, $6, $7)
           ON CONFLICT (user_id, source) WHERE source IS NOT NULL DO NOTHING RETURNING id`,
          [userId, couponCode(prefix), type, spec.discountPercent, spec.maxDiscountAmount, tripId, source]);
        return rows.length === 1;
      } catch (e) {
        if (!(e instanceof GameDbError && e.code === "duplicate")) throw e; // code clash: try another code
      }
    }
    throw new Error("couldn't generate a unique coupon code");
  }

  private async draws(): Promise<DrawRow[]> {
    const rows = await this.sql.query<{
      rank: number; squadId: string; seed: string; pool: Candidate[]; drawnBy: string; drawnAt: string | Date;
      winnerUserId: string | null; winnerConfirmedAt: string | Date | null; notes: string | null;
    }>(`SELECT prize_rank AS rank, squad_id AS "squadId", seed, pool, drawn_by AS "drawnBy", drawn_at AS "drawnAt",
               winner_user_id AS "winnerUserId", winner_confirmed_at AS "winnerConfirmedAt", notes
          FROM game_draws ORDER BY prize_rank`);
    return rows.map((x) => ({
      ...x,
      rank: x.rank as Rank,
      drawnAt: new Date(x.drawnAt).toISOString(),
      winnerConfirmedAt: x.winnerConfirmedAt ? new Date(x.winnerConfirmedAt).toISOString() : null,
      notes: { chits: [], declined: [], previous: [], ...(x.notes ? JSON.parse(x.notes) : {}) },
    }));
  }

  private async drawStarted(): Promise<boolean> {
    const [r] = await this.sql.query<{ n: number }>(`SELECT count(*)::int AS n FROM game_draws`);
    return r.n > 0;
  }

  private async prizeCouponsIssued(rank: Rank): Promise<boolean> {
    const [r] = await this.sql.query<{ n: number }>(`SELECT count(*)::int AS n FROM coupons WHERE source LIKE $1`, [`lts:draw:${rank}:%`]);
    return r.n > 0;
  }

  /** The real draw needs the contest closed and every squad settled. */
  async readyForFinalDraw(): Promise<{ ok: true } | { ok: false; reason: string }> {
    if (this.now() < this.closesAt) return { ok: false, reason: "The draw opens after the contest closes (31 Dec, 11:59 PM)." };
    const [r] = await this.sql.query<{ n: number }>(`SELECT count(*)::int AS n FROM game_squads WHERE status IN ('forming', 'playing', 'council')`);
    if (r.n > 0) return { ok: false, reason: `${r.n} squad${r.n === 1 ? " is" : "s are"} still being settled. Press "Settle all squads" first.` };
    return { ok: true };
  }
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function asRank(v: unknown): Rank {
  if (v === 1 || v === 2 || v === 3) return v;
  throw new GameError("bad_request", "Prize must be 1, 2 or 3.");
}

const winners = (rows: DrawRow[]) => new Set(rows.map((r) => r.winnerUserId).filter((x): x is string => !!x));
const drawnSquads = (rows: DrawRow[]) => new Set(rows.flatMap((r) => [r.squadId, ...r.notes.previous.map((p) => p.squadId)]));

/** CSV cell; also defuses spreadsheet formulas (=, +, -, @ at the start). */
function csv(v: unknown): string {
  let s = String(v ?? "");
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}
