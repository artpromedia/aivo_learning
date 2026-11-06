-- Onboarding: date of birth and grade (docs/onboarding/dob-grade-design.md §4).
-- Owner: identity-svc — POST/PUT /api/users/learners (grade placement from
-- @aivo/grade-placement), scripts/school-year-rollover.ts,
-- scripts/grade-backfill-report.ts and
-- POST/GET /api/users/me/onboarding-confirmations.
--
--   learners.date_of_birth      timestamp -> date. A date of birth is a
--                               calendar day with no time or zone. Writers
--                               have always stored `new Date("YYYY-MM-DD")`,
--                               i.e. midnight UTC as the wall time, so the
--                               UTC calendar day is the child's birthday.
--                               The brief's `(date_of_birth AT TIME ZONE
--                               'UTC')::date` alone casts a timestamptz to a
--                               date in the SESSION time zone (a migration
--                               run from a Los Angeles session would move
--                               every birthday back one day); the second
--                               AT TIME ZONE 'UTC' turns it back into the
--                               UTC wall time first, so the result is the
--                               UTC calendar day whatever the session zone.
--
--   PRE-MIGRATION CHECK (run on the old shape; rows it lists had a time of
--   day other than midnight UTC, so their calendar day is the UTC day of
--   that instant and needs a guardian's review):
--     SELECT tenant_id, count(*) FROM learners
--      WHERE date_of_birth IS NOT NULL AND date_of_birth::time <> time '00:00'
--      GROUP BY tenant_id ORDER BY tenant_id;
--   services/identity-svc/scripts/grade-backfill-report.ts prints the same
--   section on either shape (it reports "not applicable" once the column is
--   a date).
--
--   learners.grade_source       how the stored grade was chosen:
--                               suggested_auto (selected from the date of
--                               birth), suggested_confirmed (the parent sent
--                               the suggested grade), parent_selected (within
--                               one grade of it, or no date given),
--                               parent_override (further away; accepted),
--                               legacy_band (an old band code: the band's
--                               lowest grade) and legacy_default (the old
--                               web "Grade 3" default). NULL = unknown
--                               (rows written before this migration); the
--                               backfill report's --apply-markers sets
--                               legacy_band / legacy_default from audit
--                               evidence and nothing else.
--   learners.grade_school_year  the school year the grade was placed for
--                               (`2026-27`); the yearly rollover moves it.
--   learners.grade_rule_version the @aivo/grade-placement rule + cutoff
--                               table version that produced the placement.
--   learners.grade_needs_confirmation
--                               the parent should be asked once (a
--                               near-cutoff or default-rule suggestion, or
--                               a legacy band). NULL = never computed; reads
--                               derive it from grade_source then.
--   learners.schooling_mode     already exists (0132, varchar(20), values
--                               in_school | homeschool | hybrid |
--                               not_in_school); this migration does not
--                               touch it.
--
--   grade_rollovers             one row per learner per school year written
--                               by the new-school-year job; the unique key
--                               makes the job idempotent (a second run in
--                               the same school year changes nothing).
--   user_onboarding_confirmations
--                               the welcome screen's terms acceptance and
--                               guardian attestation: one row per user,
--                               kind and document version. Each kind is its
--                               own record, never merged.
ALTER TABLE "learners" ALTER COLUMN "date_of_birth" TYPE date
  USING ((("date_of_birth" AT TIME ZONE 'UTC') AT TIME ZONE 'UTC')::date);
--> statement-breakpoint
ALTER TABLE "learners" ADD COLUMN IF NOT EXISTS "grade_source" varchar(32);
--> statement-breakpoint
ALTER TABLE "learners" ADD COLUMN IF NOT EXISTS "grade_school_year" varchar(9);
--> statement-breakpoint
ALTER TABLE "learners" ADD COLUMN IF NOT EXISTS "grade_rule_version" varchar(128);
--> statement-breakpoint
ALTER TABLE "learners" ADD COLUMN IF NOT EXISTS "grade_needs_confirmation" boolean;
--> statement-breakpoint
ALTER TABLE "learners" DROP CONSTRAINT IF EXISTS "learners_grade_source_check";
--> statement-breakpoint
ALTER TABLE "learners" ADD CONSTRAINT "learners_grade_source_check"
  CHECK ("grade_source" IS NULL OR "grade_source" IN (
    'suggested_auto', 'suggested_confirmed', 'parent_selected',
    'parent_override', 'legacy_band', 'legacy_default'));
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "grade_rollovers" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "learner_id" uuid NOT NULL REFERENCES "learners"("id") ON DELETE CASCADE,
  "tenant_id" uuid NOT NULL REFERENCES "tenants"("id"),
  "school_year" varchar(9) NOT NULL,
  "from_grade" varchar(20) NOT NULL,
  "to_grade" varchar(20) NOT NULL,
  "grade_offset" integer,
  "at_top" boolean DEFAULT false NOT NULL,
  "rule_version" varchar(128),
  "notified_at" timestamp with time zone,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "uniq_grade_rollovers_learner_year"
  ON "grade_rollovers" ("learner_id", "school_year");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_grade_rollovers_tenant_year"
  ON "grade_rollovers" ("tenant_id", "school_year");
--> statement-breakpoint
ALTER TABLE "grade_rollovers" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
DROP POLICY IF EXISTS "grade_rollovers_tenant" ON "grade_rollovers";
--> statement-breakpoint
CREATE POLICY "grade_rollovers_tenant" ON "grade_rollovers"
  USING ("tenant_id"::text = current_setting('app.tenant_id', true))
  WITH CHECK ("tenant_id"::text = current_setting('app.tenant_id', true));
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "user_onboarding_confirmations" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "user_id" uuid NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
  "tenant_id" uuid REFERENCES "tenants"("id"),
  "kind" varchar(48) NOT NULL,
  "document_version" varchar(64) NOT NULL,
  "accepted_at" timestamp with time zone DEFAULT now() NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT "user_onboarding_confirmations_kind_check"
    CHECK ("kind" IN ('terms', 'guardian_attestation'))
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "uniq_user_onboarding_confirmations_version"
  ON "user_onboarding_confirmations" ("user_id", "kind", "document_version");
--> statement-breakpoint
ALTER TABLE "user_onboarding_confirmations" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
DROP POLICY IF EXISTS "user_onboarding_confirmations_tenant" ON "user_onboarding_confirmations";
--> statement-breakpoint
CREATE POLICY "user_onboarding_confirmations_tenant" ON "user_onboarding_confirmations"
  USING ("tenant_id"::text = current_setting('app.tenant_id', true))
  WITH CHECK ("tenant_id"::text = current_setting('app.tenant_id', true));
--> statement-breakpoint
-- Subject-keyed: writes for a subject under erasure are refused, like every
-- other subject table (0353/0366/0373/0379).
DO $$ BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_trigger g JOIN pg_class r ON r.oid = g.tgrelid
     WHERE r.relname = 'grade_rollovers' AND g.tgname = 'aivo_privacy_erasure_fence'
  ) THEN
    CREATE TRIGGER aivo_privacy_erasure_fence BEFORE INSERT OR UPDATE ON public.grade_rollovers
      FOR EACH ROW EXECUTE FUNCTION public.aivo_check_privacy_fence();
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_trigger g JOIN pg_class r ON r.oid = g.tgrelid
     WHERE r.relname = 'user_onboarding_confirmations' AND g.tgname = 'aivo_privacy_erasure_fence'
  ) THEN
    CREATE TRIGGER aivo_privacy_erasure_fence BEFORE INSERT OR UPDATE ON public.user_onboarding_confirmations
      FOR EACH ROW EXECUTE FUNCTION public.aivo_check_privacy_fence();
  END IF;
END $$;
