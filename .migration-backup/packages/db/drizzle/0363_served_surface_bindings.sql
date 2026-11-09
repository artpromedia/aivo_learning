-- D02 handoff P2: canonical scope binding on the serve pin.
--
-- A tutor_served_surfaces row is the server-held scoring truth for one
-- serve. These columns bind that serve to the exact canonical scope it was
-- served under, where the serving route exposes one:
--
--   session_id       the session the surface was served inside (a tutor
--                    surface-beats call that names one, or the learning
--                    lesson session whose stagePlan carried the surface);
--   segment_id       the step/beat the surface belongs to in that session;
--   plan_version     the TUTOR plan version in effect at serve time (tutor
--                    plan versions are not lesson-shell versions);
--   content_version  the quarantine-probed served-content digest for
--                    learning-stage serves (contentVersion of the stored
--                    beats; content_pack_version keeps pack semantics).
--
-- Submit-side rule (surfaceSubmit.ts): a pinned submit whose sessionId or
-- segmentId disagrees with a binding stated on the serve row is refused
-- with 409 stale_surface_revision. A null binding keeps the legacy
-- tenant/learner/surface check (existing rows predate these columns).
ALTER TABLE "tutor_served_surfaces" ADD COLUMN IF NOT EXISTS "session_id" text;
--> statement-breakpoint
ALTER TABLE "tutor_served_surfaces" ADD COLUMN IF NOT EXISTS "segment_id" text;
--> statement-breakpoint
ALTER TABLE "tutor_served_surfaces" ADD COLUMN IF NOT EXISTS "plan_version" text;
--> statement-breakpoint
ALTER TABLE "tutor_served_surfaces" ADD COLUMN IF NOT EXISTS "content_version" text;
--> statement-breakpoint
-- The learning session read projects its pins by session.
CREATE INDEX IF NOT EXISTS "tutor_served_surfaces_session_idx"
  ON "tutor_served_surfaces" ("session_id")
  WHERE "session_id" IS NOT NULL;
