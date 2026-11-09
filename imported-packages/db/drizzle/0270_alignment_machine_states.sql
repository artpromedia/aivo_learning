-- ============================================================================
-- R07/CC-05 (2026-09-17 recheck) — machine alignment states replace the
-- approval gate on external_content_alignments.
-- ============================================================================
-- The old model made new alignments PENDING unless an autoApprove policy
-- passed, excluded pending items from instructional focus, and reset
-- approved items to pending on source change — so ordinary synced classwork
-- waited in a teacher approval queue before it could steer instruction.
--
-- The new model resolves alignment automatically and re-resolves on change.
-- `machine_state` is the eligibility authority:
--   RESOLVING | ALIGNED | UNRESOLVED | UNAVAILABLE | EXCLUDED | SUPERSEDED
-- Each resolution is bound to the item content fingerprint, the policy
-- version that produced it, and the connection's grant generation, so
-- delayed jobs cannot reactivate changed or withdrawn content.
--
-- The backfill migrates existing rows WITHOUT fabricating approvals:
--   * REJECTED / IGNORED  -> EXCLUDED   (explicit exclusions preserved)
--   * APPROVED / EDITED   -> ALIGNED    (a real human decision, carried over)
--   * SUPPLEMENTAL        -> UNRESOLVED (no curriculum binding)
--   * PENDING             -> RESOLVING  (re-resolved by the next sync pass —
--                                        never blanket-approved here)
-- ============================================================================

ALTER TABLE "external_content_alignments"
  ADD COLUMN "machine_state" varchar(24) NOT NULL DEFAULT 'RESOLVING',
  ADD COLUMN "source_fingerprint" varchar(80),
  ADD COLUMN "policy_version" varchar(60),
  ADD COLUMN "authorization_generation" varchar(40),
  ADD COLUMN "resolved_at" timestamp with time zone;

ALTER TABLE "external_content_alignments"
  ADD CONSTRAINT "external_content_alignments_machine_state_chk" CHECK (
    "machine_state" IN (
      'RESOLVING',
      'ALIGNED',
      'UNRESOLVED',
      'UNAVAILABLE',
      'EXCLUDED',
      'SUPERSEDED'
    )
  );

UPDATE "external_content_alignments"
SET
  "machine_state" = CASE
    WHEN "review_status" IN ('REJECTED', 'IGNORED') THEN 'EXCLUDED'
    WHEN "review_status" IN ('APPROVED', 'EDITED') THEN 'ALIGNED'
    WHEN "review_status" = 'SUPPLEMENTAL' THEN 'UNRESOLVED'
    ELSE 'RESOLVING'
  END,
  "resolved_at" = CASE
    WHEN "review_status" IN ('REJECTED', 'IGNORED', 'APPROVED', 'EDITED', 'SUPPLEMENTAL')
      THEN "reviewed_at"
    ELSE NULL
  END;

CREATE INDEX "external_content_alignments_state_idx"
  ON "external_content_alignments" ("tenant_id", "machine_state");
