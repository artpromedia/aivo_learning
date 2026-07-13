CREATE TABLE IF NOT EXISTS "integration_oauth_transactions" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "state_hash" varchar(64) NOT NULL,
  "tenant_id" uuid NOT NULL REFERENCES "tenants"("id") ON DELETE CASCADE,
  "connector_id" varchar(64) NOT NULL,
  "initiated_by" varchar(255) NOT NULL,
  "session_binding_hash" varchar(64) NOT NULL,
  "redirect_uri" text NOT NULL,
  "client_connection_id" varchar(255),
  "pkce_verifier_encrypted" jsonb NOT NULL,
  "expires_at" timestamp NOT NULL,
  "consumed_at" timestamp,
  "created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "uq_integration_oauth_state_hash"
  ON "integration_oauth_transactions" ("state_hash");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_integration_oauth_expiry"
  ON "integration_oauth_transactions" ("expires_at");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_integration_oauth_tenant_connector"
  ON "integration_oauth_transactions" ("tenant_id", "connector_id");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "integration_waitlist_entries" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "connector_id" varchar(64) NOT NULL,
  "district_id" uuid NOT NULL REFERENCES "tenants"("id") ON DELETE CASCADE,
  "contact_email" varchar(320) NOT NULL,
  "status" varchar(32) DEFAULT 'waiting' NOT NULL,
  "source" varchar(64) DEFAULT 'admin_console' NOT NULL,
  "notified_at" timestamp,
  "created_at" timestamp DEFAULT now() NOT NULL,
  "updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "uq_integration_waitlist_identity"
  ON "integration_waitlist_entries" ("connector_id", "district_id", lower("contact_email"));
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_integration_waitlist_district"
  ON "integration_waitlist_entries" ("district_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_integration_waitlist_status"
  ON "integration_waitlist_entries" ("status");
