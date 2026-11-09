-- Apple In-App Purchase rail (PR3-P1-03 / Workstream 4): immutable signed-
-- transaction ledger + App Store Server Notifications V2 replay protection,
-- plus provider columns so Apple subscriptions converge onto the SAME
-- `subscriptions` rows the Stripe webhooks maintain.
CREATE TABLE IF NOT EXISTS "apple_transactions" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "tenant_id" uuid NOT NULL,
  "user_id" uuid,
  "learner_id" uuid,
  "original_transaction_id" varchar(64) NOT NULL,
  "transaction_id" varchar(64) NOT NULL,
  "product_id" varchar(255) NOT NULL,
  "plan" varchar(100) NOT NULL,
  "environment" varchar(16) NOT NULL,
  "purchase_date" timestamp,
  "expires_date" timestamp,
  "revocation_date" timestamp,
  "signed_date" timestamp,
  "source" varchar(24) DEFAULT 'verify' NOT NULL,
  "raw_payload" jsonb DEFAULT '{}'::jsonb NOT NULL,
  "created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "apple_transactions" ADD CONSTRAINT "apple_transactions_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE no action ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "apple_txn_original_txn_unique" ON "apple_transactions" ("original_transaction_id","transaction_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "apple_txn_original_idx" ON "apple_transactions" ("original_transaction_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "apple_txn_tenant_idx" ON "apple_transactions" ("tenant_id");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "apple_notification_events" (
  "notification_uuid" varchar(64) PRIMARY KEY NOT NULL,
  "notification_type" varchar(64) NOT NULL,
  "subtype" varchar(64),
  "signed_date" timestamp,
  "received_at" timestamp DEFAULT now() NOT NULL,
  "processed_at" timestamp,
  "error" text
);
--> statement-breakpoint
ALTER TABLE "subscriptions" ADD COLUMN IF NOT EXISTS "provider" varchar(16) DEFAULT 'stripe' NOT NULL;
--> statement-breakpoint
ALTER TABLE "subscriptions" ADD COLUMN IF NOT EXISTS "apple_original_transaction_id" varchar(64);
--> statement-breakpoint
ALTER TABLE "subscriptions" ADD COLUMN IF NOT EXISTS "last_apple_signed_date" timestamp;
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "subscriptions_apple_orig_txn_unique" ON "subscriptions" ("apple_original_transaction_id");
