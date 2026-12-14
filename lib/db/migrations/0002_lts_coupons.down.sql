-- Rollback for 0002_lts_coupons.sql. Deletes contest coupons first (the enum
-- values themselves stay: Postgres can't drop enum values, and unused ones are harmless).
BEGIN;
DELETE FROM "coupons" WHERE "source" LIKE 'lts:%' AND "is_used" = false;
DROP INDEX IF EXISTS "coupons_user_source_idx";
ALTER TABLE "coupons" DROP COLUMN IF EXISTS "source", DROP COLUMN IF EXISTS "trip_id";
COMMIT;
