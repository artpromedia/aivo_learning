-- ============================================================================
-- 0509 platform_safety_moderator_grants: who acts as AIVO's safety moderator
-- (DV19; Codex's CX13 re-check of 2026-12-07, finding 5; Devin's request in
-- COORDINATION.md, 2026-12-07 03:30 UTC).
--
-- Until now every PLATFORM_ADMIN could read a child's disclosure words and
-- decide whether a family safety record is destroyed or kept. A platform
-- admin holds every permission, so a new permission name cannot narrow that;
-- the grant has to be data that can be revoked. comms-svc will require a
-- PLATFORM_ADMIN with an open grant here for both; admin-svc grants and
-- revokes, behind step-up, with audit events.
--
-- The rules the database keeps:
-- - a grant names an active PLATFORM_ADMIN, who is granted by another active
--   PLATFORM_ADMIN, with a reason; never by themselves;
-- - one open grant per user;
-- - the grant time and the revocation time are the database's clock;
-- - a grant is never edited, except that it is revoked once, by an active
--   PLATFORM_ADMIN; a revoked grant stays revoked. Deleting the granting or
--   revoking user clears that reference and nothing else; deleting the
--   grantee removes their grants;
-- - the runtime roles read, grant and revoke; they never delete;
-- - no tenant column: a moderator acts across tenants. The table carries the
--   privacy-erasure fence (0353), as every user-keyed table does.
-- ============================================================================
CREATE TABLE IF NOT EXISTS "platform_safety_moderator_grants" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "user_id" uuid NOT NULL REFERENCES "users" ("id") ON DELETE CASCADE,
  "granted_by" uuid REFERENCES "users" ("id") ON DELETE SET NULL,
  "granted_at" timestamptz NOT NULL DEFAULT now(),
  "reason" text NOT NULL,
  "revoked_at" timestamptz,
  "revoked_by" uuid REFERENCES "users" ("id") ON DELETE SET NULL,
  CONSTRAINT "chk_platform_safety_moderator_grants_reason" CHECK (length(btrim("reason")) BETWEEN 1 AND 500),
  CONSTRAINT "chk_platform_safety_moderator_grants_not_self" CHECK ("granted_by" IS DISTINCT FROM "user_id"),
  CONSTRAINT "chk_platform_safety_moderator_grants_revoked_after" CHECK ("revoked_at" IS NULL OR "revoked_at" >= "granted_at")
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "uniq_platform_safety_moderator_grants_open"
  ON "platform_safety_moderator_grants" ("user_id") WHERE "revoked_at" IS NULL;
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_platform_safety_moderator_grants_history"
  ON "platform_safety_moderator_grants" ("user_id", "granted_at");
--> statement-breakpoint
-- An active PLATFORM_ADMIN. Runs as its owner so it sees the user whatever
-- the caller's tenant.
CREATE OR REPLACE FUNCTION public.aivo_active_platform_admin(p_user_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.users u
     WHERE u."id" = p_user_id AND u."role"::text = 'PLATFORM_ADMIN' AND u."deactivated_at" IS NULL
  )
$$;
--> statement-breakpoint
REVOKE ALL ON FUNCTION public.aivo_active_platform_admin(uuid) FROM PUBLIC;
--> statement-breakpoint
CREATE OR REPLACE FUNCTION public.aivo_safety_moderator_grant_guard()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    IF NEW."revoked_at" IS NOT NULL OR NEW."revoked_by" IS NOT NULL THEN
      RAISE EXCEPTION 'safety_moderator_grant_revoked_on_insert: a grant is written open, then revoked'
        USING ERRCODE = '23514';
    END IF;
    IF NEW."granted_by" IS NULL OR NOT public.aivo_active_platform_admin(NEW."granted_by") THEN
      RAISE EXCEPTION 'safety_moderator_grant_granter: an active PLATFORM_ADMIN grants it'
        USING ERRCODE = '42501';
    END IF;
    IF NOT public.aivo_active_platform_admin(NEW."user_id") THEN
      RAISE EXCEPTION 'safety_moderator_grant_grantee: only an active PLATFORM_ADMIN is granted moderation'
        USING ERRCODE = '23514';
    END IF;
    NEW."granted_at" := now();
    RETURN NEW;
  END IF;

  IF TG_OP = 'DELETE' THEN
    -- Only the cascade from deleting the grantee.
    IF EXISTS (SELECT 1 FROM public.users u WHERE u."id" = OLD."user_id") THEN
      RAISE EXCEPTION 'safety_moderator_grant_append_only: a grant is revoked, not deleted'
        USING ERRCODE = '23514';
    END IF;
    RETURN OLD;
  END IF;

  -- UPDATE: a revocation, once.
  IF OLD."revoked_at" IS NULL AND NEW."revoked_at" IS NOT NULL
     AND (to_jsonb(NEW) - 'revoked_at' - 'revoked_by') = (to_jsonb(OLD) - 'revoked_at' - 'revoked_by') THEN
    IF NEW."revoked_by" IS NULL OR NOT public.aivo_active_platform_admin(NEW."revoked_by") THEN
      RAISE EXCEPTION 'safety_moderator_grant_revoker: an active PLATFORM_ADMIN revokes it'
        USING ERRCODE = '42501';
    END IF;
    NEW."revoked_at" := greatest(now(), OLD."granted_at");
    RETURN NEW;
  END IF;
  -- Deleting the granting or revoking user clears that reference only.
  IF ((OLD."granted_by" IS NOT NULL AND NEW."granted_by" IS NULL)
      OR (OLD."revoked_by" IS NOT NULL AND NEW."revoked_by" IS NULL))
     AND (to_jsonb(NEW) - 'granted_by' - 'revoked_by') = (to_jsonb(OLD) - 'granted_by' - 'revoked_by')
     AND (NEW."granted_by" IS NULL OR NEW."granted_by" = OLD."granted_by")
     AND (NEW."revoked_by" IS NULL OR NEW."revoked_by" = OLD."revoked_by") THEN
    RETURN NEW;
  END IF;
  RAISE EXCEPTION 'safety_moderator_grant_append_only: a grant is not edited; revoke it and grant again'
    USING ERRCODE = '23514';
END $$;
--> statement-breakpoint
DROP TRIGGER IF EXISTS "platform_safety_moderator_grants_guard" ON "platform_safety_moderator_grants";
--> statement-breakpoint
CREATE TRIGGER "platform_safety_moderator_grants_guard"
  BEFORE INSERT OR UPDATE OR DELETE ON "platform_safety_moderator_grants"
  FOR EACH ROW EXECUTE FUNCTION public.aivo_safety_moderator_grant_guard();
--> statement-breakpoint
DROP TRIGGER IF EXISTS "aivo_privacy_erasure_fence" ON "platform_safety_moderator_grants";
--> statement-breakpoint
CREATE TRIGGER "aivo_privacy_erasure_fence"
  BEFORE INSERT OR UPDATE ON "platform_safety_moderator_grants"
  FOR EACH ROW EXECUTE FUNCTION public.aivo_check_privacy_fence();
--> statement-breakpoint
REVOKE ALL ON "platform_safety_moderator_grants" FROM PUBLIC;
--> statement-breakpoint
DO $$
DECLARE r text;
BEGIN
  FOREACH r IN ARRAY ARRAY['app_runtime', 'aivo_app'] LOOP
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = r) THEN
      EXECUTE format('REVOKE ALL ON public.platform_safety_moderator_grants FROM %I', r);
      EXECUTE format('GRANT SELECT, INSERT ON public.platform_safety_moderator_grants TO %I', r);
      EXECUTE format('GRANT UPDATE ("revoked_at", "revoked_by") ON public.platform_safety_moderator_grants TO %I', r);
    END IF;
  END LOOP;
END $$;
