-- ============================================================================
-- DOWN migration for journaled migration 0382_learner_dob_grade_placement
-- Reverses: drizzle/0382_learner_dob_grade_placement.sql
-- Hand-written and reviewed. Apply via:
--   pnpm --filter @aivo/db run db:migrate:down   (never psql by hand in prod)
-- DESTRUCTIVE: drops the grade rollover ledger, the onboarding confirmation
-- records and the learners grade-placement columns (grade_source,
-- grade_school_year, grade_rule_version, grade_needs_confirmation). All are
-- exported first (drizzle/down/destructive-exports.json).
--
-- WARNING: after this down, the stored grades stay as they are but nothing
-- says how they were chosen; a rollover already applied this school year is
-- no longer recorded, so re-running the yearly job after re-applying 0382
-- would move those learners up a second time — restore grade_rollovers from
-- the export before running it. Each welcome confirmation the parents gave
-- is gone from this table (the export keeps them).
--
-- learners.date_of_birth goes back to a timestamp at midnight (the calendar
-- day is kept exactly).
-- IRREVERSIBLE: the time of day an old timestamp carried before 0382 was
-- dropped by the forward conversion (only rows the pre-migration check
-- listed had one). Restore path: the database backup taken before 0382.
-- ============================================================================
DROP TRIGGER IF EXISTS "aivo_privacy_erasure_fence" ON "user_onboarding_confirmations";
--> statement-breakpoint
DROP POLICY IF EXISTS "user_onboarding_confirmations_tenant" ON "user_onboarding_confirmations";
--> statement-breakpoint
DROP INDEX IF EXISTS "uniq_user_onboarding_confirmations_version";
--> statement-breakpoint
DROP TABLE IF EXISTS "user_onboarding_confirmations";
--> statement-breakpoint
DROP TRIGGER IF EXISTS "aivo_privacy_erasure_fence" ON "grade_rollovers";
--> statement-breakpoint
DROP POLICY IF EXISTS "grade_rollovers_tenant" ON "grade_rollovers";
--> statement-breakpoint
DROP INDEX IF EXISTS "idx_grade_rollovers_tenant_year";
--> statement-breakpoint
DROP INDEX IF EXISTS "uniq_grade_rollovers_learner_year";
--> statement-breakpoint
DROP TABLE IF EXISTS "grade_rollovers";
--> statement-breakpoint
ALTER TABLE "learners" DROP CONSTRAINT IF EXISTS "learners_grade_source_check";
--> statement-breakpoint
ALTER TABLE "learners" DROP COLUMN IF EXISTS "grade_needs_confirmation";
--> statement-breakpoint
ALTER TABLE "learners" DROP COLUMN IF EXISTS "grade_rule_version";
--> statement-breakpoint
ALTER TABLE "learners" DROP COLUMN IF EXISTS "grade_school_year";
--> statement-breakpoint
ALTER TABLE "learners" DROP COLUMN IF EXISTS "grade_source";
--> statement-breakpoint
ALTER TABLE "learners" ALTER COLUMN "date_of_birth" TYPE timestamp
  USING ("date_of_birth"::timestamp);
