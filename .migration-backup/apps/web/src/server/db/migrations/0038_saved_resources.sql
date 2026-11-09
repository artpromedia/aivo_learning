-- Guardian resource library — per-user saved resources (real persistence for
-- the mobile/web "Saved" rail; replaces the fixture list). Content itself is
-- served from the i18n catalogs by /api/parent/resources.
CREATE TABLE IF NOT EXISTS "saved_resources" (
  "id" text PRIMARY KEY NOT NULL,
  "tenant_id" text NOT NULL,
  "user_id" text NOT NULL,
  "resource_key" text NOT NULL,
  "title" text DEFAULT '' NOT NULL,
  "category" text DEFAULT '' NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "saved_resources_user_key_uq" ON "saved_resources" USING btree ("user_id","resource_key");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "saved_resources_user_idx" ON "saved_resources" USING btree ("user_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "saved_resources_tenant_idx" ON "saved_resources" USING btree ("tenant_id");
