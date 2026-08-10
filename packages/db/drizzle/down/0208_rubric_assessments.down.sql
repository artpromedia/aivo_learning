-- Down for 0208_rubric_assessments: drop multidimensional rubric capture.
-- Reversal cost: the LearnerRubricState producer has no source and reports
-- honest absence again (pre-0208 state). No other table references this one.
DROP INDEX IF EXISTS "rubric_assessment_learner_idx";
--> statement-breakpoint
DROP TABLE IF EXISTS "rubric_assessment_dimensions";
