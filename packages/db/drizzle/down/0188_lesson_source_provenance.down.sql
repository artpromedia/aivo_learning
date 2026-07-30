-- ============================================================================
-- DOWN migration for journaled migration 0188_lesson_source_provenance
-- Reverses: drizzle/0188_lesson_source_provenance.sql
-- Apply via: pnpm --filter @aivo/db run db:migrate:down  (never psql by hand in prod)
--
-- Drops the lesson source-provenance columns and the extended generation
-- cache-key columns. Data loss on rollback is the per-serve source/gate
-- provenance and cache-key metadata captured since 0188. Lesson sessions,
-- scripts and summaries themselves are untouched, so pre-0188 behavior is
-- fully restored.
-- ============================================================================

DROP INDEX IF EXISTS "generated_lesson_scripts_cache_key_idx";
ALTER TABLE "generated_lesson_scripts" DROP COLUMN IF EXISTS "retirement_reason";
ALTER TABLE "generated_lesson_scripts" DROP COLUMN IF EXISTS "retired_at";
ALTER TABLE "generated_lesson_scripts" DROP COLUMN IF EXISTS "safety_gate_result";
ALTER TABLE "generated_lesson_scripts" DROP COLUMN IF EXISTS "content_hash";
ALTER TABLE "generated_lesson_scripts" DROP COLUMN IF EXISTS "curriculum_version_ref";
ALTER TABLE "generated_lesson_scripts" DROP COLUMN IF EXISTS "model_policy_version";
ALTER TABLE "generated_lesson_scripts" DROP COLUMN IF EXISTS "prompt_version";
ALTER TABLE "generated_lesson_scripts" DROP COLUMN IF EXISTS "access_plan_class";
ALTER TABLE "generated_lesson_scripts" DROP COLUMN IF EXISTS "locale";

DROP INDEX IF EXISTS "lesson_sessions_content_source_idx";
ALTER TABLE "lesson_sessions" DROP COLUMN IF EXISTS "content_hash";
ALTER TABLE "lesson_sessions" DROP COLUMN IF EXISTS "content_generated_at";
ALTER TABLE "lesson_sessions" DROP COLUMN IF EXISTS "fallback_reason";
ALTER TABLE "lesson_sessions" DROP COLUMN IF EXISTS "safety_gate_result";
ALTER TABLE "lesson_sessions" DROP COLUMN IF EXISTS "quality_gate_result";
ALTER TABLE "lesson_sessions" DROP COLUMN IF EXISTS "access_plan_version";
ALTER TABLE "lesson_sessions" DROP COLUMN IF EXISTS "skill_id";
ALTER TABLE "lesson_sessions" DROP COLUMN IF EXISTS "model_policy_version";
ALTER TABLE "lesson_sessions" DROP COLUMN IF EXISTS "prompt_version";
ALTER TABLE "lesson_sessions" DROP COLUMN IF EXISTS "content_model";
ALTER TABLE "lesson_sessions" DROP COLUMN IF EXISTS "generated_script_id";
ALTER TABLE "lesson_sessions" DROP COLUMN IF EXISTS "generation_mode";
ALTER TABLE "lesson_sessions" DROP COLUMN IF EXISTS "content_source";
