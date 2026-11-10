-- ============================================================================
-- Syllabus → classroom alignment (SG07): stable weekly-plan objective ids.
-- Owner: family-svc (weekly plans), read by learning-svc.
-- ============================================================================
-- Weekly-plan objectives live in the `weekly_plans.objectives` jsonb array and
-- were identified only by array position. A correction that reordered or
-- replaced objectives under the same plan id let a completion earned at
-- position N count for whatever now sits at position N.
--
-- New writes give every objective an `id` that follows its wording across
-- revisions (packages/db/src/weekly-plan-objectives.ts). This backfill gives
-- the objectives of EXISTING plans an id too, so their identity is stable from
-- this migration on. It adds a key inside an existing jsonb column and changes
-- nothing else; objectives that already carry an id are left untouched, so the
-- statement is safe to re-run.
--
-- Completion evidence written before this migration carries no objective id.
-- It is NOT rewritten here: learning-svc reconciles it at read time against
-- the wording the session recorded, and never by position alone.
-- ============================================================================

UPDATE "weekly_plans" AS wp
SET "objectives" = (
  SELECT jsonb_agg(
    CASE
      WHEN jsonb_typeof(e.elem) = 'object' AND NOT (e.elem ? 'id')
        THEN e.elem || jsonb_build_object('id', gen_random_uuid()::text)
      ELSE e.elem
    END
    ORDER BY e.ord
  )
  FROM jsonb_array_elements(wp."objectives") WITH ORDINALITY AS e(elem, ord)
)
WHERE jsonb_typeof(wp."objectives") = 'array'
  AND jsonb_array_length(wp."objectives") > 0
  AND EXISTS (
    SELECT 1
    FROM jsonb_array_elements(wp."objectives") AS x(elem)
    WHERE jsonb_typeof(x.elem) = 'object' AND NOT (x.elem ? 'id')
  );
