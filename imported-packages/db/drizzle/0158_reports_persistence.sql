-- reports-svc durable persistence (replaces the serviceRuntimeState JSONB
-- snapshot): per-run rows with optimistic locking, schedules, result cache,
-- and atomic per-tenant daily quota counters. Artifact bytes live in object
-- storage; runs keep artifact_ref + artifact_checksum only.
--
-- An earlier service-local draft (services/reports-svc/src/db/migrations/
-- 0001_reports.sql) was never wired to a migration runner, but it used the
-- same table names — hence the ADD COLUMN IF NOT EXISTS hardening below.
CREATE TABLE IF NOT EXISTS "report_runs" (
  "id" varchar(64) PRIMARY KEY NOT NULL,
  "tenant_id" varchar(128),
  "report_id" varchar(128) NOT NULL,
  "format" varchar(16) NOT NULL,
  "params" jsonb DEFAULT '{}'::jsonb NOT NULL,
  "status" varchar(16) NOT NULL,
  "row_count" integer,
  "error" text,
  "lineage" jsonb,
  "cache_key" varchar(64) NOT NULL,
  "cached" boolean DEFAULT false NOT NULL,
  "requested_by" varchar(128) NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "completed_at" timestamp with time zone,
  "artifact_ref" text,
  "artifact_checksum" varchar(64),
  "artifact_content_type" varchar(128),
  "artifact_extension" varchar(16),
  "version" integer DEFAULT 1 NOT NULL
);
--> statement-breakpoint
ALTER TABLE "report_runs" ADD COLUMN IF NOT EXISTS "lineage" jsonb;
--> statement-breakpoint
ALTER TABLE "report_runs" ADD COLUMN IF NOT EXISTS "artifact_ref" text;
--> statement-breakpoint
ALTER TABLE "report_runs" ADD COLUMN IF NOT EXISTS "artifact_checksum" varchar(64);
--> statement-breakpoint
ALTER TABLE "report_runs" ADD COLUMN IF NOT EXISTS "artifact_content_type" varchar(128);
--> statement-breakpoint
ALTER TABLE "report_runs" ADD COLUMN IF NOT EXISTS "artifact_extension" varchar(16);
--> statement-breakpoint
ALTER TABLE "report_runs" ADD COLUMN IF NOT EXISTS "version" integer DEFAULT 1 NOT NULL;
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_report_runs_tenant_created" ON "report_runs" ("tenant_id","created_at");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_report_runs_cache_key" ON "report_runs" ("cache_key");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "report_schedules" (
  "id" varchar(64) PRIMARY KEY NOT NULL,
  "tenant_id" varchar(128),
  "report_id" varchar(128) NOT NULL,
  "params" jsonb DEFAULT '{}'::jsonb NOT NULL,
  "cron" varchar(64) NOT NULL,
  "recipients" jsonb DEFAULT '[]'::jsonb NOT NULL,
  "format" varchar(16) NOT NULL,
  "created_by" varchar(128) NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "last_run_at" timestamp with time zone,
  "version" integer DEFAULT 1 NOT NULL
);
--> statement-breakpoint
ALTER TABLE "report_schedules" ADD COLUMN IF NOT EXISTS "version" integer DEFAULT 1 NOT NULL;
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_report_schedules_tenant" ON "report_schedules" ("tenant_id");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "report_result_cache" (
  "cache_key" varchar(64) PRIMARY KEY NOT NULL,
  "run_id" varchar(64) NOT NULL,
  "expires_at" timestamp with time zone NOT NULL
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_report_result_cache_expires" ON "report_result_cache" ("expires_at");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "report_daily_quota" (
  "tenant_id" varchar(128) NOT NULL,
  "day" varchar(10) NOT NULL,
  "count" integer DEFAULT 0 NOT NULL,
  CONSTRAINT "report_daily_quota_tenant_id_day_pk" PRIMARY KEY ("tenant_id","day")
);
