-- Team seats: unique among live seats only (teachers and caregivers).
--
-- What failed. On staging, 2026-11-16 03:42:32 UTC, a parent removed a teacher
-- on the Team page and invited the same address again:
-- POST /api/learners/:learnerId/team/teachers/invite answered 500 with
--   duplicate key value violates unique constraint "learner_teachers_pending_email_uq"
-- Remove keeps the seat as a REVOKED row (history, provenance). The staging
-- and production tables carry four unique indexes that no migration in this
-- repository creates, and they count every row, removed ones included:
--   learner_teachers_pending_email_uq    UNIQUE (learner_id, lower(teacher_email))   WHERE teacher_user_id IS NULL
--   learner_teachers_compound_idx        UNIQUE (learner_id, teacher_user_id)
--   learner_caregivers_pending_email_uq  UNIQUE (learner_id, lower(caregiver_email)) WHERE caregiver_user_id IS NULL
--   learner_caregivers_compound_idx      UNIQUE (learner_id, caregiver_user_id)
-- So a removed, declined, cancelled or expired invitation blocks a new one to
-- the same address, and a removed seat that had been accepted blocks the same
-- account from being seated again (auto-accept insert, or the accept that
-- writes the account onto the new invitation). A database built from the
-- migrations has none of the four, which is why no test saw it.
--
-- What this does. It replaces the four with indexes that count live seats
-- only: status PENDING, ACCEPTED, ACTIVE or SUSPENDED, the list migration 0135
-- uses for learner_parents and family-svc uses for "already invited". Keys are
-- unchanged. After it a migration-built database and the real ones agree:
--   learner_teachers_live_pending_email_uq    UNIQUE (learner_id, lower(teacher_email))   WHERE teacher_user_id IS NULL AND live
--   learner_teachers_live_account_uq          UNIQUE (learner_id, teacher_user_id)        WHERE teacher_user_id IS NOT NULL AND live
--   learner_caregivers_live_pending_email_uq  UNIQUE (learner_id, lower(caregiver_email)) WHERE caregiver_user_id IS NULL AND live
--   learner_caregivers_live_account_uq        UNIQUE (learner_id, caregiver_user_id)      WHERE caregiver_user_id IS NOT NULL AND live
--   idx_learner_teachers_learner, idx_learner_caregivers_learner  (learner_id)
--
-- Status is compared as text, case sensitive, exactly as the code writes it.
-- A row whose status is NULL (the real tables allow it; migration-built ones
-- do not) is not a live seat: no read in the code treats it as one, so it is
-- outside both indexes, neither blocking nor blocked.
--
-- The predicate is written the way pg_get_indexdef prints it, with every cast
-- explicit, so the parser adds no coercion of its own and the definition
-- reads the same on every database whose status column is varchar (0135's
-- IN-list renders differently on staging and production).
--
-- Not touched. The real tables also carry learner_teachers_learner_id_idx and
-- learner_caregivers_learner_id_idx, plain learner_id indexes that duplicate
-- the idx_* pair; they stay where they are and are not created elsewhere.
-- learner_therapists gets no unique index: the real table has none, so its
-- rows may repeat and that needs its own decision.
--
-- Rows. No row is deleted or rewritten. On the real databases the old indexes
-- are stricter than the new ones, so the new ones always build. A database
-- without the old indexes may hold two live seats for one address or account;
-- the check below then stops the migration with the table and the counts (no
-- address is printed) and changes nothing.
--
-- Locks. The first statement locks both tables ACCESS EXCLUSIVE (DROP INDEX
-- needs that on the real databases; taking it first, on every database, means
-- no lock is upgraded later and the duplicate check cannot race an insert).
-- Reads and writes of the two tables wait from then until the migrator's
-- transaction commits. Every later statement runs under that lock: the drops
-- are catalog changes, the check is four grouped scans, and each of the six
-- index builds is one scan and sort of a table with one row per team seat
-- (milliseconds for thousands of rows). 0414 is the last entry, so nothing
-- else runs while the lock is held.
--
-- Journal backfill tool (packages/db/scripts/backfill-drizzle-journal.mjs).
-- The real databases already hold idx_learner_teachers_learner and
-- idx_learner_caregivers_learner. A bare CREATE INDEX IF NOT EXISTS for them
-- would be read as evidence that part of this file had run: the entry would
-- be classified "mixed", the drift gate would refuse action=migrate, and the
-- heal would create the new indexes while skipping the DROP INDEX statements,
-- leaving the failure in place with 0414 recorded as applied. Each plain index
-- is therefore dropped and created again in this file, which the tool treats
-- as a replacement that must run. Keep the two statements together.
LOCK TABLE "learner_teachers", "learner_caregivers" IN ACCESS EXCLUSIVE MODE;
--> statement-breakpoint
-- The compound indexes were read from pg_indexes, which does not say whether
-- a UNIQUE constraint owns them. Both spellings are removed.
ALTER TABLE "learner_teachers" DROP CONSTRAINT IF EXISTS "learner_teachers_compound_idx";
--> statement-breakpoint
ALTER TABLE "learner_caregivers" DROP CONSTRAINT IF EXISTS "learner_caregivers_compound_idx";
--> statement-breakpoint
DROP INDEX IF EXISTS "learner_teachers_pending_email_uq";
--> statement-breakpoint
DROP INDEX IF EXISTS "learner_teachers_compound_idx";
--> statement-breakpoint
DROP INDEX IF EXISTS "learner_caregivers_pending_email_uq";
--> statement-breakpoint
DROP INDEX IF EXISTS "learner_caregivers_compound_idx";
--> statement-breakpoint
DROP INDEX IF EXISTS "idx_learner_teachers_learner";
--> statement-breakpoint
DROP INDEX IF EXISTS "idx_learner_caregivers_learner";
--> statement-breakpoint
DO $$
DECLARE
  t record;
  live constant text := $live$"status"::text = ANY (ARRAY['PENDING'::text, 'ACCEPTED'::text, 'ACTIVE'::text, 'SUSPENDED'::text])$live$;
  groups bigint;
  surplus bigint;
  found text := '';
BEGIN
  FOR t IN
    SELECT * FROM (VALUES
      ('learner_teachers', 'teacher_email', 'teacher_user_id'),
      ('learner_caregivers', 'caregiver_email', 'caregiver_user_id')
    ) AS v(tbl, email_col, user_col)
  LOOP
    EXECUTE format(
      'SELECT count(*), coalesce(sum(n - 1), 0) FROM (
         SELECT count(*) AS n FROM %1$I
          WHERE %3$I IS NULL AND %4$s
          GROUP BY "learner_id", lower(%2$I::text)
         HAVING count(*) > 1) d',
      t.tbl, t.email_col, t.user_col, live)
      INTO groups, surplus;
    IF groups > 0 THEN
      found := found || format(
        ' %s: %s learner and address pair(s) hold more than one live invitation without an account (%s row(s) too many).',
        t.tbl, groups, surplus);
    END IF;

    EXECUTE format(
      'SELECT count(*), coalesce(sum(n - 1), 0) FROM (
         SELECT count(*) AS n FROM %1$I
          WHERE %3$I IS NOT NULL AND %4$s
          GROUP BY "learner_id", %3$I
         HAVING count(*) > 1) d',
      t.tbl, t.email_col, t.user_col, live)
      INTO groups, surplus;
    IF groups > 0 THEN
      found := found || format(
        ' %s: %s learner and account pair(s) hold more than one live seat (%s row(s) too many).',
        t.tbl, groups, surplus);
    END IF;
  END LOOP;

  IF found <> '' THEN
    RAISE EXCEPTION '0414_team_seat_unique_live_only: live team seats are not unique, so the live-seat indexes cannot be built.%', found
      USING HINT = 'Nothing was changed. Live means status PENDING, ACCEPTED, ACTIVE or SUSPENDED. List the rows by id, for example: SELECT learner_id, array_agg(id ORDER BY invited_at) FROM learner_teachers WHERE teacher_user_id IS NULL AND status IN (''PENDING'',''ACCEPTED'',''ACTIVE'',''SUSPENDED'') GROUP BY learner_id, lower(teacher_email) HAVING count(*) > 1 (group by learner_id, teacher_user_id for the account case; the caregiver columns are caregiver_email and caregiver_user_id). Leave one live seat in each group, end the others through the product or a reviewed data fix, and run the migration again.';
  END IF;
END $$;
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "learner_teachers_live_pending_email_uq"
  ON "learner_teachers" USING btree ("learner_id", lower("teacher_email"::text))
  WHERE "teacher_user_id" IS NULL
    AND "status"::text = ANY (ARRAY['PENDING'::text, 'ACCEPTED'::text, 'ACTIVE'::text, 'SUSPENDED'::text]);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "learner_teachers_live_account_uq"
  ON "learner_teachers" USING btree ("learner_id", "teacher_user_id")
  WHERE "teacher_user_id" IS NOT NULL
    AND "status"::text = ANY (ARRAY['PENDING'::text, 'ACCEPTED'::text, 'ACTIVE'::text, 'SUSPENDED'::text]);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "learner_caregivers_live_pending_email_uq"
  ON "learner_caregivers" USING btree ("learner_id", lower("caregiver_email"::text))
  WHERE "caregiver_user_id" IS NULL
    AND "status"::text = ANY (ARRAY['PENDING'::text, 'ACCEPTED'::text, 'ACTIVE'::text, 'SUSPENDED'::text]);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "learner_caregivers_live_account_uq"
  ON "learner_caregivers" USING btree ("learner_id", "caregiver_user_id")
  WHERE "caregiver_user_id" IS NOT NULL
    AND "status"::text = ANY (ARRAY['PENDING'::text, 'ACCEPTED'::text, 'ACTIVE'::text, 'SUSPENDED'::text]);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_learner_teachers_learner"
  ON "learner_teachers" USING btree ("learner_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_learner_caregivers_learner"
  ON "learner_caregivers" USING btree ("learner_id");
