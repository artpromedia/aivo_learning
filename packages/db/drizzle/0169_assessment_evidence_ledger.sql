-- ADR 0009 — assessment evidence ledger, bundle snapshots, role attribution,
-- submission idempotency, profile-revision synthesis extensions, IDEA
-- evaluation decision record, and brain-state profile-revision pinning.

CREATE TABLE IF NOT EXISTS "assessment_evidence" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"learner_id" uuid NOT NULL,
	"source_assessment_id" varchar(160),
	"source_kind" varchar(60),
	"contributor_id" varchar(160),
	"contributor_role" varchar(30) NOT NULL,
	"contributor_relationship" varchar(80),
	"discipline" varchar(40),
	"construct_id" varchar(60) NOT NULL,
	"domain" varchar(60) NOT NULL,
	"evidence_kind" varchar(30) NOT NULL,
	"value" jsonb,
	"scale" varchar(60),
	"unit" varchar(30),
	"knowledge_state" varchar(20),
	"setting" varchar(120),
	"observed_from" timestamp,
	"observed_to" timestamp,
	"frequency" varchar(60),
	"duration_minutes" varchar(30),
	"independence_level" varchar(40),
	"prompts_used" jsonb DEFAULT '[]'::jsonb,
	"administration_language" varchar(30),
	"response_mode" varchar(30),
	"instrument_name" varchar(120),
	"instrument_version" varchar(60),
	"item_id" varchar(120),
	"validity_flags" jsonb DEFAULT '[]'::jsonb,
	"source_document_id" varchar(160),
	"supersedes_evidence_id" uuid,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "assessment_evidence_learner_construct_idx" ON "assessment_evidence" USING btree ("learner_id","construct_id","created_at");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "assessment_evidence_learner_idx" ON "assessment_evidence" USING btree ("tenant_id","learner_id","created_at");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "assessment_evidence_source_idx" ON "assessment_evidence" USING btree ("source_assessment_id");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "assessment_bundle_snapshots" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"learner_id" uuid NOT NULL,
	"evidence_ids" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"content_hash" varchar(71) NOT NULL,
	"selection_rules" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"contributor_summary" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"missing_evidence" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "assessment_bundle_snapshots_learner_idx" ON "assessment_bundle_snapshots" USING btree ("tenant_id","learner_id","created_at");
--> statement-breakpoint
ALTER TABLE "parent_assessments" ADD COLUMN IF NOT EXISTS "submitter_relationship" varchar(30);
--> statement-breakpoint
ALTER TABLE "parent_assessments" ADD COLUMN IF NOT EXISTS "verified_education_decision_authority" boolean DEFAULT false NOT NULL;
--> statement-breakpoint
ALTER TABLE "parent_assessments" ADD COLUMN IF NOT EXISTS "source_platform" varchar(30);
--> statement-breakpoint
ALTER TABLE "parent_assessments" ADD COLUMN IF NOT EXISTS "client_assessment_id" varchar(160);
--> statement-breakpoint
ALTER TABLE "parent_assessments" ADD COLUMN IF NOT EXISTS "instrument_version" varchar(60);
--> statement-breakpoint
ALTER TABLE "parent_assessments" ADD COLUMN IF NOT EXISTS "locale" varchar(20);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "uq_parent_assessments_client_id" ON "parent_assessments" USING btree ("client_assessment_id") WHERE "client_assessment_id" IS NOT NULL;
--> statement-breakpoint
ALTER TABLE "teacher_assessments" ADD COLUMN IF NOT EXISTS "client_assessment_id" varchar(160);
--> statement-breakpoint
ALTER TABLE "teacher_assessments" ADD COLUMN IF NOT EXISTS "instrument_version" varchar(60);
--> statement-breakpoint
ALTER TABLE "teacher_assessments" ADD COLUMN IF NOT EXISTS "source_platform" varchar(30);
--> statement-breakpoint
ALTER TABLE "teacher_assessments" ADD COLUMN IF NOT EXISTS "locale" varchar(20);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "uq_teacher_assessments_client_id" ON "teacher_assessments" USING btree ("client_assessment_id") WHERE "client_assessment_id" IS NOT NULL;
--> statement-breakpoint
ALTER TABLE "therapist_assessments" ADD COLUMN IF NOT EXISTS "client_assessment_id" varchar(160);
--> statement-breakpoint
ALTER TABLE "therapist_assessments" ADD COLUMN IF NOT EXISTS "instrument_version" varchar(60);
--> statement-breakpoint
ALTER TABLE "therapist_assessments" ADD COLUMN IF NOT EXISTS "source_platform" varchar(30);
--> statement-breakpoint
ALTER TABLE "therapist_assessments" ADD COLUMN IF NOT EXISTS "locale" varchar(20);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "uq_therapist_assessments_client_id" ON "therapist_assessments" USING btree ("client_assessment_id") WHERE "client_assessment_id" IS NOT NULL;
--> statement-breakpoint
ALTER TABLE "learner_adaptive_profiles" ADD COLUMN IF NOT EXISTS "bundle_snapshot_id" uuid;
--> statement-breakpoint
ALTER TABLE "learner_adaptive_profiles" ADD COLUMN IF NOT EXISTS "synthesis_version" text;
--> statement-breakpoint
ALTER TABLE "learner_adaptive_profiles" ADD COLUMN IF NOT EXISTS "field_provenance" jsonb DEFAULT '{}'::jsonb NOT NULL;
--> statement-breakpoint
ALTER TABLE "learner_adaptive_profiles" ADD COLUMN IF NOT EXISTS "synthesis_profile" jsonb DEFAULT '{}'::jsonb NOT NULL;
--> statement-breakpoint
ALTER TABLE "learner_adaptive_profiles" ADD COLUMN IF NOT EXISTS "review_status" text DEFAULT 'approved' NOT NULL;
--> statement-breakpoint
ALTER TABLE "learner_adaptive_profiles" ADD COLUMN IF NOT EXISTS "reviewed_by" uuid;
--> statement-breakpoint
ALTER TABLE "learner_adaptive_profiles" ADD COLUMN IF NOT EXISTS "reviewed_at" timestamp;
--> statement-breakpoint
ALTER TABLE "learner_adaptive_profiles" ADD COLUMN IF NOT EXISTS "review_note" text;
--> statement-breakpoint
ALTER TABLE "iep_evaluations" ADD COLUMN IF NOT EXISTS "ai_evidence_summary" jsonb;
--> statement-breakpoint
ALTER TABLE "iep_evaluations" ADD COLUMN IF NOT EXISTS "participants" jsonb DEFAULT '[]'::jsonb;
--> statement-breakpoint
ALTER TABLE "iep_evaluations" ADD COLUMN IF NOT EXISTS "parent_participation" jsonb DEFAULT '{}'::jsonb;
--> statement-breakpoint
ALTER TABLE "iep_evaluations" ADD COLUMN IF NOT EXISTS "assessments_reviewed" jsonb DEFAULT '[]'::jsonb;
--> statement-breakpoint
ALTER TABLE "iep_evaluations" ADD COLUMN IF NOT EXISTS "exclusionary_factors" jsonb DEFAULT '{}'::jsonb;
--> statement-breakpoint
ALTER TABLE "iep_evaluations" ADD COLUMN IF NOT EXISTS "concurrence" jsonb DEFAULT '[]'::jsonb;
--> statement-breakpoint
ALTER TABLE "iep_evaluations" ADD COLUMN IF NOT EXISTS "evaluation_report_version" integer;
--> statement-breakpoint
ALTER TABLE "brain_states" ADD COLUMN IF NOT EXISTS "learning_profile_revision_id" uuid;
--> statement-breakpoint
ALTER TABLE "brain_states" ADD COLUMN IF NOT EXISTS "learning_profile_version" integer;
--> statement-breakpoint
ALTER TABLE "brain_states" ADD COLUMN IF NOT EXISTS "bundle_snapshot_id" uuid;
