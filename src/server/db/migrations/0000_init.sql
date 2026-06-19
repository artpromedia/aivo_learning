CREATE TABLE "learners" (
	"id" text PRIMARY KEY NOT NULL,
	"tenant_id" text NOT NULL,
	"first_name" text NOT NULL,
	"last_name" text NOT NULL,
	"grade" text DEFAULT '3' NOT NULL,
	"case_manager" text DEFAULT '' NOT NULL,
	"functioning_level" text DEFAULT 'STANDARD' NOT NULL,
	"avatar_color" text DEFAULT '#7C3AED' NOT NULL,
	"school_year" text DEFAULT '2025–2026' NOT NULL,
	"guardian_ids" text[] DEFAULT '{}' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "people" (
	"id" text PRIMARY KEY NOT NULL,
	"tenant_id" text NOT NULL,
	"name" text NOT NULL,
	"email" text DEFAULT '' NOT NULL,
	"role" text NOT NULL,
	"avatar_color" text DEFAULT '#7C3AED' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "tenants" (
	"id" text PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"type" text NOT NULL,
	"plan" text DEFAULT 'district' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "audit_events" (
	"id" text PRIMARY KEY NOT NULL,
	"tenant_id" text NOT NULL,
	"seq" integer NOT NULL,
	"occurred_at" timestamp with time zone DEFAULT now() NOT NULL,
	"actor_id" text DEFAULT '' NOT NULL,
	"actor_role" text DEFAULT '' NOT NULL,
	"action" text NOT NULL,
	"resource" text NOT NULL,
	"subject_id" text DEFAULT '' NOT NULL,
	"outcome" text DEFAULT 'OK' NOT NULL,
	"details" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"ip" text DEFAULT '' NOT NULL,
	"prev_hash" text NOT NULL,
	"hash" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "event_log" (
	"id" text PRIMARY KEY NOT NULL,
	"tenant_id" text NOT NULL,
	"type" text NOT NULL,
	"source" text DEFAULT '' NOT NULL,
	"subject_id" text DEFAULT '' NOT NULL,
	"payload" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"occurred_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "brain_state_snapshots" (
	"id" text PRIMARY KEY NOT NULL,
	"tenant_id" text NOT NULL,
	"learner_id" text NOT NULL,
	"trigger" text NOT NULL,
	"snapshot" jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "brain_states" (
	"id" text PRIMARY KEY NOT NULL,
	"tenant_id" text NOT NULL,
	"learner_id" text NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"functioning_level" text DEFAULT 'STANDARD' NOT NULL,
	"mastery_levels" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"accommodations" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"active_tutors" text[] DEFAULT '{}' NOT NULL,
	"sensory_profile" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"episodic_memory" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"approval_status" text DEFAULT 'approved' NOT NULL,
	"xai_explanation" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "decision_traces" (
	"id" text PRIMARY KEY NOT NULL,
	"tenant_id" text NOT NULL,
	"learner_id" text NOT NULL,
	"subject" text DEFAULT '' NOT NULL,
	"decision" text NOT NULL,
	"signal" jsonb NOT NULL,
	"profile" jsonb NOT NULL,
	"rule" jsonb NOT NULL,
	"action" jsonb NOT NULL,
	"outcome" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"confidence" real DEFAULT 0 NOT NULL,
	"source_event_ids" text[] DEFAULT '{}' NOT NULL,
	"flagged" boolean DEFAULT false NOT NULL,
	"overridden" boolean DEFAULT false NOT NULL,
	"occurred_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "tutor_memories" (
	"id" text PRIMARY KEY NOT NULL,
	"tenant_id" text NOT NULL,
	"learner_id" text NOT NULL,
	"kind" text NOT NULL,
	"note" text NOT NULL,
	"expires_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "goal_bank" (
	"id" text PRIMARY KEY NOT NULL,
	"tenant_id" text NOT NULL,
	"domain" text NOT NULL,
	"standard" text DEFAULT '' NOT NULL,
	"text" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "iep_accommodations" (
	"id" text PRIMARY KEY NOT NULL,
	"tenant_id" text NOT NULL,
	"profile_id" text NOT NULL,
	"kind" text DEFAULT 'accommodation' NOT NULL,
	"name" text NOT NULL,
	"detail" text DEFAULT '' NOT NULL,
	"enabled" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "iep_goals" (
	"id" text PRIMARY KEY NOT NULL,
	"tenant_id" text NOT NULL,
	"profile_id" text NOT NULL,
	"learner_id" text NOT NULL,
	"domain" text NOT NULL,
	"standard" text DEFAULT '' NOT NULL,
	"text" text NOT NULL,
	"status_kind" text DEFAULT 'on_track' NOT NULL,
	"status_label" text DEFAULT 'On track' NOT NULL,
	"pct" integer DEFAULT 0 NOT NULL,
	"baseline" text DEFAULT '' NOT NULL,
	"target" text DEFAULT '' NOT NULL,
	"measure" text DEFAULT '' NOT NULL,
	"probes_label" text DEFAULT '' NOT NULL,
	"objectives" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "iep_meetings" (
	"id" text PRIMARY KEY NOT NULL,
	"tenant_id" text NOT NULL,
	"profile_id" text NOT NULL,
	"title" text NOT NULL,
	"detail" text DEFAULT '' NOT NULL,
	"scheduled_for" timestamp with time zone NOT NULL,
	"tag_kind" text DEFAULT 'upcoming' NOT NULL,
	"pwn_url" text DEFAULT '' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "iep_plaafp" (
	"id" text PRIMARY KEY NOT NULL,
	"tenant_id" text NOT NULL,
	"profile_id" text NOT NULL,
	"area" text NOT NULL,
	"icon" text DEFAULT 'reading' NOT NULL,
	"text" text NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "iep_plaafp_evidence" (
	"id" text PRIMARY KEY NOT NULL,
	"tenant_id" text NOT NULL,
	"plaafp_id" text NOT NULL,
	"label" text NOT NULL,
	"source_event_id" text DEFAULT '' NOT NULL,
	"source_probe_id" text DEFAULT '' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "iep_profiles" (
	"id" text PRIMARY KEY NOT NULL,
	"tenant_id" text NOT NULL,
	"learner_id" text NOT NULL,
	"status" text DEFAULT 'active' NOT NULL,
	"school_year" text DEFAULT '2025–2026' NOT NULL,
	"review_date" timestamp with time zone NOT NULL,
	"reeval_due" text DEFAULT '' NOT NULL,
	"eligibility_primary" text DEFAULT '' NOT NULL,
	"eligibility_secondary" text DEFAULT '' NOT NULL,
	"sign_langs" text DEFAULT 'English, Spanish' NOT NULL,
	"last_auto_update_at" timestamp with time zone,
	"last_auto_update_source" text DEFAULT '' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "iep_proposal_votes" (
	"id" text PRIMARY KEY NOT NULL,
	"tenant_id" text NOT NULL,
	"proposal_id" text NOT NULL,
	"person_id" text NOT NULL,
	"vote" text DEFAULT 'agree' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "iep_proposals" (
	"id" text PRIMARY KEY NOT NULL,
	"tenant_id" text NOT NULL,
	"learner_id" text NOT NULL,
	"profile_id" text NOT NULL,
	"title" text NOT NULL,
	"rationale" text NOT NULL,
	"applies_to" text DEFAULT '' NOT NULL,
	"needed" integer DEFAULT 3 NOT NULL,
	"status" text DEFAULT 'open' NOT NULL,
	"proposed_change" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"source_event_ids" text[] DEFAULT '{}' NOT NULL,
	"applied_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "iep_revisions" (
	"id" text PRIMARY KEY NOT NULL,
	"tenant_id" text NOT NULL,
	"profile_id" text NOT NULL,
	"section" text NOT NULL,
	"summary" text NOT NULL,
	"diff" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"author_id" text DEFAULT '' NOT NULL,
	"proposal_id" text DEFAULT '' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "iep_service_delivery" (
	"id" text PRIMARY KEY NOT NULL,
	"tenant_id" text NOT NULL,
	"service_id" text NOT NULL,
	"delivered_minutes" integer DEFAULT 0 NOT NULL,
	"delivered_on" timestamp with time zone DEFAULT now() NOT NULL,
	"cpt_code" text DEFAULT '' NOT NULL,
	"medicaid_claimed" boolean DEFAULT false NOT NULL,
	"note" text DEFAULT '' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "iep_services" (
	"id" text PRIMARY KEY NOT NULL,
	"tenant_id" text NOT NULL,
	"profile_id" text NOT NULL,
	"name" text NOT NULL,
	"freq" text DEFAULT '' NOT NULL,
	"setting" text DEFAULT '' NOT NULL,
	"provider_id" text DEFAULT '' NOT NULL,
	"provider_name" text DEFAULT '' NOT NULL,
	"minutes_per_week" integer DEFAULT 0 NOT NULL,
	"medicaid_billable" boolean DEFAULT false NOT NULL,
	"cpt_code" text DEFAULT '' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "iep_signers" (
	"id" text PRIMARY KEY NOT NULL,
	"tenant_id" text NOT NULL,
	"profile_id" text NOT NULL,
	"person_id" text NOT NULL,
	"role" text NOT NULL,
	"required" boolean DEFAULT true NOT NULL,
	"signed" boolean DEFAULT false NOT NULL,
	"signed_at" timestamp with time zone,
	"typed_name" text DEFAULT '' NOT NULL,
	"ip_hash" text DEFAULT '' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "cbm_probes" (
	"id" text PRIMARY KEY NOT NULL,
	"tenant_id" text NOT NULL,
	"series_id" text NOT NULL,
	"week" integer NOT NULL,
	"date" timestamp with time zone DEFAULT now() NOT NULL,
	"task" text DEFAULT '' NOT NULL,
	"score" real NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "cbm_series" (
	"id" text PRIMARY KEY NOT NULL,
	"tenant_id" text NOT NULL,
	"learner_id" text NOT NULL,
	"goal_id" text DEFAULT '' NOT NULL,
	"subject" text NOT NULL,
	"instrument" text DEFAULT '' NOT NULL,
	"cadence" text DEFAULT 'Weekly' NOT NULL,
	"decision_rule" text DEFAULT '4-point' NOT NULL,
	"reliability" text DEFAULT '' NOT NULL,
	"norm_source" text DEFAULT '' NOT NULL,
	"baseline" real DEFAULT 0 NOT NULL,
	"goal" real DEFAULT 0 NOT NULL,
	"chart_title" text DEFAULT '' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "standard_alignments" (
	"id" text PRIMARY KEY NOT NULL,
	"tenant_id" text NOT NULL,
	"learner_id" text NOT NULL,
	"standard_id" text NOT NULL,
	"lessons" integer DEFAULT 0 NOT NULL,
	"mastery_pct" integer DEFAULT 0 NOT NULL,
	"iep_linked" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "standards" (
	"id" text PRIMARY KEY NOT NULL,
	"tenant_id" text NOT NULL,
	"framework" text NOT NULL,
	"code" text NOT NULL,
	"description" text NOT NULL,
	"subject" text DEFAULT '' NOT NULL,
	"grade" text DEFAULT '' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "analytics_egress" (
	"id" text PRIMARY KEY NOT NULL,
	"tenant_id" text NOT NULL,
	"format" text NOT NULL,
	"source_event_id" text DEFAULT '' NOT NULL,
	"envelope" jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "lti_line_items" (
	"id" text PRIMARY KEY NOT NULL,
	"tenant_id" text NOT NULL,
	"platform_id" text NOT NULL,
	"resource_link_id" text NOT NULL,
	"line_item_url" text NOT NULL,
	"label" text DEFAULT '' NOT NULL,
	"score_maximum" real DEFAULT 100 NOT NULL,
	"last_score" real,
	"last_user_id" text DEFAULT '' NOT NULL,
	"last_posted_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "lti_platforms" (
	"id" text PRIMARY KEY NOT NULL,
	"tenant_id" text NOT NULL,
	"name" text NOT NULL,
	"issuer" text NOT NULL,
	"client_id" text NOT NULL,
	"deployment_id" text DEFAULT '' NOT NULL,
	"jwks_url" text DEFAULT '' NOT NULL,
	"auth_url" text DEFAULT '' NOT NULL,
	"token_url" text DEFAULT '' NOT NULL,
	"status_kind" text DEFAULT 'available' NOT NULL,
	"icon" text DEFAULT '📚' NOT NULL,
	"icon_bg" text DEFAULT '#EEF2FF' NOT NULL,
	"detail" text DEFAULT '' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "roster_connections" (
	"id" text PRIMARY KEY NOT NULL,
	"tenant_id" text NOT NULL,
	"provider" text NOT NULL,
	"name" text NOT NULL,
	"mark" text DEFAULT '' NOT NULL,
	"brand" text DEFAULT '#7C3AED' NOT NULL,
	"detail" text DEFAULT '' NOT NULL,
	"connected" boolean DEFAULT false NOT NULL,
	"records" integer DEFAULT 0 NOT NULL,
	"last_sync_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "sso_connections" (
	"id" text PRIMARY KEY NOT NULL,
	"tenant_id" text NOT NULL,
	"kind" text NOT NULL,
	"provider" text NOT NULL,
	"status" text DEFAULT 'available' NOT NULL,
	"config" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "subgroup_outcomes" (
	"id" text PRIMARY KEY NOT NULL,
	"tenant_id" text NOT NULL,
	"name" text NOT NULL,
	"growth" text DEFAULT '' NOT NULL,
	"n" integer DEFAULT 0 NOT NULL,
	"pct" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "sync_runs" (
	"id" text PRIMARY KEY NOT NULL,
	"tenant_id" text NOT NULL,
	"connection_id" text NOT NULL,
	"type" text DEFAULT 'full' NOT NULL,
	"status" text DEFAULT 'success' NOT NULL,
	"added" integer DEFAULT 0 NOT NULL,
	"updated" integer DEFAULT 0 NOT NULL,
	"errors" integer DEFAULT 0 NOT NULL,
	"finished_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "a11y_levels" (
	"id" text PRIMARY KEY NOT NULL,
	"tenant_id" text NOT NULL,
	"tier" text NOT NULL,
	"name" text NOT NULL,
	"description" text DEFAULT '' NOT NULL,
	"color" text DEFAULT '#7C3AED' NOT NULL,
	"learners_active" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "access_methods" (
	"id" text PRIMARY KEY NOT NULL,
	"tenant_id" text NOT NULL,
	"key" text NOT NULL,
	"name" text NOT NULL,
	"detail" text DEFAULT '' NOT NULL,
	"icon" text DEFAULT '♿' NOT NULL,
	"status" text DEFAULT 'available' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "compliance_certs" (
	"id" text PRIMARY KEY NOT NULL,
	"tenant_id" text NOT NULL,
	"name" text NOT NULL,
	"detail" text DEFAULT '' NOT NULL,
	"status" text DEFAULT '' NOT NULL,
	"status_kind" text DEFAULT 'onfile' NOT NULL,
	"icon" text DEFAULT '🔒' NOT NULL,
	"icon_bg" text DEFAULT '#ECFDF5' NOT NULL,
	"icon_color" text DEFAULT '#10B981' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "guardrail_events" (
	"id" text PRIMARY KEY NOT NULL,
	"tenant_id" text NOT NULL,
	"learner_id" text DEFAULT '' NOT NULL,
	"guardrail_key" text NOT NULL,
	"severity" text DEFAULT 'low' NOT NULL,
	"outcome" text DEFAULT 'allow' NOT NULL,
	"reason" text DEFAULT '' NOT NULL,
	"excerpt_redacted" text DEFAULT '' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "guardrail_reviews" (
	"id" text PRIMARY KEY NOT NULL,
	"tenant_id" text NOT NULL,
	"learner_id" text DEFAULT '' NOT NULL,
	"event_id" text DEFAULT '' NOT NULL,
	"kind" text DEFAULT 'escalation' NOT NULL,
	"status" text DEFAULT 'open' NOT NULL,
	"assigned_to" text DEFAULT '' NOT NULL,
	"notified_guardian" boolean DEFAULT false NOT NULL,
	"notified_counselor" boolean DEFAULT false NOT NULL,
	"note" text DEFAULT '' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "guardrails" (
	"id" text PRIMARY KEY NOT NULL,
	"tenant_id" text NOT NULL,
	"key" text NOT NULL,
	"name" text NOT NULL,
	"detail" text DEFAULT '' NOT NULL,
	"icon" text DEFAULT '🛡️' NOT NULL,
	"icon_bg" text DEFAULT '#F3EEFE' NOT NULL,
	"enabled" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "model_disclosures" (
	"id" text PRIMARY KEY NOT NULL,
	"tenant_id" text NOT NULL,
	"surface" text NOT NULL,
	"model_name" text NOT NULL,
	"provider" text DEFAULT '' NOT NULL,
	"purpose" text DEFAULT '' NOT NULL,
	"no_child_pii_in_training" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "activity_steps" (
	"id" text PRIMARY KEY NOT NULL,
	"tenant_id" text NOT NULL,
	"lesson_id" text NOT NULL,
	"n" integer NOT NULL,
	"type" text NOT NULL,
	"kind" text DEFAULT 'teach' NOT NULL,
	"text" text DEFAULT '' NOT NULL
);
--> statement-breakpoint
CREATE TABLE "lesson_review_checks" (
	"id" text PRIMARY KEY NOT NULL,
	"tenant_id" text NOT NULL,
	"lesson_id" text NOT NULL,
	"label" text NOT NULL,
	"ok" boolean DEFAULT false NOT NULL,
	"reviewer" text DEFAULT '' NOT NULL
);
--> statement-breakpoint
CREATE TABLE "lesson_tags" (
	"id" text PRIMARY KEY NOT NULL,
	"tenant_id" text NOT NULL,
	"lesson_id" text NOT NULL,
	"label" text NOT NULL,
	"kind" text DEFAULT 'standard' NOT NULL
);
--> statement-breakpoint
CREATE TABLE "lesson_versions" (
	"id" text PRIMARY KEY NOT NULL,
	"tenant_id" text NOT NULL,
	"lesson_id" text NOT NULL,
	"version" integer NOT NULL,
	"status" text NOT NULL,
	"snapshot" jsonb NOT NULL,
	"author_id" text DEFAULT '' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "lessons" (
	"id" text PRIMARY KEY NOT NULL,
	"tenant_id" text NOT NULL,
	"title" text NOT NULL,
	"objective" text DEFAULT '' NOT NULL,
	"tutor_id" text DEFAULT 'nova' NOT NULL,
	"subject" text DEFAULT 'math' NOT NULL,
	"standard_code" text DEFAULT '' NOT NULL,
	"surface" text DEFAULT 'number_line' NOT NULL,
	"active_levels" integer[] DEFAULT '{}' NOT NULL,
	"status" text DEFAULT 'draft' NOT NULL,
	"author_id" text DEFAULT '' NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "qti_items" (
	"id" text PRIMARY KEY NOT NULL,
	"tenant_id" text NOT NULL,
	"lesson_id" text NOT NULL,
	"identifier" text NOT NULL,
	"title" text DEFAULT '' NOT NULL,
	"interaction_type" text DEFAULT 'choice' NOT NULL,
	"qti" jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX "audit_tenant_seq_idx" ON "audit_events" USING btree ("tenant_id","seq");--> statement-breakpoint
CREATE INDEX "audit_subject_idx" ON "audit_events" USING btree ("tenant_id","subject_id");--> statement-breakpoint
CREATE INDEX "audit_action_idx" ON "audit_events" USING btree ("tenant_id","action");--> statement-breakpoint
CREATE INDEX "event_tenant_type_idx" ON "event_log" USING btree ("tenant_id","type");--> statement-breakpoint
CREATE INDEX "event_subject_idx" ON "event_log" USING btree ("tenant_id","subject_id");--> statement-breakpoint
CREATE INDEX "brain_snapshot_learner_idx" ON "brain_state_snapshots" USING btree ("tenant_id","learner_id");--> statement-breakpoint
CREATE INDEX "brain_state_learner_idx" ON "brain_states" USING btree ("tenant_id","learner_id");--> statement-breakpoint
CREATE INDEX "trace_learner_idx" ON "decision_traces" USING btree ("tenant_id","learner_id");--> statement-breakpoint
CREATE INDEX "memory_learner_idx" ON "tutor_memories" USING btree ("tenant_id","learner_id");--> statement-breakpoint
CREATE INDEX "goal_bank_domain_idx" ON "goal_bank" USING btree ("tenant_id","domain");--> statement-breakpoint
CREATE INDEX "iep_accom_profile_idx" ON "iep_accommodations" USING btree ("profile_id");--> statement-breakpoint
CREATE INDEX "iep_goal_profile_idx" ON "iep_goals" USING btree ("profile_id");--> statement-breakpoint
CREATE INDEX "iep_meeting_profile_idx" ON "iep_meetings" USING btree ("profile_id");--> statement-breakpoint
CREATE INDEX "iep_plaafp_profile_idx" ON "iep_plaafp" USING btree ("profile_id");--> statement-breakpoint
CREATE INDEX "iep_evidence_plaafp_idx" ON "iep_plaafp_evidence" USING btree ("plaafp_id");--> statement-breakpoint
CREATE INDEX "iep_profile_learner_idx" ON "iep_profiles" USING btree ("tenant_id","learner_id");--> statement-breakpoint
CREATE INDEX "iep_vote_proposal_idx" ON "iep_proposal_votes" USING btree ("proposal_id");--> statement-breakpoint
CREATE INDEX "iep_proposal_learner_idx" ON "iep_proposals" USING btree ("tenant_id","learner_id");--> statement-breakpoint
CREATE INDEX "iep_revision_profile_idx" ON "iep_revisions" USING btree ("profile_id");--> statement-breakpoint
CREATE INDEX "iep_delivery_service_idx" ON "iep_service_delivery" USING btree ("service_id");--> statement-breakpoint
CREATE INDEX "iep_service_profile_idx" ON "iep_services" USING btree ("profile_id");--> statement-breakpoint
CREATE INDEX "iep_signer_profile_idx" ON "iep_signers" USING btree ("profile_id");--> statement-breakpoint
CREATE INDEX "cbm_probe_series_idx" ON "cbm_probes" USING btree ("series_id");--> statement-breakpoint
CREATE INDEX "cbm_series_learner_idx" ON "cbm_series" USING btree ("tenant_id","learner_id");--> statement-breakpoint
CREATE INDEX "alignment_learner_idx" ON "standard_alignments" USING btree ("tenant_id","learner_id");--> statement-breakpoint
CREATE INDEX "standards_code_idx" ON "standards" USING btree ("tenant_id","framework","code");--> statement-breakpoint
CREATE INDEX "egress_tenant_idx" ON "analytics_egress" USING btree ("tenant_id","format");--> statement-breakpoint
CREATE INDEX "lti_lineitem_platform_idx" ON "lti_line_items" USING btree ("platform_id");--> statement-breakpoint
CREATE INDEX "lti_platform_tenant_idx" ON "lti_platforms" USING btree ("tenant_id");--> statement-breakpoint
CREATE INDEX "roster_conn_tenant_idx" ON "roster_connections" USING btree ("tenant_id");--> statement-breakpoint
CREATE INDEX "sso_conn_tenant_idx" ON "sso_connections" USING btree ("tenant_id");--> statement-breakpoint
CREATE INDEX "subgroup_tenant_idx" ON "subgroup_outcomes" USING btree ("tenant_id");--> statement-breakpoint
CREATE INDEX "sync_run_conn_idx" ON "sync_runs" USING btree ("connection_id");--> statement-breakpoint
CREATE INDEX "a11y_level_tenant_idx" ON "a11y_levels" USING btree ("tenant_id");--> statement-breakpoint
CREATE INDEX "access_method_tenant_idx" ON "access_methods" USING btree ("tenant_id");--> statement-breakpoint
CREATE INDEX "cert_tenant_idx" ON "compliance_certs" USING btree ("tenant_id");--> statement-breakpoint
CREATE INDEX "guardrail_event_tenant_idx" ON "guardrail_events" USING btree ("tenant_id","guardrail_key");--> statement-breakpoint
CREATE INDEX "guardrail_review_tenant_idx" ON "guardrail_reviews" USING btree ("tenant_id","status");--> statement-breakpoint
CREATE INDEX "guardrail_tenant_idx" ON "guardrails" USING btree ("tenant_id");--> statement-breakpoint
CREATE INDEX "disclosure_tenant_idx" ON "model_disclosures" USING btree ("tenant_id");--> statement-breakpoint
CREATE INDEX "step_lesson_idx" ON "activity_steps" USING btree ("lesson_id");--> statement-breakpoint
CREATE INDEX "review_check_lesson_idx" ON "lesson_review_checks" USING btree ("lesson_id");--> statement-breakpoint
CREATE INDEX "tag_lesson_idx" ON "lesson_tags" USING btree ("lesson_id");--> statement-breakpoint
CREATE INDEX "lesson_version_lesson_idx" ON "lesson_versions" USING btree ("lesson_id");--> statement-breakpoint
CREATE INDEX "lesson_tenant_idx" ON "lessons" USING btree ("tenant_id","status");--> statement-breakpoint
CREATE INDEX "qti_lesson_idx" ON "qti_items" USING btree ("lesson_id");