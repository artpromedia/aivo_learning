-- ============================================================================
-- R15 (2026-09-17 recheck) — complete payment-rail recovery.
-- ============================================================================
-- 1. apple_notification_events.signed_payload
--    The replay job could not recover Apple rows at all: no notification-
--    history client is wired and the inbox stored only the notification's
--    identity, not anything re-verifiable. The Apple-signed JWS is now
--    stored exactly as delivered; replay RE-VERIFIES it through the same
--    cert-chain verifier as the live webhook before any application, so
--    table access alone cannot forge an applied notification. Rows from
--    before this column stay unrecoverable-by-replay (reconciliation's).
--
-- 2. billing_job_cursors
--    The scheduled Stripe reconciliation restarted its keyset walk from the
--    beginning every run: above the per-run row budget (default 5,000) the
--    tail of the population starved. A truncated sweep now persists its
--    cursor here and the next run resumes; sweep_epoch counts completed
--    full passes.
-- ============================================================================

ALTER TABLE "apple_notification_events"
  ADD COLUMN "signed_payload" text;

CREATE TABLE IF NOT EXISTS "billing_job_cursors" (
  "job_name" varchar(100) PRIMARY KEY,
  "cursor" text,
  "sweep_epoch" integer NOT NULL DEFAULT 0,
  "updated_at" timestamp with time zone NOT NULL DEFAULT now()
);
