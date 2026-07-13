-- status-page-svc durable persistence (replaces the serviceRuntimeState JSONB
-- snapshot): one row per component/incident/update/maintenance/subscriber,
-- with optimistic-locking version columns on PATCHable entities.
--
-- An earlier service-local draft (services/status-page-svc/src/db/migrations/
-- 0001_status_page.sql) was never wired to a migration runner, but it used the
-- same names for status_components/status_incidents — hence the
-- ADD COLUMN IF NOT EXISTS hardening below.
CREATE TABLE IF NOT EXISTS "status_components" (
  "id" varchar(64) PRIMARY KEY NOT NULL,
  "name" text NOT NULL,
  "description" text DEFAULT '' NOT NULL,
  "component_group" varchar(128) DEFAULT 'General' NOT NULL,
  "status" varchar(32) DEFAULT 'operational' NOT NULL,
  "depends_on" jsonb DEFAULT '[]'::jsonb NOT NULL,
  "affected_tenants" jsonb DEFAULT '[]'::jsonb NOT NULL,
  "display_order" integer DEFAULT 0 NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL,
  "version" integer DEFAULT 1 NOT NULL
);
--> statement-breakpoint
ALTER TABLE "status_components" ADD COLUMN IF NOT EXISTS "version" integer DEFAULT 1 NOT NULL;
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "status_incidents" (
  "id" varchar(64) PRIMARY KEY NOT NULL,
  "title" text NOT NULL,
  "lifecycle" varchar(24) NOT NULL,
  "impact" varchar(16) NOT NULL,
  "affected_component_ids" jsonb DEFAULT '[]'::jsonb NOT NULL,
  "affected_tenants" jsonb DEFAULT '[]'::jsonb NOT NULL,
  "postmortem_url" text,
  "created_by" varchar(128) NOT NULL,
  "auto_created" boolean DEFAULT false NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL,
  "resolved_at" timestamp with time zone,
  "version" integer DEFAULT 1 NOT NULL
);
--> statement-breakpoint
ALTER TABLE "status_incidents" ADD COLUMN IF NOT EXISTS "version" integer DEFAULT 1 NOT NULL;
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_status_incidents_lifecycle_created" ON "status_incidents" ("lifecycle","created_at");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "status_incident_updates" (
  "id" varchar(64) PRIMARY KEY NOT NULL,
  "incident_id" varchar(64) NOT NULL,
  "lifecycle" varchar(24) NOT NULL,
  "body" text NOT NULL,
  "author" varchar(128) NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_status_incident_updates_incident" ON "status_incident_updates" ("incident_id","created_at");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "status_maintenances" (
  "id" varchar(64) PRIMARY KEY NOT NULL,
  "title" text NOT NULL,
  "description" text DEFAULT '' NOT NULL,
  "component_ids" jsonb DEFAULT '[]'::jsonb NOT NULL,
  "state" varchar(24) DEFAULT 'scheduled' NOT NULL,
  "scheduled_start" timestamp with time zone NOT NULL,
  "scheduled_end" timestamp with time zone NOT NULL,
  "notify_lead_minutes" integer DEFAULT 60 NOT NULL,
  "created_by" varchar(128) NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "version" integer DEFAULT 1 NOT NULL
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "status_subscribers" (
  "id" varchar(64) PRIMARY KEY NOT NULL,
  "channel" varchar(16) NOT NULL,
  "target" text NOT NULL,
  "component_ids" jsonb DEFAULT '[]'::jsonb NOT NULL,
  "tenant_id" varchar(128),
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "tenant_key" varchar(128) DEFAULT '' NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "uq_status_subscribers_channel_target" ON "status_subscribers" ("channel","target","tenant_key");
