-- ============================================================================
-- DOWN migration for journaled migration 0369_collaboration_limit_change_metadata
-- Reverses: drizzle/0369_collaboration_limit_change_metadata.sql
-- Hand-written and reviewed. Apply via:
--   pnpm --filter @aivo/db run db:migrate:down   (never psql by hand in prod)
-- DESTRUCTIVE: drops the current reason / reference / effective date of each
-- contract's collaboration limits (exported first via destructive-exports.json).
-- The caps themselves and the operation_receipts / admin_audit_log history
-- are untouched.
-- ============================================================================
ALTER TABLE "enterprise_contracts" DROP COLUMN IF EXISTS "collaboration_limits_operation_id";
--> statement-breakpoint
ALTER TABLE "enterprise_contracts" DROP COLUMN IF EXISTS "collaboration_limits_updated_at";
--> statement-breakpoint
ALTER TABLE "enterprise_contracts" DROP COLUMN IF EXISTS "collaboration_limits_updated_by";
--> statement-breakpoint
ALTER TABLE "enterprise_contracts" DROP COLUMN IF EXISTS "collaboration_limits_effective_at";
--> statement-breakpoint
ALTER TABLE "enterprise_contracts" DROP COLUMN IF EXISTS "collaboration_limits_reference";
--> statement-breakpoint
ALTER TABLE "enterprise_contracts" DROP COLUMN IF EXISTS "collaboration_limits_reason";
