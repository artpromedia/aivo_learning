-- F13 follow-up — tutor_served_surfaces: the SERVER-HELD scoring truth for
-- every scorable surface tutor-svc itself served.
--
-- POST /api/tutor/surface-submit used to compute the receipt verdict against
-- the CLIENT-SUPPLIED scoring spec, so any learner-authorized caller could
-- mint correct=true tutor_scoring_receipts rows (the exact fabrication F13
-- forbids). The surface-beats route now records one row per scorable surface
-- at generation time — derived from the reviewed content pack, never from
-- the request body — and surface-submit resolves the spec by served surface
-- id: a receipt is only ever minted from a spec in this table. A submission
-- whose surface was never served (or was served from a caller-supplied pack)
-- is still scored for UX but mints NO receipt — unreceipted results stay
-- non-evidence per F13.
CREATE TABLE IF NOT EXISTS "tutor_served_surfaces" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "tenant_id" uuid NOT NULL REFERENCES "tenants"("id"),
  "learner_id" uuid NOT NULL REFERENCES "learners"("id"),
  "tutor_key" varchar(32),
  "surface_id" text NOT NULL,
  -- The SurfaceScoringSpec derived from the server-held content pack.
  "scoring" jsonb NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "tutor_served_surfaces_learner_surface_idx"
  ON "tutor_served_surfaces" ("learner_id", "surface_id", "created_at");
