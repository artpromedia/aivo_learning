-- ============================================================================
-- DOWN migration for journaled migration 0267_event_dedup_inbox_states
-- Reverses: drizzle/0267_event_dedup_inbox_states.sql
-- Hand-written and reviewed (R06). Apply via:
--   pnpm --filter @aivo/db run db:migrate:down   (never psql by hand in prod)
--
-- Reversal scope: restores the pre-0267 outcome check constraint.
--
-- DATA EFFECT ON ROLLBACK — read before running in production:
-- rows currently in the non-terminal inbox states ('RECEIVED',
-- 'ENQUEUE_FAILED') would violate the restored constraint. They are
-- normalized to 'FAILED' first, which means the pre-0267 code treats them
-- as terminal: any in-flight recoverable notifications stop being
-- re-processable and their courses converge only on the next scheduled
-- full/reconcile sync.
-- ============================================================================

UPDATE "integration_event_dedup"
  SET "outcome" = 'FAILED'
  WHERE "outcome" IN ('RECEIVED', 'ENQUEUE_FAILED');

ALTER TABLE "integration_event_dedup"
  DROP CONSTRAINT "integration_event_dedup_outcome_chk";

ALTER TABLE "integration_event_dedup"
  ADD CONSTRAINT "integration_event_dedup_outcome_chk" CHECK (
    "outcome" IN ('PROCESSED', 'SKIPPED_DUPLICATE', 'SKIPPED_UNKNOWN', 'FAILED')
  );
