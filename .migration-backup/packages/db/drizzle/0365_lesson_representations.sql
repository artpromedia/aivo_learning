-- P4 (D01 handoff): representation.v1 — durable representation requests.
--
-- One row per (lesson session, client requestId): the learner's intent, its
-- idempotency digest, the generated delivery (wire projection + the
-- server-held replacement step the atomic apply splices) and the lifecycle
-- status (pending → delivered → applied, or failed/refused). The row IS the
-- durable receipt the contract's GET reread returns, the pending-recovery
-- source after a client restart, and the adult explanation's history — no
-- second ledger.
--
-- Learner data: tenant-scoped RLS, same pattern as learner_theme_uses.
CREATE TABLE "lesson_representation_requests" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "tenant_id" uuid NOT NULL REFERENCES "tenants"("id"),
  "learner_id" uuid NOT NULL REFERENCES "learners"("id") ON DELETE CASCADE,
  "lesson_session_id" uuid NOT NULL REFERENCES "lesson_sessions"("id") ON DELETE CASCADE,
  "request_id" varchar(128) NOT NULL,
  "step_id" text NOT NULL,
  "kind" varchar(32) NOT NULL,
  "base_plan_version" integer NOT NULL,
  "content_version" text NOT NULL,
  "body_sha256" varchar(64) NOT NULL,
  "requested_by" varchar(16) NOT NULL DEFAULT 'learner',
  "status" varchar(16) NOT NULL DEFAULT 'pending',
  -- {code, retryable, alternatives[]} when failed/refused.
  "failure" jsonb,
  -- The WIRE delivery (client-safe projection; never the answer key).
  "delivery" jsonb,
  -- The server-held replacement step the apply splices (answers intact;
  -- never returned on the wire).
  "server_step" jsonb,
  "revision_id" uuid,
  "applied_plan_version" integer,
  "applied_at" timestamp with time zone,
  "created_at" timestamp with time zone NOT NULL DEFAULT now(),
  "updated_at" timestamp with time zone NOT NULL DEFAULT now(),
  CONSTRAINT "uq_lesson_repr_request" UNIQUE ("lesson_session_id", "request_id")
);
--> statement-breakpoint
CREATE INDEX "lesson_repr_session_step_idx"
  ON "lesson_representation_requests" ("lesson_session_id", "step_id", "created_at");
--> statement-breakpoint
ALTER TABLE "lesson_representation_requests" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY "lesson_repr_requests_tenant" ON "lesson_representation_requests"
  USING ("tenant_id"::text = current_setting('app.tenant_id', true))
  WITH CHECK ("tenant_id"::text = current_setting('app.tenant_id', true));
