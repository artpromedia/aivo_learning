-- 0236_admin_saved_views
--
-- Admin-estate Prompt 5, item 8: durable saved directory views. A saved
-- view is a named query (URL-param representation) over one campus-scoped
-- admin directory surface, persisted per administrator so it survives
-- logout/login and follows them across devices. `shared` publishes a view
-- to every administrator of that campus + surface (permission-gated in
-- identity-svc). Purely additive; reversible via
-- down/0236_admin_saved_views.down.sql.

CREATE TABLE IF NOT EXISTS "admin_saved_views" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "tenant_id" uuid NOT NULL,
  "school_id" uuid NOT NULL,
  "owner_id" uuid NOT NULL,
  "surface" varchar(64) NOT NULL,
  "label" varchar(80) NOT NULL,
  "query" jsonb NOT NULL,
  "shared" boolean NOT NULL DEFAULT false,
  "created_at" timestamp with time zone NOT NULL DEFAULT now(),
  "updated_at" timestamp with time zone NOT NULL DEFAULT now()
);
--> statement-breakpoint
DO $$ BEGIN
  ALTER TABLE "admin_saved_views"
    ADD CONSTRAINT "admin_saved_views_tenant_id_tenants_id_fk"
    FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE cascade;
EXCEPTION WHEN duplicate_object THEN null; END $$;
--> statement-breakpoint
DO $$ BEGIN
  ALTER TABLE "admin_saved_views"
    ADD CONSTRAINT "admin_saved_views_school_id_schools_id_fk"
    FOREIGN KEY ("school_id") REFERENCES "schools"("id") ON DELETE cascade;
EXCEPTION WHEN duplicate_object THEN null; END $$;
--> statement-breakpoint
DO $$ BEGIN
  ALTER TABLE "admin_saved_views"
    ADD CONSTRAINT "admin_saved_views_owner_id_users_id_fk"
    FOREIGN KEY ("owner_id") REFERENCES "users"("id") ON DELETE cascade;
EXCEPTION WHEN duplicate_object THEN null; END $$;
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_admin_saved_views_scope"
  ON "admin_saved_views" ("tenant_id", "school_id", "surface");
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "uq_admin_saved_views_owner_label"
  ON "admin_saved_views" ("owner_id", "school_id", "surface", "label");
