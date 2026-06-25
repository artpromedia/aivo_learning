-- COPPA/FERPA right-to-be-forgotten — deletion request workflow.
--
-- deletion_requests: tracks a learner deletion through the lifecycle
--   PENDING_REVIEW → SOFT_DELETED → READY_FOR_HARD_DELETE → HARD_DELETED
-- (or BLOCKED_BY_RETENTION_HOLD / CANCELLED). Backs the `deletion-store.ts`
-- Postgres implementation so in-flight approvals survive service restart and
-- remain queryable for compliance audits — the prior in-memory map silently
-- lost parents' RTBF requests on every deploy.

CREATE TABLE IF NOT EXISTS "deletion_requests" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "learner_id" uuid NOT NULL,
  "requester_id" uuid NOT NULL,
  "requester_role" varchar(40) NOT NULL,
  "status" varchar(40) DEFAULT 'PENDING_REVIEW' NOT NULL,
  "export_before_delete" jsonb DEFAULT 'true'::jsonb,
  "retention_hold_json" jsonb,
  "created_at" timestamp DEFAULT now() NOT NULL,
  "updated_at" timestamp DEFAULT now() NOT NULL
);
CREATE INDEX IF NOT EXISTS "idx_deletion_requests_learner" ON "deletion_requests" ("learner_id");
CREATE INDEX IF NOT EXISTS "idx_deletion_requests_status" ON "deletion_requests" ("status");
