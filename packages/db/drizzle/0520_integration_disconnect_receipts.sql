-- D20 Phase B Proposal 6: disconnect receipts, provider token revocation & gated scheduled purge.
-- Purge job is OFF by default (INTEGRATION_DISCONNECT_PURGE_ENABLED=true required);
-- 30-day default purge window remains illustrative pending counsel confirmation.

CREATE TABLE IF NOT EXISTS "integration_disconnect_receipts" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "tenant_id" uuid NOT NULL REFERENCES "tenants"("id") ON DELETE CASCADE,
  "connection_id" uuid NOT NULL REFERENCES "integration_connections"("id") ON DELETE CASCADE,
  "connector_id" text NOT NULL,
  "disconnected_by_user_id" uuid REFERENCES "users"("id") ON DELETE SET NULL,
  "disconnected_at" timestamptz NOT NULL DEFAULT now(),
  "token_revocation_status" text NOT NULL CHECK ("token_revocation_status" IN ('revoked', 'not_supported', 'failed', 'no_token')),
  "token_revocation_detail" text,
  "purge_window_days" integer NOT NULL DEFAULT 30 CHECK ("purge_window_days" >= 0 AND "purge_window_days" <= 3650),
  "scheduled_purge_at" timestamptz NOT NULL,
  "purge_status" text NOT NULL DEFAULT 'scheduled' CHECK ("purge_status" IN ('scheduled', 'completed', 'cancelled')),
  "purged_at" timestamptz,
  "receipt_hash" varchar(64) NOT NULL,
  "summary" jsonb NOT NULL DEFAULT '{}'::jsonb,
  "created_at" timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS "idx_integration_disconnect_receipts_tenant_conn"
  ON "integration_disconnect_receipts" ("tenant_id", "connection_id");

CREATE INDEX IF NOT EXISTS "idx_integration_disconnect_receipts_due"
  ON "integration_disconnect_receipts" ("purge_status", "scheduled_purge_at");
