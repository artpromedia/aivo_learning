-- Classroom Sync & Instructional Continuity — external instructional-content
-- domain (ADR 0044).
--
-- Provider-neutral persistence for what a connected LMS (Google Classroom
-- first; Canvas/Schoology behind the same contract) says a class is
-- currently teaching and assigning. SEPARATE from the roster domain —
-- rosters say who is in a class; these tables say what the class works on:
--
--   external_courses                     provider courses per connection
--                                        (tombstoned, never hard-deleted)
--   external_course_mappings             candidate/confirmed binding of a
--                                        provider course to an AIVO classroom
--                                        (authority requires CONFIRMED or
--                                        policy-permitted AUTO_MATCHED)
--   external_topics                      provider topics/modules per course
--   external_classwork_items             assignments / materials / questions /
--                                        quizzes with source URLs, due dates,
--                                        content fingerprints
--   external_classwork_attachments       attachment METADATA only (never file
--                                        contents; ACCESS_RESTRICTED rows keep
--                                        the provider link, hide the title)
--   external_learner_assignments         item ↔ canonical learner, resolved
--                                        through confirmed roster mappings
--   external_submissions                 read-only mirror of eligible learner
--                                        submission state (AIVO never writes)
--   external_content_alignments          review gate to AIVO curriculum
--                                        (unit/objectives/standards, AUTO |
--                                        TEACHER | DISTRICT, append-only
--                                        status_events)
--   integration_sync_cursors             per-resource checkpoint state
--   integration_notification_registrations  provider change-feed registrations
--                                        (expiry-tracked, renewed, deleted on
--                                        disconnect)
--   integration_event_dedup              provider event/message dedup ledger
--                                        with a retention horizon
--   learner_instructional_queue          materialized prioritized feed
--                                        (pin > due > new > curriculum >
--                                        fallback) with full provenance
--
-- Additive only — no existing table is altered or dropped.

CREATE TABLE IF NOT EXISTS "external_courses" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "tenant_id" uuid NOT NULL REFERENCES "tenants"("id"),
  "connection_id" uuid NOT NULL REFERENCES "integration_connections"("id") ON DELETE CASCADE,
  "provider" varchar(64) NOT NULL,
  "external_id" varchar(255) NOT NULL,
  "name" varchar(500) NOT NULL,
  "section" varchar(255),
  "subject" varchar(128),
  "grade_levels" jsonb NOT NULL DEFAULT '[]'::jsonb,
  "state" varchar(24) NOT NULL DEFAULT 'ACTIVE',
  "alternate_url" varchar(1000),
  "owner_external_id" varchar(255),
  "metadata" jsonb NOT NULL DEFAULT '{}'::jsonb,
  "source_created_at" timestamp with time zone,
  "source_updated_at" timestamp with time zone,
  "last_seen_at" timestamp with time zone,
  "deleted_at" timestamp with time zone,
  "created_at" timestamp with time zone NOT NULL DEFAULT now(),
  "updated_at" timestamp with time zone NOT NULL DEFAULT now(),
  CONSTRAINT "external_courses_state_chk" CHECK (
    "state" IN ('ACTIVE', 'ARCHIVED', 'PROVISIONED', 'DECLINED', 'SUSPENDED', 'UNKNOWN')
  )
);
CREATE UNIQUE INDEX IF NOT EXISTS "external_courses_identity_uq"
  ON "external_courses" ("tenant_id", "connection_id", "external_id");
CREATE INDEX IF NOT EXISTS "external_courses_tenant_idx" ON "external_courses" ("tenant_id");
CREATE INDEX IF NOT EXISTS "external_courses_connection_idx" ON "external_courses" ("connection_id", "state");

CREATE TABLE IF NOT EXISTS "external_course_mappings" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "tenant_id" uuid NOT NULL REFERENCES "tenants"("id"),
  "external_course_id" uuid NOT NULL REFERENCES "external_courses"("id") ON DELETE CASCADE,
  "aivo_class_id" uuid REFERENCES "classrooms"("id") ON DELETE SET NULL,
  "school_id" uuid REFERENCES "schools"("id") ON DELETE SET NULL,
  "district_id" varchar(128),
  "mapping_status" varchar(24) NOT NULL DEFAULT 'PENDING',
  "confidence" real,
  "match_reason" jsonb NOT NULL DEFAULT '{}'::jsonb,
  "mapped_by" uuid REFERENCES "users"("id"),
  "mapped_at" timestamp with time zone,
  "status_events" jsonb NOT NULL DEFAULT '[]'::jsonb,
  "created_at" timestamp with time zone NOT NULL DEFAULT now(),
  "updated_at" timestamp with time zone NOT NULL DEFAULT now(),
  CONSTRAINT "external_course_mappings_status_chk" CHECK (
    "mapping_status" IN ('PENDING', 'AUTO_MATCHED', 'CONFIRMED', 'CONFLICT', 'IGNORED')
  )
);
CREATE UNIQUE INDEX IF NOT EXISTS "external_course_mappings_pair_uq"
  ON "external_course_mappings" ("external_course_id", "aivo_class_id");
CREATE INDEX IF NOT EXISTS "external_course_mappings_tenant_idx"
  ON "external_course_mappings" ("tenant_id", "mapping_status");
CREATE INDEX IF NOT EXISTS "external_course_mappings_class_idx"
  ON "external_course_mappings" ("aivo_class_id");
CREATE INDEX IF NOT EXISTS "external_course_mappings_school_idx"
  ON "external_course_mappings" ("school_id");

CREATE TABLE IF NOT EXISTS "external_topics" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "tenant_id" uuid NOT NULL REFERENCES "tenants"("id"),
  "connection_id" uuid NOT NULL REFERENCES "integration_connections"("id") ON DELETE CASCADE,
  "external_course_id" uuid NOT NULL REFERENCES "external_courses"("id") ON DELETE CASCADE,
  "external_id" varchar(255) NOT NULL,
  "title" varchar(500) NOT NULL,
  "position" integer NOT NULL DEFAULT 0,
  "source_updated_at" timestamp with time zone,
  "last_seen_at" timestamp with time zone,
  "deleted_at" timestamp with time zone,
  "created_at" timestamp with time zone NOT NULL DEFAULT now(),
  "updated_at" timestamp with time zone NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS "external_topics_identity_uq"
  ON "external_topics" ("tenant_id", "connection_id", "external_course_id", "external_id");
CREATE INDEX IF NOT EXISTS "external_topics_course_idx" ON "external_topics" ("external_course_id");

CREATE TABLE IF NOT EXISTS "external_classwork_items" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "tenant_id" uuid NOT NULL REFERENCES "tenants"("id"),
  "connection_id" uuid NOT NULL REFERENCES "integration_connections"("id") ON DELETE CASCADE,
  "provider" varchar(64) NOT NULL,
  "external_course_id" uuid NOT NULL REFERENCES "external_courses"("id") ON DELETE CASCADE,
  "external_id" varchar(255) NOT NULL,
  "item_kind" varchar(24) NOT NULL,
  "title" varchar(500) NOT NULL,
  "description" text,
  "source_state" varchar(24) NOT NULL DEFAULT 'PUBLISHED',
  "assignee_mode" varchar(24) NOT NULL DEFAULT 'ALL_LEARNERS',
  "external_topic_id" uuid REFERENCES "external_topics"("id") ON DELETE SET NULL,
  "scheduled_at" timestamp with time zone,
  "published_at" timestamp with time zone,
  "available_at" timestamp with time zone,
  "due_at" timestamp with time zone,
  "max_points" real,
  "creator_external_id" varchar(255),
  "alternate_url" varchar(1000),
  "source_created_at" timestamp with time zone,
  "source_updated_at" timestamp with time zone,
  "content_fingerprint" varchar(80),
  "metadata" jsonb NOT NULL DEFAULT '{}'::jsonb,
  "last_seen_at" timestamp with time zone,
  "deleted_at" timestamp with time zone,
  "created_at" timestamp with time zone NOT NULL DEFAULT now(),
  "updated_at" timestamp with time zone NOT NULL DEFAULT now(),
  CONSTRAINT "external_classwork_items_kind_chk" CHECK (
    "item_kind" IN ('ASSIGNMENT', 'MATERIAL', 'QUESTION', 'QUIZ', 'ANNOUNCEMENT')
  ),
  CONSTRAINT "external_classwork_items_source_state_chk" CHECK (
    "source_state" IN ('PUBLISHED', 'DRAFT', 'DELETED', 'ARCHIVED')
  ),
  CONSTRAINT "external_classwork_items_assignee_mode_chk" CHECK (
    "assignee_mode" IN ('ALL_LEARNERS', 'INDIVIDUAL')
  )
);
CREATE UNIQUE INDEX IF NOT EXISTS "external_classwork_items_identity_uq"
  ON "external_classwork_items" ("tenant_id", "connection_id", "external_course_id", "external_id");
CREATE INDEX IF NOT EXISTS "external_classwork_items_course_idx"
  ON "external_classwork_items" ("external_course_id", "source_state");
CREATE INDEX IF NOT EXISTS "external_classwork_items_due_idx"
  ON "external_classwork_items" ("tenant_id", "due_at");
CREATE INDEX IF NOT EXISTS "external_classwork_items_topic_idx"
  ON "external_classwork_items" ("external_topic_id");

CREATE TABLE IF NOT EXISTS "external_classwork_attachments" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "tenant_id" uuid NOT NULL REFERENCES "tenants"("id"),
  "classwork_item_id" uuid NOT NULL REFERENCES "external_classwork_items"("id") ON DELETE CASCADE,
  "kind" varchar(24) NOT NULL DEFAULT 'UNKNOWN',
  "external_ref" varchar(512) NOT NULL,
  "title" varchar(500),
  "url" varchar(2000),
  "thumbnail_url" varchar(2000),
  "provider_file_id" varchar(255),
  "mime_type" varchar(128),
  "access_state" varchar(24) NOT NULL DEFAULT 'UNKNOWN',
  "position" integer NOT NULL DEFAULT 0,
  "source_updated_at" timestamp with time zone,
  "deleted_at" timestamp with time zone,
  "created_at" timestamp with time zone NOT NULL DEFAULT now(),
  "updated_at" timestamp with time zone NOT NULL DEFAULT now(),
  CONSTRAINT "external_classwork_attachments_kind_chk" CHECK (
    "kind" IN ('LINK', 'DRIVE_FILE', 'YOUTUBE', 'FORM', 'PROVIDER_FILE', 'ADDON', 'UNKNOWN')
  ),
  CONSTRAINT "external_classwork_attachments_access_chk" CHECK (
    "access_state" IN ('READABLE', 'ACCESS_RESTRICTED', 'UNKNOWN')
  )
);
CREATE UNIQUE INDEX IF NOT EXISTS "external_classwork_attachments_identity_uq"
  ON "external_classwork_attachments" ("classwork_item_id", "external_ref");
CREATE INDEX IF NOT EXISTS "external_classwork_attachments_item_idx"
  ON "external_classwork_attachments" ("classwork_item_id");

CREATE TABLE IF NOT EXISTS "external_learner_assignments" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "tenant_id" uuid NOT NULL REFERENCES "tenants"("id"),
  "classwork_item_id" uuid NOT NULL REFERENCES "external_classwork_items"("id") ON DELETE CASCADE,
  "learner_id" uuid NOT NULL REFERENCES "learners"("id") ON DELETE CASCADE,
  "provider_user_id" varchar(255) NOT NULL,
  "source_state" varchar(24) NOT NULL DEFAULT 'ASSIGNED',
  "assigned_at" timestamp with time zone,
  "due_at" timestamp with time zone,
  "source_updated_at" timestamp with time zone,
  "deleted_at" timestamp with time zone,
  "created_at" timestamp with time zone NOT NULL DEFAULT now(),
  "updated_at" timestamp with time zone NOT NULL DEFAULT now(),
  CONSTRAINT "external_learner_assignments_state_chk" CHECK (
    "source_state" IN ('ASSIGNED', 'EXCUSED', 'REMOVED')
  )
);
CREATE UNIQUE INDEX IF NOT EXISTS "external_learner_assignments_identity_uq"
  ON "external_learner_assignments" ("tenant_id", "classwork_item_id", "learner_id");
CREATE INDEX IF NOT EXISTS "external_learner_assignments_learner_idx"
  ON "external_learner_assignments" ("learner_id", "due_at");
CREATE INDEX IF NOT EXISTS "external_learner_assignments_item_idx"
  ON "external_learner_assignments" ("classwork_item_id");

CREATE TABLE IF NOT EXISTS "external_submissions" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "tenant_id" uuid NOT NULL REFERENCES "tenants"("id"),
  "classwork_item_id" uuid NOT NULL REFERENCES "external_classwork_items"("id") ON DELETE CASCADE,
  "learner_id" uuid NOT NULL REFERENCES "learners"("id") ON DELETE CASCADE,
  "external_id" varchar(255) NOT NULL,
  "source_state" varchar(24) NOT NULL DEFAULT 'NEW',
  "late" boolean,
  "missing" boolean,
  "draft_grade" real,
  "assigned_grade" real,
  "submitted_at" timestamp with time zone,
  "returned_at" timestamp with time zone,
  "source_updated_at" timestamp with time zone,
  "attachments" jsonb NOT NULL DEFAULT '[]'::jsonb,
  "alternate_url" varchar(1000),
  "metadata" jsonb NOT NULL DEFAULT '{}'::jsonb,
  "deleted_at" timestamp with time zone,
  "created_at" timestamp with time zone NOT NULL DEFAULT now(),
  "updated_at" timestamp with time zone NOT NULL DEFAULT now(),
  CONSTRAINT "external_submissions_state_chk" CHECK (
    "source_state" IN ('NEW', 'CREATED', 'TURNED_IN', 'RETURNED', 'RECLAIMED')
  )
);
CREATE UNIQUE INDEX IF NOT EXISTS "external_submissions_identity_uq"
  ON "external_submissions" ("tenant_id", "classwork_item_id", "learner_id");
CREATE INDEX IF NOT EXISTS "external_submissions_learner_idx" ON "external_submissions" ("learner_id");

CREATE TABLE IF NOT EXISTS "external_content_alignments" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "tenant_id" uuid NOT NULL REFERENCES "tenants"("id"),
  "classwork_item_id" uuid NOT NULL REFERENCES "external_classwork_items"("id") ON DELETE CASCADE,
  "subject" varchar(64),
  "curriculum_version_id" uuid REFERENCES "curriculum_versions"("id"),
  "unit_id" uuid REFERENCES "curriculum_version_units"("id"),
  "objective_ids" jsonb NOT NULL DEFAULT '[]'::jsonb,
  "standard_ids" jsonb NOT NULL DEFAULT '[]'::jsonb,
  "alignment_source" varchar(16) NOT NULL DEFAULT 'AUTO',
  "confidence" real,
  "rationale" text,
  "rules_version" varchar(60),
  "review_status" varchar(24) NOT NULL DEFAULT 'PENDING',
  "reviewed_by" uuid REFERENCES "users"("id"),
  "reviewed_at" timestamp with time zone,
  "pinned_at" timestamp with time zone,
  "pinned_by" uuid REFERENCES "users"("id"),
  "status_events" jsonb NOT NULL DEFAULT '[]'::jsonb,
  "created_at" timestamp with time zone NOT NULL DEFAULT now(),
  "updated_at" timestamp with time zone NOT NULL DEFAULT now(),
  CONSTRAINT "external_content_alignments_source_chk" CHECK (
    "alignment_source" IN ('AUTO', 'TEACHER', 'DISTRICT')
  ),
  CONSTRAINT "external_content_alignments_review_chk" CHECK (
    "review_status" IN ('PENDING', 'APPROVED', 'EDITED', 'REJECTED', 'SUPPLEMENTAL', 'IGNORED')
  )
);
CREATE UNIQUE INDEX IF NOT EXISTS "external_content_alignments_item_uq"
  ON "external_content_alignments" ("classwork_item_id");
CREATE INDEX IF NOT EXISTS "external_content_alignments_tenant_idx"
  ON "external_content_alignments" ("tenant_id", "review_status");
CREATE INDEX IF NOT EXISTS "external_content_alignments_version_idx"
  ON "external_content_alignments" ("curriculum_version_id");

CREATE TABLE IF NOT EXISTS "integration_sync_cursors" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "tenant_id" uuid NOT NULL REFERENCES "tenants"("id"),
  "connection_id" uuid NOT NULL REFERENCES "integration_connections"("id") ON DELETE CASCADE,
  "course_key" varchar(255) NOT NULL DEFAULT '',
  "resource_type" varchar(32) NOT NULL,
  "cursor" jsonb NOT NULL DEFAULT '{}'::jsonb,
  "last_full_reconciliation_at" timestamp with time zone,
  "last_incremental_sync_at" timestamp with time zone,
  "status" varchar(24) NOT NULL DEFAULT 'IDLE',
  "last_error" text,
  "created_at" timestamp with time zone NOT NULL DEFAULT now(),
  "updated_at" timestamp with time zone NOT NULL DEFAULT now(),
  CONSTRAINT "integration_sync_cursors_status_chk" CHECK (
    "status" IN ('IDLE', 'SYNCING', 'ERROR', 'STALE')
  )
);
CREATE UNIQUE INDEX IF NOT EXISTS "integration_sync_cursors_identity_uq"
  ON "integration_sync_cursors" ("connection_id", "resource_type", "course_key");
CREATE INDEX IF NOT EXISTS "integration_sync_cursors_tenant_idx" ON "integration_sync_cursors" ("tenant_id");

CREATE TABLE IF NOT EXISTS "integration_notification_registrations" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "tenant_id" uuid NOT NULL REFERENCES "tenants"("id"),
  "connection_id" uuid NOT NULL REFERENCES "integration_connections"("id") ON DELETE CASCADE,
  "course_key" varchar(255) NOT NULL DEFAULT '',
  "provider_registration_id" varchar(255),
  "feed_type" varchar(64) NOT NULL,
  "expires_at" timestamp with time zone,
  "status" varchar(24) NOT NULL DEFAULT 'PENDING',
  "grant_user_external_id" varchar(255),
  "renewal_attempts" integer NOT NULL DEFAULT 0,
  "last_notification_at" timestamp with time zone,
  "last_error" text,
  "deleted_at" timestamp with time zone,
  "created_at" timestamp with time zone NOT NULL DEFAULT now(),
  "updated_at" timestamp with time zone NOT NULL DEFAULT now(),
  CONSTRAINT "integration_notification_registrations_status_chk" CHECK (
    "status" IN ('PENDING', 'ACTIVE', 'EXPIRED', 'ERROR', 'DELETED')
  )
);
CREATE UNIQUE INDEX IF NOT EXISTS "integration_notification_registrations_identity_uq"
  ON "integration_notification_registrations" ("connection_id", "feed_type", "course_key");
CREATE INDEX IF NOT EXISTS "integration_notification_registrations_expiry_idx"
  ON "integration_notification_registrations" ("status", "expires_at");

CREATE TABLE IF NOT EXISTS "integration_event_dedup" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "tenant_id" uuid REFERENCES "tenants"("id"),
  "connection_id" uuid REFERENCES "integration_connections"("id") ON DELETE CASCADE,
  "provider" varchar(64) NOT NULL,
  "event_id" varchar(255) NOT NULL,
  "outcome" varchar(24) NOT NULL DEFAULT 'PROCESSED',
  "received_at" timestamp with time zone NOT NULL DEFAULT now(),
  "expires_at" timestamp with time zone NOT NULL,
  CONSTRAINT "integration_event_dedup_outcome_chk" CHECK (
    "outcome" IN ('PROCESSED', 'SKIPPED_DUPLICATE', 'SKIPPED_UNKNOWN', 'FAILED')
  )
);
CREATE UNIQUE INDEX IF NOT EXISTS "integration_event_dedup_identity_uq"
  ON "integration_event_dedup" ("provider", "event_id");
CREATE INDEX IF NOT EXISTS "integration_event_dedup_expiry_idx" ON "integration_event_dedup" ("expires_at");

CREATE TABLE IF NOT EXISTS "learner_instructional_queue" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "tenant_id" uuid NOT NULL REFERENCES "tenants"("id"),
  "learner_id" uuid NOT NULL REFERENCES "learners"("id") ON DELETE CASCADE,
  "source_type" varchar(32) NOT NULL,
  "item_key" varchar(255) NOT NULL,
  "classwork_item_id" uuid REFERENCES "external_classwork_items"("id") ON DELETE CASCADE,
  "alignment_id" uuid REFERENCES "external_content_alignments"("id") ON DELETE SET NULL,
  "curriculum_objective_id" uuid,
  "priority" integer NOT NULL DEFAULT 900,
  "priority_reason" varchar(32) NOT NULL,
  "available_at" timestamp with time zone,
  "due_at" timestamp with time zone,
  "state" varchar(24) NOT NULL DEFAULT 'ACTIVE',
  "provenance" jsonb NOT NULL DEFAULT '{}'::jsonb,
  "selected_at" timestamp with time zone,
  "superseded_at" timestamp with time zone,
  "created_at" timestamp with time zone NOT NULL DEFAULT now(),
  "updated_at" timestamp with time zone NOT NULL DEFAULT now(),
  CONSTRAINT "learner_instructional_queue_source_chk" CHECK (
    "source_type" IN ('EXTERNAL_ASSIGNMENT', 'EXTERNAL_MATERIAL', 'CURRICULUM_OBJECTIVE')
  ),
  CONSTRAINT "learner_instructional_queue_reason_chk" CHECK (
    "priority_reason" IN ('TEACHER_PINNED', 'DUE_SOON', 'NEW_MATERIAL', 'CURRICULUM_ACTIVE', 'FALLBACK')
  ),
  CONSTRAINT "learner_instructional_queue_state_chk" CHECK (
    "state" IN ('ACTIVE', 'SELECTED', 'SUPERSEDED', 'COMPLETED', 'REMOVED')
  )
);
CREATE UNIQUE INDEX IF NOT EXISTS "learner_instructional_queue_identity_uq"
  ON "learner_instructional_queue" ("learner_id", "source_type", "item_key");
CREATE INDEX IF NOT EXISTS "learner_instructional_queue_feed_idx"
  ON "learner_instructional_queue" ("learner_id", "state", "priority");
CREATE INDEX IF NOT EXISTS "learner_instructional_queue_tenant_idx"
  ON "learner_instructional_queue" ("tenant_id");

-- RLS backstop (0106 pattern): tenant isolation for the app_runtime role.
-- Service connections (table owner) bypass these; they protect the
-- constrained runtime role used by tenant-scoped request paths.
-- integration_event_dedup is exempt: it is a service-internal ledger whose
-- rows may arrive before a tenant can be resolved (like idempotency_keys).
ALTER TABLE "external_courses" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS external_courses_tenant_isolation ON "external_courses";
CREATE POLICY external_courses_tenant_isolation ON "external_courses"
  USING (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid)
  WITH CHECK (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid);

ALTER TABLE "external_course_mappings" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS external_course_mappings_tenant_isolation ON "external_course_mappings";
CREATE POLICY external_course_mappings_tenant_isolation ON "external_course_mappings"
  USING (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid)
  WITH CHECK (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid);

ALTER TABLE "external_topics" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS external_topics_tenant_isolation ON "external_topics";
CREATE POLICY external_topics_tenant_isolation ON "external_topics"
  USING (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid)
  WITH CHECK (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid);

ALTER TABLE "external_classwork_items" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS external_classwork_items_tenant_isolation ON "external_classwork_items";
CREATE POLICY external_classwork_items_tenant_isolation ON "external_classwork_items"
  USING (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid)
  WITH CHECK (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid);

ALTER TABLE "external_classwork_attachments" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS external_classwork_attachments_tenant_isolation ON "external_classwork_attachments";
CREATE POLICY external_classwork_attachments_tenant_isolation ON "external_classwork_attachments"
  USING (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid)
  WITH CHECK (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid);

ALTER TABLE "external_learner_assignments" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS external_learner_assignments_tenant_isolation ON "external_learner_assignments";
CREATE POLICY external_learner_assignments_tenant_isolation ON "external_learner_assignments"
  USING (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid)
  WITH CHECK (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid);

ALTER TABLE "external_submissions" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS external_submissions_tenant_isolation ON "external_submissions";
CREATE POLICY external_submissions_tenant_isolation ON "external_submissions"
  USING (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid)
  WITH CHECK (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid);

ALTER TABLE "external_content_alignments" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS external_content_alignments_tenant_isolation ON "external_content_alignments";
CREATE POLICY external_content_alignments_tenant_isolation ON "external_content_alignments"
  USING (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid)
  WITH CHECK (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid);

ALTER TABLE "integration_sync_cursors" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS integration_sync_cursors_tenant_isolation ON "integration_sync_cursors";
CREATE POLICY integration_sync_cursors_tenant_isolation ON "integration_sync_cursors"
  USING (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid)
  WITH CHECK (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid);

ALTER TABLE "integration_notification_registrations" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS integration_notification_registrations_tenant_isolation ON "integration_notification_registrations";
CREATE POLICY integration_notification_registrations_tenant_isolation ON "integration_notification_registrations"
  USING (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid)
  WITH CHECK (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid);

ALTER TABLE "learner_instructional_queue" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS learner_instructional_queue_tenant_isolation ON "learner_instructional_queue";
CREATE POLICY learner_instructional_queue_tenant_isolation ON "learner_instructional_queue"
  USING (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid)
  WITH CHECK (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid);
