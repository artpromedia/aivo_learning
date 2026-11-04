-- ============================================================================
-- DOWN migration for journaled migration 0383_whole_learner_district_policy
-- Reverses: drizzle/0383_whole_learner_district_policy.sql
-- Hand-written and reviewed. Apply via:
--   pnpm --filter @aivo/db run db:migrate:down   (never psql by hand in prod)
-- DESTRUCTIVE: drops the district whole-learner policy versions (every
-- proposal, approval, rejection and revocation with its actors), the policy
-- packs, and tenants.jurisdiction_country / jurisdiction_subdivision. All
-- three are exported first (drizzle/down/destructive-exports.json).
--
-- WARNING: after this down the dedicated policy routes have no store and
-- answer 500. The last value they wrote to
-- district_settings.feature_overrides.wholeLearnerSensitiveContent stays in
-- place; learning-svc keeps honouring it (and still requires a parent
-- consent bound to its policy version), and the generic settings endpoint
-- keeps refusing the key, so no district admin can rewrite it alone.
-- ============================================================================
DROP POLICY IF EXISTS "district_whole_learner_policies_tenant" ON "district_whole_learner_policies";
--> statement-breakpoint
DROP INDEX IF EXISTS "idx_district_whole_learner_policies_tenant";
--> statement-breakpoint
DROP INDEX IF EXISTS "uniq_district_whole_learner_policies_active";
--> statement-breakpoint
DROP INDEX IF EXISTS "uniq_district_whole_learner_policies_proposed";
--> statement-breakpoint
DROP INDEX IF EXISTS "uniq_district_whole_learner_policies_version";
--> statement-breakpoint
DROP TABLE IF EXISTS "district_whole_learner_policies";
--> statement-breakpoint
DROP INDEX IF EXISTS "idx_whole_learner_policy_packs_jurisdiction";
--> statement-breakpoint
DROP INDEX IF EXISTS "uniq_whole_learner_policy_packs_version";
--> statement-breakpoint
DROP TABLE IF EXISTS "whole_learner_policy_packs";
--> statement-breakpoint
ALTER TABLE "tenants" DROP COLUMN IF EXISTS "jurisdiction_subdivision";
--> statement-breakpoint
ALTER TABLE "tenants" DROP COLUMN IF EXISTS "jurisdiction_country";
