CREATE TABLE "device_commands" (
	"id" text PRIMARY KEY NOT NULL,
	"tenant_id" text NOT NULL,
	"device_id" text NOT NULL,
	"serial" text DEFAULT '' NOT NULL,
	"command" text NOT NULL,
	"bridge" text DEFAULT 'jamf' NOT NULL,
	"status" text DEFAULT 'queued' NOT NULL,
	"external_ref" text DEFAULT '' NOT NULL,
	"detail" text DEFAULT '' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"sent_at" timestamp with time zone
);
--> statement-breakpoint
CREATE INDEX "device_command_idx" ON "device_commands" USING btree ("tenant_id","device_id");
