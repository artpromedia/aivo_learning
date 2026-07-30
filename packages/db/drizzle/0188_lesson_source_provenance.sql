-- Lesson source provenance + safe generation cache key (ADR 0014).
--
-- Every lesson serve becomes an honest, persisted claim:
--   lesson_sessions gains content_source / generation_mode / model + prompt
--   provenance / gate results / fallback_reason / content_hash — "generated"
--   stops being a template-id prefix heuristic, and an authored fallback
--   always carries its reason (silent fallback is a contract violation).
--
-- generated_lesson_scripts gains the safe cache-key dimensions
-- (access_plan_class, locale, prompt_version, model_policy_version,
-- curriculum_version_ref) plus content_hash, safety gate verdicts and a
-- dated retirement ledger. The cache key is cross-learner by design and MUST
-- NEVER contain learner PII.
--
-- Additive only.

ALTER TABLE "lesson_sessions" ADD COLUMN IF NOT EXISTS "content_source" varchar(30);
ALTER TABLE "lesson_sessions" ADD COLUMN IF NOT EXISTS "generation_mode" varchar(20);
ALTER TABLE "lesson_sessions" ADD COLUMN IF NOT EXISTS "generated_script_id" uuid;
ALTER TABLE "lesson_sessions" ADD COLUMN IF NOT EXISTS "content_model" varchar(100);
ALTER TABLE "lesson_sessions" ADD COLUMN IF NOT EXISTS "prompt_version" varchar(60);
ALTER TABLE "lesson_sessions" ADD COLUMN IF NOT EXISTS "model_policy_version" varchar(60);
ALTER TABLE "lesson_sessions" ADD COLUMN IF NOT EXISTS "skill_id" varchar(128);
ALTER TABLE "lesson_sessions" ADD COLUMN IF NOT EXISTS "access_plan_version" varchar(60);
ALTER TABLE "lesson_sessions" ADD COLUMN IF NOT EXISTS "quality_gate_result" jsonb;
ALTER TABLE "lesson_sessions" ADD COLUMN IF NOT EXISTS "safety_gate_result" jsonb;
ALTER TABLE "lesson_sessions" ADD COLUMN IF NOT EXISTS "fallback_reason" varchar(120);
ALTER TABLE "lesson_sessions" ADD COLUMN IF NOT EXISTS "content_generated_at" timestamp;
ALTER TABLE "lesson_sessions" ADD COLUMN IF NOT EXISTS "content_hash" varchar(80);
CREATE INDEX IF NOT EXISTS "lesson_sessions_content_source_idx"
  ON "lesson_sessions" ("content_source", "started_at");

ALTER TABLE "generated_lesson_scripts" ADD COLUMN IF NOT EXISTS "locale" text NOT NULL DEFAULT 'en';
ALTER TABLE "generated_lesson_scripts" ADD COLUMN IF NOT EXISTS "access_plan_class" text NOT NULL DEFAULT 'standard';
ALTER TABLE "generated_lesson_scripts" ADD COLUMN IF NOT EXISTS "prompt_version" text;
ALTER TABLE "generated_lesson_scripts" ADD COLUMN IF NOT EXISTS "model_policy_version" text;
ALTER TABLE "generated_lesson_scripts" ADD COLUMN IF NOT EXISTS "curriculum_version_ref" text;
ALTER TABLE "generated_lesson_scripts" ADD COLUMN IF NOT EXISTS "content_hash" varchar(80);
ALTER TABLE "generated_lesson_scripts" ADD COLUMN IF NOT EXISTS "safety_gate_result" jsonb;
ALTER TABLE "generated_lesson_scripts" ADD COLUMN IF NOT EXISTS "retired_at" timestamp;
ALTER TABLE "generated_lesson_scripts" ADD COLUMN IF NOT EXISTS "retirement_reason" text;
CREATE INDEX IF NOT EXISTS "generated_lesson_scripts_cache_key_idx"
  ON "generated_lesson_scripts" (
    "tutor_slug", "skill_code", "grade_target", "delivery_level",
    "access_plan_class", "locale", "prompt_version", "model_policy_version",
    "status"
  );
