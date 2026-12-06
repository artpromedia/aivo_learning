-- ============================================================================
-- DOWN migration for journaled migration 0488_sped_task_analyses
-- Reverses: drizzle/0488_sped_task_analyses.sql
-- Apply via: pnpm --filter @aivo/db run db:migrate:down
-- Rolling back deletes every task analysis and step. Trials that name a step
-- keep the id with nothing to resolve it to: back both tables up before
-- rolling back anywhere they were written.
-- ============================================================================
DROP TRIGGER IF EXISTS aivo_privacy_erasure_fence ON "sped_task_analysis_steps";
--> statement-breakpoint
DROP TRIGGER IF EXISTS aivo_privacy_erasure_fence ON "sped_task_analyses";
--> statement-breakpoint
DROP POLICY IF EXISTS "sped_task_analysis_steps_tenant" ON "sped_task_analysis_steps";
--> statement-breakpoint
DROP POLICY IF EXISTS "sped_task_analyses_tenant" ON "sped_task_analyses";
--> statement-breakpoint
DROP TRIGGER IF EXISTS "sped_task_analysis_steps_guard" ON "sped_task_analysis_steps";
--> statement-breakpoint
DROP TRIGGER IF EXISTS "sped_task_analyses_guard" ON "sped_task_analyses";
--> statement-breakpoint
DROP TABLE IF EXISTS "sped_task_analysis_steps";
--> statement-breakpoint
DROP TABLE IF EXISTS "sped_task_analyses";
--> statement-breakpoint
DROP FUNCTION IF EXISTS public.aivo_sped_task_analysis_step_guard();
--> statement-breakpoint
DROP FUNCTION IF EXISTS public.aivo_sped_task_analysis_guard();
