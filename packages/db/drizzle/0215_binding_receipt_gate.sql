-- Model Training Operationalization Phase 7 — the deployment-binding
-- receipt gate (ADR 0018).
--
-- Registration now verifies a SIGNED training receipt before a binding
-- row exists (evaluate_promotion, fail closed). The binding stores the
-- verified receipt + digest and an explicit receipt_status. Rows that
-- predate the gate are backfilled to 'unverified_legacy' — visible,
-- named, and barred from further promotion until re-registered with a
-- receipt (never silently grandfathered as verified).
ALTER TABLE "model_deployment_bindings"
  ADD COLUMN IF NOT EXISTS "receipt" jsonb,
  ADD COLUMN IF NOT EXISTS "receipt_digest" char(71),
  ADD COLUMN IF NOT EXISTS "receipt_status" varchar(20);
--> statement-breakpoint
UPDATE "model_deployment_bindings"
  SET "receipt_status" = 'unverified_legacy'
  WHERE "receipt_status" IS NULL;
--> statement-breakpoint
ALTER TABLE "model_deployment_bindings"
  ALTER COLUMN "receipt_status" SET NOT NULL;
--> statement-breakpoint
ALTER TABLE "model_deployment_bindings"
  ADD CONSTRAINT "model_deployment_bindings_receipt_status_ck"
  CHECK ("receipt_status" IN ('verified', 'unverified_legacy'));
--> statement-breakpoint
-- A binding claiming 'verified' must actually carry its evidence.
ALTER TABLE "model_deployment_bindings"
  ADD CONSTRAINT "model_deployment_bindings_verified_evidence_ck"
  CHECK ("receipt_status" <> 'verified'
         OR ("receipt" IS NOT NULL AND "receipt_digest" IS NOT NULL));
