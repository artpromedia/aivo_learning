-- Down migration for 0270_alignment_machine_states.
-- Drops the machine-state columns; the legacy review_status column was never
-- removed, so eligibility falls back to the approval-gated model it encodes.

DROP INDEX IF EXISTS "external_content_alignments_state_idx";

ALTER TABLE "external_content_alignments"
  DROP CONSTRAINT IF EXISTS "external_content_alignments_machine_state_chk";

ALTER TABLE "external_content_alignments"
  DROP COLUMN IF EXISTS "machine_state",
  DROP COLUMN IF EXISTS "source_fingerprint",
  DROP COLUMN IF EXISTS "policy_version",
  DROP COLUMN IF EXISTS "authorization_generation",
  DROP COLUMN IF EXISTS "resolved_at";
