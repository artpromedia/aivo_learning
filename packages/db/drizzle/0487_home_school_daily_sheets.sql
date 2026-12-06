-- DB-13 (DV11; audit TM7): a daily home-school communication sheet, so
-- school and home can tell each other about a learner's day, above all for
-- a learner who cannot tell it themselves.
--
-- One sheet per learner, date and side (`author_role` school or home); the
-- adults on that side edit the same sheet through the day. `entries` is a
-- JSON array whose items iep-svc defines. The database holds:
--   * the learner is in the row's tenant, and a new sheet names its author;
--   * learner, tenant, date, side, author and creation time are fixed;
--     an edit to `entries` must leave `updated_by` set (the service sets it
--     to the adult making the edit; the database cannot tell one adult's
--     edit from another's), and the database sets `updated_at`. When a user
--     row is deleted, its author and editor references become NULL (ON
--     DELETE SET NULL); that is the only change to `author_id` allowed.
--
-- The sheet is home-school communication about the learner, not a progress
-- record (trials go to learner_trial_records), so it goes with the learner
-- row (ON DELETE CASCADE). Tenant-scoped with FORCE ROW LEVEL SECURITY and
-- the privacy-erasure fence.
--
-- A notification that a sheet changed must not carry its entries: they can
-- hold the learner's words.
CREATE TABLE IF NOT EXISTS "home_school_daily_sheets" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "tenant_id" uuid NOT NULL REFERENCES "tenants"("id"),
  "learner_id" uuid NOT NULL REFERENCES "learners"("id") ON DELETE CASCADE,
  "sheet_date" date NOT NULL,
  "author_role" varchar(10) NOT NULL,
  "author_id" uuid REFERENCES "users"("id") ON DELETE SET NULL,
  "updated_by" uuid REFERENCES "users"("id") ON DELETE SET NULL,
  "entries" jsonb NOT NULL DEFAULT '[]'::jsonb,
  "created_at" timestamptz NOT NULL DEFAULT now(),
  "updated_at" timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT "chk_home_school_daily_sheets_author_role" CHECK ("author_role" IN ('school', 'home')),
  CONSTRAINT "chk_home_school_daily_sheets_entries" CHECK (COALESCE(jsonb_typeof("entries") = 'array', false))
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "home_school_daily_sheets_day_uidx"
  ON "home_school_daily_sheets" ("learner_id", "sheet_date", "author_role");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "home_school_daily_sheets_tenant_learner_idx"
  ON "home_school_daily_sheets" ("tenant_id", "learner_id", "sheet_date");
--> statement-breakpoint
CREATE OR REPLACE FUNCTION public.aivo_home_school_daily_sheet_guard()
RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    IF NOT EXISTS (
      SELECT 1 FROM public.learners l WHERE l."id" = NEW."learner_id" AND l."tenant_id" = NEW."tenant_id"
    ) THEN
      RAISE EXCEPTION 'home_school_daily_sheet_scope: the learner is not in this tenant'
        USING ERRCODE = '23503';
    END IF;
    IF NEW."author_id" IS NULL THEN
      RAISE EXCEPTION 'home_school_daily_sheet_author: a new sheet names its author'
        USING ERRCODE = '23502';
    END IF;
    RETURN NEW;
  END IF;
  IF NEW."id" IS DISTINCT FROM OLD."id"
     OR NEW."tenant_id" IS DISTINCT FROM OLD."tenant_id"
     OR NEW."learner_id" IS DISTINCT FROM OLD."learner_id"
     OR NEW."sheet_date" IS DISTINCT FROM OLD."sheet_date"
     OR NEW."author_role" IS DISTINCT FROM OLD."author_role"
     OR NEW."created_at" IS DISTINCT FROM OLD."created_at"
     OR (NEW."author_id" IS DISTINCT FROM OLD."author_id" AND NEW."author_id" IS NOT NULL) THEN
    RAISE EXCEPTION 'home_school_daily_sheet_fixed: learner, date, side, author and creation time are fixed'
      USING ERRCODE = '23514';
  END IF;
  -- A user deletion clears author_id or updated_by (ON DELETE SET NULL) and
  -- changes nothing else; that is not an edit.
  IF NEW."entries" IS DISTINCT FROM OLD."entries" THEN
    IF NEW."updated_by" IS NULL THEN
      RAISE EXCEPTION 'home_school_daily_sheet_editor: an edit names who made it (updated_by)'
        USING ERRCODE = '23502';
    END IF;
    NEW."updated_at" := now();
  END IF;
  RETURN NEW;
END $$;
--> statement-breakpoint
DROP TRIGGER IF EXISTS "home_school_daily_sheets_guard" ON "home_school_daily_sheets";
--> statement-breakpoint
CREATE TRIGGER "home_school_daily_sheets_guard"
  BEFORE INSERT OR UPDATE ON "home_school_daily_sheets"
  FOR EACH ROW EXECUTE FUNCTION public.aivo_home_school_daily_sheet_guard();
--> statement-breakpoint
ALTER TABLE "home_school_daily_sheets" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "home_school_daily_sheets" FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
DROP POLICY IF EXISTS "home_school_daily_sheets_tenant" ON "home_school_daily_sheets";
--> statement-breakpoint
CREATE POLICY "home_school_daily_sheets_tenant" ON "home_school_daily_sheets"
  USING ("tenant_id" = nullif(current_setting('app.tenant_id', true), '')::uuid)
  WITH CHECK ("tenant_id" = nullif(current_setting('app.tenant_id', true), '')::uuid);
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
     WHERE n.nspname = 'public' AND r.relname = 'home_school_daily_sheets' AND g.tgname = 'aivo_privacy_erasure_fence'
  ) THEN
    CREATE TRIGGER aivo_privacy_erasure_fence BEFORE INSERT OR UPDATE ON public.home_school_daily_sheets
      FOR EACH ROW EXECUTE FUNCTION public.aivo_check_privacy_fence();
  END IF;
END $$;
