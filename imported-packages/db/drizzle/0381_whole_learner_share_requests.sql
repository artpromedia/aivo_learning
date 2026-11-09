-- BH-04 — P8 whole-learner share consent → adult delivery (learning-svc).
--
-- A learner may tick "share with an adult" on a Harmony check-in, a Vigor
-- feelings check-in, a Harmony goal or a Muse critique. That tick is INTENT,
-- not delivery. This table is the durable request of record: one row per
-- attempt (session, step, attempt key — deduplicated on replay), with the
-- delivery state machine the drain worker moves through
--
--   pending  → retrying (a transient comms-svc failure; the outbox retries)
--            → failed   (no adult holds read authority for the learner, or
--                        the retries are exhausted)
--            → delivered (every authorized adult has the in-app notice;
--                        delivered_to names them)
--
-- Delivery itself rides learning-svc's existing transactional outbox
-- (adaptive_event_outbox, audience comms-svc) to comms-svc's idempotent
-- /api/comms/internal/in-app-notify; the adults are resolved at delivery
-- time with the SAME learner-read authority the platform uses everywhere
-- (resolveLearnerAccess → guardian). Nothing learner-visible may claim the
-- share before state = delivered. The health/SEL release gate stays OFF.
--
-- `summary` is the learner-chosen content as persisted on the attempt —
-- already screened and redacted by the safety route (BH-03) — so the adult
-- surface reads the same withheld copy the response row holds.
CREATE TABLE IF NOT EXISTS "whole_learner_share_requests" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "tenant_id" uuid NOT NULL REFERENCES "tenants"("id"),
  "learner_id" uuid NOT NULL REFERENCES "learners"("id"),
  "lesson_session_id" uuid NOT NULL REFERENCES "lesson_sessions"("id"),
  "step_id" text NOT NULL,
  "attempt_key" text NOT NULL,
  "schema" text NOT NULL,
  "response_id" uuid REFERENCES "domain_item_responses"("id") ON DELETE SET NULL,
  "state" varchar(16) DEFAULT 'pending' NOT NULL,
  "summary" jsonb DEFAULT '{}'::jsonb NOT NULL,
  "redacted_paths" jsonb DEFAULT '[]'::jsonb NOT NULL,
  "attempts" integer DEFAULT 0 NOT NULL,
  "last_error" text,
  "last_attempt_at" timestamp with time zone,
  "delivered_to" jsonb DEFAULT '[]'::jsonb NOT NULL,
  "delivered_at" timestamp with time zone,
  "requested_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT "whole_learner_share_requests_state_check"
    CHECK ("state" IN ('pending', 'retrying', 'failed', 'delivered'))
);
--> statement-breakpoint
-- One request per attempt: a replayed or duplicated receipt never asks twice.
CREATE UNIQUE INDEX IF NOT EXISTS "uniq_whole_learner_share_requests_attempt"
  ON "whole_learner_share_requests" ("lesson_session_id", "step_id", "attempt_key");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_whole_learner_share_requests_learner"
  ON "whole_learner_share_requests" ("tenant_id", "learner_id", "requested_at");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_whole_learner_share_requests_state"
  ON "whole_learner_share_requests" ("state", "updated_at");
--> statement-breakpoint
ALTER TABLE "whole_learner_share_requests" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
DROP POLICY IF EXISTS "whole_learner_share_requests_tenant" ON "whole_learner_share_requests";
--> statement-breakpoint
CREATE POLICY "whole_learner_share_requests_tenant" ON "whole_learner_share_requests"
  USING ("tenant_id"::text = current_setting('app.tenant_id', true))
  WITH CHECK ("tenant_id"::text = current_setting('app.tenant_id', true));
--> statement-breakpoint
-- Learner-keyed: writes for a subject under erasure are refused, like every
-- other subject table (0353/0366/0373/0379).
DO $$ BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_trigger g JOIN pg_class r ON r.oid = g.tgrelid
     WHERE r.relname = 'whole_learner_share_requests' AND g.tgname = 'aivo_privacy_erasure_fence'
  ) THEN
    CREATE TRIGGER aivo_privacy_erasure_fence BEFORE INSERT OR UPDATE ON public.whole_learner_share_requests
      FOR EACH ROW EXECUTE FUNCTION public.aivo_check_privacy_fence();
  END IF;
END $$;
