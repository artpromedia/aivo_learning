-- D01 bounded entry check (design handoff §15/§16, Closure Pack D01):
-- the session row (one open per learner+domain, enforced by the partial
-- unique index), the append-only attempt ledger (idempotent by
-- session_id+attempt_key so a replay never double-counts), and the durable
-- per-construct evidence written once at completion — provisional or
-- not_assessed, never measured.

CREATE TABLE IF NOT EXISTS "entry_check_sessions" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "tenant_id" uuid NOT NULL,
  "learner_id" uuid NOT NULL,
  "domain" text NOT NULL,
  "policy_version" text NOT NULL,
  "constructs" text[] NOT NULL,
  "status" text NOT NULL DEFAULT 'offered',
  "task_set" text,
  "access_barriers" text[] NOT NULL DEFAULT ARRAY[]::text[],
  "calibrated_latency_ms" integer,
  "bound" integer NOT NULL,
  "position" integer NOT NULL DEFAULT 0,
  "created_by_user_id" uuid NOT NULL,
  "created_at" timestamptz NOT NULL DEFAULT now(),
  "updated_at" timestamptz NOT NULL DEFAULT now(),
  "completed_at" timestamptz,
  CONSTRAINT "entry_check_sessions_status_chk" CHECK ("status" IN ('offered','access_setup','active','paused','skipped','completed','unavailable')),
  CONSTRAINT "entry_check_sessions_task_set_chk" CHECK ("task_set" IS NULL OR "task_set" IN ('auditory','visual'))
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "entry_check_sessions_learner_idx" ON "entry_check_sessions" ("learner_id", "domain");
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "uq_entry_check_sessions_open" ON "entry_check_sessions" ("tenant_id", "learner_id", "domain") WHERE "status" IN ('offered','access_setup','active','paused');
--> statement-breakpoint

CREATE TABLE IF NOT EXISTS "entry_check_attempts" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "session_id" uuid NOT NULL REFERENCES "entry_check_sessions"("id"),
  "attempt_key" text NOT NULL,
  "opportunity_index" integer NOT NULL,
  "construct_id" text NOT NULL,
  "task_id" text NOT NULL,
  "modality" text NOT NULL,
  "result" text NOT NULL,
  "score_correct" boolean,
  "device_latency_ms" integer,
  "retry_index" integer NOT NULL DEFAULT 0,
  "created_at" timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT "entry_check_attempts_result_chk" CHECK ("result" IN ('valid','inconclusive','access_barrier'))
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "uq_entry_check_attempt_key" ON "entry_check_attempts" ("session_id", "attempt_key");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "entry_check_attempts_session_idx" ON "entry_check_attempts" ("session_id");
--> statement-breakpoint

CREATE TABLE IF NOT EXISTS "entry_check_evidence" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "session_id" uuid NOT NULL REFERENCES "entry_check_sessions"("id"),
  "tenant_id" uuid NOT NULL,
  "learner_id" uuid NOT NULL,
  "domain" text NOT NULL,
  "construct_id" text NOT NULL,
  "evidence_class" text NOT NULL,
  "valid_count" integer NOT NULL,
  "correct_count" integer NOT NULL,
  "policy_version" text NOT NULL,
  "created_at" timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT "entry_check_evidence_class_chk" CHECK ("evidence_class" IN ('provisional','not_assessed'))
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "uq_entry_check_evidence_session_construct" ON "entry_check_evidence" ("session_id", "construct_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "entry_check_evidence_learner_idx" ON "entry_check_evidence" ("learner_id", "domain");
