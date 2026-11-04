# Backend handoff: subject screens P4–P9

Branch: `devin/1793724060-redesign-p4-p8-subject-screens`, stacked on PR #365 (head `f55f8e9ec`). Each patch below is one commit on that branch. Apply the `BH-*.diff` files on this branch's head; each passes `git apply --check` alone and together. The P8 health and SEL release gate remains **OFF**.

## Ordered stack

1. `00-mirrors.patch`
2. `01-P4.patch`
3. `02-P5.patch`
4. `03-P6.patch`
5. `04-P7.patch`
6. `05-P8.patch`
7. `06-catalogs.patch`
8. `07-P9-gallery-pattern-mapping.patch`
9. `08-P9-datachart-375.patch`
10. `09-P9-product-fixes.patch`
11. `10-fix-small-viewport-layout.patch`
12. `11-P9-catalogs.patch`
13. `12-ci-subject-coverage.patch`
14. `13-docs-subject-backend-handoff.patch`

## P5

BH-12's range-answer leak and its wire-answer regression test are fixed in `02-P5.patch`.

## Summary

BH-05 is incorporated in `00-mirrors.patch` and its per-batch tests; BH-12 is fixed in `02-P5.patch`. #364 already fixed BH-01's C03 `proofGraph` assertion.

| ID | Title | Status |
|---|---|---|
| BH-01 | `wireGuess` cases and P7/P5 DB-free answer-key tests | Diff included |
| BH-02 | Register P8 whole-learner scorers and `not_yet` | Diff included |
| BH-03 | SEL free-text extraction and safety screening | Diff included |
| BH-04 | Share-consent to adult delivery | Diff included |
| BH-06 | `SceneResponse.bandConfig` passthrough regression test | **Done on main** (via `e636cec9e`) |
| BH-07 | TutorStage low-stimulation `RenderProfile.lowStimulation` | **Done on main** (via `e636cec9e`) |
| BH-08 | Pedagogy subject-access policy scorer capabilities | Diff included |
| BH-09 | District approval for sensitive P8 payloads at serve and answer time | Diff included |
| BH-10 | Web-local fallback `domainResponse` parity | Diff included |
| BH-11 | Banked domain scorer receives the `{schema,value}` envelope | **Done on main** (via `e636cec9e`) |

## Verification

Round 5 final-gate logs are under `/home/ubuntu/hb/logs/r5-gate-*.log`. The full web Vitest run passed 924 files and 8,789 tests (7 files and 21 tests skipped); `release:gate` passed 63/63.

Mobile Jest passed 238 suites and 1,760 tests, but reported one Clerk `MESSAGEPORT` open handle. The same handle reproduces on the r55 base (`f55f8e9ec`); this stack does not add it. The local remedy depends on PR #362's test-only `@clerk/expo` mock, which is not included in this stack.

Backend-value signatures compared with `e636cec9e`: 196 common, 0 added, 0 removed.

The e2e harness used the approved ignored `node_modules` symlink workaround. Its frozen install has an unrelated lockfile mismatch (`@playwright/test` lockfile `^1.48.0`, manifest `1.63.0`).
