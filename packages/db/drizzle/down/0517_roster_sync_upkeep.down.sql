-- ============================================================================
-- DOWN migration for journaled migration 0517_roster_sync_upkeep
-- Reverses: drizzle/0517_roster_sync_upkeep.sql
-- Hand-written and reviewed. Apply via:
--   pnpm --filter @aivo/db run db:migrate:down   (never psql by hand in prod)
-- LOSSY: drops roster_sync_schedules (the nightly roster sync of each
-- connection) and the two upkeep columns of roster_entity_links
-- (last_seen_run_id, absent_consecutive_runs). migrate-down exports the
-- schedules and the non-default link columns first (destructive-exports.json).
-- The roster links stay. Without the absence count a student who left the
-- roster is no longer set inactive after repeated absences, so
-- integration-svc's roster upkeep must be rolled back with it.
-- ============================================================================

DROP INDEX IF EXISTS "idx_roster_sync_schedules_tenant";
DROP INDEX IF EXISTS "idx_roster_sync_schedules_due";
DROP TABLE IF EXISTS "roster_sync_schedules";
ALTER TABLE "roster_entity_links"
  DROP COLUMN IF EXISTS "absent_consecutive_runs",
  DROP COLUMN IF EXISTS "last_seen_run_id";
