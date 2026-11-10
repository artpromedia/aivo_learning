# native-teacher progress

Branch: `devin/1794335004-sca-native-teacher` (base `devin/1794335004-syllabus-classroom-alignment`).

## Done
- (nothing pushed yet)

## In progress
- Mobile-local revision API client (`apps/mobile/src/lib/curriculumRevisionApi.ts`), calling the contract routes
  through the shared BFF transport, so the web-owned `apps/web/src/lib/api` client is not edited here.
- 5a: unsaved banner, edit count, Save / Save & check / Publish gating bound to the acknowledged revision.

## Next
- 5b: leave card (Save and leave / Stay / Discard edits), local draft persistence, conflict comparison.
- 5c: source view + web handoff (`/teacher/syllabus?versionId=`).
- Locale keys under `mobile.pages.teacherSyllabus.*` (10 locales), jest component tests, source-contract test update.
