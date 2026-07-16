-- Rollback for 0161_step_up_jti_replay.
--
-- Dropping the ledger returns replay protection to the process-local
-- in-memory path (dev only; production boot refuses to run without the
-- durable store). Rows are short-lived (minutes), so no data is exported
-- on rollback.
DROP INDEX IF EXISTS "idx_consumed_step_up_jtis_expires";
--> statement-breakpoint
DROP TABLE IF EXISTS "consumed_step_up_jtis";
