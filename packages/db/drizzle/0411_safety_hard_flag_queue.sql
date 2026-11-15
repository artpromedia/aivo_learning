-- X13: the durable Speech Buddy hard-flag queue moves from the pod file
-- system into Postgres.
--
-- comms-svc's POST /api/comms/internal/speech-buddy-safety used to write a
-- hard flag (self-harm, abuse disclosure) that could not page the on-call
-- safety moderator to `${SAFETY_QUEUE_DIR:-.data/safety-queue}/<id>.json`.
-- Deployed pods run with readOnlyRootFilesystem and nothing set
-- SAFETY_QUEUE_DIR, so that write failed on every pod; where it did land it
-- died with the pod, and nothing in the repository ever read the directory.
-- This table is the queue now: one row per flag whose moderator page has
-- not been made. comms-svc's `comms.safety-queue-resend` job
-- (src/lib/safety-hard-flag.ts) re-sends unsent rows to the configured
-- moderator and raises an ops alert while any row stays unsent past the
-- bound.
--
-- Columns carry the same minimised payload the file did: no transcript, no
-- guardian or moderator address, the learner only as ai-svc's one-way hash.
-- ai-svc writes rows here too (source 'ai-svc', reason 'comms_unreachable')
-- when it cannot reach comms-svc at all; its own pod-local fallback is the
-- last resort after that. correlation_id is unique so a caller's retry of
-- the same flag (ai-svc re-sends a flag whose earlier answer was not 2xx)
-- tracks one row, never two pages. No tenant column: the route receives no tenant (its audit row
-- is filed with tenant NULL), so the table carries no row-level security;
-- app_runtime reaches it through 0106's default privileges.
--
-- Additive: one new table and one partial index, no rewrite, no backfill.
CREATE TABLE IF NOT EXISTS "safety_hard_flag_queue" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "correlation_id" text NOT NULL,
  "category" text NOT NULL,
  "severity" text,
  "age_band" text,
  "learner_id_hash" text,
  "raised_at" text,
  "reason" text NOT NULL,
  "source" text DEFAULT 'comms-svc' NOT NULL,
  "queued_at" timestamp with time zone DEFAULT now() NOT NULL,
  "attempts" integer DEFAULT 0 NOT NULL,
  "last_attempt_at" timestamp with time zone,
  "next_attempt_at" timestamp with time zone DEFAULT now() NOT NULL,
  "last_error" text,
  "sent_at" timestamp with time zone,
  "sent_message_id" text,
  "ops_alerted_at" timestamp with time zone,
  CONSTRAINT "safety_hard_flag_queue_correlation_id_unique" UNIQUE ("correlation_id")
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "safety_hard_flag_queue_unsent_idx"
  ON "safety_hard_flag_queue" ("next_attempt_at")
  WHERE "sent_at" IS NULL;
