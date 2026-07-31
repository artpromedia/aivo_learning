-- Self-serve account deletion REQUEST queue (store compliance: Apple App
-- Review guideline 5.1.1(v) + Google Play account-deletion policy). Account
-- owners initiate deletion in-product; rows queue the request for the
-- existing admin-gated erasure workflow (data-governance-svc) — inserting a
-- row deletes NOTHING. Partial unique index = one open (pending|processing)
-- request per user, the idempotency anchor for the create call.
CREATE TABLE IF NOT EXISTS "account_deletion_requests" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "tenant_id" uuid NOT NULL,
  "user_id" uuid NOT NULL,
  "requested_at" timestamp with time zone DEFAULT now() NOT NULL,
  "status" varchar(16) DEFAULT 'pending' NOT NULL,
  "scope" varchar(16) DEFAULT 'account' NOT NULL,
  "reason" text,
  "cancelled_at" timestamp with time zone,
  "processed_at" timestamp with time zone,
  "processed_by" uuid,
  "notes" text
);
--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "account_deletion_requests" ADD CONSTRAINT "account_deletion_requests_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE no action ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "account_deletion_requests" ADD CONSTRAINT "account_deletion_requests_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE no action ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "account_deletion_tenant_idx" ON "account_deletion_requests" ("tenant_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "account_deletion_status_idx" ON "account_deletion_requests" ("status");
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "account_deletion_open_per_user_unique" ON "account_deletion_requests" ("user_id") WHERE "status" in ('pending', 'processing');
