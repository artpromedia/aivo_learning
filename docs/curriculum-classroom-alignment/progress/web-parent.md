# web-parent progress

Branch: `devin/1794335004-sca-web-parent`

## Done
- Typed clients (contract §4–§5): `apps/web/src/lib/api/curriculum-effective-sources.ts`
  (`getEffectiveSources`), `apps/web/src/lib/api/weekly-plans.ts`
  (`listWeeklyPlansWithAccess`, `retryWeeklyPlanRead`, `expectedRevision` on
  correct / withdraw, both plan ids + revisions on resolve-conflict,
  `weeklyPlanRevisionConflict`). Wire tests:
  `apps/web/src/lib/api/__tests__/parent-week-sources-clients.test.ts`.
- BFF allowlist entries for the two new routes.
- Parent hub panel `apps/web/src/components/parent/curriculum/ParentWeekSources.tsx`
  (replaces `components/curriculum-sources/CurriculumSourcesPanel.tsx`):
  per-subject effective-source cards, Coming next, degraded banner, weekly-plan
  list with correction / retry / replace file / withdraw / conflict choice,
  view-only facts without controls.
- `parent.curriculum.effectiveSources.*` and `parent.curriculum.weeklyPlans.*`
  copy in all 10 locales (added lines only).

## In progress
- Component tests for the panel against mocked responses.

## Next
- Lint, BFF allowlist check, final report.
