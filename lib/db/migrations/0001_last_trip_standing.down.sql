-- Rollback for 0001_last_trip_standing.sql. DESTROYS all game data.
-- Existing users keep every column they had before 0001.
BEGIN;
DROP TABLE IF EXISTS "game_draws";
DROP TABLE IF EXISTS "game_members";   -- drops its triggers too
DROP TABLE IF EXISTS "game_squads";
DROP FUNCTION IF EXISTS game_guard_member_insert();
DROP FUNCTION IF EXISTS game_guard_member_delete();
DROP FUNCTION IF EXISTS game_guard_member_update();
DROP FUNCTION IF EXISTS game_guard_squad_update();
DROP FUNCTION IF EXISTS game_lock_squad(uuid, uuid);
DROP FUNCTION IF EXISTS game_remove_idle_member(uuid, uuid, uuid, interval);
DROP FUNCTION IF EXISTS game_open_council(uuid, jsonb);
DROP FUNCTION IF EXISTS game_reveal(uuid, jsonb, int, boolean);
DROP INDEX IF EXISTS "users_registration_no_idx";
ALTER TABLE "users" DROP CONSTRAINT IF EXISTS "users_study_year_check";
ALTER TABLE "users"
  DROP COLUMN IF EXISTS "study_year",
  DROP COLUMN IF EXISTS "branch",
  DROP COLUMN IF EXISTS "registration_no",
  DROP COLUMN IF EXISTS "whatsapp",
  DROP COLUMN IF EXISTS "college_verified_at";
COMMIT;
