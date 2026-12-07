-- ============================================================================
-- DOWN migration for journaled migration 0481_learner_support_profile
-- Reverses: drizzle/0481_learner_support_profile.sql
-- Apply via: pnpm --filter @aivo/db run db:migrate:down
-- Rolling back deletes every stored support profile and all support evidence.
-- Back up learners.support_profile* and learner_support_evidence first
-- anywhere profiles were written.
-- ============================================================================
DROP TRIGGER IF EXISTS aivo_privacy_erasure_fence ON "learner_support_evidence";
--> statement-breakpoint
DROP POLICY IF EXISTS "learner_support_evidence_tenant" ON "learner_support_evidence";
--> statement-breakpoint
DROP TRIGGER IF EXISTS "learner_support_evidence_append_only" ON "learner_support_evidence";
--> statement-breakpoint
DROP TRIGGER IF EXISTS "learner_support_evidence_scope" ON "learner_support_evidence";
--> statement-breakpoint
DROP TABLE IF EXISTS "learner_support_evidence";
--> statement-breakpoint
DROP FUNCTION IF EXISTS public.aivo_learner_support_evidence_append_only();
--> statement-breakpoint
DROP FUNCTION IF EXISTS public.aivo_learner_support_evidence_scope();
--> statement-breakpoint
DROP TRIGGER IF EXISTS "learners_support_profile_revision" ON "learners";
--> statement-breakpoint
DROP FUNCTION IF EXISTS public.aivo_learner_support_profile_revision();
--> statement-breakpoint
ALTER TABLE "learners" DROP CONSTRAINT IF EXISTS "chk_learners_support_profile_health_d15";
--> statement-breakpoint
ALTER TABLE "learners" DROP CONSTRAINT IF EXISTS "chk_learners_support_profile_shape";
--> statement-breakpoint
ALTER TABLE "learners" DROP CONSTRAINT IF EXISTS "chk_learners_support_profile_set_together";
--> statement-breakpoint
ALTER TABLE "learners" DROP COLUMN IF EXISTS "support_profile_updated_by";
--> statement-breakpoint
ALTER TABLE "learners" DROP COLUMN IF EXISTS "support_profile_updated_at";
--> statement-breakpoint
ALTER TABLE "learners" DROP COLUMN IF EXISTS "support_profile_version";
--> statement-breakpoint
ALTER TABLE "learners" DROP COLUMN IF EXISTS "support_profile";
