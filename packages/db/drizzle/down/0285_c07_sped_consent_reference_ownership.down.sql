-- ============================================================================
-- DOWN migration for journaled migration 0285_c07_sped_consent_reference_ownership
-- Reverses: drizzle/0285_c07_sped_consent_reference_ownership.sql
-- Hand-written (C07); reviewed against the generator's conventions.
-- Apply via: pnpm --filter @aivo/db run db:migrate:down  (never psql by hand in prod)
-- ============================================================================

-- Drops constraints only — no rows are destroyed, so there is no
-- destructive-exports.json entry. The application-layer resolver
-- (services/iep-svc/src/lib/consent-binding.ts) remains in force without
-- the structural backstop. Order: dependents before the backing UNIQUE.
ALTER TABLE "sped_consents" DROP CONSTRAINT IF EXISTS "sped_consents_version_requires_plan_chk";
--> statement-breakpoint
ALTER TABLE "sped_consents" DROP CONSTRAINT IF EXISTS "sped_consents_version_plan_fk";
--> statement-breakpoint
ALTER TABLE "sped_consents" DROP CONSTRAINT IF EXISTS "sped_consents_plan_learner_fk";
--> statement-breakpoint
ALTER TABLE "sped_iep_versions" DROP CONSTRAINT IF EXISTS "sped_iep_versions_id_plan_uq";
