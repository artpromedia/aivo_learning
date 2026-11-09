-- DOWN migration for 0046_iep_goal_structure
-- Reverses: src/server/db/migrations/0046_iep_goal_structure.sql (ADR 0010 structured-goal fields)

ALTER TABLE "iep_goals" DROP COLUMN IF EXISTS "responsible";
ALTER TABLE "iep_goals" DROP COLUMN IF EXISTS "review_cadence";
ALTER TABLE "iep_goals" DROP COLUMN IF EXISTS "criteria";
