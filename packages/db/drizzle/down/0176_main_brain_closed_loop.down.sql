-- ============================================================================
-- DOWN migration for journaled migration 0176_main_brain_closed_loop
-- Reverses: drizzle/0176_main_brain_closed_loop.sql
-- Apply via: pnpm --filter @aivo/db run db:migrate:down  (never psql by hand in prod)
--
-- Notes: tenant backfill and the duplicate-version renumber are data
-- normalizations and are NOT reversed (the previous values were defects).
-- tenant_id returns to nullable and the FK/CHECK/index additions drop.
-- ============================================================================

DROP TABLE IF EXISTS "model_scorecards";
DROP TABLE IF EXISTS "district_adaptive_daily";
DROP TABLE IF EXISTS "notification_tasks";
DROP TABLE IF EXISTS "learner_observed_state_checkpoints";
DROP TABLE IF EXISTS "observation_corroborations";
DROP TABLE IF EXISTS "adaptive_event_outbox";
DROP TABLE IF EXISTS "main_brain_findings";

DROP INDEX IF EXISTS "uq_learner_adaptive_profiles_version";

ALTER TABLE "adaptive_mastery_evidence" DROP COLUMN IF EXISTS "model_version";
ALTER TABLE "adaptive_mastery_evidence" DROP COLUMN IF EXISTS "source_service";
ALTER TABLE "adaptive_mastery_evidence" DROP COLUMN IF EXISTS "source_surface";
ALTER TABLE "adaptive_mastery_evidence" DROP COLUMN IF EXISTS "observed_state_version";
ALTER TABLE "adaptive_mastery_evidence" DROP COLUMN IF EXISTS "profile_version";
ALTER TABLE "adaptive_mastery_evidence" DROP COLUMN IF EXISTS "response_latency_ms";
ALTER TABLE "adaptive_mastery_evidence" DROP COLUMN IF EXISTS "prompt_level";
ALTER TABLE "adaptive_mastery_evidence" DROP COLUMN IF EXISTS "input_mode";

ALTER TABLE "mastery_observations" DROP COLUMN IF EXISTS "access_barrier";
ALTER TABLE "mastery_observations" DROP COLUMN IF EXISTS "input_mode";
ALTER TABLE "mastery_observations" DROP COLUMN IF EXISTS "modality";
ALTER TABLE "mastery_observations" DROP COLUMN IF EXISTS "hints_used";
ALTER TABLE "mastery_observations" DROP COLUMN IF EXISTS "prompt_level";
ALTER TABLE "mastery_observations" DROP COLUMN IF EXISTS "support_level";
ALTER TABLE "mastery_observations" DROP COLUMN IF EXISTS "supported";

ALTER TABLE "learner_skill_mastery" DROP COLUMN IF EXISTS "calibration_version";
ALTER TABLE "learner_skill_mastery" DROP COLUMN IF EXISTS "mastered_with_support";
ALTER TABLE "learner_skill_mastery" DROP COLUMN IF EXISTS "mastered_independently";
ALTER TABLE "learner_skill_mastery" DROP COLUMN IF EXISTS "uncertainty";
ALTER TABLE "learner_skill_mastery" DROP COLUMN IF EXISTS "last_supported_at";
ALTER TABLE "learner_skill_mastery" DROP COLUMN IF EXISTS "last_independent_at";
ALTER TABLE "learner_skill_mastery" DROP COLUMN IF EXISTS "access_barrier_count";
ALTER TABLE "learner_skill_mastery" DROP COLUMN IF EXISTS "supported_obs";
ALTER TABLE "learner_skill_mastery" DROP COLUMN IF EXISTS "independent_obs";

DROP INDEX IF EXISTS "uq_recommendations_v2_open_dedup";
DROP INDEX IF EXISTS "idx_recommendations_v2_school";
DROP INDEX IF EXISTS "idx_recommendations_v2_tenant_learner_status";
ALTER TABLE "profile_recommendations_v2" DROP CONSTRAINT IF EXISTS "chk_recommendations_v2_status";
ALTER TABLE "profile_recommendations_v2" DROP CONSTRAINT IF EXISTS "profile_recommendations_v2_tenant_id_tenants_id_fk";
ALTER TABLE "profile_recommendations_v2" ALTER COLUMN "tenant_id" DROP NOT NULL;
ALTER TABLE "profile_recommendations_v2" DROP COLUMN IF EXISTS "prompt_version";
ALTER TABLE "profile_recommendations_v2" DROP COLUMN IF EXISTS "policy_version";
ALTER TABLE "profile_recommendations_v2" DROP COLUMN IF EXISTS "model_version";
ALTER TABLE "profile_recommendations_v2" DROP COLUMN IF EXISTS "required_recipients";
ALTER TABLE "profile_recommendations_v2" DROP COLUMN IF EXISTS "applied_receipt";
ALTER TABLE "profile_recommendations_v2" DROP COLUMN IF EXISTS "decided_at";
ALTER TABLE "profile_recommendations_v2" DROP COLUMN IF EXISTS "decided_role";
ALTER TABLE "profile_recommendations_v2" DROP COLUMN IF EXISTS "decided_by";
ALTER TABLE "profile_recommendations_v2" DROP COLUMN IF EXISTS "superseded_by";
ALTER TABLE "profile_recommendations_v2" DROP COLUMN IF EXISTS "expires_at";
ALTER TABLE "profile_recommendations_v2" DROP COLUMN IF EXISTS "cooldown_until";
ALTER TABLE "profile_recommendations_v2" DROP COLUMN IF EXISTS "dedup_key";
ALTER TABLE "profile_recommendations_v2" DROP COLUMN IF EXISTS "base_observed_state_version";
ALTER TABLE "profile_recommendations_v2" DROP COLUMN IF EXISTS "base_profile_version";
ALTER TABLE "profile_recommendations_v2" DROP COLUMN IF EXISTS "finding_id";
ALTER TABLE "profile_recommendations_v2" DROP COLUMN IF EXISTS "severity";
ALTER TABLE "profile_recommendations_v2" DROP COLUMN IF EXISTS "evidence_sufficiency";
ALTER TABLE "profile_recommendations_v2" DROP COLUMN IF EXISTS "district_category";
ALTER TABLE "profile_recommendations_v2" DROP COLUMN IF EXISTS "therapist_summary";
ALTER TABLE "profile_recommendations_v2" DROP COLUMN IF EXISTS "teacher_summary";
ALTER TABLE "profile_recommendations_v2" DROP COLUMN IF EXISTS "district_id";
ALTER TABLE "profile_recommendations_v2" DROP COLUMN IF EXISTS "school_id";
