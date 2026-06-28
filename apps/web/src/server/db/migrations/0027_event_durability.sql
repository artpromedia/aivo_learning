CREATE TABLE "event_consumer_offsets" (
	"id" text PRIMARY KEY NOT NULL,
	"tenant_id" text NOT NULL,
	"consumer_id" text NOT NULL,
	"event_id" text NOT NULL,
	"event_type" text NOT NULL,
	"processed_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "event_dead_letters" (
	"id" text PRIMARY KEY NOT NULL,
	"tenant_id" text NOT NULL,
	"consumer_id" text NOT NULL,
	"event_id" text NOT NULL,
	"event_type" text NOT NULL,
	"payload" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"error" text DEFAULT '' NOT NULL,
	"attempts" integer DEFAULT 0 NOT NULL,
	"status" text DEFAULT 'pending' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"last_attempt_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX "event_consumer_offset_idx" ON "event_consumer_offsets" USING btree ("consumer_id","event_id");--> statement-breakpoint
CREATE INDEX "event_dead_letter_status_idx" ON "event_dead_letters" USING btree ("tenant_id","status");--> statement-breakpoint
CREATE INDEX "event_dead_letter_consumer_idx" ON "event_dead_letters" USING btree ("tenant_id","consumer_id");
