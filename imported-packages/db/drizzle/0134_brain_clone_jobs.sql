-- Brain Clone durable job + provenance store (state-machine foundation). Additive only.
-- See docs/brain-clone-state-machine.md and docs/brain-profile-provenance.md.
CREATE TABLE IF NOT EXISTS "brain_clone_jobs" (
	"id" text PRIMARY KEY NOT NULL,
	"tenant_id" text NOT NULL,
	"learner_id" text NOT NULL,
	"profile_revision" integer,
	"status" text NOT NULL,
	"assessment_versions" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"source_snapshot_hash" text,
	"started_at" text,
	"completed_at" text,
	"failed_at" text,
	"failure_code" text,
	"retry_count" integer DEFAULT 0 NOT NULL,
	"generator_version" text,
	"policy_version" text,
	"created_by" text NOT NULL,
	"created_at" text NOT NULL,
	"updated_at" text NOT NULL
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "brain_clone_job_events" (
	"id" text PRIMARY KEY NOT NULL,
	"job_id" text NOT NULL,
	"tenant_id" text NOT NULL,
	"learner_id" text NOT NULL,
	"status" text NOT NULL,
	"stage" text,
	"source" text NOT NULL,
	"explanation" text,
	"failure_reason" text,
	"profile_revision" integer,
	"created_at" text NOT NULL
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "brain_profile_sources" (
	"id" text PRIMARY KEY NOT NULL,
	"tenant_id" text NOT NULL,
	"learner_id" text NOT NULL,
	"brain_profile_id" text NOT NULL,
	"profile_revision" integer NOT NULL,
	"source_type" text NOT NULL,
	"source_id" text,
	"contributor_user_id" text,
	"contributor_role" text,
	"authorized" boolean DEFAULT true NOT NULL,
	"excluded_reason" text,
	"extracted_fields" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"created_at" text NOT NULL
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "brain_profile_decisions" (
	"id" text PRIMARY KEY NOT NULL,
	"tenant_id" text NOT NULL,
	"learner_id" text NOT NULL,
	"brain_profile_id" text NOT NULL,
	"profile_revision" integer NOT NULL,
	"category" text NOT NULL,
	"title" text NOT NULL,
	"summary" text NOT NULL,
	"what_changes" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"confidence" text NOT NULL,
	"is_inference" boolean DEFAULT false NOT NULL,
	"needs_more_evidence" boolean DEFAULT false NOT NULL,
	"created_at" text NOT NULL
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "brain_profile_evidence" (
	"id" text PRIMARY KEY NOT NULL,
	"tenant_id" text NOT NULL,
	"learner_id" text NOT NULL,
	"decision_id" text NOT NULL,
	"source_type" text NOT NULL,
	"detail" text,
	"source_ref" text,
	"created_at" text NOT NULL
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "brain_profile_conflicts" (
	"id" text PRIMARY KEY NOT NULL,
	"tenant_id" text NOT NULL,
	"learner_id" text NOT NULL,
	"brain_profile_id" text NOT NULL,
	"profile_revision" integer NOT NULL,
	"category" text NOT NULL,
	"area" text NOT NULL,
	"description" text NOT NULL,
	"resolution" text NOT NULL,
	"sources" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"parent_copy" text NOT NULL,
	"resolved_at" text,
	"created_at" text NOT NULL
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "brain_profile_parent_corrections" (
	"id" text PRIMARY KEY NOT NULL,
	"tenant_id" text NOT NULL,
	"learner_id" text NOT NULL,
	"brain_profile_id" text NOT NULL,
	"profile_revision" integer NOT NULL,
	"approval_id" text,
	"actor_user_id" text NOT NULL,
	"field_path" text NOT NULL,
	"original_value" jsonb,
	"corrected_value" jsonb,
	"note" text,
	"created_at" text NOT NULL
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "brain_clone_jobs_learner_idx" ON "brain_clone_jobs" USING btree ("learner_id","tenant_id");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "brain_clone_jobs_status_idx" ON "brain_clone_jobs" USING btree ("status");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "brain_clone_job_events_job_idx" ON "brain_clone_job_events" USING btree ("job_id");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "brain_clone_job_events_learner_idx" ON "brain_clone_job_events" USING btree ("learner_id","tenant_id");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "brain_profile_sources_learner_idx" ON "brain_profile_sources" USING btree ("learner_id","tenant_id");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "brain_profile_sources_revision_idx" ON "brain_profile_sources" USING btree ("brain_profile_id","profile_revision");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "brain_profile_decisions_learner_idx" ON "brain_profile_decisions" USING btree ("learner_id","tenant_id");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "brain_profile_decisions_revision_idx" ON "brain_profile_decisions" USING btree ("brain_profile_id","profile_revision");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "brain_profile_evidence_decision_idx" ON "brain_profile_evidence" USING btree ("decision_id");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "brain_profile_evidence_learner_idx" ON "brain_profile_evidence" USING btree ("learner_id","tenant_id");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "brain_profile_conflicts_learner_idx" ON "brain_profile_conflicts" USING btree ("learner_id","tenant_id");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "brain_profile_conflicts_revision_idx" ON "brain_profile_conflicts" USING btree ("brain_profile_id","profile_revision");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "brain_profile_parent_corrections_learner_idx" ON "brain_profile_parent_corrections" USING btree ("learner_id","tenant_id");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "brain_profile_parent_corrections_revision_idx" ON "brain_profile_parent_corrections" USING btree ("brain_profile_id","profile_revision");
