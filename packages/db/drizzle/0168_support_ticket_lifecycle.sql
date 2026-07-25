-- Support-ticket lifecycle (WS4): normalize the enums and add the durable
-- fields the platform-admin case console needs — priority, resolution, and a
-- comments/history table. Additive only (safe on a live table).

ALTER TABLE "support_tickets"
  ADD COLUMN IF NOT EXISTS "priority" VARCHAR(16) NOT NULL DEFAULT 'normal';
--> statement-breakpoint
ALTER TABLE "support_tickets"
  ADD COLUMN IF NOT EXISTS "resolution" TEXT;
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_support_tickets_priority" ON "support_tickets" ("priority");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "support_ticket_comments" (
  "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "ticket_id" UUID NOT NULL REFERENCES "support_tickets" ("id") ON DELETE CASCADE,
  "author_id" UUID,
  "author_email" VARCHAR(256) NOT NULL DEFAULT '',
  "author_role" VARCHAR(48) NOT NULL DEFAULT '',
  "body" TEXT NOT NULL,
  "kind" VARCHAR(24) NOT NULL DEFAULT 'comment',
  "created_at" TIMESTAMP NOT NULL DEFAULT now()
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_support_ticket_comments_ticket" ON "support_ticket_comments" ("ticket_id", "created_at");
