-- ============================================================================
-- R06 (2026-09-17 recheck) — durable inbox states for notification dedup.
-- ============================================================================
-- The Google push route recorded an event as PROCESSED before enqueueing its
-- delta job. If the queue enqueue failed (or the process died in the window),
-- the provider's redelivery read the dedup row and was acknowledged WITHOUT
-- the job ever being restored — silently lost synchronization work.
--
-- The route now records RECEIVED first and advances to PROCESSED only after
-- the work is actually enqueued; a failed enqueue is recorded ENQUEUE_FAILED
-- and the redelivery re-processes it. This migration admits the two new
-- non-terminal states into the outcome check constraint.
-- ============================================================================

ALTER TABLE "integration_event_dedup"
  DROP CONSTRAINT "integration_event_dedup_outcome_chk";

ALTER TABLE "integration_event_dedup"
  ADD CONSTRAINT "integration_event_dedup_outcome_chk" CHECK (
    "outcome" IN (
      'RECEIVED',
      'ENQUEUE_FAILED',
      'PROCESSED',
      'SKIPPED_DUPLICATE',
      'SKIPPED_UNKNOWN',
      'FAILED'
    )
  );
