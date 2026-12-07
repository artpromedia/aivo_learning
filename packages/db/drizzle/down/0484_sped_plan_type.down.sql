-- ============================================================================
-- DOWN migration for journaled migration 0484_sped_plan_type
-- Reverses: drizzle/0484_sped_plan_type.sql
-- Apply via: pnpm --filter @aivo/db run db:migrate:down
-- Rolling back drops the plan type: every 504 and MTSS plan reads as an IEP
-- afterwards. Back up (id, plan_type) of sped_iep_plans first anywhere
-- non-IEP plans were created.
-- ============================================================================
DROP TRIGGER IF EXISTS "sped_iep_plans_plan_type_fixed" ON "sped_iep_plans";
--> statement-breakpoint
DROP FUNCTION IF EXISTS public.aivo_sped_plan_type_fixed();
--> statement-breakpoint
DROP INDEX IF EXISTS "idx_sped_iep_plans_learner_type";
--> statement-breakpoint
ALTER TABLE "sped_iep_plans" DROP CONSTRAINT IF EXISTS "chk_sped_iep_plans_plan_type";
--> statement-breakpoint
ALTER TABLE "sped_iep_plans" DROP COLUMN IF EXISTS "plan_type";
