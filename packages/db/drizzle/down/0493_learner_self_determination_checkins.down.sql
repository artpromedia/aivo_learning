-- ============================================================================
-- DOWN migration for journaled migration 0493_learner_self_determination_checkins
-- Reverses: drizzle/0493_learner_self_determination_checkins.sql
-- Apply via: pnpm --filter @aivo/db run db:migrate:down
-- Rolling back deletes every learner's self-determination check-ins. Export
-- them for each learner before rolling back anywhere they were written.
-- ============================================================================
DROP TRIGGER IF EXISTS aivo_privacy_erasure_fence ON "learner_self_determination_checkins";
--> statement-breakpoint
DROP POLICY IF EXISTS "learner_self_determination_checkins_tenant" ON "learner_self_determination_checkins";
--> statement-breakpoint
DROP TRIGGER IF EXISTS "learner_self_determination_checkins_guard" ON "learner_self_determination_checkins";
--> statement-breakpoint
DROP TABLE IF EXISTS "learner_self_determination_checkins";
--> statement-breakpoint
DROP FUNCTION IF EXISTS public.aivo_learner_self_determination_checkin_guard();
