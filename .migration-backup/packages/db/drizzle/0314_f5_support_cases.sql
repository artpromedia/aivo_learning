-- F5 — learning support cases (human resolution of persistent difficulties).
-- Owner: recommendation-svc. Additive; links to main_brain_findings /
-- profile_recommendations_v2 / notification_tasks by id only.
-- Contract: docs/product-success/feature-contracts.md#f5

CREATE TABLE IF NOT EXISTS "learning_support_cases" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "tenant_id" uuid NOT NULL,
  "school_id" uuid,
  "learner_id" uuid NOT NULL,
  -- access_failure | instructional_plateau | repeated_uncertainty | unresolved_conflict | nonclinical_support_need
  "category" varchar(40) NOT NULL,
  "dedup_key" text NOT NULL,
  -- open | assigned | acknowledged | in_progress | awaiting_outcome | escalated | reviewer_unavailable | resolved | closed
  "status" varchar(24) DEFAULT 'open' NOT NULL,
  -- routine | elevated | urgent
  "urgency" varchar(16) DEFAULT 'routine' NOT NULL,
  "safeguarding_ref" text,
  "subject_key" text,
  "skill_id" text,
  "evidence_refs" jsonb DEFAULT '{}'::jsonb NOT NULL,
  "signal_count" integer DEFAULT 1 NOT NULL,
  "last_signal_at" timestamp DEFAULT now() NOT NULL,
  "owner_user_id" varchar(128),
  "owner_role" varchar(40),
  "assigned_at" timestamp,
  "acknowledged_at" timestamp,
  "next_action" text,
  "next_action_due_at" timestamp,
  "review_deadline_at" timestamp,
  "escalation_route" jsonb DEFAULT '[]'::jsonb NOT NULL,
  "escalation_level" integer DEFAULT 0 NOT NULL,
  "closure_criteria" jsonb DEFAULT '{}'::jsonb NOT NULL,
  "safe_policy_applied" jsonb,
  "resolved_at" timestamp,
  "closed_at" timestamp,
  "closed_by" varchar(128),
  "closure_reason" text,
  "reopen_count" integer DEFAULT 0 NOT NULL,
  "version" integer DEFAULT 1 NOT NULL,
  "created_at" timestamp DEFAULT now() NOT NULL,
  "updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "uq_lsc_open_dedup" ON "learning_support_cases" ("learner_id", "dedup_key") WHERE "status" <> 'closed';
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_lsc_tenant_status" ON "learning_support_cases" ("tenant_id", "status", "review_deadline_at");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_lsc_owner" ON "learning_support_cases" ("owner_user_id", "status");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_lsc_learner" ON "learning_support_cases" ("learner_id", "created_at");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "learning_support_case_events" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "case_id" uuid NOT NULL REFERENCES "learning_support_cases"("id") ON DELETE CASCADE,
  "kind" varchar(32) NOT NULL,
  "actor_id" varchar(128) NOT NULL,
  "actor_role" varchar(40) NOT NULL,
  "detail" jsonb DEFAULT '{}'::jsonb NOT NULL,
  "event_key" text,
  "created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_lsce_case" ON "learning_support_case_events" ("case_id", "created_at");
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "uq_lsce_event_key" ON "learning_support_case_events" ("event_key") WHERE "event_key" IS NOT NULL;
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "learning_support_case_actions" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "case_id" uuid NOT NULL REFERENCES "learning_support_cases"("id") ON DELETE CASCADE,
  -- recommendation_applied | accommodation_requested | instructional_adjustment | human_session | access_fix | referral_nonclinical
  "kind" varchar(40) NOT NULL,
  "receipt" jsonb NOT NULL,
  "applied_by" varchar(128) NOT NULL,
  "applied_by_role" varchar(40) NOT NULL,
  "applied_at" timestamp NOT NULL,
  "outcome_check_due_at" timestamp NOT NULL,
  "outcome" jsonb,
  "outcome_recorded_at" timestamp,
  "created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_lsca_case" ON "learning_support_case_actions" ("case_id", "applied_at");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "support_reviewer_availability" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "tenant_id" uuid NOT NULL,
  "user_id" varchar(128) NOT NULL,
  -- available | on_leave
  "status" varchar(16) DEFAULT 'available' NOT NULL,
  "from_at" timestamp,
  "until_at" timestamp,
  "backup_user_id" varchar(128),
  "note" text,
  "updated_by" varchar(128) NOT NULL,
  "created_at" timestamp DEFAULT now() NOT NULL,
  "updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "uq_sra_tenant_user" ON "support_reviewer_availability" ("tenant_id", "user_id");
