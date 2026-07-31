-- Self-serve account deletion REQUEST queue (store compliance: Apple App
-- Review guideline 5.1.1(v) + Google Play account-deletion policy). Account
-- owners initiate deletion from Settings → Delete account; rows queue the
-- request for the admin-gated erasure workflow — inserting a row deletes
-- NOTHING. The partial unique index keeps at most one open
-- (pending|processing) request per user (create-call idempotency anchor).
CREATE TABLE IF NOT EXISTS "account_deletion_requests" (
  "id" text PRIMARY KEY NOT NULL,
  "tenant_id" text NOT NULL,
  "user_id" text NOT NULL,
  "requested_at" timestamp with time zone DEFAULT now() NOT NULL,
  "status" text DEFAULT 'pending' NOT NULL,
  "scope" text DEFAULT 'account' NOT NULL,
  "reason" text,
  "cancelled_at" timestamp with time zone,
  "processed_at" timestamp with time zone,
  "processed_by" text,
  "notes" text
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "account_deletion_tenant_status_idx" ON "account_deletion_requests" USING btree ("tenant_id","status");
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "account_deletion_open_per_user_uq" ON "account_deletion_requests" USING btree ("user_id") WHERE status in ('pending', 'processing');
