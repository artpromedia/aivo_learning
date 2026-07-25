-- ============================================================================
-- DOWN migration for journaled migration 0177_reconcile_legacy_recommendations
-- Reverses: drizzle/0177_reconcile_legacy_recommendations.sql
-- Apply via: pnpm --filter @aivo/db run db:migrate:down  (never psql by hand in prod)
--
-- Removes the migrated v2 rows (identified by their migration policy tag)
-- and clears the supersession markers. Legacy rows were never mutated
-- beyond the marker, so they resume as-is.
-- ============================================================================

UPDATE "brain_recommendations" SET "superseded_by_v2_id" = NULL;

DELETE FROM "profile_recommendations_v2" WHERE "policy_version" = 'legacy-migration-0177';

DROP INDEX IF EXISTS "idx_brain_recommendations_superseded";
ALTER TABLE "brain_recommendations" DROP COLUMN IF EXISTS "superseded_by_v2_id";
