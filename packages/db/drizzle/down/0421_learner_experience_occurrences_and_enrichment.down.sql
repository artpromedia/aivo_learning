-- ============================================================================
-- DOWN migration for journaled migration 0421_learner_experience_occurrences_and_enrichment
-- Reverses: drizzle/0421_learner_experience_occurrences_and_enrichment.sql
-- Apply via: pnpm --filter @aivo/db run db:migrate:down  (never psql by hand in prod)
-- ============================================================================

DELETE FROM "content_review_assignments" WHERE "content_kind" IN ('concept_bundle', 'objective_teaching_pack');

DELETE FROM "learning_content_reviews" WHERE "content_kind" IN ('concept_bundle', 'objective_teaching_pack');

ALTER TABLE "learning_content_reviews" DROP CONSTRAINT IF EXISTS "learning_content_reviews_content_kind_check";

ALTER TABLE "learning_content_reviews" ADD CONSTRAINT "learning_content_reviews_content_kind_check" CHECK ("content_kind" IN ('project_template','project_rubric','co_learning_followup','co_learning_cue_set','explanation_extension','cross_domain_relation','cross_domain_no_bridge','studio_practice_wrapper','studio_practice_lessons','scored_lesson_forms'));

DROP TRIGGER IF EXISTS "aivo_privacy_erasure_fence" ON "learner_enrichment_sessions";

DROP TRIGGER IF EXISTS "aivo_privacy_erasure_fence" ON "learner_plan_task_occurrences";

ALTER TABLE "scratch_pad_recognition_results" DROP COLUMN IF EXISTS "receipt_digest";

ALTER TABLE "scratch_pad_recognition_results" DROP COLUMN IF EXISTS "resolution_mode";

ALTER TABLE "scratch_pad_recognition_results" DROP COLUMN IF EXISTS "scoring_construct";

ALTER TABLE "scratch_pad_recognition_results" DROP COLUMN IF EXISTS "operation_id";

ALTER TABLE "scratch_pad_recognition_results" DROP COLUMN IF EXISTS "lesson_step_id";

ALTER TABLE "scratch_pad_recognition_results" DROP COLUMN IF EXISTS "lesson_session_id";

ALTER TABLE "scratch_pad_recognition_results" DROP COLUMN IF EXISTS "artifact_revision";

ALTER TABLE "scratch_pad_recognition_results" DROP COLUMN IF EXISTS "artifact_id";

ALTER TABLE "scratch_pad_artifacts" DROP COLUMN IF EXISTS "artifact_revision";

ALTER TABLE "scratch_pad_strokes" DROP COLUMN IF EXISTS "payload_digest";

ALTER TABLE "learner_recognition_grants" DROP COLUMN IF EXISTS "retraction_reason";

ALTER TABLE "learner_recognition_grants" DROP COLUMN IF EXISTS "retracted_at";

ALTER TABLE "learner_recognition_grants" DROP COLUMN IF EXISTS "policy_version";

ALTER TABLE "learner_recognition_grants" DROP COLUMN IF EXISTS "objective_id";

ALTER TABLE "learner_recognition_grants" DROP COLUMN IF EXISTS "evidence_outcome";

DROP INDEX IF EXISTS "offline_package_grants_occurrence_idx";

ALTER TABLE "offline_package_grants" DROP COLUMN IF EXISTS "task_occurrence_id";

ALTER TABLE "lesson_sessions" DROP COLUMN IF EXISTS "assignment_version";

ALTER TABLE "lesson_sessions" DROP COLUMN IF EXISTS "assignment_id";

ALTER TABLE "lesson_sessions" DROP COLUMN IF EXISTS "task_occurrence_id";

DROP INDEX IF EXISTS "idx_learner_enrichment_learner";

DROP INDEX IF EXISTS "uq_learner_enrichment_content";

DROP TABLE IF EXISTS "learner_enrichment_sessions";

DROP INDEX IF EXISTS "idx_learner_plan_task_occ_session";

DROP INDEX IF EXISTS "idx_learner_plan_task_occ_day";

DROP INDEX IF EXISTS "uq_learner_plan_task_occ_slot";

DROP TABLE IF EXISTS "learner_plan_task_occurrences";
