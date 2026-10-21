-- DOWN migration for journaled migration 0321_tutor_evidence_lifecycle
-- Reverses: drizzle/0321_tutor_evidence_lifecycle.sql

ALTER TABLE "tutor_scoring_receipts" DROP COLUMN IF EXISTS "content_pack_version";
ALTER TABLE "tutor_scoring_receipts" DROP COLUMN IF EXISTS "content_pack_id";
ALTER TABLE "tutor_scoring_receipts" DROP COLUMN IF EXISTS "activity_id";
ALTER TABLE "tutor_served_surfaces" DROP COLUMN IF EXISTS "content_pack_version";
ALTER TABLE "tutor_served_surfaces" DROP COLUMN IF EXISTS "content_pack_id";
ALTER TABLE "tutor_served_surfaces" DROP COLUMN IF EXISTS "activity_id";
DROP TABLE IF EXISTS "tutor_outcome_receipt_claims";
ALTER TABLE "tutor_outcome_records" DROP CONSTRAINT IF EXISTS "tutor_outcome_records_completeness_ck";
-- LOSSY: prior_documents holds the provisional summaries enriched records
-- replaced, and completeness/summary_revision distinguish provisional from
-- final records. Export them before rolling back if that history matters.
ALTER TABLE "tutor_outcome_records" DROP COLUMN IF EXISTS "updated_at";
ALTER TABLE "tutor_outcome_records" DROP COLUMN IF EXISTS "prior_documents";
ALTER TABLE "tutor_outcome_records" DROP COLUMN IF EXISTS "summary_revision";
ALTER TABLE "tutor_outcome_records" DROP COLUMN IF EXISTS "completeness";
DROP INDEX IF EXISTS "tutor_learning_plans_session_root_uq";
-- 'duplicate_root' rows stay marked: they were never canonical, and
-- restoring them to 'active' would re-create the ambiguity.
