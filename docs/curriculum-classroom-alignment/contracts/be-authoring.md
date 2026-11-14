# be-authoring — differences from CONTRACT.md (§1, §3)

Nothing in the contract is renamed or removed. Everything below is an addition, or a choice the
contract leaves open.

## §1 Draft revision

- `DraftRevision.id` is `"<number>-<first 16 hex of hash>"`. It is opaque to clients (the local
  draft key `curriculum-draft:${versionId}:${revision.id}` works unchanged).
- `PUT …/content` without `expectedRevision` → **428** `{ error, code: "revision_required" }`
  (the contract only names 428 for publish under `CURRICULUM_REQUIRE_REVISION=1`). A present but
  malformed `expectedRevision` (not an integer ≥ 1) is **400** on every route that accepts it.
- The 409 `RevisionConflict` from `validate-standards` and `publish` carries `diff: []` — those
  requests send no content to compare. `version` and `units` (stored content) are still included.
- `validate-standards` also answers 409 `RevisionConflict` when a save lands while the catalogue
  call is in flight (the verdicts would describe content that is no longer the draft). No verdict
  and no `validatedRevision` is written in that case. A legacy caller that sent no
  `expectedRevision` gets 200 with the current `revision`, `validatedRevision` and
  `staleValidation: true` instead of the 409.
- `validate-standards` sets `validatedRevision` only when the catalogue gave a resolved answer
  (`catalogueAvailable: true`); otherwise it is returned unchanged. It says "the check ran against
  this revision", not "every code is valid": codes the catalogue could not resolve stay `pending`
  and the per-code publish gates are unchanged.
- Save bodies (`PUT …/content`, `PUT …/units`) additionally accept, per unit: `id`, `termLabel`,
  `startDate`, `endDate`, `teacherConstraints`; per objective: `id`, `teacherConstraints`. A row
  sent with its `id` is updated in place (it keeps its `sourceAnchor`); a row without one is
  created; a stored row the body omits is deleted. Before this change every save re-created every
  row, so **objective ids are now stable across saves** when the client sends them.
  `termLabel` / `startDate` / `endDate` / `teacherConstraints` are persisted only once migration
  0396 (be-ingestion) is applied; before that they are accepted and ignored.
- The revision also advances (by one, on the next read or write) when a writer that does not know
  about revisions changed the draft's content — detected by comparing `content_hash`. Mapping
  decisions, catalogue verdicts, parser confidence, source anchors and computed pacing dates are
  not content and never advance it.
- GET detail on an editable version also returns `readOnly: false` (no `lineage`).

## §3 Source excerpt and published detail

- `GET …/objectives/:objectiveId/source` has one more 404: `{ error, code: "source_text_unavailable",
  anchor, source }` — the objective HAS a stored anchor but the document's extracted text is gone,
  was re-extracted since the draft was built (`provenance.inputHash` mismatch), or the anchor
  cannot be located in it. `no_source_anchor` stays reserved for "there is no anchor".
- `lineage.assignments[].scopeName` is `null` for a scope the teacher can no longer see (a learner
  whose relationship is not ACCEPTED, a classroom that is not theirs). The scope id and status are
  still listed.
- `readOnly: true` + `lineage` are returned for every non-editable status, not only
  PUBLISHED / ARCHIVED.

## Reads of be-ingestion columns

`source`, `sourceAnchor`, `teacherConstraints`, `termLabel`, `startDate`, `endDate` are read from
the row as stored (`to_jsonb`), so this branch works before and after migration 0396:
before it, `source.extraction` is `{ status: "unknown", origin: "none" | "text", coverage: null,
omitted: [] }`, `sourceAnchor` is `null` and constraints are `[]`.
`services/family-svc/src/lib/curriculum-authoring.ts` has its own small anchor / excerpt /
`SourceInfo` readers; be-ingestion's `src/lib/source-fidelity.ts` has equivalents
(`objectiveSourceAnchor`, `sourceExcerptFor`, `sourceInfoForVersion`). They agree on the stored shape
(`{ label, page, locator, charStart, charEnd }`); after the merge the route can import the
ingestion ones and the duplicates can be deleted.
