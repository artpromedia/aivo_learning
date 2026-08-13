-- Migration-run lifecycle machinery (@aivo/db packages/db/src/schema/sped-iep-migration.ts).
--
-- Adds the run lifecycle head, its conflict queue, and the immutable
-- apply/rollback receipt trail. The source-adapter transforms themselves
-- are out of scope (documented in the schema file); this is only the
-- run/conflict/receipt bookkeeping. sped_id_mappings (0217) already carries
-- the deterministic source-id -> canonical-id trace an applied run writes.
CREATE TABLE IF NOT EXISTS "sped_migration_runs" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "tenant_id" uuid NOT NULL,
  "district_id" uuid,
  "source_system" varchar(80) NOT NULL,
  "state" varchar(30) DEFAULT 'created' NOT NULL,
  "dry_run" boolean DEFAULT true NOT NULL,
  "source_files" jsonb DEFAULT '[]'::jsonb NOT NULL,
  "tallies" jsonb DEFAULT '{}'::jsonb NOT NULL,
  "reconciliation_report_ref" text,
  "signed_by" uuid,
  "signed_at" timestamp with time zone,
  "applied_at" timestamp with time zone,
  "rollback_ref" text,
  "rolled_back_at" timestamp with time zone,
  "rolled_back_reason" text,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "created_by" uuid,
  "source" varchar(30) DEFAULT 'human_entry' NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_by" uuid,
  "data_classification" varchar(40) DEFAULT 'operational_aggregate' NOT NULL,
  "retention_class" varchar(40) DEFAULT 'operational_retention' NOT NULL
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "sped_migration_runs_tenant_state_idx"
  ON "sped_migration_runs" ("tenant_id", "state");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "sped_migration_runs_district_idx"
  ON "sped_migration_runs" ("tenant_id", "district_id");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "sped_migration_conflicts" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "tenant_id" uuid NOT NULL,
  "run_id" uuid NOT NULL REFERENCES "sped_migration_runs"("id"),
  "kind" varchar(40) NOT NULL,
  "source_table" varchar(120),
  "source_id" varchar(160),
  "description" text NOT NULL,
  "detail" jsonb DEFAULT '{}'::jsonb NOT NULL,
  "state" varchar(20) DEFAULT 'open' NOT NULL,
  "resolution" varchar(60),
  "resolved_reason" text,
  "resolved_by" uuid,
  "resolved_at" timestamp with time zone,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "created_by" uuid,
  "source" varchar(30) DEFAULT 'human_entry' NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_by" uuid,
  "data_classification" varchar(40) DEFAULT 'operational_aggregate' NOT NULL,
  "retention_class" varchar(40) DEFAULT 'operational_retention' NOT NULL
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "sped_migration_conflicts_run_idx"
  ON "sped_migration_conflicts" ("run_id", "state");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "sped_migration_conflicts_tenant_idx"
  ON "sped_migration_conflicts" ("tenant_id", "state");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "sped_migration_receipts" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "tenant_id" uuid NOT NULL,
  "district_id" uuid,
  "run_id" uuid NOT NULL REFERENCES "sped_migration_runs"("id"),
  "run_state" varchar(30) NOT NULL,
  "source_system" varchar(80) NOT NULL,
  "source_files" jsonb DEFAULT '[]'::jsonb NOT NULL,
  "tallies" jsonb DEFAULT '{}'::jsonb NOT NULL,
  "conflict_summary" jsonb DEFAULT '{}'::jsonb NOT NULL,
  "dry_run" boolean NOT NULL,
  "reconciliation_report_ref" text,
  "signed_by" uuid,
  "signed_at" timestamp with time zone,
  "rollback_ref" text,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "created_by" uuid,
  "source" varchar(30) DEFAULT 'human_entry' NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_by" uuid,
  "data_classification" varchar(40) DEFAULT 'operational_aggregate' NOT NULL,
  "retention_class" varchar(40) DEFAULT 'operational_retention' NOT NULL
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "sped_migration_receipts_run_idx"
  ON "sped_migration_receipts" ("run_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "sped_migration_receipts_tenant_idx"
  ON "sped_migration_receipts" ("tenant_id", "created_at");
