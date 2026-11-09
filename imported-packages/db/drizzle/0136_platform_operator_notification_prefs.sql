-- Per-operator notification preferences for the internal Platform Admin control
-- plane (admin.aivolearning.com). Keyed by the operator's user id; `prefs` is a
-- channel matrix per notification category: { [key]: { email, inApp } }.
-- Additive + idempotent.

CREATE TABLE IF NOT EXISTS "platform_operator_notification_prefs" (
	"operator_id" uuid PRIMARY KEY NOT NULL,
	"prefs" jsonb NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
DO $$ BEGIN
	ALTER TABLE "platform_operator_notification_prefs"
		ADD CONSTRAINT "platform_operator_notification_prefs_operator_id_users_id_fk"
		FOREIGN KEY ("operator_id") REFERENCES "users"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
	WHEN duplicate_object THEN null;
END $$;
