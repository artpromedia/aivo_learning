-- WS3 — retained contribution submission versions.
-- Append-only snapshot journal for care-team submissions: every insert and
-- update on parent_assessments, teacher_assessments, therapist_assessments
-- and caregiver_observations writes one row here in the same transaction.
-- Owner: family-svc (hub reads) + assessment-svc (assessment writers).
-- Versioning is server-computed per (source_kind, source_id): inserts get 1,
-- updates get prior max + 1 under the source row's lock. Rows are never
-- updated or deleted — prior values are reconstructable from `snapshot`.

CREATE TABLE IF NOT EXISTS "contribution_submission_versions" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "tenant_id" uuid NOT NULL,
  "learner_id" uuid NOT NULL,
  -- parent_assessment | caregiver_observation | teacher_assessment | therapist_assessment
  "source_kind" varchar(40) NOT NULL,
  "source_id" uuid NOT NULL,
  "submitted_by" uuid,
  "version" integer NOT NULL,
  "snapshot" jsonb DEFAULT '{}'::jsonb NOT NULL,
  "touched_fields" text[] DEFAULT '{}' NOT NULL,
  "created_at" timestamp DEFAULT now() NOT NULL
);

CREATE UNIQUE INDEX IF NOT EXISTS "uq_csv_source_version" ON "contribution_submission_versions" ("source_kind", "source_id", "version");

CREATE INDEX IF NOT EXISTS "idx_csv_tenant_learner" ON "contribution_submission_versions" ("tenant_id", "learner_id");

CREATE INDEX IF NOT EXISTS "idx_csv_source" ON "contribution_submission_versions" ("source_kind", "source_id");
