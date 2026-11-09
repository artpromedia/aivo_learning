-- B07: homework item events get an acknowledged identity.
-- `revision` counts applied events per item row, so a client can tell which
-- of its events the server has reflected. `web_homework_item_events` records
-- each client event id once: a retried event (lost response, Save & exit
-- flush) is answered from this ledger instead of being applied again —
-- `reopened` is not idempotent, so a double apply changed the item state.
ALTER TABLE "web_homework_item_progress" ADD COLUMN IF NOT EXISTS "revision" integer DEFAULT 0 NOT NULL;
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "web_homework_item_events" (
  "id" text PRIMARY KEY NOT NULL,
  "tenant_id" text NOT NULL,
  "learner_id" text NOT NULL,
  "assignment_id" text NOT NULL,
  "item_index" integer NOT NULL,
  "client_event_id" text NOT NULL,
  "event_type" text NOT NULL,
  "hint_step" integer,
  "resulting_state" text NOT NULL,
  "resulting_revision" integer NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "web_homework_item_events_client_uq" ON "web_homework_item_events" USING btree ("tenant_id","learner_id","client_event_id");
