-- District provisioning batches + per-row outcomes (DoD §17 provisioning hub).
-- Durable history of bulk/roster provisioning runs so the district provisioning
-- console can show real batch results with row-level errors and seat outcomes.

CREATE TABLE IF NOT EXISTS "provisioning_batches" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "tenant_id" uuid NOT NULL REFERENCES "tenants"("id"),
  "type" varchar(32) NOT NULL,
  "status" varchar(16) NOT NULL DEFAULT 'completed',
  "total_rows" integer NOT NULL DEFAULT 0,
  "success_rows" integer NOT NULL DEFAULT 0,
  "error_rows" integer NOT NULL DEFAULT 0,
  "seat_blocked" integer NOT NULL DEFAULT 0,
  "created_by" uuid REFERENCES "users"("id"),
  "created_by_name" varchar(255),
  "created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_provisioning_batches_tenant" ON "provisioning_batches" ("tenant_id","created_at");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "provisioning_batch_rows" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "batch_id" uuid NOT NULL REFERENCES "provisioning_batches"("id") ON DELETE CASCADE,
  "row_number" integer NOT NULL,
  "field" varchar(64),
  "level" varchar(16) NOT NULL DEFAULT 'error',
  "code" varchar(64) NOT NULL DEFAULT '',
  "message" text NOT NULL,
  "created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_provisioning_batch_rows_batch" ON "provisioning_batch_rows" ("batch_id");
