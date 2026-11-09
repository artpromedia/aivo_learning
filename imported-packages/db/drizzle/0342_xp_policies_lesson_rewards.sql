-- BX04 (launch red-team): server-authoritative gamification. Owner: engagement-svc.
-- Additive.
--
-- 1. xp_policies — the XP an event is worth is a SERVER policy row, never a
--    client-chosen number: base XP per event type, multipliers for
--    independent vs supported work, a first-time-skill bonus and an on-grade
--    bonus. tenant_id NULL = the platform default row; a tenant row
--    overrides it. Code-level defaults apply when no row exists, so the
--    table is a tuning surface, not a boot dependency.
-- 2. xp_events.source_session_id — the lesson session one award came from;
--    the partial unique index makes lesson-completion awards idempotent per
--    (learner, event type, session) however many times the completion event
--    is delivered.
-- 3. quests.tutor_slug / quests.graph_skill_ids — a quest chapter is bound
--    to a tutor and the skill-graph ids whose lesson.completed evidence
--    advances it (BX04 item 5); unbound chapters keep today's behaviour.
CREATE TABLE IF NOT EXISTS "xp_policies" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "tenant_id" uuid REFERENCES "tenants"("id"),
  "event_type" varchar(100) NOT NULL,
  "base_xp" integer NOT NULL,
  "independent_multiplier" numeric(4,2) DEFAULT 1.0 NOT NULL,
  "supported_multiplier" numeric(4,2) DEFAULT 0 NOT NULL,
  "first_skill_bonus" integer DEFAULT 0 NOT NULL,
  "on_grade_bonus" integer DEFAULT 0 NOT NULL,
  "created_at" timestamp DEFAULT now() NOT NULL,
  "updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "xp_policies_tenant_event_uidx"
  ON "xp_policies" USING btree ("tenant_id","event_type") NULLS NOT DISTINCT;
--> statement-breakpoint
ALTER TABLE "xp_events" ADD COLUMN IF NOT EXISTS "source_session_id" uuid;
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "xp_events_learner_event_session_uidx"
  ON "xp_events" USING btree ("learner_id","event_type","source_session_id")
  WHERE "source_session_id" IS NOT NULL;
--> statement-breakpoint
ALTER TABLE "quests" ADD COLUMN IF NOT EXISTS "tutor_slug" varchar(50);
--> statement-breakpoint
ALTER TABLE "quests" ADD COLUMN IF NOT EXISTS "graph_skill_ids" jsonb DEFAULT '[]'::jsonb NOT NULL;
