-- C09 — make safety delivery concurrent, current and truthful.
--
-- The A09 drainer selected due safety_notifications rows, called the provider
-- and then updated by id with no prior atomic claim: two workers could send
-- the same alert, and a late failure could overwrite a row another worker had
-- already moved to accepted (or a recipient had acknowledged). This migration
-- adds the lease/claim + monotonic-version bookkeeping the rewritten drainer
-- (services/safety/delivery.ts) relies on, plus the honest "suppressed"
-- provenance for an intent whose recipient lost current responsibility for the
-- learner before the send. Existing rows are untouched (defaults backfill);
-- no historical row is relabelled.
ALTER TABLE "safety_notifications" ADD COLUMN IF NOT EXISTS "lease_owner" text NOT NULL DEFAULT '';--> statement-breakpoint
ALTER TABLE "safety_notifications" ADD COLUMN IF NOT EXISTS "lease_expires_at" timestamptz;--> statement-breakpoint
-- Monotonic state version: every transition bumps it, and a worker's finalize
-- is conditional on the version it claimed, so a stale worker cannot regress.
ALTER TABLE "safety_notifications" ADD COLUMN IF NOT EXISTS "version" integer NOT NULL DEFAULT 0;--> statement-breakpoint
-- Provider idempotency: one stable key per logical send (sn:<id>:<send_epoch>),
-- fixed at the first claim and reused across transient retries and abandoned-
-- lease recovery. The epoch advances only when an operator re-queues a
-- terminal row, which is a NEW logical send.
ALTER TABLE "safety_notifications" ADD COLUMN IF NOT EXISTS "send_epoch" integer NOT NULL DEFAULT 1;--> statement-breakpoint
ALTER TABLE "safety_notifications" ADD COLUMN IF NOT EXISTS "provider_idempotency_key" text NOT NULL DEFAULT '';--> statement-breakpoint
-- Current-authority provenance: when and why a pending intent was suppressed
-- (recipient no longer a current guardian / assigned provider), and when the
-- recipient's authority was last evaluated.
ALTER TABLE "safety_notifications" ADD COLUMN IF NOT EXISTS "suppressed_at" timestamptz;--> statement-breakpoint
ALTER TABLE "safety_notifications" ADD COLUMN IF NOT EXISTS "suppressed_reason" text NOT NULL DEFAULT '';--> statement-breakpoint
ALTER TABLE "safety_notifications" ADD COLUMN IF NOT EXISTS "authority_checked_at" timestamptz;--> statement-breakpoint
-- Abandoned-lease recovery scans (status = 'claimed', lease_expires_at < now).
CREATE INDEX IF NOT EXISTS "safety_notification_lease_idx" ON "safety_notifications" ("status", "lease_expires_at");
