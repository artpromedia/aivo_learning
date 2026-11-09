-- Workstream A2 (adaptive intelligence engine) — explainer quota ledger and
-- serve-decision receipts.
--
--  * lesson_explainer_daily_quota: atomic per-(day, tenant) reservation
--    ledger for session_unique composition. Replaces the global read-then-act
--    count(*) race: a slot is RESERVED by an upsert-increment whose RETURNING
--    value decides the grant, and a degraded request releases its slot.
--  * lesson_explainer_serve_receipts: one durable receipt per serve decision
--    for feature-enabled tenants — which strategy was chosen, whether the
--    cache hit, and the outcome the learner actually got. The metric line
--    was the only record before; receipts make "why did this session get a
--    shared cell" answerable after the fact.
CREATE TABLE IF NOT EXISTS "lesson_explainer_daily_quota" (
  "day" date NOT NULL,
  "tenant_id" varchar(128) NOT NULL,
  "used" integer DEFAULT 0 NOT NULL,
  CONSTRAINT "lesson_explainer_daily_quota_pk" PRIMARY KEY ("day", "tenant_id")
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "lesson_explainer_serve_receipts" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "tenant_id" varchar(128) NOT NULL,
  "learner_id" varchar(128),
  "lesson_session_id" varchar(128) NOT NULL,
  "asset_id" uuid,
  "strategy" varchar(32),
  "outcome" varchar(40) NOT NULL,
  "cache_hit" boolean,
  "quota_degraded" boolean DEFAULT false NOT NULL,
  "created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "lesson_explainer_serve_receipts_session_idx" ON "lesson_explainer_serve_receipts" ("lesson_session_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "lesson_explainer_serve_receipts_learner_idx" ON "lesson_explainer_serve_receipts" ("learner_id","created_at");
