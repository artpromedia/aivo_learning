-- 0350_ix03_calendar_source (IX03 item 2 — LMS calendars). Owner: brain-svc
-- (writes + reads); integration-svc reaches it only through brain-svc's
-- service-only POST /api/brain/pacing/internal/calendars/lms-import. Additive.
--
-- school_calendars.source — who wrote the row:
--   'manual' = a person or a person-confirmed import (scope PUT, ICS/CSV
--              import, family learning period). DEFAULT, so every existing
--              writer is unchanged and every existing row backfills to it.
--   'lms'    = Classroom Sync imported the term/break dates of a mapped
--              Canvas or Schoology course into that CLASSROOM's calendar.
-- Precedence (enforced in brain-svc, not here): an 'lms' calendar never
-- overwrites a 'manual' one or another LMS course's, never replaces terms
-- with fewer, and yields to any SCHOOL/DISTRICT calendar with terms (a
-- zero-term 'lms' "yield row" records that, with yieldedTo in source_ref).
-- school_calendars.source_ref — 'lms' rows only: {provider, connectionId,
--   externalCourseId, externalCourseRowId, fingerprint, timezoneSource,
--   importedAt, yieldedTo?}. Never credentials, never provider tokens.
-- The partial index serves the per-classroom "newest LMS row" lookups.
ALTER TABLE "school_calendars" ADD COLUMN IF NOT EXISTS "source" varchar(16) DEFAULT 'manual' NOT NULL;
--> statement-breakpoint
ALTER TABLE "school_calendars" ADD COLUMN IF NOT EXISTS "source_ref" jsonb;
--> statement-breakpoint
ALTER TABLE "school_calendars" ADD CONSTRAINT "school_calendars_source_check" CHECK ("source" IN ('manual', 'lms'));
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "school_calendars_lms_scope_idx" ON "school_calendars" ("tenant_id", "scope_type", "scope_id") WHERE "source" = 'lms';
