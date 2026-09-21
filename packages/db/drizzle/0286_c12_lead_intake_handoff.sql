-- C12 — connect enquiry receipts to the working sales queue.
--
-- The public discovery / partner-enquiry intake (comms-svc) wrote
-- contact_submissions only; the sales queue (admin-svc) read lead_submissions
-- only, and nothing in-repo bridged the two. From this migration on:
--
--   * contact_submissions is the VISITOR RECEIPT (reference + idempotency key)
--     and gains `request_fingerprint`: sha256 of the normalized payload, so a
--     replay under the same key with a DIFFERENT payload is refused (409) instead
--     of silently answering the old reference.
--   * lead_submissions is the CANONICAL LEAD RECORD the sales queue works from.
--     `contact_submission_id` (UNIQUE where set) ties each intake receipt to
--     exactly one lead — the uniqueness key that makes the intake write, the
--     backfill and every delivery retry idempotent. `reference` mirrors the
--     visitor receipt so sales can find a lead by what the visitor was told.
--     `owner_*` is the assigned operator; `handoff_*` is the durable delivery
--     state of the outbound CRM handoff (adaptive_event_outbox row keyed
--     "lead.handoff:<lead id>"): not_requested | pending | delivered | skipped
--     (no CRM configured) | failed (retrying) | dead_letter (operator retry).
--
-- Existing rows keep NULLs / defaults: the idempotent backfill
-- (@aivo/db backfillIntakeLeads, services/admin-svc/scripts/backfill-intake-leads.ts)
-- maps every historical demo_request / partner_enquiry receipt onto one lead and
-- fills a missing reference from the row id; nothing is dropped or duplicated.
ALTER TABLE "contact_submissions" ADD COLUMN IF NOT EXISTS "request_fingerprint" varchar(80);--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_contact_submissions_reference"
  ON "contact_submissions" ("reference")
  WHERE "reference" IS NOT NULL;--> statement-breakpoint
ALTER TABLE "lead_submissions" ADD COLUMN IF NOT EXISTS "contact_submission_id" uuid REFERENCES "contact_submissions"("id") ON DELETE SET NULL;--> statement-breakpoint
ALTER TABLE "lead_submissions" ADD COLUMN IF NOT EXISTS "reference" varchar(32);--> statement-breakpoint
ALTER TABLE "lead_submissions" ADD COLUMN IF NOT EXISTS "request_fingerprint" varchar(80);--> statement-breakpoint
ALTER TABLE "lead_submissions" ADD COLUMN IF NOT EXISTS "owner_id" varchar(255);--> statement-breakpoint
ALTER TABLE "lead_submissions" ADD COLUMN IF NOT EXISTS "owner_email" varchar(255);--> statement-breakpoint
ALTER TABLE "lead_submissions" ADD COLUMN IF NOT EXISTS "assigned_at" timestamp;--> statement-breakpoint
ALTER TABLE "lead_submissions" ADD COLUMN IF NOT EXISTS "handoff_status" varchar(20) DEFAULT 'not_requested' NOT NULL;--> statement-breakpoint
ALTER TABLE "lead_submissions" ADD COLUMN IF NOT EXISTS "handoff_attempts" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "lead_submissions" ADD COLUMN IF NOT EXISTS "handoff_last_error" text;--> statement-breakpoint
ALTER TABLE "lead_submissions" ADD COLUMN IF NOT EXISTS "handoff_last_attempt_at" timestamp;--> statement-breakpoint
ALTER TABLE "lead_submissions" ADD COLUMN IF NOT EXISTS "handoff_delivered_at" timestamp;--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "lead_submissions_contact_submission_uq"
  ON "lead_submissions" ("contact_submission_id")
  WHERE "contact_submission_id" IS NOT NULL;--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_lead_submissions_reference"
  ON "lead_submissions" ("reference")
  WHERE "reference" IS NOT NULL;--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_lead_submissions_handoff_status" ON "lead_submissions" ("handoff_status");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_lead_submissions_owner"
  ON "lead_submissions" ("owner_id")
  WHERE "owner_id" IS NOT NULL;
