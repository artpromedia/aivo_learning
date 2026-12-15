-- D18 Gate B Proposal 2: customer-visible support replies + support_case_handoffs.
-- Additive migration; no destructive changes.

ALTER TABLE "support_ticket_comments"
  ADD COLUMN IF NOT EXISTS "visibility" text NOT NULL DEFAULT 'internal',
  ADD COLUMN IF NOT EXISTS "delivery_status" text,
  ADD COLUMN IF NOT EXISTS "comms_outbox_id" uuid;

CREATE TABLE IF NOT EXISTS "support_case_handoffs" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "ticket_id" uuid NOT NULL REFERENCES "support_tickets"("id") ON DELETE CASCADE,
  "target_team" text NOT NULL,
  "reason" text NOT NULL,
  "linked_record_type" text,
  "linked_record_id" text,
  "status" text NOT NULL DEFAULT 'open',
  "resolution_note" text,
  "created_by" uuid NOT NULL,
  "created_at" timestamptz NOT NULL DEFAULT now(),
  "resolved_by" uuid,
  "resolved_at" timestamptz
);

CREATE INDEX IF NOT EXISTS "idx_support_case_handoffs_ticket"
  ON "support_case_handoffs" ("ticket_id", "created_at");

CREATE INDEX IF NOT EXISTS "idx_support_case_handoffs_team_status"
  ON "support_case_handoffs" ("target_team", "status", "created_at");
