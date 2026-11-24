# SYNTHETIC journey evidence sample

**Everything in this directory is invented.** No learner, device, browser, build, tenant or server produced any value here. It exists to show the document shapes and to exercise the importer. It is not learner, device or release evidence, and the importer refuses to count it.

How the files are marked:

- Every file name ends in `.synthetic.json`.
- Every receipt has `"sourceClass": "synthetic"` and a `notice` that begins `SYNTHETIC SAMPLE`.
- Every identifier begins `SYNTHETIC-`. The commit is forty zeros.
- The candidate manifest and the server-evidence export have `"synthetic": true`. The export is unsigned (`"integrity": null`).
- `tenantRef` and `learnerRef` are the SHA-256 of the strings `SYNTHETIC tenant` and `SYNTHETIC learner`.

## Run it

```bash
pnpm --filter @aivo/lesson-shell build
S=docs/curriculum/k12-7/journey-evidence-synthetic-sample
node scripts/curriculum/grade-learner-coverage.mjs \
  --receipts-dir $S/receipts \
  --candidate $S/candidate.synthetic.json \
  --server-evidence $S/server-evidence.synthetic.json \
  --evidence-out /tmp/journey-evidence-sample \
  --as-of 2026-11-23T12:00:00Z
```

Expected output:

```text
Verified 5 receipts against 672 journeys: 0 passed, 0 failed, 0 held, 0 unavailable, 672 untested; 5 refused as fixture or synthetic, 0 rejected.
```

`/tmp/journey-evidence-sample/journey-evidence.md` then matches [`expected-report.md`](expected-report.md) byte for byte. A test in `scripts/curriculum/__tests__/journey-evidence.test.mjs` checks this.

Add `--strict` and the command ends with exit code 1, because every receipt is refused.

## What the receipts show

| File | Cell | Claimed outcome | Shows |
| --- | --- | --- | --- |
| `web-math-5.synthetic.json` | Grade 5 math, web | passed | One wrong answer, one cue, a corrected revision, an unaided transfer |
| `ios-reading-K.attempt-1.synthetic.json` | Kindergarten reading, iOS | failed | A denied microphone with no recovery. Blocked at `work`; `completionId` is null |
| `ios-reading-K.attempt-2.synthetic.json` | Kindergarten reading, iOS | passed | The retest of the attempt above (`retestOf`). Voice denied, recovered to tap, completed |
| `android-science-7.synthetic.json` | Grade 7 science, Android | held | AAC input throughout, one unresolved submission, a transfer attempted with instructional help |
| `web-art-PreK.synthetic.json` | Pre-K art, web | unavailable | Nothing was served: no session, no attempts, no completion |

## What the importer does with them

- All 672 journeys stay `untested`. No pass is awarded.
- All five receipts are listed as refused, with the reason `synthetic:not_live_evidence`.
- The learning measures for the candidate are all `unavailable`, because no live observation exists.
- The `Rehearsal only` section of the report shows the same calculations run over the synthetic observations, so the arithmetic can be read. It counts one receipt per cell (the retest, for Kindergarten reading). Those numbers describe no learner.

Relabelling a receipt as `live_candidate` does not help it: it is rejected for its synthetic identifiers and its synthetic candidate, and no signed server evidence exists for it. The tests cover this as well.
