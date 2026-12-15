-- D20 Phase B Proposal 3: automatic student matching unmatched / conflict queue
-- (Choice #4: SIS ID -> email -> LTI link, with unmatched/ambiguous students in school-admin queue).

CREATE TABLE IF NOT EXISTS "student_match_queue" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "tenant_id" uuid NOT NULL REFERENCES "tenants"("id") ON DELETE CASCADE,
  "connection_id" uuid NOT NULL REFERENCES "integration_connections"("id") ON DELETE CASCADE,
  "school_id" uuid REFERENCES "schools"("id") ON DELETE SET NULL,
  "provider" text NOT NULL,
  "external_student_id" text NOT NULL,
  "external_sis_id" text,
  "external_email" text,
  "display_name" text NOT NULL,
  "reason" text NOT NULL CHECK ("reason" IN ('unmatched', 'ambiguous_email', 'ambiguous_sis_id')),
  "candidate_learner_ids" jsonb NOT NULL DEFAULT '[]'::jsonb,
  "status" text NOT NULL DEFAULT 'pending' CHECK ("status" IN ('pending', 'matched', 'dismissed')),
  "resolved_learner_id" uuid REFERENCES "learners"("id") ON DELETE SET NULL,
  "resolved_by_user_id" uuid REFERENCES "users"("id") ON DELETE SET NULL,
  "resolved_at" timestamptz,
  "created_at" timestamptz NOT NULL DEFAULT now(),
  "updated_at" timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS "uq_student_match_queue_conn_ext"
  ON "student_match_queue" ("tenant_id", "connection_id", "external_student_id");

CREATE INDEX IF NOT EXISTS "idx_student_match_queue_pending"
  ON "student_match_queue" ("tenant_id", "connection_id", "status");
