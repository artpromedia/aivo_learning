-- GEN-ED Curriculum Alignment — canonical curriculum domain (ADR 0043).
--
-- What a learner's school ACTUALLY teaches becomes first-class, durable
-- data with provenance instead of three disagreeing upload stores:
--
--   curriculum_sources             authority registry (district / school /
--                                  teacher / homeschool / jurisdiction),
--                                  human-dated verification
--   curriculum_documents           source files (object-storage key + sha256
--                                  + malware/extract/parse pipeline state)
--   curriculum_parse_jobs          async parse coordination with bounded
--                                  retries and a dead-letter terminal state
--   curriculum_versions            reviewable → immutable PUBLISHED versions
--                                  (supersedes lineage, effective dates)
--   curriculum_version_units       ordered scope & sequence per version
--   curriculum_unit_objectives     ordered objectives per unit
--   curriculum_objective_standards catalogue-validated standards per
--                                  objective (invalid rows block publish)
--   curriculum_assignments         effective-dated binding of a PUBLISHED
--                                  version to DISTRICT/SCHOOL/CLASSROOM/
--                                  LEARNER scope — THE rows the brain-svc
--                                  resolver tiers 1–3 read (school_id /
--                                  district_id presence stops implying a
--                                  curriculum connection)
--   curriculum_requests            parent → teacher request lifecycle on the
--                                  family-svc invitation rails
--   learner_affiliation_history    append-only school-affiliation changes
--
-- learners gains parent-confirmation columns: location resolution only
-- SUGGESTS candidates; an affiliation is authoritative only once a parent
-- (or provisioning admin) explicitly confirms it, and that act is recorded
-- (who, when, from which evidence).
--
-- Additive only — no legacy table is dropped or rewritten here. Backfill of
-- syllabus_uploads / term_syllabi into this model runs in 0181 so this DDL
-- stays idempotent and cheap.

CREATE TABLE IF NOT EXISTS "curriculum_sources" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "tenant_id" uuid REFERENCES "tenants"("id"),
  "authority_type" varchar(32) NOT NULL,
  "authority_name" varchar(255) NOT NULL,
  "authority_ref" varchar(128),
  "source_type" varchar(32) NOT NULL,
  "source_url" varchar(500),
  "licensing" jsonb NOT NULL DEFAULT '{}'::jsonb,
  "verification_status" varchar(24) NOT NULL DEFAULT 'unverified',
  "verified_at" timestamp with time zone,
  "verified_by" uuid REFERENCES "users"("id"),
  "created_by" uuid REFERENCES "users"("id"),
  "created_at" timestamp with time zone NOT NULL DEFAULT now(),
  "updated_at" timestamp with time zone NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS "curriculum_sources_tenant_idx" ON "curriculum_sources" ("tenant_id");
CREATE INDEX IF NOT EXISTS "curriculum_sources_authority_idx" ON "curriculum_sources" ("authority_type", "authority_ref");

CREATE TABLE IF NOT EXISTS "curriculum_documents" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "source_id" uuid NOT NULL REFERENCES "curriculum_sources"("id") ON DELETE CASCADE,
  "tenant_id" uuid REFERENCES "tenants"("id"),
  "storage_key" varchar(512) NOT NULL,
  "original_file_name" varchar(255) NOT NULL,
  "mime_type" varchar(128) NOT NULL,
  "byte_size" integer NOT NULL DEFAULT 0,
  "sha256" varchar(64) NOT NULL,
  "uploaded_by" uuid NOT NULL REFERENCES "users"("id"),
  "malware_scan_status" varchar(24) NOT NULL DEFAULT 'pending',
  "extraction_status" varchar(24) NOT NULL DEFAULT 'pending',
  "extracted_text" text,
  "parse_status" varchar(24) NOT NULL DEFAULT 'none',
  "error_meta" jsonb NOT NULL DEFAULT '{}'::jsonb,
  "created_at" timestamp with time zone NOT NULL DEFAULT now(),
  "updated_at" timestamp with time zone NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS "curriculum_documents_source_idx" ON "curriculum_documents" ("source_id");
CREATE INDEX IF NOT EXISTS "curriculum_documents_tenant_idx" ON "curriculum_documents" ("tenant_id");
CREATE INDEX IF NOT EXISTS "curriculum_documents_parse_status_idx" ON "curriculum_documents" ("parse_status");

CREATE TABLE IF NOT EXISTS "curriculum_parse_jobs" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "document_id" uuid NOT NULL REFERENCES "curriculum_documents"("id") ON DELETE CASCADE,
  "tenant_id" uuid REFERENCES "tenants"("id"),
  "idempotency_key" varchar(128) NOT NULL,
  "status" varchar(24) NOT NULL DEFAULT 'pending',
  "attempts" integer NOT NULL DEFAULT 0,
  "max_attempts" integer NOT NULL DEFAULT 3,
  "next_attempt_at" timestamp with time zone NOT NULL DEFAULT now(),
  "result_version_id" uuid,
  "last_error" text,
  "result_meta" jsonb NOT NULL DEFAULT '{}'::jsonb,
  "requested_by" uuid REFERENCES "users"("id"),
  "created_at" timestamp with time zone NOT NULL DEFAULT now(),
  "updated_at" timestamp with time zone NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS "curriculum_parse_jobs_document_idx" ON "curriculum_parse_jobs" ("document_id");
CREATE INDEX IF NOT EXISTS "curriculum_parse_jobs_status_idx" ON "curriculum_parse_jobs" ("status", "next_attempt_at");
CREATE INDEX IF NOT EXISTS "curriculum_parse_jobs_idem_idx" ON "curriculum_parse_jobs" ("idempotency_key");

CREATE TABLE IF NOT EXISTS "curriculum_versions" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "source_id" uuid NOT NULL REFERENCES "curriculum_sources"("id") ON DELETE CASCADE,
  "tenant_id" uuid REFERENCES "tenants"("id"),
  "document_id" uuid REFERENCES "curriculum_documents"("id"),
  "title" varchar(255) NOT NULL,
  "academic_year" varchar(20),
  "subject" varchar(64) NOT NULL,
  "grade_level" varchar(20),
  "grade_level_high" varchar(20),
  "course_code" varchar(64),
  "course_name" varchar(255),
  "term" varchar(32),
  "term_count" integer NOT NULL DEFAULT 1,
  "status" varchar(24) NOT NULL DEFAULT 'DRAFT',
  "version_number" integer NOT NULL DEFAULT 1,
  "effective_from" date,
  "effective_to" date,
  "submitted_for_review_at" timestamp with time zone,
  "submitted_by" uuid REFERENCES "users"("id"),
  "approved_at" timestamp with time zone,
  "approved_by" uuid REFERENCES "users"("id"),
  "published_at" timestamp with time zone,
  "published_by" uuid REFERENCES "users"("id"),
  "rejected_reason" text,
  "supersedes_version_id" uuid,
  "change_summary" text,
  "provenance" jsonb NOT NULL DEFAULT '{}'::jsonb,
  "created_by" uuid NOT NULL REFERENCES "users"("id"),
  "created_at" timestamp with time zone NOT NULL DEFAULT now(),
  "updated_at" timestamp with time zone NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS "curriculum_versions_source_idx" ON "curriculum_versions" ("source_id");
CREATE INDEX IF NOT EXISTS "curriculum_versions_tenant_subject_idx" ON "curriculum_versions" ("tenant_id", "subject", "grade_level");
CREATE INDEX IF NOT EXISTS "curriculum_versions_status_idx" ON "curriculum_versions" ("status");
CREATE INDEX IF NOT EXISTS "curriculum_versions_document_idx" ON "curriculum_versions" ("document_id");
CREATE INDEX IF NOT EXISTS "curriculum_versions_supersedes_idx" ON "curriculum_versions" ("supersedes_version_id");

CREATE TABLE IF NOT EXISTS "curriculum_version_units" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "version_id" uuid NOT NULL REFERENCES "curriculum_versions"("id") ON DELETE CASCADE,
  "term_number" integer NOT NULL DEFAULT 1,
  "order_index" integer NOT NULL,
  "title" varchar(255) NOT NULL,
  "duration_weeks" integer NOT NULL DEFAULT 1,
  "topics" jsonb NOT NULL DEFAULT '[]'::jsonb,
  "vocabulary" jsonb NOT NULL DEFAULT '[]'::jsonb,
  "pacing_start" date,
  "pacing_end" date,
  "confidence" real,
  "source_anchor" jsonb NOT NULL DEFAULT '{}'::jsonb,
  "created_at" timestamp with time zone NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS "curriculum_version_units_version_idx" ON "curriculum_version_units" ("version_id", "term_number", "order_index");

CREATE TABLE IF NOT EXISTS "curriculum_unit_objectives" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "unit_id" uuid NOT NULL REFERENCES "curriculum_version_units"("id") ON DELETE CASCADE,
  "order_index" integer NOT NULL,
  "objective_text" text NOT NULL,
  "skill_refs" jsonb NOT NULL DEFAULT '[]'::jsonb,
  "cognitive_level" varchar(32),
  "requirement" varchar(16) NOT NULL DEFAULT 'required',
  "confidence" real,
  "created_at" timestamp with time zone NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS "curriculum_unit_objectives_unit_idx" ON "curriculum_unit_objectives" ("unit_id", "order_index");

CREATE TABLE IF NOT EXISTS "curriculum_objective_standards" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "objective_id" uuid NOT NULL REFERENCES "curriculum_unit_objectives"("id") ON DELETE CASCADE,
  "standard_code" varchar(64) NOT NULL,
  "framework" varchar(64),
  "validation_status" varchar(24) NOT NULL DEFAULT 'pending',
  "validation_evidence" jsonb NOT NULL DEFAULT '{}'::jsonb,
  "created_at" timestamp with time zone NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS "curriculum_objective_standards_objective_idx" ON "curriculum_objective_standards" ("objective_id");

CREATE TABLE IF NOT EXISTS "curriculum_assignments" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "curriculum_version_id" uuid NOT NULL REFERENCES "curriculum_versions"("id"),
  "tenant_id" uuid REFERENCES "tenants"("id"),
  "scope_type" varchar(16) NOT NULL,
  "scope_id" varchar(128) NOT NULL,
  "subject" varchar(64) NOT NULL,
  "grade_level" varchar(20),
  "effective_from" date NOT NULL,
  "effective_to" date,
  "precedence" integer NOT NULL DEFAULT 0,
  "status" varchar(24) NOT NULL DEFAULT 'active',
  "assigned_by" uuid NOT NULL REFERENCES "users"("id"),
  "reason" text,
  "ended_by" uuid REFERENCES "users"("id"),
  "ended_reason" text,
  "created_at" timestamp with time zone NOT NULL DEFAULT now(),
  "updated_at" timestamp with time zone NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS "curriculum_assignments_scope_idx" ON "curriculum_assignments" ("scope_type", "scope_id", "subject", "status");
CREATE INDEX IF NOT EXISTS "curriculum_assignments_version_idx" ON "curriculum_assignments" ("curriculum_version_id");
CREATE INDEX IF NOT EXISTS "curriculum_assignments_tenant_idx" ON "curriculum_assignments" ("tenant_id");
CREATE INDEX IF NOT EXISTS "curriculum_assignments_effective_idx" ON "curriculum_assignments" ("effective_from", "effective_to");

CREATE TABLE IF NOT EXISTS "curriculum_requests" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "tenant_id" uuid REFERENCES "tenants"("id"),
  "learner_id" uuid NOT NULL REFERENCES "learners"("id") ON DELETE CASCADE,
  "parent_id" uuid NOT NULL REFERENCES "users"("id"),
  "teacher_user_id" uuid REFERENCES "users"("id"),
  "teacher_email" varchar(255),
  "invite_id" uuid,
  "subject" varchar(64) NOT NULL,
  "grade_level" varchar(20),
  "course_name" varchar(255),
  "academic_year" varchar(20),
  "term" varchar(32),
  "message" text,
  "status" varchar(24) NOT NULL DEFAULT 'DRAFT',
  "decline_reason" text,
  "expires_at" timestamp with time zone,
  "linked_document_id" uuid REFERENCES "curriculum_documents"("id"),
  "linked_version_id" uuid REFERENCES "curriculum_versions"("id"),
  "status_events" jsonb NOT NULL DEFAULT '[]'::jsonb,
  "created_at" timestamp with time zone NOT NULL DEFAULT now(),
  "updated_at" timestamp with time zone NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS "curriculum_requests_learner_idx" ON "curriculum_requests" ("learner_id", "subject");
CREATE INDEX IF NOT EXISTS "curriculum_requests_teacher_idx" ON "curriculum_requests" ("teacher_user_id", "status");
CREATE INDEX IF NOT EXISTS "curriculum_requests_status_idx" ON "curriculum_requests" ("status", "expires_at");
CREATE INDEX IF NOT EXISTS "curriculum_requests_invite_idx" ON "curriculum_requests" ("invite_id");

CREATE TABLE IF NOT EXISTS "learner_affiliation_history" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "learner_id" uuid NOT NULL REFERENCES "learners"("id") ON DELETE CASCADE,
  "changed_by" uuid NOT NULL REFERENCES "users"("id"),
  "change_type" varchar(32) NOT NULL,
  "previous" jsonb NOT NULL DEFAULT '{}'::jsonb,
  "next" jsonb NOT NULL DEFAULT '{}'::jsonb,
  "evidence" jsonb NOT NULL DEFAULT '{}'::jsonb,
  "created_at" timestamp with time zone NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS "learner_affiliation_history_learner_idx" ON "learner_affiliation_history" ("learner_id", "created_at");

-- Parent-confirmed affiliation on the canonical learner. NULL
-- affiliation_status = legacy row, never captured; the resolver and the
-- parent hub treat "confirmed" as the ONLY state that permits a
-- district/school connection claim.
ALTER TABLE "learners" ADD COLUMN IF NOT EXISTS "affiliation_status" varchar(24);
ALTER TABLE "learners" ADD COLUMN IF NOT EXISTS "parent_confirmed_at" timestamp with time zone;
ALTER TABLE "learners" ADD COLUMN IF NOT EXISTS "affiliation_confirmed_by" uuid;
ALTER TABLE "learners" ADD COLUMN IF NOT EXISTS "confirmation_source" varchar(32);
ALTER TABLE "learners" ADD COLUMN IF NOT EXISTS "affiliation_evidence" jsonb DEFAULT '{}'::jsonb;
ALTER TABLE "learners" ADD COLUMN IF NOT EXISTS "external_school" jsonb;
ALTER TABLE "learners" ADD COLUMN IF NOT EXISTS "classroom_hint" varchar(255);
