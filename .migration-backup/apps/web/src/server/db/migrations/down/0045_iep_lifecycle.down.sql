-- DOWN migration for 0045_iep_lifecycle
-- Reverses: src/server/db/migrations/0045_iep_lifecycle.sql (ADR 0010 lifecycle layer)

DROP INDEX IF EXISTS "iep_version_learner_idx";
DROP INDEX IF EXISTS "iep_version_number_unique";
DROP INDEX IF EXISTS "iep_team_profile_idx";
DROP INDEX IF EXISTS "iep_team_member_unique";
DROP INDEX IF EXISTS "iep_snapshot_set_unique";
DROP INDEX IF EXISTS "iep_snapshot_learner_idx";
DROP INDEX IF EXISTS "iep_review_mark_profile_idx";
DROP INDEX IF EXISTS "iep_review_mark_unique";
DROP INDEX IF EXISTS "iep_reco_status_idx";
DROP INDEX IF EXISTS "iep_reco_learner_idx";
DROP INDEX IF EXISTS "iep_reco_idem_unique";
DROP INDEX IF EXISTS "iep_reco_decision_idx";
DROP INDEX IF EXISTS "iep_readiness_policy_tenant_idx";
DROP INDEX IF EXISTS "iep_notification_status_idx";
DROP INDEX IF EXISTS "iep_notification_recipient_idx";
DROP INDEX IF EXISTS "iep_notification_dedupe_unique";
DROP INDEX IF EXISTS "iep_task_learner_idx";
DROP INDEX IF EXISTS "iep_task_assignee_idx";
DROP INDEX IF EXISTS "iep_task_dedupe_unique";
DROP INDEX IF EXISTS "iep_lc_transition_learner_idx";
DROP INDEX IF EXISTS "iep_lc_transition_profile_idx";
DROP INDEX IF EXISTS "iep_generation_status_idx";
DROP INDEX IF EXISTS "iep_generation_learner_idx";
DROP INDEX IF EXISTS "iep_generation_idem_unique";
DROP INDEX IF EXISTS "iep_evidence_req_learner_idx";
DROP INDEX IF EXISTS "iep_evidence_req_unique";
DROP INDEX IF EXISTS "iep_saga_learner_idx";
DROP INDEX IF EXISTS "iep_saga_reco_unique";
DROP INDEX IF EXISTS "iep_comment_learner_idx";
DROP INDEX IF EXISTS "iep_comment_version_idx";
DROP INDEX IF EXISTS "iep_comment_profile_idx";
DROP INDEX IF EXISTS "iep_approval_policy_tenant_idx";
DROP INDEX IF EXISTS "iep_access_plan_learner_unique";
DROP INDEX IF EXISTS "iep_decision_profile_idx";
DROP INDEX IF EXISTS "iep_decision_version_idx";

DROP TABLE IF EXISTS "iep_versions";
DROP TABLE IF EXISTS "iep_team_members";
DROP TABLE IF EXISTS "iep_tasks";
DROP TABLE IF EXISTS "iep_review_marks";
DROP TABLE IF EXISTS "iep_recommendations";
DROP TABLE IF EXISTS "iep_recommendation_decisions";
DROP TABLE IF EXISTS "iep_readiness_policies";
DROP TABLE IF EXISTS "iep_notification_outbox";
DROP TABLE IF EXISTS "iep_lifecycle_transitions";
DROP TABLE IF EXISTS "iep_generations";
DROP TABLE IF EXISTS "iep_evidence_snapshots";
DROP TABLE IF EXISTS "iep_evidence_requirements";
DROP TABLE IF EXISTS "iep_apply_sagas";
DROP TABLE IF EXISTS "iep_comments";
DROP TABLE IF EXISTS "iep_approval_policies";
DROP TABLE IF EXISTS "iep_access_plans";
DROP TABLE IF EXISTS "iep_decisions";

ALTER TABLE "iep_signatures" DROP COLUMN IF EXISTS "voided_at";
ALTER TABLE "iep_signatures" DROP COLUMN IF EXISTS "voided_reason";
ALTER TABLE "iep_signatures" DROP COLUMN IF EXISTS "validity";
ALTER TABLE "iep_signatures" DROP COLUMN IF EXISTS "version_hash";
ALTER TABLE "iep_signatures" DROP COLUMN IF EXISTS "version_id";

ALTER TABLE "iep_profiles" DROP COLUMN IF EXISTS "current_version_id";
ALTER TABLE "iep_profiles" DROP COLUMN IF EXISTS "lifecycle_state";
