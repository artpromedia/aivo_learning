-- ============================================================================
-- DOWN migration for journaled migration 0403_curriculum_ingestion_fidelity
-- Reverses: drizzle/0403_curriculum_ingestion_fidelity.sql
-- Hand-written and reviewed. Apply via:
--   pnpm --filter @aivo/db run db:migrate:down   (never psql by hand in prod)
--
-- DATA EFFECT ON ROLLBACK — read before running in production:
-- drops the measured extraction record on curriculum_documents
-- (extraction_fidelity / origin / coverage / omitted / extractor_version),
-- the source term label, stated dates and constraint lines on
-- curriculum_version_units, and the source anchor and constraint lines on
-- curriculum_unit_objectives. Those values are exported first
-- (destructive-exports.json). The parse-job lease columns hold only
-- in-flight claim state and are dropped without an export: a job left
-- 'running' is retried by the pre-0403 "retry parse" action. The unique
-- idempotency index goes back to a plain index; keys that 0403 rewrote
-- ('dup|…') stay rewritten, which pre-0403 code tolerates (it only reads the
-- key to skip a duplicate enqueue).
-- ============================================================================

ALTER TABLE "curriculum_unit_objectives" DROP COLUMN IF EXISTS "teacher_constraints";
ALTER TABLE "curriculum_unit_objectives" DROP COLUMN IF EXISTS "source_anchor";

ALTER TABLE "curriculum_version_units" DROP COLUMN IF EXISTS "teacher_constraints";
ALTER TABLE "curriculum_version_units" DROP COLUMN IF EXISTS "source_end_date";
ALTER TABLE "curriculum_version_units" DROP COLUMN IF EXISTS "source_start_date";
ALTER TABLE "curriculum_version_units" DROP COLUMN IF EXISTS "term_label";

DROP INDEX IF EXISTS "curriculum_parse_jobs_idem_uq";
CREATE INDEX IF NOT EXISTS "curriculum_parse_jobs_idem_idx" ON "curriculum_parse_jobs" ("idempotency_key");
DROP INDEX IF EXISTS "curriculum_parse_jobs_lease_idx";
ALTER TABLE "curriculum_parse_jobs" DROP COLUMN IF EXISTS "heartbeat_at";
ALTER TABLE "curriculum_parse_jobs" DROP COLUMN IF EXISTS "lease_expires_at";
ALTER TABLE "curriculum_parse_jobs" DROP COLUMN IF EXISTS "lease_owner";

ALTER TABLE "curriculum_documents" DROP CONSTRAINT IF EXISTS "curriculum_documents_extraction_origin_ck";
ALTER TABLE "curriculum_documents" DROP CONSTRAINT IF EXISTS "curriculum_documents_extraction_fidelity_ck";
ALTER TABLE "curriculum_documents" DROP COLUMN IF EXISTS "extractor_version";
ALTER TABLE "curriculum_documents" DROP COLUMN IF EXISTS "extraction_omitted";
ALTER TABLE "curriculum_documents" DROP COLUMN IF EXISTS "extraction_coverage";
ALTER TABLE "curriculum_documents" DROP COLUMN IF EXISTS "extraction_origin";
ALTER TABLE "curriculum_documents" DROP COLUMN IF EXISTS "extraction_fidelity";
