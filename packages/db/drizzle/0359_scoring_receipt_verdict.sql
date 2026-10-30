-- B05 (BR06): a typed verdict on tutor scoring receipts.
--
-- surfaceSubmit previously COERCED an incorrect non-exact response to
-- correct=true when the caller named an uncertain recognition band and
-- supplied ink, and persisted that as the receipt. The verdict column makes
-- uncertainty a first-class state instead:
--
--   confirmed           the deterministic verdict in "correct" stands.
--   needs_confirmation  perception was uncertain; "correct" records the raw
--                       deterministic outcome but the receipt is NOT an
--                       assessment verdict in either direction — it cannot
--                       back mastery evidence and is not a recorded miss.
--
-- Legacy rows default to 'confirmed': that is what the system asserted when
-- it wrote them.
ALTER TABLE "tutor_scoring_receipts"
  ADD COLUMN IF NOT EXISTS "verdict" varchar(20) NOT NULL DEFAULT 'confirmed';
--> statement-breakpoint
ALTER TABLE "tutor_scoring_receipts"
  ADD CONSTRAINT "tutor_scoring_receipts_verdict_check"
  CHECK ("verdict" IN ('confirmed', 'needs_confirmation'));
