-- District/school baseline requirement policy templates (ADR 0014).
--
-- Versioned org-authored requirement templates; activation stamps
-- district-sourced rows into in-scope learners' requirement sets (new set
-- version per learner). ACTIVE templates are immutable (edits = version+1
-- with supersedes lineage). Parents can never waive/remove district rows.
--
-- Additive only.

CREATE TABLE IF NOT EXISTS "baseline_policy_templates" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "tenant_id" uuid NOT NULL REFERENCES "tenants"("id"),
  "scope" varchar(16) NOT NULL DEFAULT 'district',
  "scope_ref" varchar(120),
  "name" varchar(160) NOT NULL,
  "version" integer NOT NULL DEFAULT 1,
  "status" varchar(16) NOT NULL DEFAULT 'draft',
  "rules" jsonb NOT NULL DEFAULT '[]'::jsonb,
  "waiver_rules" jsonb NOT NULL DEFAULT '{}'::jsonb,
  "due_defaults" jsonb NOT NULL DEFAULT '{}'::jsonb,
  "escalation" jsonb NOT NULL DEFAULT '{}'::jsonb,
  "effective_from" timestamp with time zone,
  "effective_to" timestamp with time zone,
  "created_by" uuid REFERENCES "users"("id"),
  "activated_by" uuid REFERENCES "users"("id"),
  "activated_at" timestamp with time zone,
  "supersedes_id" uuid,
  "policy_hash" varchar(80) NOT NULL,
  "created_at" timestamp with time zone NOT NULL DEFAULT now(),
  "updated_at" timestamp with time zone NOT NULL DEFAULT now(),
  CONSTRAINT "baseline_policy_templates_scope_chk" CHECK (
    "scope" IN ('district', 'school', 'programme')
  ),
  CONSTRAINT "baseline_policy_templates_status_chk" CHECK (
    "status" IN ('draft', 'active', 'superseded', 'archived')
  )
);
CREATE UNIQUE INDEX IF NOT EXISTS "baseline_policy_templates_name_version_uq"
  ON "baseline_policy_templates" ("tenant_id", "scope", "name", "version");
CREATE UNIQUE INDEX IF NOT EXISTS "baseline_policy_templates_active_uq"
  ON "baseline_policy_templates" ("tenant_id", "scope", "name") WHERE status = 'active';
CREATE INDEX IF NOT EXISTS "baseline_policy_templates_tenant_idx"
  ON "baseline_policy_templates" ("tenant_id", "status");

ALTER TABLE "baseline_policy_templates" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS baseline_policy_templates_tenant_isolation ON "baseline_policy_templates";
CREATE POLICY baseline_policy_templates_tenant_isolation ON "baseline_policy_templates"
  USING (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid)
  WITH CHECK (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid);
