-- Rollback for 0055_step_up_jti_replay.
--
-- Dropping the ledger returns replay protection to the process-local
-- in-memory path (dev only; production boot refuses to run without the
-- durable store). Rows are short-lived (minutes), so no data is exported
-- on rollback.

BEGIN;

DROP INDEX IF EXISTS idx_consumed_step_up_jtis_expires;
DROP TABLE IF EXISTS consumed_step_up_jtis;

COMMIT;
