-- D02/B05 contract decisions (2026-10-30): idempotent surface-submit.
--
-- POST /api/tutor/surface-submit previously minted a NEW scoring receipt on
-- every call — a client retry after a lost response duplicated receipts.
-- One row per (tenant, learner, operationId) stores the body hash and the
-- exact response served, so a replay returns the same receipt and a changed
-- body under the same key is a typed conflict. The receipt insert and the
-- operation row commit in one transaction; a concurrent duplicate loses on
-- the unique index and replays the winner's response.
CREATE TABLE "tutor_surface_operations" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "tenant_id" uuid NOT NULL REFERENCES "tenants"("id"),
  "learner_id" uuid NOT NULL REFERENCES "learners"("id") ON DELETE CASCADE,
  "operation_id" varchar(128) NOT NULL,
  "body_hash" varchar(64) NOT NULL,
  "receipt_id" uuid REFERENCES "tutor_scoring_receipts"("id"),
  "response" jsonb NOT NULL,
  "created_at" timestamp with time zone NOT NULL DEFAULT now()
);
--> statement-breakpoint
CREATE UNIQUE INDEX "tutor_surface_operations_op_uq"
  ON "tutor_surface_operations" ("tenant_id", "learner_id", "operation_id");
--> statement-breakpoint
ALTER TABLE "tutor_surface_operations" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY "tutor_surface_operations_tenant" ON "tutor_surface_operations"
  USING ("tenant_id"::text = current_setting('app.tenant_id', true))
  WITH CHECK ("tenant_id"::text = current_setting('app.tenant_id', true));
