CREATE TABLE "tenant_residency" (
	"id" text PRIMARY KEY NOT NULL,
	"tenant_id" text NOT NULL,
	"home_region" text DEFAULT 'us' NOT NULL,
	"allowed_regions" text[] DEFAULT '{"us"}' NOT NULL,
	"enforce" boolean DEFAULT false NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX "tenant_residency_idx" ON "tenant_residency" USING btree ("tenant_id");
