-- ============================================================================
-- DOWN migration for apps/web journal 0075_today_occurrences_retention_enrichment
-- Reverses: apps/web/src/server/db/migrations/0075_today_occurrences_retention_enrichment.sql
-- Hand-written and reviewed. Apply via: node packages/db/scripts/run-journal-down.mjs \
--   --journal-dir apps/web/src/server/db/migrations --steps N
-- ============================================================================

DO $$
DECLARE
  offending integer;
BEGIN
  SELECT count(*) INTO offending FROM (
    SELECT 1
      FROM "web_retention_events"
     WHERE "client_op_id" IS NOT NULL
     GROUP BY "tenant_id", "client_op_id"
    HAVING count(*) > 1
  ) d;
  IF offending > 0 THEN
    RAISE EXCEPTION USING
      MESSAGE = format('0075 rollback refused: %s (tenant_id, client_op_id) pair(s) in web_retention_events exist across multiple checks/learners and cannot fit pre-0075 unique key', offending),
      HINT = 'Export and deduplicate cross-check client_op_id rows in web_retention_events before rolling back.',
      ERRCODE = 'unique_violation';
  END IF;
END $$;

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

DROP INDEX IF EXISTS "web_lesson_shell_session_occ_idx";
ALTER TABLE "web_lesson_shell_sessions" DROP COLUMN IF EXISTS "completion_id";
ALTER TABLE "web_lesson_shell_sessions" DROP COLUMN IF EXISTS "assignment_version";
ALTER TABLE "web_lesson_shell_sessions" DROP COLUMN IF EXISTS "assignment_id";
ALTER TABLE "web_lesson_shell_sessions" DROP COLUMN IF EXISTS "objective_id";
ALTER TABLE "web_lesson_shell_sessions" DROP COLUMN IF EXISTS "task_occurrence_id";

ALTER TABLE "web_learner_accessibility_prefs" DROP COLUMN IF EXISTS "version";

DROP INDEX IF EXISTS "web_retention_event_actor_check_op_uq";
CREATE UNIQUE INDEX IF NOT EXISTS "web_retention_event_op_uq"
  ON "web_retention_events" USING btree ("tenant_id","client_op_id");
ALTER TABLE "web_retention_events" DROP COLUMN IF EXISTS "result_json";
ALTER TABLE "web_retention_events" DROP COLUMN IF EXISTS "payload_digest";

ALTER TABLE "web_retention_checks" DROP COLUMN IF EXISTS "spawned_next_cycle";
ALTER TABLE "web_retention_checks" DROP COLUMN IF EXISTS "retry_choice_id";
ALTER TABLE "web_retention_checks" DROP COLUMN IF EXISTS "assistance_used";
ALTER TABLE "web_retention_checks" DROP COLUMN IF EXISTS "initial_choice_id";
ALTER TABLE "web_retention_checks" DROP COLUMN IF EXISTS "evidence_mode";
ALTER TABLE "web_retention_checks" DROP COLUMN IF EXISTS "content_version";
ALTER TABLE "web_retention_checks" DROP COLUMN IF EXISTS "form_id";

DROP INDEX IF EXISTS "web_learner_enrichment_learner_idx";
DROP INDEX IF EXISTS "web_learner_enrichment_content_uq";
DROP TABLE IF EXISTS "web_learner_enrichment_progress";

DROP INDEX IF EXISTS "web_adaptive_task_occ_session_idx";
DROP INDEX IF EXISTS "web_adaptive_task_occ_day_idx";
DROP INDEX IF EXISTS "web_adaptive_task_occ_slot_uq";
DROP TABLE IF EXISTS "web_adaptive_task_occurrences";
