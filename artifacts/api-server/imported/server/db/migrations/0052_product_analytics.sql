-- First-party product analytics (activation + subscription funnel) — the
-- privacy-minimized measurement store, deliberately separate from the audit
-- chain. Subject = anonymous client-minted session_id; user_id is the
-- server-attached adult linkage, NULLED on account-deletion request
-- (irreversible de-link). Props carry only the closed vocabulary of
-- src/lib/product-analytics.ts (route-rejected otherwise).
CREATE TABLE IF NOT EXISTS "product_analytics_events" (
  "id" text PRIMARY KEY NOT NULL,
  "session_id" text NOT NULL,
  "user_id" text,
  "name" text NOT NULL,
  "schema_version" text NOT NULL,
  "platform" text NOT NULL,
  "app_version" text NOT NULL,
  "build_number" text NOT NULL,
  "locale" text NOT NULL,
  "occurred_at" timestamp with time zone NOT NULL,
  "props" text DEFAULT '{}' NOT NULL,
  "idempotency_key" text NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "product_analytics_idem_idx" ON "product_analytics_events" USING btree ("idempotency_key");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "product_analytics_session_idx" ON "product_analytics_events" USING btree ("session_id","occurred_at");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "product_analytics_name_idx" ON "product_analytics_events" USING btree ("name","occurred_at");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "product_analytics_user_idx" ON "product_analytics_events" USING btree ("user_id");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "analytics_experiments" (
  "id" text PRIMARY KEY NOT NULL,
  "name" text NOT NULL,
  "variants" text NOT NULL,
  "active" boolean DEFAULT false NOT NULL,
  "metrics_doc" text DEFAULT '' NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT "analytics_experiments_name_unique" UNIQUE("name")
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "analytics_experiment_assignments" (
  "id" text PRIMARY KEY NOT NULL,
  "session_id" text NOT NULL,
  "experiment_id" text NOT NULL,
  "variant" text NOT NULL,
  "assigned_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "analytics_assignment_idx" ON "analytics_experiment_assignments" USING btree ("session_id","experiment_id");
