-- abc-design §A — domain item bank, scored responses, adult review and
-- calibration stats. answer_key is server-only: no client serializer may
-- emit it (enforced in learning-svc's domainItemForClient projection).

CREATE TABLE IF NOT EXISTS "domain_items" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "item_key" text NOT NULL,
  "version" integer NOT NULL DEFAULT 1,
  "schema" text NOT NULL,
  "construct" text NOT NULL,
  "payload" jsonb DEFAULT '{}'::jsonb NOT NULL,
  "answer_key" jsonb,
  "scoring_mode" text NOT NULL DEFAULT 'unscored',
  "rubric" jsonb,
  "status" text NOT NULL DEFAULT 'draft',
  "authored_by" text,
  "reviewed_by" text,
  "approved_at" timestamp with time zone,
  "retired_at" timestamp with time zone,
  "retire_reason" text,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS "uq_domain_items_key_version" ON "domain_items" ("item_key", "version");
CREATE INDEX IF NOT EXISTS "idx_domain_items_schema_status" ON "domain_items" ("schema", "status");

CREATE TABLE IF NOT EXISTS "domain_item_responses" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "tenant_id" uuid NOT NULL,
  "learner_id" uuid NOT NULL,
  "session_id" uuid NOT NULL,
  "step_id" text NOT NULL,
  "item_id" uuid,
  "item_version" integer NOT NULL,
  "scorer_version" text,
  "response" jsonb DEFAULT '{}'::jsonb NOT NULL,
  "result" text NOT NULL,
  "scored_at" timestamp with time zone,
  "idempotency_key" text NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS "uq_domain_item_responses_idem" ON "domain_item_responses" ("tenant_id", "session_id", "step_id", "idempotency_key");
CREATE INDEX IF NOT EXISTS "idx_domain_item_responses_learner" ON "domain_item_responses" ("tenant_id", "learner_id");

CREATE TABLE IF NOT EXISTS "domain_response_reviews" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "response_id" uuid NOT NULL,
  "rubric_version" text,
  "ai_suggestion" jsonb,
  "status" text NOT NULL DEFAULT 'pending',
  "reviewer_id" text,
  "score" jsonb,
  "reviewed_at" timestamp with time zone,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS "uq_domain_response_reviews_response" ON "domain_response_reviews" ("response_id");
CREATE INDEX IF NOT EXISTS "idx_domain_response_reviews_status" ON "domain_response_reviews" ("status");

CREATE TABLE IF NOT EXISTS "domain_item_stats" (
  "item_id" uuid PRIMARY KEY,
  "item_version" integer NOT NULL,
  "attempts" integer NOT NULL DEFAULT 0,
  "correct" integer NOT NULL DEFAULT 0,
  "p_value" real,
  "flagged_at" timestamp with time zone,
  "flag_reason" text,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
