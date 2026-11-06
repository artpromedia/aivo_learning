-- Presentation-field approval on adaptive-profile revisions (BD-2 item 4,
-- owner decisions H-2 / H-3, 2026-11-06).
-- Owner: assessment-svc — the profile review route records it; the baseline
-- access-context loader reads it.
--
-- A PRIMARY PARENT may approve the PRESENTATION fields of a synthesized
-- revision (read-aloud, AAC, response method, pacing supports, sensory
-- settings) so a homeschool family with no school reviewer still gets
-- accommodations applied. This is a separate axis from `review_status`:
-- it NEVER makes the revision govern placements — placement-affecting fields
-- keep the existing reviewer roles (SPED lead / school / district / platform
-- admin), and `review_status` is untouched by a presentation approval.
ALTER TABLE "learner_adaptive_profiles"
  ADD COLUMN IF NOT EXISTS "presentation_approved_by" uuid,
  ADD COLUMN IF NOT EXISTS "presentation_approved_at" timestamp,
  ADD COLUMN IF NOT EXISTS "presentation_approval_note" text;
