# Sample derived version (synthetic fixtures)

Produced by `normalize_snapshot.py run` over `ml/tests/fixtures/normalize/` at `--now 2026-09-01T00:00:00Z` with the
test signing key from `ml/tests/fixtures/normalize/testkit.py` (NOT a production key). Every host is
`*.example.invalid`; every card and decision is synthetic. PII-bearing units are redacted; excerpts
in `ledgers/exclusions.jsonl` are masked. The derived-version id differs per regeneration because the
source-card ledger digest includes freshly signed decision events (uuid event ids).

derivedVersionId: `dv-b717d556ed46de5e404ca1dd769392b2` · pipeline 1.3.0 · schema 1.2.0 · outcome `completed`

Counts: exactDuplicates 0, exclusions 25, nearDuplicates 0, objects 6, objectsRefused 0, ocrHooks 1, quarantine 16, referenceGraphEdges 10, referenceGraphNodes 12, referenceText 35, removedSpans 25, reviewQueue 1, training 28, units 48

Regenerated from the FINAL code of the second review-fix pass (pipeline 1.3.0, exclusions 1.3.0): one-to-one
descendant scope links, verified reuse of existing derived versions, typed config overrides, abbreviated
answer-key markers (`Ans:` / `Ans.` / `Key:`) and `For teachers:` / `teacher's answer` markers. `normalize_snapshot.py verify`
on this directory validates every record against the committed schemas (`cli/verify-signed.json`).
