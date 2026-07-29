-- ============================================================================
-- DOWN migration for journaled migration 0182_curriculum_run_provenance
-- Reverses: drizzle/0182_curriculum_run_provenance.sql
-- Apply via: pnpm --filter @aivo/db run db:migrate:down  (never psql by hand in prod)
--
-- Drops the additive curriculum-provenance columns. Data loss on rollback is
-- the provenance itself (which did not exist before this migration); no run
-- content is touched.
-- ============================================================================

ALTER TABLE "assessment_responses" DROP COLUMN IF EXISTS "skill_id";
ALTER TABLE "assessment_responses" DROP COLUMN IF EXISTS "standard_ref";
ALTER TABLE "assessment_responses" DROP COLUMN IF EXISTS "curriculum_objective_id";

ALTER TABLE "assessment_attempts" DROP COLUMN IF EXISTS "curriculum_provenance";
ALTER TABLE "assessment_attempts" DROP COLUMN IF EXISTS "curriculum_objective_ids";
ALTER TABLE "assessment_attempts" DROP COLUMN IF EXISTS "curriculum_version_id";
ALTER TABLE "assessment_attempts" DROP COLUMN IF EXISTS "curriculum_source";

ALTER TABLE "homework_sessions" DROP COLUMN IF EXISTS "curriculum_objective_ids";
ALTER TABLE "homework_sessions" DROP COLUMN IF EXISTS "curriculum_unit_id";
ALTER TABLE "homework_sessions" DROP COLUMN IF EXISTS "curriculum_version_id";
ALTER TABLE "homework_sessions" DROP COLUMN IF EXISTS "curriculum_provenance";
ALTER TABLE "homework_sessions" DROP COLUMN IF EXISTS "curriculum_source";

DROP INDEX IF EXISTS "tutor_sessions_curriculum_version_idx";
ALTER TABLE "tutor_sessions" DROP COLUMN IF EXISTS "curriculum_objective_ids";
ALTER TABLE "tutor_sessions" DROP COLUMN IF EXISTS "curriculum_unit_id";
ALTER TABLE "tutor_sessions" DROP COLUMN IF EXISTS "curriculum_version_id";
ALTER TABLE "tutor_sessions" DROP COLUMN IF EXISTS "curriculum_provenance";
ALTER TABLE "tutor_sessions" DROP COLUMN IF EXISTS "curriculum_source";

DROP INDEX IF EXISTS "lesson_sessions_curriculum_version_idx";
ALTER TABLE "lesson_sessions" DROP COLUMN IF EXISTS "curriculum_objective_ids";
ALTER TABLE "lesson_sessions" DROP COLUMN IF EXISTS "curriculum_unit_id";
ALTER TABLE "lesson_sessions" DROP COLUMN IF EXISTS "curriculum_version_id";
