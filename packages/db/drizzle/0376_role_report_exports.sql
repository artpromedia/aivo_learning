-- Round 2 / D2 — role-report PDF export jobs (reports-svc).
--
-- A role-report export is a report run: the job record is the existing
-- report_runs row (status, artifact ref + sha256, lineage), so reports-svc
-- keeps ONE run mechanism. These columns add what an export job needs on top:
--   - requested_by_role / learner_id: the principal's role and, for a
--     learner-scoped report, the learner the canonical policy admitted;
--   - operation_id: the receipted create (operation_receipts);
--   - error_class: a typed failure class for a failed render;
--   - artifact_expires_at: when the rendered PDF stops being downloadable;
--   - download_token_hash / download_expires_at: the short-lived signed
--     download link (only the sha256 of the token is stored);
--   - download_count / last_downloaded_at: the download trail.
-- learner_id carries the privacy erasure fence like every subject-keyed table.
ALTER TABLE "report_runs" ADD COLUMN IF NOT EXISTS "requested_by_role" varchar(32);
--> statement-breakpoint
ALTER TABLE "report_runs" ADD COLUMN IF NOT EXISTS "learner_id" uuid;
--> statement-breakpoint
ALTER TABLE "report_runs" ADD COLUMN IF NOT EXISTS "operation_id" uuid;
--> statement-breakpoint
ALTER TABLE "report_runs" ADD COLUMN IF NOT EXISTS "error_class" varchar(40);
--> statement-breakpoint
ALTER TABLE "report_runs" ADD COLUMN IF NOT EXISTS "artifact_expires_at" timestamp with time zone;
--> statement-breakpoint
ALTER TABLE "report_runs" ADD COLUMN IF NOT EXISTS "download_token_hash" varchar(64);
--> statement-breakpoint
ALTER TABLE "report_runs" ADD COLUMN IF NOT EXISTS "download_expires_at" timestamp with time zone;
--> statement-breakpoint
ALTER TABLE "report_runs" ADD COLUMN IF NOT EXISTS "download_count" integer DEFAULT 0 NOT NULL;
--> statement-breakpoint
ALTER TABLE "report_runs" ADD COLUMN IF NOT EXISTS "last_downloaded_at" timestamp with time zone;
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_report_runs_requested_by_created"
  ON "report_runs" ("requested_by", "created_at");
--> statement-breakpoint
DO $$ BEGIN
 IF NOT EXISTS (
   SELECT 1 FROM pg_trigger g JOIN pg_class r ON r.oid = g.tgrelid JOIN pg_namespace n ON n.oid = r.relnamespace
    WHERE n.nspname = 'public' AND r.relname = 'report_runs' AND g.tgname = 'aivo_privacy_erasure_fence')
 THEN
   CREATE TRIGGER aivo_privacy_erasure_fence BEFORE INSERT OR UPDATE ON public.report_runs
     FOR EACH ROW EXECUTE FUNCTION public.aivo_check_privacy_fence();
 END IF;
END $$;
