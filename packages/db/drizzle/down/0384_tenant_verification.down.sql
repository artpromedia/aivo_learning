-- ============================================================================
-- DOWN migration for journaled migration 0384_tenant_verification
-- Reverses: drizzle/0384_tenant_verification.sql
-- Hand-written and reviewed. Apply via:
--   pnpm --filter @aivo/db run db:migrate:down   (never psql by hand in prod)
-- DESTRUCTIVE: drops tenants.verification_status and the review columns
-- (requested / decided at, decided by, reason). They are exported first
-- (drizzle/down/destructive-exports.json).
--
-- WARNING: after this down every self-registered district / school tenant
-- that was still pending or rejected becomes indistinguishable from a
-- verified one: the learners trigger is gone and the routes that refuse a
-- pending tenant read a missing column (identity-svc answers 500 on those
-- paths until the code that reads it is rolled back too). Roll the code
-- back FIRST, or suspend the exported pending / rejected tenants
-- (PUT /api/admin/tenants/:id status=suspended) before applying this down.
-- ============================================================================
DROP TRIGGER IF EXISTS "aivo_tenant_verification_fence" ON "learners";
--> statement-breakpoint
DROP FUNCTION IF EXISTS public.aivo_refuse_learner_unverified_tenant();
--> statement-breakpoint
DROP INDEX IF EXISTS "idx_tenants_verification_pending";
--> statement-breakpoint
ALTER TABLE "tenants" DROP CONSTRAINT IF EXISTS "tenants_verification_status_check";
--> statement-breakpoint
ALTER TABLE "tenants" DROP COLUMN IF EXISTS "verification_reason";
--> statement-breakpoint
ALTER TABLE "tenants" DROP COLUMN IF EXISTS "verification_decided_by";
--> statement-breakpoint
ALTER TABLE "tenants" DROP COLUMN IF EXISTS "verification_decided_at";
--> statement-breakpoint
ALTER TABLE "tenants" DROP COLUMN IF EXISTS "verification_requested_at";
--> statement-breakpoint
ALTER TABLE "tenants" DROP COLUMN IF EXISTS "verification_status";
