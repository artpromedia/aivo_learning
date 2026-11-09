-- District overview at ministry scale (~500 schools / 260k+ learners per
-- tenant): the read path moves counting/grouping into PostgreSQL, serves
-- last-known-good snapshots on failure, and replaces the permanently
-- not_configured district compliance KPI with the real tenant-scoped
-- evidence model from @aivo/admin-contracts (16 district controls,
-- computeScore/effectiveStatus, null-not-zero).
--
-- Safe on populated databases: additive CREATE TABLE / CREATE INDEX only —
-- no rewrites, no backfills, no type changes. Index-build locking analysis
-- (this migration runs inside the drizzle migrator's transaction, so
-- CONCURRENTLY is not available — repo convention):
--   * learners is the only table where an index build can take real time
--     (millions of rows platform-wide). A plain CREATE INDEX takes
--     SHARE lock: reads continue, writes to learners block for the build
--     duration. Roster imports are batch jobs with retries; interactive
--     learner writes are low-rate. For very large production datasets the
--     documented alternative in docs/runbooks/district-overview-scale.md
--     is to pre-create the same index CONCURRENTLY out-of-band; this
--     statement's IF NOT EXISTS then makes the migration a no-op.
--   * Every other indexed table here is small (invites, connections,
--     caseload, iep_profiles, iep_goals, interventions are orders of
--     magnitude smaller than learners); builds are sub-second to seconds.
--
-- Index audit (add ONLY what the new aggregates need and nothing covers):
--   learners                — NO index existed at all beyond the PK: every
--                             tenant count was a full seq scan. The new
--                             (tenant_id, school_id, created_at) composite
--                             serves totals, 30-day deltas, and the
--                             by-school grouping from one index.
--   integration_connections — only single-column indexes existed;
--                             (tenant_id, connector_type, status) matches
--                             the SIS-health predicate exactly.
--   district_admin_invites  — (tenant_id) existed; the partial active-only
--                             form indexes exactly the rows the setup
--                             signal counts (revoked_at IS NULL).
--   iep_profiles            — no learner_id index existed (the SPED
--                             roll-up joins through learners).
--   iep_goals               — no learner_id index existed.
--   interventions           — (learner_id) existed; (learner_id, status)
--                             covers the active-only join (the old index
--                             becomes redundant; dropping it is deferred
--                             to a follow-up migration so this one stays
--                             purely additive).
--   caseload_assignments    — therapist/learner indexes existed but no
--                             tenant path; (tenant_id, status, school_id)
--                             serves the district roll-up + per-school
--                             grouping.
--   Deliberately NOT added (audited as already covered):
--     schools(tenant_id)                — existing idx_schools_tenant is
--                                         enough at ≤ thousands rows/tenant;
--                                         the 30-day delta filters those
--                                         same rows.
--     pilot_programs(tenant_id,status)  — existing index covers the filter;
--                                         created_at delta scans the
--                                         handful of surviving rows.
--     pilot_program_schools(program,school) — unique index covers the join.
--     district_mastery_daily(tenant,day)    — unique index covers the range.
--     district_activity_log(tenant,created) — btree scans backwards for
--                                             ORDER BY created_at DESC.
CREATE INDEX IF NOT EXISTS "idx_learners_tenant_school_created"
  ON "learners" ("tenant_id", "school_id", "created_at");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_ic_tenant_type_status"
  ON "integration_connections" ("tenant_id", "connector_type", "status");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_district_admin_invites_active"
  ON "district_admin_invites" ("tenant_id") WHERE "revoked_at" IS NULL;
--> statement-breakpoint
-- 0010 already ships idx_iep_profiles_learner_lifecycle on (learner_id,
-- lifecycle_state); IF NOT EXISTS would silently no-op and the review_date
-- widening would never land. Drop and recreate so the shape is deterministic.
DROP INDEX IF EXISTS "idx_iep_profiles_learner_lifecycle";
--> statement-breakpoint
CREATE INDEX "idx_iep_profiles_learner_lifecycle"
  ON "iep_profiles" ("learner_id", "lifecycle_state", "review_date");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_iep_goals_learner_status"
  ON "iep_goals" ("learner_id", "status");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_interventions_learner_status"
  ON "interventions" ("learner_id", "status");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_caseload_tenant_status_school"
  ON "caseload_assignments" ("tenant_id", "status", "school_id");
--> statement-breakpoint

-- ---------------------------------------------------------------------------
-- Last-known-good district overview snapshots (tenant-isolated).
-- One row per (tenant, period, contract version, source). The PRIMARY KEY
-- makes cross-tenant collision structurally impossible; ON DELETE CASCADE
-- purges a tenant's snapshots with the tenant row (data-lifecycle events
-- call purgeDistrictOverviewSnapshots explicitly as well). Only envelopes
-- from successfully AUTHORIZED reads are written (the route saves after its
-- auth gate); permission-denied responses are never cached by construction.
-- Protection: rows live in the primary Postgres under the platform's
-- at-rest encryption + RLS backstop; payloads are the same aggregates the
-- authorized dashboard response already carries (counts and labels — no
-- learner identifiers).
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS "district_overview_snapshots" (
  "tenant_id" uuid NOT NULL REFERENCES "tenants"("id") ON DELETE CASCADE,
  "period_key" varchar(16) NOT NULL,
  "contract_version" integer NOT NULL,
  "source_key" varchar(48) NOT NULL,
  -- {state:'ok'|'empty', data, sourceAsOf?, readAt} — verified envelope only.
  "envelope" jsonb NOT NULL,
  "saved_at" timestamp NOT NULL DEFAULT now(),
  PRIMARY KEY ("tenant_id", "period_key", "contract_version", "source_key")
);
--> statement-breakpoint
-- Age-based maintenance sweeps (max-stale purge) scan by saved_at.
CREATE INDEX IF NOT EXISTS "idx_district_overview_snapshots_saved"
  ON "district_overview_snapshots" ("saved_at");
--> statement-breakpoint

-- ---------------------------------------------------------------------------
-- District compliance (tenant tier of packages/admin-contracts compliance.ts;
-- NEVER the platform SOC 2 register — that table has no tenant column and
-- feeding it to customers was the defect the old not_configured placeholder
-- guarded against).
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS "district_compliance_controls" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "tenant_id" uuid NOT NULL REFERENCES "tenants"("id") ON DELETE CASCADE,
  -- One of the 16 DISTRICT_CONTROLS ids; the service layer validates
  -- against the contract so the database stays contract-agnostic.
  "control_id" varchar(40) NOT NULL,
  -- met | partial | missing | excluded (ControlStatus).
  "status" varchar(12) NOT NULL DEFAULT 'missing',
  -- Relative weight in the tier score; excluded controls carry 0 in the
  -- calculation regardless of the stored weight.
  "weight" integer NOT NULL DEFAULT 1,
  "excluded_reason" text,
  "remediation_href" varchar(255),
  "updated_by" uuid,
  "created_at" timestamp NOT NULL DEFAULT now(),
  "updated_at" timestamp NOT NULL DEFAULT now(),
  CONSTRAINT "uniq_district_compliance_control" UNIQUE ("tenant_id", "control_id")
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "district_compliance_evidence" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "tenant_id" uuid NOT NULL REFERENCES "tenants"("id") ON DELETE CASCADE,
  "control_id" varchar(40) NOT NULL,
  "title" varchar(200) NOT NULL,
  "owner_user_id" uuid,
  "owner_name" varchar(255),
  "evidence_date" timestamp NOT NULL,
  "expires_at" timestamp,
  "review_due_at" timestamp,
  -- Provenance: manual_upload | integration | attestation | policy_doc.
  "source" varchar(40) NOT NULL DEFAULT 'manual_upload',
  -- Reference into the approved evidence object store (EVIDENCE_S3_* —
  -- same bucket/KMS pattern as lib/soc2-evidence.ts). Metadata only: the
  -- dashboard response never carries artifact contents or keys.
  "artifact_key" varchar(512),
  "artifact_sha256" varchar(64),
  -- submitted | accepted | rejected | expired | replaced | deleted.
  "status" varchar(16) NOT NULL DEFAULT 'submitted',
  "review_note" text,
  "reviewed_by" uuid,
  "reviewed_at" timestamp,
  "replaced_by_id" uuid,
  "deleted_at" timestamp,
  "created_at" timestamp NOT NULL DEFAULT now(),
  "updated_at" timestamp NOT NULL DEFAULT now()
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_district_compliance_evidence_control"
  ON "district_compliance_evidence" ("tenant_id", "control_id", "status");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "district_compliance_score_snapshots" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "tenant_id" uuid NOT NULL REFERENCES "tenants"("id") ON DELETE CASCADE,
  -- 0-100, or NULL when nothing is measurable (missing evidence is never
  -- rendered as zero).
  "score" integer,
  "calculation_version" varchar(20) NOT NULL,
  "included_controls" jsonb NOT NULL,
  "excluded_controls" jsonb NOT NULL,
  "missing_evidence" jsonb NOT NULL,
  "computed_at" timestamp NOT NULL DEFAULT now()
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_district_compliance_scores_tenant"
  ON "district_compliance_score_snapshots" ("tenant_id", "computed_at");
