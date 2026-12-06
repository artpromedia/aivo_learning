ALTER TABLE lesson_explainer_render_jobs
  ADD COLUMN ahead_of_time boolean NOT NULL DEFAULT false,
  ADD COLUMN overview_level jsonb,
  ADD CONSTRAINT lesson_explainer_render_jobs_overview_level_ck CHECK (
    overview_level IS NULL OR (
      ahead_of_time
      AND jsonb_typeof(overview_level) = 'object'
      AND overview_level ?& ARRAY['deliveryLevel', 'readingDemand', 'source']
      AND overview_level - ARRAY['deliveryLevel', 'readingDemand', 'source'] = '{}'::jsonb
      AND coalesce(overview_level->>'source', '') = 'lesson_cell'
      AND coalesce(overview_level->>'deliveryLevel', '') ~ '^(K|[1-9]|1[0-2])$'
      AND jsonb_typeof(overview_level->'deliveryLevel') = 'string'
      AND (
        overview_level->'readingDemand' = 'null'::jsonb OR (
          jsonb_typeof(overview_level->'readingDemand') = 'string'
          AND coalesce(overview_level->>'readingDemand', '') ~ '^(K|[1-9]|1[0-2])$'
        )
      )
    )
  );
