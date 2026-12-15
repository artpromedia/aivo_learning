-- D18 Gate B Proposal 12: Case-bound Support View consent requests (CS-7, CS-8, CS-9).
-- Additive migration: creates support_consent_requests linking support_tickets to
-- the customer's explicit time-boxed (<= 30 min) consent decision.

CREATE TABLE IF NOT EXISTS "support_consent_requests" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "case_id" uuid NOT NULL REFERENCES "support_tickets"("id") ON DELETE CASCADE,
  "tenant_id" uuid REFERENCES "tenants"("id"),
  "subject_user_id" uuid NOT NULL REFERENCES "users"("id"),
  "requested_by" uuid NOT NULL,
  "requested_by_role" text NOT NULL,
  "reason" text NOT NULL,
  "scope_summary" text NOT NULL DEFAULT 'read_only_support_view',
  "status" text NOT NULL DEFAULT 'pending',
  "expires_at" timestamptz NOT NULL,
  "decided_at" timestamptz,
  "decided_by" uuid,
  "revoked_at" timestamptz,
  "created_at" timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS "idx_support_consent_requests_case"
  ON "support_consent_requests" ("case_id", "created_at");

CREATE INDEX IF NOT EXISTS "idx_support_consent_requests_subject"
  ON "support_consent_requests" ("subject_user_id", "status", "expires_at");
