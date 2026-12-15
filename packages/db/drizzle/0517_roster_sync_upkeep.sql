-- D20 Phase B Proposal 4: nightly roster upkeep schedules & reconcile/soft-delete tracking.
-- Additive migration; existing rows get absent_consecutive_runs = 0 and last_seen_run_id = NULL.

ALTER TABLE "roster_entity_links"
  ADD COLUMN IF NOT EXISTS "last_seen_run_id" uuid,
  ADD COLUMN IF NOT EXISTS "absent_consecutive_runs" integer NOT NULL DEFAULT 0;

CREATE TABLE IF NOT EXISTS "roster_sync_schedules" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "tenant_id" uuid NOT NULL REFERENCES "tenants"("id") ON DELETE CASCADE,
  "connection_id" uuid NOT NULL UNIQUE REFERENCES "integration_connections"("id") ON DELETE CASCADE,
  "enabled" boolean NOT NULL DEFAULT true,
  "cadence_hours" integer NOT NULL DEFAULT 24 CHECK ("cadence_hours" >= 1 AND "cadence_hours" <= 168),
  "next_run_at" timestamptz NOT NULL DEFAULT now(),
  "last_run_at" timestamptz,
  "last_run_status" text,
  "last_summary" jsonb NOT NULL DEFAULT '{}'::jsonb,
  "consecutive_failures" integer NOT NULL DEFAULT 0,
  "created_at" timestamptz NOT NULL DEFAULT now(),
  "updated_at" timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS "idx_roster_sync_schedules_due"
  ON "roster_sync_schedules" ("enabled", "next_run_at");

CREATE INDEX IF NOT EXISTS "idx_roster_sync_schedules_tenant"
  ON "roster_sync_schedules" ("tenant_id");
