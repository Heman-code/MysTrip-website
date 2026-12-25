-- Annual Himalayan Trek (/himalayan-trek): registrations and part payments.
-- Additive only: two new tables, nothing existing is touched.
--   * seat: 1..15, unique, so a 16th person can't get in even if two people
--     submit at the same instant. NULL = removed by an admin (seat freed).
--   * trek_payments: one row per payment. At most one live (pending/verified)
--     first payment (deposit or full) and one live balance per person.
BEGIN;
CREATE TABLE "trek_registrations" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "trek" varchar(40) NOT NULL,
  "user_id" uuid NOT NULL REFERENCES "users"("id"),
  "seat" smallint CHECK ("seat" BETWEEN 1 AND 15),
  "full_name" varchar(100) NOT NULL,
  "whatsapp" varchar(20) NOT NULL,
  "registration_no" varchar(30) NOT NULL,
  "study_year" smallint NOT NULL,
  "branch" varchar(100) NOT NULL,
  "date_of_birth" date NOT NULL,
  "gender" varchar(20) NOT NULL,
  "blood_group" varchar(10) NOT NULL,
  "guardian_name" varchar(100) NOT NULL,
  "guardian_phone" varchar(20) NOT NULL,
  "experience" varchar(20) NOT NULL,
  "fitness" varchar(20) NOT NULL,
  "has_condition" boolean NOT NULL,
  "medical_notes" text,
  "allergies" text,
  "health_cleared_at" timestamptz,
  "gear" jsonb NOT NULL DEFAULT '[]',
  "gear_notes" text,
  "terms_version" varchar(20) NOT NULL,
  "agreed_at" timestamptz NOT NULL DEFAULT now(),
  "created_at" timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX "trek_reg_user_idx" ON "trek_registrations" ("trek", "user_id");
CREATE UNIQUE INDEX "trek_reg_seat_idx" ON "trek_registrations" ("trek", "seat");
CREATE UNIQUE INDEX "trek_reg_number_idx" ON "trek_registrations" ("trek", "registration_no");

CREATE TABLE "trek_payments" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "registration_id" uuid NOT NULL REFERENCES "trek_registrations"("id"),
  "kind" varchar(10) NOT NULL CHECK ("kind" IN ('deposit', 'balance', 'full')),
  "amount" integer NOT NULL CHECK ("amount" > 0),
  "status" varchar(10) NOT NULL DEFAULT 'pending' CHECK ("status" IN ('pending', 'verified', 'rejected')),
  "method" varchar(10) NOT NULL DEFAULT 'upi' CHECK ("method" IN ('upi', 'manual')),
  "screenshot" text,
  "reject_reason" varchar(200),
  "reviewed_by" uuid REFERENCES "users"("id"),
  "reviewed_at" timestamptz,
  "created_at" timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX "trek_pay_reg_idx" ON "trek_payments" ("registration_id");
CREATE UNIQUE INDEX "trek_pay_first_idx" ON "trek_payments" ("registration_id") WHERE "status" <> 'rejected' AND "kind" IN ('deposit', 'full');
CREATE UNIQUE INDEX "trek_pay_balance_idx" ON "trek_payments" ("registration_id") WHERE "status" <> 'rejected' AND "kind" = 'balance';
COMMIT;
