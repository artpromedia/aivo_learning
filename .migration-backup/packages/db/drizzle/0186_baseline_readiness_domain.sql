-- Care-Team Baseline Readiness — canonical requirement domain (ADR 0014).
--
-- "Who must contribute before this learner's baseline may start or
-- finalize" becomes first-class, versioned, durable data owned by
-- assessment-svc instead of a web-only pure policy whose inputs production
-- never populated:
--
--   baseline_requirement_sets          one versioned policy per learner;
--                                      exactly one ACTIVE set (partial
--                                      unique); ACTIVE sets are immutable —
--                                      edits create version+1 with
--                                      supersedes lineage
--   baseline_requirements              the demanded (or tracked-optional)
--                                      contributions: evidence type +
--                                      member/role/discipline anchor +
--                                      required flag + waiver ledger
--   baseline_requirement_evidence_links  append-only attribution of the
--                                      canonical evidence row that satisfied
--                                      a requirement (never a completion
--                                      cache — the resolver re-derives)
--   baseline_readiness_snapshots       immutable projections that gate
--                                      decisions were actually made on
--                                      (baseline start / finalize / clone
--                                      recheck), replayable forever
--
-- adaptive_baseline_sessions gains the policy pin: requirement_set_id,
-- requirement_set_version, policy_hash, readiness_snapshot_id — finalize
-- re-evaluates the PINNED set, not whatever is active by then.
--
-- Backfill: every existing learner gets a v1 ACTIVE system-default set
-- ("primary parent assessment required; everyone else optional") so the
-- readiness resolver never faces a policy vacuum. Completion is NOT
-- backfilled — it is derived from canonical parent_assessments rows at
-- evaluation time, so nobody is marked complete without canonical proof.
--
-- Additive only. No legacy table is dropped or rewritten.

CREATE TABLE IF NOT EXISTS "baseline_requirement_sets" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "tenant_id" uuid NOT NULL REFERENCES "tenants"("id"),
  "learner_id" uuid NOT NULL REFERENCES "learners"("id"),
  "version" integer NOT NULL DEFAULT 1,
  "status" varchar(16) NOT NULL DEFAULT 'draft',
  "source" varchar(16) NOT NULL DEFAULT 'system',
  "source_scope_id" uuid,
  "start_gate" varchar(12) NOT NULL DEFAULT 'strict',
  "finalize_gate" varchar(12) NOT NULL DEFAULT 'strict',
  "allow_parent_waiver" boolean NOT NULL DEFAULT true,
  "effective_from" timestamp with time zone,
  "effective_to" timestamp with time zone,
  "created_by" uuid REFERENCES "users"("id"),
  "activated_by" uuid REFERENCES "users"("id"),
  "activated_at" timestamp with time zone,
  "supersedes_id" uuid,
  "policy_hash" varchar(80) NOT NULL,
  "created_at" timestamp with time zone NOT NULL DEFAULT now(),
  "updated_at" timestamp with time zone NOT NULL DEFAULT now(),
  CONSTRAINT "baseline_requirement_sets_status_chk" CHECK (
    "status" IN ('draft', 'active', 'superseded', 'archived')
  ),
  CONSTRAINT "baseline_requirement_sets_source_chk" CHECK (
    "source" IN ('system', 'parent', 'district', 'school', 'programme')
  ),
  CONSTRAINT "baseline_requirement_sets_start_gate_chk" CHECK (
    "start_gate" IN ('strict', 'advisory')
  ),
  CONSTRAINT "baseline_requirement_sets_finalize_gate_chk" CHECK (
    "finalize_gate" = 'strict'
  )
);
CREATE UNIQUE INDEX IF NOT EXISTS "baseline_requirement_sets_learner_version_uq"
  ON "baseline_requirement_sets" ("learner_id", "version");
CREATE UNIQUE INDEX IF NOT EXISTS "baseline_requirement_sets_learner_active_uq"
  ON "baseline_requirement_sets" ("learner_id") WHERE status = 'active';
CREATE INDEX IF NOT EXISTS "baseline_requirement_sets_tenant_idx"
  ON "baseline_requirement_sets" ("tenant_id", "status");
CREATE INDEX IF NOT EXISTS "baseline_requirement_sets_learner_idx"
  ON "baseline_requirement_sets" ("learner_id", "created_at");

CREATE TABLE IF NOT EXISTS "baseline_requirements" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "requirement_set_id" uuid NOT NULL REFERENCES "baseline_requirement_sets"("id") ON DELETE CASCADE,
  "learner_id" uuid NOT NULL REFERENCES "learners"("id"),
  "evidence_type" varchar(32) NOT NULL,
  "relationship_role" varchar(16),
  "relationship_id" uuid,
  "assessor_user_id" uuid,
  "requirement_scope" varchar(20) NOT NULL DEFAULT 'member_specific',
  "discipline" varchar(40),
  "subject" varchar(60),
  "required" boolean NOT NULL DEFAULT true,
  "due_at" timestamp with time zone,
  "source" varchar(16) NOT NULL DEFAULT 'parent',
  "waiver_allowed" boolean NOT NULL DEFAULT true,
  "waived_at" timestamp with time zone,
  "waived_by" uuid REFERENCES "users"("id"),
  "waiver_reason" varchar(500),
  "reinstated_at" timestamp with time zone,
  "created_at" timestamp with time zone NOT NULL DEFAULT now(),
  "updated_at" timestamp with time zone NOT NULL DEFAULT now(),
  CONSTRAINT "baseline_requirements_evidence_type_chk" CHECK (
    "evidence_type" IN (
      'parent_assessment', 'caregiver_assessment', 'teacher_assessment',
      'therapist_assessment', 'iep_document', 'support_plan',
      'other_authorized_evidence'
    )
  ),
  CONSTRAINT "baseline_requirements_scope_chk" CHECK (
    "requirement_scope" IN ('member_specific', 'role_any', 'discipline_any')
  ),
  CONSTRAINT "baseline_requirements_role_chk" CHECK (
    "relationship_role" IS NULL
    OR "relationship_role" IN ('parent', 'caregiver', 'teacher', 'therapist')
  ),
  CONSTRAINT "baseline_requirements_source_chk" CHECK (
    "source" IN ('system', 'parent', 'district', 'school', 'programme')
  )
);
CREATE INDEX IF NOT EXISTS "baseline_requirements_set_idx"
  ON "baseline_requirements" ("requirement_set_id");
CREATE INDEX IF NOT EXISTS "baseline_requirements_learner_idx"
  ON "baseline_requirements" ("learner_id", "evidence_type");
CREATE INDEX IF NOT EXISTS "baseline_requirements_relationship_idx"
  ON "baseline_requirements" ("relationship_id");

CREATE TABLE IF NOT EXISTS "baseline_requirement_evidence_links" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "requirement_id" uuid NOT NULL REFERENCES "baseline_requirements"("id") ON DELETE CASCADE,
  "canonical_source_type" varchar(40) NOT NULL,
  "canonical_source_id" varchar(160) NOT NULL,
  "source_instrument_version" varchar(60),
  "respondent_user_id" uuid,
  "relationship_id" uuid,
  "completed_at" timestamp with time zone,
  "validated_at" timestamp with time zone,
  "content_hash" varchar(80),
  "linked_at" timestamp with time zone NOT NULL DEFAULT now(),
  "invalidated_at" timestamp with time zone,
  "invalidation_reason" varchar(160)
);
CREATE INDEX IF NOT EXISTS "baseline_req_evidence_requirement_idx"
  ON "baseline_requirement_evidence_links" ("requirement_id");
CREATE INDEX IF NOT EXISTS "baseline_req_evidence_source_idx"
  ON "baseline_requirement_evidence_links" ("canonical_source_type", "canonical_source_id");

CREATE TABLE IF NOT EXISTS "baseline_readiness_snapshots" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "tenant_id" uuid NOT NULL REFERENCES "tenants"("id"),
  "learner_id" uuid NOT NULL REFERENCES "learners"("id"),
  "baseline_session_id" uuid REFERENCES "adaptive_baseline_sessions"("id"),
  "requirement_set_id" uuid NOT NULL REFERENCES "baseline_requirement_sets"("id"),
  "requirement_set_version" integer NOT NULL,
  "policy_hash" varchar(80) NOT NULL,
  "can_start" boolean NOT NULL,
  "can_finalize" boolean NOT NULL,
  "blockers" jsonb NOT NULL DEFAULT '[]'::jsonb,
  "evidence" jsonb NOT NULL DEFAULT '[]'::jsonb,
  "snapshot_hash" varchar(80) NOT NULL,
  "trigger" varchar(40) NOT NULL DEFAULT 'event_recompute',
  "created_at" timestamp with time zone NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS "baseline_readiness_snapshots_learner_idx"
  ON "baseline_readiness_snapshots" ("learner_id", "created_at");
CREATE INDEX IF NOT EXISTS "baseline_readiness_snapshots_session_idx"
  ON "baseline_readiness_snapshots" ("baseline_session_id");

-- The policy pin on baseline sessions (finalize re-evaluates the PINNED set).
ALTER TABLE "adaptive_baseline_sessions" ADD COLUMN IF NOT EXISTS "requirement_set_id" uuid;
ALTER TABLE "adaptive_baseline_sessions" ADD COLUMN IF NOT EXISTS "requirement_set_version" integer;
ALTER TABLE "adaptive_baseline_sessions" ADD COLUMN IF NOT EXISTS "policy_hash" varchar(80);
ALTER TABLE "adaptive_baseline_sessions" ADD COLUMN IF NOT EXISTS "readiness_snapshot_id" uuid;

-- RLS backstop (0106 pattern): tenant isolation for the app_runtime role.
-- Service connections (table owner) bypass these; they protect the
-- constrained runtime role used by tenant-scoped request paths.
ALTER TABLE "baseline_requirement_sets" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS baseline_requirement_sets_tenant_isolation ON "baseline_requirement_sets";
CREATE POLICY baseline_requirement_sets_tenant_isolation ON "baseline_requirement_sets"
  USING (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid)
  WITH CHECK (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid);
ALTER TABLE "baseline_readiness_snapshots" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS baseline_readiness_snapshots_tenant_isolation ON "baseline_readiness_snapshots";
CREATE POLICY baseline_readiness_snapshots_tenant_isolation ON "baseline_readiness_snapshots"
  USING (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid)
  WITH CHECK (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid);
-- baseline_requirements / evidence links derive tenant via their parent set
-- (same defense-in-depth rationale as classrooms in 0106).
ALTER TABLE "baseline_requirements" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS baseline_requirements_tenant_isolation ON "baseline_requirements";
CREATE POLICY baseline_requirements_tenant_isolation ON "baseline_requirements"
  USING (
    requirement_set_id IN (
      SELECT id FROM baseline_requirement_sets
       WHERE tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid
    )
  )
  WITH CHECK (
    requirement_set_id IN (
      SELECT id FROM baseline_requirement_sets
       WHERE tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid
    )
  );
ALTER TABLE "baseline_requirement_evidence_links" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS baseline_req_evidence_tenant_isolation ON "baseline_requirement_evidence_links";
CREATE POLICY baseline_req_evidence_tenant_isolation ON "baseline_requirement_evidence_links"
  USING (
    requirement_id IN (
      SELECT r.id FROM baseline_requirements r
      JOIN baseline_requirement_sets s ON s.id = r.requirement_set_id
     WHERE s.tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid
    )
  )
  WITH CHECK (
    requirement_id IN (
      SELECT r.id FROM baseline_requirements r
      JOIN baseline_requirement_sets s ON s.id = r.requirement_set_id
     WHERE s.tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid
    )
  );

-- ── Backfill: system-default policy for every existing learner ─────────────
-- v1 ACTIVE set, source=system: the primary parent's assessment is required
-- (never parent-waivable — it is the platform minimum); other contributors
-- stay optional (no rows: optional membership is derived live from accepted
-- relationships, not stored). policy_hash is the deterministic backfill
-- digest; app-created sets use the sha256 canonical serialization.
INSERT INTO "baseline_requirement_sets"
  ("tenant_id", "learner_id", "version", "status", "source", "start_gate",
   "finalize_gate", "allow_parent_waiver", "activated_at", "policy_hash",
   "effective_from")
SELECT
  l."tenant_id", l."id", 1, 'active', 'system', 'strict',
  'strict', true, now(),
  'md5:' || md5(l."id"::text || ':system-default-v1'),
  now()
FROM "learners" l
WHERE NOT EXISTS (
  SELECT 1 FROM "baseline_requirement_sets" s
   WHERE s."learner_id" = l."id" AND s."status" = 'active'
);

INSERT INTO "baseline_requirements"
  ("requirement_set_id", "learner_id", "evidence_type", "relationship_role",
   "relationship_id", "assessor_user_id", "requirement_scope", "required",
   "source", "waiver_allowed")
SELECT
  s."id", s."learner_id", 'parent_assessment', 'parent',
  lp."id", l."parent_id", 'member_specific', true,
  'system', false
FROM "baseline_requirement_sets" s
JOIN "learners" l ON l."id" = s."learner_id"
LEFT JOIN "learner_parents" lp
  ON lp."learner_id" = l."id" AND lp."is_primary" = true
 AND lp."status" IN ('PENDING', 'ACCEPTED', 'ACTIVE', 'SUSPENDED')
WHERE s."source" = 'system' AND s."version" = 1 AND s."status" = 'active'
  AND NOT EXISTS (
    SELECT 1 FROM "baseline_requirements" r
     WHERE r."requirement_set_id" = s."id"
       AND r."evidence_type" = 'parent_assessment'
  );
