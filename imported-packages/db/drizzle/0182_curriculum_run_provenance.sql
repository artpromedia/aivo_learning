-- GEN-ED Curriculum Alignment — exact-curriculum provenance on every run
-- surface (ADR 0013 §3; Phase 7 "persist the exact version, unit, objective,
-- standard, and effective date used").
--
-- lesson_sessions gets typed ids for the published curriculum consumed;
-- tutor_sessions / homework_sessions gain the same trio plus the resolver's
-- source/provenance columns they never had (their curriculum context lived
-- only inside the brain_context jsonb snapshot); assessment_attempts records
-- which version/objectives grounded the attempt; assessment_responses gains
-- per-item curriculum anchors (objective/standard/skill) so baseline items
-- are auditable per question, not per attempt.
--
-- Additive + nullable throughout: historical rows read "provenance
-- unrecorded", never fabricated. Supersede/republish never touches these.

ALTER TABLE "lesson_sessions" ADD COLUMN IF NOT EXISTS "curriculum_version_id" uuid;
ALTER TABLE "lesson_sessions" ADD COLUMN IF NOT EXISTS "curriculum_unit_id" uuid;
ALTER TABLE "lesson_sessions" ADD COLUMN IF NOT EXISTS "curriculum_objective_ids" jsonb DEFAULT '[]'::jsonb;
CREATE INDEX IF NOT EXISTS "lesson_sessions_curriculum_version_idx" ON "lesson_sessions" ("curriculum_version_id");

ALTER TABLE "tutor_sessions" ADD COLUMN IF NOT EXISTS "curriculum_source" varchar(40);
ALTER TABLE "tutor_sessions" ADD COLUMN IF NOT EXISTS "curriculum_provenance" jsonb DEFAULT '{}'::jsonb;
ALTER TABLE "tutor_sessions" ADD COLUMN IF NOT EXISTS "curriculum_version_id" uuid;
ALTER TABLE "tutor_sessions" ADD COLUMN IF NOT EXISTS "curriculum_unit_id" uuid;
ALTER TABLE "tutor_sessions" ADD COLUMN IF NOT EXISTS "curriculum_objective_ids" jsonb DEFAULT '[]'::jsonb;
CREATE INDEX IF NOT EXISTS "tutor_sessions_curriculum_version_idx" ON "tutor_sessions" ("curriculum_version_id");

ALTER TABLE "homework_sessions" ADD COLUMN IF NOT EXISTS "curriculum_source" varchar(40);
ALTER TABLE "homework_sessions" ADD COLUMN IF NOT EXISTS "curriculum_provenance" jsonb DEFAULT '{}'::jsonb;
ALTER TABLE "homework_sessions" ADD COLUMN IF NOT EXISTS "curriculum_version_id" uuid;
ALTER TABLE "homework_sessions" ADD COLUMN IF NOT EXISTS "curriculum_unit_id" uuid;
ALTER TABLE "homework_sessions" ADD COLUMN IF NOT EXISTS "curriculum_objective_ids" jsonb DEFAULT '[]'::jsonb;

ALTER TABLE "assessment_attempts" ADD COLUMN IF NOT EXISTS "curriculum_source" varchar(40);
ALTER TABLE "assessment_attempts" ADD COLUMN IF NOT EXISTS "curriculum_version_id" uuid;
ALTER TABLE "assessment_attempts" ADD COLUMN IF NOT EXISTS "curriculum_objective_ids" jsonb DEFAULT '[]'::jsonb;
ALTER TABLE "assessment_attempts" ADD COLUMN IF NOT EXISTS "curriculum_provenance" jsonb DEFAULT '{}'::jsonb;

ALTER TABLE "assessment_responses" ADD COLUMN IF NOT EXISTS "curriculum_objective_id" uuid;
ALTER TABLE "assessment_responses" ADD COLUMN IF NOT EXISTS "standard_ref" varchar(64);
ALTER TABLE "assessment_responses" ADD COLUMN IF NOT EXISTS "skill_id" varchar(128);
