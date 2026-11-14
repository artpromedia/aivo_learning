# web-parent progress

Branch: `devin/1794335004-sca-web-parent`

## Done
- Typed clients (contract §4–§5): `apps/web/src/lib/api/curriculum-effective-sources.ts`
  (`getEffectiveSources`), `apps/web/src/lib/api/weekly-plans.ts`
  (`listWeeklyPlansWithAccess`, `retryWeeklyPlanRead`, `expectedRevision` on
  correct / withdraw, both plan ids + revisions on resolve-conflict,
  `weeklyPlanRevisionConflict`).
- Parent hub panel `apps/web/src/components/parent/curriculum/ParentWeekSources.tsx`,
  mounted from `apps/web/src/app/parent/learners/[learnerId]/curriculum/page.tsx`:
  one server-resolved card per subject (class plan / weekly plan / no plan, unit,
  goals, reason), Coming next, degraded banner that keeps the plan list and the
  rest of the hub, weekly-plan list with exact state and revision, correction,
  read again, replace file, missing week, withdraw, conflict choice, and
  view-only facts without controls.
- `parent.curriculum.effectiveSources.*` and `parent.curriculum.weeklyPlans.*`
  in all 10 locales (910 added lines, 0 removed).
- Tests: `apps/web/src/components/parent/curriculum/ParentWeekSources.test.tsx`
  (30), `apps/web/src/lib/api/__tests__/parent-week-sources-clients.test.ts` (11).

## Evidence level
Component and client-wire tests against mocked contract responses only. Not run:
real backend, browser, deployed.

## Shared-file edits
- `apps/web/src/lib/services/bff-allowlist.ts`: two added routes
  (`GET /api/family/learners/:param/curriculum/effective-sources`,
  `POST /api/teacher/weekly-plans/:param/retry`).
- `apps/web/src/app/parent/learners/[learnerId]/curriculum/page.tsx`: import and
  mount of the new panel.
- Removed `apps/web/src/components/curriculum-sources/CurriculumSourcesPanel.tsx`
  and its test; the parent page was its only caller and the new panel's test
  covers what it pinned.

## Depends on other areas
- be-parent-sources: the effective-sources route. Until it answers, the panel
  shows "We couldn't check every subject" and no subject cards.
- be-weekly: `/api/teacher/weekly-plans` is teacher-gated on the base branch; a
  guardian caller that gets 403 sees "Weekly plan status isn't available" (never
  "no plans"). `readOnly`, `inUse`, objective ids, the retry route and
  `expectedRevision` handling are all read as optional.

## Next
- Nothing open in this area. After merge: browser pass against the real routes.
