-- ============================================================================
-- DOWN migration for journaled migration 0255_acquisition_ledger
-- Reverses: drizzle/0255_acquisition_ledger.sql
-- Hand-written and reviewed (CC-24): drops the tombstone hook, then the
-- append-only / guard triggers and their functions, then the six tables in
-- dependency order (acquisition_exclusions, raw_snapshot_approvals,
-- raw_objects → raw_snapshots → acquisition_runs → acquisition_plans), and
-- finally the shared guard functions.
-- Apply via: pnpm --filter @aivo/db run db:migrate:down  (never psql by hand in prod)
-- ============================================================================

DROP FUNCTION IF EXISTS "raw_snapshot_tombstone"(text, text, text);

DROP TRIGGER IF EXISTS "acquisition_exclusions_append_only_trg" ON "acquisition_exclusions";

DROP INDEX IF EXISTS "acquisition_exclusions_run_idx";

DROP TABLE IF EXISTS "acquisition_exclusions";

DROP TRIGGER IF EXISTS "raw_snapshot_approvals_append_only_trg" ON "raw_snapshot_approvals";

DROP TRIGGER IF EXISTS "raw_snapshot_approvals_guard_trg" ON "raw_snapshot_approvals";

DROP FUNCTION IF EXISTS "raw_snapshot_approvals_guard"();

DROP INDEX IF EXISTS "raw_snapshot_approvals_uq";

DROP TABLE IF EXISTS "raw_snapshot_approvals";

DROP TRIGGER IF EXISTS "raw_objects_append_only_trg" ON "raw_objects";

DROP TRIGGER IF EXISTS "raw_objects_key_guard_trg" ON "raw_objects";

DROP FUNCTION IF EXISTS "raw_objects_key_guard"();

DROP INDEX IF EXISTS "raw_objects_key_uq";

DROP TABLE IF EXISTS "raw_objects";

DROP TRIGGER IF EXISTS "raw_snapshots_review_guard_trg" ON "raw_snapshots";

DROP FUNCTION IF EXISTS "raw_snapshots_review_guard"();

DROP INDEX IF EXISTS "raw_snapshots_state_idx";

DROP INDEX IF EXISTS "raw_snapshots_identity_uq";

DROP TABLE IF EXISTS "raw_snapshots";

DROP TRIGGER IF EXISTS "acquisition_runs_append_only_trg" ON "acquisition_runs";

DROP TRIGGER IF EXISTS "acquisition_runs_outcome_honest_trg" ON "acquisition_runs";

DROP FUNCTION IF EXISTS "acquisition_run_outcome_honest"();

DROP INDEX IF EXISTS "acquisition_runs_plan_idx";

DROP INDEX IF EXISTS "acquisition_runs_receipt_uq";

DROP INDEX IF EXISTS "acquisition_runs_attempt_uq";

DROP TABLE IF EXISTS "acquisition_runs";

DROP TRIGGER IF EXISTS "acquisition_plans_append_only_trg" ON "acquisition_plans";

DROP INDEX IF EXISTS "acquisition_plans_plan_id_idx";

DROP INDEX IF EXISTS "acquisition_plans_digest_uq";

DROP TABLE IF EXISTS "acquisition_plans";

DROP FUNCTION IF EXISTS "acquisition_ledger_append_only"();

DROP FUNCTION IF EXISTS "acquisition_ledger_has_content_key"(jsonb);
