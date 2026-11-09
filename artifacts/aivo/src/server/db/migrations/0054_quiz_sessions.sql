-- Aivo redesign (D10): the web-local quiz attempt ledger. One row per
-- (tenant, learner, quiz) holding the IN-FLIGHT attempt: the answers typed so
-- far and the questions the learner flagged to come back to, so "finish later"
-- and "come back to this one" survive a reload. Grading is NOT here:
-- submission stays a one-shot family-svc write and this row carries no score.
-- A missing row means no attempt was started; rows are never fabricated on read.
CREATE TABLE IF NOT EXISTS "web_quiz_sessions" (
  "id" text PRIMARY KEY NOT NULL,
  "tenant_id" text NOT NULL,
  "learner_id" text NOT NULL,
  "quiz_id" text NOT NULL,
  "answers" jsonb DEFAULT '{}'::jsonb NOT NULL,
  "flagged_question_ids" jsonb DEFAULT '[]'::jsonb NOT NULL,
  "status" text DEFAULT 'in_progress' NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "web_quiz_sessions_key_idx" ON "web_quiz_sessions" USING btree ("tenant_id","learner_id","quiz_id");
