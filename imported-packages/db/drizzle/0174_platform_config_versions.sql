-- Admin enterprise remediation gap C — versioned platform configuration by
-- domain. One row per applied version; rollback is a NEW version naming the
-- restored one (rolled_back_to) — history is never rewritten.

CREATE TABLE IF NOT EXISTS "platform_config_versions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"domain" varchar(64) NOT NULL,
	"version" integer NOT NULL,
	"values" jsonb NOT NULL,
	"justification" text NOT NULL,
	"change_ref" varchar(64) NOT NULL,
	"applied_by" uuid,
	"rolled_back_to" integer,
	"applied_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "platform_config_versions" ADD CONSTRAINT "platform_config_versions_applied_by_users_id_fk" FOREIGN KEY ("applied_by") REFERENCES "users"("id") ON DELETE no action ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "uq_platform_config_domain_version" ON "platform_config_versions" ("domain","version");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_platform_config_versions_domain" ON "platform_config_versions" ("domain");
