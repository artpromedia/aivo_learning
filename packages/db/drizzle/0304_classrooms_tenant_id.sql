-- Staging's classrooms table predates the repository schema (legacy db1
-- shape): it already carries tenant_id uuid NOT NULL with no default, so every
-- classroom insert that omitted it failed with SQLSTATE 23502. The repository
-- schema adopts tenant_id, derived from the classroom's school, and a
-- composite foreign key keeps it equal to that school's tenant. There is no
-- default tenant: any row that cannot be reconciled stops the migration.

ALTER TABLE "classrooms" ADD COLUMN IF NOT EXISTS "tenant_id" uuid;

UPDATE "classrooms" AS c
   SET "tenant_id" = s."tenant_id"
  FROM "schools" AS s
 WHERE s."id" = c."school_id"
   AND c."tenant_id" IS NULL;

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

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
     WHERE conrelid = 'public.schools'::regclass
       AND conname = 'schools_id_tenant_id_unique'
  ) THEN
    ALTER TABLE "schools"
      ADD CONSTRAINT "schools_id_tenant_id_unique" UNIQUE ("id", "tenant_id");
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
     WHERE conrelid = 'public.classrooms'::regclass
       AND conname = 'classrooms_school_tenant_fk'
  ) THEN
    ALTER TABLE "classrooms"
      ADD CONSTRAINT "classrooms_school_tenant_fk"
      FOREIGN KEY ("school_id", "tenant_id")
      REFERENCES "schools" ("id", "tenant_id");
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS "idx_classrooms_tenant" ON "classrooms" ("tenant_id");
