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
--   * the 3 vocabulary rows 0239 seeds into `curriculum_misconceptions`
--     (perimeter_for_area, radius_diameter_swap, denominator_addition) are
--     deleted by exact id below — the migration-cycle gate requires
--     row-count-stable rollbacks, and the table shipped with zero rows
--     before 0239, so these ids can only be 0239's seeds. Nothing
--     references them once learner_misconception_hypotheses is dropped.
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
--> statement-breakpoint
DELETE FROM "curriculum_misconceptions"
WHERE "id" IN ('perimeter_for_area', 'radius_diameter_swap', 'denominator_addition');
