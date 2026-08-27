-- Down migration for 0239_learner_misconception_hypotheses.sql.
--
-- Structurally exact: everything in 0239 is additive (three new tables, all
-- newly created in that migration), so dropping them in reverse dependency
-- order (child tables with the FK before their parent) restores the
-- pre-0239 shape exactly. Data-loss on the way down is real and worth
-- stating plainly:
--   * every learner-specific misconception hypothesis, its evidence trail,
--     and its transition audit log are discarded — export first if rolling
--     back after real detector/lifecycle use.
--   * `curriculum_misconceptions` (0211) is intentionally left alone here:
--     the 3 rows 0239 seeds (perimeter_for_area, radius_diameter_swap,
--     denominator_addition) are curriculum VOCABULARY, not per-learner
--     attribution — leaving them in place after rollback is inert (nothing
--     references them once learner_misconception_hypotheses is dropped) and
--     avoids deleting rows a later migration or curriculum-svc import may
--     have started depending on by the same id.
DROP INDEX IF EXISTS "idx_learner_misconception_hyp_events_learner";
--> statement-breakpoint
DROP INDEX IF EXISTS "idx_learner_misconception_hyp_events_hypothesis";
--> statement-breakpoint
DROP TABLE IF EXISTS "learner_misconception_hypothesis_events";
--> statement-breakpoint
DROP INDEX IF EXISTS "idx_learner_misconception_evidence_learner";
--> statement-breakpoint
DROP INDEX IF EXISTS "idx_learner_misconception_evidence_hypothesis";
--> statement-breakpoint
DROP INDEX IF EXISTS "uq_learner_misconception_evidence_dedup";
--> statement-breakpoint
DROP TABLE IF EXISTS "learner_misconception_evidence";
--> statement-breakpoint
DROP INDEX IF EXISTS "idx_learner_misconception_hypotheses_misconception";
--> statement-breakpoint
DROP INDEX IF EXISTS "idx_learner_misconception_hypotheses_learner";
--> statement-breakpoint
DROP INDEX IF EXISTS "uq_learner_misconception_hypothesis_identity";
--> statement-breakpoint
DROP TABLE IF EXISTS "learner_misconception_hypotheses";
