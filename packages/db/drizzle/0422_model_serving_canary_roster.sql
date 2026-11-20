-- R20 — durable cross-replica cumulative student admission & withdrawal ledger
-- for model-serving-svc canary trials. Owner: model-serving-svc (canary_roster_store.py).
--
-- Every live student exposed to a candidate deployment receives ONE durable row
-- keyed by (model_id, candidate_deployment_id, student_boundary).
--   * state = 'active'    : admitted live student (sticky across retries/devices/restarts)
--   * state = 'withdrawn' : withdrawn live student (permanently routed to baseline;
--                           row is retained so cumulative exposed count never drops)
--   * state = 'synthetic' : synthetic preflight account (excluded from live cap)
CREATE TABLE IF NOT EXISTS "model_serving_canary_roster" (
  "model_id" text NOT NULL,
  "candidate_deployment_id" text NOT NULL,
  "candidate_artifact_digest" text NOT NULL,
  "tenant_boundary" text NOT NULL,
  "student_boundary" text NOT NULL,
  "state" text NOT NULL CHECK ("state" IN ('active', 'withdrawn', 'synthetic')),
  "admitted_at" timestamptz DEFAULT now() NOT NULL,
  "withdrawn_at" timestamptz,
  CONSTRAINT "model_serving_canary_roster_pk" PRIMARY KEY ("model_id", "candidate_deployment_id", "student_boundary")
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "model_serving_canary_roster_scope_state_idx" ON "model_serving_canary_roster" ("model_id", "candidate_deployment_id", "state");
