-- Tenant status convergence: legacy enum → journal-canonical varchar (J14).
--
-- The staging-clerk journey matrix (J14: suspended tenant → lifecycle card)
-- caught the clerk-cohort fixture answering 500 on `suspend_tenant`: the
-- long-lived staging AND production databases were bootstrapped out-of-band
-- with a legacy `tenant_status` ENUM holding UPPERCASE labels
-- ('PROVISIONING','ACTIVE','SUSPENDED','PENDING_DELETE','DELETED',
-- 'CANCELLED'), while the journaled schema (0000_perpetual_maximus) and every
-- reader/writer in the codebase use lowercase varchar(20):
--
--   - clerk-exchange's tenantGate compares status === 'suspended', so the
--     tenant-suspension lockout could NEVER fire on an enum database — a
--     suspended tenant's adults could still exchange Clerk sessions;
--   - admin-svc tenant suspend/reactivate and identity-svc admin PATCH write
--     'suspended'/'active', which the enum REJECTED outright (22P02:
--     invalid input value for enum tenant_status: "suspended") — platform
--     suspension was broken on those databases, not just the fixture;
--   - workspace-switch and step-up guards compare `status !== 'active'`, so
--     rows holding 'ACTIVE' were REFUSED where they should pass.
--
-- Converge the storage to what the schema and the code already say: drop the
-- enum, lowercase the labels, varchar(20) DEFAULT 'active'. The DO block only
-- acts when the legacy enum is actually present — journal-managed databases
-- (CI cycle databases, fresh installs, dev PGlite) are already varchar(20)
-- from 0000 and no-op through every statement here.
--
-- Safe on populated databases: `tenants` is a small table (tens of rows per
-- environment); the type rewrite is instant and the lowercase mapping is
-- total — every legacy enum label lowercases to a value the application
-- already understands ('pending_delete' at 14 chars fits varchar(20)).
DO $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM pg_attribute a
    JOIN pg_type t ON t.oid = a.atttypid
    WHERE a.attrelid = 'tenants'::regclass
      AND a.attname = 'status'
      AND NOT a.attisdropped
      AND t.typname = 'tenant_status'
  ) THEN
    ALTER TABLE "tenants" ALTER COLUMN "status" DROP DEFAULT;
    ALTER TABLE "tenants" ALTER COLUMN "status" TYPE varchar(20) USING lower("status"::text);
    ALTER TABLE "tenants" ALTER COLUMN "status" SET DEFAULT 'active';
  END IF;
END $$;
--> statement-breakpoint
-- Belt-and-braces for databases that were varchar all along but collected
-- uppercase values by hand: normalize them. No-op everywhere else.
UPDATE "tenants" SET "status" = lower("status") WHERE "status" IS NOT NULL AND "status" <> lower("status");
--> statement-breakpoint
DROP TYPE IF EXISTS "tenant_status";
