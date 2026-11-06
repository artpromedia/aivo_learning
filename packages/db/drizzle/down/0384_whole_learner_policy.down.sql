-- ============================================================================
-- DOWN migration for journaled migration 0384_whole_learner_policy
-- Reverses: drizzle/0384_whole_learner_policy.sql
-- Hand-written and reviewed. Apply via:
--   pnpm --filter @aivo/db run db:migrate:down   (never psql by hand in prod)
-- DESTRUCTIVE: drops the IEP/504 whole-learner topic exclusions, every
-- district whole-learner policy version (proposed / active / superseded /
-- revoked / rejected, with the floor snapshots and citations they were
-- proposed under), every reviewed whole-learner legal pack (draft through
-- active, with its legal-review record), and the district jurisdiction
-- columns on district_settings. All four selections are exported first
-- (drizzle/down/destructive-exports.json).
--
-- WARNING: after this down no district has a jurisdiction, no pack is
-- active and no district policy version exists, so the BH-09 resolver
-- withholds every sensitive health/SEL step (jurisdiction_unknown) — the
-- fail-closed default, never an approval. Parent consent rows in `consents`
-- (consent_type whole_learner.<topic>) are NOT touched: they stay bound to a
-- district version id that no longer exists and therefore satisfy nothing
-- until a new version is approved and parents consent again.
-- ============================================================================
DROP TRIGGER IF EXISTS "aivo_privacy_erasure_fence" ON "learner_whole_learner_exclusions";
--> statement-breakpoint
DROP POLICY IF EXISTS "learner_whole_learner_exclusions_tenant" ON "learner_whole_learner_exclusions";
--> statement-breakpoint
DROP INDEX IF EXISTS "idx_learner_whole_learner_exclusions_learner";
--> statement-breakpoint
DROP INDEX IF EXISTS "uniq_learner_whole_learner_exclusions_open";
--> statement-breakpoint
DROP TABLE IF EXISTS "learner_whole_learner_exclusions";
--> statement-breakpoint
ALTER TABLE "district_settings" DROP CONSTRAINT IF EXISTS "district_settings_jurisdiction_check";
--> statement-breakpoint
ALTER TABLE "district_settings"
  DROP COLUMN IF EXISTS "jurisdiction_set_at",
  DROP COLUMN IF EXISTS "jurisdiction_set_by",
  DROP COLUMN IF EXISTS "jurisdiction_verified_at",
  DROP COLUMN IF EXISTS "jurisdiction_nces_id",
  DROP COLUMN IF EXISTS "jurisdiction_subdivision",
  DROP COLUMN IF EXISTS "jurisdiction_country";
--> statement-breakpoint
DROP POLICY IF EXISTS "district_whole_learner_policies_tenant" ON "district_whole_learner_policies";
--> statement-breakpoint
DROP INDEX IF EXISTS "idx_district_whole_learner_policies_tenant_state";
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
DROP INDEX IF EXISTS "uniq_whole_learner_policy_packs_active";
--> statement-breakpoint
DROP INDEX IF EXISTS "uniq_whole_learner_policy_packs_version";
--> statement-breakpoint
DROP TABLE IF EXISTS "whole_learner_policy_packs";
