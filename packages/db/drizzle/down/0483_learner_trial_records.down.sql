-- ============================================================================
-- DOWN migration for journaled migration 0483_learner_trial_records
-- Reverses: drizzle/0483_learner_trial_records.sql
-- Apply via: pnpm --filter @aivo/db run db:migrate:down
-- Rolling back deletes every stored trial. Trials tied to IEP goals are
-- progress-monitoring records: back the table up before rolling back
-- anywhere trials were written.
-- ============================================================================
DROP TRIGGER IF EXISTS aivo_privacy_erasure_fence ON "learner_trial_records";
--> statement-breakpoint
DROP POLICY IF EXISTS "learner_trial_records_tenant" ON "learner_trial_records";
--> statement-breakpoint
DROP TRIGGER IF EXISTS "learner_trial_records_append_only" ON "learner_trial_records";
--> statement-breakpoint
DROP TRIGGER IF EXISTS "learner_trial_records_insert" ON "learner_trial_records";
--> statement-breakpoint
DROP TABLE IF EXISTS "learner_trial_records";
--> statement-breakpoint
DROP FUNCTION IF EXISTS public.aivo_learner_trial_record_append_only();
--> statement-breakpoint
DROP FUNCTION IF EXISTS public.aivo_learner_trial_record_insert();
