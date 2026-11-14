# native-parent progress

Branch: `devin/1794335004-sca-native-parent` (from `devin/1794335004-syllabus-classroom-alignment`,
fast-forwarded onto web-parent's client commit `e3e4d6b61` so native uses the same typed clients
instead of a second copy — no edits of our own to web-parent's files).

## Done
- 5d — `apps/mobile/src/components/CurriculumEffectiveSources.tsx`: one card per subject from the
  server-resolved `getEffectiveSources` view, placed after the affiliation card and before the
  existing `SubjectCard`s. Source badge (class / your weekly plan / no plan / unknown → neutral),
  reason line above a hairline, unit + up to 3 objectives, "This week · {range}" kicker on the first
  card, dashed "Coming next" card, `Add this week's plan` (48dp) only for mutable viewers. A failed
  read — or a 200 with no `sources` — shows the warn banner and renders no card of its own; it never
  falls back to an active plan.
- 5e — `apps/mobile/src/components/CurriculumWeeklyPlans.tsx`: "Weekly plans" section under the
  subject cards. Unreadable file, missing week, processing, conflict, read-only facts. Every write
  carries `expectedRevision`; conflict sends both plan ids + both revisions; a 409
  `revision_conflict` reloads and asks again (no silent resend).
- `Take a clearer photo` — `curriculumPlanCapture.ts` uses `expo-image-picker`
  (`requestCameraPermissionsAsync` → `launchCameraAsync`), uploads through the existing
  `uploadCurriculumDocument`, then `retryWeeklyPlanRead(planId, { expectedRevision, documentId })`.
- Copy: `mobile.pages.parentCurriculum.*` in all 10 `apps/mobile/src/messages/*.json`; reused
  `parent.curriculum.sourcesPanel.{loading,weekRange,noCurrentWeek,addTitle,cantReadTitle,unavailable}`.
- Tests: `src/__tests__/components/curriculum-tab-alignment.test.tsx` (component level, transport
  mocked so the real shared clients build the requests).

## In progress

- Nothing.

## Evidence (run inside `apps/mobile`, Node 24)

- `node_modules/.bin/tsc --noEmit -p .` — exit 0.
- `npx jest --config jest.config.cjs src/__tests__/components/curriculum-tab` — 2 suites, 28 tests
  pass (25 new in `curriculum-tab-alignment.test.tsx`, 3 existing). Component level, mocked
  transport.
- `npm run test:components` — 265 suites / 1927 tests pass; 17 suites fail to load with
  `@aivo/content-pack seed registry refused to load` (teaching / lesson-shell suites). Same failure
  on the base branch commit `bbe10ea6a`; none of them import this area.
- `npm test` — 1379 pass. `npm run audit:design` — clean.
  `node apps/mobile/scripts/audit-hardcoded-copy.mjs` — clean.
- Repo root: `check-i18n-call-sites` 0 defects, `i18n-audit` PASS, `check-mobile-i18n-consumption`,
  `check-mobile-web-parity`, `check-mobile-parity-strict`, `check-mobile-audit` PASS.

## Not run

- Real device / simulator / Maestro: not run.
- Against a live backend (be-parent-sources, be-weekly): not run — responses are mocked.

## After merge

- Regenerate `docs/i18n/platform-i18n-matrix.json` (`node scripts/i18n-audit.mjs` rewrites it; the
  new `mobile.pages.parentCurriculum.*` keys change it). Not committed here.

## Conservative choices
- `readOnly` absent on the weekly-plan list → fall back to the hub's `readOnly`; either one true hides
  every control.
- "In use" is only ever the server's `inUse === true`; `status: "active"` without `inUse` reads
  "Covers this week".
- The unreadable card names the file from the adult's own `listCurriculumDocuments` read; when the
  name is not found the copy says "the file". The plan wire has no file-name field.
- Conflict option date: "Added {date}" only from `createdAt`; a server that sends only `updatedAt`
  gets "Last changed {date}".
- Reason copy follows contract §4 `reason` values; the handoff's `other.role` ("extra practice" /
  "not used") is not on the wire, so `class_overrides_parent_plan` says the weekly plan is not used
  for lessons and is still saved — no "extra practice" claim.
- API calls are imported from `@/lib/api/weekly-plans` and `@/lib/api/curriculum-effective-sources`
  directly (the same web clients `@mobile/shared` re-exports from), not added to
  `apps/web/src/lib/api/index.ts`, to stay out of files other areas own.
