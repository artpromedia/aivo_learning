-- Durable single-use step-up token jti ledger (replay protection).
-- (Journaled copy of the hand-numbered
-- packages/db/migrations/0055_step_up_jti_replay.sql — both are fully
-- idempotent so either order of application is safe.)
--
-- identity-svc previously tracked consumed step-up jtis in a process-local
-- Map, which forgave replays across restarts and between replicas. This
-- table makes consumption an atomic INSERT ... ON CONFLICT DO NOTHING:
-- a conflict means the token was already used anywhere in the fleet.
CREATE TABLE IF NOT EXISTS "consumed_step_up_jtis" (
  "jti" varchar(64) PRIMARY KEY NOT NULL,
  "user_id" text,
  "consumed_at" timestamp with time zone DEFAULT now() NOT NULL,
  "expires_at" timestamp with time zone NOT NULL
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_consumed_step_up_jtis_expires" ON "consumed_step_up_jtis" ("expires_at");
