-- DOWN migration for journaled migration 0350_ix03_calendar_source
-- Reverses: drizzle/0350_ix03_calendar_source.sql
-- Hand-reviewed (IX03). Reverse creation order. Data note: the 'manual' vs
-- 'lms' provenance and each LMS row's source_ref are dropped with their
-- columns; the calendar rows themselves (and their terms/breaks) are KEPT,
-- so learners keep exactly the calendars they had. Rolled-back code reads
-- an LMS-imported classroom calendar as an ordinary classroom calendar (the
-- pre-IX03 meaning of every row), and a zero-term "yield row" as a term-less
-- classroom calendar — which already leaves the school/district terms in
-- force. Re-applying the forward migration backfills every row to 'manual'
-- (LMS provenance is not recoverable without a backup; the next Classroom
-- Sync run then skips those classrooms as manual_calendar_exists, the
-- fail-safe direction).
DROP INDEX IF EXISTS "school_calendars_lms_scope_idx";
--> statement-breakpoint
ALTER TABLE "school_calendars" DROP CONSTRAINT IF EXISTS "school_calendars_source_check";
--> statement-breakpoint
ALTER TABLE "school_calendars" DROP COLUMN IF EXISTS "source_ref";
--> statement-breakpoint
ALTER TABLE "school_calendars" DROP COLUMN IF EXISTS "source";
