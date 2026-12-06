-- ============================================================================
-- DOWN migration for journaled migration 0485_content_exclusion_vocabulary
-- Reverses: drizzle/0485_content_exclusion_vocabulary.sql
-- Apply via: pnpm --filter @aivo/db run db:migrate:down
-- The old source check allows only iep_team and 504_team. Rolling back fails,
-- changing nothing, while a parent's exclusion is stored: those are a
-- parent's decisions and are not deleted by a rollback.
-- ============================================================================
ALTER TABLE "learner_whole_learner_exclusions" DROP CONSTRAINT IF EXISTS "chk_learner_whole_learner_exclusions_topic";
--> statement-breakpoint
ALTER TABLE "learner_whole_learner_exclusions" DROP CONSTRAINT IF EXISTS "learner_whole_learner_exclusions_source_check";
--> statement-breakpoint
ALTER TABLE "learner_whole_learner_exclusions" ADD CONSTRAINT "learner_whole_learner_exclusions_source_check"
  CHECK ("source" IN ('iep_team', '504_team'));
