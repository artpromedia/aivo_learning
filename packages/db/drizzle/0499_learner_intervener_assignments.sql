-- DB-24 (Devin's request in DV17; roles from 0497): which learners an
-- intervener works with. An intervener (Role.INTERVENER) is a deafblind
-- learner's one-to-one intervener. The role carries no permission (0497):
-- holding it opens no learner record. A service shows an intervener a learner
-- only while this table holds a current assignment for that pair.
--
-- Rules held here:
--   - the intervener is an account in the tenant whose role is INTERVENER and
--     that is not deactivated;
--   - the learner is in the tenant and attends the assigning school
--     (learners.school_id);
--   - a school admin, SPED lead or district admin of the tenant assigns and
--     revokes; no one else, and never the intervener;
--   - an assignment is only revoked, once; it is never edited or deleted, so
--     the table is also the record of who had access and when;
--   - one current assignment per learner and intervener.
--
-- `aivo_intervener_assignment_current(intervener, learner)` is the one test of
-- "current": not revoked, the learner still at the assigning school, the
-- account still an active INTERVENER. It runs as the caller, under RLS, so
-- call it inside the tenant's context.
CREATE TABLE IF NOT EXISTS "learner_intervener_assignments" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "tenant_id" uuid NOT NULL REFERENCES "tenants"("id"),
  "school_id" uuid NOT NULL,
  "learner_id" uuid NOT NULL REFERENCES "learners"("id") ON DELETE CASCADE,
  "intervener_user_id" uuid NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
  -- No foreign key on the assigning and revoking admins: the record outlives the account.
  "assigned_by" uuid NOT NULL,
  "assigned_at" timestamptz NOT NULL DEFAULT now(),
  "revoked_by" uuid,
  "revoked_at" timestamptz,
  CONSTRAINT "learner_intervener_assignments_school_fk"
    FOREIGN KEY ("school_id", "tenant_id") REFERENCES "schools" ("id", "tenant_id") ON DELETE CASCADE,
  CONSTRAINT "chk_learner_intervener_assignments_revocation" CHECK (("revoked_at" IS NULL) = ("revoked_by" IS NULL)),
  CONSTRAINT "chk_learner_intervener_assignments_revoked_after" CHECK ("revoked_at" IS NULL OR "revoked_at" >= "assigned_at")
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "learner_intervener_assignments_active_uidx"
  ON "learner_intervener_assignments" ("tenant_id", "learner_id", "intervener_user_id") WHERE "revoked_at" IS NULL;
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "learner_intervener_assignments_intervener_idx"
  ON "learner_intervener_assignments" ("tenant_id", "intervener_user_id") WHERE "revoked_at" IS NULL;
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "learner_intervener_assignments_learner_idx"
  ON "learner_intervener_assignments" ("tenant_id", "learner_id");
--> statement-breakpoint
-- SECURITY DEFINER so the checks read users and learners whatever the
-- caller's policies show.
CREATE OR REPLACE FUNCTION public.aivo_intervener_assignment_guard()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog AS $$
DECLARE
  admin_roles text[] := ARRAY['SCHOOL_ADMIN', 'SPED_LEAD', 'DISTRICT_ADMIN'];
BEGIN
  IF TG_OP = 'UPDATE' THEN
    IF NEW."id" IS DISTINCT FROM OLD."id"
       OR NEW."tenant_id" IS DISTINCT FROM OLD."tenant_id"
       OR NEW."school_id" IS DISTINCT FROM OLD."school_id"
       OR NEW."learner_id" IS DISTINCT FROM OLD."learner_id"
       OR NEW."intervener_user_id" IS DISTINCT FROM OLD."intervener_user_id"
       OR NEW."assigned_by" IS DISTINCT FROM OLD."assigned_by"
       OR NEW."assigned_at" IS DISTINCT FROM OLD."assigned_at"
       OR OLD."revoked_at" IS NOT NULL THEN
      RAISE EXCEPTION 'intervener_assignment_immutable: an assignment is only revoked, once; assign again instead'
        USING ERRCODE = '23514';
    END IF;
    IF NOT EXISTS (
      SELECT 1 FROM public.users u
       WHERE u."id" = NEW."revoked_by" AND u."tenant_id" = NEW."tenant_id"
         AND u."role"::text = ANY (admin_roles) AND u."deactivated_at" IS NULL
    ) THEN
      RAISE EXCEPTION 'intervener_assignment_not_admin: a school admin, SPED lead or district admin of this tenant revokes an assignment'
        USING ERRCODE = '42501';
    END IF;
    RETURN NEW;
  END IF;

  IF NEW."revoked_at" IS NOT NULL THEN
    RAISE EXCEPTION 'intervener_assignment_immutable: an assignment starts current'
      USING ERRCODE = '23514';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM public.users u
     WHERE u."id" = NEW."intervener_user_id" AND u."tenant_id" = NEW."tenant_id"
       AND u."role"::text = 'INTERVENER' AND u."deactivated_at" IS NULL
  ) THEN
    RAISE EXCEPTION 'intervener_assignment_not_intervener: the assigned account is not an active INTERVENER in this tenant'
      USING ERRCODE = '23514';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM public.users u
     WHERE u."id" = NEW."assigned_by" AND u."tenant_id" = NEW."tenant_id"
       AND u."role"::text = ANY (admin_roles) AND u."deactivated_at" IS NULL
  ) THEN
    RAISE EXCEPTION 'intervener_assignment_not_admin: a school admin, SPED lead or district admin of this tenant assigns an intervener'
      USING ERRCODE = '42501';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM public.learners l
     WHERE l."id" = NEW."learner_id" AND l."tenant_id" = NEW."tenant_id" AND l."school_id" = NEW."school_id"
  ) THEN
    RAISE EXCEPTION 'intervener_assignment_learner_not_at_school: the learner does not attend this school'
      USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END $$;
--> statement-breakpoint
DROP TRIGGER IF EXISTS "learner_intervener_assignments_guard" ON "learner_intervener_assignments";
--> statement-breakpoint
CREATE TRIGGER "learner_intervener_assignments_guard"
  BEFORE INSERT OR UPDATE ON "learner_intervener_assignments"
  FOR EACH ROW EXECUTE FUNCTION public.aivo_intervener_assignment_guard();
--> statement-breakpoint
-- The one test of "current". SECURITY INVOKER: it sees only what the caller's
-- tenant context lets it see, so a call outside the tenant answers false.
CREATE OR REPLACE FUNCTION public.aivo_intervener_assignment_current(p_intervener_user_id uuid, p_learner_id uuid)
RETURNS boolean LANGUAGE sql STABLE SET search_path = pg_catalog AS $$
  SELECT EXISTS (
    SELECT 1
      FROM public.learner_intervener_assignments a
      JOIN public.learners l ON l."id" = a."learner_id" AND l."tenant_id" = a."tenant_id" AND l."school_id" = a."school_id"
      JOIN public.users u ON u."id" = a."intervener_user_id" AND u."tenant_id" = a."tenant_id"
     WHERE a."intervener_user_id" = p_intervener_user_id
       AND a."learner_id" = p_learner_id
       AND a."revoked_at" IS NULL
       AND u."role"::text = 'INTERVENER'
       AND u."deactivated_at" IS NULL
  )
$$;
--> statement-breakpoint
ALTER TABLE "learner_intervener_assignments" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "learner_intervener_assignments" FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
DROP POLICY IF EXISTS "learner_intervener_assignments_tenant" ON "learner_intervener_assignments";
--> statement-breakpoint
CREATE POLICY "learner_intervener_assignments_tenant" ON "learner_intervener_assignments"
  USING ("tenant_id" = nullif(current_setting('app.tenant_id', true), '')::uuid)
  WITH CHECK ("tenant_id" = nullif(current_setting('app.tenant_id', true), '')::uuid);
--> statement-breakpoint
-- Privileges. The runtime roles read, assign and revoke; they never delete:
-- the rows are the record of who had access.
REVOKE ALL ON "learner_intervener_assignments" FROM PUBLIC;
--> statement-breakpoint
DO $$
DECLARE r text;
BEGIN
  FOREACH r IN ARRAY ARRAY['app_runtime', 'aivo_app'] LOOP
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = r) THEN
      EXECUTE format('REVOKE ALL ON public.learner_intervener_assignments FROM %I', r);
      EXECUTE format('GRANT SELECT, INSERT ON public.learner_intervener_assignments TO %I', r);
      EXECUTE format('GRANT UPDATE ("revoked_by", "revoked_at") ON public.learner_intervener_assignments TO %I', r);
      EXECUTE format('GRANT EXECUTE ON FUNCTION public.aivo_intervener_assignment_current(uuid, uuid) TO %I', r);
    END IF;
  END LOOP;
END $$;
--> statement-breakpoint
-- Privacy-erasure fence, matching every other subject-keyed table.
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM pg_proc p JOIN pg_namespace pn ON pn.oid = p.pronamespace
     WHERE pn.nspname = 'public' AND p.proname = 'aivo_check_privacy_fence'
  ) AND NOT EXISTS (
    SELECT 1 FROM pg_trigger g
      JOIN pg_class r ON r.oid = g.tgrelid
      JOIN pg_namespace n ON n.oid = r.relnamespace
     WHERE n.nspname = 'public' AND r.relname = 'learner_intervener_assignments' AND g.tgname = 'aivo_privacy_erasure_fence'
  ) THEN
    CREATE TRIGGER aivo_privacy_erasure_fence BEFORE INSERT OR UPDATE ON public.learner_intervener_assignments
      FOR EACH ROW EXECUTE FUNCTION public.aivo_check_privacy_fence();
  END IF;
END $$;
