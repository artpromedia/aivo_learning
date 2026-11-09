-- Round 2, workstream R — a school or district admin releases a learner who
-- LEFT THE DISTRICT or GRADUATED (product decision 2, 2026-11-02). Owner:
-- identity-svc POST /api/school/learners/:learnerId/release and
-- POST /api/district/learners/:id/release.
--
-- The learner row and every history row stay where they are (tenant_id is
-- NOT rewritten: 265 learner-keyed tables carry the tenant, and the
-- hash-chained audit logs are per tenant — see
-- docs/redesign/round2/r-learner-release.md). What changes is a fact on the
-- learner plus a ledger row:
--
--   learners.district_released_at   set once, when the release commits. Every
--                                   school/district read and every seat
--                                   counter filters on it (IS NULL = still the
--                                   district's learner). The shared learner
--                                   access resolver refuses school/district
--                                   authority over a released learner.
--
--   learner_district_releases       one row per released learner: why, from
--                                   which campus, by whom, under which
--                                   operation receipt, and whether a reachable
--                                   guardian kept access (guardian_retained).
--                                   A learner with no guardian stays under the
--                                   district's retention policy; the row says
--                                   so instead of orphaning it silently.
ALTER TABLE "learners" ADD COLUMN IF NOT EXISTS "district_released_at" timestamp with time zone;
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "learner_district_releases" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "tenant_id" uuid NOT NULL REFERENCES "tenants"("id"),
  "learner_id" uuid NOT NULL REFERENCES "learners"("id"),
  "released_from_school_id" uuid REFERENCES "schools"("id") ON DELETE SET NULL,
  "reason" varchar(24) NOT NULL,
  "effective_date" date NOT NULL,
  "note" text,
  "released_by" uuid NOT NULL REFERENCES "users"("id"),
  "released_by_role" varchar(40) NOT NULL,
  "operation_id" uuid NOT NULL,
  "guardian_retained" boolean NOT NULL,
  "guardian_user_ids" jsonb DEFAULT '[]'::jsonb NOT NULL,
  "retention_policy" varchar(40) NOT NULL,
  "effects" jsonb DEFAULT '{}'::jsonb NOT NULL,
  "released_at" timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT "learner_district_releases_reason_check"
    CHECK ("reason" IN ('left_district', 'graduated')),
  CONSTRAINT "learner_district_releases_retention_check"
    CHECK ("retention_policy" IN ('guardian_account', 'district_retention_policy'))
);
--> statement-breakpoint
-- One release per learner: a released learner is no longer the district's,
-- so a second release has nothing to end (the route answers 409
-- already_released). Re-enrolment is not modelled.
CREATE UNIQUE INDEX IF NOT EXISTS "uniq_learner_district_releases_learner"
  ON "learner_district_releases" ("learner_id");
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "uniq_learner_district_releases_operation"
  ON "learner_district_releases" ("operation_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_learner_district_releases_tenant"
  ON "learner_district_releases" ("tenant_id", "released_at");
--> statement-breakpoint
-- Seat counters and district lists filter on the active (unreleased) set.
CREATE INDEX IF NOT EXISTS "idx_learners_tenant_unreleased"
  ON "learners" ("tenant_id") WHERE "district_released_at" IS NULL;
--> statement-breakpoint
ALTER TABLE "learner_district_releases" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
DROP POLICY IF EXISTS "learner_district_releases_tenant" ON "learner_district_releases";
--> statement-breakpoint
CREATE POLICY "learner_district_releases_tenant" ON "learner_district_releases"
  USING ("tenant_id"::text = current_setting('app.tenant_id', true))
  WITH CHECK ("tenant_id"::text = current_setting('app.tenant_id', true));
--> statement-breakpoint
-- Learner-keyed: writes for a subject under erasure are refused, like every
-- other subject table (0353/0366/0373).
DO $$ BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_trigger g JOIN pg_class r ON r.oid = g.tgrelid
     WHERE r.relname = 'learner_district_releases' AND g.tgname = 'aivo_privacy_erasure_fence'
  ) THEN
    CREATE TRIGGER aivo_privacy_erasure_fence BEFORE INSERT OR UPDATE ON public.learner_district_releases
      FOR EACH ROW EXECUTE FUNCTION public.aivo_check_privacy_fence();
  END IF;
END $$;
