-- Workstream A9 (GL-A9-1) — provider/routing decision receipts.
--
-- Until now the gateway's routing decision (which models were skipped by the
-- safety breaker, which failed, which finally served) and the binding
-- between a generated output and (model, prompt template, deployment) lived
-- only in transient log lines. One row per served completion:
--   * route         — the attempted chain in order with per-model outcomes
--                     (skipped_breaker / error / served), so "why did THIS
--                     model answer" is reconstructable;
--   * prompt_sha256 — hash of the system-prompt template actually sent
--                     (the versioned artifact; user content is never stored,
--                     hashed or otherwise);
--   * response_sha256 — hash of the generated output, binding the receipt to
--                     the exact content served;
--   * gates         — appended by the route layer after the quality gate
--                     runs (gate name + verdict, no content);
--   * deployment    — AIVO_DEPLOYMENT_ID (image/release identifier) when set.
-- ai-svc keeps serving when the database is unreachable: the receipt then
-- exists as the structured log line only, flagged durable=false there.
CREATE TABLE IF NOT EXISTS "ai_routing_receipts" (
  "receipt_id" uuid PRIMARY KEY,
  "occurred_at" timestamp DEFAULT now() NOT NULL,
  "tenant_id" varchar(255),
  "requested_model" text,
  "served_model" text NOT NULL,
  "route" jsonb NOT NULL,
  "prompt_sha256" varchar(64) NOT NULL,
  "prompt_version" text,
  "response_sha256" varchar(64) NOT NULL,
  "prompt_tokens" integer DEFAULT 0 NOT NULL,
  "completion_tokens" integer DEFAULT 0 NOT NULL,
  "cost_cents" integer DEFAULT 0 NOT NULL,
  "cache_hit" boolean DEFAULT false NOT NULL,
  "gates" jsonb,
  "deployment" text
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "ai_routing_receipts_tenant_day_idx"
  ON "ai_routing_receipts" ("tenant_id", "occurred_at");
