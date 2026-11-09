-- First-party learner-safe analytics (learner-experience measurement), the
-- learner-plane sibling of 0052_product_analytics. Deliberately separate from
-- the audit chain, from product_analytics_events (whose subject is an
-- anonymous ADULT activation session, never a learner) and from
-- web_lesson_shell_events (per-session lesson telemetry).
--
-- Subject = learner_id, attached SERVER-side from the authenticated learner
-- session; the wire batch has no field for identity and the intake refuses a
-- payload that adds one. Props carry only the closed vocabulary of
-- src/lib/learner-analytics.ts (route-rejected otherwise). Dedup is scoped to
-- the learner so no device can squat another learner's idempotency key.
CREATE TABLE IF NOT EXISTS "web_learner_events" (
  "id" text PRIMARY KEY NOT NULL,
  "tenant_id" text NOT NULL,
  "learner_id" text NOT NULL,
  "name" text NOT NULL,
  "schema_version" text NOT NULL,
  "surface" text NOT NULL,
  "occurred_at" timestamp with time zone NOT NULL,
  "props" text DEFAULT '{}' NOT NULL,
  "idempotency_key" text NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "web_learner_events_idem_idx" ON "web_learner_events" USING btree ("learner_id","idempotency_key");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "web_learner_events_learner_idx" ON "web_learner_events" USING btree ("learner_id","occurred_at");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "web_learner_events_name_idx" ON "web_learner_events" USING btree ("name","occurred_at");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "web_learner_events_tenant_idx" ON "web_learner_events" USING btree ("tenant_id","occurred_at");
