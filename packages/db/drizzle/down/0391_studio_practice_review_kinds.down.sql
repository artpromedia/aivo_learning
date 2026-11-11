-- ============================================================================
-- DOWN migration for journaled migration 0391_studio_practice_review_kinds
-- Reverses: drizzle/0391_studio_practice_review_kinds.sql
-- Hand-written and reviewed. Apply via:
--   pnpm --filter @aivo/db run db:migrate:down   (never psql by hand in prod)
--
-- DATA EFFECT ON ROLLBACK — read before running in production:
-- deletes human reviews and review-queue assignments of the two studio
-- practice kinds (the reviews would violate the restored kind constraint,
-- and pre-0391 code has no registry item for either kind). Every one of
-- those rows is exported first (destructive-exports.json). Serving is not
-- affected: studio practice lessons are not gated on a review, so no lesson
-- starts or stops being served by this rollback.
-- ============================================================================

DELETE FROM "content_review_assignments" WHERE "content_kind" IN ('studio_practice_wrapper','studio_practice_lessons');
DELETE FROM "learning_content_reviews" WHERE "content_kind" IN ('studio_practice_wrapper','studio_practice_lessons');
ALTER TABLE "learning_content_reviews" DROP CONSTRAINT IF EXISTS "learning_content_reviews_content_kind_check";
ALTER TABLE "learning_content_reviews" ADD CONSTRAINT "learning_content_reviews_content_kind_check" CHECK ("content_kind" IN ('project_template','project_rubric','co_learning_followup','co_learning_cue_set','explanation_extension','cross_domain_relation','cross_domain_no_bridge'));
