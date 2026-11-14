# native-teacher progress

Branch: `devin/1794335004-sca-native-teacher` (base `devin/1794335004-syllabus-classroom-alignment`).

## Done (pushed)
- `apps/mobile/src/lib/api/curriculumRevision.ts`: mobile-local client for CONTRACT §1–§3 (detail with `revision` /
  `validatedRevision` / `source`, atomic `PUT …/content`, revision-bound validate and publish, source excerpt,
  `revision_conflict` parser). The web-owned teacher curriculum client is not edited.
- `apps/mobile/src/components/teacher-syllabus/`: `reviewModel.ts` (editable model, edit count, client-side comparison,
  positional rebase, handoff counters), `draftStore.ts` (`curriculum-draft:${versionId}:${revision.id}`),
  `RevisionConflictCard.tsx`, `SourceView.tsx` (excerpt card, web-handoff card, phone source view), `ui.tsx`.
- `ReviewView` in `apps/mobile/src/screens/TeacherSyllabus.tsx`:
  - 5a: unsaved banner with entry count, 2+1 actions, Save / Save & check / Publish gating bound to the acknowledged
    revision, snapshot replaced from the save response, catalogue + skill chips, teacher-method line, unit anchor,
    "See where this came from" row.
  - 5b: leave card (Save and leave / Stay / Discard edits), local draft persisted and offered back on re-entry,
    conflict comparison with Keep mine / Take rev n; nothing auto-resolves.
  - 5c: phone source view (modal, review keeps its scroll position), tablet side panel with highlighted excerpt,
    web handoff to `/teacher/syllabus?versionId={id}` (saves first, aborts on save failure), refetch on return.
  - No `revision` on the detail → today's behaviour, no revision wording.
- Copy: 73 keys under `mobile.pages.teacherSyllabus.*` in all 10 `apps/mobile/src/messages/*.json`.
- Shared edit: `apps/web/src/lib/handoff-destination.ts` allows `/teacher/syllabus?versionId=<id>` only (+ test rows).
- Node tests: `curriculum-editor-writes.test.ts` (updated + 4 new), `teacher-syllabus-review-model.test.ts`.

- Jest component suite `src/__tests__/screens/mobile-staff-caregiver/TeacherSyllabusReview.test.tsx` (24 tests, mocked
  contract responses): 5a gating, Save & check order, publish revision, neutral unknown statuses, legacy path, 5b
  conflict / keep mine / take rev n / leave card / phone copy, 5c excerpt, counters, handoff order, return, tablet.

- Differences from the contract: `docs/curriculum-classroom-alignment/contracts/native-teacher.md`.
- Gates run in `apps/mobile`: `tsc --noEmit` clean; `npm test` 1389/1389; `npm run audit:design` clean;
  `npm run test:components` 265 suites pass, 17 fail to load with the `@aivo/content-pack seed registry refused to
  load` error (same error on the base branch, none import these files; both TeacherSyllabus suites pass).
- Repo gates: `check:mobile-web-parity`, `mobile:parity:strict`, `check-route-intent-contract`,
  `check-i18n-call-sites`, `i18n:audit` pass. The i18n matrix it rewrites is not committed.

## In progress
- Nothing.

## Next (not done here)
- Maestro device flows (edit → save → publish, dirty publish blocked, web handoff round trip): not written, not run.
- Run against the real family-svc routes once be-authoring / be-ingestion land.
- After merge: regenerate `docs/i18n/platform-i18n-matrix.json`.
