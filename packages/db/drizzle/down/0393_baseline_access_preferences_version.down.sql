-- ============================================================================
-- DOWN migration for journaled migration 0393_baseline_access_preferences_version
-- Reverses: drizzle/0393_baseline_access_preferences_version.sql
-- Hand-written and reviewed. Apply via:
--   pnpm --filter @aivo/db run db:migrate:down   (never psql by hand in prod)
-- Drops the check constraints, then the version + baseline access-choice
-- columns. The `prefs` JSONB profile (the pre-0393 row) is untouched.
-- -- IRREVERSIBLE: the recorded baseline access choices (response mode,
-- read-aloud, who/when) and the version counter are lost. Restore path: the
-- audit_events rows (event_type BASELINE_ACCESS_PREFERENCES_UPDATED) record
-- every write with the chosen values; an operator can replay them.
-- ============================================================================

ALTER TABLE "learner_accessibility_prefs" DROP CONSTRAINT IF EXISTS "ck_learner_accessibility_prefs_version_positive";
ALTER TABLE "learner_accessibility_prefs" DROP CONSTRAINT IF EXISTS "ck_learner_accessibility_prefs_baseline_read_aloud";
ALTER TABLE "learner_accessibility_prefs" DROP CONSTRAINT IF EXISTS "ck_learner_accessibility_prefs_baseline_response_mode";

ALTER TABLE "learner_accessibility_prefs"
  DROP COLUMN IF EXISTS "baseline_access_updated_at",
  DROP COLUMN IF EXISTS "baseline_access_updated_by",
  DROP COLUMN IF EXISTS "baseline_read_aloud",
  DROP COLUMN IF EXISTS "baseline_response_mode",
  DROP COLUMN IF EXISTS "version";
