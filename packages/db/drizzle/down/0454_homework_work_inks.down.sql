-- ============================================================================
-- DOWN migration for journaled migration 0454_homework_work_inks
-- Reverses: drizzle/0454_homework_work_inks.sql
-- Hand-written and reviewed. Apply via:
--   pnpm --filter @aivo/db run db:migrate:down   (never psql by hand in prod)
-- Destructive to the additive layer only: drops homework_work_inks (its
-- indexes, check constraints and erasure-fence trigger go with it) and
-- narrows tutor_k_photo_object_deletions back to the three kindergarten
-- reasons. Rows are exported first by destructive-exports.json
-- (homework_work_inks). Queued `superseded` deletions are removed with the
-- constraint change: drain tutor_k_photo_object_deletions, and delete the
-- objects of live homework_work_inks rows (their storage_key), before
-- applying it. Ink objects still in storage are NOT deleted by this file.
-- ============================================================================

DELETE FROM "tutor_k_photo_object_deletions" WHERE "reason" = 'superseded';
ALTER TABLE "tutor_k_photo_object_deletions" DROP CONSTRAINT IF EXISTS "chk_tutor_k_photo_object_deletions_reason";
ALTER TABLE "tutor_k_photo_object_deletions" ADD CONSTRAINT "chk_tutor_k_photo_object_deletions_reason"
  CHECK ("reason" IN ('guardian_deleted', 'retention', 'erasure'));

DROP TRIGGER IF EXISTS "aivo_privacy_erasure_fence" ON "homework_work_inks";
DROP INDEX IF EXISTS "idx_homework_work_inks_learner";
DROP INDEX IF EXISTS "uq_homework_work_inks_item";
DROP TABLE IF EXISTS "homework_work_inks";
