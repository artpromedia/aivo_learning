-- Reverse of 0219_sped_integration_followups.sql — restores the
-- pre-wave-3 shape: drop the lifecycle-transition ledger, drop the
-- rights-transfer/linked-recommendation columns, and restore the
-- goal-observation link columns to NOT NULL.
--
-- NOTE (reviewed): restoring the sped_goal_observations NOT NULL
-- constraints fails closed if any unlinked-evidence row (null plan_id /
-- version_id / goal_id / measurement_plan_id / measurement_plan_version)
-- was inserted after this migration applied forward — that is the whole
-- point of the nullable columns (lib/evidence-ingestion.ts). Resolve or
-- delete those rows (assign a goal via
-- PATCH /api/iep/observations/:id/assign-goal, or discard) before running
-- this down migration in an environment that has taken live traffic.
DROP INDEX IF EXISTS "sped_lifecycle_transitions_tenant_plan_idx";
DROP TABLE IF EXISTS "sped_lifecycle_transitions";
ALTER TABLE "sped_iep_plans" DROP COLUMN IF EXISTS "rights_transfer_notice_id";
ALTER TABLE "sped_iep_plans" DROP COLUMN IF EXISTS "rights_transferred_at";
ALTER TABLE "sped_notices" DROP COLUMN IF EXISTS "linked_recommendation_id";
ALTER TABLE "sped_goal_observations" ALTER COLUMN "measurement_plan_version" SET NOT NULL;
ALTER TABLE "sped_goal_observations" ALTER COLUMN "measurement_plan_id" SET NOT NULL;
ALTER TABLE "sped_goal_observations" ALTER COLUMN "goal_id" SET NOT NULL;
ALTER TABLE "sped_goal_observations" ALTER COLUMN "version_id" SET NOT NULL;
ALTER TABLE "sped_goal_observations" ALTER COLUMN "plan_id" SET NOT NULL;
