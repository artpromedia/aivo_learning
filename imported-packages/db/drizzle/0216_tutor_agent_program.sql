-- All-Tutors Agentic Program — per-tutor operational controls, turn-envelope
-- binding on decision traces, and the tutor-agent outcome loop.
--
-- 1. tutor_agent_controls: one row per canonical tutor. `paused` is the
--    operator's soft stop (resumable, reason required); `kill_switch` is the
--    hard per-tutor withdrawal. Both are consulted on every agent-session
--    open — the global agentic gate is not a substitute for per-tutor
--    control, nor vice versa. Absent row = not paused, not killed.
--
-- 2. tutor_decision_traces gains the exact version/serving bindings the
--    TutorAgentTurnEnvelope contract requires, so a persisted decision can
--    always answer "which profile, policy, prompt, and model decided this,
--    and who actually served it". Nullable for pre-program rows; new writes
--    always populate them.
--
-- 3. tutor_agent_outcomes: the measured result linked back to a decision
--    trace — evidence channel, mastery/goal movement (only when the scoring
--    authority produced it), completion, fallback, latency/cost, human
--    flags. Outcomes NEVER trigger a weight update; they feed the offline
--    dataset pipeline after de-identification and governance approval.
CREATE TABLE IF NOT EXISTS "tutor_agent_controls" (
  "tutor_key" varchar(32) PRIMARY KEY NOT NULL,
  "paused" boolean DEFAULT false NOT NULL,
  "kill_switch" boolean DEFAULT false NOT NULL,
  "reason" text DEFAULT '' NOT NULL,
  "updated_by" varchar(128) DEFAULT '' NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "tutor_decision_traces" ADD COLUMN IF NOT EXISTS "profile_version" varchar(32);
--> statement-breakpoint
ALTER TABLE "tutor_decision_traces" ADD COLUMN IF NOT EXISTS "policy_version" varchar(64);
--> statement-breakpoint
ALTER TABLE "tutor_decision_traces" ADD COLUMN IF NOT EXISTS "prompt_version" varchar(64);
--> statement-breakpoint
ALTER TABLE "tutor_decision_traces" ADD COLUMN IF NOT EXISTS "model_id" varchar(128);
--> statement-breakpoint
ALTER TABLE "tutor_decision_traces" ADD COLUMN IF NOT EXISTS "serving_mode" varchar(32);
--> statement-breakpoint
ALTER TABLE "tutor_decision_traces" ADD COLUMN IF NOT EXISTS "fallback_reason" varchar(160);
--> statement-breakpoint
ALTER TABLE "tutor_decision_traces" ADD COLUMN IF NOT EXISTS "deployment_id" varchar(128);
--> statement-breakpoint
ALTER TABLE "tutor_decision_traces" ADD COLUMN IF NOT EXISTS "artifact_digest" varchar(80);
--> statement-breakpoint
ALTER TABLE "tutor_decision_traces" ADD COLUMN IF NOT EXISTS "correlation_id" varchar(128);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "tutor_decision_traces_serving_idx"
  ON "tutor_decision_traces" ("tutor_key", "serving_mode");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "tutor_agent_outcomes" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "tenant_id" uuid NOT NULL,
  "learner_id" uuid NOT NULL,
  "session_id" uuid NOT NULL,
  "trace_id" uuid,
  "tutor_key" varchar(32) NOT NULL,
  "profile_version" varchar(32),
  "outcome_kind" varchar(32) NOT NULL,
  "evidence_channel" varchar(16) DEFAULT 'independent' NOT NULL,
  "evidence_ids" jsonb DEFAULT '[]'::jsonb NOT NULL,
  "mastery_movement" jsonb,
  "goal_progress_movement" jsonb,
  "session_completed" boolean,
  "fallback_reason" varchar(160),
  "latency_ms" integer,
  "cost_usd" numeric(10, 6),
  "human_flag" jsonb,
  "recommendation_resolution" varchar(16),
  "observed_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "tutor_agent_outcomes_session_idx"
  ON "tutor_agent_outcomes" ("session_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "tutor_agent_outcomes_tutor_idx"
  ON "tutor_agent_outcomes" ("tutor_key", "observed_at");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "tutor_agent_outcomes_learner_idx"
  ON "tutor_agent_outcomes" ("learner_id", "observed_at");
