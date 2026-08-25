-- Down migration for 0232_family_adaptive_journey_governance.sql.
--
-- Rollback analysis: everything in 0232 is additive, so the down path is
-- pure DROPs plus one default restore. Data-loss notes:
--   * Dropping the assessment_evidence provenance columns discards the pins
--     linking official evidence rows to their reviewed ingestion items —
--     the evidence rows themselves survive (they predate nothing), but
--     idempotent re-materialization stops being enforceable until re-up.
--   * Dropping learner_profile_acknowledgements discards guardian
--     acknowledgement receipts recorded while 0232 was live — export first
--     if rolling back after real family use.
--   * Dropping the lesson-plan provenance columns discards measured
--     readability/content-source records on plans written while live.
--   * iep_profiles.lifecycle_state default returns to 'finalised' (the
--     pre-0232 behavior this migration exists to end).
ALTER TABLE "iep_profiles" ALTER COLUMN "lifecycle_state" SET DEFAULT 'finalised';
--> statement-breakpoint
DROP INDEX IF EXISTS "uq_recommendation_ack_once";
--> statement-breakpoint
DROP INDEX IF EXISTS "recommendation_engagements_rec_idx";
--> statement-breakpoint
DROP TABLE IF EXISTS "recommendation_engagements";
--> statement-breakpoint
ALTER TABLE "profile_recommendations_v2" DROP COLUMN IF EXISTS "decision_scope";
--> statement-breakpoint
ALTER TABLE "profile_recommendations_v2" DROP COLUMN IF EXISTS "learner_summary";
--> statement-breakpoint
ALTER TABLE "profile_recommendations_v2" DROP COLUMN IF EXISTS "caregiver_summary";
--> statement-breakpoint
DROP INDEX IF EXISTS "uq_content_variant_request_open";
--> statement-breakpoint
DROP TABLE IF EXISTS "content_variant_requests";
--> statement-breakpoint
DROP INDEX IF EXISTS "authored_variant_lookup_idx";
--> statement-breakpoint
DROP INDEX IF EXISTS "uq_authored_variant_matrix_key";
--> statement-breakpoint
DROP TABLE IF EXISTS "authored_variant_certifications";
--> statement-breakpoint
ALTER TABLE "baseline_generated_items" DROP COLUMN IF EXISTS "scored_eligible";
--> statement-breakpoint
ALTER TABLE "baseline_generated_items" DROP COLUMN IF EXISTS "model_policy_version";
--> statement-breakpoint
ALTER TABLE "baseline_generated_items" DROP COLUMN IF EXISTS "scorecard_digest";
--> statement-breakpoint
ALTER TABLE "baseline_generated_items" DROP COLUMN IF EXISTS "calibration_version";
--> statement-breakpoint
ALTER TABLE "adaptive_lesson_plans" DROP COLUMN IF EXISTS "content_locale";
--> statement-breakpoint
ALTER TABLE "adaptive_lesson_plans" DROP COLUMN IF EXISTS "content_version";
--> statement-breakpoint
ALTER TABLE "adaptive_lesson_plans" DROP COLUMN IF EXISTS "content_source";
--> statement-breakpoint
ALTER TABLE "adaptive_lesson_plans" DROP COLUMN IF EXISTS "readability_band";
--> statement-breakpoint
ALTER TABLE "adaptive_lesson_plans" DROP COLUMN IF EXISTS "actual_readability";
--> statement-breakpoint
ALTER TABLE "adaptive_lesson_plans" DROP COLUMN IF EXISTS "reading_demand";
--> statement-breakpoint
DROP INDEX IF EXISTS "uq_learner_profile_ack_idempotency";
--> statement-breakpoint
DROP INDEX IF EXISTS "learner_profile_ack_revision_idx";
--> statement-breakpoint
DROP TABLE IF EXISTS "learner_profile_acknowledgements";
--> statement-breakpoint
ALTER TABLE "learner_adaptive_profiles" DROP COLUMN IF EXISTS "effective_at";
--> statement-breakpoint
ALTER TABLE "learner_adaptive_profiles" DROP COLUMN IF EXISTS "calibration_version";
--> statement-breakpoint
ALTER TABLE "learner_adaptive_profiles" DROP COLUMN IF EXISTS "assessment_method";
--> statement-breakpoint
ALTER TABLE "learner_adaptive_profiles" DROP COLUMN IF EXISTS "guardian_review_note";
--> statement-breakpoint
ALTER TABLE "learner_adaptive_profiles" DROP COLUMN IF EXISTS "guardian_reviewed_at";
--> statement-breakpoint
ALTER TABLE "learner_adaptive_profiles" DROP COLUMN IF EXISTS "guardian_reviewed_by";
--> statement-breakpoint
ALTER TABLE "learner_adaptive_profiles" DROP COLUMN IF EXISTS "guardian_review_status";
--> statement-breakpoint
DROP INDEX IF EXISTS "assessment_evidence_ingestion_idx";
--> statement-breakpoint
DROP INDEX IF EXISTS "uq_assessment_evidence_materialization";
--> statement-breakpoint
ALTER TABLE "assessment_evidence" DROP COLUMN IF EXISTS "materialization_key";
--> statement-breakpoint
ALTER TABLE "assessment_evidence" DROP COLUMN IF EXISTS "verification_status";
--> statement-breakpoint
ALTER TABLE "assessment_evidence" DROP COLUMN IF EXISTS "extractor_version";
--> statement-breakpoint
ALTER TABLE "assessment_evidence" DROP COLUMN IF EXISTS "document_sha256";
--> statement-breakpoint
ALTER TABLE "assessment_evidence" DROP COLUMN IF EXISTS "reviewed_at";
--> statement-breakpoint
ALTER TABLE "assessment_evidence" DROP COLUMN IF EXISTS "reviewer_id";
--> statement-breakpoint
ALTER TABLE "assessment_evidence" DROP COLUMN IF EXISTS "ingestion_item_id";
--> statement-breakpoint
ALTER TABLE "assessment_evidence" DROP COLUMN IF EXISTS "ingestion_id";
