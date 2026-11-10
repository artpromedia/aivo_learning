# be-parent-sources — progress

Branch: `devin/1794335004-sca-be-parent-sources` (base `devin/1794335004-syllabus-classroom-alignment`).
Contract notes: `../contracts/be-parent-sources.md`.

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
- **SG09 (backend half) / contract §4 — effective sources.**
  `GET /api/family/learners/:learnerId/curriculum/effective-sources?weekOf=`
  (`services/family-svc/src/routes/curriculum-effective-sources.ts`,
  composition in `src/lib/effective-sources.ts`, shared resolver client in
  `src/lib/curriculum-context-client.ts`; registered from `curriculum-hub.ts`).
- **Tests** (all run locally against Postgres, brain resolver stubbed at the
  fetch boundary): `test/syllabus-link.test.ts` (12),
  `test/curriculum-effective-sources.test.ts` (10),
  `test/effective-sources-compose.test.ts` (9, no database).

## In progress

- Nothing.

## Next / not done

- Not run: any test against a live brain-svc resolver, browser, native or a
  deployed environment.
- `packages/api-client` OpenAPI output and the BFF allowlist are not
  regenerated here (see the final report).
- Merge note: `packages/db/src/curriculum-publication.ts` conflicts with
  be-authoring in three adjacent-line hunks (failure-code union, failure
  fields, audit details). Keep both sides; in the audit details keep
  `unverifiedStandardsAccepted` (the variable) and drop
  `unverifiedStandardsAccepted: pending.length > 0` — `pending` is no longer
  in scope there. Journal and destructive-exports conflicts are keep-both.
  That resolution was tried locally: family-svc typechecks and
  syllabus-link (12), curriculum-publication-atomic (14) and
  curriculum-effective-sources (10) pass on the merged tree.
