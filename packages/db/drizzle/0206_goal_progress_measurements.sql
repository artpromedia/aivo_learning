-- Workstream A6 (GL-A6-2) — structured goal-progress measurements.
--
-- Speech/SEL/EF/life/PE progress lived only in free-text varchars
-- (therapy_goals.current_progress, therapy_sessions.progress_updates jsonb)
-- — no machine-readable producer for the LearnerGoalProgressState contract
-- could exist without guessing at prose. This table is the structured
-- capture: one append-only row per recorded measurement, in the contract's
-- CLOSED measure vocabulary (compliance proxies — eye contact, stillness,
-- masking, reduced AAC use — are unrepresentable by construction), with
-- supported vs independent evidence kept separate exactly like academic
-- evidence, and an explicit improvement direction so "lower latency is
-- better" never has to be inferred.
-- Legacy free-text goals are NOT parsed into this table: unparsed prose
-- stays honestly absent from machine state.
CREATE TABLE IF NOT EXISTS "goal_progress_measurements" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "tenant_id" uuid NOT NULL,
  "learner_id" uuid NOT NULL,
  "goal_id" uuid NOT NULL REFERENCES "therapy_goals"("id") ON DELETE CASCADE,
  "domain" varchar(40) NOT NULL,
  "measure_kind" varchar(40) NOT NULL,
  "value" double precision NOT NULL,
  "unit" varchar(40) NOT NULL,
  "direction" varchar(10) NOT NULL,
  "evidence_channel" varchar(12) NOT NULL,
  "is_baseline" boolean DEFAULT false NOT NULL,
  "is_target" boolean DEFAULT false NOT NULL,
  "recorded_by" uuid,
  "occurred_at" timestamp DEFAULT now() NOT NULL,
  "created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "goal_progress_measurements_goal_idx"
  ON "goal_progress_measurements" ("goal_id", "occurred_at");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "goal_progress_measurements_learner_idx"
  ON "goal_progress_measurements" ("learner_id");
