-- SIS import idempotency + crash recovery (integration-svc hardening).
-- A retried import request must resolve to the SAME job, not enqueue an
-- untracked duplicate that re-pushes every roster row. The unique
-- (district_id, idempotency_key) index makes the enqueue atomic and
-- fail-closed via INSERT ... ON CONFLICT DO NOTHING. heartbeat_at lets a
-- watchdog re-claim jobs stuck in queued/running after a crash.

-- Existing rows (if any) need a backfilled key before the NOT NULL + unique
-- index can apply. Use the row id, which is globally unique.
ALTER TABLE "enterprise_sis_import_jobs"
  ADD COLUMN IF NOT EXISTS "idempotency_key" varchar(128);
--> statement-breakpoint
UPDATE "enterprise_sis_import_jobs"
  SET "idempotency_key" = "id"::text
  WHERE "idempotency_key" IS NULL;
--> statement-breakpoint
ALTER TABLE "enterprise_sis_import_jobs"
  ALTER COLUMN "idempotency_key" SET NOT NULL;
--> statement-breakpoint
ALTER TABLE "enterprise_sis_import_jobs"
  ADD COLUMN IF NOT EXISTS "heartbeat_at" timestamp;
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "uq_enterprise_sis_jobs_idem"
  ON "enterprise_sis_import_jobs" USING btree ("district_id", "idempotency_key");
