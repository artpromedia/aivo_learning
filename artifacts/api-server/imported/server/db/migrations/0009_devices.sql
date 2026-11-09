CREATE TABLE "devices" (
	"id" text PRIMARY KEY NOT NULL,
	"tenant_id" text NOT NULL,
	"name" text NOT NULL,
	"serial" text NOT NULL,
	"assigned_to" text DEFAULT 'Unassigned' NOT NULL,
	"status" text DEFAULT 'compliant' NOT NULL,
	"ota_ring" integer DEFAULT 2 NOT NULL,
	"ota_updated" boolean DEFAULT false NOT NULL,
	"last_seen_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX "device_tenant_idx" ON "devices" USING btree ("tenant_id");