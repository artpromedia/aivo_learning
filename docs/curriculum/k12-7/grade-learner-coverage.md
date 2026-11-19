# Grade learner experience coverage

After building the workspace lesson-shell package, run `node scripts/curriculum/grade-learner-coverage.mjs`; add `--check` to verify drift, or `--receipts-dir <dir> [--require-all-clients-certified]` to ingest verified web/iOS/Android journey receipts.
Audit reference: `f5f38e83f8e7eff35950f8ea088f9ed0c96948f7`; implementation base: `833e4c68a8099f12b5c18ce5d99bec92d808e2ef`.

Static source/registry inventory only; no authenticated live serving comparison, executed journey, or learner evidence recorded.
Expected learner-visible states and advertised inputs are not observations. Practice or observation does not pass scored teaching.
For each grade, the objective pool includes relevant band standards; reviewed skill sequencing is separate from band membership.


## Audit backlog reconciliation

Compared identity (ID, anchor grade, subject) against 4428 backlog entries. The attachment can be independently checked with `--backlog /path/to/Aivo_4428_Objective_Implementation_Backlog.csv`.

- Added IDs: none
- Missing IDs: none
- Changed identity metadata: none

## Platform journey ledger

### By client

| Group | Passed | Total | Unavailable | Held | Untested |
| --- | ---: | ---: | ---: | ---: | ---: |
| web | 0 | 224 | 0 | 0 | 224 |
| ios | 0 | 224 | 0 | 0 | 224 |
| android | 0 | 224 | 0 | 0 | 224 |

### By grade

| Group | Passed | Total | Unavailable | Held | Untested |
| --- | ---: | ---: | ---: | ---: | ---: |
| Pre-K | 0 | 48 | 0 | 0 | 48 |
| K | 0 | 48 | 0 | 0 | 48 |
| 1 | 0 | 48 | 0 | 0 | 48 |
| 2 | 0 | 48 | 0 | 0 | 48 |
| 3 | 0 | 48 | 0 | 0 | 48 |
| 4 | 0 | 48 | 0 | 0 | 48 |
| 5 | 0 | 48 | 0 | 0 | 48 |
| 6 | 0 | 48 | 0 | 0 | 48 |
| 7 | 0 | 48 | 0 | 0 | 48 |
| 8 | 0 | 48 | 0 | 0 | 48 |
| 9 | 0 | 48 | 0 | 0 | 48 |
| 10 | 0 | 48 | 0 | 0 | 48 |
| 11 | 0 | 48 | 0 | 0 | 48 |
| 12 | 0 | 48 | 0 | 0 | 48 |

### By subject

| Group | Passed | Total | Unavailable | Held | Untested |
| --- | ---: | ---: | ---: | ---: | ---: |
| art | 0 | 42 | 0 | 0 | 42 |
| coding | 0 | 42 | 0 | 0 | 42 |
| engineering | 0 | 42 | 0 | 0 | 42 |
| executive-function | 0 | 42 | 0 | 0 | 42 |
| geography | 0 | 42 | 0 | 0 | 42 |
| life | 0 | 42 | 0 | 0 | 42 |
| math | 0 | 42 | 0 | 0 | 42 |
| music | 0 | 42 | 0 | 0 | 42 |
| physical-education | 0 | 42 | 0 | 0 | 42 |
| reading | 0 | 42 | 0 | 0 | 42 |
| science | 0 | 42 | 0 | 0 | 42 |
| social | 0 | 42 | 0 | 0 | 42 |
| social-studies | 0 | 42 | 0 | 0 | 42 |
| speech | 0 | 42 | 0 | 0 | 42 |
| world-languages | 0 | 42 | 0 | 0 | 42 |
| writing | 0 | 42 | 0 | 0 | 42 |

## Academic-content completeness (distinct objectives)

4428 Pre-K–12 objectives; 24 adult objectives counted separately.
Objectives can belong to multiple course pathways; do not sum course counts into the objective denominator.

### By anchor grade

| Group | Passed | Total | Unavailable | Held | Untested |
| --- | ---: | ---: | ---: | ---: | ---: |
| 1 | 0 | 287 | 0 | 0 | 287 |
| 10 | 0 | 158 | 149 | 0 | 9 |
| 11 | 0 | 275 | 260 | 1 | 14 |
| 12 | 0 | 172 | 162 | 1 | 9 |
| 2 | 0 | 283 | 0 | 0 | 283 |
| 3 | 0 | 424 | 0 | 0 | 424 |
| 4 | 0 | 317 | 0 | 0 | 317 |
| 5 | 0 | 315 | 0 | 0 | 315 |
| 6 | 0 | 458 | 436 | 1 | 21 |
| 7 | 0 | 291 | 274 | 0 | 17 |
| 8 | 0 | 281 | 265 | 0 | 16 |
| 9 | 0 | 605 | 570 | 0 | 35 |
| K | 0 | 356 | 0 | 0 | 356 |
| Pre-K | 0 | 206 | 0 | 0 | 206 |

### By subject

| Group | Passed | Total | Unavailable | Held | Untested |
| --- | ---: | ---: | ---: | ---: | ---: |
| art | 0 | 235 | 116 | 0 | 119 |
| coding | 0 | 132 | 76 | 1 | 55 |
| engineering | 0 | 116 | 55 | 0 | 61 |
| executive-function | 0 | 196 | 90 | 0 | 106 |
| geography | 0 | 252 | 119 | 0 | 133 |
| life | 0 | 292 | 148 | 0 | 144 |
| math | 0 | 549 | 317 | 2 | 230 |
| music | 0 | 234 | 101 | 0 | 133 |
| physical-education | 0 | 208 | 96 | 0 | 112 |
| reading | 0 | 397 | 136 | 0 | 261 |
| science | 0 | 257 | 135 | 0 | 122 |
| social-studies | 0 | 483 | 241 | 0 | 242 |
| social | 0 | 210 | 98 | 0 | 112 |
| speech | 0 | 250 | 101 | 0 | 149 |
| world-languages | 0 | 209 | 105 | 0 | 104 |
| writing | 0 | 408 | 182 | 0 | 226 |

### By course

| Group | Passed | Total | Unavailable | Held | Untested |
| --- | ---: | ---: | ---: | ---: | ---: |
| Not course-specific | 0 | 3510 | 1422 | 0 | 2088 |
| Course assignment unresolved | 0 | 894 | 672 | 1 | 221 |
| AP Statistics | 0 | 12 | 11 | 1 | 0 |
| Calculus | 0 | 12 | 11 | 1 | 0 |

## Studio registry coverage

Each row is a tutor–kind pair. Links use specific template/skill/grade intersections; no subject or platform inherits a pass from a registry, compose or prepare test. Unlinked sources remain unverified against the objective roster.

### By tutor

| Group | Passed | Total | Unavailable | Held | Untested |
| --- | ---: | ---: | ---: | ---: | ---: |
| atlas | 0 | 11 | 0 | 0 | 11 |
| cadence | 0 | 15 | 0 | 0 | 15 |
| chrono | 0 | 7 | 0 | 0 | 7 |
| compass | 0 | 6 | 0 | 0 | 6 |
| echo | 0 | 10 | 0 | 0 | 10 |
| forge | 0 | 4 | 0 | 0 | 4 |
| harmony | 0 | 12 | 0 | 0 | 12 |
| lingua | 0 | 10 | 0 | 0 | 10 |
| muse | 0 | 14 | 0 | 0 | 14 |
| nova | 0 | 33 | 0 | 0 | 33 |
| pixel | 0 | 14 | 0 | 0 | 14 |
| sage | 0 | 10 | 0 | 0 | 10 |
| spark | 0 | 14 | 0 | 0 | 14 |
| vigor | 0 | 8 | 0 | 0 | 8 |

### By prior backend evidence

| Group | Passed | Total | Unavailable | Held | Untested |
| --- | ---: | ---: | ---: | ---: | ---: |
| practice-route-tested | 0 | 128 | 0 | 0 | 128 |
| prepare-route-tested | 0 | 22 | 0 | 0 | 22 |
| compose-tested | 0 | 18 | 0 | 0 | 18 |
