-- SEC-4 — verification of self-registered district and school tenants.
--
-- POST /api/auth/register let anyone sign up as a district admin, school
-- admin or teacher and receive a fresh B2B tenant with no verification,
-- which could then roster children and act as their school's consent
-- authority. Self-registered B2B tenants are now created `pending`; until
-- AIVO's platform review approves one (identity-svc
-- /api/admin/tenants/:tenantId/verification/approve) it cannot hold
-- learners or act as the school consent authority.
--
-- Existing tenants default to 'verified', so nothing that exists today
-- changes behaviour.
ALTER TABLE "tenants" ADD COLUMN IF NOT EXISTS "verification_status" varchar(16) DEFAULT 'verified' NOT NULL;
--> statement-breakpoint
ALTER TABLE "tenants" ADD COLUMN IF NOT EXISTS "verification_requested_at" timestamp with time zone;
--> statement-breakpoint
ALTER TABLE "tenants" ADD COLUMN IF NOT EXISTS "verification_decided_at" timestamp with time zone;
--> statement-breakpoint
ALTER TABLE "tenants" ADD COLUMN IF NOT EXISTS "verification_decided_by" uuid;
--> statement-breakpoint
ALTER TABLE "tenants" ADD COLUMN IF NOT EXISTS "verification_reason" text;
--> statement-breakpoint
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'tenants_verification_status_check') THEN
    ALTER TABLE "tenants" ADD CONSTRAINT "tenants_verification_status_check"
      CHECK ("verification_status" IN ('pending', 'verified', 'rejected'));
  END IF;
END $$;
--> statement-breakpoint
-- The platform review queue: pending tenants, oldest first.
CREATE INDEX IF NOT EXISTS "idx_tenants_verification_pending"
  ON "tenants" ("verification_requested_at") WHERE "verification_status" = 'pending';
--> statement-breakpoint
-- Backstop for every learner-creation path (identity-svc register / school /
-- roster / LMS, family-svc teacher enrol, anything added later): a learner
-- can never be created in — or moved into — a tenant that is not verified.
-- The routes refuse first with a typed 403; this makes a missed route fail
-- closed too.
CREATE OR REPLACE FUNCTION public.aivo_refuse_learner_unverified_tenant() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
DECLARE status text;
BEGIN
  IF TG_OP = 'UPDATE' AND NEW.tenant_id IS NOT DISTINCT FROM OLD.tenant_id THEN
    RETURN NEW;
  END IF;
  SELECT t.verification_status INTO status FROM public.tenants t WHERE t.id = NEW.tenant_id;
  IF status IS NOT NULL AND status <> 'verified' THEN
    RAISE EXCEPTION 'tenant_verification_pending' USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END $$;
--> statement-breakpoint
DROP TRIGGER IF EXISTS "aivo_tenant_verification_fence" ON "learners";
--> statement-breakpoint
CREATE TRIGGER "aivo_tenant_verification_fence" BEFORE INSERT OR UPDATE OF "tenant_id" ON "learners"
  FOR EACH ROW EXECUTE FUNCTION public.aivo_refuse_learner_unverified_tenant();
