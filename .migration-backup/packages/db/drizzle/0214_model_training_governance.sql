-- Model Training Operationalization — durable training-data governance,
-- base-model registry and campaign domain (Phases 2–4).
--
-- Truth rules: training eligibility is evidence (class + frozen license
-- snapshot + dated human grant), never inference; synchronized curriculum
-- is NOT training data and the sync pipeline writes nothing here; manifest
-- versions/shards/reports are content-addressed and insert-only; approval
-- names exactly what the approver saw; revocation tombstones a source for
-- all future manifests; campaign status follows the closed transition map
-- in @aivo/aivo-intelligence-contracts and training never executes inside
-- an API service process.
CREATE TABLE IF NOT EXISTS "training_sources" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "source_key" varchar(64) NOT NULL,
  "source_class" varchar(32) NOT NULL,
  "title" text NOT NULL,
  "rights_holder" text NOT NULL,
  "license_identifier" varchar(64) NOT NULL,
  "license_snapshot" jsonb NOT NULL,
  "agreement_reference" varchar(255),
  "provenance" jsonb NOT NULL,
  "curriculum_source_id" uuid REFERENCES "curriculum_sources"("id"),
  "data_origin" varchar(16) NOT NULL,
  "tombstoned" boolean DEFAULT false NOT NULL,
  "created_by" uuid NOT NULL REFERENCES "users"("id"),
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "training_sources_source_key_uq"
  ON "training_sources" ("source_key");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "training_sources_class_idx"
  ON "training_sources" ("source_class", "tombstoned");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "training_use_grants" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "source_id" uuid NOT NULL REFERENCES "training_sources"("id") ON DELETE CASCADE,
  "scope" jsonb NOT NULL,
  "evidence_reference" varchar(255) NOT NULL,
  "granted_by" uuid NOT NULL REFERENCES "users"("id"),
  "granted_at" timestamp with time zone DEFAULT now() NOT NULL,
  "expires_on" date,
  "revoked_at" timestamp with time zone,
  "revoked_by" uuid REFERENCES "users"("id"),
  "revoke_reason" text
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "training_use_grants_source_idx"
  ON "training_use_grants" ("source_id", "revoked_at");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "training_dataset_manifests" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "dataset_name" varchar(64) NOT NULL,
  "version" integer NOT NULL,
  "manifest_digest" char(71),
  "data_origin" varchar(16) NOT NULL,
  "status" varchar(16) DEFAULT 'draft' NOT NULL,
  "storage_uri" text,
  "stats" jsonb,
  "contains_revoked_source" boolean DEFAULT false NOT NULL,
  "built_at" timestamp with time zone,
  "created_by" uuid NOT NULL REFERENCES "users"("id"),
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "training_dataset_manifests_name_version_uq"
  ON "training_dataset_manifests" ("dataset_name", "version");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "training_dataset_manifests_status_idx"
  ON "training_dataset_manifests" ("status");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "training_dataset_manifest_sources" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "manifest_id" uuid NOT NULL REFERENCES "training_dataset_manifests"("id") ON DELETE CASCADE,
  "source_id" uuid NOT NULL REFERENCES "training_sources"("id"),
  "weight" numeric(8, 5),
  "document_count" bigint,
  "token_count" bigint,
  "license_snapshot" jsonb NOT NULL,
  "grant_id" uuid REFERENCES "training_use_grants"("id")
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "training_dataset_manifest_sources_uq"
  ON "training_dataset_manifest_sources" ("manifest_id", "source_id");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "training_dataset_shards" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "manifest_id" uuid NOT NULL REFERENCES "training_dataset_manifests"("id") ON DELETE CASCADE,
  "shard_index" integer NOT NULL,
  "sha256" char(64) NOT NULL,
  "byte_size" bigint NOT NULL,
  "document_count" bigint,
  "token_count" bigint,
  "storage_key" text NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "training_dataset_shards_manifest_index_uq"
  ON "training_dataset_shards" ("manifest_id", "shard_index");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "training_dataset_reports" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "manifest_id" uuid NOT NULL REFERENCES "training_dataset_manifests"("id") ON DELETE CASCADE,
  "report_kind" varchar(24) NOT NULL,
  "report_digest" char(71) NOT NULL,
  "status" varchar(16) NOT NULL,
  "summary" jsonb NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "training_dataset_reports_manifest_kind_uq"
  ON "training_dataset_reports" ("manifest_id", "report_kind");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "training_dataset_approvals" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "manifest_id" uuid NOT NULL REFERENCES "training_dataset_manifests"("id") ON DELETE CASCADE,
  "decision" varchar(16) NOT NULL,
  "decided_by" uuid NOT NULL REFERENCES "users"("id"),
  "decided_at" timestamp with time zone DEFAULT now() NOT NULL,
  "manifest_digest_seen" char(71) NOT NULL,
  "report_digests_seen" jsonb NOT NULL,
  "reason" text
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "training_dataset_approvals_manifest_idx"
  ON "training_dataset_approvals" ("manifest_id");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "training_source_revocations" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "source_id" uuid NOT NULL REFERENCES "training_sources"("id") ON DELETE CASCADE,
  "revoked_by" uuid NOT NULL REFERENCES "users"("id"),
  "revoked_at" timestamp with time zone DEFAULT now() NOT NULL,
  "reason" text NOT NULL
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "training_source_revocations_source_idx"
  ON "training_source_revocations" ("source_id");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "synthetic_generation_runs" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "source_id" uuid NOT NULL REFERENCES "training_sources"("id") ON DELETE CASCADE,
  "generating_model" varchar(128) NOT NULL,
  "generation_prompt_version" varchar(128) NOT NULL,
  "source_curriculum_version_ids" jsonb,
  "reviewer_state_counts" jsonb NOT NULL,
  "license_basis" varchar(255) NOT NULL,
  "safety_verdict" jsonb NOT NULL,
  "item_count" bigint NOT NULL,
  "created_by" uuid NOT NULL REFERENCES "users"("id"),
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "synthetic_generation_runs_source_idx"
  ON "synthetic_generation_runs" ("source_id");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "base_model_registry" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "model_ref" varchar(255) NOT NULL,
  "display_name" text NOT NULL,
  "weights_digest" char(71),
  "license_identifier" varchar(64) NOT NULL,
  "terms" jsonb NOT NULL,
  "provenance" jsonb NOT NULL,
  "status" varchar(16) DEFAULT 'candidate' NOT NULL,
  "evaluation_report" jsonb,
  "evaluation_report_digest" char(71),
  "approved_by" uuid REFERENCES "users"("id"),
  "approved_at" timestamp with time zone,
  "rejection_reason" text,
  "created_by" uuid NOT NULL REFERENCES "users"("id"),
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "base_model_registry_model_ref_uq"
  ON "base_model_registry" ("model_ref");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "training_campaigns" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "campaign_name" varchar(64) NOT NULL,
  "family_member" varchar(32) NOT NULL,
  "model_version" varchar(64) NOT NULL,
  "track" varchar(8) NOT NULL,
  "base_model_id" uuid REFERENCES "base_model_registry"("id"),
  "config" jsonb NOT NULL,
  "config_digest" char(71) NOT NULL,
  "eval_suite_version" varchar(64) NOT NULL,
  "code_sha" char(40) NOT NULL,
  "status" varchar(16) DEFAULT 'draft' NOT NULL,
  "priority" integer DEFAULT 0 NOT NULL,
  "claimed_by" varchar(128),
  "lease_expires_at" timestamp with time zone,
  "attempt" integer DEFAULT 0 NOT NULL,
  "max_attempts" integer DEFAULT 3 NOT NULL,
  "checkpoint" jsonb,
  "artifact_digest" char(71),
  "receipt" jsonb,
  "receipt_digest" char(71),
  "scorecard" jsonb,
  "failure_reason" text,
  "created_by" uuid NOT NULL REFERENCES "users"("id"),
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "approved_by" uuid REFERENCES "users"("id"),
  "approved_at" timestamp with time zone,
  "cancelled_by" uuid REFERENCES "users"("id"),
  "cancelled_at" timestamp with time zone,
  "cancel_reason" text,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL,
  -- Two-person rule: a campaign's approver must not be its author.
  CONSTRAINT "training_campaigns_two_person_ck"
    CHECK ("approved_by" IS NULL OR "approved_by" <> "created_by")
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "training_campaigns_name_uq"
  ON "training_campaigns" ("campaign_name");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "training_campaigns_status_idx"
  ON "training_campaigns" ("status", "priority");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "training_campaigns_family_idx"
  ON "training_campaigns" ("family_member", "status");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "training_campaign_manifests" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "campaign_id" uuid NOT NULL REFERENCES "training_campaigns"("id") ON DELETE CASCADE,
  "manifest_id" uuid NOT NULL REFERENCES "training_dataset_manifests"("id"),
  "role" varchar(24) NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "training_campaign_manifests_uq"
  ON "training_campaign_manifests" ("campaign_id", "manifest_id", "role");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "training_campaign_events" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "campaign_id" uuid NOT NULL REFERENCES "training_campaigns"("id") ON DELETE CASCADE,
  "from_status" varchar(16),
  "to_status" varchar(16) NOT NULL,
  "actor" varchar(160) NOT NULL,
  "reason" text,
  "details" jsonb,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "training_campaign_events_campaign_idx"
  ON "training_campaign_events" ("campaign_id", "created_at");
