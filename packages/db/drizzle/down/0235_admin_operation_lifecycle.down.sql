-- Reverses 0235_admin_operation_lifecycle exactly: drops the AdminOperation
-- lifecycle columns and their indexes. The original operation_receipts
-- columns (and every row's original subset) are untouched, so audit-svc's
-- receipt store keeps working after the down.

-- Restore the on_behalf_of_id FK. NOT VALID: rows written while the
-- constraint was absent may reference non-user principals; the down must
-- restore the constraint's existence without inventing a way to make those
-- rows retroactively valid (the ledger is append-only).
ALTER TABLE "admin_audit_log"
  ADD CONSTRAINT "admin_audit_log_on_behalf_of_id_fkey"
  FOREIGN KEY ("on_behalf_of_id") REFERENCES "users"("id") NOT VALID;

DROP INDEX IF EXISTS "idx_operation_receipts_correlation";
DROP INDEX IF EXISTS "idx_operation_receipts_resource";

ALTER TABLE "operation_receipts" DROP COLUMN IF EXISTS "idempotency_key";
ALTER TABLE "operation_receipts" DROP COLUMN IF EXISTS "rollback_available";
ALTER TABLE "operation_receipts" DROP COLUMN IF EXISTS "retryable";
ALTER TABLE "operation_receipts" DROP COLUMN IF EXISTS "warnings";
ALTER TABLE "operation_receipts" DROP COLUMN IF EXISTS "delivery_status";
ALTER TABLE "operation_receipts" DROP COLUMN IF EXISTS "persistence_status";
ALTER TABLE "operation_receipts" DROP COLUMN IF EXISTS "resource_id";
ALTER TABLE "operation_receipts" DROP COLUMN IF EXISTS "resource_type";
ALTER TABLE "operation_receipts" DROP COLUMN IF EXISTS "impersonator_id";
ALTER TABLE "operation_receipts" DROP COLUMN IF EXISTS "school_id";
ALTER TABLE "operation_receipts" DROP COLUMN IF EXISTS "correlation_id";
