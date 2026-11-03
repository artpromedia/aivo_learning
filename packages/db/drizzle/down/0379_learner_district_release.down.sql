-- ============================================================================
-- DOWN migration for journaled migration 0379_learner_district_release
-- Reverses: drizzle/0379_learner_district_release.sql
-- Hand-written and reviewed. Apply via:
--   pnpm --filter @aivo/db run db:migrate:down   (never psql by hand in prod)
-- DESTRUCTIVE: drops the release ledger and learners.district_released_at.
-- Both are exported first (drizzle/down/destructive-exports.json).
--
-- WARNING: after this down, a released learner reads as an ordinary district
-- learner again (lists, seat counters, school/district authority in the
-- shared resolver). The relationships the release ended (classroom
-- enrolments, district grants, teacher/therapist links, caseloads) stay
-- ended — those were status changes on existing rows, not this schema.
-- ============================================================================
DROP INDEX IF EXISTS "idx_learners_tenant_unreleased";
--> statement-breakpoint
DROP TABLE IF EXISTS "learner_district_releases";
--> statement-breakpoint
ALTER TABLE "learners" DROP COLUMN IF EXISTS "district_released_at";
