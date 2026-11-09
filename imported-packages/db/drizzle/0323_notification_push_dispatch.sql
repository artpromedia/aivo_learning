-- N4: transport queue/receipts reuse comms-svc and its scheduler; no second learning-task owner.
CREATE TABLE "notification_push_dispatches" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "user_id" uuid NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
  "learner_id" uuid REFERENCES "learners"("id") ON DELETE CASCADE,
  "dedupe_key" text NOT NULL UNIQUE,
  "channel" varchar(16) NOT NULL DEFAULT 'push',
  "category" varchar(60) NOT NULL,
  "data" jsonb NOT NULL DEFAULT '{}',
  "status" varchar(24) NOT NULL DEFAULT 'queued',
  "reason" varchar(64),
  "next_attempt_at" timestamptz NOT NULL DEFAULT now(),
  "expires_at" timestamptz NOT NULL,
  "attempted_at" timestamptz,
  "created_at" timestamptz NOT NULL DEFAULT now()
);
--> statement-breakpoint
CREATE INDEX "notification_push_dispatch_due_idx" ON "notification_push_dispatches" ("status", "next_attempt_at");
--> statement-breakpoint
CREATE INDEX "notification_push_dispatch_user_idx" ON "notification_push_dispatches" ("user_id", "attempted_at");
