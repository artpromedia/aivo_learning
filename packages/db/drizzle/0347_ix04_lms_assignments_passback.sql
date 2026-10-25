-- 0347_ix04_lms_assignments_passback (IX04 — work lands in the gradebook)
-- Owner: integration-svc (the only writer of both tables). Additive.
--
-- 1. `lms_assignments` — one row per AIVO activity a teacher assigned inside
--    an LMS: an LTI 1.3 resource link (deep-linked or launched with an AGS
--    line item) or a Google Classroom / Canvas / Schoology coursework item
--    created through the provider API. It carries what the passback worker
--    needs to post (line item URL or provider course/assignment ids), what
--    the intake matches a completion event against (classroom + activity),
--    and the teacher's choice: grading_mode 'graded' (mastery-based score)
--    or 'completion' (completion credit). AIVO work done outside an
--    assignment matches no row and posts nothing.
--    * provider 'lti'  -> platform_id NOT NULL, connection_id NULL,
--      external_course_id = the LTI context id; resource_link_id/lineitem_url
--      bind on the first launch of the resource link (status 'pending_link'
--      until then; an ACTIVE lti row always has a lineitem_url).
--    * API providers   -> connection_id NOT NULL (integration_connections),
--      platform_id NULL, external_assignment_id NOT NULL (coursework id).
--    * issuer: the LTI `iss`, or the provider API origin for API providers
--      ('https://classroom.googleapis.com', the Canvas instance origin, the
--      Schoology API origin) — so two LMS instances in one tenant never
--      collide on provider-native ids.
-- 2. `lms_passback_attempts` — the durable per-(assignment, event) ledger the
--    worker drains: idempotency_key UNIQUE ('lms-passback:<assignment>:
--    <event type>:<source event id>'), bounded exponential retry
--    (pending/failed -> posted | dead), score/progress exactly as posted.
--    last_error / basis_reason are machine codes only (CHECKed) — never a
--    provider response body, a name, an email or any profile field.
--
-- Privacy: neither table has a column for accommodations, functioning
-- level, IEP/504, disability, sensory or grade/delivery-band data; the score
-- columns are the ONLY learner-performance values stored.
CREATE TABLE IF NOT EXISTS "lms_assignments" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "tenant_id" uuid NOT NULL REFERENCES "tenants"("id"),
  "provider" text NOT NULL,
  "platform_id" uuid REFERENCES "lti_platforms"("id") ON DELETE CASCADE,
  "connection_id" uuid REFERENCES "integration_connections"("id") ON DELETE CASCADE,
  "issuer" text DEFAULT '' NOT NULL,
  "resource_link_id" uuid REFERENCES "lti_resource_links"("id") ON DELETE SET NULL,
  "lineitem_url" text,
  "external_course_id" text NOT NULL,
  "external_assignment_id" text,
  "classroom_id" uuid REFERENCES "classrooms"("id") ON DELETE SET NULL,
  "activity_type" text NOT NULL,
  "activity_id" text NOT NULL,
  "title" text NOT NULL,
  "grading_mode" text DEFAULT 'graded' NOT NULL,
  "score_maximum" numeric(10, 2) DEFAULT 100 NOT NULL,
  "created_by_user_id" uuid REFERENCES "users"("id") ON DELETE SET NULL,
  "status" text DEFAULT 'active' NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT "lms_assignments_provider_chk" CHECK ("provider" IN ('lti', 'google_classroom', 'canvas', 'schoology')),
  CONSTRAINT "lms_assignments_provider_ref_chk" CHECK (
    ("provider" = 'lti' AND "platform_id" IS NOT NULL AND "connection_id" IS NULL)
    OR ("provider" <> 'lti' AND "connection_id" IS NOT NULL AND "platform_id" IS NULL AND "resource_link_id" IS NULL)
  ),
  CONSTRAINT "lms_assignments_api_assignment_chk" CHECK ("provider" = 'lti' OR "external_assignment_id" IS NOT NULL),
  CONSTRAINT "lms_assignments_lti_active_lineitem_chk" CHECK ("provider" <> 'lti' OR "status" <> 'active' OR "lineitem_url" IS NOT NULL),
  CONSTRAINT "lms_assignments_activity_type_chk" CHECK ("activity_type" IN ('tutor_unit', 'skill_practice', 'assessment', 'homework')),
  CONSTRAINT "lms_assignments_activity_id_chk" CHECK (char_length("activity_id") BETWEEN 1 AND 256),
  CONSTRAINT "lms_assignments_title_chk" CHECK (char_length("title") BETWEEN 1 AND 500),
  CONSTRAINT "lms_assignments_grading_mode_chk" CHECK ("grading_mode" IN ('graded', 'completion')),
  CONSTRAINT "lms_assignments_score_maximum_chk" CHECK ("score_maximum" > 0),
  CONSTRAINT "lms_assignments_status_chk" CHECK ("status" IN ('pending_link', 'active', 'archived'))
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "lms_assignments_resource_link_uq" ON "lms_assignments" USING btree ("tenant_id","provider","resource_link_id") WHERE "resource_link_id" IS NOT NULL;
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "lms_assignments_external_assignment_uq" ON "lms_assignments" USING btree ("tenant_id","provider","issuer","external_course_id","external_assignment_id") WHERE "external_assignment_id" IS NOT NULL;
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "lms_assignments_classroom_status_idx" ON "lms_assignments" USING btree ("tenant_id","classroom_id","status");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "lms_assignments_activity_idx" ON "lms_assignments" USING btree ("tenant_id","activity_type","activity_id") WHERE "status" = 'active';
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "lms_assignments_platform_idx" ON "lms_assignments" USING btree ("platform_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "lms_assignments_connection_idx" ON "lms_assignments" USING btree ("connection_id");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "lms_passback_attempts" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "tenant_id" uuid NOT NULL REFERENCES "tenants"("id"),
  "assignment_id" uuid NOT NULL REFERENCES "lms_assignments"("id") ON DELETE CASCADE,
  "learner_id" uuid NOT NULL REFERENCES "learners"("id") ON DELETE CASCADE,
  "source_event_type" text NOT NULL,
  "source_event_id" text NOT NULL,
  "idempotency_key" text NOT NULL,
  "status" text DEFAULT 'pending' NOT NULL,
  "attempts" integer DEFAULT 0 NOT NULL,
  "max_attempts" integer DEFAULT 8 NOT NULL,
  "next_attempt_at" timestamp with time zone DEFAULT now() NOT NULL,
  "last_status_code" integer,
  "last_error" text,
  "score_basis" text NOT NULL,
  "basis_reason" text,
  "score_given" numeric(10, 2),
  "score_maximum" numeric(10, 2) NOT NULL,
  "activity_progress" text DEFAULT 'Completed' NOT NULL,
  "grading_progress" text NOT NULL,
  "occurred_at" timestamp with time zone NOT NULL,
  "posted_at" timestamp with time zone,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT "lms_passback_attempts_event_type_chk" CHECK ("source_event_type" IN ('learning.lesson_completed', 'assessment.completed', 'homework.session.completed')),
  CONSTRAINT "lms_passback_attempts_event_id_chk" CHECK (char_length("source_event_id") BETWEEN 1 AND 256),
  CONSTRAINT "lms_passback_attempts_status_chk" CHECK ("status" IN ('pending', 'posted', 'failed', 'dead', 'skipped')),
  CONSTRAINT "lms_passback_attempts_attempts_chk" CHECK ("attempts" >= 0 AND "max_attempts" > 0),
  CONSTRAINT "lms_passback_attempts_last_error_chk" CHECK ("last_error" IS NULL OR "last_error" ~ '^[a-z0-9_.:-]{1,120}$'),
  CONSTRAINT "lms_passback_attempts_basis_chk" CHECK ("score_basis" IN ('mastery', 'completion_credit', 'completion_only')),
  CONSTRAINT "lms_passback_attempts_basis_reason_chk" CHECK ("basis_reason" IS NULL OR "basis_reason" ~ '^[a-z0-9_.:-]{1,120}$'),
  CONSTRAINT "lms_passback_attempts_score_chk" CHECK (
    "score_maximum" > 0
    AND ("score_given" IS NULL OR ("score_given" >= 0 AND "score_given" <= "score_maximum"))
    AND (("score_basis" = 'completion_only') = ("score_given" IS NULL))
  ),
  CONSTRAINT "lms_passback_attempts_homework_chk" CHECK ("source_event_type" <> 'homework.session.completed' OR "score_basis" = 'completion_only'),
  CONSTRAINT "lms_passback_attempts_activity_progress_chk" CHECK ("activity_progress" IN ('Initialized', 'Started', 'InProgress', 'Submitted', 'Completed')),
  CONSTRAINT "lms_passback_attempts_grading_progress_chk" CHECK ("grading_progress" IN ('FullyGraded', 'Pending', 'PendingManual', 'Failed', 'NotReady')),
  CONSTRAINT "lms_passback_attempts_posted_chk" CHECK ("status" <> 'posted' OR "posted_at" IS NOT NULL)
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "lms_passback_attempts_idempotency_uq" ON "lms_passback_attempts" USING btree ("idempotency_key");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "lms_passback_attempts_drain_idx" ON "lms_passback_attempts" USING btree ("status","next_attempt_at");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "lms_passback_attempts_assignment_idx" ON "lms_passback_attempts" USING btree ("assignment_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "lms_passback_attempts_learner_idx" ON "lms_passback_attempts" USING btree ("tenant_id","learner_id","created_at");
