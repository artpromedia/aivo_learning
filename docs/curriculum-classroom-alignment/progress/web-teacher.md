# web-teacher progress

Branch: `devin/1794335004-sca-web-teacher` (base `devin/1794335004-syllabus-classroom-alignment`).

## Done
- Contract client `apps/web/src/lib/api/teacher-curriculum.ts` (§1–§3, §6): detail with revision/source/lineage,
  `PUT …/content`, revision-bound validate and publish, 409 `revision_conflict` reader, objective source excerpt,
  application status. Absent fields adapt to null/undefined, never to a success value.
- Pure draft model `apps/web/src/components/teacher/curriculum/draft-model.ts`: save payload, entry-level edit
  count, mine/theirs comparison, local draft storage under `curriculum-draft:${versionId}:${revision.id}`.
- BFF allowlist entries for the three new routes.

- ReviewEditor rewritten around saved snapshot + on-screen draft: edit count, Save, Save & check, publish gating,
  409 conflict panel (Keep mine / Take rev N), leave dialog (save and leave / stay / discard), local draft offer.
- PublishSheet names the revision and sends `expectedRevision`; a 409 goes back to the editor.
- SourceReview (source summary, extraction coverage/omitted/unreadable, per-goal catalogue + skill statuses,
  teacher constraints, inert source excerpt), PublishedDetail (read-only, lineage, pacing application status),
  VersionView + `?versionId=` deep link.

## In progress
- Copy for all of the above in `teacher.curriculum.*` (en + 9 locales). Until it lands the new components
  reference keys that do not exist yet.

## Next
- Component tests for the editor, conflict, leave, source and published flows.
- Document rows: extraction per document in DocumentsPanel.
- Lint, typecheck, BFF and i18n gates.
