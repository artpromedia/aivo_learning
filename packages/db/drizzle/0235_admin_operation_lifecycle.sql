-- 0235_admin_operation_lifecycle
--
-- Admin-estate Prompt 4: one durable administrative mutation lifecycle.
-- Extends operation_receipts ADDITIVELY into the AdminOperation record
-- (@aivo/admin-contracts/operation): correlation/scope/impersonation/
-- resource identity plus persistence and delivery statuses that are
-- separate words on purpose — a committed row is not a delivered email.
--
-- audit-svc's receipt store keeps writing the original column subset;
-- every new column is nullable or defaulted, so this is deploy-order
-- independent. Reversible: see down/0235_admin_operation_lifecycle.down.sql.

ALTER TABLE "operation_receipts" ADD COLUMN IF NOT EXISTS "correlation_id" varchar(128);
ALTER TABLE "operation_receipts" ADD COLUMN IF NOT EXISTS "school_id" uuid;
ALTER TABLE "operation_receipts" ADD COLUMN IF NOT EXISTS "impersonator_id" varchar(128);
ALTER TABLE "operation_receipts" ADD COLUMN IF NOT EXISTS "resource_type" varchar(64);
ALTER TABLE "operation_receipts" ADD COLUMN IF NOT EXISTS "resource_id" varchar(255);
ALTER TABLE "operation_receipts" ADD COLUMN IF NOT EXISTS "persistence_status" varchar(16) NOT NULL DEFAULT 'committed';
ALTER TABLE "operation_receipts" ADD COLUMN IF NOT EXISTS "delivery_status" varchar(16) NOT NULL DEFAULT 'none';
ALTER TABLE "operation_receipts" ADD COLUMN IF NOT EXISTS "warnings" jsonb NOT NULL DEFAULT '[]'::jsonb;
ALTER TABLE "operation_receipts" ADD COLUMN IF NOT EXISTS "retryable" boolean NOT NULL DEFAULT false;
ALTER TABLE "operation_receipts" ADD COLUMN IF NOT EXISTS "rollback_available" boolean NOT NULL DEFAULT false;
ALTER TABLE "operation_receipts" ADD COLUMN IF NOT EXISTS "idempotency_key" varchar(255);

CREATE INDEX IF NOT EXISTS "idx_operation_receipts_resource"
  ON "operation_receipts" ("tenant_id", "resource_type", "resource_id");
CREATE INDEX IF NOT EXISTS "idx_operation_receipts_correlation"
  ON "operation_receipts" ("correlation_id");

-- Audit rows now roll the mutation back when refused, so the ledger must
-- never refuse one over referential bookkeeping. actor_id's FK was dropped
-- for this exact reason (Sprint B5); on_behalf_of_id gets the same
-- treatment — impersonation subjects include non-user principals.
ALTER TABLE "admin_audit_log" DROP CONSTRAINT IF EXISTS "admin_audit_log_on_behalf_of_id_fkey";
