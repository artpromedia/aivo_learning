-- F10/F11 — honest unknown measurements + amendment-prerequisite binding.
--
-- F10: sped_goal_observations.value_raw becomes NULLABLE. A durable-consumer
-- event that carries no measurement (e.g. assessment.canonical_completed has
-- no score field at all) is recorded as an explicit unknown (NULL) instead of
-- a fabricated 0 — a real measured zero and "no score reported" must stay
-- distinguishable in the legal record. Progress computation filters
-- non-finite values (services/iep-svc/src/domain/progress/compute.ts), so an
-- unknown can never enter a trend or level. Existing rows are untouched.
--
-- F11: sped_meetings / sped_consents gain linked_recommendation_id, the same
-- explicit binding sped_notices.linked_recommendation_id already carries.
-- The material amendment chain's meeting and parent-consent steps are
-- satisfied ONLY by records bound to the exact recommendation (and, for
-- consent, its exact base version via the existing version_id column) —
-- prior unrelated plan-level paperwork no longer authorizes a new amendment.
-- No backfill: guessing a binding for legacy rows would recreate the defect;
-- previously "satisfied" steps become outstanding until staff link or
-- re-record the meeting/consent (release note).
ALTER TABLE "sped_goal_observations" ALTER COLUMN "value_raw" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "sped_meetings" ADD COLUMN "linked_recommendation_id" uuid;--> statement-breakpoint
ALTER TABLE "sped_consents" ADD COLUMN "linked_recommendation_id" uuid;
