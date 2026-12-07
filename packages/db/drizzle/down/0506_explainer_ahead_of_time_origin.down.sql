ALTER TABLE lesson_explainer_render_jobs
  DROP CONSTRAINT IF EXISTS lesson_explainer_render_jobs_overview_level_ck,
  DROP COLUMN IF EXISTS overview_level,
  DROP COLUMN IF EXISTS ahead_of_time;
