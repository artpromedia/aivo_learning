CREATE TABLE "iep_access_plans" (
	"id" text PRIMARY KEY NOT NULL,
	"tenant_id" text NOT NULL,
	"learner_id" text NOT NULL,
	"active_version_id" text DEFAULT '' NOT NULL,
	"plan_version" integer DEFAULT 1 NOT NULL,
	"plan" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"rebuilt_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "iep_apply_sagas" (
	"id" text PRIMARY KEY NOT NULL,
	"tenant_id" text NOT NULL,
	"learner_id" text NOT NULL,
	"recommendation_id" text NOT NULL,
	"state" text DEFAULT 'pending' NOT NULL,
	"steps" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"amendment_version_id" text DEFAULT '' NOT NULL,
	"before_state" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"error" text DEFAULT '' NOT NULL,
	"attempts" integer DEFAULT 0 NOT NULL,
	"completed_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "iep_approval_policies" (
	"id" text PRIMARY KEY NOT NULL,
	"tenant_id" text NOT NULL,
	"name" text DEFAULT 'Default approval policy' NOT NULL,
	"policy_version" integer DEFAULT 1 NOT NULL,
	"config" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "iep_comments" (
	"id" text PRIMARY KEY NOT NULL,
	"tenant_id" text NOT NULL,
	"profile_id" text NOT NULL,
	"version_id" text DEFAULT '' NOT NULL,
	"learner_id" text NOT NULL,
	"section_key" text NOT NULL,
	"item_ref" text DEFAULT '' NOT NULL,
	"author_id" text NOT NULL,
	"author_role" text DEFAULT '' NOT NULL,
	"kind" text DEFAULT 'comment' NOT NULL,
	"body" text NOT NULL,
	"suggested_patch" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"status" text DEFAULT 'open' NOT NULL,
	"blocking" boolean DEFAULT false NOT NULL,
	"parent_id" text DEFAULT '' NOT NULL,
	"resolved_by" text DEFAULT '' NOT NULL,
	"resolution_note" text DEFAULT '' NOT NULL,
	"resolved_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "iep_decisions" (
	"id" text PRIMARY KEY NOT NULL,
	"tenant_id" text NOT NULL,
	"profile_id" text NOT NULL,
	"version_id" text NOT NULL,
	"learner_id" text NOT NULL,
	"person_id" text NOT NULL,
	"person_role" text DEFAULT '' NOT NULL,
	"authority" text NOT NULL,
	"decision" text NOT NULL,
	"reason" text DEFAULT '' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "iep_evidence_requirements" (
	"id" text PRIMARY KEY NOT NULL,
	"tenant_id" text NOT NULL,
	"learner_id" text NOT NULL,
	"profile_id" text DEFAULT '' NOT NULL,
	"evidence_type" text NOT NULL,
	"required" boolean DEFAULT true NOT NULL,
	"responsible_role" text DEFAULT '' NOT NULL,
	"responsible_person_id" text DEFAULT '' NOT NULL,
	"status" text DEFAULT 'pending' NOT NULL,
	"source_kind" text DEFAULT '' NOT NULL,
	"source_id" text DEFAULT '' NOT NULL,
	"submitted_version" integer,
	"submitted_at" timestamp with time zone,
	"expires_at" timestamp with time zone,
	"waived" boolean DEFAULT false NOT NULL,
	"waiver_reason" text DEFAULT '' NOT NULL,
	"waived_by" text DEFAULT '' NOT NULL,
	"waived_at" timestamp with time zone,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "iep_evidence_snapshots" (
	"id" text PRIMARY KEY NOT NULL,
	"tenant_id" text NOT NULL,
	"learner_id" text NOT NULL,
	"profile_id" text DEFAULT '' NOT NULL,
	"evidence_set_version" integer DEFAULT 1 NOT NULL,
	"content_hash" text NOT NULL,
	"policy_id" text DEFAULT '' NOT NULL,
	"policy_version" integer DEFAULT 1 NOT NULL,
	"prompt_version" text DEFAULT '' NOT NULL,
	"model_config" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"payload" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"missing_evidence" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"conflicts" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"learning_profile_version" integer,
	"existing_iep_version_id" text DEFAULT '' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "iep_generations" (
	"id" text PRIMARY KEY NOT NULL,
	"tenant_id" text NOT NULL,
	"learner_id" text NOT NULL,
	"profile_id" text DEFAULT '' NOT NULL,
	"evidence_snapshot_id" text NOT NULL,
	"idempotency_key" text NOT NULL,
	"status" text DEFAULT 'queued' NOT NULL,
	"attempts" integer DEFAULT 0 NOT NULL,
	"max_attempts" integer DEFAULT 3 NOT NULL,
	"model" text DEFAULT '' NOT NULL,
	"prompt_version" text DEFAULT '' NOT NULL,
	"tokens_in" integer DEFAULT 0 NOT NULL,
	"tokens_out" integer DEFAULT 0 NOT NULL,
	"latency_ms" integer DEFAULT 0 NOT NULL,
	"safety" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"quality_gate" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"error" text DEFAULT '' NOT NULL,
	"correlation_ref" text DEFAULT '' NOT NULL,
	"result_version_id" text DEFAULT '' NOT NULL,
	"next_retry_at" timestamp with time zone,
	"started_at" timestamp with time zone,
	"completed_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "iep_lifecycle_transitions" (
	"id" text PRIMARY KEY NOT NULL,
	"tenant_id" text NOT NULL,
	"learner_id" text NOT NULL,
	"profile_id" text NOT NULL,
	"version_id" text DEFAULT '' NOT NULL,
	"from_state" text NOT NULL,
	"to_state" text NOT NULL,
	"actor_id" text NOT NULL,
	"actor_role" text DEFAULT 'system' NOT NULL,
	"reason" text DEFAULT '' NOT NULL,
	"evidence_snapshot_id" text DEFAULT '' NOT NULL,
	"correlation_id" text DEFAULT '' NOT NULL,
	"causation_id" text DEFAULT '' NOT NULL,
	"source_event" text DEFAULT '' NOT NULL,
	"metadata" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "iep_notification_outbox" (
	"id" text PRIMARY KEY NOT NULL,
	"tenant_id" text NOT NULL,
	"recipient_id" text NOT NULL,
	"recipient_role" text DEFAULT '' NOT NULL,
	"learner_id" text DEFAULT '' NOT NULL,
	"channel" text DEFAULT 'inapp' NOT NULL,
	"kind" text NOT NULL,
	"subject" text NOT NULL,
	"body" text DEFAULT '' NOT NULL,
	"deep_link" text DEFAULT '' NOT NULL,
	"payload" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"status" text DEFAULT 'pending' NOT NULL,
	"attempts" integer DEFAULT 0 NOT NULL,
	"last_error" text DEFAULT '' NOT NULL,
	"next_attempt_at" timestamp with time zone,
	"delivered_at" timestamp with time zone,
	"read_at" timestamp with time zone,
	"dedupe_key" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "iep_readiness_policies" (
	"id" text PRIMARY KEY NOT NULL,
	"tenant_id" text NOT NULL,
	"name" text DEFAULT 'Default readiness policy' NOT NULL,
	"policy_version" integer DEFAULT 1 NOT NULL,
	"rules" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "iep_recommendation_decisions" (
	"id" text PRIMARY KEY NOT NULL,
	"tenant_id" text NOT NULL,
	"recommendation_id" text NOT NULL,
	"learner_id" text NOT NULL,
	"person_id" text NOT NULL,
	"person_role" text DEFAULT '' NOT NULL,
	"decision" text NOT NULL,
	"note" text DEFAULT '' NOT NULL,
	"modified_patch" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "iep_recommendations" (
	"id" text PRIMARY KEY NOT NULL,
	"tenant_id" text NOT NULL,
	"learner_id" text NOT NULL,
	"profile_id" text NOT NULL,
	"base_version_id" text DEFAULT '' NOT NULL,
	"type" text NOT NULL,
	"urgency" text DEFAULT 'medium' NOT NULL,
	"materiality" text DEFAULT 'minor' NOT NULL,
	"title" text NOT NULL,
	"rationale" text NOT NULL,
	"sufficiency_text" text DEFAULT '' NOT NULL,
	"confidence" real DEFAULT 0 NOT NULL,
	"patch" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"affects" text DEFAULT 'iep' NOT NULL,
	"requires" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"evidence_refs" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"impacted_roles" text[] DEFAULT '{}' NOT NULL,
	"status" text DEFAULT 'open' NOT NULL,
	"decided_by" text DEFAULT '' NOT NULL,
	"decided_at" timestamp with time zone,
	"decision_note" text DEFAULT '' NOT NULL,
	"expires_at" timestamp with time zone,
	"model_version" text DEFAULT '' NOT NULL,
	"policy_version" text DEFAULT '' NOT NULL,
	"source_event_ids" text[] DEFAULT '{}' NOT NULL,
	"idempotency_key" text NOT NULL,
	"correlation_id" text DEFAULT '' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "iep_review_marks" (
	"id" text PRIMARY KEY NOT NULL,
	"tenant_id" text NOT NULL,
	"profile_id" text NOT NULL,
	"version_id" text NOT NULL,
	"section_key" text NOT NULL,
	"reviewer_id" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "iep_tasks" (
	"id" text PRIMARY KEY NOT NULL,
	"tenant_id" text NOT NULL,
	"assignee_id" text NOT NULL,
	"assignee_role" text DEFAULT '' NOT NULL,
	"learner_id" text NOT NULL,
	"profile_id" text DEFAULT '' NOT NULL,
	"version_id" text DEFAULT '' NOT NULL,
	"section_key" text DEFAULT '' NOT NULL,
	"kind" text NOT NULL,
	"title" text NOT NULL,
	"body" text DEFAULT '' NOT NULL,
	"deep_link" text DEFAULT '' NOT NULL,
	"due_at" timestamp with time zone,
	"status" text DEFAULT 'open' NOT NULL,
	"completed_at" timestamp with time zone,
	"completed_by" text DEFAULT '' NOT NULL,
	"source_ref" text DEFAULT '' NOT NULL,
	"dedupe_key" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "iep_team_members" (
	"id" text PRIMARY KEY NOT NULL,
	"tenant_id" text NOT NULL,
	"profile_id" text NOT NULL,
	"learner_id" text NOT NULL,
	"person_id" text NOT NULL,
	"role" text NOT NULL,
	"can_review" boolean DEFAULT false NOT NULL,
	"can_approve" boolean DEFAULT false NOT NULL,
	"can_consent" boolean DEFAULT false NOT NULL,
	"signature_required" boolean DEFAULT false NOT NULL,
	"advisory" boolean DEFAULT false NOT NULL,
	"assigned_sections" text[] DEFAULT '{}' NOT NULL,
	"active" boolean DEFAULT true NOT NULL,
	"source" text DEFAULT 'policy' NOT NULL,
	"last_activity_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "iep_versions" (
	"id" text PRIMARY KEY NOT NULL,
	"tenant_id" text NOT NULL,
	"profile_id" text NOT NULL,
	"learner_id" text NOT NULL,
	"version_number" integer NOT NULL,
	"version_hash" text NOT NULL,
	"source" text DEFAULT 'human_edit' NOT NULL,
	"status" text DEFAULT 'draft' NOT NULL,
	"evidence_snapshot_id" text DEFAULT '' NOT NULL,
	"parent_version_id" text DEFAULT '' NOT NULL,
	"content" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"change_summary" text DEFAULT '' NOT NULL,
	"ai_meta" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"created_by_kind" text DEFAULT 'human' NOT NULL,
	"created_by" text DEFAULT '' NOT NULL,
	"activated_at" timestamp with time zone,
	"superseded_at" timestamp with time zone,
	"signed_artifact" text DEFAULT '' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "iep_profiles" ADD COLUMN "lifecycle_state" text DEFAULT 'draft' NOT NULL;--> statement-breakpoint
ALTER TABLE "iep_profiles" ADD COLUMN "current_version_id" text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "iep_signatures" ADD COLUMN "version_id" text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "iep_signatures" ADD COLUMN "version_hash" text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "iep_signatures" ADD COLUMN "validity" text DEFAULT 'valid' NOT NULL;--> statement-breakpoint
ALTER TABLE "iep_signatures" ADD COLUMN "voided_reason" text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "iep_signatures" ADD COLUMN "voided_at" timestamp with time zone;--> statement-breakpoint
CREATE UNIQUE INDEX "iep_access_plan_learner_unique" ON "iep_access_plans" USING btree ("tenant_id","learner_id");--> statement-breakpoint
CREATE UNIQUE INDEX "iep_saga_reco_unique" ON "iep_apply_sagas" USING btree ("recommendation_id");--> statement-breakpoint
CREATE INDEX "iep_saga_learner_idx" ON "iep_apply_sagas" USING btree ("tenant_id","learner_id");--> statement-breakpoint
CREATE INDEX "iep_approval_policy_tenant_idx" ON "iep_approval_policies" USING btree ("tenant_id");--> statement-breakpoint
CREATE INDEX "iep_comment_profile_idx" ON "iep_comments" USING btree ("profile_id");--> statement-breakpoint
CREATE INDEX "iep_comment_version_idx" ON "iep_comments" USING btree ("version_id");--> statement-breakpoint
CREATE INDEX "iep_comment_learner_idx" ON "iep_comments" USING btree ("tenant_id","learner_id");--> statement-breakpoint
CREATE INDEX "iep_decision_version_idx" ON "iep_decisions" USING btree ("version_id");--> statement-breakpoint
CREATE INDEX "iep_decision_profile_idx" ON "iep_decisions" USING btree ("profile_id");--> statement-breakpoint
CREATE UNIQUE INDEX "iep_evidence_req_unique" ON "iep_evidence_requirements" USING btree ("tenant_id","learner_id","evidence_type");--> statement-breakpoint
CREATE INDEX "iep_evidence_req_learner_idx" ON "iep_evidence_requirements" USING btree ("tenant_id","learner_id");--> statement-breakpoint
CREATE INDEX "iep_snapshot_learner_idx" ON "iep_evidence_snapshots" USING btree ("tenant_id","learner_id");--> statement-breakpoint
CREATE UNIQUE INDEX "iep_snapshot_set_unique" ON "iep_evidence_snapshots" USING btree ("tenant_id","learner_id","evidence_set_version");--> statement-breakpoint
CREATE UNIQUE INDEX "iep_generation_idem_unique" ON "iep_generations" USING btree ("idempotency_key");--> statement-breakpoint
CREATE INDEX "iep_generation_learner_idx" ON "iep_generations" USING btree ("tenant_id","learner_id");--> statement-breakpoint
CREATE INDEX "iep_generation_status_idx" ON "iep_generations" USING btree ("status");--> statement-breakpoint
CREATE INDEX "iep_lc_transition_profile_idx" ON "iep_lifecycle_transitions" USING btree ("profile_id");--> statement-breakpoint
CREATE INDEX "iep_lc_transition_learner_idx" ON "iep_lifecycle_transitions" USING btree ("tenant_id","learner_id");--> statement-breakpoint
CREATE UNIQUE INDEX "iep_notification_dedupe_unique" ON "iep_notification_outbox" USING btree ("dedupe_key");--> statement-breakpoint
CREATE INDEX "iep_notification_recipient_idx" ON "iep_notification_outbox" USING btree ("tenant_id","recipient_id","status");--> statement-breakpoint
CREATE INDEX "iep_notification_status_idx" ON "iep_notification_outbox" USING btree ("status");--> statement-breakpoint
CREATE INDEX "iep_readiness_policy_tenant_idx" ON "iep_readiness_policies" USING btree ("tenant_id");--> statement-breakpoint
CREATE INDEX "iep_reco_decision_idx" ON "iep_recommendation_decisions" USING btree ("recommendation_id");--> statement-breakpoint
CREATE UNIQUE INDEX "iep_reco_idem_unique" ON "iep_recommendations" USING btree ("idempotency_key");--> statement-breakpoint
CREATE INDEX "iep_reco_learner_idx" ON "iep_recommendations" USING btree ("tenant_id","learner_id");--> statement-breakpoint
CREATE INDEX "iep_reco_status_idx" ON "iep_recommendations" USING btree ("status");--> statement-breakpoint
CREATE UNIQUE INDEX "iep_review_mark_unique" ON "iep_review_marks" USING btree ("version_id","section_key","reviewer_id");--> statement-breakpoint
CREATE INDEX "iep_review_mark_profile_idx" ON "iep_review_marks" USING btree ("profile_id");--> statement-breakpoint
CREATE UNIQUE INDEX "iep_task_dedupe_unique" ON "iep_tasks" USING btree ("dedupe_key");--> statement-breakpoint
CREATE INDEX "iep_task_assignee_idx" ON "iep_tasks" USING btree ("tenant_id","assignee_id","status");--> statement-breakpoint
CREATE INDEX "iep_task_learner_idx" ON "iep_tasks" USING btree ("tenant_id","learner_id");--> statement-breakpoint
CREATE UNIQUE INDEX "iep_team_member_unique" ON "iep_team_members" USING btree ("profile_id","person_id");--> statement-breakpoint
CREATE INDEX "iep_team_profile_idx" ON "iep_team_members" USING btree ("profile_id");--> statement-breakpoint
CREATE UNIQUE INDEX "iep_version_number_unique" ON "iep_versions" USING btree ("profile_id","version_number");--> statement-breakpoint
CREATE INDEX "iep_version_learner_idx" ON "iep_versions" USING btree ("tenant_id","learner_id");--> statement-breakpoint
-- ADR 0010 backfill: lifecycle_state is canonical; seed it from the legacy
-- coarse status so pre-lifecycle rows land in the right state (the reverse of
-- statusForLifecycle in services/iep/lifecycle.ts).
UPDATE "iep_profiles" SET "lifecycle_state" = CASE "status"
  WHEN 'active' THEN 'active'
  WHEN 'archived' THEN 'archived'
  ELSE 'draft'
END;
