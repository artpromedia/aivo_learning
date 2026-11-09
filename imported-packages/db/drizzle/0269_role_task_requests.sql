-- ============================================================================
-- R19 (2026-09-17 recheck) — durable role-task request records.
-- ============================================================================
-- The role-task contract declared observation_requested and
-- iep_input_requested as no-producer kinds: nothing wrote a REQUEST, so the
-- caregiver/therapist feeds could never carry them. This table is that
-- producer: one person asking another for a specific contribution about a
-- specific learner, with lifecycle (REQUESTED → COMPLETED | WITHDRAWN |
-- EXPIRED), idempotent creation and withdrawal. class_starting_soon stays a
-- declared gap — no authoritative class-schedule source carries start times.
-- ============================================================================

CREATE TABLE IF NOT EXISTS "role_task_requests" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "tenant_id" uuid NOT NULL REFERENCES "tenants"("id"),
  "kind" varchar(40) NOT NULL,
  "requester_user_id" uuid NOT NULL REFERENCES "users"("id"),
  "recipient_user_id" uuid NOT NULL REFERENCES "users"("id"),
  "learner_id" uuid NOT NULL REFERENCES "learners"("id"),
  "note" text,
  "due_at" timestamp with time zone,
  "timezone" varchar(64),
  "status" varchar(16) NOT NULL DEFAULT 'REQUESTED',
  "client_request_id" varchar(64),
  "completed_at" timestamp with time zone,
  "withdrawn_at" timestamp with time zone,
  "created_at" timestamp with time zone NOT NULL DEFAULT now(),
  "updated_at" timestamp with time zone NOT NULL DEFAULT now(),
  CONSTRAINT "role_task_requests_kind_chk" CHECK (
    "kind" IN ('observation_requested', 'iep_input_requested')
  ),
  CONSTRAINT "role_task_requests_status_chk" CHECK (
    "status" IN ('REQUESTED', 'COMPLETED', 'WITHDRAWN', 'EXPIRED')
  )
);

CREATE INDEX IF NOT EXISTS "idx_role_task_requests_recipient"
  ON "role_task_requests" ("recipient_user_id", "status");
CREATE INDEX IF NOT EXISTS "idx_role_task_requests_learner"
  ON "role_task_requests" ("learner_id");
CREATE UNIQUE INDEX IF NOT EXISTS "role_task_requests_idem_uq"
  ON "role_task_requests" ("requester_user_id", "client_request_id")
  WHERE "client_request_id" IS NOT NULL;
