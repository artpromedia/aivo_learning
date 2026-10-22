-- Profile Visibility & Recap pack (Oct 2026, Prompt 1 §2/§3/§5).
-- Owner: learning-svc. Additive; no backfill.
--
-- The support plan a lesson was served under, persisted beside the
-- instruction contract on the ONE plan row per session:
--   support_requirements — `support-requirements/1`: required / recommended /
--     learner-selected supports with authority and task validity, unmapped
--     required tokens (unknown, never assumed met) and preference conflicts;
--   support_readiness    — `support-readiness/1`: what the chosen task and
--     client could deliver per support, with its verification level, the
--     readiness verdict and the recovery actions offered.
-- Interaction-time delivery claims are NOT stored here: they are validated
-- rows in lesson_shell_events (support_delivery_reported) and, for a required
-- support reported unavailable, access_barrier_events — the existing owners.
-- NULL = a plan written before this migration (readers say "not evaluated",
-- never "no supports required").
ALTER TABLE "adaptive_lesson_plans" ADD COLUMN IF NOT EXISTS "support_requirements" jsonb;
--> statement-breakpoint
ALTER TABLE "adaptive_lesson_plans" ADD COLUMN IF NOT EXISTS "support_readiness" jsonb;
