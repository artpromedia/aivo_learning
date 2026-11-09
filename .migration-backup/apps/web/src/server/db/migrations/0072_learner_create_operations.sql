CREATE TABLE IF NOT EXISTS "learner_create_operations" (
  "id" text PRIMARY KEY NOT NULL,
  "tenant_id" text NOT NULL,
  "guardian_id" text NOT NULL,
  "operation_key" text NOT NULL,
  "body_hash" text NOT NULL,
  "learner_id" text NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "learner_create_operations_guardian_key_uq" ON "learner_create_operations" USING btree ("tenant_id","guardian_id","operation_key");
