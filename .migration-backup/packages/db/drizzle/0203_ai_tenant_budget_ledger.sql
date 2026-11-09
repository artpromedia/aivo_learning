-- Workstream A9 (GL-A9-2) — fleet-wide LLM budget ledger.
--
-- ai-svc's per-tenant daily spend cap was enforced by an in-process counter,
-- i.e. per replica: N replicas quietly multiplied every tenant's effective
-- cap by N. This table is the shared ledger: one row per (UTC day, tenant),
-- spend recorded by atomic upsert-increment whose RETURNING value decides
-- warn/cap crossings — the same reservation pattern as the explainer quota
-- ledger (0199). The in-process counter remains as a local fast-fail floor
-- when the database is unreachable (enforcement degrades loudly, never
-- silently widens).
CREATE TABLE IF NOT EXISTS "ai_tenant_budget_ledger" (
  "day" date NOT NULL,
  "tenant_id" varchar(255) NOT NULL,
  "spend_cents" bigint DEFAULT 0 NOT NULL,
  "completion_count" integer DEFAULT 0 NOT NULL,
  "blocked_count" integer DEFAULT 0 NOT NULL,
  "warned" boolean DEFAULT false NOT NULL,
  "updated_at" timestamp DEFAULT now() NOT NULL,
  CONSTRAINT "ai_tenant_budget_ledger_pk" PRIMARY KEY ("day", "tenant_id")
);
