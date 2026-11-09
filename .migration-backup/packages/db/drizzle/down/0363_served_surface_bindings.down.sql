-- DOWN migration for journaled migration 0363_served_surface_bindings
-- Reverses: drizzle/0363_served_surface_bindings.sql
-- Hand-written and reviewed. Apply via:
--   pnpm --filter @aivo/db run db:migrate:down   (never psql by hand in prod)
--
-- Dropping these columns loses the canonical scope bindings recorded on
-- serve rows while 0363 was live: pinned submits fall back to the legacy
-- tenant/learner/surface check, and the learning session read stops
-- projecting its pins. Roll forward again before trusting scope-bound
-- grading.
DROP INDEX IF EXISTS "tutor_served_surfaces_session_idx";
--> statement-breakpoint
ALTER TABLE "tutor_served_surfaces" DROP COLUMN IF EXISTS "content_version";
--> statement-breakpoint
ALTER TABLE "tutor_served_surfaces" DROP COLUMN IF EXISTS "plan_version";
--> statement-breakpoint
ALTER TABLE "tutor_served_surfaces" DROP COLUMN IF EXISTS "segment_id";
--> statement-breakpoint
ALTER TABLE "tutor_served_surfaces" DROP COLUMN IF EXISTS "session_id";
