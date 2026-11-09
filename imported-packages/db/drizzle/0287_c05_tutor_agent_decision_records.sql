-- C05 — serialize tutor-agent decisions and deduplicate their effects.
--
-- The tutor-agent turn (tutor-svc agent/orchestrator.ts) used to detect a
-- replayed scoring receipt from an in-memory list inside
-- tutor_sessions.agent_state, run the model and every tool effect, and only
-- then blind-save the state. Two concurrent deliveries of one receipt both
-- acted and then overwrote each other's counters; a crash between an
-- evidence/memory write and the final save repeated that effect on retry.
--
--   * tutor_agent_decisions — the durable per-receipt decision record AND the
--     atomic claim. UNIQUE (tenant_id, receipt_event_id) is the arbiter: one
--     INSERT ... ON CONFLICT DO NOTHING per turn either owns the receipt or
--     finds the prior record (replayed when decided, reported in-progress
--     while its bounded lease is live, recovered once it expired). The record
--     binds the receipt to the AUTHORIZED ATTEMPT (attempt_id = the lesson-
--     shell run the agent session was opened for), so a second agent session
--     on the same lesson run replays instead of minting a second effect.
--     `seq` is assigned under the session row lock at finalize and is UNIQUE
--     per session (monotonic decision order across replicas).
--   * tutor_agent_effects — the idempotency ledger for effectful tool calls
--     (file_evidence, propose_recommendation, remember). effect_key is the
--     server-issued identity (sha256 over tenant, learner, attempt, receipt,
--     call position, tool); a repeated identity returns the stored result.
--   * tutor_session_evidence.effect_key / tutor_memories.effect_key — the
--     same identity on the written rows, UNIQUE where set, so the writers
--     themselves refuse a duplicate (ON CONFLICT DO NOTHING). Existing rows
--     keep NULL: nothing is backfilled (no identity can be reconstructed).
--   * Erasure: both ledgers are learner-keyed records. Their learner_id /
--     session_id references CASCADE (and effects cascade from their
--     decision), so a right-to-erasure delete of tutor_sessions / learners
--     (learning-svc governance, identity-svc account deletion) never trips
--     on them; learning-svc governance also deletes and counts them
--     explicitly. claim_token on the effect row names the decision claim
--     that started the effect, so the CURRENT holder of that claim can
--     re-take its own interrupted (still pending) effect without waiting
--     out the lease.
CREATE TABLE IF NOT EXISTS "tutor_agent_decisions" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "tenant_id" uuid NOT NULL REFERENCES "tenants"("id"),
  "learner_id" uuid NOT NULL REFERENCES "learners"("id") ON DELETE CASCADE,
  "session_id" uuid NOT NULL REFERENCES "tutor_sessions"("id") ON DELETE CASCADE,
  "attempt_id" varchar(64) NOT NULL,
  "receipt_source" varchar(32) NOT NULL,
  "receipt_event_id" varchar(128) NOT NULL,
  "status" varchar(16) DEFAULT 'in_progress' NOT NULL,
  "claim_token" uuid NOT NULL,
  "lease_expires_at" timestamp with time zone NOT NULL,
  "attempts" integer DEFAULT 1 NOT NULL,
  "seq" integer,
  "decision" jsonb,
  "trace_id" uuid,
  "last_error" text,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL,
  "decided_at" timestamp with time zone
);--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "tutor_agent_decisions_receipt_uq"
  ON "tutor_agent_decisions" ("tenant_id", "receipt_event_id");--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "tutor_agent_decisions_session_seq_uq"
  ON "tutor_agent_decisions" ("session_id", "seq")
  WHERE "seq" IS NOT NULL;--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "tutor_agent_decisions_session_idx"
  ON "tutor_agent_decisions" ("session_id", "created_at");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "tutor_agent_decisions_attempt_idx"
  ON "tutor_agent_decisions" ("attempt_id", "created_at");--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "tutor_agent_effects" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "effect_key" varchar(64) NOT NULL,
  "tenant_id" uuid NOT NULL REFERENCES "tenants"("id"),
  "learner_id" uuid NOT NULL REFERENCES "learners"("id") ON DELETE CASCADE,
  "session_id" uuid NOT NULL REFERENCES "tutor_sessions"("id") ON DELETE CASCADE,
  "attempt_id" varchar(64) NOT NULL,
  "receipt_event_id" varchar(128) NOT NULL,
  "decision_id" uuid REFERENCES "tutor_agent_decisions"("id") ON DELETE CASCADE,
  "claim_token" uuid NOT NULL,
  "position" integer NOT NULL,
  "tool" varchar(64) NOT NULL,
  "status" varchar(16) DEFAULT 'pending' NOT NULL,
  "result" jsonb,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "completed_at" timestamp with time zone
);--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "tutor_agent_effects_key_uq"
  ON "tutor_agent_effects" ("effect_key");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "tutor_agent_effects_session_idx"
  ON "tutor_agent_effects" ("session_id", "created_at");--> statement-breakpoint
ALTER TABLE "tutor_session_evidence" ADD COLUMN IF NOT EXISTS "effect_key" varchar(64);--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "tutor_session_evidence_effect_key_uq"
  ON "tutor_session_evidence" ("effect_key")
  WHERE "effect_key" IS NOT NULL;--> statement-breakpoint
ALTER TABLE "tutor_memories" ADD COLUMN IF NOT EXISTS "effect_key" varchar(64);--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "tutor_memories_effect_key_uq"
  ON "tutor_memories" ("effect_key")
  WHERE "effect_key" IS NOT NULL;
