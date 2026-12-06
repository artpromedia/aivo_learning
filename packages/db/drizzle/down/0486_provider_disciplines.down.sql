-- ============================================================================
-- DOWN migration for journaled migration 0486_provider_disciplines
-- Reverses: drizzle/0486_provider_disciplines.sql
-- Apply via: pnpm --filter @aivo/db run db:migrate:down
-- Rolling back deletes every discipline data template, signed or not, and
-- every provider's discipline. Back both up before rolling back anywhere
-- they were written.
-- ============================================================================
DROP TRIGGER IF EXISTS "discipline_data_templates_guard" ON "discipline_data_templates";
--> statement-breakpoint
DROP TABLE IF EXISTS "discipline_data_templates";
--> statement-breakpoint
DROP FUNCTION IF EXISTS public.aivo_discipline_data_template_guard();
--> statement-breakpoint
DROP INDEX IF EXISTS "learner_therapists_learner_discipline_idx";
--> statement-breakpoint
ALTER TABLE "learner_therapists" DROP CONSTRAINT IF EXISTS "chk_learner_therapists_discipline";
--> statement-breakpoint
ALTER TABLE "learner_therapists" DROP COLUMN IF EXISTS "discipline";
