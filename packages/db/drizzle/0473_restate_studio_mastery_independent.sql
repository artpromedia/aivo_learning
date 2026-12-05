-- D8 follow-up: restate pre-D8 Studio session scores as independent work.
--
-- Before D8, a completed Studio lesson wrote
--   mastery_after[skill] = round(100 * counted / scored)
-- with help-assisted ("supported") steps inside `counted`, and the
-- adaptive_mastery_evidence row's `correct` = counted. D8 changed the live
-- completion to credit independent work only, but did not rewrite past rows
-- — and skill evidence reads the LATEST observation per skill, so an old
-- inflated score keeps steering the sequencer, the step-up peer snapshots
-- and the next lesson's start until the learner happens to finish another
-- lesson on that skill.
--
-- Restate those rows from each session's own durable studio_completion
-- event (lesson_shell_events.payload: scoredSteps, countedSteps, steps[]
-- with the per-step receipt status and countsTowardMastery), exactly the
-- counters the completion computed:
--   supported = counted steps whose receipt status was 'supported'
--   new score = round(100 * (counted - supported) / scored)
--
-- Guards (each also makes a re-run a no-op):
--   * only sessions whose stored score still equals the OLD formula are
--     touched: a session completed under D8, or later rewritten, differs
--     (supported > 0 shifts the score by at least 100/8 points);
--   * the payload must be internally exact: the number of steps marked
--     countsTowardMastery equals countedSteps (the event records `counts`
--     for every step, the completion counted only review-evidence steps;
--     on a mismatch the session is left alone rather than guessed at);
--   * supported > 0 (an all-independent session's score is already right);
--   * evidence rows are matched on the old values (attempted = scored,
--     correct = counted) before being restated.
-- XP is untouched, by D8. Nothing is destroyed: both directions recompute
-- from the immutable event payload.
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
         round(100.0 * (c.counted - c.supported) / c.scored)::int AS new_score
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
    AND kv.value::int = round(100.0 * c.counted / c.scored)::int
)
UPDATE "lesson_sessions" ls
SET mastery_after = jsonb_build_object(a.skill, a.new_score)
FROM affected a
WHERE ls.id = a.id;
--> statement-breakpoint
-- The evidence row for the same sessions: `correct` leaves out supported
-- steps; `outcome` is reclassified exactly as classifyMasteryOutcome does
-- for a Studio completion (supports > 0, no bridge skill, no accessibility
-- fallback events, scaffold rung 1): mastered_with_support at >= 0.8,
-- emerging below.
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
SET correct = c.counted - c.supported,
    outcome = CASE
      WHEN (c.counted - c.supported)::numeric >= 0.8 * ev.attempted THEN 'mastered_with_support'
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
  AND ev.correct = c.counted;
