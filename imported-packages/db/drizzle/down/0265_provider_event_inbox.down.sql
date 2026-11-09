-- ============================================================================
-- DOWN migration for journaled migration 0265_provider_event_inbox
-- Reverses: drizzle/0265_provider_event_inbox.sql
-- Hand-written and reviewed (GL-F04). Apply via:
--   pnpm --filter @aivo/db run db:migrate:down   (never psql by hand in prod)
--
-- Reversal scope: drops the six inbox columns, the status index and the status
-- CHECK from each of the three provider-event tables. The pre-existing
-- columns (id / key, type, received_at, processed_at, error) are untouched, so
-- rolling back returns the tables to bare dedup markers and the code reverts
-- with them.
--
-- Data loss on rollback: the inbox state itself — attempts, leases,
-- next_attempt_at and last_error. That is operational retry metadata, not a
-- payment or customer fact: every event's provider key, type, receipt time and
-- processed_at survive, and provider state is re-derivable from the provider.
-- Nothing here is registered in destructive-exports.json for that reason.
--
-- After rollback, a `retryable` event that had not yet been replayed reverts to
-- looking like the old "inserted but unprocessed" shape (processed_at null,
-- error set) — i.e. exactly the pre-fix defect. Reconcile entitlements from
-- the provider before rolling back in production, or the swallowed events stay
-- swallowed.

ALTER TABLE "stripe_webhook_events"
  DROP CONSTRAINT IF EXISTS "stripe_webhook_events_status_check";
DROP INDEX IF EXISTS "stripe_webhook_events_status_idx";
ALTER TABLE "stripe_webhook_events"
  DROP COLUMN IF EXISTS "status",
  DROP COLUMN IF EXISTS "attempts",
  DROP COLUMN IF EXISTS "lease_owner",
  DROP COLUMN IF EXISTS "lease_expires_at",
  DROP COLUMN IF EXISTS "next_attempt_at",
  DROP COLUMN IF EXISTS "last_error";

ALTER TABLE "apple_notification_events"
  DROP CONSTRAINT IF EXISTS "apple_notification_events_status_check";
DROP INDEX IF EXISTS "apple_notification_events_status_idx";
ALTER TABLE "apple_notification_events"
  DROP COLUMN IF EXISTS "status",
  DROP COLUMN IF EXISTS "attempts",
  DROP COLUMN IF EXISTS "lease_owner",
  DROP COLUMN IF EXISTS "lease_expires_at",
  DROP COLUMN IF EXISTS "next_attempt_at",
  DROP COLUMN IF EXISTS "last_error";

ALTER TABLE "google_play_notification_events"
  DROP CONSTRAINT IF EXISTS "google_play_notification_events_status_check";
DROP INDEX IF EXISTS "google_play_notification_events_status_idx";
ALTER TABLE "google_play_notification_events"
  DROP COLUMN IF EXISTS "status",
  DROP COLUMN IF EXISTS "attempts",
  DROP COLUMN IF EXISTS "lease_owner",
  DROP COLUMN IF EXISTS "lease_expires_at",
  DROP COLUMN IF EXISTS "next_attempt_at",
  DROP COLUMN IF EXISTS "last_error";
