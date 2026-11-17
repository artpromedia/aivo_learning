CREATE TABLE "learner_recognition_grants" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "tenant_id" uuid NOT NULL REFERENCES "tenants"("id"),
  "learner_id" uuid NOT NULL REFERENCES "learners"("id"),
  "completion_id" uuid NOT NULL,
  "session_id" uuid NOT NULL,
  "catalog_version" text NOT NULL,
  "effort_stars" integer NOT NULL,
  "xp_event_id" uuid REFERENCES "xp_events"("id"),
  "earned_card_ids" text[] NOT NULL DEFAULT '{}',
  "avatar_unlock_ids" text[] NOT NULL DEFAULT '{}',
  "granted_at" timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT "uq_recognition_grants_completion" UNIQUE ("tenant_id", "learner_id", "completion_id"),
  CONSTRAINT "recognition_effort_stars_range" CHECK ("effort_stars" BETWEEN 0 AND 3)
);
--> statement-breakpoint
CREATE TABLE "learner_knowledge_cards" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "tenant_id" uuid NOT NULL REFERENCES "tenants"("id"),
  "learner_id" uuid NOT NULL REFERENCES "learners"("id"),
  "card_id" text NOT NULL,
  "catalog_version" text NOT NULL,
  "completion_id" uuid NOT NULL,
  "skill_id" text NOT NULL,
  "earned_at" timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT "uq_knowledge_cards_learner_card" UNIQUE ("learner_id", "card_id")
);
--> statement-breakpoint
ALTER TABLE "avatar_inventory" ADD COLUMN "acquisition_source" text;
--> statement-breakpoint
ALTER TABLE "avatar_inventory" ADD COLUMN "acquisition_completion_id" uuid;
--> statement-breakpoint
CREATE TABLE "learner_recognition_stamps" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "tenant_id" uuid NOT NULL REFERENCES "tenants"("id"),
  "learner_id" uuid NOT NULL REFERENCES "learners"("id"),
  "completion_id" uuid NOT NULL,
  "sender_user_id" uuid NOT NULL REFERENCES "users"("id"),
  "sender_role" text NOT NULL,
  "preset" text NOT NULL,
  "command_id" uuid NOT NULL,
  "created_at" timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT "uq_recognition_stamps_sender_completion" UNIQUE ("completion_id", "sender_user_id"),
  CONSTRAINT "uq_recognition_stamps_sender_command" UNIQUE ("sender_user_id", "command_id"),
  CONSTRAINT "recognition_stamp_sender_role" CHECK ("sender_role" IN ('family', 'teacher')),
  CONSTRAINT "recognition_stamp_preset" CHECK ("preset" IN ('kept-going', 'used-a-strategy', 'great-effort', 'finished-practice'))
);
