-- 0348_ix04_lms_user_links (IX04 — LMS users become AIVO users; rosters land)
-- Owners: identity-svc (lms_user_links), tenant-svc (lms_course_links,
-- roster_entity_links, tenant_student_data_consent). Additive.
--
-- 1. `lms_user_links` — (tenant, provider, issuer, external user id) -> the
--    AIVO user (and learner) a verified LMS launch or a provider roster
--    resolved to. matched_by records HOW (roster record / same-tenant email /
--    created). A LEARNER link always carries the learner row; other roles
--    never do. One AIVO user maps to at most one external identity per
--    (tenant, provider, issuer), so the passback worker's reverse lookup
--    (learner -> platform `sub` / provider user id) is unambiguous.
-- 2. `lms_course_links` — (tenant, provider, issuer, external course id) ->
--    the AIVO classroom an LMS course maps to (optionally the lti_contexts
--    row it was first seen as).
-- 3. `roster_entity_links` — SIS roster identity for the non-user entities
--    integration-svc's HttpRosterWriter upserts into tenant-svc:
--    (tenant, provider, kind, sourcedId) -> schools / classrooms /
--    classroom_enrollments row. Enrollment DEACTIVATE carries only the
--    enrollment's sourcedId, so the link is the only way back to the row.
--    `attributes` holds allowlisted, non-PII roster fields only (title,
--    type, parent/school/class/course sourcedIds, grades, role).
-- 4. `tenant_student_data_consent` — the district's recorded legal basis for
--    AIVO to process student data arriving from its LMS/SIS. One row per
--    tenant. Live = row present AND revoked_at IS NULL. Absence or
--    revocation = no learner account is created or linked from an LMS
--    launch / SIS sync and no learner session starts from an LMS launch.
--    Why not reuse an existing record: `dpa_acceptances` (data-governance-svc)
--    evidences that a DPA version was accepted, but it has no basis
--    vocabulary, no revocation and stores the acceptor's name as free text;
--    `consent_records` is per-guardian/per-child. The DPA acceptance can be
--    cited as evidence through dpa_acceptance_id.
CREATE TABLE IF NOT EXISTS "lms_user_links" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "tenant_id" uuid NOT NULL REFERENCES "tenants"("id"),
  "provider" text NOT NULL,
  "issuer" text DEFAULT '' NOT NULL,
  "external_user_id" text NOT NULL,
  "aivo_user_id" uuid NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
  "aivo_learner_id" uuid REFERENCES "learners"("id") ON DELETE CASCADE,
  "aivo_role" text NOT NULL,
  "matched_by" text NOT NULL,
  "last_seen_at" timestamp with time zone DEFAULT now() NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT "lms_user_links_provider_chk" CHECK ("provider" IN ('lti', 'google_classroom', 'canvas', 'schoology')),
  CONSTRAINT "lms_user_links_external_user_chk" CHECK (char_length("external_user_id") BETWEEN 1 AND 255),
  CONSTRAINT "lms_user_links_role_chk" CHECK ("aivo_role" IN ('TEACHER', 'LEARNER', 'CAREGIVER')),
  CONSTRAINT "lms_user_links_learner_chk" CHECK (("aivo_role" = 'LEARNER') = ("aivo_learner_id" IS NOT NULL)),
  CONSTRAINT "lms_user_links_matched_by_chk" CHECK ("matched_by" IN ('roster', 'email', 'created'))
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "lms_user_links_identity_uq" ON "lms_user_links" USING btree ("tenant_id","provider","issuer","external_user_id");
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "lms_user_links_user_uq" ON "lms_user_links" USING btree ("tenant_id","provider","issuer","aivo_user_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "lms_user_links_learner_idx" ON "lms_user_links" USING btree ("tenant_id","aivo_learner_id") WHERE "aivo_learner_id" IS NOT NULL;
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "lms_user_links_user_idx" ON "lms_user_links" USING btree ("aivo_user_id");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "lms_course_links" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "tenant_id" uuid NOT NULL REFERENCES "tenants"("id"),
  "provider" text NOT NULL,
  "issuer" text DEFAULT '' NOT NULL,
  "external_course_id" text NOT NULL,
  "lti_context_id" uuid REFERENCES "lti_contexts"("id") ON DELETE SET NULL,
  "classroom_id" uuid NOT NULL REFERENCES "classrooms"("id") ON DELETE CASCADE,
  "title" text,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT "lms_course_links_provider_chk" CHECK ("provider" IN ('lti', 'google_classroom', 'canvas', 'schoology')),
  CONSTRAINT "lms_course_links_external_course_chk" CHECK (char_length("external_course_id") BETWEEN 1 AND 255)
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "lms_course_links_identity_uq" ON "lms_course_links" USING btree ("tenant_id","provider","issuer","external_course_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "lms_course_links_classroom_idx" ON "lms_course_links" USING btree ("classroom_id");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "roster_entity_links" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "tenant_id" uuid NOT NULL REFERENCES "tenants"("id"),
  "provider" text NOT NULL,
  "entity_kind" text NOT NULL,
  "sourced_id" text NOT NULL,
  "school_id" uuid REFERENCES "schools"("id") ON DELETE CASCADE,
  "classroom_id" uuid REFERENCES "classrooms"("id") ON DELETE CASCADE,
  "enrollment_id" uuid REFERENCES "classroom_enrollments"("id") ON DELETE CASCADE,
  "user_id" uuid REFERENCES "users"("id") ON DELETE CASCADE,
  "attributes" jsonb DEFAULT '{}'::jsonb NOT NULL,
  "status" text DEFAULT 'active' NOT NULL,
  "deactivated_at" timestamp with time zone,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT "roster_entity_links_provider_chk" CHECK ("provider" ~ '^[a-z0-9_]{1,64}$'),
  CONSTRAINT "roster_entity_links_kind_chk" CHECK ("entity_kind" IN ('orgs', 'terms', 'courses', 'classes', 'enrollments')),
  CONSTRAINT "roster_entity_links_sourced_id_chk" CHECK (char_length("sourced_id") BETWEEN 1 AND 255),
  CONSTRAINT "roster_entity_links_class_chk" CHECK ("entity_kind" <> 'classes' OR "classroom_id" IS NOT NULL),
  CONSTRAINT "roster_entity_links_status_chk" CHECK ("status" IN ('active', 'inactive')),
  CONSTRAINT "roster_entity_links_deactivated_chk" CHECK (("status" = 'inactive') = ("deactivated_at" IS NOT NULL))
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "roster_entity_links_identity_uq" ON "roster_entity_links" USING btree ("tenant_id","provider","entity_kind","sourced_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "roster_entity_links_classroom_idx" ON "roster_entity_links" USING btree ("classroom_id") WHERE "classroom_id" IS NOT NULL;
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "roster_entity_links_school_idx" ON "roster_entity_links" USING btree ("school_id") WHERE "school_id" IS NOT NULL;
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "tenant_student_data_consent" (
  "tenant_id" uuid PRIMARY KEY NOT NULL REFERENCES "tenants"("id") ON DELETE CASCADE,
  "basis" text NOT NULL,
  "recorded_by_user_id" uuid REFERENCES "users"("id") ON DELETE SET NULL,
  "recorded_at" timestamp with time zone DEFAULT now() NOT NULL,
  "evidence_ref" text,
  "dpa_acceptance_id" uuid REFERENCES "dpa_acceptances"("id") ON DELETE SET NULL,
  "revoked_at" timestamp with time zone,
  "revoked_by_user_id" uuid REFERENCES "users"("id") ON DELETE SET NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT "tenant_student_data_consent_basis_chk" CHECK ("basis" IN ('ferpa_school_official', 'district_collected_parental_consent')),
  CONSTRAINT "tenant_student_data_consent_evidence_chk" CHECK ("evidence_ref" IS NULL OR char_length("evidence_ref") BETWEEN 1 AND 500),
  CONSTRAINT "tenant_student_data_consent_revoked_chk" CHECK ("revoked_by_user_id" IS NULL OR "revoked_at" IS NOT NULL)
);
