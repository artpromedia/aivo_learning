-- Addendum C6 (WS2) — indexes for the platform console reads.
--
--   operation_receipts(audit_ref)      GET /api/admin-svc/audit-log resolves each
--                                      event's receipt (and the `result` filter's
--                                      outcome) with a correlated lookup on
--                                      audit_ref = admin_audit_log.id; without an
--                                      index that is a scan of every receipt per
--                                      audit row.
--   admin_audit_log(tenant_id, seq)    the new `tenantId` filter pages by the seq
--                                      keyset inside one tenant.
--   ai_usage_log(created_at, id)       the AI-costs event list's keyset
--                                      (created_at, id) and the window aggregate.
--
-- Additive, no data change, idempotent. These run inside the migrator's
-- transaction (no CONCURRENTLY — repo convention); admin_audit_log and
-- ai_usage_log builds take a SHARE lock (reads continue, writes wait for the
-- build). For very large tables pre-create the same indexes CONCURRENTLY
-- out-of-band; IF NOT EXISTS then makes this a no-op.
CREATE INDEX IF NOT EXISTS "idx_operation_receipts_audit_ref"
  ON "operation_receipts" ("audit_ref");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_audit_log_tenant_seq"
  ON "admin_audit_log" ("tenant_id", "seq");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_ai_usage_created_id"
  ON "ai_usage_log" ("created_at", "id");
