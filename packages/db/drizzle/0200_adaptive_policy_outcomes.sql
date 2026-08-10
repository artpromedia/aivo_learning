-- Workstream A7 (adaptive intelligence engine) — the closed loop.
--
-- adaptive_policy_outcomes: one row per measured consequence of a
-- next-best-action decision. Links the APPLIED decision
-- (adaptive_next_action_decisions) to what the learner's session actually
-- produced: outcome kind, evidence-derived reward signals (closed
-- REWARD_SIGNAL_KINDS vocabulary — banned proxies are unrepresentable), and
-- the policy identity that made the selection. Before this, nothing joined a
-- decision to its effect, so "did the policy's choice help" was unanswerable.
CREATE TABLE IF NOT EXISTS "adaptive_policy_outcomes" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "tenant_id" uuid NOT NULL,
  "learner_id" uuid NOT NULL,
  "lesson_session_id" uuid NOT NULL,
  "decision_id" uuid,
  "observed_at" timestamp DEFAULT now() NOT NULL,
  "outcome_kind" text NOT NULL,
  "reward_signals" jsonb DEFAULT '[]'::jsonb NOT NULL,
  "evidence" jsonb DEFAULT '{}'::jsonb NOT NULL,
  "policy_version" text NOT NULL,
  "created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "adaptive_policy_outcomes_learner_idx" ON "adaptive_policy_outcomes" ("learner_id","observed_at");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "adaptive_policy_outcomes_decision_idx" ON "adaptive_policy_outcomes" ("decision_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "adaptive_policy_outcomes_session_idx" ON "adaptive_policy_outcomes" ("lesson_session_id");
