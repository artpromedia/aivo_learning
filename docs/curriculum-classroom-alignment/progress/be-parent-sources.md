# be-parent-sources — progress

Branch: `devin/1794335004-sca-be-parent-sources` (base `devin/1794335004-syllabus-classroom-alignment`).

## Done

- **SG06 / SI05 — atomic syllabus link.** `publishCurriculumVersion` gained a
  `linkExisting` mode (`packages/db/src/curriculum-publication.ts`, shared
  file owned by be-authoring — additive option only). `POST
  /api/teacher/syllabus-link {source:"published"}` now runs scope lock →
  authority check → end previous teacher-level link → new assignment →
  outbox events → audit in ONE transaction. `kickReResolve` stays as a
  latency optimisation only.
- **SG06 / SI06 — durable upload intent.** Migration `0393_curriculum_link_intents`
  (+ down, journal idx 393, destructive export). `source:"upload"` upserts the
  (class, document, job, teacher) intent; responses carry a derived
  `linkState` so a parsed draft is never reported as linked.
  `GET /api/teacher/sync-jobs/:jobId[?classId=]` and new
  `GET /api/teacher/syllabus-link/intents?classId=` re-check class ownership
  on every read.

## In progress

- `GET /api/family/learners/:learnerId/curriculum/effective-sources` (contract §4).
- New tests for link atomicity, intents and effective sources.

## Next

- Contract notes (`contracts/be-parent-sources.md`), final test run, report.
