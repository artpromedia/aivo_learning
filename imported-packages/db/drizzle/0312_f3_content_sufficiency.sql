-- F3 — qualified content sufficiency forecast (scopes, immutable forecasts,
-- deduplicated replenishment tasks). Owner: admin-svc content platform.
-- Aggregates only: no learner ids are stored in these tables.
-- Contract: docs/product-success/feature-contracts.md#f3

CREATE TABLE IF NOT EXISTS "content_sufficiency_scopes" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "scope_key" text NOT NULL,
  "tenant_id" uuid,
  "name" text NOT NULL,
  "target_skills" jsonb DEFAULT '[]'::jsonb NOT NULL,
  "prerequisite_band" text,
  "language" varchar(20) DEFAULT 'en' NOT NULL,
  "response_modes" jsonb DEFAULT '[]'::jsonb NOT NULL,
  "required_accommodations" jsonb DEFAULT '[]'::jsonb NOT NULL,
  "scenario" jsonb DEFAULT '{}'::jsonb NOT NULL,
  -- draft | active | archived
  "status" varchar(16) DEFAULT 'active' NOT NULL,
  "version" integer DEFAULT 1 NOT NULL,
  "created_by" varchar(128) NOT NULL,
  "created_at" timestamp DEFAULT now() NOT NULL,
  "updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "uq_css_scope_key" ON "content_sufficiency_scopes" ("scope_key");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_css_tenant" ON "content_sufficiency_scopes" ("tenant_id", "status");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "content_sufficiency_forecasts" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "scope_id" uuid NOT NULL REFERENCES "content_sufficiency_scopes"("id") ON DELETE CASCADE,
  "scope_version" integer NOT NULL,
  "run_no" integer NOT NULL,
  "as_of" timestamp DEFAULT now() NOT NULL,
  -- complete | partial
  "coverage" varchar(16) NOT NULL,
  "inventory_sources" jsonb DEFAULT '[]'::jsonb NOT NULL,
  "cells" jsonb DEFAULT '[]'::jsonb NOT NULL,
  "first_shortage" jsonb,
  "assumptions" jsonb DEFAULT '[]'::jsonb NOT NULL,
  "unknowns" jsonb DEFAULT '[]'::jsonb NOT NULL,
  -- low | medium | high (declared)
  "confidence" varchar(16) DEFAULT 'low' NOT NULL,
  "risks" jsonb DEFAULT '[]'::jsonb NOT NULL,
  "digest" varchar(80) NOT NULL,
  "computed_by" varchar(128) NOT NULL,
  "engine_version" varchar(40) NOT NULL,
  "created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "uq_csf_scope_version_run" ON "content_sufficiency_forecasts" ("scope_id", "scope_version", "run_no");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_csf_scope" ON "content_sufficiency_forecasts" ("scope_id", "created_at");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "content_replenishment_tasks" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "scope_id" uuid NOT NULL REFERENCES "content_sufficiency_scopes"("id") ON DELETE CASCADE,
  "dedup_key" text NOT NULL,
  "skill_id" text NOT NULL,
  -- teaching | practice | independent_check | delayed_transfer_probe
  "kind" varchar(32) NOT NULL,
  "language" varchar(20) NOT NULL,
  "response_mode" varchar(40) DEFAULT 'any' NOT NULL,
  "shortfall" integer NOT NULL,
  "planning_window_days" integer NOT NULL,
  "opened_by_forecast_id" uuid NOT NULL,
  "last_confirmed_forecast_id" uuid NOT NULL,
  "owner_id" varchar(128),
  "owner_role" varchar(40),
  -- queued | in_review | approved | rejected | fulfilled | routed_alternative | unavailable
  "review_state" varchar(24) DEFAULT 'queued' NOT NULL,
  "alternative" jsonb,
  "reviewed_by" varchar(128),
  "reviewed_at" timestamp,
  "review_note" text,
  "approved_supply" integer,
  "expected_confidence" real,
  "created_at" timestamp DEFAULT now() NOT NULL,
  "updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "uq_crt_open_dedup" ON "content_replenishment_tasks" ("dedup_key")
  WHERE "review_state" IN ('queued','in_review','approved');
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_crt_scope_state" ON "content_replenishment_tasks" ("scope_id", "review_state");
