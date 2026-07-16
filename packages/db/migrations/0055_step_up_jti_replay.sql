-- Durable single-use step-up token jti ledger (replay protection).
-- (Hand-numbered companion of the journaled
-- packages/db/drizzle/0161_step_up_jti_replay.sql — both are fully
-- idempotent so either order of application is safe.)
--
-- identity-svc previously tracked consumed step-up jtis in a process-local
-- Map, which forgave replays across restarts and between replicas. This
-- table makes consumption an atomic INSERT ... ON CONFLICT DO NOTHING:
-- a conflict means the token was already used anywhere in the fleet.

BEGIN;

CREATE TABLE IF NOT EXISTS consumed_step_up_jtis (
  jti         VARCHAR(64) PRIMARY KEY,
  user_id     TEXT,
  consumed_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  expires_at  TIMESTAMPTZ NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_consumed_step_up_jtis_expires
  ON consumed_step_up_jtis (expires_at);

COMMIT;
