# be-ingestion progress (SG01–SG04, contract §2)

Branch: `devin/1794335004-sca-be-ingestion` (base `devin/1794335004-syllabus-classroom-alignment`).

## Done (all pushed)
- Migration `0392_curriculum_ingestion_fidelity` (+ down, journal idx 392, destructive exports) and
  drizzle schema. `db:check:down` OK; up → down → up round trip run on local Postgres.
- Extraction (`services/family-svc/src/lib/syllabus-alignment.ts`): `bodyText` (never the filename),
  `status`, `origin`, `coverage`, `omitted`, `retryable`; legacy `text`/`source` unchanged.
  `test/sca-ingestion-extraction.test.ts` 11/11 (incl. real tesseract + pdftoppm on a 5-page scan).
- Term parser (`services/ai-svc/.../term_syllabus_parser.py`, response model in
  `routes/term_syllabus.py`): stated terms kept, anchors, constraints, stated dates, coverage ledger.
  `tests/test_term_syllabus_source_fidelity.py` 31/31; ai-svc full suite 2244 passed / 15 skipped
  (run before the last mypy-only refactor; the 5 term-parser files re-run after it: 145 passed).
- Parse runner (`services/family-svc/src/lib/curriculum-parse.ts`): body text only, fidelity stored,
  unreadable ⇒ no draft, lease/heartbeat/reclaim, bounded attempts, parser deadline, unique enqueue,
  one transaction for version + units + objectives + standards + job/document success.
  `test/sca-ingestion-parse-jobs.test.ts` 10/10 on real Postgres (parser stubbed at fetch).
- `services/family-svc/src/lib/source-fidelity.ts`: contract §2/§3 shapes for serializers.

## Still to do (not done yet when this file was last pushed)
- Document list `extraction` field: one line in `routes/curriculum-workspace.ts` (be-authoring's file).
- Rerun existing family-svc suites after the runner change: `bx06-objective-mapping`,
  `bx06-mapping-grade-validation`, `syllabus-link`, `planning-assistant-*` (already re-run and
  passing: `curriculum-alignment-lifecycle`, `weekly-plan-parse-bridge`, `teacher-syllabus`,
  `ocr-child-env`).
- `docs/curriculum-classroom-alignment/contracts/be-ingestion.md` (notes for other areas; no wire
  deviation so far).

## Not in this area / left for others
- Version detail `source`, objective `sourceAnchor` / `teacherConstraints`, unit `termLabel` /
  `startDate` / `endDate` serialization and copying those columns on PUT units / linked versions:
  be-authoring (`curriculum-workspace.ts`). Helpers are in `lib/source-fidelity.ts`.
- Weekly bridge reading `extractionFidelity`: be-weekly. Today an unreadable document has
  `extractedText = null` and `extractionStatus = 'failed'`, which the existing bridge already treats
  as `extraction_failed`.
- Same bytes uploaded twice still create two documents (upload route, be-authoring's file).
- Real `aivo-educore` model parse: not run (stubbed completion only).
