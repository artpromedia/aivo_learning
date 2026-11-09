-- D02 contract decisions, item 3: receipt confirmation linkage + durable
-- serve pin.
--
--   served_surface_id    the exact tutor_served_surfaces row the verdict ran
--                        against, stamped at submit time — the durable pin a
--                        later confirmation re-scores against.
--   confirms_receipt_id  set ONLY on a confirmation receipt: the original
--                        needs_confirmation receipt it amends. The original
--                        is never mutated; the confirmation is a NEW linked
--                        row.
--   confirmed_by/role    the attributed human confirmer on a confirmation
--                        receipt. A confirmation is an interpretation
--                        amendment, never retroactive independent learner
--                        performance.
ALTER TABLE "tutor_scoring_receipts"
  ADD COLUMN IF NOT EXISTS "served_surface_id" uuid REFERENCES "tutor_served_surfaces"("id");
--> statement-breakpoint
ALTER TABLE "tutor_scoring_receipts"
  ADD COLUMN IF NOT EXISTS "confirms_receipt_id" uuid REFERENCES "tutor_scoring_receipts"("id");
--> statement-breakpoint
ALTER TABLE "tutor_scoring_receipts"
  ADD COLUMN IF NOT EXISTS "confirmed_by" varchar(128);
--> statement-breakpoint
ALTER TABLE "tutor_scoring_receipts"
  ADD COLUMN IF NOT EXISTS "confirmed_by_role" varchar(32);
--> statement-breakpoint
-- One confirmation per original receipt (replays ride the operation table).
CREATE UNIQUE INDEX "tutor_scoring_receipts_confirms_uq"
  ON "tutor_scoring_receipts" ("confirms_receipt_id")
  WHERE "confirms_receipt_id" IS NOT NULL;
