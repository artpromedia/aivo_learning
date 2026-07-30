-- ============================================================================
-- DOWN migration for journaled migration 0186_baseline_readiness_domain
-- Reverses: drizzle/0186_baseline_readiness_domain.sql
-- Apply via: pnpm --filter @aivo/db run db:migrate:down  (never psql by hand in prod)
--
-- Drops the care-team baseline readiness domain (requirement sets,
-- requirements, evidence links, readiness snapshots) and the policy-pin
-- columns on adaptive_baseline_sessions. Data loss on rollback is every
-- readiness policy, waiver, evidence attribution and gate snapshot captured
-- since 0186 (none of which existed before it). Canonical evidence tables
-- (parent/teacher/therapist assessments, iep_profiles) are untouched, so
-- pre-0186 behavior is fully restored.
-- ============================================================================

ALTER TABLE "adaptive_baseline_sessions" DROP COLUMN IF EXISTS "readiness_snapshot_id";
ALTER TABLE "adaptive_baseline_sessions" DROP COLUMN IF EXISTS "policy_hash";
ALTER TABLE "adaptive_baseline_sessions" DROP COLUMN IF EXISTS "requirement_set_version";
ALTER TABLE "adaptive_baseline_sessions" DROP COLUMN IF EXISTS "requirement_set_id";

DROP TABLE IF EXISTS "baseline_readiness_snapshots";
DROP TABLE IF EXISTS "baseline_requirement_evidence_links";
DROP TABLE IF EXISTS "baseline_requirements";
DROP TABLE IF EXISTS "baseline_requirement_sets";
