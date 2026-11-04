-- SEC-3 slice 1 (red team 2026-11-04) — tenant row-level security on the
-- child-data tables for the non-owner `app_runtime` role.
--
-- Plan, inventory, cutover order and rollback:
--   docs/security/rls-runtime-role-plan.md
-- The tables this slice certifies, and the FORCE state each must have:
--   packages/db/rls/runtime-role-slices.json
-- Every certification leg with a runtime role proves the isolation on its
-- own migrated database (scripts/ci/db-certification.mjs, manifest
-- runtimeRole.isolation): as app_runtime with tenant A set, tenant B's rows
-- are invisible and an INSERT/UPDATE carrying B's id is refused; with no
-- tenant set nothing is visible.
--
-- WHAT THIS MIGRATION DOES
--   1. app_runtime: created only if missing (0106 created it on every
--      database that ran the journal). The target design makes it a NOLOGIN
--      group role that per-service logins inherit from; a missing role is
--      therefore created NOLOGIN. The LOGIN attribute 0106 gave the existing
--      role is NOT changed here: CI's certification legs and the e2e stack
--      still log in as app_runtime directly, and the production migration
--      role (CNPG `aivo_app`) has no CREATEROLE to change it. Retiring that
--      login is an operator step of a later slice.
--   2. A guard that refuses to continue if app_runtime is a superuser, has
--      BYPASSRLS, or owns a table in public — any of those voids every
--      policy below.
--   3. DML only for app_runtime on the slice tables: SELECT, INSERT, UPDATE,
--      DELETE are (re)granted and TRUNCATE, REFERENCES, TRIGGER revoked.
--      TRUNCATE in particular bypasses row security outright. 0106's blanket
--      grant already gave exactly DML; the explicit grant covers databases
--      where a slice table was created by a role other than the one whose
--      default privileges 0106 set.
--   4. Tenant policies on the slice tables that had none:
--        learner_profile_acknowledgements (learner profiles)
--        tenant_student_data_consent      (consent)
--        iep_evaluations                  (IEP)
--      Each is the repo's standard tenant policy (0106 / 0222):
--        USING / WITH CHECK (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid)
--      The NULLIF keeps a pooled connection whose earlier SET LOCAL left the
--      setting as '' fail CLOSED (zero rows) instead of erroring on ''::uuid.
--   5. whole_learner_share_requests (0381) compared tenant_id::text with the
--      setting; its policy is rewritten in the same uuid form so the
--      comparison matches the column type and tenant_id indexes stay usable.
--      For any well-formed tenant id the rows it admits are identical.
--
--   learners (0106) and sped_consents / sped_iep_plans / sped_goals (0222)
--   already carry this policy and are certified as they are.
--
-- WHAT IT DOES NOT DO — FORCE ROW LEVEL SECURITY (deferred, on purpose)
--   FORCE makes the policies bind the TABLE OWNER as well. In production the
--   owner is the migration role every service still connects as
--   (DATABASE_URL = CNPG `aivo_app`, not a superuser), and none of these
--   tables' owner-connection accessors sets app.tenant_id on every path. FORCE
--   here would make those reads return zero rows and those writes fail the
--   moment migrations ran, before any service moved to DATABASE_RUNTIME_URL.
--   A table is FORCEd in the slice that moves its last owner accessor to the
--   runtime role (or to a path that sets the tenant); the plan names the
--   blocking accessors per table, and the isolation spec pins `force` per
--   table so the certification fails if the state drifts either way.
--
-- OWNERS ARE UNAFFECTED: without FORCE, every service still on the owner
-- connection behaves exactly as before. Only app_runtime sessions (family-svc
-- in the e2e stack, the certification legs) see the new policies, and no
-- family-svc path touches the three newly protected tables.
DO $$
BEGIN
  IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'app_runtime') THEN
    CREATE ROLE app_runtime NOLOGIN;
  END IF;
END
$$;
--> statement-breakpoint
DO $$
DECLARE
  r record;
  owned text;
BEGIN
  SELECT rolsuper, rolbypassrls INTO r FROM pg_roles WHERE rolname = 'app_runtime';
  IF r.rolsuper OR r.rolbypassrls THEN
    RAISE EXCEPTION 'app_runtime must be NOSUPERUSER NOBYPASSRLS: row security does not apply to it otherwise (rolsuper=%, rolbypassrls=%)', r.rolsuper, r.rolbypassrls;
  END IF;
  SELECT string_agg(c.relname, ', ' ORDER BY c.relname) INTO owned
    FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
   WHERE n.nspname = 'public' AND c.relkind IN ('r', 'p')
     AND c.relowner = (SELECT oid FROM pg_roles WHERE rolname = 'app_runtime');
  IF owned IS NOT NULL THEN
    RAISE EXCEPTION 'app_runtime owns % — row security without FORCE does not bind a table owner', owned;
  END IF;
END
$$;
--> statement-breakpoint
GRANT USAGE ON SCHEMA public TO app_runtime;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE
  learners,
  learner_profile_acknowledgements,
  tenant_student_data_consent,
  sped_consents,
  sped_iep_plans,
  sped_goals,
  iep_evaluations,
  whole_learner_share_requests
TO app_runtime;
--> statement-breakpoint
REVOKE TRUNCATE, REFERENCES, TRIGGER ON TABLE
  learners,
  learner_profile_acknowledgements,
  tenant_student_data_consent,
  sped_consents,
  sped_iep_plans,
  sped_goals,
  iep_evaluations,
  whole_learner_share_requests
FROM app_runtime;
--> statement-breakpoint
ALTER TABLE learner_profile_acknowledgements ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
DROP POLICY IF EXISTS learner_profile_acknowledgements_tenant_isolation ON learner_profile_acknowledgements;
--> statement-breakpoint
CREATE POLICY learner_profile_acknowledgements_tenant_isolation ON learner_profile_acknowledgements
  USING (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid)
  WITH CHECK (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid);
--> statement-breakpoint
ALTER TABLE tenant_student_data_consent ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
DROP POLICY IF EXISTS tenant_student_data_consent_tenant_isolation ON tenant_student_data_consent;
--> statement-breakpoint
CREATE POLICY tenant_student_data_consent_tenant_isolation ON tenant_student_data_consent
  USING (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid)
  WITH CHECK (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid);
--> statement-breakpoint
ALTER TABLE iep_evaluations ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
DROP POLICY IF EXISTS iep_evaluations_tenant_isolation ON iep_evaluations;
--> statement-breakpoint
CREATE POLICY iep_evaluations_tenant_isolation ON iep_evaluations
  USING (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid)
  WITH CHECK (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid);
--> statement-breakpoint
DROP POLICY IF EXISTS "whole_learner_share_requests_tenant" ON "whole_learner_share_requests";
--> statement-breakpoint
CREATE POLICY "whole_learner_share_requests_tenant" ON "whole_learner_share_requests"
  USING ("tenant_id" = NULLIF(current_setting('app.tenant_id', true), '')::uuid)
  WITH CHECK ("tenant_id" = NULLIF(current_setting('app.tenant_id', true), '')::uuid);
