-- ============================================================================
-- DOWN migration for journaled migration 0492_intervention_plan_links
-- Reverses: drizzle/0492_intervention_plan_links.sql
-- Apply via: pnpm --filter @aivo/db run db:migrate:down
-- Rolling back drops each intervention's tenant (derivable again from the
-- learner) and its MTSS plan link (not derivable). Back up `sped_plan_id`
-- before rolling back anywhere it was written.
-- ============================================================================
DROP TRIGGER IF EXISTS "interventions_scope" ON "interventions";
--> statement-breakpoint
DROP FUNCTION IF EXISTS public.aivo_intervention_scope();
--> statement-breakpoint
DROP INDEX IF EXISTS "idx_interventions_sped_plan";
--> statement-breakpoint
DROP INDEX IF EXISTS "idx_interventions_tenant_learner";
--> statement-breakpoint
ALTER TABLE "interventions" DROP COLUMN IF EXISTS "sped_plan_id";
--> statement-breakpoint
ALTER TABLE "interventions" DROP COLUMN IF EXISTS "tenant_id";
