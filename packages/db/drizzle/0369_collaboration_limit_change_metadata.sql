-- WS1 (redesign addendum C2): collaboration-limit provisioning records WHY,
-- under WHICH reference and FROM WHEN, not just the new caps. Owner:
-- admin-svc PUT /api/admin-svc/enterprise-contracts/:contractId/
-- collaboration-limits. Additive, nullable: a contract provisioned before
-- this migration keeps NULLs (no change metadata was captured then).
--
--   collaboration_limits_reason        operator's stated reason (required
--                                      on every write from now on)
--   collaboration_limits_reference     optional change / ticket reference
--   collaboration_limits_effective_at  the contractual effective date the
--                                      operator recorded (defaults to the
--                                      write time; never in the future —
--                                      there is no scheduled activation)
--   collaboration_limits_updated_by    the acting principal (users.id or
--                                      the platform operator's sub)
--   collaboration_limits_updated_at    when the write committed
--   collaboration_limits_operation_id  the operation_receipts.operation_id
--                                      of the write that set these values
-- Full history lives in operation_receipts + admin_audit_log; these columns
-- are the CURRENT values the GET returns.
ALTER TABLE "enterprise_contracts" ADD COLUMN IF NOT EXISTS "collaboration_limits_reason" text;
--> statement-breakpoint
ALTER TABLE "enterprise_contracts" ADD COLUMN IF NOT EXISTS "collaboration_limits_reference" varchar(128);
--> statement-breakpoint
ALTER TABLE "enterprise_contracts" ADD COLUMN IF NOT EXISTS "collaboration_limits_effective_at" timestamp with time zone;
--> statement-breakpoint
ALTER TABLE "enterprise_contracts" ADD COLUMN IF NOT EXISTS "collaboration_limits_updated_by" varchar(128);
--> statement-breakpoint
ALTER TABLE "enterprise_contracts" ADD COLUMN IF NOT EXISTS "collaboration_limits_updated_at" timestamp with time zone;
--> statement-breakpoint
ALTER TABLE "enterprise_contracts" ADD COLUMN IF NOT EXISTS "collaboration_limits_operation_id" varchar(128);
