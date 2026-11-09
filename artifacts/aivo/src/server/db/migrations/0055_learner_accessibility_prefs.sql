-- Aivo redesign (D4): the web-local accessibility-preferences mirror. One row
-- per (tenant, learner) holding the COMPLETE stored AccessibilityProfile
-- (@aivo/accessibility-contract), so My Learning Setup can read and write its
-- toggles on the in-process PGlite topology where assessment-svc (the
-- canonical store) is unconfigured. The route merges every write over the
-- stored row (defaults <- stored <- patch), so the row is always a full
-- profile and a partial patch never truncates it. A missing row means nothing
-- stored yet (contract defaults apply); rows are never fabricated on read.
CREATE TABLE IF NOT EXISTS "web_learner_accessibility_prefs" (
  "id" text PRIMARY KEY NOT NULL,
  "tenant_id" text NOT NULL,
  "learner_id" text NOT NULL,
  "prefs" jsonb DEFAULT '{}'::jsonb NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "web_learner_accessibility_prefs_key_idx" ON "web_learner_accessibility_prefs" USING btree ("tenant_id","learner_id");
