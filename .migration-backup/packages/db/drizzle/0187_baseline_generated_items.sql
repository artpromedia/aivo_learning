-- LLM-served adaptive baseline — frozen generated item instances (ADR 0014).
--
-- The reviewed bank stays the measurement authority; the LLM owns
-- presentation only. Every presentation served to a learner is a durable,
-- FROZEN row here: /respond accepts only the served item id and scores
-- against the blueprint binding held server-side. Gate verdicts (schema /
-- answer verification / semantic equivalence / curriculum / readability /
-- PII / safety / accessibility / bias) persist per instance, and
-- `source_mode` + `fallback_reason` make every fallback explicit — silent
-- bank substitution is a contract violation.
--
-- Additive only.

CREATE TABLE IF NOT EXISTS "baseline_generated_items" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "tenant_id" uuid NOT NULL REFERENCES "tenants"("id"),
  "learner_id" uuid NOT NULL REFERENCES "learners"("id"),
  "session_id" uuid NOT NULL REFERENCES "adaptive_baseline_sessions"("id"),
  "sequence" integer NOT NULL,
  "bank_id" varchar(60) NOT NULL,
  "bank_version" integer NOT NULL,
  "blueprint_item_key" varchar(160) NOT NULL,
  "prompt_version" varchar(60),
  "model" varchar(100),
  "provider" varchar(40),
  "generated_payload" jsonb NOT NULL DEFAULT '{}'::jsonb,
  "payload_hash" varchar(80) NOT NULL,
  "answer_spec_hash" varchar(80) NOT NULL,
  "safety_result" jsonb NOT NULL DEFAULT '{}'::jsonb,
  "curriculum_validation" jsonb NOT NULL DEFAULT '{}'::jsonb,
  "semantic_equivalence" jsonb NOT NULL DEFAULT '{}'::jsonb,
  "accessibility_result" jsonb NOT NULL DEFAULT '{}'::jsonb,
  "readability_result" jsonb NOT NULL DEFAULT '{}'::jsonb,
  "bias_review" jsonb NOT NULL DEFAULT '{}'::jsonb,
  "source_mode" varchar(30) NOT NULL,
  "fallback_reason" varchar(120),
  "status" varchar(20) NOT NULL DEFAULT 'generated',
  "generated_at" timestamp with time zone NOT NULL DEFAULT now(),
  "served_at" timestamp with time zone,
  "answered_at" timestamp with time zone,
  "retired_at" timestamp with time zone,
  "retirement_reason" varchar(160),
  CONSTRAINT "baseline_generated_items_source_mode_chk" CHECK (
    "source_mode" IN ('llm_generated', 'reviewed_bank', 'reviewed_bank_fallback', 'observational')
  ),
  CONSTRAINT "baseline_generated_items_status_chk" CHECK (
    "status" IN ('generated', 'frozen', 'served', 'answered', 'rejected', 'retired')
  )
);
CREATE INDEX IF NOT EXISTS "baseline_generated_items_session_idx"
  ON "baseline_generated_items" ("session_id", "sequence");
CREATE INDEX IF NOT EXISTS "baseline_generated_items_learner_idx"
  ON "baseline_generated_items" ("learner_id", "generated_at");
CREATE UNIQUE INDEX IF NOT EXISTS "baseline_generated_items_session_seq_uq"
  ON "baseline_generated_items" ("session_id", "sequence");

ALTER TABLE "baseline_generated_items" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS baseline_generated_items_tenant_isolation ON "baseline_generated_items";
CREATE POLICY baseline_generated_items_tenant_isolation ON "baseline_generated_items"
  USING (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid)
  WITH CHECK (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid);
