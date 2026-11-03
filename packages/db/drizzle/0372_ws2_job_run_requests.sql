-- Addendum C6 (WS2) — explicit lifecycle for operator-requested job runs.
--
-- "Run now" on the Background Jobs page used to leave no record beyond an
-- audit row written after the fact, so the console could only say a run was
-- "requested". admin-svc now writes one row per request BEFORE dispatching and
-- moves it through:
--   requested → running → succeeded | failed | cancelled | unknown
-- (see packages/db/src/schema/jobs.ts for each state's meaning). A row left in
-- `running` means admin-svc stopped before it saw the owning service's answer.
CREATE TABLE IF NOT EXISTS "job_run_requests" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "job_name" varchar(100) NOT NULL,
  "service" varchar(64) NOT NULL,
  "state" varchar(16) DEFAULT 'requested' NOT NULL,
  "job_outcome" varchar(16),
  "reason" text,
  "error" text,
  "requested_by" varchar(128) NOT NULL,
  "requested_by_role" varchar(50) NOT NULL,
  "requested_at" timestamp with time zone DEFAULT now() NOT NULL,
  "started_at" timestamp with time zone,
  "finished_at" timestamp with time zone,
  CONSTRAINT "job_run_requests_state_check"
    CHECK ("state" IN ('requested', 'running', 'succeeded', 'failed', 'cancelled', 'unknown'))
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_job_run_requests_job_requested"
  ON "job_run_requests" ("job_name", "requested_at");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_job_run_requests_requested"
  ON "job_run_requests" ("requested_at");
