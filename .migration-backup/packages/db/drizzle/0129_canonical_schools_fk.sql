-- Canonical schools FK enforcement for learners.school_id and users.school_id.
--
-- Both columns referenced schools(id) by convention only — there was no FK, so
-- dangling references could exist. Adding a constraint over orphaned data would
-- fail, which is why this was deferred to a DBA-supervised window. This
-- migration is safe and idempotent:
--   1. NULL out any school_id that does not point at a real school. The
--      reference is already broken; SET NULL is the only valid resolution and
--      loses no usable data.
--   2. ADD the FK as NOT VALID — this is fast: it takes a brief lock and does
--      NOT scan the whole table. From this point every INSERT/UPDATE is checked,
--      so no new orphans can be created.
-- ON DELETE SET NULL: deleting a school nulls the reference rather than deleting
-- learners/users.
--
-- DBA follow-up (run once, in a low-traffic window — NOT in this migration so
-- the auto-migrator never holds a long lock):
--   ALTER TABLE "learners" VALIDATE CONSTRAINT "learners_school_id_schools_id_fk";
--   ALTER TABLE "users"    VALIDATE CONSTRAINT "users_school_id_schools_id_fk";
-- VALIDATE scans existing rows under a SHARE UPDATE EXCLUSIVE lock that does NOT
-- block concurrent reads/writes. Because step 1 already removed every orphan, it
-- will succeed. Until it runs the constraint still enforces all new writes; it
-- is simply marked "not validated" for existing rows.

-- learners.school_id ---------------------------------------------------------
UPDATE "learners" SET "school_id" = NULL
 WHERE "school_id" IS NOT NULL
   AND NOT EXISTS (SELECT 1 FROM "schools" s WHERE s.id = "learners"."school_id");
--> statement-breakpoint
DO $$ BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'learners_school_id_schools_id_fk'
  ) THEN
    ALTER TABLE "learners"
      ADD CONSTRAINT "learners_school_id_schools_id_fk"
      FOREIGN KEY ("school_id") REFERENCES "schools"("id")
      ON DELETE SET NULL ON UPDATE NO ACTION NOT VALID;
  END IF;
END $$;
--> statement-breakpoint
-- users.school_id ------------------------------------------------------------
UPDATE "users" SET "school_id" = NULL
 WHERE "school_id" IS NOT NULL
   AND NOT EXISTS (SELECT 1 FROM "schools" s WHERE s.id = "users"."school_id");
--> statement-breakpoint
DO $$ BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'users_school_id_schools_id_fk'
  ) THEN
    ALTER TABLE "users"
      ADD CONSTRAINT "users_school_id_schools_id_fk"
      FOREIGN KEY ("school_id") REFERENCES "schools"("id")
      ON DELETE SET NULL ON UPDATE NO ACTION NOT VALID;
  END IF;
END $$;
