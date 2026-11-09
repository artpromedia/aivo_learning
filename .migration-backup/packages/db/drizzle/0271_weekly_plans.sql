-- ============================================================================
-- CC-14 / D07 (2026-09-17) — direct weekly lesson plans.
-- ============================================================================
-- The teacher's "this week we're working on…" layer for homeschool,
-- out-of-school and no-LMS classes — a complete operating mode with no LMS
-- connection, provider grant, external course id or fictitious enrollment.
--
-- States: PROCESSING | NEEDS_CORRECTION | READY | CONFLICT | SUPERSEDED |
-- WITHDRAWN. ACTIVE / SCHEDULED / EXPIRED are computed from the week window
-- at read time, so future plans activate at their effective boundary without
-- a job and expired plans can never render as current. Ordinary save +
-- successful validation activates the revision without teacher approval;
-- overlaps resolve by an EXPLICIT pick, never latest-timestamp-wins.
-- ============================================================================

CREATE TABLE "weekly_plans" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "tenant_id" uuid NOT NULL REFERENCES "tenants"("id"),
  "created_by" uuid NOT NULL REFERENCES "users"("id"),
  "scope_type" varchar(16) NOT NULL,
  "scope_id" uuid NOT NULL,
  "subject" varchar(64) NOT NULL,
  "curriculum_version_id" uuid REFERENCES "curriculum_versions"("id"),
  "document_id" uuid REFERENCES "curriculum_documents"("id"),
  "source_fingerprint" varchar(80),
  "timezone" varchar(64) NOT NULL DEFAULT 'UTC',
  "week_start" date,
  "week_end" date,
  "objectives" jsonb NOT NULL DEFAULT '[]'::jsonb,
  "resource_links" jsonb NOT NULL DEFAULT '[]'::jsonb,
  "state" varchar(24) NOT NULL DEFAULT 'PROCESSING',
  "needs_correction" jsonb NOT NULL DEFAULT '{}'::jsonb,
  "conflict_with_id" uuid,
  "revision" integer NOT NULL DEFAULT 1,
  "status_events" jsonb NOT NULL DEFAULT '[]'::jsonb,
  "created_at" timestamp with time zone NOT NULL DEFAULT now(),
  "updated_at" timestamp with time zone NOT NULL DEFAULT now(),
  CONSTRAINT "weekly_plans_scope_type_chk" CHECK ("scope_type" IN ('LEARNER', 'CLASSROOM')),
  CONSTRAINT "weekly_plans_state_chk" CHECK (
    "state" IN ('PROCESSING', 'NEEDS_CORRECTION', 'READY', 'CONFLICT', 'SUPERSEDED', 'WITHDRAWN')
  )
);

CREATE INDEX "weekly_plans_scope_idx"
  ON "weekly_plans" ("tenant_id", "scope_type", "scope_id", "subject", "week_start");
CREATE INDEX "weekly_plans_state_idx" ON "weekly_plans" ("tenant_id", "state");
CREATE INDEX "weekly_plans_document_idx" ON "weekly_plans" ("document_id");
