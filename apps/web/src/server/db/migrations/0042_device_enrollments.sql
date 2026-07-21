-- Real device-enrollment issuance for the AIVO Pad: one-time, short-TTL,
-- hashed enrollment codes minted by admins and redeemed exactly once by the
-- device, which then receives its (hashed-at-rest) enrollment token.
CREATE TABLE IF NOT EXISTS "device_enrollments" (
  "id" text PRIMARY KEY NOT NULL,
  "tenant_id" text NOT NULL,
  "code_hash" text NOT NULL,
  "name" text DEFAULT 'AIVO Pad' NOT NULL,
  "pool" text DEFAULT '' NOT NULL,
  "status" text DEFAULT 'pending' NOT NULL,
  "expires_at" timestamp with time zone NOT NULL,
  "created_by" text DEFAULT '' NOT NULL,
  "redeemed_device_id" text,
  "redeemed_at" timestamp with time zone,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "device_enrollment_code_uq" ON "device_enrollments" USING btree ("code_hash");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "device_enrollment_tenant_idx" ON "device_enrollments" USING btree ("tenant_id","status");
