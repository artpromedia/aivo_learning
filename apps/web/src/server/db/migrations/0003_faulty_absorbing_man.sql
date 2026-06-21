CREATE TABLE "blog_posts" (
	"id" text PRIMARY KEY NOT NULL,
	"tenant_id" text NOT NULL,
	"slug" text NOT NULL,
	"title" text NOT NULL,
	"excerpt" text DEFAULT '' NOT NULL,
	"body" text DEFAULT '' NOT NULL,
	"tag" text DEFAULT 'Updates' NOT NULL,
	"emoji" text DEFAULT '📝' NOT NULL,
	"author_name" text DEFAULT 'AIVO Team' NOT NULL,
	"status" text DEFAULT 'draft' NOT NULL,
	"read_minutes" integer DEFAULT 4 NOT NULL,
	"published_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX "blog_tenant_status_idx" ON "blog_posts" USING btree ("tenant_id","status");--> statement-breakpoint
CREATE INDEX "blog_slug_idx" ON "blog_posts" USING btree ("slug");