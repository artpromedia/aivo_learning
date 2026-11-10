# be-weekly progress

Branch: `devin/1794335004-sca-be-weekly`

## Done
- Shared identity/precedence helpers: `packages/db/src/weekly-plan-objectives.ts`
  (`assignWeeklyObjectiveIds`, `weeklyObjectiveContentHash`,
  `compareWeeklyPlanPrecedence`, `weeklyPlanServableOn`).
- Migration 0394 `weekly_plan_objective_ids`: backfills an `id` into every
  existing `weekly_plans.objectives` element (down keeps the ids; nothing is
  destroyed, so no destructive-exports entry).

## In progress
- family-svc bridge + routes (expectedRevision, retry, resolve-conflict, readOnly/inUse).

## Next
- learning-svc evidence bound to objective id + revision.
- Tests and local runs.
