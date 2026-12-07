-- ============================================================================
-- DOWN migration for journaled migration 0490_sped_behavior_records
-- Reverses: drizzle/0490_sped_behavior_records.sql
-- Apply via: pnpm --filter @aivo/db run db:migrate:down
-- Rolling back deletes every behavior plan, ABC event, behavior session and
-- incident record. These are IEP records: back the tables up before rolling
-- back anywhere they were written.
-- ============================================================================
DROP TABLE IF EXISTS "sped_behavior_incidents";
--> statement-breakpoint
DROP TABLE IF EXISTS "sped_behavior_sessions";
--> statement-breakpoint
DROP TABLE IF EXISTS "sped_behavior_events";
--> statement-breakpoint
DROP TABLE IF EXISTS "sped_behavior_plans";
--> statement-breakpoint
DROP FUNCTION IF EXISTS public.aivo_sped_behavior_record_append_only();
--> statement-breakpoint
DROP FUNCTION IF EXISTS public.aivo_sped_behavior_record_insert();
--> statement-breakpoint
DROP FUNCTION IF EXISTS public.aivo_sped_behavior_plan_guard();
