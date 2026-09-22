-- ============================================================================
-- DOWN migration for journaled migration 0290_campaign_job_kind_progress
-- Reverses: drizzle/0290_campaign_job_kind_progress.sql
-- Hand-written (C07); reviewed against the generator's conventions.
-- Apply via: pnpm --filter @aivo/db run db:migrate:down  (never psql by hand in prod)
-- ============================================================================

-- Rollback analysis: three nullable columns, one CHECK constraint, one index.
-- Dropping the columns loses the runner's progress documents and the exported
-- candidate documents recorded while 0290 was live (the campaign rows, their
-- receipts, artifact digests and events are untouched); the migrate-down
-- runner exports those rows to JSONL first (destructive-exports.json), so the
-- rollback is lossless by default. Without job_kind every row is the Track-B
-- pipeline again — exactly the pre-0290 dispatch — and a qlora-adaptation
-- campaign that is still queued must be re-created after a re-migration
-- rather than run as Track-B (the runner refuses a track-a row on that path).
DROP INDEX IF EXISTS "training_campaigns_status_job_kind_idx";
--> statement-breakpoint
ALTER TABLE "training_campaigns" DROP CONSTRAINT IF EXISTS "training_campaigns_job_kind_ck";
--> statement-breakpoint
ALTER TABLE "training_campaigns" DROP COLUMN IF EXISTS "candidate";
--> statement-breakpoint
ALTER TABLE "training_campaigns" DROP COLUMN IF EXISTS "progress";
--> statement-breakpoint
ALTER TABLE "training_campaigns" DROP COLUMN IF EXISTS "job_kind";
