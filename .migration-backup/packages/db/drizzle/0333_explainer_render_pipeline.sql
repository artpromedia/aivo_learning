-- Profile Visibility & Recap pack (Oct 2026, Prompt 1 §7–§9).
-- Owner: learning-svc. Additive.
--
-- 1. lesson_explainer_assets gains the rendition FORMAT (quick | expanded |
--    targeted), the explanation PURPOSE (preview | recap | reteach), the
--    authorization scope of the content it was composed from (global, or
--    tenant:<id> for tenant-private content — never served across tenants),
--    and the reviewed explanation extension it used (id + digest), if any.
--    Existing rows are the v1 quick previews over global authored content.
-- 2. lesson_session_explanation_requests — one row per (session, purpose,
--    focus step) for the optional expanded / recap / targeted-reteach
--    explanations: the asset served (or the honest not_applicable reason),
--    the keyed steps it narrated (exposure accounting) and the cross-device
--    playback ledger. Learner-scoped (learner_id) → learner lifecycle.
-- 3. lesson_explainer_render_jobs — durable, leased, idempotent render jobs
--    for SHARED assets only (no learner identity; cost attributed to the
--    requesting tenant). States: queued → running → quality_check → ready |
--    failed | cancelled | retired. idempotency_key coalesces duplicates.
-- 4. lesson_explainer_renditions — the encoded artifacts (opaque storage
--    keys under explainer-media/<asset>/<job>/), retired with their asset.
-- 5. lesson_explainer_render_quota — atomic per-(day, tenant) render
--    admission ledger (same reservation pattern as the session-unique quota).
ALTER TABLE "lesson_explainer_assets" ADD COLUMN IF NOT EXISTS "format" text DEFAULT 'quick' NOT NULL;
--> statement-breakpoint
ALTER TABLE "lesson_explainer_assets" ADD COLUMN IF NOT EXISTS "purpose" text DEFAULT 'preview' NOT NULL;
--> statement-breakpoint
ALTER TABLE "lesson_explainer_assets" ADD COLUMN IF NOT EXISTS "content_scope" varchar(160) DEFAULT 'global' NOT NULL;
--> statement-breakpoint
ALTER TABLE "lesson_explainer_assets" ADD COLUMN IF NOT EXISTS "extension_id" text;
--> statement-breakpoint
ALTER TABLE "lesson_explainer_assets" ADD COLUMN IF NOT EXISTS "extension_digest" varchar(80);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "lesson_session_explanation_requests" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "lesson_session_id" uuid NOT NULL,
  "tenant_id" uuid NOT NULL,
  "learner_id" uuid NOT NULL,
  "purpose" text NOT NULL CHECK ("purpose" IN ('preview','recap','reteach')),
  "format" text NOT NULL CHECK ("format" IN ('expanded','targeted')),
  "focus_step_id" text DEFAULT '' NOT NULL,
  "status" text NOT NULL CHECK ("status" IN ('ready','not_applicable','unavailable')),
  "reason_code" text,
  "asset_id" uuid,
  "lesson_content_hash" varchar(80) NOT NULL,
  "narrated_step_ids" jsonb DEFAULT '[]'::jsonb NOT NULL,
  "exposure_applied_at" timestamp,
  "playback_state" text DEFAULT 'not_started' NOT NULL,
  "progress_ms" integer,
  "completed_at" timestamp,
  "skipped_at" timestamp,
  "version" integer DEFAULT 1 NOT NULL,
  "created_at" timestamp DEFAULT now() NOT NULL,
  "updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "lesson_session_explanation_requests_uq" ON "lesson_session_explanation_requests" ("lesson_session_id","purpose","focus_step_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "lesson_session_explanation_requests_learner_idx" ON "lesson_session_explanation_requests" ("learner_id","tenant_id","created_at");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "lesson_session_explanation_requests_asset_idx" ON "lesson_session_explanation_requests" ("asset_id");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "lesson_explainer_render_jobs" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "asset_id" uuid NOT NULL,
  "rendition_set" text NOT NULL,
  "renderer_version" text NOT NULL,
  "idempotency_key" varchar(80) NOT NULL,
  "status" text DEFAULT 'queued' NOT NULL CHECK ("status" IN ('queued','running','quality_check','ready','failed','cancelled','retired')),
  "attempts" integer DEFAULT 0 NOT NULL,
  "max_attempts" integer DEFAULT 3 NOT NULL,
  "lease_owner" text,
  "lease_expires_at" timestamp,
  "next_attempt_at" timestamp DEFAULT now() NOT NULL,
  "requested_by_tenant_id" varchar(128),
  "last_error" text,
  "qc_report" jsonb,
  "timings" jsonb,
  "render_seconds" integer,
  "queued_at" timestamp DEFAULT now() NOT NULL,
  "started_at" timestamp,
  "finished_at" timestamp,
  "cancelled_at" timestamp,
  "cancel_reason" text,
  "created_at" timestamp DEFAULT now() NOT NULL,
  "updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "lesson_explainer_render_jobs_idem_uq" ON "lesson_explainer_render_jobs" ("idempotency_key");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "lesson_explainer_render_jobs_claim_idx" ON "lesson_explainer_render_jobs" ("status","next_attempt_at");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "lesson_explainer_render_jobs_asset_idx" ON "lesson_explainer_render_jobs" ("asset_id");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "lesson_explainer_renditions" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "job_id" uuid NOT NULL,
  "asset_id" uuid NOT NULL,
  "kind" text NOT NULL CHECK ("kind" IN ('mp4','low_data_mp4','audio','poster','captions','transcript')),
  "storage_key" text NOT NULL,
  "content_type" text NOT NULL,
  "bytes" bigint NOT NULL,
  "checksum" varchar(80) NOT NULL,
  "width" integer,
  "height" integer,
  "duration_ms" integer,
  "language" varchar(16) NOT NULL,
  "status" text DEFAULT 'active' NOT NULL CHECK ("status" IN ('active','retired')),
  "expires_at" timestamp,
  "retired_at" timestamp,
  "retire_reason" text,
  "created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "lesson_explainer_renditions_job_kind_uq" ON "lesson_explainer_renditions" ("job_id","kind");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "lesson_explainer_renditions_asset_idx" ON "lesson_explainer_renditions" ("asset_id","status");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "lesson_explainer_render_quota" (
  "day" date NOT NULL,
  "tenant_id" varchar(128) NOT NULL,
  "used" integer DEFAULT 0 NOT NULL,
  CONSTRAINT "lesson_explainer_render_quota_pk" PRIMARY KEY("day","tenant_id")
);
