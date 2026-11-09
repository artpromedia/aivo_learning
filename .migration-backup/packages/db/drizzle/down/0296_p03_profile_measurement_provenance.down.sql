-- ============================================================================
-- DOWN migration for journaled migration 0296_p03_profile_measurement_provenance
-- Reverses: drizzle/0296_p03_profile_measurement_provenance.sql
-- Hand-written (P03); reviewed against the generator's conventions.
-- Apply via: pnpm --filter @aivo/db run db:migrate:down  (never psql by hand in prod)
-- ============================================================================

-- Rollback analysis: seven nullable columns, two CHECK constraints, two new
-- indexes. Dropping the columns loses the measurement provenance written while
-- 0296 was live (assessment dates, the source session / measured-from links,
-- the persisted four-area coverage, the estimator version and the measurement
-- lineage); the revisions themselves, their placements and their review state
-- are untouched. The migrate-down runner exports those values to JSONL first
-- (destructive-exports.json), so the rollback is lossless by default. Without
-- the columns every revision reads as a legacy one again (the contracts'
-- legacy rule), exactly the pre-0296 behaviour.
--
-- "uq_learner_adaptive_profiles_version" is NOT dropped: 0176 created it and
-- 0296 only re-declared it (IF NOT EXISTS, a no-op on every journal-managed
-- database) — dropping it here would remove 0176's per-learner version guard.
DROP INDEX IF EXISTS "learner_adaptive_profiles_governing_idx";
--> statement-breakpoint
DROP INDEX IF EXISTS "uq_lap_baseline_session";
--> statement-breakpoint
ALTER TABLE "learner_adaptive_profiles" DROP CONSTRAINT IF EXISTS "learner_adaptive_profiles_measurement_lineage_ck";
--> statement-breakpoint
ALTER TABLE "learner_adaptive_profiles" DROP CONSTRAINT IF EXISTS "learner_adaptive_profiles_discovery_coverage_ck";
--> statement-breakpoint
ALTER TABLE "learner_adaptive_profiles" DROP COLUMN IF EXISTS "measurement_lineage";
--> statement-breakpoint
ALTER TABLE "learner_adaptive_profiles" DROP COLUMN IF EXISTS "estimator_version";
--> statement-breakpoint
ALTER TABLE "learner_adaptive_profiles" DROP COLUMN IF EXISTS "discovery_coverage";
--> statement-breakpoint
ALTER TABLE "learner_adaptive_profiles" DROP COLUMN IF EXISTS "measured_from_revision_id";
--> statement-breakpoint
ALTER TABLE "learner_adaptive_profiles" DROP COLUMN IF EXISTS "source_baseline_session_id";
--> statement-breakpoint
ALTER TABLE "learner_adaptive_profiles" DROP COLUMN IF EXISTS "assessment_started_at";
--> statement-breakpoint
ALTER TABLE "learner_adaptive_profiles" DROP COLUMN IF EXISTS "assessed_at";
