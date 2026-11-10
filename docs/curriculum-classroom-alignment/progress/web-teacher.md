# web-teacher progress

Branch: `devin/1794335004-sca-web-teacher` (base `devin/1794335004-syllabus-classroom-alignment`).

## Done
- Contract client `apps/web/src/lib/api/teacher-curriculum.ts` (§1–§3, §6): detail with revision/source/lineage,
  `PUT …/content`, revision-bound validate and publish, 409 `revision_conflict` reader, objective source excerpt,
  application status. Absent fields adapt to null/undefined, never to a success value.
- Pure draft model `apps/web/src/components/teacher/curriculum/draft-model.ts`: save payload, entry-level edit
  count, mine/theirs comparison, local draft storage under `curriculum-draft:${versionId}:${revision.id}`.
- BFF allowlist entries for the three new routes.

## In progress
- ReviewEditor: unsaved state, Save / Save & check, publish gating, conflict panel, leave guard, local draft.

## Next
- Source anchor / catalogue / skill-match statuses, teacher constraints, source excerpt panel, extraction coverage.
- `?versionId=` deep link, read-only published detail with lineage, pacing application status.
- Copy in 10 locales, component tests, lint/typecheck/gates.
