-- ============================================================================
-- DOWN migration for journaled migration 0268_payment_replay_recovery
-- Reverses: drizzle/0268_payment_replay_recovery.sql
-- Hand-written and reviewed (R15). Apply via:
--   pnpm --filter @aivo/db run db:migrate:down   (never psql by hand in prod)
--
-- Reversal scope: drops apple_notification_events.signed_payload and the
-- billing_job_cursors table.
--
-- DATA EFFECT ON ROLLBACK — read before running in production:
--   * dropping signed_payload makes every not-yet-applied Apple inbox row
--     unrecoverable-by-replay again (reconciliation remains the only path);
--   * dropping billing_job_cursors loses in-progress sweep positions — the
--     next reconciliation run restarts from the beginning of the
--     population, which is the pre-0268 behavior.
-- ============================================================================

ALTER TABLE "apple_notification_events"
  DROP COLUMN IF EXISTS "signed_payload";

DROP TABLE IF EXISTS "billing_job_cursors";
