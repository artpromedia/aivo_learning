-- ============================================================================
-- DOWN migration for journaled migration 0298_p02_measurement_scale_artifacts
-- Reverses: drizzle/0298_p02_measurement_scale_artifacts.sql
-- Hand-written (P02); reviewed against the generator's conventions.
-- Apply via: pnpm --filter @aivo/db run db:migrate:down  (never psql by hand in prod)
-- ============================================================================

-- Rollback analysis: one nullable column on learner_profiles and one new
-- table with its indexes, triggers and trigger function. Dropping the column
-- loses the per-subject measurement records written while 0298 was live (the
-- profile row, its θ and subject_thetas are untouched); dropping the table
-- loses every imported scale artifact. The migrate-down runner exports both
-- to JSONL first (destructive-exports.json), so the rollback is lossless by
-- default. Restoring after a re-apply: the export holds every column, so each
-- row goes back by INSERT from the JSONL (the trigger allows INSERT; the
-- CHECKs re-verify every projection against `document`, and a loader
-- recomputes the digest from it). The importer can only re-import an
-- artifact that still validates today — it refuses a withdrawn or expired
-- one, and cannot carry the withdrawal facts — so those rows are restored by
-- INSERT only. Without the table no claim can be backed by an artifact: every
-- precision claim degrades to a range / policy band, the pre-0298 behaviour.
-- The immutability trigger does not block DROP TABLE.
ALTER TABLE "learner_profiles" DROP CONSTRAINT IF EXISTS "learner_profiles_subject_estimates_ck";
--> statement-breakpoint
ALTER TABLE "learner_profiles" DROP COLUMN IF EXISTS "subject_estimates";
--> statement-breakpoint
DROP TRIGGER IF EXISTS "measurement_scale_artifacts_no_truncate_trg" ON "measurement_scale_artifacts";
--> statement-breakpoint
DROP TRIGGER IF EXISTS "measurement_scale_artifacts_immutable_trg" ON "measurement_scale_artifacts";
--> statement-breakpoint
DROP INDEX IF EXISTS "measurement_scale_artifacts_subject_idx";
--> statement-breakpoint
DROP INDEX IF EXISTS "uq_measurement_scale_artifact_digest";
--> statement-breakpoint
DROP INDEX IF EXISTS "uq_measurement_scale_artifact_id";
--> statement-breakpoint
DROP INDEX IF EXISTS "uq_measurement_scale_artifact_version";
--> statement-breakpoint
DROP TABLE IF EXISTS "measurement_scale_artifacts";
--> statement-breakpoint
DROP FUNCTION IF EXISTS "measurement_scale_artifact_immutable"();
