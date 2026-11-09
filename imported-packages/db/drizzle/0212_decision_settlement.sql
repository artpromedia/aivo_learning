-- C2C-002 (Workstream B3 backend) — durable settlement receipts for
-- client-outbox commands.
--
-- The web/mobile outboxes keep an honest local ledger (sync_pending →
-- synced | sync_failed), but "synced" was only as durable as the route
-- that accepted the write, and nothing let a SECOND device prove what had
-- settled after a device change. One insert-only row per client command,
-- keyed by the client's idempotency UUID, carrying the frozen
-- AppliedDecisionReceipt the charter requires before any surface shows
-- settled state. Identical replay returns the original receipt; a
-- different payload under the same command id is a conflict, never an
-- overwrite; actor attribution is immutable because rows are never
-- updated.
CREATE TABLE IF NOT EXISTS "decision_settlement_receipts" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "command_id" varchar(128) NOT NULL,
  "tenant_id" uuid NOT NULL,
  "learner_id" uuid NOT NULL,
  "device_id" varchar(128) NOT NULL,
  "command_kind" varchar(64) NOT NULL,
  "payload_sha256" char(64) NOT NULL,
  "actor_kind" varchar(16) NOT NULL,
  "actor_id" varchar(128),
  "authoritative_revision" varchar(128) NOT NULL,
  "receipt" jsonb NOT NULL,
  "applied_at" timestamp with time zone NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "decision_settlement_command_uq"
  ON "decision_settlement_receipts" ("command_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "decision_settlement_learner_idx"
  ON "decision_settlement_receipts" ("learner_id", "created_at");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "decision_settlement_tenant_idx"
  ON "decision_settlement_receipts" ("tenant_id");
