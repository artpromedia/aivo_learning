# web-parent progress

Branch: `devin/1794335004-sca-web-parent`

## Done
- Typed clients (contract §4–§5): `apps/web/src/lib/api/curriculum-effective-sources.ts`
  (`getEffectiveSources`), `apps/web/src/lib/api/weekly-plans.ts`
  (`listWeeklyPlansWithAccess`, `retryWeeklyPlanRead`, `expectedRevision` on
  correct / withdraw, both plan ids + revisions on resolve-conflict,
  `weeklyPlanRevisionConflict`).
- BFF allowlist entries for the two new routes.

## In progress
- Parent hub: per-subject effective-source cards, Coming next, degraded banner.
- Weekly-plan recovery (unreadable, missing week, processing, conflict, withdraw).

## Next
- `parent.curriculum.*` copy in all 10 locales.
- Component tests against mocked responses.
