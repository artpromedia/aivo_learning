-- ============================================================================
-- DOWN migration for journaled migration 0451_content_reviewer_identity
-- Reverses: drizzle/0451_content_reviewer_identity.sql
-- Hand-written and reviewed. Apply via:
--   pnpm --filter @aivo/db run db:migrate:down   (never psql by hand in prod)
-- Drops the reviewer-identity trigger, constraints and index, then the two
-- columns. The columns' values (which account each registry entry is bound
-- to, which account recorded each review) are exported first by
-- destructive-exports.json. Review rows themselves are kept.
-- After this rollback learning-svc must also be rolled back: the code that
-- records reviews from the authenticated caller writes these columns.
-- ============================================================================

DROP TRIGGER IF EXISTS "learning_content_reviews_registered_reviewer" ON "learning_content_reviews";
DROP FUNCTION IF EXISTS "learning_content_review_registered_reviewer"();
DROP INDEX IF EXISTS "learning_content_reviews_one_approval_uq";
ALTER TABLE "learning_content_reviews" DROP CONSTRAINT IF EXISTS "learning_content_reviews_reviewer_is_recorder";
ALTER TABLE "learning_content_reviews" DROP COLUMN IF EXISTS "reviewer_user_id";
ALTER TABLE "content_reviewers" DROP CONSTRAINT IF EXISTS "content_reviewers_not_self_registered";
DROP INDEX IF EXISTS "content_reviewers_user_uq";
ALTER TABLE "content_reviewers" DROP COLUMN IF EXISTS "user_id";
