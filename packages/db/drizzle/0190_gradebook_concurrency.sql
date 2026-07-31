-- Gradebook optimistic concurrency (web teacher parity, boards 1c/1d).
--
-- Grade categories previously had no updated_at, so no version token could be
-- derived for If-Match preconditions; last write silently won. Adds the column
-- (grade_assignments and teacher_quizzes already carry one). The updated_at
-- ISO timestamp is the version token the teacher write endpoints compare
-- against the If-Match request header (412 + server record on mismatch).
--
-- Additive only.

ALTER TABLE "grade_categories" ADD COLUMN IF NOT EXISTS "updated_at" timestamp DEFAULT now() NOT NULL;
