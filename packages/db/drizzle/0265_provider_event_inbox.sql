-- ============================================================================
-- GL-F04 — durable provider-event inbox for all three payment rails.
-- ============================================================================
-- stripe_webhook_events, apple_notification_events and
-- google_play_notification_events were bare DEDUP tables: insert the provider
-- key, dispatch, then stamp processed_at or error. Three ways that loses an
-- event permanently:
--
--   1. dispatch fails → the row is stamped with `error` and a 500 is
--      returned, but a redelivery conflicts on the primary key and is
--      acknowledged as a duplicate WITHOUT consulting processed_at. The
--      failed work is never retried.
--   2. the process dies after the insert and before the handler runs → same
--      shape: the key exists, so every redelivery is a "duplicate".
--   3. the idempotency insert itself fails → the Stripe path fell through and
--      processed anyway, relying on each downstream handler to tolerate
--      replay rather than on a durable guarantee.
--
-- These columns turn each row into a state machine with a worker lease, so a
-- failed or abandoned event is picked up again instead of acknowledged into
-- silence. Semantics live in services/billing-svc/src/lib/provider-inbox.ts.
--
--   status          received | processing | applied | retryable | dead_letter
--   attempts        dispatch attempts so far (drives backoff + the cap)
--   lease_owner     worker holding the processing lease, null when unheld
--   lease_expires_at  an EXPIRED lease may be stolen — that is how a crashed
--                   worker's event gets retried rather than stranded
--   next_attempt_at earliest re-dispatch time for a `retryable` row
--   last_error      sanitized failure text; never a raw provider payload
--
-- Deliberately NOT stored: the provider payload. Recovery re-fetches from the
-- provider (Stripe events.retrieve, Apple notification history, the Play
-- purchase token already on the row), so no payment PII is parked at rest for
-- the sake of replay and the provider stays the authority on its own state.
--
-- Backfill: existing rows are classified from what the old columns already
-- say — processed_at set → applied; error set → retryable (these are exactly
-- the events the old code had swallowed, so they become eligible for replay);
-- neither → retryable as well, because a row with no verdict is an event whose
-- fate is unknown and re-fetching the provider's truth is the safe reading.
-- Additive and reversible: no existing column changes type or nullability.

-- ── Stripe ──────────────────────────────────────────────────────────────────
ALTER TABLE "stripe_webhook_events"
  ADD COLUMN IF NOT EXISTS "status" varchar(16) DEFAULT 'received' NOT NULL,
  ADD COLUMN IF NOT EXISTS "attempts" integer DEFAULT 0 NOT NULL,
  ADD COLUMN IF NOT EXISTS "lease_owner" varchar(64),
  ADD COLUMN IF NOT EXISTS "lease_expires_at" timestamp,
  ADD COLUMN IF NOT EXISTS "next_attempt_at" timestamp,
  ADD COLUMN IF NOT EXISTS "last_error" text;

UPDATE "stripe_webhook_events"
SET "status" = CASE WHEN "processed_at" IS NOT NULL THEN 'applied' ELSE 'retryable' END,
    "attempts" = CASE WHEN "processed_at" IS NOT NULL THEN 1 ELSE 1 END,
    "last_error" = "error",
    "next_attempt_at" = CASE WHEN "processed_at" IS NULL THEN now() ELSE NULL END
WHERE "status" = 'received';

CREATE INDEX IF NOT EXISTS "stripe_webhook_events_status_idx"
  ON "stripe_webhook_events" ("status", "next_attempt_at");

ALTER TABLE "stripe_webhook_events"
  DROP CONSTRAINT IF EXISTS "stripe_webhook_events_status_check";
ALTER TABLE "stripe_webhook_events"
  ADD CONSTRAINT "stripe_webhook_events_status_check"
  CHECK ("status" IN ('received', 'processing', 'applied', 'retryable', 'dead_letter'));

-- ── Apple ───────────────────────────────────────────────────────────────────
ALTER TABLE "apple_notification_events"
  ADD COLUMN IF NOT EXISTS "status" varchar(16) DEFAULT 'received' NOT NULL,
  ADD COLUMN IF NOT EXISTS "attempts" integer DEFAULT 0 NOT NULL,
  ADD COLUMN IF NOT EXISTS "lease_owner" varchar(64),
  ADD COLUMN IF NOT EXISTS "lease_expires_at" timestamp,
  ADD COLUMN IF NOT EXISTS "next_attempt_at" timestamp,
  ADD COLUMN IF NOT EXISTS "last_error" text;

UPDATE "apple_notification_events"
SET "status" = CASE WHEN "processed_at" IS NOT NULL THEN 'applied' ELSE 'retryable' END,
    "attempts" = 1,
    "last_error" = "error",
    "next_attempt_at" = CASE WHEN "processed_at" IS NULL THEN now() ELSE NULL END
WHERE "status" = 'received';

CREATE INDEX IF NOT EXISTS "apple_notification_events_status_idx"
  ON "apple_notification_events" ("status", "next_attempt_at");

ALTER TABLE "apple_notification_events"
  DROP CONSTRAINT IF EXISTS "apple_notification_events_status_check";
ALTER TABLE "apple_notification_events"
  ADD CONSTRAINT "apple_notification_events_status_check"
  CHECK ("status" IN ('received', 'processing', 'applied', 'retryable', 'dead_letter'));

-- ── Google Play ─────────────────────────────────────────────────────────────
ALTER TABLE "google_play_notification_events"
  ADD COLUMN IF NOT EXISTS "status" varchar(16) DEFAULT 'received' NOT NULL,
  ADD COLUMN IF NOT EXISTS "attempts" integer DEFAULT 0 NOT NULL,
  ADD COLUMN IF NOT EXISTS "lease_owner" varchar(64),
  ADD COLUMN IF NOT EXISTS "lease_expires_at" timestamp,
  ADD COLUMN IF NOT EXISTS "next_attempt_at" timestamp,
  ADD COLUMN IF NOT EXISTS "last_error" text;

UPDATE "google_play_notification_events"
SET "status" = CASE WHEN "processed_at" IS NOT NULL THEN 'applied' ELSE 'retryable' END,
    "attempts" = 1,
    "last_error" = "error",
    "next_attempt_at" = CASE WHEN "processed_at" IS NULL THEN now() ELSE NULL END
WHERE "status" = 'received';

CREATE INDEX IF NOT EXISTS "google_play_notification_events_status_idx"
  ON "google_play_notification_events" ("status", "next_attempt_at");

ALTER TABLE "google_play_notification_events"
  DROP CONSTRAINT IF EXISTS "google_play_notification_events_status_check";
ALTER TABLE "google_play_notification_events"
  ADD CONSTRAINT "google_play_notification_events_status_check"
  CHECK ("status" IN ('received', 'processing', 'applied', 'retryable', 'dead_letter'));
