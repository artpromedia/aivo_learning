-- F6 — full service cost per active learner / cohort. Owner: billing-svc.
-- Aggregate money + declared denominators only; no learner-level rows.
-- Contract: docs/product-success/feature-contracts.md#f6

CREATE TABLE IF NOT EXISTS "service_cost_allocation_policies" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "policy_key" text NOT NULL,
  "version" integer NOT NULL,
  "rule" jsonb NOT NULL,
  "categories" jsonb DEFAULT '[]'::jsonb NOT NULL,
  "declared_by" varchar(128) NOT NULL,
  "effective_from" timestamp NOT NULL,
  "effective_until" timestamp,
  "created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "uq_scap_key_version" ON "service_cost_allocation_policies" ("policy_key", "version");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "service_cost_periods" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "period" varchar(7) NOT NULL,
  -- tenant | cohort | platform
  "subject_kind" varchar(16) NOT NULL,
  "subject_key" text NOT NULL,
  -- open | reconciled | closed
  "status" varchar(16) DEFAULT 'open' NOT NULL,
  "currency" varchar(3) DEFAULT 'USD' NOT NULL,
  "denominators" jsonb DEFAULT '{}'::jsonb NOT NULL,
  "allocation_policy_id" uuid REFERENCES "service_cost_allocation_policies"("id"),
  "read_model" jsonb DEFAULT '{}'::jsonb NOT NULL,
  "read_model_as_of" timestamp,
  "version" integer DEFAULT 1 NOT NULL,
  "closed_by" varchar(128),
  "closed_at" timestamp,
  "created_at" timestamp DEFAULT now() NOT NULL,
  "updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "uq_scp_period_subject" ON "service_cost_periods" ("period", "subject_kind", "subject_key");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_scp_status" ON "service_cost_periods" ("status", "period");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "service_cost_components" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "period_id" uuid NOT NULL REFERENCES "service_cost_periods"("id") ON DELETE CASCADE,
  -- inference | speech | vision | fallback_retry | storage | other_variable | onboarding | support | content_review | shared_infrastructure
  "category" varchar(32) NOT NULL,
  "component_key" text NOT NULL,
  -- provider_usage | provider_billing | allocation | manual_record | derived
  "source" varchar(24) NOT NULL,
  -- actual | estimated | allocated | pending | unavailable
  "value_status" varchar(16) NOT NULL,
  "value_minor" bigint,
  "currency" varchar(3) DEFAULT 'USD' NOT NULL,
  "fx_provenance" jsonb,
  "quantity" jsonb DEFAULT '{}'::jsonb NOT NULL,
  "provenance" jsonb DEFAULT '{}'::jsonb NOT NULL,
  "allocation_policy_version" integer,
  "drivers" jsonb DEFAULT '{}'::jsonb NOT NULL,
  "as_of" timestamp DEFAULT now() NOT NULL,
  "created_at" timestamp DEFAULT now() NOT NULL,
  "updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "uq_scc_period_key" ON "service_cost_components" ("period_id", "component_key");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_scc_period_category" ON "service_cost_components" ("period_id", "category");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "service_revenue_components" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "period_id" uuid NOT NULL REFERENCES "service_cost_periods"("id") ON DELETE CASCADE,
  -- gross | discount | refund | credit | fee
  "kind" varchar(16) NOT NULL,
  "component_key" text NOT NULL,
  "value_status" varchar(16) NOT NULL,
  "value_minor" bigint,
  "currency" varchar(3) DEFAULT 'USD' NOT NULL,
  "fx_provenance" jsonb,
  "provenance" jsonb DEFAULT '{}'::jsonb NOT NULL,
  "as_of" timestamp DEFAULT now() NOT NULL,
  "created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "uq_src_period_key" ON "service_revenue_components" ("period_id", "component_key");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "service_cost_reconciliations" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "period_id" uuid NOT NULL REFERENCES "service_cost_periods"("id") ON DELETE CASCADE,
  "run_no" integer NOT NULL,
  "lines" jsonb DEFAULT '[]'::jsonb NOT NULL,
  -- matched | variance | incomplete
  "status" varchar(16) NOT NULL,
  "tolerance_bps" integer DEFAULT 100 NOT NULL,
  "sources" jsonb DEFAULT '[]'::jsonb NOT NULL,
  "note" text,
  "ran_by" varchar(128) NOT NULL,
  "created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "uq_scr_period_run" ON "service_cost_reconciliations" ("period_id", "run_no");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "provider_billing_records" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "provider" varchar(40) NOT NULL,
  "period" varchar(7) NOT NULL,
  "export_digest" varchar(80) NOT NULL,
  "currency" varchar(3) NOT NULL,
  "total_minor" bigint NOT NULL,
  "lines" jsonb DEFAULT '[]'::jsonb NOT NULL,
  "imported_by" varchar(128) NOT NULL,
  "imported_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "uq_pbr_provider_period_digest" ON "provider_billing_records" ("provider", "period", "export_digest");
