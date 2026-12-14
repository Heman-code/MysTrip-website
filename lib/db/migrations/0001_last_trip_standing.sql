-- Last Trip Standing (New Year contest game) — schema migration 0001
--
-- Additive only: three new tables, five NULLABLE columns on users (no default,
-- so Postgres adds them without rewriting the table), one CHECK that every
-- existing row already passes (study_year is NULL), one unique index on a
-- column that is NULL for every existing row. Nothing is dropped or renamed.
--
-- Table/constraint/index names match `drizzle-kit export` for lib/db/schema.ts
-- exactly, so a later `drizzle-kit push` sees no difference. Triggers and
-- functions below are invisible to drizzle-kit and are never touched by push.
--
-- Rollback: 0001_last_trip_standing.down.sql

BEGIN;

-- ── users: contest profile ────────────────────────────────────────────────
ALTER TABLE "users"
  ADD COLUMN "study_year" smallint,
  ADD COLUMN "branch" varchar(80),
  ADD COLUMN "registration_no" varchar(20),
  ADD COLUMN "whatsapp" varchar(15),
  ADD COLUMN "college_verified_at" timestamp with time zone;
ALTER TABLE "users" ADD CONSTRAINT "users_study_year_check"
  CHECK ("users"."study_year" IS NULL OR "users"."study_year" BETWEEN 1 AND 6);
CREATE UNIQUE INDEX "users_registration_no_idx" ON "users" USING btree ("registration_no");

-- ── game tables ───────────────────────────────────────────────────────────
CREATE TABLE "game_squads" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"code" varchar(6) NOT NULL,
	"name" varchar(60) NOT NULL,
	"creator_id" uuid NOT NULL,
	"location_id" varchar(20) NOT NULL,
	"status" varchar(10) DEFAULT 'forming' NOT NULL,
	"bitten_user_id" uuid,
	"clues" jsonb,
	"result" jsonb,
	"locked_at" timestamp with time zone,
	"council_opened_at" timestamp with time zone,
	"revealed_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "game_squads_code_unique" UNIQUE("code"),
	CONSTRAINT "game_squads_status_check" CHECK ("game_squads"."status" IN ('forming', 'playing', 'council', 'revealed', 'expired')),
	CONSTRAINT "game_squads_code_check" CHECK ("game_squads"."code" ~ '^[A-HJ-NP-Z2-9]{6}$')
);

CREATE TABLE "game_members" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"squad_id" uuid NOT NULL,
	"user_id" uuid NOT NULL,
	"display_name" varchar(40) NOT NULL,
	"state" jsonb NOT NULL,
	"version" integer DEFAULT 0 NOT NULL,
	"chapter" smallint DEFAULT 1 NOT NULL,
	"current_question" jsonb,
	"finished_at" timestamp with time zone,
	"vote" varchar(36),
	"voted_at" timestamp with time zone,
	"duo_choice" varchar(5),
	"share_handle" varchar(40),
	"share_claimed_at" timestamp with time zone,
	"share_verified_at" timestamp with time zone,
	"share_verified_by" varchar(255),
	"joined_at" timestamp with time zone DEFAULT now() NOT NULL,
	"started_at" timestamp with time zone,
	CONSTRAINT "game_members_chapter_check" CHECK ("game_members"."chapter" BETWEEN 1 AND 8),
	CONSTRAINT "game_members_finished_check" CHECK (("game_members"."chapter" = 8) = ("game_members"."finished_at" IS NOT NULL)),
	CONSTRAINT "game_members_duo_check" CHECK ("game_members"."duo_choice" IS NULL OR "game_members"."duo_choice" IN ('TRUST', 'LEAVE')),
	CONSTRAINT "game_members_vote_check" CHECK (("game_members"."vote" IS NULL) = ("game_members"."voted_at" IS NULL))
);

CREATE TABLE "game_draws" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"prize_rank" smallint NOT NULL,
	"squad_id" uuid NOT NULL,
	"seed" varchar(64) NOT NULL,
	"pool" jsonb NOT NULL,
	"drawn_by" varchar(255) NOT NULL,
	"drawn_at" timestamp with time zone DEFAULT now() NOT NULL,
	"winner_user_id" uuid,
	"winner_confirmed_at" timestamp with time zone,
	"notes" text,
	CONSTRAINT "game_draws_prize_rank_unique" UNIQUE("prize_rank"),
	CONSTRAINT "game_draws_rank_check" CHECK ("game_draws"."prize_rank" BETWEEN 1 AND 3)
);

ALTER TABLE "game_draws" ADD CONSTRAINT "game_draws_squad_id_game_squads_id_fk" FOREIGN KEY ("squad_id") REFERENCES "public"."game_squads"("id") ON DELETE no action ON UPDATE no action;
ALTER TABLE "game_draws" ADD CONSTRAINT "game_draws_winner_user_id_users_id_fk" FOREIGN KEY ("winner_user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;
ALTER TABLE "game_members" ADD CONSTRAINT "game_members_squad_id_game_squads_id_fk" FOREIGN KEY ("squad_id") REFERENCES "public"."game_squads"("id") ON DELETE cascade ON UPDATE no action;
ALTER TABLE "game_members" ADD CONSTRAINT "game_members_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;
ALTER TABLE "game_squads" ADD CONSTRAINT "game_squads_creator_id_users_id_fk" FOREIGN KEY ("creator_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;
ALTER TABLE "game_squads" ADD CONSTRAINT "game_squads_bitten_user_id_users_id_fk" FOREIGN KEY ("bitten_user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;

CREATE UNIQUE INDEX "game_members_squad_user_idx" ON "game_members" USING btree ("squad_id","user_id");
CREATE INDEX "game_members_user_idx" ON "game_members" USING btree ("user_id");
CREATE INDEX "game_squads_creator_idx" ON "game_squads" USING btree ("creator_id");
CREATE INDEX "game_squads_status_idx" ON "game_squads" USING btree ("status");

-- ── Integrity guards ──────────────────────────────────────────────────────
-- The site talks to Neon over HTTP: one statement per request, no open
-- transactions. So anything that must be serialised takes a row lock INSIDE
-- the database. Each plpgsql statement gets a fresh snapshot after the lock
-- is acquired, so counts below always see every committed member.

-- Joining: only while forming, never a 5th member.
CREATE FUNCTION game_guard_member_insert() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  sq_status varchar;
  n int;
BEGIN
  SELECT status INTO sq_status FROM game_squads WHERE id = NEW.squad_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'game:squad_not_found'; END IF;
  IF sq_status <> 'forming' THEN RAISE EXCEPTION 'game:squad_locked'; END IF;
  SELECT count(*) INTO n FROM game_members WHERE squad_id = NEW.squad_id;
  IF n >= 4 THEN RAISE EXCEPTION 'game:squad_full'; END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER game_members_guard_insert BEFORE INSERT ON game_members
  FOR EACH ROW EXECUTE FUNCTION game_guard_member_insert();

-- Leaving: only while forming, and the creator can't leave (they disband instead,
-- which deletes the squad; the cascaded member deletes pass because the squad row
-- is already gone). The one exception after the lock is game_remove_idle_member
-- below, which switches on a transaction-local flag for its own delete only.
CREATE FUNCTION game_guard_member_delete() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  sq game_squads%ROWTYPE;
BEGIN
  SELECT * INTO sq FROM game_squads WHERE id = OLD.squad_id FOR UPDATE;
  IF NOT FOUND THEN RETURN OLD; END IF;
  IF sq.status <> 'forming' AND current_setting('game.allow_idle_removal', true) IS DISTINCT FROM 'on' THEN
    RAISE EXCEPTION 'game:squad_locked';
  END IF;
  IF sq.creator_id = OLD.user_id THEN RAISE EXCEPTION 'game:creator_cannot_leave'; END IF;
  RETURN OLD;
END $$;
CREATE TRIGGER game_members_guard_delete BEFORE DELETE ON game_members
  FOR EACH ROW EXECUTE FUNCTION game_guard_member_delete();

-- A member row can never move to another squad or another user.
CREATE FUNCTION game_guard_member_update() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.squad_id <> OLD.squad_id OR NEW.user_id <> OLD.user_id THEN
    RAISE EXCEPTION 'game:member_identity_immutable';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER game_members_guard_update BEFORE UPDATE ON game_members
  FOR EACH ROW EXECUTE FUNCTION game_guard_member_update();

-- The bitten player must be a member of that squad, and a bite is permanent.
CREATE FUNCTION game_guard_squad_update() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF OLD.bitten_user_id IS NOT NULL AND NEW.bitten_user_id IS DISTINCT FROM OLD.bitten_user_id THEN
    RAISE EXCEPTION 'game:bite_is_permanent';
  END IF;
  IF NEW.bitten_user_id IS NOT NULL AND OLD.bitten_user_id IS NULL AND NOT EXISTS (
    SELECT 1 FROM game_members WHERE squad_id = NEW.id AND user_id = NEW.bitten_user_id
  ) THEN
    RAISE EXCEPTION 'game:bitten_not_member';
  END IF;
  IF OLD.result IS NOT NULL AND NEW.result IS DISTINCT FROM OLD.result THEN
    RAISE EXCEPTION 'game:result_is_final';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER game_squads_guard_update BEFORE UPDATE ON game_squads
  FOR EACH ROW EXECUTE FUNCTION game_guard_squad_update();

-- Lock: creator only, 2–4 members, forming → playing.
-- Returns 'ok' | 'not_found' | 'not_creator' | 'not_forming' | 'too_few'.
CREATE FUNCTION game_lock_squad(p_squad uuid, p_user uuid) RETURNS text LANGUAGE plpgsql AS $$
DECLARE
  sq game_squads%ROWTYPE;
  n int;
BEGIN
  SELECT * INTO sq FROM game_squads WHERE id = p_squad FOR UPDATE;
  IF NOT FOUND THEN RETURN 'not_found'; END IF;
  IF sq.creator_id <> p_user THEN RETURN 'not_creator'; END IF;
  IF sq.status <> 'forming' THEN RETURN 'not_forming'; END IF;
  SELECT count(*) INTO n FROM game_members WHERE squad_id = p_squad;
  IF n < 2 THEN RETURN 'too_few'; END IF;
  UPDATE game_squads SET status = 'playing', locked_at = now() WHERE id = p_squad;
  RETURN 'ok';
END $$;

-- Remove a locked member who never started (DESIGN-DECISIONS G8): creator only,
-- squad still playing, member never started Chapter 1, squad locked at least
-- p_idle ago, and at least 2 members remain afterwards. The member row is locked
-- too, so a player starting at the same moment either starts first ('started')
-- or finds themselves removed.
-- Returns 'ok' | 'not_found' | 'not_creator' | 'not_playing' | 'is_creator'
--       | 'not_member' | 'started' | 'too_soon' | 'too_few'.
CREATE FUNCTION game_remove_idle_member(p_squad uuid, p_creator uuid, p_member_user uuid, p_idle interval)
RETURNS text LANGUAGE plpgsql AS $$
DECLARE
  sq game_squads%ROWTYPE;
  m game_members%ROWTYPE;
  n int;
BEGIN
  SELECT * INTO sq FROM game_squads WHERE id = p_squad FOR UPDATE;
  IF NOT FOUND THEN RETURN 'not_found'; END IF;
  IF sq.creator_id <> p_creator THEN RETURN 'not_creator'; END IF;
  IF sq.status <> 'playing' THEN RETURN 'not_playing'; END IF;
  IF p_member_user = p_creator THEN RETURN 'is_creator'; END IF;
  SELECT * INTO m FROM game_members WHERE squad_id = p_squad AND user_id = p_member_user FOR UPDATE;
  IF NOT FOUND THEN RETURN 'not_member'; END IF;
  IF m.started_at IS NOT NULL THEN RETURN 'started'; END IF;
  IF sq.locked_at > now() - p_idle THEN RETURN 'too_soon'; END IF;
  SELECT count(*) INTO n FROM game_members WHERE squad_id = p_squad;
  IF n <= 2 THEN RETURN 'too_few'; END IF;
  PERFORM set_config('game.allow_idle_removal', 'on', true);
  DELETE FROM game_members WHERE id = m.id;
  PERFORM set_config('game.allow_idle_removal', 'off', true);
  RETURN 'ok';
END $$;

-- Council: opens once, when every member has finished (Chapter 7 or died).
-- Clues are computed by the engine and stored here exactly once.
-- Returns 'ok' | 'not_found' | 'not_playing' | 'unfinished'.
CREATE FUNCTION game_open_council(p_squad uuid, p_clues jsonb) RETURNS text LANGUAGE plpgsql AS $$
DECLARE
  sq_status varchar;
  n int;
BEGIN
  SELECT status INTO sq_status FROM game_squads WHERE id = p_squad FOR UPDATE;
  IF NOT FOUND THEN RETURN 'not_found'; END IF;
  IF sq_status <> 'playing' THEN RETURN 'not_playing'; END IF;
  SELECT count(*) INTO n FROM game_members WHERE squad_id = p_squad AND finished_at IS NULL;
  IF n > 0 THEN RETURN 'unfinished'; END IF;
  UPDATE game_squads SET status = 'council', council_opened_at = now(), clues = p_clues WHERE id = p_squad;
  RETURN 'ok';
END $$;

-- Reveal: writes the engine's result once. p_answers is how many members had
-- voted (or answered the duo question) when the engine computed the result;
-- if more have answered since, the caller must recompute ('stale').
-- p_from_playing allows the 31 Dec deadline to reveal a squad whose Council
-- never opened (decision #3).
-- Returns 'ok' | 'not_found' | 'already_revealed' | 'bad_status' | 'stale'.
CREATE FUNCTION game_reveal(p_squad uuid, p_result jsonb, p_answers int, p_from_playing boolean)
RETURNS text LANGUAGE plpgsql AS $$
DECLARE
  sq_status varchar;
  n int;
BEGIN
  SELECT status INTO sq_status FROM game_squads WHERE id = p_squad FOR UPDATE;
  IF NOT FOUND THEN RETURN 'not_found'; END IF;
  IF sq_status = 'revealed' THEN RETURN 'already_revealed'; END IF;
  IF NOT (sq_status = 'council' OR (p_from_playing AND sq_status = 'playing')) THEN RETURN 'bad_status'; END IF;
  SELECT count(*) INTO n FROM game_members
    WHERE squad_id = p_squad AND (vote IS NOT NULL OR duo_choice IS NOT NULL);
  IF n <> p_answers THEN RETURN 'stale'; END IF;
  UPDATE game_squads SET status = 'revealed', revealed_at = now(), result = p_result WHERE id = p_squad;
  RETURN 'ok';
END $$;

COMMIT;
