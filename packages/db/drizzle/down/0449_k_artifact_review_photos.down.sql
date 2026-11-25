-- ============================================================================
-- DOWN migration for journaled migration 0449_k_artifact_review_photos
-- Reverses: drizzle/0449_k_artifact_review_photos.sql
-- Hand-written and reviewed. Apply via:
--   pnpm --filter @aivo/db run db:migrate:down   (never psql by hand in prod)
-- Destructive to the additive layer only: drops the three kindergarten
-- artifact tables (their indexes, check constraints and erasure-fence
-- triggers go with them). No other table or column was touched by the
-- forward file. Rows are exported first by destructive-exports.json
-- (tutor_k_photo_object_deletions, tutor_k_artifact_reviews, tutor_k_photos).
-- Photo objects still in storage are NOT deleted by this file: drain
-- tutor_k_photo_object_deletions (and delete the objects of live
-- tutor_k_photos rows) before applying it.
-- ============================================================================

DROP INDEX IF EXISTS "idx_tutor_k_photo_object_deletions_due";
DROP INDEX IF EXISTS "uq_tutor_k_photo_object_deletions_key";
DROP TABLE IF EXISTS "tutor_k_photo_object_deletions";

DROP TRIGGER IF EXISTS "aivo_privacy_erasure_fence" ON "tutor_k_artifact_reviews";
DROP INDEX IF EXISTS "idx_tutor_k_artifact_reviews_session";
DROP INDEX IF EXISTS "idx_tutor_k_artifact_reviews_learner";
DROP INDEX IF EXISTS "uq_tutor_k_artifact_reviews_reviewer";
DROP TABLE IF EXISTS "tutor_k_artifact_reviews";

DROP TRIGGER IF EXISTS "aivo_privacy_erasure_fence" ON "tutor_k_photos";
DROP INDEX IF EXISTS "idx_tutor_k_photos_expiry";
DROP INDEX IF EXISTS "idx_tutor_k_photos_learner";
DROP TABLE IF EXISTS "tutor_k_photos";
