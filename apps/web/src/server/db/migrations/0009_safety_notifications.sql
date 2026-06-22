CREATE TABLE "safety_notifications" (
	"id" text PRIMARY KEY NOT NULL,
	"tenant_id" text NOT NULL,
	"learner_id" text DEFAULT '' NOT NULL,
	"review_id" text DEFAULT '' NOT NULL,
	"recipient_id" text DEFAULT '' NOT NULL,
	"recipient_role" text DEFAULT 'guardian' NOT NULL,
	"channel" text DEFAULT 'email' NOT NULL,
	"subject" text DEFAULT '' NOT NULL,
	"body" text DEFAULT '' NOT NULL,
	"status" text DEFAULT 'queued' NOT NULL,
	"reason" text DEFAULT '' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"sent_at" timestamp with time zone
);
--> statement-breakpoint
CREATE INDEX "safety_notification_idx" ON "safety_notifications" USING btree ("tenant_id","learner_id");
