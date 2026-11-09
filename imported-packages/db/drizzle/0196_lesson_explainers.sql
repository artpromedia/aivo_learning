-- Personalized Lesson Explainer (ADR 0017) — storyboard asset cache,
-- per-session assignment ledger and the append-only engagement event log.
--
--  * lesson_explainer_assets: one row per composed storyboard cell, keyed by
--    the PII-free cache key (lesson content hash x safe profile fingerprint
--    x locale x tutor x composer version). NO learner column exists — rows
--    are cross-learner shareable by construction. status 'retired' never
--    serves again (review/incident lever, no deploy needed).
--  * lesson_session_explainers: exactly one per lesson session (unique),
--    binding the session to an asset with the cross-device playback state
--    (not_started | in_progress | completed | skipped). A changed lesson
--    content hash requires a new assignment.
--  * lesson_explainer_events: append-only engagement evidence, idempotent
--    on (lesson_session_id, client_event_id) via a partial unique index so
--    offline replays are retry-safe. Never learning evidence: nothing here
--    feeds mastery, stars, hints or confidence.
CREATE TABLE IF NOT EXISTS "lesson_explainer_assets" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "schema_version" text DEFAULT 'lesson-explainer/1' NOT NULL,
  "lesson_content_hash" varchar(80) NOT NULL,
  "profile_fingerprint" varchar(80) NOT NULL,
  "cache_key" varchar(80) NOT NULL,
  "lesson_template_id" text NOT NULL,
  "lesson_version" integer DEFAULT 0 NOT NULL,
  "tutor_slug" text NOT NULL,
  "skill_code" text NOT NULL,
  "locale" text DEFAULT 'en' NOT NULL,
  "generation_strategy" text DEFAULT 'profile_cell' NOT NULL,
  "status" text DEFAULT 'active' NOT NULL,
  "storyboard" jsonb NOT NULL,
  "duration_ms" integer NOT NULL,
  "source" text DEFAULT 'deterministic' NOT NULL,
  "composer_version" text NOT NULL,
  "profile_class" varchar(4) DEFAULT 'P0' NOT NULL,
  "quality_gate_result" jsonb,
  "retired_at" timestamp,
  "retirement_reason" text,
  "created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "lesson_explainer_assets_cache_key_uq" ON "lesson_explainer_assets" ("cache_key");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "lesson_explainer_assets_content_idx" ON "lesson_explainer_assets" ("lesson_content_hash","status");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "lesson_explainer_assets_status_idx" ON "lesson_explainer_assets" ("status","created_at");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "lesson_session_explainers" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "lesson_session_id" uuid NOT NULL,
  "tenant_id" uuid NOT NULL,
  "asset_id" uuid NOT NULL,
  "lesson_content_hash" varchar(80) NOT NULL,
  "playback_state" text DEFAULT 'not_started' NOT NULL,
  "progress_ms" integer,
  "shown_at" timestamp,
  "completed_at" timestamp,
  "skipped_at" timestamp,
  "fallback_used" text,
  "version" integer DEFAULT 1 NOT NULL,
  "created_at" timestamp DEFAULT now() NOT NULL,
  "updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "lesson_session_explainers_session_uq" ON "lesson_session_explainers" ("lesson_session_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "lesson_session_explainers_asset_idx" ON "lesson_session_explainers" ("asset_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "lesson_session_explainers_tenant_idx" ON "lesson_session_explainers" ("tenant_id","created_at");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "lesson_explainer_events" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "lesson_session_id" uuid NOT NULL,
  "tenant_id" uuid NOT NULL,
  "learner_id" uuid NOT NULL,
  "asset_id" uuid,
  "event_type" text NOT NULL,
  "playback_position_ms" integer,
  "payload" jsonb DEFAULT '{}'::jsonb NOT NULL,
  "client_event_id" text,
  "surface" text,
  "occurred_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "lesson_explainer_events_session_idx" ON "lesson_explainer_events" ("lesson_session_id","occurred_at");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "lesson_explainer_events_learner_idx" ON "lesson_explainer_events" ("learner_id","tenant_id","occurred_at");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "lesson_explainer_events_type_idx" ON "lesson_explainer_events" ("event_type","occurred_at");
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "lesson_explainer_events_client_uq" ON "lesson_explainer_events" ("lesson_session_id","client_event_id") WHERE "client_event_id" IS NOT NULL;
