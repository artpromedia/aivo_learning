-- ============================================================================
-- DOWN migration for journaled migration 0468_district_staff_roles
-- Reverses: drizzle/0468_district_staff_roles.sql
-- Apply via: pnpm --filter @aivo/db run db:migrate:down  (never psql by hand in prod)
-- ============================================================================

-- Rebuild enum "user_role" without value(s) 'COUNSELOR', 'PARAPROFESSIONAL', 'CASE_MANAGER'
-- (PostgreSQL cannot DROP an enum value in place). Fails closed if any row
-- still uses a removed value.
DO $enum_rebuild$
DECLARE
  rec record;
  cnt bigint;
  def_expr text;
  saved_views jsonb := '[]'::jsonb;
  v jsonb;
  opts_clause text;
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_type t JOIN pg_enum e ON e.enumtypid = t.oid
    WHERE t.typname = 'user_role' AND e.enumlabel IN ('COUNSELOR', 'PARAPROFESSIONAL', 'CASE_MANAGER')
  ) THEN
    RETURN; -- value(s) not present; nothing to do
  END IF;
  FOR rec IN
    SELECT n.nspname AS sch, c.relname AS tbl, a.attname AS col
    FROM pg_attribute a
    JOIN pg_class c ON c.oid = a.attrelid AND c.relkind IN ('r','p')
    JOIN pg_namespace n ON n.oid = c.relnamespace
    JOIN pg_type t ON t.oid = a.atttypid
    WHERE t.typname = 'user_role' AND a.attnum > 0 AND NOT a.attisdropped
  LOOP
    EXECUTE format('SELECT count(*) FROM %I.%I WHERE %I::text IN (''COUNSELOR'', ''PARAPROFESSIONAL'', ''CASE_MANAGER'')',
                   rec.sch, rec.tbl, rec.col) INTO cnt;
    IF cnt > 0 THEN
      RAISE EXCEPTION 'cannot roll back enum user_role: % row(s) in %.% still use removed value(s) COUNSELOR/PARAPROFESSIONAL/CASE_MANAGER', cnt, rec.tbl, rec.col;
    END IF;
  END LOOP;

  -- Save and drop views that reference columns of type user_role (e.g. prelearner_school_team_current)
  -- because PostgreSQL forbids ALTER COLUMN TYPE on a column referenced by a view.
  FOR rec IN
    SELECT DISTINCT n.nspname AS sch, vcls.relname AS vname,
           pg_get_viewdef(vcls.oid, true) AS vdef,
           vcls.reloptions AS vopts
    FROM pg_depend d
    JOIN pg_rewrite r ON r.oid = d.objid
    JOIN pg_class vcls ON vcls.oid = r.ev_class AND vcls.relkind = 'v'
    JOIN pg_namespace n ON n.oid = vcls.relnamespace
    JOIN pg_attribute a ON a.attrelid = d.refobjid AND a.attnum = d.refobjsubid
    JOIN pg_type t ON t.oid = a.atttypid
    WHERE t.typname = 'user_role'
  LOOP
    saved_views := saved_views || jsonb_build_array(jsonb_build_object(
      'sch', rec.sch,
      'vname', rec.vname,
      'vdef', rec.vdef,
      'vopts', COALESCE(array_to_string(rec.vopts, ', '), '')
    ));
    EXECUTE format('DROP VIEW %I.%I', rec.sch, rec.vname);
  END LOOP;

  ALTER TYPE "user_role" RENAME TO "user_role__down_old";
  CREATE TYPE "user_role" AS ENUM ('PARENT', 'LEARNER', 'TEACHER', 'CAREGIVER', 'THERAPIST', 'PLATFORM_ADMIN', 'DISTRICT_ADMIN', 'SALES', 'MARKETING', 'CUSTOMER_CARE', 'SUPPORT', 'FINANCE', 'DEVOPS', 'SPED_LEAD', 'SCHOOL_ADMIN', 'ENGINEERING', 'NONPROFIT_ADMIN', 'FOUNDATION_ADMIN', 'SECURITY', 'COMMUNITY_FACILITATOR');
  FOR rec IN
    SELECT n.nspname AS sch, c.relname AS tbl, a.attname AS col,
           pg_get_expr(d.adbin, d.adrelid) AS defexpr
    FROM pg_attribute a
    JOIN pg_class c ON c.oid = a.attrelid AND c.relkind IN ('r','p')
    JOIN pg_namespace n ON n.oid = c.relnamespace
    JOIN pg_type t ON t.oid = a.atttypid
    LEFT JOIN pg_attrdef d ON d.adrelid = a.attrelid AND d.adnum = a.attnum
    WHERE t.typname = 'user_role__down_old' AND a.attnum > 0 AND NOT a.attisdropped
  LOOP
    IF rec.defexpr IS NOT NULL THEN
      EXECUTE format('ALTER TABLE %I.%I ALTER COLUMN %I DROP DEFAULT', rec.sch, rec.tbl, rec.col);
    END IF;
    EXECUTE format('ALTER TABLE %I.%I ALTER COLUMN %I TYPE %I USING %I::text::%I',
                   rec.sch, rec.tbl, rec.col, 'user_role', rec.col, 'user_role');
    IF rec.defexpr IS NOT NULL THEN
      def_expr := replace(rec.defexpr, 'user_role__down_old', 'user_role');
      EXECUTE format('ALTER TABLE %I.%I ALTER COLUMN %I SET DEFAULT %s', rec.sch, rec.tbl, rec.col, def_expr);
    END IF;
  END LOOP;
  DROP TYPE "user_role__down_old";

  -- Restore saved views with their exact original reloptions (e.g. security_invoker = true).
  FOR v IN SELECT * FROM jsonb_array_elements(saved_views)
  LOOP
    opts_clause := CASE WHEN (v->>'vopts') <> '' THEN ' WITH (' || (v->>'vopts') || ')' ELSE '' END;
    EXECUTE format('CREATE VIEW %I.%I%s AS %s', v->>'sch', v->>'vname', opts_clause, v->>'vdef');
  END LOOP;
END
$enum_rebuild$;
