-- ============================================================================
-- DOWN migration for journaled migration 0476_learner_adult_alerts
-- Reverses: drizzle/0476_learner_adult_alerts.sql
-- Apply via: pnpm --filter @aivo/db run db:migrate:down
-- Rolling back deletes every stored adult alert and its recipients. Safety
-- alert retention is counsel's decision (D14): back up both tables before
-- rolling back anywhere alerts were written.
-- ============================================================================
DROP TRIGGER IF EXISTS aivo_privacy_erasure_fence ON "learner_adult_alert_recipients";
--> statement-breakpoint
DROP TRIGGER IF EXISTS aivo_privacy_erasure_fence ON "learner_adult_alerts";
--> statement-breakpoint
DROP POLICY IF EXISTS "learner_adult_alert_recipients_tenant" ON "learner_adult_alert_recipients";
--> statement-breakpoint
DROP POLICY IF EXISTS "learner_adult_alerts_tenant" ON "learner_adult_alerts";
--> statement-breakpoint
DROP TRIGGER IF EXISTS "learner_adult_alerts_immutable" ON "learner_adult_alerts";
--> statement-breakpoint
DROP TRIGGER IF EXISTS "learner_adult_alert_recipients_d14" ON "learner_adult_alert_recipients";
--> statement-breakpoint
DROP FUNCTION IF EXISTS public.aivo_adult_alert_immutable();
--> statement-breakpoint
DROP FUNCTION IF EXISTS public.aivo_adult_alert_recipient_d14();
--> statement-breakpoint
DROP TABLE IF EXISTS "learner_adult_alert_recipients";
--> statement-breakpoint
DROP TABLE IF EXISTS "learner_adult_alerts";
