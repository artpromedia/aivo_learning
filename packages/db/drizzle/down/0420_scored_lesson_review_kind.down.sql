-- ============================================================================
-- DOWN migration for journaled migration 0420_scored_lesson_review_kind
-- Reverses: drizzle/0420_scored_lesson_review_kind.sql
-- Hand-written and reviewed. Apply via:
--   pnpm --filter @aivo/db run db:migrate:down   (never psql by hand in prod)
--
-- DATA EFFECT ON ROLLBACK — read before running in production:
-- deletes human reviews and review-queue assignments of the scored lesson
-- kind (the reviews would violate the restored kind constraint, and pre-0420
-- code has no registry item for the kind). Every one of those rows is
-- exported first (destructive-exports.json). Serving effect: pre-0420 code
-- has no scored lessons, so the skills they teach go back to their studio
-- practice lessons. Sessions already served keep their stored lesson, state,
-- attempts and recorded evidence role: nothing in lesson_sessions,
-- lesson_shell_events or mastery_observations is touched.
-- ============================================================================

DELETE FROM "content_review_assignments" WHERE "content_kind" IN ('scored_lesson_forms');
DELETE FROM "learning_content_reviews" WHERE "content_kind" IN ('scored_lesson_forms');
ALTER TABLE "learning_content_reviews" DROP CONSTRAINT IF EXISTS "learning_content_reviews_content_kind_check";
ALTER TABLE "learning_content_reviews" ADD CONSTRAINT "learning_content_reviews_content_kind_check" CHECK ("content_kind" IN ('project_template','project_rubric','co_learning_followup','co_learning_cue_set','explanation_extension','cross_domain_relation','cross_domain_no_bridge','studio_practice_wrapper','studio_practice_lessons'));
