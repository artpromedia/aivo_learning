-- ============================================================================
-- DOWN migration for journaled migration 0494_agent_review_batches
-- Reverses: drizzle/0494_agent_review_batches.sql
-- Apply via: pnpm --filter @aivo/db run db:migrate:down
-- Rolling back deletes every agent review record and batch audit. It stops
-- while any mapping rule is active, or any template is published, on an
-- agent review alone: deactivate or retire those first (the pre-0494 schema
-- requires a person's sign-off for both).
-- ============================================================================
DO $$
DECLARE
  rules bigint;
  templates bigint;
BEGIN
  SELECT count(*) INTO rules FROM "accommodation_token_mappings" WHERE "active" AND "reviewed_at" IS NULL;
  SELECT count(*) INTO templates FROM "discipline_data_templates"
   WHERE "published_at" IS NOT NULL AND "reviewed_at" IS NULL;
  IF rules > 0 OR templates > 0 THEN
    RAISE EXCEPTION '0494 down: % active mapping rules and % published templates rest on an agent review alone; deactivate or retire them first', rules, templates;
  END IF;
END $$;
--> statement-breakpoint
DROP TRIGGER IF EXISTS "agent_review_batches_withdraw" ON "agent_review_batches";
--> statement-breakpoint
DROP FUNCTION IF EXISTS public.aivo_agent_review_batch_withdraw();
--> statement-breakpoint
DROP TRIGGER IF EXISTS "agent_review_batches_guard" ON "agent_review_batches";
--> statement-breakpoint
DROP FUNCTION IF EXISTS public.aivo_agent_review_batch_guard();
--> statement-breakpoint
DROP TRIGGER IF EXISTS "discipline_data_templates_agent_review_guard" ON "discipline_data_templates";
--> statement-breakpoint
DROP TRIGGER IF EXISTS "accommodation_token_mappings_agent_review_guard" ON "accommodation_token_mappings";
--> statement-breakpoint
DROP FUNCTION IF EXISTS public.aivo_agent_reviewed_row_guard();
--> statement-breakpoint
ALTER TABLE "discipline_data_templates" DROP CONSTRAINT IF EXISTS "chk_discipline_data_templates_published_reviewed";
--> statement-breakpoint
ALTER TABLE "discipline_data_templates" ADD CONSTRAINT "chk_discipline_data_templates_published_reviewed" CHECK (
  "published_at" IS NULL OR ("reviewed_at" IS NOT NULL AND "published_at" >= "reviewed_at")
);
--> statement-breakpoint
ALTER TABLE "discipline_data_templates" DROP CONSTRAINT IF EXISTS "chk_discipline_data_templates_agent_review";
--> statement-breakpoint
DROP INDEX IF EXISTS "discipline_data_templates_agent_batch_idx";
--> statement-breakpoint
ALTER TABLE "discipline_data_templates" DROP COLUMN IF EXISTS "agent_batch";
--> statement-breakpoint
ALTER TABLE "discipline_data_templates" DROP COLUMN IF EXISTS "agent_reviewed_at";
--> statement-breakpoint
ALTER TABLE "discipline_data_templates" DROP COLUMN IF EXISTS "agent_reviewer";
--> statement-breakpoint
ALTER TABLE "discipline_data_templates" DROP COLUMN IF EXISTS "agent_writer";
--> statement-breakpoint
ALTER TABLE "accommodation_token_mappings" DROP CONSTRAINT IF EXISTS "chk_accommodation_token_mappings_active_signed";
--> statement-breakpoint
ALTER TABLE "accommodation_token_mappings" ADD CONSTRAINT "chk_accommodation_token_mappings_active_signed" CHECK (
  NOT "active" OR "reviewed_at" IS NOT NULL
);
--> statement-breakpoint
ALTER TABLE "accommodation_token_mappings" DROP CONSTRAINT IF EXISTS "chk_accommodation_token_mappings_agent_review";
--> statement-breakpoint
DROP INDEX IF EXISTS "accommodation_token_mappings_agent_batch_idx";
--> statement-breakpoint
ALTER TABLE "accommodation_token_mappings" DROP COLUMN IF EXISTS "agent_batch";
--> statement-breakpoint
ALTER TABLE "accommodation_token_mappings" DROP COLUMN IF EXISTS "agent_reviewed_at";
--> statement-breakpoint
ALTER TABLE "accommodation_token_mappings" DROP COLUMN IF EXISTS "agent_reviewer";
--> statement-breakpoint
ALTER TABLE "accommodation_token_mappings" DROP COLUMN IF EXISTS "agent_writer";
--> statement-breakpoint
DROP TABLE IF EXISTS "agent_review_batches";
