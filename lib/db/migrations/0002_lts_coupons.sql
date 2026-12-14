-- Last Trip Standing, Phase 7: contest coupons. Additive only.
--   * two coupon types: the Rs 100 finisher coupon and draw prizes;
--   * trip_id: a coupon that only works on one trip (the Udaipur prizes);
--   * source: what issued it ("lts:finisher", "lts:draw:1:winner", …). One
--     coupon per user per source, so issuing can be repeated safely.
-- ADD VALUE can't be used in the same transaction it is added in, so nothing
-- below refers to the new values.
BEGIN;
ALTER TYPE "coupon_type" ADD VALUE IF NOT EXISTS 'game_finisher';
ALTER TYPE "coupon_type" ADD VALUE IF NOT EXISTS 'game_prize';
ALTER TABLE "coupons"
  ADD COLUMN "trip_id" uuid REFERENCES "trips"("id"),
  ADD COLUMN "source" varchar(40);
CREATE UNIQUE INDEX "coupons_user_source_idx" ON "coupons" USING btree ("user_id", "source") WHERE "source" IS NOT NULL;
COMMIT;
