# be-authoring progress (SG05, contract §1 and §3)

Branch: `devin/1794335004-sca-be-authoring` (base `devin/1794335004-syllabus-classroom-alignment`).
Additions to the contract: `docs/curriculum-classroom-alignment/contracts/be-authoring.md`.

## Done
- Migration `0391_curriculum_version_revision` (+ down, journal idx 391, destructive exports) and
  drizzle columns on `curriculum_versions`: `revision`, `content_hash`, `revision_saved_at`,
  `validated_revision`. `db:check:down` OK; applied to a local Postgres.
- `packages/db/src/curriculum-revision.ts`: canonical content hash + `settleCurriculumRevision`
  (re-exported from `curriculum-publication.ts`).
- Publish compare-and-set inside the `publishCurriculumVersion` transaction (`expectedRevision`,
  failure code `revision_conflict`, revision recorded in the publish audit row).
- Workspace routes: `PUT …/content`, `expectedRevision` on PATCH / units PUT / validate-standards /
  publish, 409 `RevisionConflict` with diff, objective source excerpt route, detail `revision` /
  `validatedRevision` / `source` / `readOnly` / `lineage`, per-objective `sourceAnchor` /
  `teacherConstraints` / `catalogueStatus` / `skillMatchStatus`.
- Saves update rows in place when the body carries their id (anchors and ids survive a save).
- Standards verdicts are written under the version row lock and only for the revision that was
  checked (`validateVersionStandards` `persist` option).
- Tests: `services/family-svc/test/curriculum-exact-revision.test.ts` (14 cases, real Postgres),
  registered in `scripts/ci/db-certification-manifest.json`. One assertion in
  `bx06-objective-mapping.test.ts` changed (ids are now kept, it asserted they were re-created).
- Local merge check with `devin/1794335004-sca-be-ingestion` (migration 0392): typecheck clean and
  the four curriculum suites pass on a database migrated with both 0391 and 0392.

## In progress
- Nothing.

## Next (after the coordinator merge)
- `_journal.json` and `destructive-exports.json` conflict textually with be-ingestion (both append
  an entry): keep both entries, 0391 before 0392.
- Regenerate `packages/api-client` (`pnpm --filter @aivo/api-client api:generate`): route schemas
  changed and two routes were added.
- Optional: replace the anchor / excerpt / `SourceInfo` readers in
  `services/family-svc/src/lib/curriculum-authoring.ts` with be-ingestion's
  `src/lib/source-fidelity.ts` equivalents.
