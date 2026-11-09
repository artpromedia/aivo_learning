-- Family adaptive-learning journey — governance seams (additive DDL only).
--
-- One migration, six concerns, all additive (no rewrites, no type changes,
-- no data mutation — the data backfill is 0233):
--
--   1. assessment_evidence — official-record provenance pins so a reviewed
--      IEP/504 ingestion item can be materialized as an append-only
--      contributorRole='official' evidence row that is idempotent by
--      (document sha256 + reviewed item identity) and supersedable without
--      losing review history.
--   2. learner_adaptive_profiles — the guardian-acknowledgement axis
--      (separate from the existing professional `review_status`), plus the
--      measurement-method / calibration-version / effective-at columns the
--      family-facing profile view discloses.
--   3. learner_profile_acknowledgements — append-only guardian decisions,
--      pinned to the EXACT profile revision uuid (never an int that restarts
--      per learner).
--   4. adaptive_lesson_plans — reading-demand / measured-readability /
--      content-source provenance columns (first-class, not buried in jsonb).
--   5. authored_variant_certifications + content_variant_requests — the
--      certified authored-variant matrix and the typed queue behind
--      `content_variant_preparing`.
--   6. profile_recommendations_v2 — audience projections for caregiver and
--      learner, a decision-scope discriminator (family B2C vs
--      school-governed), and recommendation_engagements for
--      acknowledge/comment/observation actions that are NOT decisions.
--
-- Also: iep_profiles.lifecycle_state default flips 'finalised' → 'draft'.
-- Every WRITE path that legitimately finalises sets the state explicitly;
-- the old default silently promoted unreviewed AI-parsed rows to official
-- evidence (they were born 'finalised'), which is the defect this closes.
-- Existing rows are untouched (see 0233 + scripts/report-legacy-iep-writes).
--
-- Locking: ALTER TABLE ... ADD COLUMN (nullable / with default on PG16) and
-- CREATE INDEX on small governance tables — sub-second. assessment_evidence
-- is the largest touched table; its new columns are nullable adds (catalog
-- only) and the new partial unique index covers only future official rows
-- (predicate on a new, all-NULL column), so the build scans but matches ~0.
ALTER TABLE "assessment_evidence" ADD COLUMN IF NOT EXISTS "ingestion_id" uuid;
--> statement-breakpoint
ALTER TABLE "assessment_evidence" ADD COLUMN IF NOT EXISTS "ingestion_item_id" uuid;
--> statement-breakpoint
ALTER TABLE "assessment_evidence" ADD COLUMN IF NOT EXISTS "reviewer_id" varchar(160);
--> statement-breakpoint
ALTER TABLE "assessment_evidence" ADD COLUMN IF NOT EXISTS "reviewed_at" timestamp;
--> statement-breakpoint
ALTER TABLE "assessment_evidence" ADD COLUMN IF NOT EXISTS "document_sha256" varchar(64);
--> statement-breakpoint
ALTER TABLE "assessment_evidence" ADD COLUMN IF NOT EXISTS "extractor_version" varchar(60);
--> statement-breakpoint
ALTER TABLE "assessment_evidence" ADD COLUMN IF NOT EXISTS "verification_status" varchar(30);
--> statement-breakpoint
ALTER TABLE "assessment_evidence" ADD COLUMN IF NOT EXISTS "materialization_key" varchar(80);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "uq_assessment_evidence_materialization"
  ON "assessment_evidence" ("materialization_key")
  WHERE "materialization_key" IS NOT NULL;
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "assessment_evidence_ingestion_idx"
  ON "assessment_evidence" ("ingestion_id")
  WHERE "ingestion_id" IS NOT NULL;
--> statement-breakpoint
ALTER TABLE "learner_adaptive_profiles" ADD COLUMN IF NOT EXISTS "guardian_review_status" text NOT NULL DEFAULT 'pending';
--> statement-breakpoint
ALTER TABLE "learner_adaptive_profiles" ADD COLUMN IF NOT EXISTS "guardian_reviewed_by" varchar(160);
--> statement-breakpoint
ALTER TABLE "learner_adaptive_profiles" ADD COLUMN IF NOT EXISTS "guardian_reviewed_at" timestamp;
--> statement-breakpoint
ALTER TABLE "learner_adaptive_profiles" ADD COLUMN IF NOT EXISTS "guardian_review_note" text;
--> statement-breakpoint
ALTER TABLE "learner_adaptive_profiles" ADD COLUMN IF NOT EXISTS "assessment_method" text;
--> statement-breakpoint
ALTER TABLE "learner_adaptive_profiles" ADD COLUMN IF NOT EXISTS "calibration_version" text;
--> statement-breakpoint
ALTER TABLE "learner_adaptive_profiles" ADD COLUMN IF NOT EXISTS "effective_at" timestamp;
--> statement-breakpoint
-- effective_at for EXISTING rows: the revision has governed instruction since
-- it was created — created_at is its effective instant, not a fabrication.
UPDATE "learner_adaptive_profiles" SET "effective_at" = "created_at" WHERE "effective_at" IS NULL;
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "learner_profile_acknowledgements" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "tenant_id" uuid NOT NULL,
  "learner_id" uuid NOT NULL,
  "profile_revision_id" uuid NOT NULL,
  "profile_version" integer NOT NULL,
  "actor_user_id" varchar(160) NOT NULL,
  "actor_role" varchar(40) NOT NULL,
  "relationship_id" uuid,
  "decision" varchar(30) NOT NULL,
  "note" text,
  "idempotency_key" varchar(80),
  "created_at" timestamp NOT NULL DEFAULT now()
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "learner_profile_ack_revision_idx"
  ON "learner_profile_acknowledgements" ("learner_id", "profile_revision_id", "created_at");
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "uq_learner_profile_ack_idempotency"
  ON "learner_profile_acknowledgements" ("idempotency_key")
  WHERE "idempotency_key" IS NOT NULL;
--> statement-breakpoint
ALTER TABLE "adaptive_lesson_plans" ADD COLUMN IF NOT EXISTS "reading_demand" text;
--> statement-breakpoint
ALTER TABLE "adaptive_lesson_plans" ADD COLUMN IF NOT EXISTS "actual_readability" real;
--> statement-breakpoint
ALTER TABLE "adaptive_lesson_plans" ADD COLUMN IF NOT EXISTS "readability_band" text;
--> statement-breakpoint
ALTER TABLE "adaptive_lesson_plans" ADD COLUMN IF NOT EXISTS "content_source" text;
--> statement-breakpoint
ALTER TABLE "adaptive_lesson_plans" ADD COLUMN IF NOT EXISTS "content_version" text;
--> statement-breakpoint
ALTER TABLE "adaptive_lesson_plans" ADD COLUMN IF NOT EXISTS "content_locale" text;
--> statement-breakpoint
ALTER TABLE "baseline_generated_items" ADD COLUMN IF NOT EXISTS "calibration_version" varchar(60);
--> statement-breakpoint
ALTER TABLE "baseline_generated_items" ADD COLUMN IF NOT EXISTS "scorecard_digest" varchar(80);
--> statement-breakpoint
ALTER TABLE "baseline_generated_items" ADD COLUMN IF NOT EXISTS "model_policy_version" varchar(60);
--> statement-breakpoint
ALTER TABLE "baseline_generated_items" ADD COLUMN IF NOT EXISTS "scored_eligible" boolean NOT NULL DEFAULT false;
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "authored_variant_certifications" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "tutor_slug" text NOT NULL,
  "skill_code" text NOT NULL,
  "subject_id" text,
  "target_standard_code" text,
  "target_grade" text NOT NULL,
  "reading_demand_band" text NOT NULL,
  "locale" varchar(20) NOT NULL DEFAULT 'en',
  "response_mode" text NOT NULL DEFAULT 'any',
  "content_version" text NOT NULL,
  "template_id" text NOT NULL,
  "actual_readability" real,
  "expected_readability_min" real,
  "expected_readability_max" real,
  "answer_key_preserved" boolean NOT NULL DEFAULT false,
  "accessibility_metadata" jsonb NOT NULL DEFAULT '{}',
  "certification_status" text NOT NULL DEFAULT 'pending_review',
  "reviewed_by" varchar(160),
  "reviewed_at" timestamp,
  "created_at" timestamp NOT NULL DEFAULT now(),
  "updated_at" timestamp NOT NULL DEFAULT now()
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "uq_authored_variant_matrix_key"
  ON "authored_variant_certifications"
  ("tutor_slug", "skill_code", "target_grade", "reading_demand_band", "locale", "response_mode", "content_version");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "authored_variant_lookup_idx"
  ON "authored_variant_certifications"
  ("tutor_slug", "skill_code", "certification_status");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "content_variant_requests" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "tenant_id" uuid,
  "learner_id" uuid,
  "tutor_slug" text NOT NULL,
  "skill_code" text NOT NULL,
  "target_grade" text NOT NULL,
  "reading_demand_band" text NOT NULL,
  "locale" varchar(20) NOT NULL DEFAULT 'en',
  "response_mode" text NOT NULL DEFAULT 'any',
  "status" text NOT NULL DEFAULT 'queued',
  "reason" text,
  "requested_by" varchar(160),
  "lesson_session_id" uuid,
  "created_at" timestamp NOT NULL DEFAULT now(),
  "updated_at" timestamp NOT NULL DEFAULT now()
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "uq_content_variant_request_open"
  ON "content_variant_requests"
  ("tutor_slug", "skill_code", "target_grade", "reading_demand_band", "locale", "response_mode")
  WHERE "status" IN ('queued', 'generating', 'review');
--> statement-breakpoint
ALTER TABLE "profile_recommendations_v2" ADD COLUMN IF NOT EXISTS "caregiver_summary" text;
--> statement-breakpoint
ALTER TABLE "profile_recommendations_v2" ADD COLUMN IF NOT EXISTS "learner_summary" text;
--> statement-breakpoint
ALTER TABLE "profile_recommendations_v2" ADD COLUMN IF NOT EXISTS "decision_scope" text NOT NULL DEFAULT 'family_b2c';
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "recommendation_engagements" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "recommendation_id" uuid NOT NULL,
  "tenant_id" uuid,
  "learner_id" uuid NOT NULL,
  "actor_user_id" varchar(160) NOT NULL,
  "actor_role" varchar(40) NOT NULL,
  "kind" varchar(30) NOT NULL,
  "body" text,
  "created_at" timestamp NOT NULL DEFAULT now()
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "recommendation_engagements_rec_idx"
  ON "recommendation_engagements" ("recommendation_id", "created_at");
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "uq_recommendation_ack_once"
  ON "recommendation_engagements" ("recommendation_id", "actor_user_id", "kind")
  WHERE "kind" = 'acknowledged';
--> statement-breakpoint
ALTER TABLE "iep_profiles" ALTER COLUMN "lifecycle_state" SET DEFAULT 'draft';
