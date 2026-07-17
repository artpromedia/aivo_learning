-- Store the normalized SIS export payload on the job row so the crash-recovery
-- watchdog can re-run a job stuck in queued/running without the original HTTP
-- request. Every roster upsert is keyed on a natural sourcedId, so a re-run
-- converges (idempotent).
ALTER TABLE "enterprise_sis_import_jobs"
  ADD COLUMN IF NOT EXISTS "payload_json" jsonb;
