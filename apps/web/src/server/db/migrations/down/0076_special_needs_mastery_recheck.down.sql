-- ============================================================================
-- DOWN migration for apps/web journal 0076_special_needs_mastery_recheck
-- Reverses: apps/web/src/server/db/migrations/0076_special_needs_mastery_recheck.sql
-- Hand-written and reviewed. Apply via: node packages/db/scripts/run-journal-down.mjs \
--   --journal-dir apps/web/src/server/db/migrations --steps N
-- ============================================================================

DROP INDEX IF EXISTS "special_needs_mastery_rechecks_status_idx";
DROP INDEX IF EXISTS "special_needs_mastery_rechecks_learner_subject_uq";
DROP TABLE IF EXISTS "special_needs_mastery_rechecks";
