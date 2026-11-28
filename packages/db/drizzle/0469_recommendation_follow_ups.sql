-- D-08 / WS1.6: Durable storage for post-approval approver follow-up responses
-- (e.g. a later decline recorded after a difficulty recommendation was already
-- approved, where the first decision stands). Enforces FORCE ROW LEVEL SECURITY
-- so every tenant read/write runs inside an explicit app.tenant_id context.
CREATE TABLE IF NOT EXISTS "recommendation_follow_ups" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "recommendation_id" uuid NOT NULL REFERENCES "profile_recommendations_v2"("id") ON DELETE CASCADE,
  "tenant_id" uuid NOT NULL REFERENCES "tenants"("id"),
  "learner_id" uuid NOT NULL,
  "actor_id" text NOT NULL,
  "actor_role" varchar(40) NOT NULL,
  "response_type" varchar(30) NOT NULL DEFAULT 'decline' CHECK ("response_type" IN ('decline')),
  "context_json" jsonb NOT NULL DEFAULT '{}'::jsonb,
  "approval_stood" boolean NOT NULL DEFAULT true,
  "recorded_at" timestamptz NOT NULL DEFAULT now()
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "recommendation_follow_ups_tenant_rec_idx"
  ON "recommendation_follow_ups" ("tenant_id", "recommendation_id", "recorded_at");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "recommendation_follow_ups_learner_idx"
  ON "recommendation_follow_ups" ("learner_id");
--> statement-breakpoint
ALTER TABLE "recommendation_follow_ups" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "recommendation_follow_ups" FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
DROP POLICY IF EXISTS "recommendation_follow_ups_tenant" ON "recommendation_follow_ups";
--> statement-breakpoint
CREATE POLICY "recommendation_follow_ups_tenant" ON "recommendation_follow_ups"
  USING ("tenant_id" = nullif(current_setting('app.tenant_id', true), '')::uuid)
  WITH CHECK ("tenant_id" = nullif(current_setting('app.tenant_id', true), '')::uuid);
--> statement-breakpoint
-- Privacy-erasure fence: writes for a subject under erasure are refused on
-- recommendation_follow_ups, matching every other subject-keyed table (0353 / 0366 / 0425).
DO $$ BEGIN
  IF EXISTS (
    SELECT 1 FROM pg_proc p JOIN pg_namespace pn ON pn.oid = p.pronamespace
     WHERE pn.nspname = 'public' AND p.proname = 'aivo_check_privacy_fence'
  ) AND NOT EXISTS (
    SELECT 1 FROM pg_trigger g
      JOIN pg_class r ON r.oid = g.tgrelid
      JOIN pg_namespace n ON n.oid = r.relnamespace
     WHERE n.nspname = 'public' AND r.relname = 'recommendation_follow_ups'
       AND g.tgname = 'aivo_privacy_erasure_fence'
  ) THEN
    CREATE TRIGGER aivo_privacy_erasure_fence
      BEFORE INSERT OR UPDATE ON public.recommendation_follow_ups
      FOR EACH ROW EXECUTE FUNCTION public.aivo_check_privacy_fence();
  END IF;
END $$;
