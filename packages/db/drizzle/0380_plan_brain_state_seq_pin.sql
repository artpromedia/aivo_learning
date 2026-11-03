-- D10 — plans must pin a brain identity that moves with every applied
-- inbox command, and must not fabricate a governing-profile version.
--
-- 1. adaptive_next_action_decisions.brain_state_seq: brain_states.version is
--    the REVIEWED revision counter (each bump pairs with a
--    brain_state_snapshots row and guards the clone rebuild's optimistic
--    lock), so brain-svc's command inbox deliberately does not bump it — it
--    bumps the monotonic brain_states.state_seq (0252) instead. The decision
--    row a lesson plan writes therefore pins state_seq next to the existing
--    brain_version pin, so "which applied commands had landed when this
--    lesson was planned" (apply lag) is answerable. Nullable = truthfully
--    unknown (legacy rows), never invented.
-- 2. adaptive_lesson_plans.profile_version: was NOT NULL DEFAULT 1, so a
--    lesson planned with NO approved governing profile recorded version 1 —
--    indistinguishable from a real revision 1. It becomes nullable with no
--    default; NULL now means "no approved revision", matching
--    profile_revision_id and the decision row's profile_version.
--
-- Additive / relaxing only: no data is rewritten.

ALTER TABLE "adaptive_next_action_decisions" ADD COLUMN IF NOT EXISTS "brain_state_seq" bigint;
--> statement-breakpoint
ALTER TABLE "adaptive_lesson_plans" ALTER COLUMN "profile_version" DROP NOT NULL;
--> statement-breakpoint
ALTER TABLE "adaptive_lesson_plans" ALTER COLUMN "profile_version" DROP DEFAULT;
