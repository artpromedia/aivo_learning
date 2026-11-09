-- Global Curriculum Authority Synchronization — durable source-sync domain.
--
-- Continuous, license-aware sync from explicit human-verified curriculum
-- authorities into the canonical curriculum-alignment domain (ADR 0013).
-- Deliberately SEPARATE from curriculum_parse_jobs (teacher/district
-- document parsing): connectors execute a human-authored descriptor
-- (@aivo/curriculum-source-contract), automation terminates at a
-- NEEDS_REVIEW curriculum_versions draft plus an immutable semantic diff,
-- and verification/approval/publication remain dated human decisions on the
-- existing surfaces. Artifacts and diffs are insert-only; published
-- curriculum history is never rewritten by a sync.
CREATE TABLE IF NOT EXISTS "curriculum_source_connectors" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "source_id" varchar(64) NOT NULL,
  "alignment_source_id" uuid NOT NULL REFERENCES "curriculum_sources"("id"),
  "descriptor" jsonb NOT NULL,
  "contract_version" varchar(16) NOT NULL,
  "connector_kind" varchar(32) NOT NULL,
  "jurisdiction" varchar(8) NOT NULL,
  "region" varchar(64),
  "framework_code" varchar(32) NOT NULL,
  "refresh_cadence" varchar(16) NOT NULL,
  "schedule_enabled" boolean DEFAULT false NOT NULL,
  "next_check_at" timestamp with time zone,
  "parser_version" varchar(64) NOT NULL,
  "normalizer_version" varchar(64) NOT NULL,
  "paused" boolean DEFAULT false NOT NULL,
  "paused_reason" text,
  "paused_by" uuid REFERENCES "users"("id"),
  "paused_at" timestamp with time zone,
  "consecutive_failures" integer DEFAULT 0 NOT NULL,
  "last_run_id" uuid,
  "last_checked_at" timestamp with time zone,
  "last_changed_at" timestamp with time zone,
  "last_upstream_version" varchar(128),
  "last_etag" varchar(256),
  "last_last_modified" varchar(64),
  "last_artifact_sha256" char(64),
  "created_by" uuid NOT NULL REFERENCES "users"("id"),
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "curriculum_source_connectors_source_id_uq"
  ON "curriculum_source_connectors" ("source_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "curriculum_source_connectors_due_idx"
  ON "curriculum_source_connectors" ("schedule_enabled", "paused", "next_check_at");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "curriculum_source_connectors_jurisdiction_idx"
  ON "curriculum_source_connectors" ("jurisdiction", "framework_code");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "curriculum_source_connectors_alignment_idx"
  ON "curriculum_source_connectors" ("alignment_source_id");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "curriculum_source_sync_runs" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "connector_id" uuid NOT NULL REFERENCES "curriculum_source_connectors"("id") ON DELETE CASCADE,
  "trigger" varchar(16) NOT NULL,
  "stage" varchar(16) DEFAULT 'check' NOT NULL,
  "status" varchar(24) DEFAULT 'pending' NOT NULL,
  "attempts" integer DEFAULT 0 NOT NULL,
  "max_attempts" integer DEFAULT 3 NOT NULL,
  "next_attempt_at" timestamp with time zone DEFAULT now() NOT NULL,
  "lease_expires_at" timestamp with time zone,
  "claimed_by" varchar(128),
  "etag" varchar(256),
  "last_modified" varchar(64),
  "upstream_version" varchar(128),
  "response_meta" jsonb DEFAULT '{}'::jsonb NOT NULL,
  "blockers" jsonb DEFAULT '[]'::jsonb NOT NULL,
  "result_artifact_id" uuid,
  "draft_version_id" uuid REFERENCES "curriculum_versions"("id"),
  "diff_id" uuid,
  "error_code" varchar(64),
  "error_meta" jsonb DEFAULT '{}'::jsonb NOT NULL,
  "idempotency_key" varchar(200),
  "correlation_id" varchar(128) NOT NULL,
  "causation_id" varchar(128),
  "requested_by" uuid REFERENCES "users"("id"),
  "started_at" timestamp with time zone,
  "finished_at" timestamp with time zone,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "curriculum_source_sync_runs_connector_idx"
  ON "curriculum_source_sync_runs" ("connector_id", "created_at");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "curriculum_source_sync_runs_due_idx"
  ON "curriculum_source_sync_runs" ("status", "next_attempt_at");
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "curriculum_source_sync_runs_idem_uq"
  ON "curriculum_source_sync_runs" ("idempotency_key");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "curriculum_source_sync_runs_status_idx"
  ON "curriculum_source_sync_runs" ("status");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "curriculum_source_artifacts" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "connector_id" uuid NOT NULL REFERENCES "curriculum_source_connectors"("id") ON DELETE CASCADE,
  "run_id" uuid,
  "sha256" char(64) NOT NULL,
  "byte_size" bigint NOT NULL,
  "media_type" varchar(128) NOT NULL,
  "source_url" varchar(1000) NOT NULL,
  "retrieved_at" timestamp with time zone NOT NULL,
  "etag" varchar(256),
  "last_modified" varchar(64),
  "upstream_version" varchar(128),
  "license_snapshot" jsonb NOT NULL,
  "parser_version" varchar(64) NOT NULL,
  "storage_key" varchar(512) NOT NULL,
  "provenance" jsonb DEFAULT '{}'::jsonb NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "curriculum_source_artifacts_content_uq"
  ON "curriculum_source_artifacts" ("connector_id", "sha256");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "curriculum_source_artifacts_connector_idx"
  ON "curriculum_source_artifacts" ("connector_id", "retrieved_at");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "curriculum_source_diffs" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "connector_id" uuid NOT NULL REFERENCES "curriculum_source_connectors"("id") ON DELETE CASCADE,
  "run_id" uuid,
  "previous_artifact_id" uuid REFERENCES "curriculum_source_artifacts"("id"),
  "candidate_artifact_id" uuid NOT NULL REFERENCES "curriculum_source_artifacts"("id"),
  "previous_version_id" uuid REFERENCES "curriculum_versions"("id"),
  "candidate_version_id" uuid NOT NULL REFERENCES "curriculum_versions"("id"),
  "change_counts" jsonb NOT NULL,
  "impact_counts" jsonb NOT NULL,
  "change_origin" varchar(24) DEFAULT 'content' NOT NULL,
  "diff_storage_key" varchar(512) NOT NULL,
  "diff_sha256" char(64) NOT NULL,
  "review_state" varchar(24) DEFAULT 'pending' NOT NULL,
  "reviewed_by" uuid REFERENCES "users"("id"),
  "reviewed_at" timestamp with time zone,
  "review_note" text,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "curriculum_source_diffs_connector_idx"
  ON "curriculum_source_diffs" ("connector_id", "created_at");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "curriculum_source_diffs_review_idx"
  ON "curriculum_source_diffs" ("review_state", "created_at");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "curriculum_source_diffs_candidate_idx"
  ON "curriculum_source_diffs" ("candidate_version_id");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "curriculum_source_sync_events" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "connector_id" uuid NOT NULL REFERENCES "curriculum_source_connectors"("id") ON DELETE CASCADE,
  "run_id" uuid,
  "event_type" varchar(64) NOT NULL,
  "actor_id" uuid REFERENCES "users"("id"),
  "details" jsonb DEFAULT '{}'::jsonb NOT NULL,
  "correlation_id" varchar(128),
  "causation_id" varchar(128),
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "curriculum_source_sync_events_connector_idx"
  ON "curriculum_source_sync_events" ("connector_id", "created_at");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "curriculum_source_sync_events_run_idx"
  ON "curriculum_source_sync_events" ("run_id");
