-- DISTRICT-ADMIN multi-tenant switching — authoritative store of the EXTRA
-- tenants an admin may operate in beyond their home `users.tenant_id`. Switching
-- workspace re-scopes the user's access token; the switch endpoint authorizes the
-- move SERVER-SIDE against an `active` row here (or the home tenant) before
-- minting a token for the target. Additive + idempotent; FKs cascade on user/
-- tenant delete so a removed user/tenant never orphans a membership.
CREATE TABLE IF NOT EXISTS "tenant_memberships" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"tenant_id" uuid NOT NULL,
	"role" varchar(40) NOT NULL,
	"status" varchar(20) DEFAULT 'active' NOT NULL,
	"granted_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
DO $$ BEGIN
	ALTER TABLE "tenant_memberships"
		ADD CONSTRAINT "tenant_memberships_user_id_users_id_fk"
		FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
--> statement-breakpoint
DO $$ BEGIN
	ALTER TABLE "tenant_memberships"
		ADD CONSTRAINT "tenant_memberships_tenant_id_tenants_id_fk"
		FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
--> statement-breakpoint
DO $$ BEGIN
	ALTER TABLE "tenant_memberships"
		ADD CONSTRAINT "tenant_memberships_granted_by_users_id_fk"
		FOREIGN KEY ("granted_by") REFERENCES "users"("id") ON DELETE SET NULL;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_tenant_memberships_user" ON "tenant_memberships" ("user_id","status");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_tenant_memberships_tenant" ON "tenant_memberships" ("tenant_id","status");
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "uq_tenant_memberships_user_tenant" ON "tenant_memberships" ("user_id","tenant_id");
