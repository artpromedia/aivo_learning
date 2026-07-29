-- ============================================================================
-- DOWN migration for journaled migration 0180_curriculum_alignment_domain
-- Reverses: drizzle/0180_curriculum_alignment_domain.sql
-- Apply via: pnpm --filter @aivo/db run db:migrate:down  (never psql by hand in prod)
--
-- Drops the curriculum-alignment domain tables and the learner affiliation
-- confirmation columns. Data loss on rollback is the curriculum registry /
-- versions / assignments / requests and affiliation confirmations captured
-- since 0180 (none of which existed before it). Legacy stores
-- (syllabus_uploads / term_syllabi / curriculum_uploads) are untouched, so
-- pre-0180 behavior is fully restored.
-- ============================================================================

ALTER TABLE "learners" DROP COLUMN IF EXISTS "classroom_hint";
ALTER TABLE "learners" DROP COLUMN IF EXISTS "external_school";
ALTER TABLE "learners" DROP COLUMN IF EXISTS "affiliation_evidence";
ALTER TABLE "learners" DROP COLUMN IF EXISTS "confirmation_source";
ALTER TABLE "learners" DROP COLUMN IF EXISTS "affiliation_confirmed_by";
ALTER TABLE "learners" DROP COLUMN IF EXISTS "parent_confirmed_at";
ALTER TABLE "learners" DROP COLUMN IF EXISTS "affiliation_status";

DROP TABLE IF EXISTS "learner_affiliation_history";
DROP TABLE IF EXISTS "curriculum_requests";
DROP TABLE IF EXISTS "curriculum_assignments";
DROP TABLE IF EXISTS "curriculum_objective_standards";
DROP TABLE IF EXISTS "curriculum_unit_objectives";
DROP TABLE IF EXISTS "curriculum_version_units";
DROP TABLE IF EXISTS "curriculum_versions";
DROP TABLE IF EXISTS "curriculum_parse_jobs";
DROP TABLE IF EXISTS "curriculum_documents";
DROP TABLE IF EXISTS "curriculum_sources";
