-- ============================================================================
-- DOWN migration for journaled migration 0380_plan_brain_state_seq_pin
-- Reverses: drizzle/0380_plan_brain_state_seq_pin.sql
-- Hand-written and reviewed. Apply via:
--   pnpm --filter @aivo/db run db:migrate:down   (never psql by hand in prod)
-- DESTRUCTIVE: drops adaptive_next_action_decisions.brain_state_seq. The
-- non-null pins are exported first (drizzle/down/destructive-exports.json).
--
-- Rollback analysis for adaptive_lesson_plans.profile_version: the DEFAULT 1
-- is restored, but NOT NULL is restored ONLY when no plan row carries NULL.
-- A NULL is an honest "no approved governing profile" pin; the pre-0380
-- schema cannot represent it, and backfilling 1 would re-fabricate exactly
-- the fake revision 0380 removed. With NULL rows present the column stays
-- nullable (pre-0380 code always writes a value, so it keeps working) and
-- the runner prints a NOTICE naming the rows.
-- ============================================================================
ALTER TABLE "adaptive_next_action_decisions" DROP COLUMN IF EXISTS "brain_state_seq";
--> statement-breakpoint
ALTER TABLE "adaptive_lesson_plans" ALTER COLUMN "profile_version" SET DEFAULT 1;
--> statement-breakpoint
DO $$
DECLARE
  unknown_rows bigint;
BEGIN
  SELECT count(*) INTO unknown_rows FROM "adaptive_lesson_plans" WHERE "profile_version" IS NULL;
  IF unknown_rows = 0 THEN
    ALTER TABLE "adaptive_lesson_plans" ALTER COLUMN "profile_version" SET NOT NULL;
  ELSE
    RAISE NOTICE 'adaptive_lesson_plans.profile_version left nullable: % plan row(s) carry NULL (no approved governing profile). Resolve with: SELECT id FROM adaptive_lesson_plans WHERE profile_version IS NULL', unknown_rows;
  END IF;
END $$;
