-- ============================================================================
-- Syllabus → classroom alignment (SG06 / SI06): durable upload link intent.
-- Owner: family-svc (teacher syllabus-link).
-- ============================================================================
-- POST /api/teacher/syllabus-link {source:"upload"} used to keep the target
-- class only in an audit row, so after the parse finished (or the page was
-- reloaded) nothing knew WHICH class the upload was meant for. This row is
-- that intent: (classroom, document, requesting teacher, parse job).
--
-- It is an INTENT, never an authority: it grants nothing and publishes
-- nothing. The link state a client sees (parsing → needs_review →
-- published_not_linked → scheduled/linked) is DERIVED at read time from the
-- canonical rows (curriculum_parse_jobs, curriculum_versions,
-- curriculum_assignments), and class ownership is re-checked on every read,
-- so a reassigned class or a foreign teacher never resumes someone else's
-- link. A human still reviews and publishes the parsed draft.
-- Adult staff workflow data; no learner data.
-- ============================================================================

CREATE TABLE IF NOT EXISTS "curriculum_link_intents" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "tenant_id" uuid REFERENCES "tenants"("id"),
  "classroom_id" uuid NOT NULL REFERENCES "classrooms"("id") ON DELETE CASCADE,
  "document_id" uuid NOT NULL REFERENCES "curriculum_documents"("id") ON DELETE CASCADE,
  "parse_job_id" uuid REFERENCES "curriculum_parse_jobs"("id") ON DELETE SET NULL,
  "requested_by" uuid NOT NULL REFERENCES "users"("id"),
  "created_at" timestamp with time zone NOT NULL DEFAULT now(),
  "updated_at" timestamp with time zone NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS "curriculum_link_intents_class_document_uq"
  ON "curriculum_link_intents" ("classroom_id", "document_id");
CREATE INDEX IF NOT EXISTS "curriculum_link_intents_job_idx"
  ON "curriculum_link_intents" ("parse_job_id");
CREATE INDEX IF NOT EXISTS "curriculum_link_intents_requester_idx"
  ON "curriculum_link_intents" ("requested_by", "updated_at");
