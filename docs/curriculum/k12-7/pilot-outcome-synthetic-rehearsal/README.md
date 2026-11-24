# SYNTHETIC pilot outcome rehearsal

**Everything in this directory is invented.** No learner was observed, no cohort was approved, no consent was recorded and no device ran anything. The files exist to show the shape of a pilot outcome report. They are not learner, device or release evidence.

How the files are marked:

- Every input file name ends in `.synthetic.json`.
- The cohort manifest has `"synthetic": true`. Every cohort ID, approval reference, authorization reference and consent reference begins `SYNTHETIC-`.
- Every observation record has `"sourceClass": "synthetic"`.
- The journeys are the [synthetic journey-evidence sample](../journey-evidence-synthetic-sample/README.md), which the verifier refuses to count.

## Run it

```bash
J=docs/curriculum/k12-7/journey-evidence-synthetic-sample
P=docs/curriculum/k12-7/pilot-outcome-synthetic-rehearsal
node scripts/curriculum/pilot-outcome-report.mjs \
  --candidate $J/candidate.synthetic.json \
  --receipts-dir $J/receipts \
  --server-evidence $J/server-evidence.synthetic.json \
  --cohorts $P/cohorts.synthetic.json \
  --observations-dir $P/observations \
  --as-of 2026-11-23T12:00:00Z \
  --out-md /tmp/pilot-outcome-rehearsal.md
```

Expected output:

```text
pilot-outcome-report: 0 approved cohorts; 0 passed, 0 failed, 0 held, 0 unavailable, 672 untested of 672 journeys; human outcomes unmeasured (SYNTHETIC REHEARSAL).
```

`/tmp/pilot-outcome-rehearsal.md` then matches [`expected-report.md`](expected-report.md) byte for byte. A test in `scripts/curriculum/__tests__/pilot-outcome-report.test.mjs` checks this.

## What it shows

| Part of the report | What to look at |
| --- | --- |
| The notice at the top | The whole report is labelled a synthetic rehearsal. |
| Each cohort, above its rehearsal heading | Zero approved cohorts, every journey untested, every measure `unavailable`, learner observations `Unmeasured`. This is what a real report says when nothing real was supplied. |
| `Rehearsal only: not evidence` | The same layout filled from the synthetic receipts, so numerators, denominators and deferred counts can be read. Kindergarten reading on iOS was retried and counts once. |
| The upper-grades cohort | An AAC journey counted as independent, one unresolved submission, one deferred first-cue opportunity. |
| `Learner observations, rehearsal only` | The observation codes counted, with `not_asked` and `not_observed` kept out of each rate and the set-aside flags listed apart. |
| `SYNTHETIC-cohort-not-approved` | A cohort with no approval. Nothing is reported for it, and its observation record is refused as `cohort_not_approved`. |

None of those numbers describes a learner.
