-- 0242_planning_assistant — AIVO Planning Assistant (WS4).
--
-- Storage for the adult planning-assistant platform
-- (packages/db/src/schema/planning-assistant.ts): two strictly separated
-- workflows (teacher_syllabus / parent_holiday_learning) share one session
-- model.
--
--   planning_assistant_sessions   one row per assistant session: scope pins
--                                 (tenant/actor/learner/classroom/curriculum/
--                                 holiday-plan), status, budgets, serving mode
--   planning_assistant_turns      user-visible messages + validated structured
--                                 actions ONLY — there is deliberately no
--                                 column for model reasoning
--   planning_assistant_tool_runs  server-side tool executions: redacted
--                                 input/output + digests, idempotent
--   planning_assistant_proposals  typed draft proposals with diff + validation
--                                 (DRAFT → ACCEPTED/REJECTED → APPLIED/
--                                 SUPERSEDED)
--   planning_assistant_approvals  apply/reject decisions with proposal hash
--
-- Idempotency: (session, seq) unique; client_event_id unique per session;
-- tool idempotency_key unique per session. Tenant indexes support isolation
-- sweeps and retention jobs.

CREATE TABLE IF NOT EXISTS "planning_assistant_sessions" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "tenant_id" uuid REFERENCES "tenants"("id"),
  "actor_user_id" uuid NOT NULL REFERENCES "users"("id"),
  "actor_role" varchar(32) NOT NULL,
  "workflow" varchar(32) NOT NULL,
  "learner_id" uuid REFERENCES "learners"("id") ON DELETE CASCADE,
  "classroom_id" uuid,
  "curriculum_request_id" uuid,
  "curriculum_document_id" uuid,
  "curriculum_version_id" uuid,
  "holiday_plan_id" uuid,
  "status" varchar(24) NOT NULL DEFAULT 'CREATED',
  "current_step" varchar(48),
  "locale" varchar(16),
  "context_snapshot" jsonb DEFAULT '{}'::jsonb,
  "visible_history_digest" text DEFAULT '',
  "session_version" integer NOT NULL DEFAULT 1,
  "token_limit" integer NOT NULL DEFAULT 16000,
  "prompt_tokens_used" integer NOT NULL DEFAULT 0,
  "completion_tokens_used" integer NOT NULL DEFAULT 0,
  "model_policy_version" varchar(64),
  "last_model_serving_mode" varchar(32),
  "last_error_code" varchar(64),
  "expires_at" timestamp with time zone,
  "created_at" timestamp with time zone NOT NULL DEFAULT now(),
  "updated_at" timestamp with time zone NOT NULL DEFAULT now(),
  "closed_at" timestamp with time zone,
  CONSTRAINT "planning_assistant_sessions_workflow_check" CHECK (
    "workflow" IN ('teacher_syllabus', 'parent_holiday_learning')
  ),
  CONSTRAINT "planning_assistant_sessions_status_check" CHECK (
    "status" IN ('CREATED','COLLECTING_CONTEXT','PROCESSING_SOURCE','NEEDS_INPUT',
                 'TOOL_RUNNING','PROPOSAL_READY','VALIDATING','READY_FOR_REVIEW',
                 'READY_FOR_APPROVAL','APPLIED','ACTIVE','PAUSED','COMPLETED',
                 'FAILED','EXPIRED','CANCELLED')
  )
);
--> statement-breakpoint

CREATE INDEX IF NOT EXISTS "planning_assistant_sessions_tenant_idx"
  ON "planning_assistant_sessions" ("tenant_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "planning_assistant_sessions_actor_idx"
  ON "planning_assistant_sessions" ("actor_user_id", "workflow", "status");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "planning_assistant_sessions_learner_idx"
  ON "planning_assistant_sessions" ("learner_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "planning_assistant_sessions_expires_idx"
  ON "planning_assistant_sessions" ("expires_at");
--> statement-breakpoint

CREATE TABLE IF NOT EXISTS "planning_assistant_turns" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "session_id" uuid NOT NULL REFERENCES "planning_assistant_sessions"("id") ON DELETE CASCADE,
  "seq" integer NOT NULL,
  "actor_type" varchar(16) NOT NULL,
  "visible_content" text,
  "structured_action" jsonb,
  "state_before" varchar(24),
  "state_after" varchar(24),
  "client_event_id" varchar(80),
  "idempotency_key" varchar(160),
  "created_at" timestamp with time zone NOT NULL DEFAULT now(),
  CONSTRAINT "planning_assistant_turns_actor_check" CHECK (
    "actor_type" IN ('user', 'assistant', 'system')
  )
);
--> statement-breakpoint

CREATE UNIQUE INDEX IF NOT EXISTS "planning_assistant_turns_seq_uq"
  ON "planning_assistant_turns" ("session_id", "seq");
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "planning_assistant_turns_client_event_uq"
  ON "planning_assistant_turns" ("session_id", "client_event_id")
  WHERE "client_event_id" IS NOT NULL;
--> statement-breakpoint

CREATE TABLE IF NOT EXISTS "planning_assistant_tool_runs" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "session_id" uuid NOT NULL REFERENCES "planning_assistant_sessions"("id") ON DELETE CASCADE,
  "turn_id" uuid REFERENCES "planning_assistant_turns"("id") ON DELETE SET NULL,
  "tool_name" varchar(64) NOT NULL,
  "tool_class" varchar(24) NOT NULL,
  "input_digest" varchar(64) NOT NULL,
  "redacted_input" jsonb DEFAULT '{}'::jsonb,
  "output_digest" varchar(64),
  "redacted_output" jsonb,
  "status" varchar(16) NOT NULL DEFAULT 'running',
  "idempotency_key" varchar(160),
  "started_at" timestamp with time zone NOT NULL DEFAULT now(),
  "completed_at" timestamp with time zone,
  "error_code" varchar(64),
  "retry_count" integer NOT NULL DEFAULT 0,
  CONSTRAINT "planning_assistant_tool_runs_class_check" CHECK (
    "tool_class" IN ('read', 'draft_write', 'approval_required')
  ),
  CONSTRAINT "planning_assistant_tool_runs_status_check" CHECK (
    "status" IN ('running', 'succeeded', 'failed', 'replayed')
  )
);
--> statement-breakpoint

CREATE INDEX IF NOT EXISTS "planning_assistant_tool_runs_session_idx"
  ON "planning_assistant_tool_runs" ("session_id", "started_at");
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "planning_assistant_tool_runs_idem_uq"
  ON "planning_assistant_tool_runs" ("session_id", "idempotency_key")
  WHERE "idempotency_key" IS NOT NULL;
--> statement-breakpoint

CREATE TABLE IF NOT EXISTS "planning_assistant_proposals" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "session_id" uuid NOT NULL REFERENCES "planning_assistant_sessions"("id") ON DELETE CASCADE,
  "proposal_type" varchar(48) NOT NULL,
  "target_resource_type" varchar(48) NOT NULL,
  "target_resource_id" uuid,
  "target_resource_version" integer,
  "payload" jsonb NOT NULL DEFAULT '{}'::jsonb,
  "diff" jsonb,
  "validation" jsonb,
  "status" varchar(16) NOT NULL DEFAULT 'DRAFT',
  "created_at" timestamp with time zone NOT NULL DEFAULT now(),
  "updated_at" timestamp with time zone NOT NULL DEFAULT now(),
  "applied_at" timestamp with time zone,
  "applied_by" uuid,
  CONSTRAINT "planning_assistant_proposals_status_check" CHECK (
    "status" IN ('DRAFT', 'ACCEPTED', 'REJECTED', 'APPLIED', 'SUPERSEDED')
  )
);
--> statement-breakpoint

CREATE INDEX IF NOT EXISTS "planning_assistant_proposals_session_idx"
  ON "planning_assistant_proposals" ("session_id", "status");
--> statement-breakpoint

CREATE TABLE IF NOT EXISTS "planning_assistant_approvals" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "session_id" uuid NOT NULL REFERENCES "planning_assistant_sessions"("id") ON DELETE CASCADE,
  "proposal_id" uuid NOT NULL REFERENCES "planning_assistant_proposals"("id") ON DELETE CASCADE,
  "action_type" varchar(48) NOT NULL,
  "actor_id" uuid NOT NULL,
  "actor_role" varchar(32) NOT NULL,
  "decision" varchar(16) NOT NULL,
  "decision_note" text,
  "proposal_hash" varchar(64) NOT NULL,
  "created_at" timestamp with time zone NOT NULL DEFAULT now(),
  CONSTRAINT "planning_assistant_approvals_decision_check" CHECK (
    "decision" IN ('applied', 'rejected')
  )
);
--> statement-breakpoint

CREATE INDEX IF NOT EXISTS "planning_assistant_approvals_proposal_idx"
  ON "planning_assistant_approvals" ("proposal_id");
