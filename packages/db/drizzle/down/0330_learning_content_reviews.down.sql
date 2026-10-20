-- DOWN migration for journaled migration 0330_learning_content_reviews
-- Reverses: drizzle/0330_learning_content_reviews.sql
-- LOSSY: the human review record is dropped (migrate-down exports it first).
-- Every item falls back to draft_pending_review under the rolled-back code,
-- which is the safe direction: nothing is presented as reviewed.
DROP TABLE IF EXISTS "learning_content_reviews";
