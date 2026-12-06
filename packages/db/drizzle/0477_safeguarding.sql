-- DB-08 (CC9; audit SF2, SF4; decision D14): who a school names to receive
-- safeguarding alerts, and the restricted store for what a child disclosed.
--
-- 1. learner_adult_alert_recipients.role gains `counselor` (AdultAlert
--    contract 1.8.0): D14 sends suicide and self-harm in a school context to
--    the school's designated reporter AND counselor, and 0476 had no role for
--    the counselor.
--
-- 2. school_safeguarding_contacts: a school admin names the school's
--    designated reporter, counselor and school nurse. Until this table, no
--    safeguarding contact existed anywhere in the schema (SF2), so school
--    staff with a legal duty to report were never told. A named contact is
--    revoked, not deleted, so the record of who held the duty, and who named
--    them, stays while the adult's account exists (the row goes with the
--    account or the school).
--
-- 3. safety_disclosure_excerpts: the child's words around a safety flag,
--    stored once, for the designated reporter (or, for a family-only learner,
--    AIVO's safety moderator) to read inside AIVO. Notification bodies never
--    carry them (D14). The runtime roles may write an excerpt and list its
--    metadata, but cannot SELECT the `excerpt` column: the only way to read
--    the text is aivo_read_safety_disclosure_excerpt(), which writes a row to
--    safety_disclosure_excerpt_reads first. Every access is logged, by the
--    database, not by convention.
--
-- Every table is tenant-scoped with FORCE ROW LEVEL SECURITY and the
-- privacy-erasure fence. Excerpts and their read log are retained with their
-- alert: retention for safety records is counsel's decision (D14).
ALTER TABLE "learner_adult_alert_recipients" DROP CONSTRAINT IF EXISTS "chk_learner_adult_alert_recipients_role";
--> statement-breakpoint
ALTER TABLE "learner_adult_alert_recipients" ADD CONSTRAINT "chk_learner_adult_alert_recipients_role" CHECK ("role" IN (
  'supervising_teacher', 'case_manager', 'parent', 'co_learning_adult',
  'school_contact', 'designated_reporter', 'counselor', 'school_nurse', 'safety_moderator'
));
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "school_safeguarding_contacts" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "tenant_id" uuid NOT NULL REFERENCES "tenants"("id"),
  "school_id" uuid NOT NULL,
  "user_id" uuid NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
  "role" varchar(32) NOT NULL,
  "named_by" uuid NOT NULL,
  "named_at" timestamptz NOT NULL DEFAULT now(),
  "revoked_by" uuid,
  "revoked_at" timestamptz,
  CONSTRAINT "school_safeguarding_contacts_school_fk"
    FOREIGN KEY ("school_id", "tenant_id") REFERENCES "schools" ("id", "tenant_id") ON DELETE CASCADE,
  CONSTRAINT "chk_school_safeguarding_contacts_role" CHECK ("role" IN ('designated_reporter', 'counselor', 'school_nurse')),
  CONSTRAINT "chk_school_safeguarding_contacts_revocation" CHECK (("revoked_at" IS NULL) = ("revoked_by" IS NULL)),
  CONSTRAINT "chk_school_safeguarding_contacts_revoked_after" CHECK ("revoked_at" IS NULL OR "revoked_at" >= "named_at")
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "school_safeguarding_contacts_active_uidx"
  ON "school_safeguarding_contacts" ("school_id", "role", "user_id") WHERE "revoked_at" IS NULL;
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "school_safeguarding_contacts_school_idx"
  ON "school_safeguarding_contacts" ("tenant_id", "school_id", "role");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "school_safeguarding_contacts_user_idx"
  ON "school_safeguarding_contacts" ("tenant_id", "user_id");
--> statement-breakpoint
-- A named contact is an account in the school's own tenant. SECURITY DEFINER
-- so the check reads users.tenant_id whatever the caller's users policy shows.
CREATE OR REPLACE FUNCTION public.aivo_safeguarding_contact_guard()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog AS $$
BEGIN
  IF TG_OP = 'UPDATE' AND (
       NEW."tenant_id" IS DISTINCT FROM OLD."tenant_id"
    OR NEW."school_id" IS DISTINCT FROM OLD."school_id"
    OR NEW."user_id" IS DISTINCT FROM OLD."user_id"
    OR NEW."role" IS DISTINCT FROM OLD."role"
    OR NEW."named_by" IS DISTINCT FROM OLD."named_by"
    OR NEW."named_at" IS DISTINCT FROM OLD."named_at"
    OR OLD."revoked_at" IS NOT NULL
  ) THEN
    RAISE EXCEPTION 'safeguarding_contact_immutable: a named contact is only revoked; name a new one instead'
      USING ERRCODE = '23514';
  END IF;
  IF TG_OP = 'INSERT' AND NOT EXISTS (
    SELECT 1 FROM public.users u WHERE u."id" = NEW."user_id" AND u."tenant_id" = NEW."tenant_id"
  ) THEN
    RAISE EXCEPTION 'safeguarding_contact_other_tenant: the named adult is not an account in this tenant'
      USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END $$;
--> statement-breakpoint
DROP TRIGGER IF EXISTS "school_safeguarding_contacts_guard" ON "school_safeguarding_contacts";
--> statement-breakpoint
CREATE TRIGGER "school_safeguarding_contacts_guard"
  BEFORE INSERT OR UPDATE ON "school_safeguarding_contacts"
  FOR EACH ROW EXECUTE FUNCTION public.aivo_safeguarding_contact_guard();
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "safety_disclosure_excerpts" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "tenant_id" uuid NOT NULL,
  "learner_id" uuid NOT NULL,
  "alert_id" uuid NOT NULL,
  "safety_category" varchar(24) NOT NULL,
  "excerpt" text NOT NULL,
  "source_surface" varchar(40) NOT NULL,
  "captured_at" timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT "safety_disclosure_excerpts_alert_fk"
    FOREIGN KEY ("alert_id", "tenant_id", "learner_id")
    REFERENCES "learner_adult_alerts" ("id", "tenant_id", "learner_id") ON DELETE CASCADE,
  CONSTRAINT "chk_safety_disclosure_excerpts_category" CHECK (
    "safety_category" IN ('suicide', 'self_harm', 'abuse_disclosure', 'distress')
  ),
  CONSTRAINT "chk_safety_disclosure_excerpts_excerpt" CHECK (
    length(btrim("excerpt")) > 0 AND char_length("excerpt") <= 2000
  ),
  CONSTRAINT "chk_safety_disclosure_excerpts_source_surface" CHECK (length(btrim("source_surface")) > 0)
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "safety_disclosure_excerpts_scope_uidx"
  ON "safety_disclosure_excerpts" ("id", "tenant_id", "learner_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "safety_disclosure_excerpts_alert_idx"
  ON "safety_disclosure_excerpts" ("tenant_id", "alert_id");
--> statement-breakpoint
-- An excerpt belongs to a safety_concern alert of the same category, and is
-- never edited.
CREATE OR REPLACE FUNCTION public.aivo_disclosure_excerpt_guard()
RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'UPDATE' THEN
    RAISE EXCEPTION 'safety_disclosure_excerpt_immutable: an excerpt is not edited'
      USING ERRCODE = '23514';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM public.learner_adult_alerts a
     WHERE a."id" = NEW."alert_id" AND a."reason" = 'safety_concern'
       AND a."safety_category" = NEW."safety_category"
  ) THEN
    RAISE EXCEPTION 'safety_disclosure_excerpt_alert_mismatch: an excerpt belongs to a safety_concern alert of the same category'
      USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END $$;
--> statement-breakpoint
DROP TRIGGER IF EXISTS "safety_disclosure_excerpts_guard" ON "safety_disclosure_excerpts";
--> statement-breakpoint
CREATE TRIGGER "safety_disclosure_excerpts_guard"
  BEFORE INSERT OR UPDATE ON "safety_disclosure_excerpts"
  FOR EACH ROW EXECUTE FUNCTION public.aivo_disclosure_excerpt_guard();
--> statement-breakpoint
-- The read log. reader_user_id has no foreign key on purpose: the record of
-- who read a child's disclosure outlives the reader's account.
CREATE TABLE IF NOT EXISTS "safety_disclosure_excerpt_reads" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "tenant_id" uuid NOT NULL,
  "learner_id" uuid NOT NULL,
  "excerpt_id" uuid NOT NULL,
  "reader_user_id" uuid NOT NULL,
  "reader_role" varchar(32) NOT NULL,
  "read_at" timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT "safety_disclosure_excerpt_reads_excerpt_fk"
    FOREIGN KEY ("excerpt_id", "tenant_id", "learner_id")
    REFERENCES "safety_disclosure_excerpts" ("id", "tenant_id", "learner_id") ON DELETE CASCADE,
  CONSTRAINT "chk_safety_disclosure_excerpt_reads_role" CHECK ("reader_role" IN ('designated_reporter', 'safety_moderator'))
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "safety_disclosure_excerpt_reads_excerpt_idx"
  ON "safety_disclosure_excerpt_reads" ("tenant_id", "excerpt_id", "read_at");
--> statement-breakpoint
CREATE OR REPLACE FUNCTION public.aivo_disclosure_read_immutable()
RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'safety_disclosure_read_immutable: the read log is append-only'
    USING ERRCODE = '23514';
END $$;
--> statement-breakpoint
DROP TRIGGER IF EXISTS "safety_disclosure_excerpt_reads_immutable" ON "safety_disclosure_excerpt_reads";
--> statement-breakpoint
CREATE TRIGGER "safety_disclosure_excerpt_reads_immutable"
  BEFORE UPDATE ON "safety_disclosure_excerpt_reads"
  FOR EACH ROW EXECUTE FUNCTION public.aivo_disclosure_read_immutable();
--> statement-breakpoint
-- The only read path for an excerpt's text. It needs the tenant context
-- (app.tenant_id) of the excerpt, and a designated reporter must be named,
-- and not revoked, in that tenant. Whether this reader may read this
-- learner's excerpt (their school, or the moderator queue) is the calling
-- service's decision; the database guarantees the read is logged first.
CREATE OR REPLACE FUNCTION public.aivo_read_safety_disclosure_excerpt(
  p_excerpt_id uuid,
  p_reader_user_id uuid,
  p_reader_role text
) RETURNS text
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = pg_catalog AS $$
DECLARE
  ctx uuid := nullif(current_setting('app.tenant_id', true), '')::uuid;
  row_excerpt public.safety_disclosure_excerpts%ROWTYPE;
BEGIN
  IF ctx IS NULL THEN
    RAISE EXCEPTION 'safety_disclosure_read_no_tenant: set app.tenant_id to the excerpt''s tenant'
      USING ERRCODE = '42501';
  END IF;
  IF p_reader_user_id IS NULL OR p_reader_role IS NULL
     OR p_reader_role NOT IN ('designated_reporter', 'safety_moderator') THEN
    RAISE EXCEPTION 'safety_disclosure_read_reader: a reader id and a reader role of designated_reporter or safety_moderator are required'
      USING ERRCODE = '22023';
  END IF;
  SELECT * INTO row_excerpt FROM public.safety_disclosure_excerpts e
   WHERE e."id" = p_excerpt_id AND e."tenant_id" = ctx;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'safety_disclosure_read_not_found' USING ERRCODE = 'P0002';
  END IF;
  IF p_reader_role = 'designated_reporter' AND NOT EXISTS (
    SELECT 1 FROM public.school_safeguarding_contacts c
     WHERE c."tenant_id" = ctx AND c."user_id" = p_reader_user_id
       AND c."role" = 'designated_reporter' AND c."revoked_at" IS NULL
  ) THEN
    RAISE EXCEPTION 'safety_disclosure_read_not_designated: the reader is not a named designated reporter in this tenant'
      USING ERRCODE = '42501';
  END IF;
  INSERT INTO public.safety_disclosure_excerpt_reads
    ("tenant_id", "learner_id", "excerpt_id", "reader_user_id", "reader_role")
  VALUES (row_excerpt."tenant_id", row_excerpt."learner_id", row_excerpt."id", p_reader_user_id, p_reader_role);
  RETURN row_excerpt."excerpt";
END $$;
--> statement-breakpoint
ALTER TABLE "school_safeguarding_contacts" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "school_safeguarding_contacts" FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
DROP POLICY IF EXISTS "school_safeguarding_contacts_tenant" ON "school_safeguarding_contacts";
--> statement-breakpoint
CREATE POLICY "school_safeguarding_contacts_tenant" ON "school_safeguarding_contacts"
  USING ("tenant_id" = nullif(current_setting('app.tenant_id', true), '')::uuid)
  WITH CHECK ("tenant_id" = nullif(current_setting('app.tenant_id', true), '')::uuid);
--> statement-breakpoint
ALTER TABLE "safety_disclosure_excerpts" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "safety_disclosure_excerpts" FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
DROP POLICY IF EXISTS "safety_disclosure_excerpts_tenant" ON "safety_disclosure_excerpts";
--> statement-breakpoint
CREATE POLICY "safety_disclosure_excerpts_tenant" ON "safety_disclosure_excerpts"
  USING ("tenant_id" = nullif(current_setting('app.tenant_id', true), '')::uuid)
  WITH CHECK ("tenant_id" = nullif(current_setting('app.tenant_id', true), '')::uuid);
--> statement-breakpoint
ALTER TABLE "safety_disclosure_excerpt_reads" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "safety_disclosure_excerpt_reads" FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
DROP POLICY IF EXISTS "safety_disclosure_excerpt_reads_tenant" ON "safety_disclosure_excerpt_reads";
--> statement-breakpoint
CREATE POLICY "safety_disclosure_excerpt_reads_tenant" ON "safety_disclosure_excerpt_reads"
  USING ("tenant_id" = nullif(current_setting('app.tenant_id', true), '')::uuid)
  WITH CHECK ("tenant_id" = nullif(current_setting('app.tenant_id', true), '')::uuid);
--> statement-breakpoint
-- Privileges. 0050 and 0106 give the runtime roles SELECT, INSERT, UPDATE
-- and DELETE on every new table by default; these two tables take that back.
-- Excerpts: INSERT, and SELECT on every column except `excerpt`, so a writer
-- can use RETURNING "id" and a screen can list that an excerpt exists. The
-- read log: SELECT only; the read function writes it. Neither role may
-- update or delete either table.
REVOKE ALL ON "safety_disclosure_excerpts" FROM PUBLIC;
--> statement-breakpoint
REVOKE ALL ON "safety_disclosure_excerpt_reads" FROM PUBLIC;
--> statement-breakpoint
REVOKE ALL ON FUNCTION public.aivo_read_safety_disclosure_excerpt(uuid, uuid, text) FROM PUBLIC;
--> statement-breakpoint
DO $$
DECLARE r text;
BEGIN
  FOREACH r IN ARRAY ARRAY['app_runtime', 'aivo_app'] LOOP
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = r) THEN
      EXECUTE format('REVOKE ALL ON public.safety_disclosure_excerpts FROM %I', r);
      EXECUTE format('GRANT INSERT ON public.safety_disclosure_excerpts TO %I', r);
      EXECUTE format(
        'GRANT SELECT ("id", "tenant_id", "learner_id", "alert_id", "safety_category", "source_surface", "captured_at") ON public.safety_disclosure_excerpts TO %I',
        r
      );
      EXECUTE format('REVOKE ALL ON public.safety_disclosure_excerpt_reads FROM %I', r);
      EXECUTE format('GRANT SELECT ON public.safety_disclosure_excerpt_reads TO %I', r);
      EXECUTE format('GRANT EXECUTE ON FUNCTION public.aivo_read_safety_disclosure_excerpt(uuid, uuid, text) TO %I', r);
    END IF;
  END LOOP;
END $$;
--> statement-breakpoint
-- Privacy-erasure fence, matching every other subject-keyed table.
DO $$
DECLARE t text;
BEGIN
  IF EXISTS (
    SELECT 1 FROM pg_proc p JOIN pg_namespace pn ON pn.oid = p.pronamespace
     WHERE pn.nspname = 'public' AND p.proname = 'aivo_check_privacy_fence'
  ) THEN
    FOREACH t IN ARRAY ARRAY['school_safeguarding_contacts', 'safety_disclosure_excerpts', 'safety_disclosure_excerpt_reads'] LOOP
      IF NOT EXISTS (
        SELECT 1 FROM pg_trigger g
          JOIN pg_class r ON r.oid = g.tgrelid
          JOIN pg_namespace n ON n.oid = r.relnamespace
         WHERE n.nspname = 'public' AND r.relname = t AND g.tgname = 'aivo_privacy_erasure_fence'
      ) THEN
        EXECUTE format(
          'CREATE TRIGGER aivo_privacy_erasure_fence BEFORE INSERT OR UPDATE ON public.%I FOR EACH ROW EXECUTE FUNCTION public.aivo_check_privacy_fence()',
          t
        );
      END IF;
    END LOOP;
  END IF;
END $$;
