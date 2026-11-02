-- ============================================================================
-- DOWN migration for journaled migration 0388_role_report_exports
-- Reverses: drizzle/0388_role_report_exports.sql
-- Hand-written and reviewed. Apply via:
--   pnpm --filter @aivo/db run db:migrate:down   (never psql by hand in prod)
-- DESTRUCTIVE: drops the export-job columns of report_runs (role, learner
-- scope, receipt operation id, failure class, artifact expiry, signed-link
-- hash and the download trail). Those columns of the role-report rows are
-- exported first (drizzle/down/destructive-exports.json). The rows themselves,
-- their artifacts, receipts and audit rows are untouched.
-- ============================================================================
DROP TRIGGER IF EXISTS aivo_privacy_erasure_fence ON public.report_runs;
--> statement-breakpoint
DROP INDEX IF EXISTS "idx_report_runs_requested_by_created";
--> statement-breakpoint
ALTER TABLE "report_runs"
  DROP COLUMN IF EXISTS "last_downloaded_at",
  DROP COLUMN IF EXISTS "download_count",
  DROP COLUMN IF EXISTS "download_expires_at",
  DROP COLUMN IF EXISTS "download_token_hash",
  DROP COLUMN IF EXISTS "artifact_expires_at",
  DROP COLUMN IF EXISTS "error_class",
  DROP COLUMN IF EXISTS "operation_id",
  DROP COLUMN IF EXISTS "learner_id",
  DROP COLUMN IF EXISTS "requested_by_role";
