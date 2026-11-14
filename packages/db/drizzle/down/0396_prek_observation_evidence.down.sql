-- ============================================================================
-- DOWN migration for journaled migration 0396_prek_observation_evidence
-- Reverses: drizzle/0396_prek_observation_evidence.sql
-- Hand-written and reviewed. Apply via:
--   pnpm --filter @aivo/db run db:migrate:down   (never psql by hand in prod)
-- Destructive to the additive layer only: drops the PreK observation
-- evidence table (its indexes, check constraints and erasure-fence trigger
-- go with it). No other table or column was touched by the forward file.
-- ============================================================================

DROP INDEX IF EXISTS "idx_prek_observation_evidence_learner_subject";
DROP INDEX IF EXISTS "idx_prek_observation_evidence_learner_skill";
DROP INDEX IF EXISTS "uq_prek_observation_evidence_tenant_key";
DROP TRIGGER IF EXISTS "aivo_privacy_erasure_fence" ON "prek_observation_evidence";
DROP TABLE IF EXISTS "prek_observation_evidence";
