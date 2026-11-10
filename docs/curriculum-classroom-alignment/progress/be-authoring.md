# be-authoring progress (SG05, contract §1 and §3)

Branch: `devin/1794335004-sca-be-authoring` (base `devin/1794335004-syllabus-classroom-alignment`).

## Done
- Migration `0391_curriculum_version_revision` (+ down, journal idx 391, destructive exports) and
  drizzle columns on `curriculum_versions`: `revision`, `content_hash`, `revision_saved_at`,
  `validated_revision`. `db:check:down` OK; applied to a local Postgres.
- `packages/db/src/curriculum-revision.ts`: canonical content hash + `settleCurriculumRevision`
  (re-exported from `curriculum-publication.ts`).
- Publish compare-and-set inside the `publishCurriculumVersion` transaction (`expectedRevision`,
  failure code `revision_conflict`, revision recorded in the publish audit row).
- Workspace routes (typecheck clean, tests still to run): `PUT …/content`, `expectedRevision` on
  PATCH / units PUT / validate-standards / publish, 409 `RevisionConflict` with diff, objective
  source excerpt route, detail `revision` / `validatedRevision` / `source` / `readOnly` / `lineage`,
  per-objective `sourceAnchor` / `teacherConstraints` / `catalogueStatus` / `skillMatchStatus`.

## In progress
- DB-backed tests for the above; rerun of the existing curriculum suites.

## Next
- Contract notes (`contracts/be-authoring.md`), final report.
