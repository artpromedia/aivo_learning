-- Account linking (PR3-P1-06): external identity-provider links.
-- (provider, external_id) unique = takeover guard; (user_id, provider)
-- unique = one link per provider per user. No tokens stored.
CREATE TABLE IF NOT EXISTS "identity_links" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "user_id" uuid NOT NULL,
  "tenant_id" uuid,
  "provider" varchar(32) NOT NULL,
  "external_id" varchar(255) NOT NULL,
  "email" varchar(255),
  "email_verified" boolean DEFAULT false NOT NULL,
  "display_name" varchar(255),
  "metadata" jsonb DEFAULT '{}'::jsonb,
  "linked_at" timestamp DEFAULT now() NOT NULL,
  "last_used_at" timestamp,
  "created_at" timestamp DEFAULT now() NOT NULL,
  "updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
DO $$ BEGIN
  ALTER TABLE "identity_links" ADD CONSTRAINT "identity_links_user_id_users_id_fk"
    FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE cascade;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
--> statement-breakpoint
DO $$ BEGIN
  ALTER TABLE "identity_links" ADD CONSTRAINT "identity_links_tenant_id_tenants_id_fk"
    FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id");
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "identity_links_provider_external_uq" ON "identity_links" ("provider","external_id");
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "identity_links_user_provider_uq" ON "identity_links" ("user_id","provider");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "identity_links_user_idx" ON "identity_links" ("user_id");
