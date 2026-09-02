# Sample derived version (synthetic fixtures)

Produced by `normalize_snapshot.py run` over `ml/tests/fixtures/normalize/` at `--now 2026-09-01T00:00:00Z` with the
test signing key from `ml/tests/fixtures/normalize/testkit.py` (NOT a production key). Every host is
`*.example.invalid`; every card and decision is synthetic. PII-bearing units are redacted; excerpts
in `ledgers/exclusions.jsonl` are masked. The derived-version id differs per regeneration because the
source-card ledger digest includes freshly signed decision events (uuid event ids).

derivedVersionId: `dv-d103ccfd20731b62006784b3a7b17fcb` · pipeline 1.1.0 · schema 1.1.0 · outcome `completed`

Counts: exactDuplicates 0, exclusions 21, nearDuplicates 0, objects 6, objectsRefused 0, ocrHooks 1, quarantine 14, referenceGraphEdges 10, referenceGraphNodes 12, referenceText 35, removedSpans 24, reviewQueue 1, training 28, units 46

Review-fix pass (this regeneration): answer lists / solutions / marking schemes / a late `Teacher only:` marker
under neutral headings and the sentence-form answer of `Q3.` in `fractions-lesson.html` are now withheld
(see `ledgers/exclusions.jsonl`, kind `assessment_or_answer_key` / `teacher_only`); HOLD/REJECTED/EVALUATION_ONLY
sources reach no graph node (`licence_decision_forbids_reference_graph`).
