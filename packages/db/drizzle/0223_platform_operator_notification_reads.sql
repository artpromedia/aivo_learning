-- Per-operator read/dismiss state for the Platform Admin notification feed.
-- The feed is computed from live signals (security incidents + audit events),
-- so `notification_id` stores the synthetic composite id ("inc_<uuid>" /
-- "aud_<uuid>") rather than an FK. `read_at` set = explicitly read; null =
-- explicitly unread (operator undid a default-read item); `dismissed_at` set =
-- hidden from the feed. Additive + idempotent.

CREATE TABLE IF NOT EXISTS "platform_operator_notification_reads" (
	"operator_id" uuid NOT NULL,
	"notification_id" varchar(80) NOT NULL,
	"read_at" timestamp,
	"dismissed_at" timestamp
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "uq_platform_operator_notification_reads"
	ON "platform_operator_notification_reads" ("operator_id", "notification_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_platform_operator_notification_reads_operator"
	ON "platform_operator_notification_reads" ("operator_id");
--> statement-breakpoint
DO $$ BEGIN
	ALTER TABLE "platform_operator_notification_reads"
		ADD CONSTRAINT "platform_operator_notification_reads_operator_id_users_id_fk"
		FOREIGN KEY ("operator_id") REFERENCES "users"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
	WHEN duplicate_object THEN null;
END $$;
