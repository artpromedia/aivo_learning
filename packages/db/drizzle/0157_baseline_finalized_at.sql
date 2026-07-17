-- Separate "adaptive run finished" (status='completed', set by /respond) from
-- "baseline finalized" (all downstream writes committed, set by /finalize).
-- Without this a session was marked completed by the last /respond and the
-- finalize idempotency guard could short-circuit before any profile/mastery
-- write ran. finalizedAt is the authoritative finalized marker.
ALTER TABLE "adaptive_baseline_sessions"
  ADD COLUMN IF NOT EXISTS "finalized_at" timestamp;
