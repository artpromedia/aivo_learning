-- Browser-owned Focus sessions (audit F10 / Code 6).
--
-- The web learner surface previously projected a LINKED NATIVE DEVICE's
-- session onto the browser: a Pad locked in a backpack could paint the web
-- lesson's badge and guard while proving nothing about this browser. These
-- rows give the browser a session of its own — learner-authenticated,
-- activity-bound, per-tab-context — whose scope can only ever be the in-app
-- tab guard. Native device sessions stay in focus_sessions and are shown as
-- REMOTE state, attributed to their device.
CREATE TABLE IF NOT EXISTS "browser_focus_sessions" (
  "id" text PRIMARY KEY NOT NULL,
  "tenant_id" text NOT NULL,
  "learner_id" text NOT NULL,
  "operation_id" text NOT NULL,
  "browser_context_id" text NOT NULL,
  "session_type" text NOT NULL,
  "session_ref" text NOT NULL,
  "started_at" timestamp with time zone DEFAULT now() NOT NULL,
  "local_deadline" timestamp with time zone NOT NULL,
  "state" text DEFAULT 'active' NOT NULL,
  "outcome" text,
  "release_reason" text,
  "last_seen_at" timestamp with time zone DEFAULT now() NOT NULL,
  "settled_at" timestamp with time zone,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "browser_focus_operation_uq" ON "browser_focus_sessions" USING btree ("learner_id","operation_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "browser_focus_learner_idx" ON "browser_focus_sessions" USING btree ("tenant_id","learner_id","state");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "browser_focus_context_idx" ON "browser_focus_sessions" USING btree ("tenant_id","browser_context_id","state");
