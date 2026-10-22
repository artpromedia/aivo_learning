-- DOWN migration for journaled migration 0334_explanation_extension_reviews
-- Reverses: drizzle/0334_explanation_extension_reviews.sql
-- LOSSY for explanation_extension reviews only (exported first, see
-- destructive-exports.json): the rows are removed so the original CHECK can be
-- restored. Rolled-back code has no extension kind, so every expanded
-- explanation reads as draft — the safe direction.
DELETE FROM "learning_content_reviews" WHERE "content_kind" = 'explanation_extension';
--> statement-breakpoint
ALTER TABLE "learning_content_reviews" DROP CONSTRAINT IF EXISTS "learning_content_reviews_content_kind_check";
--> statement-breakpoint
ALTER TABLE "learning_content_reviews" ADD CONSTRAINT "learning_content_reviews_content_kind_check" CHECK ("content_kind" IN ('project_template','project_rubric','co_learning_followup','co_learning_cue_set'));
