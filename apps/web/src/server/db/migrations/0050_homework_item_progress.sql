-- Aivo redesign (W3 §5.9/§5.10, W6) — web-local per-item homework journey
-- progress: the F-10 local half of the tutor-svc item-state ledger. One row
-- per (tenant, learner, assignment, item); "state" advances only through the
-- shared @aivo/lesson-shell nextItemState reducer and "hint_step" only ever
-- rises. A missing row means "not_seen" — rows are never fabricated on read.
CREATE TABLE IF NOT EXISTS "web_homework_item_progress" (
  "id" text PRIMARY KEY NOT NULL,
  "tenant_id" text NOT NULL,
  "learner_id" text NOT NULL,
  "assignment_id" text NOT NULL,
  "item_index" integer NOT NULL,
  "state" text DEFAULT 'not_seen' NOT NULL,
  "hint_step" integer DEFAULT 0 NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "web_homework_item_progress_key_idx" ON "web_homework_item_progress" USING btree ("tenant_id","learner_id","assignment_id","item_index");
