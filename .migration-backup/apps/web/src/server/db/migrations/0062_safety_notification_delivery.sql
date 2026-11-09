-- A09 — make safety alerts deliverable, recoverable and honestly observable.
--
-- The crisis notifier recorded a per-recipient row and returned "queued"
-- forever (no drainer), while the message claimed a counselor had already
-- been contacted. Delivery is now driven by a recoverable drainer
-- (services/safety/delivery.ts) that needs real lifecycle bookkeeping, so
-- add it to the existing per-recipient row. Existing rows are untouched
-- (defaults backfill), and no historical row is relabelled.
ALTER TABLE "safety_notifications" ADD COLUMN IF NOT EXISTS "attempts" integer NOT NULL DEFAULT 0;--> statement-breakpoint
ALTER TABLE "safety_notifications" ADD COLUMN IF NOT EXISTS "next_attempt_at" timestamptz;--> statement-breakpoint
ALTER TABLE "safety_notifications" ADD COLUMN IF NOT EXISTS "last_error" text NOT NULL DEFAULT '';--> statement-breakpoint
ALTER TABLE "safety_notifications" ADD COLUMN IF NOT EXISTS "provider_message_id" text NOT NULL DEFAULT '';--> statement-breakpoint
ALTER TABLE "safety_notifications" ADD COLUMN IF NOT EXISTS "escalation_due_at" timestamptz;--> statement-breakpoint
ALTER TABLE "safety_notifications" ADD COLUMN IF NOT EXISTS "dedupe_key" text NOT NULL DEFAULT '';--> statement-breakpoint
ALTER TABLE "safety_notifications" ADD COLUMN IF NOT EXISTS "delivered_at" timestamptz;--> statement-breakpoint
ALTER TABLE "safety_notifications" ADD COLUMN IF NOT EXISTS "acknowledged_at" timestamptz;--> statement-breakpoint
-- Backfill legacy rows with a unique, deterministic dedupe key (their id) so a
-- FULL unique index holds. New rows always set a real per-recipient key.
UPDATE "safety_notifications" SET "dedupe_key" = "id" WHERE "dedupe_key" = '';--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "safety_notification_due_idx" ON "safety_notifications" ("status", "next_attempt_at");--> statement-breakpoint
-- Per-recipient idempotency: at most one row per (tenant, dedupe_key). Full
-- (not partial) so ON CONFLICT (tenant_id, dedupe_key) can infer it.
CREATE UNIQUE INDEX IF NOT EXISTS "safety_notification_dedupe_uq" ON "safety_notifications" ("tenant_id", "dedupe_key");
