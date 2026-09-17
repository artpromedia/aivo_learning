-- ============================================================================
-- CC-01 / D01 (2026-09-17) — platform LMS provider registry.
-- ============================================================================
-- Versioned provider definitions consumed by every catalog/OAuth/job/UI
-- surface. A row configures an instance of an INSTALLED contract-tested
-- adapter family — publishing a name or URL never installs a vendor.
-- Credentials are write-only secret reference NAMES; published versions are
-- immutable snapshots; `version` is optimistic concurrency. Built-in
-- providers are backfilled lazily by integration-svc with their historical
-- connector ids, so existing connection identity is untouched.
-- ============================================================================

CREATE TABLE "integration_providers" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "canonical_id" varchar(64) NOT NULL,
  "display_name" varchar(120) NOT NULL,
  "adapter_family" varchar(64) NOT NULL,
  "adapter_version" varchar(40),
  "auth_type" varchar(32) NOT NULL DEFAULT 'oauth2',
  "config_schema" jsonb NOT NULL DEFAULT '[]'::jsonb,
  "capabilities" jsonb NOT NULL DEFAULT '[]'::jsonb,
  "required_scopes" jsonb NOT NULL DEFAULT '[]'::jsonb,
  "approved_origins" jsonb NOT NULL DEFAULT '[]'::jsonb,
  "secret_refs" jsonb NOT NULL DEFAULT '[]'::jsonb,
  "health_test_policy" jsonb NOT NULL DEFAULT '{}'::jsonb,
  "availability" jsonb NOT NULL DEFAULT '{"mode":"all","tenantIds":[]}'::jsonb,
  "lifecycle" varchar(24) NOT NULL DEFAULT 'DRAFT',
  "version" integer NOT NULL DEFAULT 1,
  "published_version_id" uuid,
  "builtin" boolean NOT NULL DEFAULT false,
  "status_events" jsonb NOT NULL DEFAULT '[]'::jsonb,
  "created_by" uuid,
  "created_at" timestamp with time zone NOT NULL DEFAULT now(),
  "updated_at" timestamp with time zone NOT NULL DEFAULT now(),
  CONSTRAINT "integration_providers_lifecycle_chk" CHECK (
    "lifecycle" IN ('DRAFT', 'NEEDS_CONFIGURATION', 'TEST_FAILED', 'VALIDATED', 'PUBLISHED', 'PAUSED', 'RETIRED')
  )
);
CREATE UNIQUE INDEX "integration_providers_canonical_uq" ON "integration_providers" ("canonical_id");
CREATE INDEX "integration_providers_lifecycle_idx" ON "integration_providers" ("lifecycle");

CREATE TABLE "integration_provider_versions" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "provider_id" uuid NOT NULL REFERENCES "integration_providers"("id") ON DELETE CASCADE,
  "version" integer NOT NULL,
  "snapshot" jsonb NOT NULL,
  "published_by" uuid,
  "published_at" timestamp with time zone NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX "integration_provider_versions_uq" ON "integration_provider_versions" ("provider_id", "version");

CREATE TABLE "integration_provider_test_receipts" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "provider_id" uuid NOT NULL REFERENCES "integration_providers"("id") ON DELETE CASCADE,
  "version" integer NOT NULL,
  "outcome" varchar(16) NOT NULL,
  "checks" jsonb NOT NULL DEFAULT '[]'::jsonb,
  "correlation_id" varchar(64) NOT NULL,
  "ran_by" uuid,
  "ran_at" timestamp with time zone NOT NULL DEFAULT now()
);
CREATE INDEX "integration_provider_receipts_provider_idx"
  ON "integration_provider_test_receipts" ("provider_id", "ran_at");
