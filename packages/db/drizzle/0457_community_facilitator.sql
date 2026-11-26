ALTER TYPE "user_role" ADD VALUE IF NOT EXISTS 'COMMUNITY_FACILITATOR';
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "sponsor_cohorts" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "tenant_id" uuid NOT NULL REFERENCES "tenants"("id") ON DELETE CASCADE,
  "name" varchar(160) NOT NULL,
  "site_label" varchar(160) NOT NULL DEFAULT '',
  "status" varchar(20) NOT NULL DEFAULT 'active',
  "created_by" uuid REFERENCES "users"("id") ON DELETE SET NULL,
  "created_at" timestamptz NOT NULL DEFAULT now(),
  "updated_at" timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT "sponsor_cohorts_status_chk" CHECK ("status" IN ('active','archived'))
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "sponsor_cohorts_tenant_idx"
  ON "sponsor_cohorts" ("tenant_id", "status");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "sponsor_cohort_assignments" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "tenant_id" uuid NOT NULL REFERENCES "tenants"("id") ON DELETE CASCADE,
  "cohort_id" uuid NOT NULL REFERENCES "sponsor_cohorts"("id") ON DELETE CASCADE,
  "facilitator_user_id" uuid NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
  "status" varchar(20) NOT NULL DEFAULT 'active',
  "assigned_by" uuid REFERENCES "users"("id") ON DELETE SET NULL,
  "revoked_by" uuid REFERENCES "users"("id") ON DELETE SET NULL,
  "revoked_at" timestamptz,
  "created_at" timestamptz NOT NULL DEFAULT now(),
  "updated_at" timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT "sponsor_cohort_assignment_status_chk" CHECK ("status" IN ('active','revoked'))
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "sponsor_cohort_assignment_one_active"
  ON "sponsor_cohort_assignments" ("tenant_id", "cohort_id", "facilitator_user_id")
  WHERE "status" = 'active';
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "sponsor_cohort_assignment_user_idx"
  ON "sponsor_cohort_assignments" ("facilitator_user_id", "status");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "sponsor_cohort_learners" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "tenant_id" uuid NOT NULL REFERENCES "tenants"("id") ON DELETE CASCADE,
  "cohort_id" uuid NOT NULL REFERENCES "sponsor_cohorts"("id") ON DELETE CASCADE,
  "learner_id" uuid NOT NULL REFERENCES "learners"("id") ON DELETE CASCADE,
  "approved_support_cue" varchar(240) NOT NULL DEFAULT '',
  "status" varchar(20) NOT NULL DEFAULT 'active',
  "added_by" uuid REFERENCES "users"("id") ON DELETE SET NULL,
  "created_at" timestamptz NOT NULL DEFAULT now(),
  "updated_at" timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT "sponsor_cohort_learner_status_chk" CHECK ("status" IN ('active','removed'))
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "sponsor_cohort_learner_one_active"
  ON "sponsor_cohort_learners" ("cohort_id", "learner_id")
  WHERE "status" = 'active';
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "sponsor_cohort_learner_learner_idx"
  ON "sponsor_cohort_learners" ("learner_id", "status");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "facilitator_session_checkins" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "tenant_id" uuid NOT NULL REFERENCES "tenants"("id") ON DELETE CASCADE,
  "cohort_id" uuid NOT NULL REFERENCES "sponsor_cohorts"("id") ON DELETE CASCADE,
  "learner_id" uuid NOT NULL REFERENCES "learners"("id") ON DELETE CASCADE,
  "facilitator_user_id" uuid NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
  "mode" varchar(32) NOT NULL DEFAULT 'in_person_lab',
  "note" text NOT NULL DEFAULT '',
  "needs_calm_support" boolean NOT NULL DEFAULT false,
  "created_at" timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT "facilitator_checkins_mode_chk" CHECK ("mode" IN ('in_person_lab','assisted_homework','device_handoff'))
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "facilitator_checkins_cohort_idx"
  ON "facilitator_session_checkins" ("cohort_id", "created_at");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "facilitator_checkins_learner_idx"
  ON "facilitator_session_checkins" ("learner_id", "created_at");
--> statement-breakpoint
CREATE OR REPLACE TRIGGER aivo_privacy_erasure_fence
  BEFORE INSERT OR UPDATE ON public.sponsor_cohort_learners
  FOR EACH ROW EXECUTE FUNCTION public.aivo_check_privacy_fence();
--> statement-breakpoint
CREATE OR REPLACE TRIGGER aivo_privacy_erasure_fence
  BEFORE INSERT OR UPDATE ON public.facilitator_session_checkins
  FOR EACH ROW EXECUTE FUNCTION public.aivo_check_privacy_fence();
