-- Google Play Billing rail (Workstream 4 / Android store release): verified
-- purchase-token ledger + RTDN (Pub/Sub) replay protection, plus lifecycle
-- projection columns so Google subscriptions converge onto the SAME
-- `subscriptions` rows the Stripe webhooks and Apple notifications maintain.
CREATE TABLE IF NOT EXISTS "google_play_transactions" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "tenant_id" uuid NOT NULL,
  "user_id" uuid,
  "learner_id" uuid,
  "purchase_token" varchar(255) NOT NULL,
  "order_id" varchar(255),
  "product_id" varchar(255) NOT NULL,
  "base_plan_id" varchar(64),
  "linked_purchase_token" varchar(255),
  "plan" varchar(100) NOT NULL,
  "source" varchar(16) DEFAULT 'verify' NOT NULL,
  "kind" varchar(64),
  "subscription_state" varchar(64),
  "expires_at" timestamp,
  "ack_state" varchar(16) DEFAULT 'pending' NOT NULL,
  "ack_attempts" integer DEFAULT 0 NOT NULL,
  "last_ack_attempt_at" timestamp,
  "acknowledged_at" timestamp,
  "superseded_at" timestamp,
  "superseded_by_purchase_token" varchar(255),
  "raw_payload" jsonb DEFAULT '{}'::jsonb NOT NULL,
  "created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "google_play_transactions" ADD CONSTRAINT "google_play_transactions_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE no action ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "google_txn_purchase_token_unique" ON "google_play_transactions" ("purchase_token");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "google_txn_tenant_idx" ON "google_play_transactions" ("tenant_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "google_txn_ack_state_idx" ON "google_play_transactions" ("ack_state");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "google_play_notification_events" (
  "message_id" varchar(128) PRIMARY KEY NOT NULL,
  "notification_type" varchar(64),
  "subscription_id" varchar(255),
  "purchase_token" varchar(255),
  "version" varchar(16),
  "published_at" timestamp,
  "event_time" timestamp,
  "received_at" timestamp DEFAULT now() NOT NULL,
  "processed_at" timestamp,
  "error" text
);
--> statement-breakpoint
ALTER TABLE "subscriptions" ADD COLUMN IF NOT EXISTS "google_purchase_token" varchar(255);
--> statement-breakpoint
ALTER TABLE "subscriptions" ADD COLUMN IF NOT EXISTS "last_google_event_time" timestamp;
--> statement-breakpoint
ALTER TABLE "subscriptions" ADD COLUMN IF NOT EXISTS "lifecycle_status" varchar(32);
--> statement-breakpoint
ALTER TABLE "subscriptions" ADD COLUMN IF NOT EXISTS "lifecycle_context" jsonb;
--> statement-breakpoint
ALTER TABLE "subscriptions" ADD COLUMN IF NOT EXISTS "pending_purchase" jsonb;
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "subscriptions_google_purchase_token_unique" ON "subscriptions" ("google_purchase_token");
