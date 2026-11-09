-- Workstream A5 (adaptive intelligence engine) — access barriers are data,
-- never answers.
--
-- access_barrier_events: append-only record that a serving/interaction was
-- confounded by a barrier to access (shared invariant 4). Deliberately has
-- NO score/outcome columns; rows are never ability-estimation features.
-- Wire shape: AccessBarrierEvent in @aivo/aivo-intelligence-contracts.
CREATE TABLE IF NOT EXISTS "access_barrier_events" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "tenant_id" varchar(128) NOT NULL,
  "learner_id" varchar(128) NOT NULL,
  "session_id" varchar(128),
  "source_context" varchar(40) NOT NULL,
  "barrier_kind" varchar(40) NOT NULL,
  "response_mode" varchar(32),
  "excluded_evidence_ids" jsonb DEFAULT '[]'::jsonb NOT NULL,
  "note" text,
  "occurred_at" timestamp NOT NULL,
  "created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "access_barrier_events_learner_idx" ON "access_barrier_events" ("learner_id","occurred_at");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "access_barrier_events_session_idx" ON "access_barrier_events" ("session_id");
