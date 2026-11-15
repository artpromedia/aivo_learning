-- ============================================================================
-- DOWN migration for journaled migration 0411_safety_hard_flag_queue
-- Reverses: drizzle/0411_safety_hard_flag_queue.sql
-- Hand-written and reviewed. Apply via:
--   pnpm --filter @aivo/db run db:migrate:down   (never psql by hand in prod)
--
-- Rollback analysis (reviewed): 0411 adds one table. Its unsent rows are
-- child-safety hard flags whose moderator page has not been made yet, so the
-- down REFUSES while any row has sent_at IS NULL: dropping them would lose a
-- flag nobody has seen. Drain the queue first (comms-svc's
-- comms.safety-queue-resend job, or page the moderator by hand and set
-- sent_at), then re-run. Sent rows are delivery history only and are dropped
-- with the table. Code before 0411 never reads the table, so a rolled-back
-- comms-svc falls back to the pod-file queue it had.
-- ============================================================================

DO $$
DECLARE
  unsent bigint := 0;
BEGIN
  IF to_regclass('public.safety_hard_flag_queue') IS NOT NULL THEN
    EXECUTE 'SELECT count(*) FROM "safety_hard_flag_queue" WHERE "sent_at" IS NULL' INTO unsent;
  END IF;
  IF unsent > 0 THEN
    RAISE EXCEPTION '0411 down refused: safety_hard_flag_queue holds % unsent hard flag(s); drain it first', unsent;
  END IF;
END
$$;

DROP INDEX IF EXISTS "safety_hard_flag_queue_unsent_idx";

DROP TABLE IF EXISTS "safety_hard_flag_queue";
