-- ============================================================================
-- DOWN migration for journaled migration 0257_shadow_model_estimates
-- Reverses: drizzle/0257_shadow_model_estimates.sql
-- Hand-written and reviewed (CC-33 section first — it is reversed before the
-- CC-32 section it depends on; then the CC-32 section): revokes and drops
-- the shadow-writer role's grants, drops the structural guard triggers on the
-- two canonical mastery tables (their columns are untouched), then the
-- append-only trigger, the table and its indexes, and finally the guard /
-- content functions. No learner row is touched.
-- Apply via: pnpm --filter @aivo/db run db:migrate:down  (never psql by hand in prod)
-- ============================================================================

-- ================================================================================
-- SECTION CC-33 (aivo-policy shadow-only ranker) — BEGIN  (reversed FIRST)
-- ================================================================================
-- Grants first, in their own block, so THIS database is clean even when the
-- cluster-wide role cannot be dropped (it may still own grants in another
-- database on the same cluster).
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'aivo_policy_shadow_writer') THEN
    REVOKE ALL ON shadow_model_estimates FROM aivo_policy_shadow_writer;
    REVOKE SELECT ON adaptive_next_action_decisions, adaptive_policy_outcomes FROM aivo_policy_shadow_writer;
  END IF;
EXCEPTION WHEN insufficient_privilege THEN
  RAISE NOTICE 'aivo_policy_shadow_writer grant cleanup skipped (insufficient privilege)';
END$$;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'aivo_policy_shadow_writer') THEN
    DROP ROLE aivo_policy_shadow_writer;
  END IF;
EXCEPTION WHEN insufficient_privilege OR dependent_objects_still_exist THEN
  RAISE NOTICE 'aivo_policy_shadow_writer role drop skipped (insufficient privilege or dependents in another database)';
END$$;

DROP TRIGGER IF EXISTS "adaptive_policy_outcomes_shadow_only_guard_trg" ON "adaptive_policy_outcomes";

DROP TRIGGER IF EXISTS "adaptive_next_action_decisions_shadow_only_guard_trg" ON "adaptive_next_action_decisions";

DROP FUNCTION IF EXISTS "adaptive_decision_shadow_only_guard"();

DROP INDEX IF EXISTS "shadow_model_estimates_policy_idx";

ALTER TABLE IF EXISTS "shadow_model_estimates" DROP CONSTRAINT IF EXISTS "shadow_model_estimates_policy_kind_ck";
-- ================================================================================
-- SECTION CC-33 (aivo-policy shadow-only ranker) — END
-- ================================================================================

-- ================================================================================
-- SECTION CC-32 (aivo-kt shadow estimates) — BEGIN
-- ================================================================================
-- Grants FIRST, in their own block, so THIS database is clean even when the
-- cluster-wide role cannot be dropped (it may still hold grants in another
-- database on the same cluster). A single block would roll the REVOKEs back
-- together with a failed DROP ROLE (subtransaction semantics) and leave
-- GRANT SELECT on the canonical tables behind — proven and fixed in CC-32
-- (evidence/cc-32/migration/migration-cycle.json, scenario "role-with-dependents").
-- Idempotent: a second run (role kept alive by dependents elsewhere, table
-- already gone) revokes only on tables that still exist.
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'aivo_kt_shadow_writer') THEN
    IF to_regclass('shadow_model_estimates') IS NOT NULL THEN
      REVOKE ALL ON shadow_model_estimates FROM aivo_kt_shadow_writer;
    END IF;
    IF to_regclass('learner_skill_mastery') IS NOT NULL THEN
      REVOKE ALL ON learner_skill_mastery FROM aivo_kt_shadow_writer;
    END IF;
    IF to_regclass('mastery_observations') IS NOT NULL THEN
      REVOKE ALL ON mastery_observations FROM aivo_kt_shadow_writer;
    END IF;
  END IF;
EXCEPTION WHEN insufficient_privilege THEN
  RAISE NOTICE 'aivo_kt_shadow_writer grant cleanup skipped (insufficient privilege)';
END$$;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'aivo_kt_shadow_writer') THEN
    DROP ROLE aivo_kt_shadow_writer;
  END IF;
EXCEPTION WHEN insufficient_privilege OR dependent_objects_still_exist THEN
  RAISE NOTICE 'aivo_kt_shadow_writer role drop skipped (insufficient privilege or dependents in another database)';
END$$;

DROP TRIGGER IF EXISTS "mastery_observations_shadow_model_guard_trg" ON "mastery_observations";

DROP TRIGGER IF EXISTS "learner_skill_mastery_shadow_model_guard_trg" ON "learner_skill_mastery";

DROP FUNCTION IF EXISTS "shadow_model_version_guard"();

DROP TRIGGER IF EXISTS "shadow_model_estimates_append_only_trg" ON "shadow_model_estimates";

DROP FUNCTION IF EXISTS "shadow_model_estimate_append_only"();

DROP INDEX IF EXISTS "shadow_model_estimates_artifact_idx";

DROP INDEX IF EXISTS "shadow_model_estimates_tenant_idx";

DROP INDEX IF EXISTS "shadow_model_estimates_learner_idx";

DROP INDEX IF EXISTS "uq_shadow_model_estimate_replay";

DROP TABLE IF EXISTS "shadow_model_estimates";

DROP FUNCTION IF EXISTS "shadow_model_estimate_has_content_key"(jsonb);
-- ================================================================================
-- SECTION CC-32 (aivo-kt shadow estimates) — END
-- ================================================================================
