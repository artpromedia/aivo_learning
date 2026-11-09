-- B04 (frontend audit F06): scoped "tell me when it's ready" subscriptions.
--
-- The frontend's old control flipped the GENERIC push.sessionReminders
-- preference (and passed the learnerId as the userId); nothing ever fired.
-- This table is the real thing: one ACTIVE row per (recipient, learner,
-- tutor, objective, grade, locale), matched by the comms-svc internal
-- consumer against learning-svc's lesson.readiness_available outbox events.

CREATE TABLE IF NOT EXISTS "lesson_readiness_subscriptions" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "tenant_id" uuid NOT NULL,
  "recipient_user_id" uuid NOT NULL REFERENCES "users"("id") ON DELETE cascade,
  "learner_id" uuid NOT NULL REFERENCES "learners"("id") ON DELETE cascade,
  "tutor_slug" text NOT NULL,
  "domain" text,
  "objective_id" text,
  "grade" text,
  "locale" text,
  "channel_set" jsonb NOT NULL DEFAULT '["in_app", "push"]',
  "status" varchar(16) NOT NULL DEFAULT 'active',
  "created_at" timestamptz NOT NULL DEFAULT now(),
  "fulfilled_at" timestamptz,
  "cancelled_at" timestamptz,
  CONSTRAINT "lesson_readiness_subscriptions_status_ck"
    CHECK ("status" IN ('active', 'fulfilled', 'cancelled'))
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "lesson_readiness_subscriptions_active_uidx"
  ON "lesson_readiness_subscriptions" (
    "recipient_user_id",
    "learner_id",
    "tutor_slug",
    COALESCE("objective_id", ''),
    COALESCE("grade", ''),
    COALESCE("locale", '')
  )
  WHERE "status" = 'active';
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "lesson_readiness_subscriptions_learner_idx"
  ON "lesson_readiness_subscriptions" ("learner_id", "status");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "lesson_readiness_subscriptions_recipient_idx"
  ON "lesson_readiness_subscriptions" ("recipient_user_id", "status");
