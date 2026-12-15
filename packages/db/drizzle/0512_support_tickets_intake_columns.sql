-- D18 Gate B Proposal 1: additive support intake columns on support_tickets.
-- Enables help-center and in-product submissions to land directly in admin-svc's
-- single support_tickets queue with structured requester metadata and idempotent
-- retry on (source_channel, source_request_id).

ALTER TABLE "support_tickets" ADD COLUMN IF NOT EXISTS "requester_email" text;
ALTER TABLE "support_tickets" ADD COLUMN IF NOT EXISTS "requester_name" text;
ALTER TABLE "support_tickets" ADD COLUMN IF NOT EXISTS "requester_role" text;
ALTER TABLE "support_tickets" ADD COLUMN IF NOT EXISTS "source_channel" text NOT NULL DEFAULT 'console';
ALTER TABLE "support_tickets" ADD COLUMN IF NOT EXISTS "source_request_id" text;
ALTER TABLE "support_tickets" ADD COLUMN IF NOT EXISTS "topic" text;

CREATE UNIQUE INDEX IF NOT EXISTS "idx_support_tickets_source_request_id"
  ON "support_tickets" ("source_channel", "source_request_id")
  WHERE "source_request_id" IS NOT NULL;
