-- ============================================================================
-- DOWN migration for journaled migration 0473_restate_studio_mastery_independent
-- Reverses: drizzle/0473_restate_studio_mastery_independent.sql
-- Apply via: pnpm --filter @aivo/db run db:migrate:down
-- ============================================================================
-- Restores the pre-D8 reading (supported steps count as correct answers) for
-- every Studio session whose stored score matches the independent-only
-- formula — including sessions D8's live completion wrote natively, which is
-- the meaning the rolled-back code expects. Nothing is destroyed: both
-- directions recompute from the immutable studio_completion event payload.
WITH completion AS (
  SELECT DISTINCT ON (e.lesson_session_id)
         e.lesson_session_id,
         (e.payload->>'scoredSteps')::int  AS scored,
         (e.payload->>'countedSteps')::int AS counted,
         (SELECT count(*)::int FROM jsonb_array_elements(e.payload->'steps') s
           WHERE (s->>'counts')::boolean AND s->>'status' = 'supported') AS supported,
         (SELECT count(*)::int FROM jsonb_array_elements(e.payload->'steps') s
           WHERE (s->>'counts')::boolean) AS counts_marked
  FROM "lesson_shell_events" e
  WHERE e.event_type = 'studio_completion'
    AND jsonb_typeof(e.payload->'steps') = 'array'
    AND e.payload->>'scoredSteps' ~ '^[0-9]+$'
    AND e.payload->>'countedSteps' ~ '^[0-9]+$'
  ORDER BY e.lesson_session_id, e.created_at DESC
),
affected AS (
  SELECT ls.id,
         kv.key AS skill,
         round(100.0 * c.counted / c.scored)::int AS old_score
  FROM "lesson_sessions" ls
  JOIN completion c ON c.lesson_session_id = ls.id
  CROSS JOIN LATERAL jsonb_each_text(ls.mastery_after) kv
  WHERE ls.status = 'COMPLETED'
    AND c.scored > 0
    AND c.supported > 0
    AND c.supported <= c.counted
    AND c.counted <= c.scored
    AND c.counts_marked = c.counted
    AND jsonb_typeof(ls.mastery_after) = 'object'
    AND (SELECT count(*) FROM jsonb_object_keys(ls.mastery_after)) = 1
    AND kv.value ~ '^[0-9]+$'
    AND kv.value::int = round(100.0 * (c.counted - c.supported) / c.scored)::int
)
UPDATE "lesson_sessions" ls
SET mastery_after = jsonb_build_object(a.skill, a.old_score)
FROM affected a
WHERE ls.id = a.id;
--> statement-breakpoint
WITH completion AS (
  SELECT DISTINCT ON (e.lesson_session_id)
         e.lesson_session_id,
         (e.payload->>'scoredSteps')::int  AS scored,
         (e.payload->>'countedSteps')::int AS counted,
         (SELECT count(*)::int FROM jsonb_array_elements(e.payload->'steps') s
           WHERE (s->>'counts')::boolean AND s->>'status' = 'supported') AS supported,
         (SELECT count(*)::int FROM jsonb_array_elements(e.payload->'steps') s
           WHERE (s->>'counts')::boolean) AS counts_marked
  FROM "lesson_shell_events" e
  WHERE e.event_type = 'studio_completion'
    AND jsonb_typeof(e.payload->'steps') = 'array'
    AND e.payload->>'scoredSteps' ~ '^[0-9]+$'
    AND e.payload->>'countedSteps' ~ '^[0-9]+$'
  ORDER BY e.lesson_session_id, e.created_at DESC
)
UPDATE "adaptive_mastery_evidence" ev
SET correct = c.counted,
    outcome = CASE
      WHEN c.counted::numeric >= 0.8 * ev.attempted THEN 'mastered_with_support'
      ELSE 'emerging'
    END
FROM completion c
WHERE ev.lesson_session_id = c.lesson_session_id
  AND ev.source_surface = 'lesson_studio'
  AND c.scored > 0
  AND c.supported > 0
  AND c.supported <= c.counted
  AND c.counted <= c.scored
  AND c.counts_marked = c.counted
  AND ev.attempted = c.scored
  AND ev.correct = c.counted - c.supported;
