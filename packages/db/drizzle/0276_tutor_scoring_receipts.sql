-- F13 — tutor_scoring_receipts: immutable server-side scoring verdicts.
--
-- tutor-svc's POST /api/tutor/surface-submit already scores every surface
-- response server-side (@aivo/scoring) but persisted nothing, which forced
-- the outcome route to trust client-asserted correctness. This table records
-- one row per deterministic verdict at scoring time; the outcome route
-- (POST /api/tutor/agent/session/:sessionId/outcome) then accepts only
-- references to these rows (or lesson_shell_events answer rows) and derives
-- correctness server-side. `response_digest` is sha256 over the scored
-- response body so a verdict can never be re-bound to a different answer.

CREATE TABLE IF NOT EXISTS "tutor_scoring_receipts" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "tenant_id" uuid NOT NULL REFERENCES "tenants"("id"),
  "learner_id" uuid NOT NULL REFERENCES "learners"("id"),
  "session_id" uuid REFERENCES "tutor_sessions"("id"),
  "tutor_key" varchar(32),
  "surface_id" text NOT NULL,
  "segment_id" varchar(64),
  -- exact | rubric | process | hybrid
  "scoring_mode" varchar(16),
  "correct" boolean NOT NULL,
  "score" real,
  -- sha256 hex over the scored response body
  "response_digest" varchar(64) NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);

CREATE INDEX IF NOT EXISTS "tutor_scoring_receipts_session_idx"
  ON "tutor_scoring_receipts" ("session_id");
CREATE INDEX IF NOT EXISTS "tutor_scoring_receipts_learner_idx"
  ON "tutor_scoring_receipts" ("learner_id", "created_at");
