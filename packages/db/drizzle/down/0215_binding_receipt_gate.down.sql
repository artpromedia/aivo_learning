-- Down for 0215_binding_receipt_gate (hand-written, reviewed).
--
-- Reversal cost: dropping these columns discards the verified receipts
-- and the explicit verified/unverified_legacy distinction on every
-- binding — after this down, a binding registered through the receipt
-- gate is indistinguishable from a legacy one. The campaign domain
-- (0214) keeps its own receipt copies, so the evidence itself survives
-- there; only the binding-side attachment is lost.
ALTER TABLE "model_deployment_bindings"
  DROP CONSTRAINT IF EXISTS "model_deployment_bindings_verified_evidence_ck";
--> statement-breakpoint
ALTER TABLE "model_deployment_bindings"
  DROP CONSTRAINT IF EXISTS "model_deployment_bindings_receipt_status_ck";
--> statement-breakpoint
ALTER TABLE "model_deployment_bindings"
  DROP COLUMN IF EXISTS "receipt_status",
  DROP COLUMN IF EXISTS "receipt_digest",
  DROP COLUMN IF EXISTS "receipt";
