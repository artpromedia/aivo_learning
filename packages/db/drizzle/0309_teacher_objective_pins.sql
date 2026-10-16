-- Admin 3 teacher objective pinning (design handoff §16): the durable
-- teacher pin on a learner's current target objective. One active pin per
-- learner+domain; unpin deletes (audit carries the history), never a soft
-- ghost pin.
CREATE TABLE IF NOT EXISTS "teacher_objective_pins" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "tenant_id" uuid NOT NULL REFERENCES "tenants"("id"),
  "learner_id" uuid NOT NULL REFERENCES "learners"("id"),
  "tutor_slug" varchar(40) NOT NULL,
  "objective_id" text NOT NULL,
  "objective_snapshot" jsonb,
  "pinned_by" uuid NOT NULL REFERENCES "users"("id"),
  "pinned_at" timestamptz NOT NULL DEFAULT now(),
  "created_at" timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT "teacher_objective_pins_learner_tutor_uq" UNIQUE ("learner_id","tutor_slug")
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "teacher_objective_pins_tenant_idx" ON "teacher_objective_pins" ("tenant_id","learner_id");
