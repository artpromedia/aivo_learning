-- Completes 0304 on databases where classrooms.tenant_id predated it (legacy
-- db1 staging). There the journal backfill classifies 0304 as partially
-- applied and heals it by executing only the statements whose objects are
-- missing (the constraints and the index), skipping 0304's data statements:
-- the reconciliation check and the NOT NULL changes. This file holds exactly
-- those statements and has no probeable objects, so the migrator runs it.
-- Idempotent; a no-op wherever 0304 ran in full.

DO $$
DECLARE
  null_school bigint;
  unresolved bigint;
  mismatched bigint;
BEGIN
  SELECT count(*) INTO null_school FROM "classrooms" WHERE "school_id" IS NULL;
  SELECT count(*) INTO unresolved FROM "classrooms" WHERE "tenant_id" IS NULL;
  SELECT count(*) INTO mismatched
    FROM "classrooms" AS c
    JOIN "schools" AS s ON s."id" = c."school_id"
   WHERE c."tenant_id" <> s."tenant_id";
  IF null_school > 0 OR unresolved > 0 OR mismatched > 0 THEN
    RAISE EXCEPTION 'classrooms tenant reconciliation required: null_school_id=%, unresolved_tenant_id=%, tenant_differs_from_school=%',
      null_school, unresolved, mismatched;
  END IF;
END $$;

ALTER TABLE "classrooms" ALTER COLUMN "school_id" SET NOT NULL;
ALTER TABLE "classrooms" ALTER COLUMN "tenant_id" SET NOT NULL;
