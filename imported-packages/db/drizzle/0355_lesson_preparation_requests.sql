-- B01 (frontend audit F02): durable lesson-preparation requests.
--
-- The lesson-shell readiness projection may only say "preparing" when a real
-- preparation request/job exists for the (learner, tutor, objective) cell.
-- This table is that durable record: created idempotently by
-- POST /api/learning/lesson-shell/prepare-request, read by the /tutors
-- readiness projection, and moved to 'ready' when a serve for the same
-- (learner, tutor) commits. Additive; no existing table changes.

CREATE TABLE IF NOT EXISTS "lesson_preparation_requests" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "tenant_id" uuid NOT NULL REFERENCES "tenants"("id") ON DELETE cascade,
  "learner_id" uuid NOT NULL REFERENCES "learners"("id") ON DELETE cascade,
  "tutor_slug" text NOT NULL,
  "objective_id" text NOT NULL DEFAULT '',
  "objective_version" text NOT NULL DEFAULT '',
  "status" text NOT NULL DEFAULT 'requested',
  "requested_by" uuid,
  "created_at" timestamptz NOT NULL DEFAULT now(),
  "updated_at" timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT "lesson_preparation_requests_status_ck"
    CHECK ("status" IN ('requested', 'running', 'ready', 'failed', 'outdated'))
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "lesson_preparation_requests_cell_uidx"
  ON "lesson_preparation_requests" ("learner_id", "tutor_slug", "objective_id", "objective_version");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "lesson_preparation_requests_learner_idx"
  ON "lesson_preparation_requests" ("learner_id", "status");
