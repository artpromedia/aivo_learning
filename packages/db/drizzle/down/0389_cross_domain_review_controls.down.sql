-- ============================================================================
-- DOWN migration for journaled migration 0389_cross_domain_review_controls
-- Reverses: drizzle/0389_cross_domain_review_controls.sql
-- Hand-written and reviewed. Apply via:
--   pnpm --filter @aivo/db run db:migrate:down   (never psql by hand in prod)
--
-- DATA EFFECT ON ROLLBACK — read before running in production:
-- drops the reviewer registry, the review queue and the learner cross-domain
-- controls, and deletes human reviews of the two cross-domain kinds (they
-- would violate the restored kind constraint). Every one of those rows is
-- exported first (destructive-exports.json). Without the controls table the
-- pre-0389 code does not read controls at all (cross-domain support is gated
-- off by default), so no declined support is silently re-enabled by code
-- that still reads it.
-- ============================================================================

DROP TABLE IF EXISTS "cross_domain_support_controls";
DROP TABLE IF EXISTS "content_review_assignments";
DROP TABLE IF EXISTS "content_reviewers";

DELETE FROM "learning_content_reviews" WHERE "content_kind" IN ('cross_domain_relation','cross_domain_no_bridge');
ALTER TABLE "learning_content_reviews" DROP CONSTRAINT IF EXISTS "learning_content_reviews_content_kind_check";
ALTER TABLE "learning_content_reviews" ADD CONSTRAINT "learning_content_reviews_content_kind_check" CHECK ("content_kind" IN ('project_template','project_rubric','co_learning_followup','co_learning_cue_set','explanation_extension'));
