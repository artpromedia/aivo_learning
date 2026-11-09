-- ADR 0024 / CC-38 — dual-model tutoring pools: routing attribution on the
-- receipt ledger and the human review queue (the family ids are in 0263).
--
-- 1. ai_routing_receipts gains the dual-model routing attribution. Every
--    column is a CLOSED-KEY jsonb object (a CHECK refuses any other key), so
--    learner content, names or raw prompts cannot hide inside the ledger:
--      routing            the sanitized RoutingDecision (selected model,
--                         pool, reason codes, policy version, complexity
--                         score, validation requirements, budgets,
--                         experiment id, task type, thinking mode)
--      served_pool        which pool finally answered (or which fallback)
--      model_attribution  the IMMUTABLE identity of what answered: family
--                         id, pinned upstream revision, artifact digest,
--                         deployment id, prompt template + version,
--                         precision, thinking mode — the attribution an
--                         assessment item or a mastery proposal carries
--      validation         per-stage verdicts of the educational validation
--                         pipeline (stage name + verdict + code, no content)
--      escalation         the escalation / fallback chain that was walked
--                         (attempt outcomes, retry count, final outcome)
--
-- 2. ai_routing_review_queue — the fail-safe destination for HIGH-IMPACT
--    tasks (assessment generation / review, learning-path decisions, IEP
--    adaptations) whose validated output could not be served. The platform
--    never silently downgrades such a task to a lesser model: the item is
--    queued for a human, tenant-scoped and retention-bounded. The learner is
--    referenced by the opaque platform id only (never a name); the request
--    is referenced by hash; the candidate output is the model's LAST
--    structured output, kept so a reviewer can act on it, and is deleted by
--    the retention job at expires_at.
-- Runbook: docs/aivo-model-program/DUAL_MODEL_ROUTING_RUNBOOK.md.

ALTER TABLE "ai_routing_receipts"
  ADD COLUMN IF NOT EXISTS "routing" jsonb,
  ADD COLUMN IF NOT EXISTS "served_pool" text,
  ADD COLUMN IF NOT EXISTS "model_attribution" jsonb,
  ADD COLUMN IF NOT EXISTS "validation" jsonb,
  ADD COLUMN IF NOT EXISTS "escalation" jsonb;
--> statement-breakpoint
DO $$
DECLARE
  c record;
BEGIN
  FOR c IN
    SELECT * FROM (VALUES
      ('ai_routing_receipts_served_pool_ck',
       $c$ CHECK ("served_pool" IS NULL OR "served_pool" IN ('default-tutoring', 'advanced-reasoning', 'hosted-fallback', 'deterministic-fallback')) $c$),
      ('ai_routing_receipts_routing_keys_ck',
       $c$ CHECK ("routing" IS NULL OR (
                    jsonb_typeof("routing") = 'object'
                    AND "routing" ?& ARRAY['selectedModel', 'pool', 'reasonCodes', 'policyVersion']
                    AND ("routing" - ARRAY['selectedModel', 'pool', 'reasonCodes', 'policyVersion', 'complexityScore',
                                           'validationRequirements', 'fallbackEligible', 'latencyBudgetMs',
                                           'tokenBudget', 'experimentId', 'taskType', 'thinkingMode',
                                           'tutorKey', 'gradeBand', 'surface', 'tenancyKind', 'rolloutStage',
                                           'shadow']) = '{}'::jsonb
                    AND jsonb_typeof("routing"->'reasonCodes') = 'array')) $c$),
      ('ai_routing_receipts_model_attribution_keys_ck',
       $c$ CHECK ("model_attribution" IS NULL OR (
                    jsonb_typeof("model_attribution") = 'object'
                    AND "model_attribution" ?& ARRAY['modelId', 'servingMode']
                    AND ("model_attribution" - ARRAY['modelId', 'servingMode', 'modelVersion', 'revision',
                                                     'artifactDigest', 'deploymentId', 'promptTemplate',
                                                     'promptVersion', 'precision', 'thinkingMode',
                                                     'pool']) = '{}'::jsonb)) $c$),
      ('ai_routing_receipts_validation_keys_ck',
       $c$ CHECK ("validation" IS NULL OR (
                    jsonb_typeof("validation") = 'object'
                    AND "validation" ?& ARRAY['verdict', 'stages']
                    AND ("validation" - ARRAY['verdict', 'stages', 'pipelineVersion', 'requirements']) = '{}'::jsonb
                    AND jsonb_typeof("validation"->'stages') = 'array')) $c$),
      ('ai_routing_receipts_escalation_keys_ck',
       $c$ CHECK ("escalation" IS NULL OR (
                    jsonb_typeof("escalation") = 'object'
                    AND "escalation" ?& ARRAY['attempts', 'finalOutcome']
                    AND ("escalation" - ARRAY['attempts', 'finalOutcome', 'retryCount', 'reviewQueued',
                                              'reviewId']) = '{}'::jsonb
                    AND jsonb_typeof("escalation"->'attempts') = 'array')) $c$)
    ) AS t(name, body)
  LOOP
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = c.name) THEN
      EXECUTE format('ALTER TABLE "ai_routing_receipts" ADD CONSTRAINT %I %s', c.name, c.body);
    END IF;
  END LOOP;
END $$;
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "ai_routing_receipts_pool_day_idx"
  ON "ai_routing_receipts" ("served_pool", "occurred_at");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "ai_routing_review_queue" (
  "review_id" uuid PRIMARY KEY,
  "created_at" timestamp DEFAULT now() NOT NULL,
  "tenant_id" varchar(255) NOT NULL,
  "learner_ref" varchar(255),
  "task_type" text NOT NULL,
  "impact" text DEFAULT 'high' NOT NULL,
  "receipt_id" uuid,
  "reason_codes" jsonb NOT NULL,
  "request_sha256" varchar(64) NOT NULL,
  "candidate_output" jsonb,
  "validation" jsonb,
  "status" text DEFAULT 'pending' NOT NULL,
  "claimed_by" text,
  "claimed_at" timestamp,
  "resolved_by" text,
  "resolved_at" timestamp,
  "resolution" text,
  "expires_at" timestamp NOT NULL,
  CONSTRAINT "ai_routing_review_queue_task_type_ck"
    CHECK ("task_type" IN ('assessment_generation', 'assessment_review', 'learning_path_decision', 'iep_adaptation')),
  CONSTRAINT "ai_routing_review_queue_impact_ck" CHECK ("impact" = 'high'),
  CONSTRAINT "ai_routing_review_queue_status_ck"
    CHECK ("status" IN ('pending', 'claimed', 'approved', 'rejected', 'expired')),
  CONSTRAINT "ai_routing_review_queue_reason_codes_ck"
    CHECK (jsonb_typeof("reason_codes") = 'array' AND jsonb_array_length("reason_codes") >= 1),
  CONSTRAINT "ai_routing_review_queue_request_sha256_ck" CHECK ("request_sha256" ~ '^[0-9a-f]{64}$'),
  CONSTRAINT "ai_routing_review_queue_tenant_ck" CHECK (length(btrim("tenant_id")) > 0),
  CONSTRAINT "ai_routing_review_queue_resolution_ck"
    CHECK (("status" IN ('approved', 'rejected')) = ("resolved_by" IS NOT NULL AND "resolved_at" IS NOT NULL)),
  CONSTRAINT "ai_routing_review_queue_claim_ck"
    CHECK (("status" <> 'claimed') OR ("claimed_by" IS NOT NULL AND "claimed_at" IS NOT NULL)),
  CONSTRAINT "ai_routing_review_queue_retention_ck" CHECK ("expires_at" > "created_at")
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "ai_routing_review_queue_tenant_status_idx"
  ON "ai_routing_review_queue" ("tenant_id", "status", "created_at");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "ai_routing_review_queue_expires_idx"
  ON "ai_routing_review_queue" ("expires_at");
